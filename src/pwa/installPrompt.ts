// Captures Chrome's `beforeinstallprompt` and exposes install controls to the
// Adult Corner only (never kid-facing banners). Classic event-based install
// flow; no experimental navigator.install APIs are used.

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  for (const fn of listeners) fn();
}

export function isStandalone(): boolean {
  try {
    return (
      window.matchMedia("(display-mode: standalone)").matches ||
      window.matchMedia("(display-mode: fullscreen)").matches ||
      (navigator as unknown as { standalone?: boolean }).standalone === true
    );
  } catch {
    return false;
  }
}

export function getInstallState(): { canInstall: boolean; standalone: boolean } {
  return { canInstall: deferredPrompt !== null && !isStandalone(), standalone: isStandalone() };
}

export function initInstallPrompt(): void {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    notify();
  });
}

export function onInstallChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export async function promptInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  const ev = deferredPrompt;
  if (!ev) return "unavailable";
  deferredPrompt = null;
  try {
    await ev.prompt();
    const choice = await ev.userChoice;
    notify();
    return choice.outcome;
  } catch {
    notify();
    return "unavailable";
  }
}

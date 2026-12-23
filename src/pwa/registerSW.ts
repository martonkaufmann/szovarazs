// Manual Service Worker registration with non-interrupting updates.
// - Registered only in production builds (vite preview / deployed PWA).
// - updateViaCache: 'none' bypasses GitHub Pages' 10-minute HTTP cache for sw.js.
// - New versions download & wait; they activate on the next fresh launch or
//   when a grown-up presses "Frissítés" in the Adult Corner (never mid-word).

export interface PwaState {
  supported: boolean;
  registered: boolean;
  updateReady: boolean;
  error: string | null;
}

let state: PwaState = { supported: false, registered: false, updateReady: false, error: null };
let waitingWorker: ServiceWorker | null = null;
let started = false;
const listeners = new Set<() => void>();

function notify(): void {
  for (const fn of listeners) fn();
}

export function getPwaState(): PwaState {
  return { ...state };
}

export function onPwaChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function initServiceWorker(): void {
  if (started) return;
  started = true;
  state.supported = typeof navigator !== "undefined" && "serviceWorker" in navigator;
  if (!state.supported) return;
  if (!import.meta.env.PROD) return;
  if (document.readyState === "complete") void register();
  else window.addEventListener("load", () => void register(), { once: true });
}

async function register(): Promise<void> {
  try {
    const reg = await navigator.serviceWorker.register("./sw.js", {
      scope: "./",
      updateViaCache: "none",
    });
    state.registered = true;
    notify();

    const markWaiting = (worker: ServiceWorker | null): void => {
      if (!worker || !navigator.serviceWorker.controller) return;
      waitingWorker = worker;
      if (!state.updateReady) {
        state.updateReady = true;
        notify();
      }
    };

    markWaiting(reg.waiting);
    reg.addEventListener("updatefound", () => {
      const installing = reg.installing;
      if (!installing) return;
      installing.addEventListener("statechange", () => {
        if (installing.state === "installed") markWaiting(installing);
      });
    });
    // If another tab/page already found an update, adopt its waiting worker.
    navigator.serviceWorker.addEventListener("message", (event) => {
      const data = event.data as { type?: string } | null;
      if (data?.type === "SZ_WAITING") markWaiting(reg.waiting);
    });
  } catch (err) {
    state.error = String((err as Error)?.message ?? err);
    notify();
  }
}

/** Grown-up initiated update: activate the waiting worker, then reload once. */
export function applyUpdate(): void {
  if (!waitingWorker) return;
  let reloaded = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloaded) return;
    reloaded = true;
    window.location.reload();
  });
  waitingWorker.postMessage({ type: "SKIP_WAITING" });
  window.setTimeout(() => {
    if (!reloaded) window.location.reload();
  }, 1800);
}

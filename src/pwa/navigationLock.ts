/**
 * Keep browser Back/Forward (toolbar buttons, Android back button/gesture,
 * keyboard/mouse history shortcuts) from changing screens or leaving the app.
 *
 * How it works:
 * - On startup, if the current history entry is not already guarded, replace
 *   it and push a small buffer of same-URL entries marked `below`, topping out
 *   with one entry marked `top`.
 * - Whenever a traversal lands on a `below` guard entry, `popstate` walks
 *   forward with `history.forward()` until the `top` entry is reached again.
 *   The top entry is a no-op, so there is no loop and no extra traversal.
 * - Nothing is pushed during `popstate`: this avoids pushState throttling,
 *   keeps history.length constant, and avoids Chrome re-marking entries as
 *   skippable after a back/forward traversal.
 * - Reloads keep the existing guard entries (history.state is preserved), so
 *   startup is idempotent and does not grow session history.
 */

const GUARD_KEY = "szGuard";
const GUARD_VERSION = 1;
/** Number of `below` guard entries behind the single `top` entry. */
const GUARD_BELOW_ENTRIES = 4;

type GuardPos = "below" | "top";

interface GuardState {
  szGuard: typeof GUARD_VERSION;
  pos: GuardPos;
}

export interface NavigationLockWindow {
  location: { href: string };
  history: Pick<History, "state" | "pushState" | "replaceState" | "forward">;
  addEventListener(type: string, listener: EventListener): void;
  removeEventListener(type: string, listener: EventListener): void;
}

function guardState(state: unknown): GuardState | null {
  if (typeof state !== "object" || state === null) return null;
  const s = state as Partial<GuardState>;
  if (s.szGuard === GUARD_VERSION && (s.pos === "below" || s.pos === "top")) {
    return { szGuard: GUARD_VERSION, pos: s.pos };
  }
  return null;
}

function readGuardState(history: NavigationLockWindow["history"]): GuardState | null {
  try {
    return guardState(history.state);
  } catch {
    return null;
  }
}

function guardStateFor(pos: GuardPos): GuardState {
  return { szGuard: GUARD_VERSION, pos };
}

export function installNavigationLock(win: NavigationLockWindow = window): () => void {
  let disposed = false;

  const stepTowardTop = (): void => {
    if (disposed) return;
    if (readGuardState(win.history)?.pos !== "below") return;
    try {
      win.history.forward();
    } catch {
      /* history traversal unavailable: never break the game */
    }
  };

  const onPopState = (): void => stepTowardTop();
  const onPageShow = (event: Event): void => {
    if ((event as PageTransitionEvent).persisted) stepTowardTop();
  };

  if (!readGuardState(win.history)) {
    try {
      win.history.replaceState(guardStateFor("below"), "", win.location.href);
      for (let i = 1; i < GUARD_BELOW_ENTRIES; i += 1) {
        win.history.pushState(guardStateFor("below"), "", win.location.href);
      }
      win.history.pushState(guardStateFor("top"), "", win.location.href);
    } catch {
      /* history API restricted: ignore rather than breaking boot */
    }
  }

  win.addEventListener("popstate", onPopState);
  win.addEventListener("pageshow", onPageShow);

  // If reloaded while parked on a lower guard entry, walk back up to the top.
  if (readGuardState(win.history)?.pos === "below") stepTowardTop();

  return () => {
    disposed = true;
    win.removeEventListener("popstate", onPopState);
    win.removeEventListener("pageshow", onPageShow);
  };
}

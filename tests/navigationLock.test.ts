import { describe, expect, it } from "vitest";
import { installNavigationLock, type NavigationLockWindow } from "../src/pwa/navigationLock.ts";

const APP_URL = "https://example.test/szovarazs/?test=1&wakeMs=250";

interface FakeEntry {
  url: string;
  state: unknown;
}

class FakeHistory {
  readonly entries: FakeEntry[];
  index: number;
  pushStateCalls = 0;
  replaceStateCalls = 0;
  forwardCalls = 0;
  failWrites = false;
  failForward = false;
  private win: FakeWindow | null = null;

  constructor(entries: FakeEntry[]) {
    this.entries = entries.map((e) => ({ ...e }));
    this.index = entries.length - 1;
  }

  attach(win: FakeWindow): void {
    this.win = win;
  }

  get length(): number {
    return this.entries.length;
  }

  get state(): unknown {
    return this.entries[this.index]?.state ?? null;
  }

  private resolveUrl(url?: string | URL | null): string {
    if (url === undefined || url === null || url === "") return this.win?.location.href ?? this.entries[this.index]!.url;
    return new URL(String(url), this.entries[this.index]!.url).href;
  }

  pushState(state: unknown, _title: string, url?: string | URL | null): void {
    this.pushStateCalls += 1;
    if (this.failWrites) throw new Error("SecurityError");
    const nextUrl = this.resolveUrl(url);
    this.entries.splice(this.index + 1);
    this.entries.push({ url: nextUrl, state });
    this.index = this.entries.length - 1;
  }

  replaceState(state: unknown, _title: string, url?: string | URL | null): void {
    this.replaceStateCalls += 1;
    if (this.failWrites) throw new Error("SecurityError");
    this.entries[this.index] = { url: this.resolveUrl(url), state };
  }

  forward(): void {
    this.forwardCalls += 1;
    if (this.failForward) throw new Error("SecurityError");
    if (this.index >= this.entries.length - 1) return;
    this.index += 1;
    this.win?.emit("popstate");
  }

  /** Simulated browser Back/Forward button or `history.back()` traversal. */
  go(delta: number): void {
    const target = Math.min(this.entries.length - 1, Math.max(0, this.index + delta));
    if (target === this.index) return;
    this.index = target;
    this.win?.emit("popstate");
  }

  back(): void {
    this.go(-1);
  }

  setIndexWithoutEvent(target: number): void {
    this.index = Math.min(this.entries.length - 1, Math.max(0, target));
  }
}

class FakeWindow implements NavigationLockWindow {
  readonly location: { href: string };
  readonly history: FakeHistory;
  popstateCount = 0;
  private readonly target = new EventTarget();

  constructor(history: FakeHistory, href = APP_URL) {
    this.location = { href };
    this.history = history;
    history.attach(this);
  }

  addEventListener(type: string, listener: EventListener): void {
    this.target.addEventListener(type, listener);
  }

  removeEventListener(type: string, listener: EventListener): void {
    this.target.removeEventListener(type, listener);
  }

  emit(type: string, init: { persisted?: boolean } = {}): void {
    if (type === "popstate") this.popstateCount += 1;
    const event = new Event(type);
    if (init.persisted !== undefined) Object.defineProperty(event, "persisted", { value: init.persisted });
    this.target.dispatchEvent(event);
  }
}

function makeWindow() {
  const history = new FakeHistory([
    { url: "about:blank", state: null },
    { url: "https://example.test/previous", state: null },
    { url: APP_URL, state: null },
  ]);
  const win = new FakeWindow(history);
  return { win, history };
}

const TOP = { szGuard: 1, pos: "top" };
const BELOW = { szGuard: 1, pos: "below" };

describe("browser navigation lock", () => {
  it("installs a 5-entry same-URL guard buffer once and anchors on the top entry", () => {
    const { win, history } = makeWindow();
    const dispose = installNavigationLock(win);
    expect(history.replaceStateCalls).toBe(1);
    expect(history.pushStateCalls).toBe(4);
    expect(history.length).toBe(7);
    expect(history.index).toBe(6);
    expect(history.state).toEqual(TOP);
    expect(history.entries.slice(2).every((e) => e.url === APP_URL)).toBe(true);
    expect(history.entries[1]!.url).toBe("https://example.test/previous");
    dispose();
  });

  it("bounces repeated Back traversals back to the top entry without pushing or growing history", () => {
    const { win, history } = makeWindow();
    const dispose = installNavigationLock(win);
    const pushesAfterSetup = history.pushStateCalls;

    for (let i = 0; i < 20; i += 1) {
      history.back();
      expect(history.index).toBe(6);
      expect(history.state).toEqual(TOP);
    }
    expect(history.pushStateCalls).toBe(pushesAfterSetup);
    expect(history.replaceStateCalls).toBe(1);
    expect(history.length).toBe(7);
    expect(history.entries.slice(2).every((e) => e.url === APP_URL)).toBe(true);

    // Forward at the top entry is already at the end of history: nothing happens.
    const popsBeforeForward = win.popstateCount;
    history.forward();
    expect(history.index).toBe(6);
    expect(win.popstateCount).toBe(popsBeforeForward);

    // A multi-step jump into the middle of the guard buffer walks forward to the top.
    history.setIndexWithoutEvent(6);
    history.go(-3);
    expect(history.index).toBe(6);
    expect(history.state).toEqual(TOP);
    expect(history.pushStateCalls).toBe(pushesAfterSetup);
    expect(history.length).toBe(7);
    dispose();
  });

  it("is idempotent across reloads and re-anchors if reloaded on a lower guard entry", () => {
    const { win, history } = makeWindow();
    const dispose = installNavigationLock(win);
    history.back();
    dispose();

    // Reload at the top: history.state already carries the guard marker.
    const disposeReloaded = installNavigationLock(win);
    expect(history.pushStateCalls).toBe(4);
    expect(history.replaceStateCalls).toBe(1);
    expect(history.length).toBe(7);
    history.back();
    expect(history.index).toBe(6);
    expect(history.state).toEqual(TOP);
    disposeReloaded();

    // Reload while on a lower guard entry (rare): steps forward to the top.
    history.setIndexWithoutEvent(4);
    expect(history.state).toEqual(BELOW);
    const disposeMid = installNavigationLock(win);
    expect(history.pushStateCalls).toBe(4);
    expect(history.index).toBe(6);
    expect(history.state).toEqual(TOP);
    disposeMid();
  });

  it("handles bfcache restores only when pageshow is persisted", () => {
    const { win, history } = makeWindow();
    const dispose = installNavigationLock(win);

    history.setIndexWithoutEvent(4);
    win.emit("pageshow", { persisted: false });
    expect(history.index).toBe(4);
    expect(history.state).toEqual(BELOW);

    win.emit("pageshow", { persisted: true });
    expect(history.index).toBe(6);
    expect(history.state).toEqual(TOP);
    dispose();
  });

  it("removes listeners on dispose", () => {
    const { win, history } = makeWindow();
    const dispose = installNavigationLock(win);
    dispose();

    history.back();
    expect(history.index).toBe(5);
    expect(history.state).toEqual(BELOW);
    const forwardsBefore = history.forwardCalls;
    win.emit("pageshow", { persisted: true });
    expect(history.forwardCalls).toBe(forwardsBefore);
  });

  it("never throws if the History API is unavailable or fails", () => {
    const { win, history } = makeWindow();
    history.failWrites = true;
    expect(() => installNavigationLock(win)).not.toThrow();
    expect(history.replaceStateCalls).toBe(1);
    expect(history.pushStateCalls).toBe(0);
    expect(() => history.back()).not.toThrow();

    const { win: win2, history: history2 } = makeWindow();
    const dispose = installNavigationLock(win2);
    history2.failForward = true;
    history2.setIndexWithoutEvent(5);
    expect(() => win2.emit("popstate")).not.toThrow();
    dispose();
  });
});

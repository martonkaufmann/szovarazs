import { describe, expect, it } from "vitest";
import { shouldShowFullscreenButton, toggleFullscreenSafe } from "../src/pwa/fullscreen.ts";

describe("fullscreen button support predicate", () => {
  it("shows only when the Fullscreen API is available and the app is not already OS-fullscreen", () => {
    expect(shouldShowFullscreenButton({ apiAvailable: true, fullscreenEnabled: true, displayModeFullscreen: false })).toBe(true);
    expect(shouldShowFullscreenButton({ apiAvailable: false, fullscreenEnabled: true, displayModeFullscreen: false })).toBe(false);
    expect(shouldShowFullscreenButton({ apiAvailable: true, fullscreenEnabled: false, displayModeFullscreen: false })).toBe(false);
    expect(shouldShowFullscreenButton({ apiAvailable: true, fullscreenEnabled: true, displayModeFullscreen: true })).toBe(false);
  });
});

describe("toggleFullscreenSafe", () => {
  it("requests fullscreen on the target with hidden navigation UI", async () => {
    const calls: Array<{ self: unknown; args: unknown[] }> = [];
    const target = {
      requestFullscreen(this: unknown, ...args: unknown[]) {
        calls.push({ self: this, args });
        return Promise.resolve();
      },
    };
    await toggleFullscreenSafe({
      isFullscreen: false,
      requestMethod: "requestFullscreen",
      cancelMethod: "exitFullscreen",
      target,
      doc: {},
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.self).toBe(target);
    expect(calls[0]!.args).toEqual([{ navigationUI: "hide" }]);
  });

  it("uses the vendor-prefixed request method when that is what Phaser resolved", async () => {
    const calls: unknown[][] = [];
    const target = {
      webkitRequestFullscreen(...args: unknown[]) {
        calls.push(args);
        return Promise.resolve();
      },
    };
    await toggleFullscreenSafe({
      isFullscreen: false,
      requestMethod: "webkitRequestFullscreen",
      cancelMethod: "webkitExitFullscreen",
      target,
      doc: {},
    });
    expect(calls).toEqual([[{ navigationUI: "hide" }]]);
  });

  it("swallows rejected fullscreen promises and synchronous errors", async () => {
    const rejectingTarget = {
      requestFullscreen: () => Promise.reject(new Error("NotAllowedError")),
    };
    await expect(
      toggleFullscreenSafe({
        isFullscreen: false,
        requestMethod: "requestFullscreen",
        cancelMethod: "exitFullscreen",
        target: rejectingTarget,
        doc: {},
      }),
    ).resolves.toBeUndefined();

    const throwingTarget = {
      requestFullscreen: () => {
        throw new Error("SecurityError");
      },
    };
    await expect(
      toggleFullscreenSafe({
        isFullscreen: false,
        requestMethod: "requestFullscreen",
        cancelMethod: "exitFullscreen",
        target: throwingTarget,
        doc: {},
      }),
    ).resolves.toBeUndefined();
  });

  it("exits fullscreen via the resolved cancel method and swallows rejections", async () => {
    const calls: unknown[] = [];
    const doc = {
      exitFullscreen(this: unknown) {
        calls.push(this);
        return Promise.reject(new Error("already exited"));
      },
    };
    await expect(
      toggleFullscreenSafe({
        isFullscreen: true,
        requestMethod: "requestFullscreen",
        cancelMethod: "exitFullscreen",
        target: {},
        doc,
      }),
    ).resolves.toBeUndefined();
    expect(calls).toEqual([doc]);

    const vendorCalls: unknown[][] = [];
    const vendorDoc = {
      webkitExitFullscreen(...args: unknown[]) {
        vendorCalls.push(args);
        return undefined;
      },
    };
    await toggleFullscreenSafe({
      isFullscreen: true,
      requestMethod: "requestFullscreen",
      cancelMethod: "webkitExitFullscreen",
      target: {},
      doc: vendorDoc,
    });
    expect(vendorCalls).toEqual([[]]);
  });

  it("does nothing when the target/document has no fullscreen methods", async () => {
    await expect(
      toggleFullscreenSafe({
        isFullscreen: false,
        requestMethod: "requestFullscreen",
        cancelMethod: "exitFullscreen",
        target: null,
        doc: null,
      }),
    ).resolves.toBeUndefined();
    await expect(
      toggleFullscreenSafe({
        isFullscreen: true,
        requestMethod: "requestFullscreen",
        cancelMethod: "exitFullscreen",
        target: {},
        doc: {},
      }),
    ).resolves.toBeUndefined();
  });
});

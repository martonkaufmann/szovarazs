/**
 * Fullscreen helpers without any Phaser/DOM runtime dependency, so the support
 * check and safe toggle are unit-testable in Node.
 */

export interface FullscreenSupportInput {
  /** Phaser's device.fullscreen.available (method exists on documentElement). */
  apiAvailable: boolean;
  /** document.fullscreenEnabled — false in restricted iframes/permissions. */
  fullscreenEnabled: boolean;
  /** True when already launched in OS-level fullscreen PWA display mode. */
  displayModeFullscreen: boolean;
}

export function shouldShowFullscreenButton(input: FullscreenSupportInput): boolean {
  return input.apiAvailable && input.fullscreenEnabled && !input.displayModeFullscreen;
}

export interface FullscreenToggleOptions {
  isFullscreen: boolean;
  /** Vendor-resolved method name from Phaser (e.g. requestFullscreen/webkitRequestFullscreen). */
  requestMethod: string;
  /** Vendor-resolved method name from Phaser (e.g. exitFullscreen/webkitExitFullscreen). */
  cancelMethod: string;
  target: Record<string, unknown> | null;
  doc: Record<string, unknown> | null;
}

/**
 * Toggle element fullscreen, swallowing sync throws and rejected promises.
 * Must be called synchronously from a pointerup/click handler so the browser
 * grants transient user activation (touch devices especially reject timer or
 * pointerdown-based requests).
 */
export async function toggleFullscreenSafe(opts: FullscreenToggleOptions): Promise<void> {
  const { isFullscreen, requestMethod, cancelMethod, target, doc } = opts;
  try {
    if (isFullscreen) {
      const exitFn = doc?.[cancelMethod] ?? doc?.exitFullscreen;
      if (typeof exitFn !== "function") return;
      const result = exitFn.call(doc);
      if (result && typeof (result as PromiseLike<unknown>).then === "function") {
        await Promise.resolve(result).catch(() => undefined);
      }
      return;
    }
    const requestFn = target?.[requestMethod] ?? target?.requestFullscreen;
    if (typeof requestFn !== "function") return;
    const result = requestFn.call(target, { navigationUI: "hide" });
    if (result && typeof (result as PromiseLike<unknown>).then === "function") {
      await Promise.resolve(result).catch(() => undefined);
    }
  } catch {
    /* Browser refused/unavailable: stay in windowed mode without crashing. */
  }
}

/**
 * Always-landscape presentation. Phaser-free helpers are unit-testable; the
 * installer sizes the scene in landscape first and rotates each canvas in
 * portrait so Phaser's own transform-aware pointer mapping stays correct.
 */
import type Phaser from "phaser";

export type TurnDirection = "cw" | "ccw";

export interface LandscapeGeometry {
  readonly rotated: boolean;
  readonly stageWidth: number;
  readonly stageHeight: number;
  readonly angle: 0 | 90 | -90;
  readonly direction: TurnDirection;
}

function normalizeDegrees(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

export function landscapeGeometry(
  width: number,
  height: number,
  sensorDirection: TurnDirection | null = null,
  screenAngle = 0,
): LandscapeGeometry {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  if (w >= h) {
    return { rotated: false, stageWidth: w, stageHeight: h, angle: 0, direction: "cw" };
  }
  const direction: TurnDirection = sensorDirection ?? (normalizeDegrees(screenAngle) === 180 ? "ccw" : "cw");
  return {
    rotated: true,
    stageWidth: h,
    stageHeight: w,
    angle: direction === "cw" ? 90 : -90,
    direction,
  };
}

/**
 * Which sideways landscape direction matches gravity. Beta/gamma come from
 * DeviceOrientationEvent; the screen angle converts device axes to CSS axes.
 */
export function gravityDirection(
  beta: number | null | undefined,
  gamma: number | null | undefined,
  screenAngle = 0,
): TurnDirection | null {
  if (typeof beta !== "number" || typeof gamma !== "number" || !Number.isFinite(beta) || !Number.isFinite(gamma)) {
    return null;
  }
  const b = (beta * Math.PI) / 180;
  const g = (gamma * Math.PI) / 180;
  // Gravity in device coordinates (x right, y toward device top).
  const gx = Math.sin(g) * Math.cos(b);
  const gy = -Math.sin(b);
  const a = (normalizeDegrees(screenAngle) * Math.PI) / 180;
  // Gravity along the CSS right vector after accounting for screen rotation.
  const right = Math.cos(a) * gx - Math.sin(a) * gy;
  if (Math.abs(right) < 0.55) return null;
  // Gravity toward CSS right means the right edge is down; rotate the game -90°.
  return right > 0 ? "ccw" : "cw";
}

export function installLandscape(game: Phaser.Game): () => void {
  const root = document.documentElement;
  const app = document.getElementById("app");
  if (!app) return () => {};

  let disposed = false;
  let raf = 0;
  let lastSignature = "";
  let lastStageWidth = 0;
  let lastStageHeight = 0;
  let sensorDirection: TurnDirection | null = null;
  let candidate: { direction: TurnDirection; since: number } | null = null;
  let motionAttached = false;
  let lockRequested = false;

  const getScreenAngle = (): number => {
    try {
      const angle = screen.orientation?.angle;
      if (typeof angle === "number" && Number.isFinite(angle)) return angle;
    } catch {
      /* fall through */
    }
    const legacy = (window as unknown as { orientation?: number }).orientation;
    return typeof legacy === "number" && Number.isFinite(legacy) ? legacy : 0;
  };

  const isStandalone = (): boolean => {
    try {
      return window.matchMedia("(display-mode: standalone)").matches || window.matchMedia("(display-mode: fullscreen)").matches;
    } catch {
      return false;
    }
  };

  const isFullscreen = (): boolean => Boolean(document.fullscreenElement);

  const tryLockNative = (): void => {
    if (disposed || lockRequested) return;
    if (!isStandalone() && !isFullscreen()) return;
    lockRequested = true;
    try {
      game.scale.lockOrientation("landscape");
    } catch {
      /* Browser refused or is unsupported; the CSS landscape fallback stays active. */
    }
  };

  const onDeviceOrientation = (ev: DeviceOrientationEvent): void => {
    if (disposed) return;
    const direction = gravityDirection(ev.beta, ev.gamma, getScreenAngle());
    if (!direction) {
      candidate = null;
      return;
    }
    const now = performance.now();
    if (!candidate || candidate.direction !== direction) {
      candidate = { direction, since: now };
      return;
    }
    if (sensorDirection !== direction && now - candidate.since >= 250) {
      sensorDirection = direction;
      scheduleLayout();
    }
  };

  const setMotionListener = (wanted: boolean): void => {
    if (wanted === motionAttached) return;
    motionAttached = wanted;
    if (wanted) {
      window.addEventListener("deviceorientation", onDeviceOrientation, { passive: true });
    } else {
      window.removeEventListener("deviceorientation", onDeviceOrientation);
      candidate = null;
      sensorDirection = null;
    }
  };

  const applyLayout = (): void => {
    if (disposed) return;
    const rect = app.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width || window.innerWidth));
    const height = Math.max(1, Math.round(rect.height || window.innerHeight));
    const geo = landscapeGeometry(width, height, sensorDirection, getScreenAngle());
    const stageWidth = Math.round(geo.stageWidth);
    const stageHeight = Math.round(geo.stageHeight);
    const signature = `${geo.rotated ? 1 : 0}:${geo.angle}:${stageWidth}:${stageHeight}`;
    if (signature === lastSignature) return;
    const hadLayout = lastSignature !== "";
    const sizeChanged = stageWidth !== lastStageWidth || stageHeight !== lastStageHeight;
    lastSignature = signature;

    root.style.setProperty("--stage-w", `${stageWidth}px`);
    root.style.setProperty("--stage-h", `${stageHeight}px`);
    root.style.setProperty("--game-rotation", `${geo.angle}deg`);
    root.dataset.landscapeMode = geo.rotated ? "rotated" : "native";
    root.dataset.landscapeAngle = String(geo.angle);
    setMotionListener(geo.rotated);

    lastStageWidth = stageWidth;
    lastStageHeight = stageHeight;

    if (sizeChanged || !hadLayout) {
      game.scale.getParentBounds();
      game.scale.refresh();
    } else {
      // Same visual dimensions, opposite quarter-turn: refresh the inverse CSS transform.
      game.scale.updateBounds();
    }
    if (hadLayout) window.dispatchEvent(new Event("szovarazs:landscapechange"));
  };

  const scheduleLayout = (): void => {
    if (disposed || raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      applyLayout();
    });
  };

  const onFullscreenChange = (): void => {
    if (!isFullscreen()) lockRequested = false;
    scheduleLayout();
    tryLockNative();
  };

  const onScreenOrientationChange = (): void => {
    candidate = null;
    scheduleLayout();
    tryLockNative();
  };

  window.addEventListener("resize", scheduleLayout, { passive: true });
  window.addEventListener("orientationchange", scheduleLayout, { passive: true });
  window.visualViewport?.addEventListener("resize", scheduleLayout, { passive: true });
  try {
    screen.orientation?.addEventListener("change", onScreenOrientationChange);
  } catch {
    /* Legacy browsers use the window orientationchange event above. */
  }
  document.addEventListener("fullscreenchange", onFullscreenChange);
  document.addEventListener("webkitfullscreenchange", onFullscreenChange);
  game.scale.on("orientationlockfailed", scheduleLayout);
  game.scale.on("orientationlock", scheduleLayout);

  tryLockNative();
  scheduleLayout();

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    window.removeEventListener("resize", scheduleLayout);
    window.removeEventListener("orientationchange", scheduleLayout);
    window.visualViewport?.removeEventListener("resize", scheduleLayout);
    try {
      screen.orientation?.removeEventListener("change", onScreenOrientationChange);
    } catch {
      /* ignore */
    }
    document.removeEventListener("fullscreenchange", onFullscreenChange);
    document.removeEventListener("webkitfullscreenchange", onFullscreenChange);
    game.scale.off("orientationlockfailed", scheduleLayout);
    game.scale.off("orientationlock", scheduleLayout);
    setMotionListener(false);
    root.style.removeProperty("--stage-w");
    root.style.removeProperty("--stage-h");
    root.style.removeProperty("--game-rotation");
    delete root.dataset.landscapeMode;
    delete root.dataset.landscapeAngle;
  };
  game.events.once("destroy", dispose);
  return dispose;
}

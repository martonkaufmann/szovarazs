import type Phaser from "phaser";
import { gameState } from "./GameContext.ts";
import type { SkyTiltGeometry } from "../logic/skyPanMath.ts";

/** Capture the current game frame, rejecting if the renderer does not answer in time. */
export function captureGameFrame(game: Phaser.Game): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error("snapshot timeout")), 2000);
    game.renderer.snapshot((snap) => {
      window.clearTimeout(timer);
      if (typeof HTMLImageElement !== "undefined" && snap instanceof HTMLImageElement) resolve(snap);
      else reject(new Error("snapshot returned non-image"));
    }, "image/png");
  });
}

export interface CameraTransitionOptions {
  readonly scene: Phaser.Scene;
  readonly direction: "up" | "down";
  /** Direction whose progress runs 0→1; the opposite direction runs the frame backwards. */
  readonly glowDirection: "up" | "down";
  readonly mapImg: HTMLImageElement;
  readonly sourceCanvas: HTMLCanvasElement;
  readonly logicalW: number;
  readonly logicalH: number;
  readonly geometry: SkyTiltGeometry;
  readonly durationMs: number;
  readonly snapshotKey: "skyTilt" | "earthDive";
  readonly pitch: (direction: "up" | "down", progress: number, alphaFinal: number) => number;
  readonly renderFrame: (
    ctx: CanvasRenderingContext2D,
    geometry: SkyTiltGeometry,
    mapImg: HTMLImageElement,
    sourceCanvas: HTMLCanvasElement,
    alpha: number,
    glowStrength: number,
  ) => void;
  readonly onComplete: () => void;
  readonly onCleanup: () => void;
}

/**
 * Shared first-person camera transition renderer/overlay lifecycle used by both
 * Map↔sky and Map↔Earth transitions. Cleans up on scene shutdown and releases
 * the overlay only after the target scene becomes active.
 */
export function runCameraTransition(opts: CameraTransitionOptions): boolean {
  const {
    scene, direction, glowDirection, mapImg, sourceCanvas, logicalW, logicalH,
    geometry: g, durationMs, snapshotKey, pitch, renderFrame, onComplete, onCleanup,
  } = opts;
  // A DOM 2D canvas overlay avoids re-uploading a full-viewport WebGL texture
  // every animation frame. It sits above the game canvas (same viewport for all
  // full-bleed EXPAND scenes) and is removed on scene shutdown.
  const host = scene.game.canvas.parentElement;
  if (!host) return false;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(logicalW));
  canvas.height = Math.max(1, Math.round(logicalH));
  canvas.style.position = "absolute";
  canvas.style.left = "50%";
  canvas.style.top = "50%";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.transform = "translate(-50%, -50%) rotate(var(--game-rotation, 0deg))";
  canvas.style.transformOrigin = "center";
  canvas.style.display = "block";
  canvas.style.pointerEvents = "none";
  host.appendChild(canvas);
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) {
    canvas.remove();
    return false;
  }

  // The overlay is opaque and covers the whole viewport: skip rendering the
  // covered Phaser scene while the camera pan is on screen.
  const camera = scene.cameras.main;
  const cameraWasVisible = camera.visible;
  camera.setVisible(false);

  let finished = false;
  let cleaned = false;
  let fallbackCleanupTimer: number | null = null;
  let safetyTimer = 0;

  const cleanup = (): void => {
    if (cleaned) return;
    cleaned = true;
    window.clearTimeout(safetyTimer);
    if (fallbackCleanupTimer !== null) window.clearTimeout(fallbackCleanupTimer);
    scene.events.off("shutdown", cleanup);
    canvas.remove();
    camera.setVisible(cameraWasVisible);
    if (scene.input) scene.input.enabled = true;
    onCleanup();
  };

  const renderProgress = (t: number): void => {
    const clamped = Math.max(0, Math.min(1, t));
    const alpha = pitch(direction, clamped, g.alphaFinal);
    const envelope = direction === glowDirection ? Math.sin(Math.PI * clamped) : Math.sin(Math.PI * (1 - clamped));
    renderFrame(ctx, g, mapImg, sourceCanvas, alpha, envelope);
  };

  const finish = (): void => {
    if (finished) return;
    finished = true;
    onComplete();
    fallbackCleanupTimer = window.setTimeout(() => {
      if (!cleaned && !scene.scene.isActive()) cleanup();
    }, 300);
  };

  safetyTimer = window.setTimeout(finish, durationMs + 4000);
  renderProgress(0);
  if (scene.input) scene.input.enabled = false;
  gameState.patchSnapshot({ [snapshotKey]: direction });
  scene.events.once("shutdown", cleanup);

  const progressObj = { t: 0 };
  scene.tweens.add({
    targets: progressObj,
    t: 1,
    duration: durationMs,
    ease: "Linear",
    onUpdate: () => {
      if (!cleaned) renderProgress(progressObj.t);
    },
    onComplete: () => {
      renderProgress(1);
      finish();
    },
  });
  return true;
}

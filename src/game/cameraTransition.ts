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
  readonly texKeyPrefix: string;
  readonly snapshotKey: "skyTilt" | "earthDive";
  readonly pitch: (direction: "up" | "down", progress: number, alphaFinal: number) => number;
  readonly renderFrame: (
    ctx: CanvasRenderingContext2D,
    tex: Phaser.Textures.CanvasTexture,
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
    geometry: g, durationMs, texKeyPrefix, snapshotKey, pitch, renderFrame, onComplete, onCleanup,
  } = opts;
  const texKey = `${texKeyPrefix}:${scene.scene.key}:${Date.now()}`;
  const canvasTex = scene.textures.createCanvas(texKey, Math.round(logicalW), Math.round(logicalH));
  if (!canvasTex) return false;
  const ctx = canvasTex.getContext();

  const viewW = scene.scale.width || logicalW;
  const viewH = scene.scale.height || logicalH;
  const overlayImg = scene.add.image(viewW / 2, viewH / 2, texKey).setDisplaySize(viewW, viewH).setDepth(10000);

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
    if (overlayImg.active) overlayImg.destroy();
    if (scene.textures.exists(texKey)) scene.textures.remove(texKey);
    if (scene.input) scene.input.enabled = true;
    onCleanup();
  };

  const renderProgress = (t: number): void => {
    const clamped = Math.max(0, Math.min(1, t));
    const alpha = pitch(direction, clamped, g.alphaFinal);
    const envelope = direction === glowDirection ? Math.sin(Math.PI * clamped) : Math.sin(Math.PI * (1 - clamped));
    renderFrame(ctx, canvasTex, g, mapImg, sourceCanvas, alpha, envelope);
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

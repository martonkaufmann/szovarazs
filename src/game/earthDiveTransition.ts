import type Phaser from "phaser";
import { gameState } from "./GameContext.ts";
import { loadImages, type ImageAssetRef } from "./assetLoader.ts";
import { computeEarthLayout } from "../logic/earthLayout.ts";
import {
  EARTH_DIVE_DURATION_MS,
  diveRowSources,
  diveSeamScreenY,
  earthDiveGeometry,
  earthDivePitch,
  type EarthDiveDirection,
} from "../logic/earthDiveMath.ts";
import type { SkyTiltGeometry } from "../logic/skyPanMath.ts";
import { drawEarthCrossSection } from "./earthCrossSectionArt.ts";

/**
 * First-person camera dive DOWN into the Earth (Map → EarthLayers) and rise back UP
 * (EarthLayers → Map), using the same proven inverse full-bleed scanline renderer on
 * a Phaser CanvasTexture. No DOM overlay, no scale-mode switching mid-pan, auto-cleaned
 * on scene shutdown, never blanks and warms textures before starting motion.
 */

const BAND_PX = 3;
let activeDive = false;
let lastMapFrame: { img: HTMLImageElement; logicalW: number; logicalH: number } | null = null;

export function isEarthDiveActive(): boolean {
  return activeDive;
}

/** Build pure Earth interior panorama canvas (cross-section + background, NO card/labels/buttons). */
export function buildEarthSourceCanvas(scene: Phaser.Scene, width: number, height: number, bgKey = "bg:earth_layers"): HTMLCanvasElement {
  const layout = computeEarthLayout(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(layout.width);
  canvas.height = Math.round(layout.height);
  const ctx = canvas.getContext("2d")!;

  const W = layout.width, H = layout.height;
  if (scene.textures.exists(bgKey)) {
    const src = scene.textures.get(bgKey).getSourceImage() as CanvasImageSource;
    const cover = Math.max(W / 1280, H / 720);
    const bw = 1280 * cover, bh = 720 * cover;
    ctx.drawImage(src, (W - bw) / 2, (H - bh) / 2, bw, bh);
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#2A1830");
    grad.addColorStop(1, "#4A1D22");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  }

  // Cross-section cutaway centered exactly where EarthLayersScene places its cross-section image.
  const { cx, cy, r } = layout.globe;
  drawEarthCrossSection(ctx, cx, cy, r);
  return canvas;
}

function captureGameFrame(game: Phaser.Game): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error("snapshot timeout")), 2000);
    game.renderer.snapshot((snap) => {
      window.clearTimeout(timer);
      if (typeof HTMLImageElement !== "undefined" && snap instanceof HTMLImageElement) resolve(snap);
      else reject(new Error("snapshot returned non-image"));
    }, "image/png");
  });
}

function drawDiveFrame(
  ctx: CanvasRenderingContext2D,
  tex: Phaser.Textures.CanvasTexture,
  g: SkyTiltGeometry,
  mapImg: HTMLImageElement,
  earthCanvas: HTMLCanvasElement,
  alpha: number,
  glowStrength: number,
): void {
  const mapSrcW = mapImg.naturalWidth || mapImg.width || g.width;
  const mapSrcH = mapImg.naturalHeight || mapImg.height || g.height;
  const earthW = earthCanvas.width, earthH = earthCanvas.height;
  const count = Math.ceil(g.height / BAND_PX);

  ctx.save();
  ctx.globalAlpha = 1;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "medium";
  ctx.fillStyle = "#2A1830";
  ctx.fillRect(0, 0, g.width, g.height);

  for (let i = 0; i < count; i += 1) {
    const yTop = i * BAND_PX;
    const yMid = yTop + BAND_PX * 0.5;
    const sMid = diveRowSources(g, alpha, yMid, earthH);
    if (sMid.isMap) {
      const s0 = diveRowSources(g, alpha, yTop, earthH).mapY;
      const s1 = diveRowSources(g, alpha, Math.min(g.height, yTop + BAND_PX), earthH).mapY;
      const sh = Math.min(mapSrcH, Math.max(0.8, Math.abs(s1 - s0) * (mapSrcH / g.height)));
      const syCenter = ((s0 + s1) * 0.5) * (mapSrcH / g.height);
      const sy = Math.max(0, Math.min(mapSrcH - sh, syCenter - sh * 0.5));
      ctx.drawImage(mapImg, 0, sy, mapSrcW, sh, 0, yTop, g.width, BAND_PX + 0.35);
    } else {
      const e0 = diveRowSources(g, alpha, yTop, earthH).earthY;
      const e1 = diveRowSources(g, alpha, yTop + BAND_PX, earthH).earthY;
      const sh = Math.min(earthH, Math.max(0.8, Math.abs(e1 - e0) || BAND_PX));
      const center = Math.max(0, Math.min(earthH, (e0 + e1) * 0.5));
      const sy = Math.max(0, Math.min(earthH - sh, center - sh * 0.5));
      ctx.drawImage(earthCanvas, 0, sy, earthW, sh, 0, yTop, g.width, BAND_PX + 0.35);
    }
  }

  // Warm geothermal glow along the moving seam between surface islands and deep interior
  // (envelope sin(π·p) vanishes at both endpoints so landing frames stay pixel-exact).
  if (glowStrength > 0.003) {
    const ySeam = diveSeamScreenY(g, alpha);
    const glowTop = ySeam - 85;
    const glowH = 170;
    if (glowTop + glowH > 0 && glowTop < g.height) {
      const grad = ctx.createLinearGradient(0, glowTop, 0, glowTop + glowH);
      grad.addColorStop(0, "rgba(255, 110, 40, 0)");
      grad.addColorStop(0.38, `rgba(235, 102, 46, ${(0.32 * glowStrength).toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(255, 186, 82, ${(0.44 * glowStrength).toFixed(3)})`);
      grad.addColorStop(0.78, `rgba(150, 62, 48, ${(0.28 * glowStrength).toFixed(3)})`);
      grad.addColorStop(1, "rgba(90, 36, 42, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, glowTop, g.width, glowH);
    }
  }

  ctx.restore();
  tex.refresh();
}

function runDiveAnimation(opts: {
  scene: Phaser.Scene;
  direction: EarthDiveDirection;
  mapImg: HTMLImageElement;
  earthCanvas: HTMLCanvasElement;
  logicalW: number;
  logicalH: number;
  onComplete: () => void;
}): boolean {
  const { scene, direction, mapImg, earthCanvas, logicalW, logicalH, onComplete } = opts;
  const g = earthDiveGeometry(logicalW, logicalH);
  const texKey = `earth-dive-frame:${scene.scene.key}:${Date.now()}`;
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
    activeDive = false;
  };

  const renderProgress = (t: number): void => {
    const clamped = Math.max(0, Math.min(1, t));
    const alpha = earthDivePitch(direction, clamped, g.alphaFinal);
    const envelope = direction === "down" ? Math.sin(Math.PI * clamped) : Math.sin(Math.PI * (1 - clamped));
    drawDiveFrame(ctx, canvasTex, g, mapImg, earthCanvas, alpha, envelope);
  };

  const finish = (): void => {
    if (finished) return;
    finished = true;
    onComplete();
    fallbackCleanupTimer = window.setTimeout(() => {
      if (!cleaned && !scene.scene.isActive()) cleanup();
    }, 300);
  };

  safetyTimer = window.setTimeout(finish, EARTH_DIVE_DURATION_MS + 4000);
  renderProgress(0);
  if (scene.input) scene.input.enabled = false;
  gameState.patchSnapshot({ earthDive: direction });
  scene.events.once("shutdown", cleanup);

  const progressObj = { t: 0 };
  scene.tweens.add({
    targets: progressObj,
    t: 1,
    duration: EARTH_DIVE_DURATION_MS,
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

export function diveDownToEarthLayers(fromScene: Phaser.Scene, refs: readonly ImageAssetRef[]): void {
  if (activeDive) return;
  activeDive = true;
  const game = fromScene.game;
  gameState.audio.playSfx("ui_button", 0.5);

  void (async () => {
    try {
      // Warm textures first while map stays fully live and visible.
      await loadImages(fromScene.textures, refs);
      if (!activeDive || !fromScene.scene.isActive()) {
        activeDive = false;
        return;
      }

      const logicalW = fromScene.scale.width || 1280;
      const logicalH = fromScene.scale.height || 720;
      const mapImg = await captureGameFrame(game);
      lastMapFrame = { img: mapImg, logicalW, logicalH };
      const earthCanvas = buildEarthSourceCanvas(fromScene, logicalW, logicalH);
      gameState.audio.playSfx("wind", 0.35);
      gameState.audio.setMusic(null);

      const ok = runDiveAnimation({
        scene: fromScene,
        direction: "down",
        mapImg,
        earthCanvas,
        logicalW,
        logicalH,
        onComplete: () => {
          fromScene.scene.start("EarthLayers", { revealUi: true });
        },
      });
      if (!ok) {
        activeDive = false;
        fromScene.scene.start("EarthLayers", { revealUi: false });
      }
    } catch {
      activeDive = false;
      if (fromScene.scene.isActive()) {
        if (fromScene.input) fromScene.input.enabled = true;
        fromScene.scene.start("EarthLayers", { revealUi: false });
      }
    }
  })();
}

export function riseUpToMap(fromScene: Phaser.Scene): void {
  if (activeDive) return;
  gameState.audio.stopVoice(20);

  if (!lastMapFrame) {
    fromScene.scene.start("Map");
    return;
  }

  const curW = fromScene.scale.width || lastMapFrame.logicalW;
  const curH = fromScene.scale.height || lastMapFrame.logicalH;
  if (Math.abs(curW - lastMapFrame.logicalW) > 2 || Math.abs(curH - lastMapFrame.logicalH) > 2) {
    fromScene.scene.start("Map");
    return;
  }

  activeDive = true;
  try {
    const earthCanvas = buildEarthSourceCanvas(fromScene, lastMapFrame.logicalW, lastMapFrame.logicalH);
    gameState.audio.playSfx("wind", 0.3);

    const ok = runDiveAnimation({
      scene: fromScene,
      direction: "up",
      mapImg: lastMapFrame.img,
      earthCanvas,
      logicalW: lastMapFrame.logicalW,
      logicalH: lastMapFrame.logicalH,
      onComplete: () => {
        fromScene.scene.start("Map");
      },
    });
    if (!ok) {
      activeDive = false;
      fromScene.scene.start("Map");
    }
  } catch {
    activeDive = false;
    fromScene.scene.start("Map");
  }
}

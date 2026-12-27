import type Phaser from "phaser";
import { gameState } from "./GameContext.ts";
import { loadImages, type ImageAssetRef } from "./assetLoader.ts";
import { CELESTIAL_BODY_BY_ID } from "../data/solarSystem.ts";
import { computeSolarLayout, halleyCurvePoint, halleyTailTriangles, spotInLayout, type SolarLayoutResult } from "../logic/solarLayout.ts";
import {
  SKY_PAN_DURATION_MS,
  SKY_PAN_HALF_FOV_RAD,
  mapPixelRay,
  projectWorldRay,
  skyPixelRay,
  skyTiltGeometry,
  skyTiltPitch,
  type Ray3,
  type SkyPanDirection,
  type SkyTiltGeometry,
} from "../logic/skyPanMath.ts";

/**
 * First-person camera tilt between the islands map and the night sky.
 *
 * Instead of switching scenes abruptly or sliding flat screenshots, we render a
 * continuous perspective sky panorama on a Phaser CanvasTexture (works identically
 * in WebGL and Canvas renderers, fullscreen and any aspect ratio). The islands sink
 * and foreshorten below a sinking horizon while the pure starry solar-system sky
 * (no UI card!) rotates down into view from above. When the camera comes to rest at
 * α_final, we switch to the target scene which is already aligned pixel-for-pixel
 * and gently fades in its info card and labels.
 */

const BAND_PX = 3;

let activePan = false;
let lastMapFrame: { img: HTMLImageElement; logicalW: number; logicalH: number } | null = null;

export function isSkyPanActive(): boolean {
  return activePan;
}

function textureSourceImage(scene: Phaser.Scene, key: string): CanvasImageSource | null {
  if (!scene.textures.exists(key)) return null;
  const src = scene.textures.get(key).getSourceImage() as CanvasImageSource | undefined;
  return src ?? null;
}

/**
 * Draw the pure celestial sky layer (cover-scaled starfield, nested planet orbits,
 * belt track arcs, Moon orbit, Halley curve & tail, belt rocks and all 13 bodies at
 * their exact SolarSystemScene positions) WITHOUT any HUD card, labels or buttons.
 * Uses the exact same computeSolarLayout(W, H) and helpers as SolarSystemScene.
 */
export function drawPureSkyIntoContext(ctx: CanvasRenderingContext2D, scene: Phaser.Scene, layout: SolarLayoutResult): void {
  const W = layout.width, H = layout.height;
  const bg = textureSourceImage(scene, "bg:space");
  if (bg) {
    const cover = Math.max(W / 1280, H / 720);
    const bw = 1280 * cover, bh = 720 * cover;
    ctx.drawImage(bg, (W - bw) / 2, (H - bh) / 2, bw, bh);
  } else {
    ctx.fillStyle = "#0B1437";
    ctx.fillRect(0, 0, W, H);
  }

  const sunSpot = spotInLayout(layout, "nap");
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(142, 197, 255, 0.2)";
  for (const sp of layout.spots) {
    if (sp.orbitRx <= 0 || sp.orbitRy <= 0) continue;
    ctx.beginPath();
    ctx.ellipse(sunSpot.x, sunSpot.y, sp.orbitRx, sp.orbitRy, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Belt track arch segments (faint warm arcs through the rock band).
  ctx.strokeStyle = "rgba(217, 160, 102, 0.26)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const [x0, y0, x1, y1] of layout.beltTrackSegments) {
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
  }
  ctx.stroke();

  // Moon's orbit circle around Earth.
  const foldSpot = spotInLayout(layout, "fold");
  const holdSpot = spotInLayout(layout, "hold");
  ctx.strokeStyle = "rgba(191, 227, 255, 0.38)";
  ctx.beginPath();
  ctx.arc(foldSpot.x, foldSpot.y, Math.hypot(foldSpot.x - holdSpot.x, foldSpot.y - holdSpot.y), 0, Math.PI * 2);
  ctx.stroke();

  // Halley sweeping dashed orbit curve.
  const halleySpot = spotInLayout(layout, "halley");
  ctx.strokeStyle = "rgba(156, 232, 255, 0.4)";
  ctx.lineWidth = 3;
  for (let i = 0; i <= 40; i += 2) {
    const [ax, ay] = halleyCurvePoint(i / 40, halleySpot, W, H);
    const [bx, by] = halleyCurvePoint((i + 1) / 40, halleySpot, W, H);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }

  // Halley comet tail glow triangles (away from Sun).
  const [outer, inner] = halleyTailTriangles(halleySpot, sunSpot);
  ctx.fillStyle = "rgba(156, 232, 255, 0.1)";
  ctx.beginPath();
  ctx.moveTo(outer[0]!, outer[1]!);
  ctx.lineTo(outer[2]!, outer[3]!);
  ctx.lineTo(outer[4]!, outer[5]!);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(156, 232, 255, 0.16)";
  ctx.beginPath();
  ctx.moveTo(inner[0]!, inner[1]!);
  ctx.lineTo(inner[2]!, inner[3]!);
  ctx.lineTo(inner[4]!, inner[5]!);
  ctx.closePath();
  ctx.fill();

  // Asteroid belt rocks.
  const rockImg = textureSourceImage(scene, "spaceArt:asteroid");
  if (rockImg) {
    ctx.save();
    ctx.globalAlpha = 0.92;
    for (const rock of layout.beltRocks) {
      ctx.drawImage(rockImg, rock.x - rock.size / 2, rock.y - rock.size / 2, rock.size, rock.size);
    }
    ctx.restore();
  }

  // All non-belt celestial body icons at exact scene positions & sizes.
  for (const sp of layout.spots) {
    if (sp.id === "kisbolygoov" || sp.size <= 0) continue;
    const img = textureSourceImage(scene, `spaceArt:${bodyIconFor(sp.id)}`);
    if (img) ctx.drawImage(img, sp.x - sp.size / 2, sp.y - sp.size / 2, sp.size, sp.size);
  }
}

function bodyIconFor(id: string): string {
  return CELESTIAL_BODY_BY_ID[id]?.icon ?? id;
}

export function buildSkySourceCanvas(scene: Phaser.Scene, layout: SolarLayoutResult): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(layout.width);
  canvas.height = Math.round(layout.height);
  drawPureSkyIntoContext(canvas.getContext("2d")!, scene, layout);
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

interface RunTiltOptions {
  readonly scene: Phaser.Scene;
  readonly direction: SkyPanDirection;
  readonly mapImg: HTMLImageElement;
  readonly skyCanvas: HTMLCanvasElement;
  readonly logicalW: number;
  readonly logicalH: number;
  readonly onComplete: () => void;
}

/**
 * Inverse full-bleed scanline renderer: for every destination row band we compute
 * its direction in the world at camera pitch `alpha` and sample the corresponding
 * source row from Map (below horizon seam) or pure Sky (above horizon seam), drawn
 * full-bleed across the entire viewport width. A rotating camera's field of view
 * never sees "outside the world", so there are zero gaps, wedges or sawtooth edges,
 * and endpoints at pitch 0 and alphaFinal are exact 1:1 images.
 */
function drawTiltFrame(
  ctx: CanvasRenderingContext2D,
  tex: Phaser.Textures.CanvasTexture,
  g: SkyTiltGeometry,
  mapImg: HTMLImageElement,
  skyCanvas: HTMLCanvasElement,
  alpha: number,
  glowStrength: number,
): void {
  const mapSrcW = mapImg.naturalWidth || mapImg.width || g.width;
  const mapSrcH = mapImg.naturalHeight || mapImg.height || g.height;
  const count = Math.ceil(g.height / BAND_PX);

  ctx.save();
  ctx.globalAlpha = 1;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "medium";
  ctx.fillStyle = "#101B44";
  ctx.fillRect(0, 0, g.width, g.height);

  const mapRowAt = (ys: number): number => {
    const betaDest = alpha + Math.atan((g.cy - ys) / g.f);
    return g.cy - g.f * Math.tan(betaDest);
  };
  const skyRowAt = (ys: number): number => {
    const betaDest = alpha + Math.atan((g.cy - ys) / g.f);
    const yFit = g.cy - g.f * Math.tan(betaDest - g.alphaFinal);
    return (yFit / g.height) * skyCanvas.height;
  };

  for (let i = 0; i < count; i += 1) {
    const yTop = i * BAND_PX;
    const yMid = yTop + BAND_PX * 0.5;
    const yMap = mapRowAt(yMid);


    if (yMap >= 0) {
      // Map row — full-bleed draw from cached map frame.
      const ym0 = mapRowAt(yTop);
      const ym1 = mapRowAt(Math.min(g.height, yTop + BAND_PX));
      const srcCenter = (ym0 + ym1) * 0.5;
      let sh = Math.max(0.8, Math.abs(ym1 - ym0) * (mapSrcH / g.height));
      if (sh > mapSrcH) sh = mapSrcH;
      const syCenter = srcCenter * (mapSrcH / g.height);
      const sy = Math.max(0, Math.min(mapSrcH - sh, syCenter - sh * 0.5));

      // Cylindrical-panorama horizontal mapping keeps vertical columns straight (no sideways drift).
      ctx.drawImage(mapImg, 0, sy, mapSrcW, sh, 0, yTop, g.width, BAND_PX + 0.35);
    } else {
      // Sky row above horizon seam — full-bleed from full-viewport pure sky canvas.
      const skyW = skyCanvas.width;
      const skyH = skyCanvas.height;
      const ys0 = skyRowAt(yTop);
      const ys1 = skyRowAt(yTop + BAND_PX);
      const rawCenter = (ys0 + ys1) * 0.5;
      const sh = Math.max(0.8, Math.min(skyH, Math.abs(ys1 - ys0) || BAND_PX));
      const sy = Math.max(0, Math.min(skyH - sh, rawCenter - sh * 0.5));
      ctx.drawImage(skyCanvas, 0, sy, skyW, sh, 0, yTop, g.width, BAND_PX + 0.35);
    }
  }

  // Soft golden-hour → twilight horizon glow along the moving seam between islands and sky.
  // Envelope sin(π·p) is 0 at start and end so endpoints stay pixel-identical to real scenes.
  if (glowStrength > 0.003) {
    const ySeam = g.cy - g.f * Math.tan(Math.max(-1.35, Math.min(1.35, SKY_PAN_HALF_FOV_RAD - alpha)));
    const glowTop = ySeam - 110;
    const glowH = 160;
    if (glowTop + glowH > 0 && glowTop < g.height) {
      const grad = ctx.createLinearGradient(0, glowTop, 0, glowTop + glowH);
      grad.addColorStop(0, "rgba(120, 72, 180, 0)");
      grad.addColorStop(0.32, `rgba(168, 108, 196, ${(0.34 * glowStrength).toFixed(3)})`);
      grad.addColorStop(0.62, `rgba(255, 190, 128, ${(0.46 * glowStrength).toFixed(3)})`);
      grad.addColorStop(0.85, `rgba(255, 218, 150, ${(0.28 * glowStrength).toFixed(3)})`);
      grad.addColorStop(1, "rgba(255, 218, 150, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, glowTop, g.width, glowH);
    }
  }

  ctx.restore();
  tex.refresh();
}

function runTiltAnimation(opts: RunTiltOptions): boolean {
  const { scene, direction, mapImg, skyCanvas, logicalW, logicalH, onComplete } = opts;
  const g = skyTiltGeometry(logicalW, logicalH);
  const texKey = `sky-tilt-frame:${scene.scene.key}:${Date.now()}`;

  const canvasTex = scene.textures.createCanvas(texKey, Math.round(logicalW), Math.round(logicalH));
  if (!canvasTex) return false;
  const ctx = canvasTex.getContext();

  const viewW = scene.scale.width || logicalW;
  const viewH = scene.scale.height || logicalH;
  const overlayImg = scene.add
    .image(viewW / 2, viewH / 2, texKey)
    .setDisplaySize(viewW, viewH)
    .setDepth(10000);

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
    activePan = false;
  };

  const renderProgress = (t: number): void => {
    const clamped = Math.max(0, Math.min(1, t));
    const alpha = skyTiltPitch(direction, clamped, g.alphaFinal);
    const envelope = direction === "up" ? Math.sin(Math.PI * clamped) : Math.sin(Math.PI * (1 - clamped));
    drawTiltFrame(ctx, canvasTex, g, mapImg, skyCanvas, alpha, envelope);
  };

  const finish = (): void => {
    if (finished) return;
    finished = true;
    onComplete();
    fallbackCleanupTimer = window.setTimeout(() => {
      if (!cleaned && !scene.scene.isActive()) cleanup();
    }, 300);
  };

  safetyTimer = window.setTimeout(finish, SKY_PAN_DURATION_MS + 4000);

  renderProgress(0);
  if (scene.input) scene.input.enabled = false;
  gameState.patchSnapshot({ skyTilt: direction });
  scene.events.once("shutdown", cleanup);

  const progressObj = { t: 0 };
  scene.tweens.add({
    targets: progressObj,
    t: 1,
    duration: SKY_PAN_DURATION_MS,
    ease: "Linear",
    onUpdate: () => {
      if (cleaned) return;
      renderProgress(progressObj.t);
    },
    onComplete: () => {
      renderProgress(1);
      finish();
    },
  });

  return true;
}

export function panUpToSky(fromScene: Phaser.Scene, refs: readonly ImageAssetRef[]): void {
  if (activePan) return;
  activePan = true;
  const game = fromScene.game;
  gameState.audio.playSfx("ui_button", 0.5);

  void (async () => {
    try {
      // Warm textures FIRST while islands map stays live, interactive and visible.
      await loadImages(fromScene.textures, refs);
      if (!activePan || !fromScene.scene.isActive()) {
        activePan = false;
        return;
      }

      const logicalW = fromScene.scale.width || 1280;
      const logicalH = fromScene.scale.height || 720;
      const mapImg = await captureGameFrame(game);
      lastMapFrame = { img: mapImg, logicalW, logicalH };
      const layout = computeSolarLayout(logicalW, logicalH);
      const skyCanvas = buildSkySourceCanvas(fromScene, layout);
      gameState.audio.playSfx("wind", 0.35);
      gameState.audio.setMusic(null);

      const ok = runTiltAnimation({
        scene: fromScene,
        direction: "up",
        mapImg,
        skyCanvas,
        logicalW,
        logicalH,
        onComplete: () => {
          fromScene.scene.start("SolarSystem", { revealUi: true });
        },
      });
      if (!ok) {
        activePan = false;
        fromScene.scene.start("SolarSystem", { revealUi: false });
      }
    } catch {
      activePan = false;
      if (fromScene.scene.isActive()) {
        if (fromScene.input) fromScene.input.enabled = true;
        fromScene.scene.start("SolarSystem", { revealUi: false });
      }
    }
  })();
}

export function panDownToMap(fromScene: Phaser.Scene): void {
  if (activePan) return;
  gameState.audio.stopVoice(20);

  // Fallback (e.g. direct entry without prior map pan): warm switch back to map.
  if (!lastMapFrame) {
    fromScene.scene.start("Map");
    return;
  }

  const curW = fromScene.scale.width || lastMapFrame.logicalW;
  const curH = fromScene.scale.height || lastMapFrame.logicalH;
  if (Math.abs(curW - lastMapFrame.logicalW) > 2 || Math.abs(curH - lastMapFrame.logicalH) > 2) {
    // Viewport changed while exploring space — return directly on the fresh live map.
    fromScene.scene.start("Map");
    return;
  }

  activePan = true;
  try {
    const layout = computeSolarLayout(lastMapFrame.logicalW, lastMapFrame.logicalH);
    const skyCanvas = buildSkySourceCanvas(fromScene, layout);
    gameState.audio.playSfx("wind", 0.3);

    const ok = runTiltAnimation({
      scene: fromScene,
      direction: "down",
      mapImg: lastMapFrame.img,
      skyCanvas,
      logicalW: lastMapFrame.logicalW,
      logicalH: lastMapFrame.logicalH,
      onComplete: () => {
        fromScene.scene.start("Map");
      },
    });
    if (!ok) {
      activePan = false;
      fromScene.scene.start("Map");
    }
  } catch {
    activePan = false;
    fromScene.scene.start("Map");
  }
}

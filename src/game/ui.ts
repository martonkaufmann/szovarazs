import Phaser from "phaser";
import { gameState, type Hotspot } from "./GameContext.ts";
import { shouldShowFullscreenButton, toggleFullscreenSafe } from "../pwa/fullscreen.ts";
import { upperWord } from "../logic/textDisplay.ts";

export const FONT_FAMILY = '"Baloo 2", "Nunito", system-ui, sans-serif';

export interface TextStyleOpts {
  weight?: "bold" | "normal";
  align?: "left" | "center" | "right";
  stroke?: string;
  strokeThickness?: number;
  wrapWidth?: number;
  originX?: number;
  originY?: number;
  lineSpacing?: number;
}

export function txt(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  size: number,
  color = "#3D2C20",
  opts: TextStyleOpts = {},
): Phaser.GameObjects.Text {
  const style: Phaser.Types.GameObjects.Text.TextStyle = {
    fontFamily: FONT_FAMILY,
    fontSize: `${size}px`,
    color,
    fontStyle: opts.weight ?? "bold",
    align: opts.align ?? "center",
  };
  if (opts.stroke) {
    style.stroke = opts.stroke;
    style.strokeThickness = opts.strokeThickness ?? 4;
  }
  if (opts.wrapWidth) style.wordWrap = { width: opts.wrapWidth, useAdvancedWrap: true };
  if (opts.lineSpacing !== undefined) style.lineSpacing = opts.lineSpacing;
  const t = scene.add.text(x, y, text, style);
  t.setOrigin(opts.originX ?? 0.5, opts.originY ?? 0.5);
  return t;
}

export interface CardOpts {
  radius?: number;
  fill?: number;
  alpha?: number;
  stroke?: number;
  strokeWidth?: number;
  shadow?: boolean;
}

/** Draw a rounded card centred at (0,0) into a Graphics object. */
export function drawCard(g: Phaser.GameObjects.Graphics, w: number, h: number, opts: CardOpts = {}): void {
  const { radius = 28, fill = 0xfffbf3, alpha = 1, stroke, strokeWidth = 0, shadow = true } = opts;
  if (shadow) {
    g.fillStyle(0x4a3728, 0.14 * alpha);
    g.fillRoundedRect(-w / 2 + 4, -h / 2 + 8, w, h, radius);
  }
  g.fillStyle(fill, alpha);
  g.fillRoundedRect(-w / 2, -h / 2, w, h, radius);
  if (stroke !== undefined && strokeWidth > 0) {
    g.lineStyle(strokeWidth, stroke, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, radius);
  }
}

/** Create a Graphics-backed card container at logical (x, y). */
export function addCard(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: CardOpts = {},
  depth = 0,
): { container: Phaser.GameObjects.Container; g: Phaser.GameObjects.Graphics } {
  const container = scene.add.container(x, y);
  const g = scene.add.graphics();
  drawCard(g, w, h, opts);
  container.add(g);
  container.setDepth(depth);
  return { container, g };
}

export interface IconButtonOpts {
  x: number;
  y: number;
  icon: string;
  size: number;
  onClick: () => void;
  hotspot?: string;
  meta?: Record<string, unknown>;
  depth?: number;
  sound?: boolean | string;
  alpha?: number;
  pulse?: boolean;
}

export function addIconButton(scene: Phaser.Scene, opts: IconButtonOpts): Phaser.GameObjects.Container {
  const { x, y, icon, size, onClick, hotspot, meta, depth = 40, sound = true, alpha = 1, pulse = false } = opts;
  const c = scene.add.container(x, y);
  c.setDepth(depth).setAlpha(alpha);
  const img = scene.add.image(0, 0, `ui:${icon}`).setDisplaySize(size, size);
  c.add(img);
  // NOTE: no setSize() here — containers then use centered local hit shapes.
  c.setInteractive(new Phaser.Geom.Circle(0, 0, size * 0.46), Phaser.Geom.Circle.Contains);
  c.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
    if (sound === true) gameState.audio.playSfx("ui_button");
    else if (typeof sound === "string") gameState.audio.playSfx(sound);
    scene.tweens.add({ targets: c, scaleX: 0.92, scaleY: 0.92, duration: 70, yoyo: true, ease: "Sine.InOut" });
    onClick();
  });
  if (pulse) {
    scene.tweens.add({ targets: c, scale: 1.06, duration: 720, yoyo: true, repeat: -1, ease: "Sine.InOut" });
  }
  if (hotspot) {
    gameState.addHotspot(scene.scene.key, { id: hotspot, x, y, r: size * 0.48, meta });
  }
  return c;
}

export interface FullscreenButtonOpts {
  x: number;
  y: number;
  size?: number;
  hotspot?: string;
  depth?: number;
}

function drawFullscreenIcon(g: Phaser.GameObjects.Graphics, fullscreen: boolean): void {
  g.clear();
  g.lineStyle(4.5, 0x3d2c20, 1);
  const corners: ReadonlyArray<readonly [number, number]> = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  for (const [sx, sy] of corners) {
    if (fullscreen) {
      // Inward arrows (exit fullscreen).
      const tipX = sx * 5;
      const tipY = sy * 5;
      g.lineBetween(sx * 13, sy * 13, tipX, tipY);
      g.lineBetween(tipX, tipY, sx * 12, tipY);
      g.lineBetween(tipX, tipY, tipX, sy * 12);
    } else {
      // Outward arrows (enter fullscreen).
      const tipX = sx * 13;
      const tipY = sy * 13;
      g.lineBetween(sx * 4, sy * 4, tipX, tipY);
      g.lineBetween(tipX, tipY, sx * 5, tipY);
      g.lineBetween(tipX, tipY, tipX, sy * 5);
    }
  }
}

/**
 * Toggle fullscreen button (shown on Title and Map screens). Must run its
 * request synchronously in pointerup — touch browsers reject pointerdown/timer
 * requests for lacking transient user activation. Hidden when the Fullscreen
 * API is unavailable or the installed PWA is already in OS fullscreen mode.
 */
export function addFullscreenButton(scene: Phaser.Scene, opts: FullscreenButtonOpts): Phaser.GameObjects.Container | null {
  const { x, y, size = 64, hotspot: hotspotId = "fullscreen-toggle", depth = 45 } = opts;
  const media = typeof window.matchMedia === "function" ? window.matchMedia("(display-mode: fullscreen)") : null;
  const show = shouldShowFullscreenButton({
    apiAvailable: scene.scale.fullscreen.available,
    fullscreenEnabled: document.fullscreenEnabled !== false,
    displayModeFullscreen: media?.matches ?? false,
  });
  if (!show) return null;

  const c = scene.add.container(x, y).setDepth(depth);
  const bg = scene.add.graphics();
  const icon = scene.add.graphics();
  const radius = size * 0.44;
  bg.fillStyle(0x4a3728, 0.14);
  bg.fillCircle(0, 4, radius + 2);
  bg.fillStyle(0xfffbf3, 0.98);
  bg.fillCircle(0, 0, radius);
  bg.lineStyle(4, 0xffd23f, 1);
  bg.strokeCircle(0, 0, radius);
  c.add([bg, icon]);

  const render = (): void => {
    const isFullscreen = scene.scale.isFullscreen;
    drawFullscreenIcon(icon, isFullscreen);
    gameState.updateHotspot(hotspotId, { meta: { isFullscreen } });
  };
  render();

  c.setInteractive(new Phaser.Geom.Circle(0, 0, radius + 5), Phaser.Geom.Circle.Contains);
  c.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (pointer: Phaser.Input.Pointer) => {
    if (pointer.rightButtonDown()) return;
    scene.tweens.add({ targets: c, scaleX: 0.93, scaleY: 0.93, duration: 70, yoyo: true, ease: "Sine.InOut" });
  });
  c.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, (pointer: Phaser.Input.Pointer) => {
    if (pointer.rightButtonReleased()) return;
    gameState.audio.playSfx("ui_button", 0.5);
    const fs = scene.scale.fullscreen;
    const targetEl = document.getElementById("app") ?? document.documentElement;
    // Keep the request synchronous inside pointerup for touch activation.
    void toggleFullscreenSafe({
      isFullscreen: scene.scale.isFullscreen,
      requestMethod: fs.request,
      cancelMethod: fs.cancel,
      target: targetEl as unknown as Record<string, unknown>,
      doc: document as unknown as Record<string, unknown>,
    });
  });

  hotspot(scene, { id: hotspotId, x, y, r: radius + 8, meta: { isFullscreen: scene.scale.isFullscreen } });

  const onFullscreenChange = (): void => render();
  scene.scale.on(Phaser.Scale.Events.ENTER_FULLSCREEN, onFullscreenChange);
  scene.scale.on(Phaser.Scale.Events.LEAVE_FULLSCREEN, onFullscreenChange);
  scene.scale.on(Phaser.Scale.Events.FULLSCREEN_FAILED, onFullscreenChange);
  scene.scale.on(Phaser.Scale.Events.FULLSCREEN_UNSUPPORTED, onFullscreenChange);
  document.addEventListener("fullscreenchange", onFullscreenChange);
  document.addEventListener("webkitfullscreenchange", onFullscreenChange);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.scale.off(Phaser.Scale.Events.ENTER_FULLSCREEN, onFullscreenChange);
    scene.scale.off(Phaser.Scale.Events.LEAVE_FULLSCREEN, onFullscreenChange);
    scene.scale.off(Phaser.Scale.Events.FULLSCREEN_FAILED, onFullscreenChange);
    scene.scale.off(Phaser.Scale.Events.FULLSCREEN_UNSUPPORTED, onFullscreenChange);
    document.removeEventListener("fullscreenchange", onFullscreenChange);
    document.removeEventListener("webkitfullscreenchange", onFullscreenChange);
    scene.tweens.killTweensOf(c);
    if (c.active) c.destroy(true);
  });

  return c;
}

/** Register a hotspot helper that does not require touching gameState directly. */
export function hotspot(scene: Phaser.Scene, item: Hotspot): void {
  gameState.addHotspot(scene.scene.key, item);
}

/** Show a floating uppercase written-word badge above an object (reading reinforcement). */
export function showWordBadge(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  opts: { color?: number; durationMs?: number; fontSize?: number } = {},
): Phaser.GameObjects.Container {
  const { color = 0xfffbf3, durationMs = 1500, fontSize = 44 } = opts;
  const label = txt(scene, 0, -2, upperWord(text), fontSize, "#3D2C20");
  const w = Math.max(140, label.width + 64);
  const h = label.height + 32;
  // Wide uppercase pills stay fully on screen even above edge island spots.
  const cx = Phaser.Math.Clamp(x, w / 2 + 16, 1280 - w / 2 - 16);
  const c = scene.add.container(cx, y).setDepth(70);
  const g = scene.add.graphics();
  drawCard(g, w, h, { radius: h / 2, fill: color, stroke: 0xffd23f, strokeWidth: 5 });
  c.add(g);
  c.add(label);
  c.setScale(0.5);
  c.setAlpha(0);
  scene.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 220, ease: "Back.Out" });
  scene.time.delayedCall(durationMs, () => {
    if (!c.active) return;
    scene.tweens.add({ targets: c, alpha: 0, y: y - 18, duration: 320, ease: "Cubic.In", onComplete: () => c.destroy() });
  });
  return c;
}

export interface DotsOpts {
  total: number;
  filled: number;
  color: number;
  cx?: number;
  cy?: number;
  radius?: number;
  gap?: number;
  emptyFill?: number;
  emptyAlpha?: number;
  stroke?: number;
}

/** Draw progress dots (relative to 0,0) into a Graphics object. */
export function drawDots(g: Phaser.GameObjects.Graphics, opts: DotsOpts): void {
  const { total, filled, color, cx = 0, cy = 0, radius = 11, gap = 26, emptyFill = 0xffffff, emptyAlpha = 0.72, stroke = 0x8a7462 } = opts;
  const start = cx - ((total - 1) * gap) / 2;
  for (let i = 0; i < total; i += 1) {
    const x = start + i * gap;
    if (i < filled) {
      g.fillStyle(color, 1);
      g.fillCircle(x, cy, radius);
      g.lineStyle(3, 0xffffff, 0.95);
      g.strokeCircle(x, cy, radius);
    } else {
      g.fillStyle(emptyFill, emptyAlpha);
      g.fillCircle(x, cy, radius);
      g.lineStyle(3, 0x8a7462, 0.45);
      g.strokeCircle(x, cy, radius);
    }
  }
}

/** Set the page backdrop behind the 16:9 canvas so letterboxing blends naturally. */
export function setPageBackdrop(sky: string, ground: string, bgName?: string): void {
  const root = document.documentElement;
  root.style.setProperty("--scene-sky", sky);
  root.style.setProperty("--scene-ground", ground);
  root.style.setProperty("--scene-bg-image", bgName ? `url("${assetUrl(`bg/${bgName}.png`)}")` : "none");
  document.body.dataset.backdrop = "scene";
}

/** Slightly scale a container on press (tactile feedback helper). */
export function pressBounce(scene: Phaser.Scene, target: Phaser.GameObjects.Container | Phaser.GameObjects.Image): void {
  scene.tweens.add({ targets: target, scaleX: target.scaleX * 0.92, scaleY: target.scaleY * 0.92, duration: 70, yoyo: true, ease: "Sine.InOut" });
}

/** Browser speech-synthesis is NOT used for phonemes; helper for safe asset URLs only. */
export function assetUrl(path: string): string {
  return new URL(`./assets/${path}`, document.baseURI).href;
}

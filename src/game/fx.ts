// Lightweight tweened sprite bursts — works identically on WebGL and Canvas.
import Phaser from "phaser";
import { gameState } from "./GameContext.ts";

const BURST_TEXTURES = ["fx:star4", "fx:star5", "fx:sparkle", "fx:dot"];

function pick<T>(arr: readonly T[], i: number): T {
  return arr[i % arr.length]!;
}

export interface BurstOptions {
  count?: number;
  radius?: number;
  life?: number;
  colors?: number[];
  scale?: number;
  depth?: number;
  textures?: readonly string[];
}

/** Radial sparkle burst from (x, y). */
export function burstStars(scene: Phaser.Scene, x: number, y: number, opts: BurstOptions = {}): void {
  const { count = 12, radius = 150, life = 650, colors, scale = 0.8, depth = 80, textures = BURST_TEXTURES } = opts;
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.7;
    const dist = radius * (0.45 + Math.random() * 0.55);
    const tex = pick(textures, i + Math.floor(Math.random() * textures.length));
    const img = scene.add.image(x, y, tex);
    img.setDepth(depth).setAlpha(0.95);
    const s = scale * (0.55 + Math.random() * 0.65);
    img.setScale(s);
    if (colors && colors.length > 0) img.setTint(pick(colors, i));
    const tx = x + Math.cos(angle) * dist;
    const ty = y + Math.sin(angle) * dist - 24;
    scene.tweens.add({
      targets: img,
      x: tx,
      y: ty,
      angle: (Math.random() - 0.5) * 220,
      scale: s * 0.25,
      alpha: 0,
      duration: life * (0.75 + Math.random() * 0.4),
      ease: "Cubic.Out",
      onComplete: () => img.destroy(),
    });
  }
}

/** Gentle upward sparkle trail at a point (for tiles / badges). */
export function sparkleAt(scene: Phaser.Scene, x: number, y: number, color?: number): void {
  burstStars(scene, x, y, { count: 5, radius: 46, life: 430, scale: 0.55, colors: color ? [color, 0xffe27a, 0xffffff] : [0xffe27a, 0xffffff] });
}

/** Confetti rain from the top of the logical screen for celebrations. */
export function confettiRain(scene: Phaser.Scene, durationMs = 1600): void {
  const colors = [0xff8c7a, 0xffd23f, 0x6cc655, 0x7ba8ff, 0xf195ce, 0x5cc8a8];
  const spawnEvery = 90;
  const total = Math.max(1, Math.floor(durationMs / spawnEvery));
  for (let i = 0; i < total; i += 1) {
    scene.time.delayedCall(i * spawnEvery, () => {
      if (!scene.scene.isActive()) return;
      const x = 60 + Math.random() * 1160;
      const tex = pick(BURST_TEXTURES, i);
      const img = scene.add.image(x, -20, tex).setDepth(90);
      img.setScale(0.45 + Math.random() * 0.5).setTint(pick(colors, i));
      scene.tweens.add({
        targets: img,
        y: 760,
        x: x + (Math.random() - 0.5) * 180,
        angle: 180 + Math.random() * 360,
        duration: 1700 + Math.random() * 900,
        ease: "Sine.In",
        onComplete: () => img.destroy(),
      });
    });
  }
}

/** Floating "Zzz" sprites for sleeping islands / locked buttons. */
export function zzzSprites(scene: Phaser.Scene, x: number, y: number, count = 3): Phaser.GameObjects.Image[] {
  const out: Phaser.GameObjects.Image[] = [];
  for (let i = 0; i < count; i += 1) {
    const img = scene.add.image(x + i * 14, y - i * 24, "fx:z");
    img.setScale(0.45 + i * 0.12).setAlpha(0.25 + i * 0.2).setDepth(20);
    img.setAngle(-8 + i * 6);
    scene.tweens.add({
      targets: img,
      y: img.y - 24,
      alpha: { from: 0.1, to: 0.75 },
      duration: 1500 + i * 300,
      delay: i * 420,
      yoyo: true,
      repeat: -1,
      ease: "Sine.InOut",
    });
    out.push(img);
  }
  return out;
}

/** Helper for E2E-visible audio/music hooks */
export function setMusicForIsland(islandId: string | null): void {
  gameState.audio.setMusic(islandId);
}

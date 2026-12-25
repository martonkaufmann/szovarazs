// Lightweight tweened sprite bursts — works identically on WebGL and Canvas.
import Phaser from "phaser";
import { gameState } from "./GameContext.ts";
import { planFireworks, type FireworkShellPlan, type FireworksOptions } from "../logic/fireworksPlan.ts";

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

export interface FireworksShowOptions extends FireworksOptions {
  depth?: number;
}

/**
 * Word-completion fireworks: rocket streaks launch from below and burst into
 * multi-color star rings + inner sparkle rings using tweened sprites.
 * Returns an idempotent cleanup function; also cleans up on scene shutdown.
 */
export function fireworksShow(scene: Phaser.Scene, opts: FireworksShowOptions = {}): () => void {
  const depth = opts.depth ?? 38;
  const shells = planFireworks(opts);
  let disposed = false;
  const timers = new Set<Phaser.Time.TimerEvent>();
  const objects = new Set<Phaser.GameObjects.Image | Phaser.GameObjects.Arc>();
  const tweens = new Set<Phaser.Tweens.Tween>();

  const onShutdown = (): void => cleanup();
  const cleanup = (): void => {
    if (disposed) return;
    disposed = true;
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, onShutdown);
    for (const timer of [...timers]) timer.remove(false);
    timers.clear();
    for (const tw of [...tweens]) tw.remove();
    tweens.clear();
    for (const obj of [...objects]) {
      if (obj.active) obj.destroy();
    }
    objects.clear();
  };
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, onShutdown);

  const track = <T extends Phaser.GameObjects.Image | Phaser.GameObjects.Arc>(obj: T): T => {
    objects.add(obj);
    return obj;
  };
  const free = (obj: Phaser.GameObjects.Image | Phaser.GameObjects.Arc): void => {
    objects.delete(obj);
    if (obj.active) obj.destroy();
  };

  interface FreeTweenProps {
    duration: number;
    delay?: number;
    ease?: string;
    alpha?: number;
    /** Fraction of the duration to stay opaque before fading (0 = fade from start). */
    holdAlpha?: number;
    x?: number;
    y?: number;
    angle?: number;
    scale?: number;
    scaleX?: number;
    scaleY?: number;
  }

  const addFreeTween = (
    obj: Phaser.GameObjects.Image | Phaser.GameObjects.Arc,
    props: FreeTweenProps,
  ): void => {
    const { holdAlpha = 0, duration, delay = 0, alpha: alphaEnd, ...rest } = props;
    let fade: Phaser.Tweens.Tween | null = null;
    const mainProps: Record<string, unknown> = { ...rest, duration, delay };
    if (typeof alphaEnd === "number") {
      if (holdAlpha > 0) {
        // Keep burst particles bright, then fade quickly near the end of life.
        const hold = Math.round(duration * holdAlpha);
        fade = scene.tweens.add({
          targets: obj,
          alpha: alphaEnd,
          delay: delay + hold,
          duration: Math.max(1, duration - hold),
          ease: "Quad.In",
        });
        tweens.add(fade);
      } else {
        mainProps.alpha = alphaEnd;
      }
    }
    const tw = scene.tweens.add({
      targets: obj,
      ...mainProps,
      onComplete: () => {
        tweens.delete(tw);
        if (fade) {
          fade.remove();
          tweens.delete(fade);
        }
        free(obj);
      },
    } as Phaser.Types.Tweens.TweenBuilderConfig);
    tweens.add(tw);
  };

  const explode = (shell: FireworkShellPlan): void => {
    const { x, y } = shell.to;
    const flash = track(scene.add.circle(x, y, 18, 0xffffff, 0.85).setDepth(depth));
    addFreeTween(flash, {
      scaleX: 3.2,
      scaleY: 3.2,
      alpha: 0,
      duration: shell.flashDurationMs,
      ease: "Cubic.Out",
    });

    const rotation = Math.random() * Math.PI * 2;
    // Outer chrysanthemum ring: alternate between pure-white sparkle sprites
    // (tinted true to palette colors) and vivid solid-color ember circles.
    for (let k = 0; k < shell.outerCount; k += 1) {
      const angle = rotation + (Math.PI * 2 * k) / shell.outerCount + (Math.random() - 0.5) * 0.08;
      const radius = shell.burstRadius * (0.86 + Math.random() * 0.18);
      const color = shell.colors[k % 2]!;
      const tx = x + Math.cos(angle) * radius;
      const ty = y + Math.sin(angle) * radius + 22;
      const life = Math.round(shell.outerLifeMs * (0.85 + Math.random() * 0.25));
      if (k % 2 === 0) {
        const img = track(scene.add.image(x, y, "fx:sparkle"));
        img.setDepth(depth).setScale(0.95 + Math.random() * 0.35).setTint(color).setAlpha(0.98);
        addFreeTween(img, {
          x: tx,
          y: ty,
          angle: (Math.random() - 0.5) * 220,
          scale: 0.35,
          alpha: 0,
          holdAlpha: 0.55,
          duration: life,
          ease: "Cubic.Out",
        });
      } else {
        const ember = track(scene.add.circle(x, y, 4.5 + Math.random() * 2.5, color, 1).setDepth(depth).setAlpha(0.98));
        addFreeTween(ember, {
          x: tx,
          y: ty,
          scaleX: 0.25,
          scaleY: 0.25,
          alpha: 0,
          holdAlpha: 0.55,
          duration: life,
          ease: "Cubic.Out",
        });
      }
    }
    // Inner ring: small white twinkles + accent sparkles for depth.
    for (let k = 0; k < shell.innerCount; k += 1) {
      const angle = rotation + (Math.PI * 2 * k) / shell.innerCount + Math.PI / shell.innerCount;
      const radius = shell.burstRadius * (0.42 + Math.random() * 0.18);
      const isDot = k % 2 === 0;
      const img = track(scene.add.image(x, y, isDot ? "fx:dot" : "fx:sparkle"));
      img
        .setDepth(depth)
        .setScale(isDot ? 0.45 + Math.random() * 0.16 : 0.55 + Math.random() * 0.2)
        .setTint(isDot ? 0xffffff : shell.colors[1]!)
        .setAlpha(0.95);
      addFreeTween(img, {
        x: x + Math.cos(angle) * radius,
        y: y + Math.sin(angle) * radius + 10,
        angle: (Math.random() - 0.5) * 160,
        scale: 0.18,
        alpha: 0,
        holdAlpha: 0.5,
        duration: Math.round(shell.innerLifeMs * (0.85 + Math.random() * 0.2)),
        ease: "Cubic.Out",
      });
    }
  };

  const launchShell = (shell: FireworkShellPlan): void => {
    if (disposed || !scene.scene.isActive()) return;
    const rocket = track(scene.add.image(shell.from.x, shell.from.y, "fx:sparkle"));
    rocket.setDepth(depth).setScale(0.42).setTint(shell.colors[0]).setAlpha(0.95);
    // Two tiny trail sparks along the ascent.
    for (const [frac, delay] of [
      [0.35, 90],
      [0.65, 180],
    ] as const) {
      const trail = track(scene.add.image(shell.from.x, shell.from.y, "fx:dot"));
      trail.setDepth(depth - 1).setScale(0.3).setTint(shell.colors[1]).setAlpha(0.85);
      addFreeTween(trail, {
        x: shell.from.x + (shell.to.x - shell.from.x) * frac,
        y: shell.from.y + (shell.to.y - shell.from.y) * frac,
        duration: Math.round(shell.ascentMs * 0.45),
        delay,
        ease: "Quad.Out",
        alpha: 0.15,
      });
    }
    const ascent = scene.tweens.add({
      targets: rocket,
      x: shell.to.x,
      y: shell.to.y,
      duration: shell.ascentMs,
      ease: "Quad.Out",
      onComplete: () => {
        tweens.delete(ascent);
        free(rocket);
        if (disposed || !scene.scene.isActive()) return;
        explode(shell);
      },
    });
    tweens.add(ascent);
  };

  for (const shell of shells) {
    if (shell.delayMs <= 0) {
      launchShell(shell);
      continue;
    }
    const timer = scene.time.delayedCall(shell.delayMs, () => {
      timers.delete(timer);
      launchShell(shell);
    });
    timers.add(timer);
  }
  return cleanup;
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

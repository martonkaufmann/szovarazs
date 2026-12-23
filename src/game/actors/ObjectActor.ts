import Phaser from "phaser";
import { gameState } from "../GameContext.ts";
import { TIMING } from "../timing.ts";
import { burstStars } from "../fx.ts";
import type { WordDef } from "../../data/words.ts";
import { LayeredActor } from "./LayeredActor.ts";

type Tween = Phaser.Tweens.Tween;

/** A living word object with layered idle animation, hatching and reactions. */
export class ObjectActor extends LayeredActor {
  readonly word: WordDef;
  readonly baseX: number;
  readonly baseY: number;
  private idleTweens: Tween[] = [];
  private extraBaseY = 0;
  private blinkTimer: Phaser.Time.TimerEvent | null = null;
  private bobTween: Tween | null = null;

  constructor(scene: Phaser.Scene, x: number, y: number, word: WordDef, scale: number) {
    const meta = gameState.art?.objects[word.id];
    if (!meta) throw new Error(`Missing art metadata for ${word.id}`);
    super(scene, x, y, `obj:${word.id}`, meta, scale);
    this.word = word;
    this.baseX = x;
    this.baseY = y;
    this.extraBaseY = this.layers.extra?.y ?? 0;
    this.startIdle();
  }

  /** Start gentle perpetual idle motion (safe to call once). */
  startIdle(): void {
    const { scene } = this;
    const meta = this.layerMeta;
    const extra = this.layers.extra;
    if (meta.motion === "swing") {
      this.idleTweens.push(
        scene.tweens.add({ targets: this, angle: { from: -5, to: 5 }, duration: 1250, yoyo: true, repeat: -1, ease: "Sine.InOut" }),
      );
    } else if (meta.motion === "float") {
      this.bobTween = scene.tweens.add({ targets: this, y: this.baseY - 9, duration: 1700 + Math.random() * 500, yoyo: true, repeat: -1, ease: "Sine.InOut" });
      this.idleTweens.push(scene.tweens.add({ targets: this, angle: { from: -1.8, to: 1.8 }, duration: 2200, yoyo: true, repeat: -1, ease: "Sine.InOut" }));
    } else {
      this.bobTween = scene.tweens.add({ targets: this, y: this.baseY - 5, duration: 1400 + Math.random() * 500, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    }

    if (extra) {
      const anim = meta.extraAnim;
      const baseAngle = 0;
      if (anim === "spin") {
        this.idleTweens.push(scene.tweens.add({ targets: extra, angle: baseAngle + 360, duration: 18000, repeat: -1, ease: "Linear" }));
      } else if (anim === "flap") {
        this.idleTweens.push(scene.tweens.add({ targets: extra, angle: { from: -12, to: 12 }, duration: 300, yoyo: true, repeat: -1, ease: "Sine.InOut" }));
      } else if (anim === "wag") {
        this.idleTweens.push(scene.tweens.add({ targets: extra, angle: { from: -9, to: 9 }, duration: 420, yoyo: true, repeat: -1, ease: "Sine.InOut" }));
      } else if (anim === "wave") {
        this.idleTweens.push(scene.tweens.add({ targets: extra, angle: { from: -14, to: 12 }, duration: 560, yoyo: true, repeat: -1, ease: "Sine.InOut" }));
      } else if (anim === "float") {
        this.idleTweens.push(scene.tweens.add({ targets: extra, y: this.extraBaseY - 7, duration: 1100, yoyo: true, repeat: -1, ease: "Sine.InOut" }));
      } else if (anim === "spinSoft") {
        this.idleTweens.push(scene.tweens.add({ targets: extra, angle: { from: -5, to: 5 }, duration: 1700, yoyo: true, repeat: -1, ease: "Sine.InOut" }));
      } else {
        this.idleTweens.push(scene.tweens.add({ targets: extra, angle: { from: -6, to: 6 }, duration: 650 + Math.random() * 250, yoyo: true, repeat: -1, ease: "Sine.InOut" }));
      }
    }
    this.scheduleBlink();
  }

  private scheduleBlink(): void {
    if (this.blinkTimer) this.blinkTimer.remove(false);
    this.blinkTimer = this.scene.time.delayedCall(2200 + Math.random() * 2800, () => {
      if (!this.scene || !this.active) return;
      this.blinkOnce();
      this.scheduleBlink();
    });
  }

  blinkOnce(): void {
    const eyes = this.layers.eyes;
    if (!eyes) return;
    const base = this.layerScale;
    this.scene.tweens.add({
      targets: eyes,
      scaleY: base * 0.12,
      duration: 70,
      yoyo: true,
      hold: 35,
      ease: "Sine.InOut",
    });
  }

  /** Drop-in hatch entrance. */
  hatchPop(delay = 0): Promise<void> {
    return new Promise((resolve) => {
      this.setScale(0);
      this.setAlpha(0);
      this.scene.tweens.add({
        targets: this,
        scaleX: 1,
        scaleY: 1,
        alpha: 1,
        delay,
        duration: 520,
        ease: "Back.Out",
        onComplete: () => resolve(),
      });
    });
  }

  /** Happy squash-and-stretch used when hatched / correct answers. */
  cheer(): void {
    const { scene } = this;
    scene.tweens.add({ targets: this, scaleX: 1.14, scaleY: 0.88, duration: 110, yoyo: true, ease: "Sine.InOut" });
    const extra = this.layers.extra;
    if (extra) {
      scene.tweens.add({ targets: extra, angle: extra.angle + 14, duration: 140, yoyo: true, ease: "Sine.InOut" });
    }
  }

  /** Bouncy reaction when the child taps a living object. */
  react(): void {
    const { scene } = this;
    scene.tweens.add({ targets: this, scaleX: 1.1, scaleY: 0.9, duration: 90, yoyo: true, ease: "Sine.InOut" });
    const extra = this.layers.extra;
    if (extra) {
      scene.tweens.add({ targets: extra, angle: extra.angle + 16, duration: 130, yoyo: true, ease: "Sine.InOut" });
    }
    burstStars(scene, this.x, this.y - 20, { count: 5, radius: 60, life: 430, scale: 0.55 });
  }

  override destroy(fromScene?: boolean): void {
    this.blinkTimer?.remove(false);
    this.blinkTimer = null;
    for (const tw of this.idleTweens) tw.remove();
    this.idleTweens = [];
    let active = true;
    try {
      active = !!this.scene;
    } catch {
      active = false;
    }
    if (active) {
      for (const tw of this.scene.tweens.getTweensOf(this)) tw.remove();
    }
    super.destroy(fromScene);
  }
}

/** Convenience: current hint timing constant export for scenes. */
export const HINT_MS = TIMING.varazsHintMs;

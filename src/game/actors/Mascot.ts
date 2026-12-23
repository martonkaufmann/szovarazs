import Phaser from "phaser";
import { gameState } from "../GameContext.ts";
import { burstStars } from "../fx.ts";
import { LayeredActor } from "./LayeredActor.ts";

/** Szikra — the friendly non-verbal firefly guide. */
export class Mascot extends LayeredActor {
  private baseX: number;
  private baseY: number;
  private bob: Phaser.Tweens.Tween | null = null;
  private wingTween: Phaser.Tweens.Tween | null = null;
  private blinkTimer: Phaser.Time.TimerEvent | null = null;
  private stationary: boolean;
  recentFlight: Phaser.Tweens.Tween | null = null;

  constructor(scene: Phaser.Scene, x: number, y: number, scale = 0.44, opts: { stationary?: boolean } = {}) {
    const meta = gameState.art?.mascot;
    if (!meta) throw new Error("Missing mascot metadata");
    super(scene, x, y, "mascot", meta, scale);
    this.baseX = x;
    this.baseY = y;
    this.stationary = opts.stationary ?? false;
    this.startIdle();
  }

  startIdle(): void {
    const extra = this.layers.extra;
    if (!this.stationary) {
      this.bob = this.scene.tweens.add({
        targets: this,
        y: this.baseY - 8,
        duration: 1350,
        yoyo: true,
        repeat: -1,
        ease: "Sine.InOut",
      });
    }
    if (extra) {
      this.wingTween = this.scene.tweens.add({
        targets: extra,
        angle: { from: -11, to: 11 },
        duration: 280,
        yoyo: true,
        repeat: -1,
        ease: "Sine.InOut",
      });
    }
    const blink = () => {
      this.blinkTimer = this.scene.time.delayedCall(2200 + Math.random() * 2600, () => {
        if (!this.active) return;
        const eyes = this.layers.eyes;
        if (eyes) {
          this.scene.tweens.add({ targets: eyes, scaleY: this.layerScale * 0.12, duration: 70, yoyo: true, hold: 40 });
        }
        blink();
      });
    };
    blink();
  }

  setHome(x: number, y: number): void {
    this.baseX = x;
    this.baseY = y;
    this.setPosition(x, y);
  }

  /** Fly smoothly to a point (stops at a hover offset). */
  flyTo(x: number, y: number, duration = 420): Promise<void> {
    if (this.stationary) return Promise.resolve();
    this.recentFlight?.remove();
    return new Promise((resolve) => {
      this.recentFlight = this.scene.tweens.add({
        targets: this,
        x,
        y,
        duration,
        ease: "Sine.InOut",
        onComplete: () => {
          this.recentFlight = null;
          resolve();
        },
      });
    });
  }

  /** Go back to the resting hover spot. */
  flyHome(duration = 380): void {
    if (this.stationary) return;
    void this.flyTo(this.baseX, this.baseY, duration);
  }

  cheer(): void {
    burstStars(this.scene, this.x, this.y, { count: 7, radius: 70, life: 520, scale: 0.6 });
    this.scene.tweens.add({ targets: this, angle: 360, duration: 620, ease: "Cubic.InOut", onComplete: () => this.setAngle(0) });
  }

  override destroy(fromScene?: boolean): void {
    this.blinkTimer?.remove(false);
    this.recentFlight?.remove();
    this.bob?.remove();
    this.wingTween?.remove();
    super.destroy(fromScene);
  }
}

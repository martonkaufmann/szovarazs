import Phaser from "phaser";
import { burstStars } from "../fx.ts";

/** Display box (px) at scale 1, tuned to match the previous mascot's visible footprint. */
const MASCOT_BOX = 300;

/** Szikra — the friendly non-verbal bee guide (Flaticon "Special Lineal color" bee). */
export class Mascot extends Phaser.GameObjects.Container {
  readonly image: Phaser.GameObjects.Image;
  readonly textureKey = "mascot:bee";
  private baseX: number;
  private baseY: number;
  private bob: Phaser.Tweens.Tween | null = null;
  private tiltTween: Phaser.Tweens.Tween | null = null;
  private stationary: boolean;
  recentFlight: Phaser.Tweens.Tween | null = null;

  constructor(scene: Phaser.Scene, x: number, y: number, scale = 0.44, opts: { stationary?: boolean } = {}) {
    super(scene, x, y);
    this.baseX = x;
    this.baseY = y;
    this.stationary = opts.stationary ?? false;
    this.image = scene.add.image(0, 0, this.textureKey).setDisplaySize(MASCOT_BOX * scale, MASCOT_BOX * scale);
    this.add(this.image);
    scene.add.existing(this);
    this.startIdle();
  }

  startIdle(): void {
    if (this.stationary) return;
    this.bob = this.scene.tweens.add({
      targets: this,
      y: this.baseY - 7,
      duration: 1350,
      yoyo: true,
      repeat: -1,
      ease: "Sine.InOut",
    });
    this.tiltTween = this.scene.tweens.add({
      targets: this.image,
      angle: { from: -3, to: 3 },
      duration: 1700,
      yoyo: true,
      repeat: -1,
      ease: "Sine.InOut",
    });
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
    this.recentFlight?.remove();
    this.bob?.remove();
    this.tiltTween?.remove();
    super.destroy(fromScene);
  }
}

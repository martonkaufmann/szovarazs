import Phaser from "phaser";
import { burstStars, sparkleAt } from "../fx.ts";

/** Opaque, closed magic pod: no silhouette hint, hatches only after a word is blended. */
export class MagicPod extends Phaser.GameObjects.Container {
  private wobbleTween: Phaser.GameObjects.Image;
  private baseX: number;
  private baseY: number;

  constructor(scene: Phaser.Scene, x: number, y: number, scale = 0.6) {
    super(scene, x, y);
    this.baseX = x;
    this.baseY = y;
    this.wobbleTween = scene.add.image(0, 0, "pod:pod").setScale(scale);
    this.add(this.wobbleTween);
    scene.add.existing(this);
    scene.tweens.add({
      targets: this.wobbleTween,
      angle: { from: -4, to: 4 },
      duration: 1500,
      yoyo: true,
      repeat: -1,
      ease: "Sine.InOut",
    });
    scene.tweens.add({
      targets: this.wobbleTween,
      scaleX: scale * 1.045,
      scaleY: scale * 0.965,
      duration: 1050,
      yoyo: true,
      repeat: -1,
      ease: "Sine.InOut",
    });
  }

  /** Wobble faster while the blended word is being spoken. */
  excite(): void {
    const { scene } = this;
    scene.tweens.add({ targets: this.wobbleTween, angle: 8, duration: 75, yoyo: true, repeat: 3, ease: "Sine.InOut" });
    sparkleAt(scene, this.x, this.y - 40);
  }

  /** Burst open: shake, flash, sparkle explosion, fade away. */
  burst(): Promise<void> {
    const { scene } = this;
    const img = this.wobbleTween;
    const baseScaleX = this.scaleX;
    const baseScaleY = this.scaleY;
    scene.tweens.killTweensOf(img);
    return new Promise((resolve) => {
      scene.tweens.add({
        targets: img,
        x: { from: -7, to: 7 },
        duration: 55,
        yoyo: true,
        repeat: 3,
        ease: "Sine.InOut",
        onComplete: () => {
          img.x = 0;
          burstStars(scene, this.baseX, this.baseY, { count: 22, radius: 210, life: 780, scale: 1.0 });
          burstStars(scene, this.baseX, this.baseY, { count: 10, radius: 120, life: 520, scale: 0.7, textures: ["fx:sparkle", "fx:dot"] });
          scene.tweens.add({
            targets: this,
            scaleX: baseScaleX * 1.32,
            scaleY: baseScaleY * 1.32,
            alpha: 0,
            duration: 260,
            ease: "Cubic.Out",
            onComplete: () => {
              this.destroy();
              resolve();
            },
          });
        },
      });
    });
  }
}

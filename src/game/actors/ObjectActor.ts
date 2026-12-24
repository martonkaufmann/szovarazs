import Phaser from "phaser";
import { burstStars } from "../fx.ts";
import type { WordDef } from "../../data/words.ts";

type Tween = Phaser.Tweens.Tween;

/**
 * A living word object rendered as one clean Flaticon PNG (`wordimg:<wordId>`)
 * inside a centred container. Default container scale is 1; the inner image is
 * sized relative to the legacy 320×320 actor footprint via `scale`.
 */
export class ObjectActor extends Phaser.GameObjects.Container {
  readonly word: WordDef;
  readonly image: Phaser.GameObjects.Image;
  readonly baseX: number;
  readonly baseY: number;
  readonly displayBox: number;
  private idleTweens: Tween[] = [];

  constructor(scene: Phaser.Scene, x: number, y: number, word: WordDef, scale: number) {
    super(scene, x, y);
    this.word = word;
    this.baseX = x;
    this.baseY = y;
    this.displayBox = 340 * scale;

    const img = scene.add.image(0, 0, `wordimg:${word.id}`);
    img.setDisplaySize(this.displayBox, this.displayBox);
    this.image = img;
    this.add(img);
    scene.add.existing(this);

    this.startIdle();
  }

  /** Gentle perpetual floating idle motion. */
  startIdle(): void {
    this.idleTweens.push(
      this.scene.tweens.add({
        targets: this,
        y: this.baseY - 5,
        duration: 1400 + Math.random() * 500,
        yoyo: true,
        repeat: -1,
        ease: "Sine.InOut",
      }),
    );
  }

  /** Pop-in hatch entrance (container returns to scale 1). */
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
    this.scene.tweens.add({ targets: this, scaleX: 1.14, scaleY: 0.88, duration: 110, yoyo: true, ease: "Sine.InOut" });
  }

  /** Bouncy reaction when the child taps a living object. */
  react(): void {
    const { scene } = this;
    scene.tweens.add({ targets: this, scaleX: 1.1, scaleY: 0.9, duration: 90, yoyo: true, ease: "Sine.InOut" });
    scene.tweens.add({ targets: this.image, angle: 10, duration: 110, yoyo: true, repeat: 1, ease: "Sine.InOut" });
    burstStars(scene, this.x, this.y - 20, { count: 5, radius: 60, life: 430, scale: 0.55 });
  }

  override destroy(fromScene?: boolean): void {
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
      for (const tw of this.scene.tweens.getTweensOf(this.image)) tw.remove();
    }
    super.destroy(fromScene);
  }
}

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
  private flightToken = 0;
  private pendingLegResolve: (() => void) | null = null;
  private headingTween: Phaser.Tweens.Tween | null = null;
  private spinTween: Phaser.Tweens.Tween | null = null;
  private facingFlight = false;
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

  /** Fly smoothly to a point (always settles its promise, even if superseded). */
  flyTo(x: number, y: number, duration = 420): Promise<void> {
    if (this.stationary) return Promise.resolve();
    return this.tweenPoint(x, y, duration);
  }

  private tweenPoint(x: number, y: number, duration: number, face = false): Promise<void> {
    if (face) this.faceToward(x, y, duration);
    this.recentFlight?.remove();
    this.pendingLegResolve?.();
    this.pendingLegResolve = null;
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        if (this.pendingLegResolve === finish) this.pendingLegResolve = null;
        resolve();
      };
      this.pendingLegResolve = finish;
      this.recentFlight = this.scene.tweens.add({
        targets: this,
        x,
        y,
        duration,
        ease: "Sine.InOut",
        onComplete: finish,
        onStop: finish,
      } as Phaser.Types.Tweens.TweenBuilderConfig);
    });
  }

  /** Playful flight through a set of waypoints, then back home. Resolves true only when completed. */
  flyAround(waypoints: ReadonlyArray<{ x: number; y: number }>, legDuration = 440): Promise<boolean> {
    const token = ++this.flightToken;
    this.spinTween?.remove();
    this.spinTween = null;
    this.image.setAngle(0);
    this.facingFlight = true;
    this.bob?.pause();
    this.tiltTween?.pause();
    const run = async (): Promise<boolean> => {
      for (const wp of waypoints) {
        if (token !== this.flightToken || !this.active) return false;
        await this.tweenPoint(wp.x, wp.y, legDuration, true);
        if (token !== this.flightToken || !this.active) return false;
      }
      await this.tweenPoint(this.baseX, this.baseY, legDuration, true);
      if (token !== this.flightToken || !this.active) return false;
      this.recentFlight = null;
      this.setPosition(this.baseX, this.baseY);
      this.resetFacing();
      return true;
    };
    return run();
  }

  /** Turn the bee's head (top of the PNG) toward (x, y) via the shortest arc. */
  private faceToward(x: number, y: number, duration: number): void {
    const dx = x - this.x;
    const dy = y - this.y;
    if (Math.hypot(dx, dy) < 4) return;
    this.facingFlight = true;
    this.tiltTween?.pause();
    const targetDeg = Phaser.Math.RadToDeg(Math.atan2(dy, dx)) + 90;
    const delta = Phaser.Math.Angle.WrapDegrees(targetDeg - this.image.angle);
    if (Math.abs(delta) < 0.5) return;
    this.headingTween?.remove();
    this.headingTween = this.scene.tweens.add({
      targets: this.image,
      angle: this.image.angle + delta,
      duration: Math.min(150, Math.max(60, duration * 0.4)),
      ease: "Sine.Out",
      onComplete: () => {
        this.headingTween = null;
      },
    });
  }

  /** Return smoothly to upright idle tilt/bob once the flight lands. */
  private resetFacing(): void {
    this.facingFlight = false;
    this.headingTween?.remove();
    this.headingTween = null;
    this.image.angle = Phaser.Math.Angle.WrapDegrees(this.image.angle);
    this.headingTween = this.scene.tweens.add({
      targets: this.image,
      angle: 0,
      duration: 180,
      ease: "Sine.Out",
      onComplete: () => {
        this.headingTween = null;
        if (!this.facingFlight && this.active) {
          this.tiltTween?.resume();
          this.bob?.resume();
        }
      },
    });
  }

  /**
   * Celebration flight to a newly unlocked island: fly right over the target,
   * perform a full 360° spin (on `image.angle`, resolving cleanly even if stopped),
   * hover briefly, then fly home and settle into idle. Resolves true only when completed.
   */
  celebrateIslandFlight(targetX: number, targetY: number, hooks?: { onSpinStart?: () => void }): Promise<boolean> {
    if (this.stationary) return Promise.resolve(false);
    const token = ++this.flightToken;
    this.spinTween?.remove();
    this.spinTween = null;
    this.bob?.pause();
    this.tiltTween?.pause();
    this.facingFlight = true;

    const run = async (): Promise<boolean> => {
      await this.tweenPoint(targetX, targetY - 18, 760, true);
      if (token !== this.flightToken || !this.active) return false;

      hooks?.onSpinStart?.();
      await new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          this.spinTween = null;
          resolve();
        };
        this.spinTween = this.scene.tweens.add({
          targets: this.image,
          angle: this.image.angle + 360,
          duration: 780,
          ease: "Sine.InOut",
          onComplete: finish,
          onStop: finish,
        } as Phaser.Types.Tweens.TweenBuilderConfig);
      });
      if (token !== this.flightToken || !this.active) return false;
      this.image.setAngle(0);

      await this.tweenPoint(targetX, targetY - 32, 260, false);
      if (token !== this.flightToken || !this.active) return false;

      await this.tweenPoint(this.baseX, this.baseY, 720, true);
      if (token !== this.flightToken || !this.active) return false;

      this.recentFlight = null;
      this.setPosition(this.baseX, this.baseY);
      this.image.setAngle(0);
      this.resetFacing();
      return true;
    };
    return run();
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
    this.flightToken += 1;
    this.pendingLegResolve?.();
    this.pendingLegResolve = null;
    this.recentFlight?.remove();
    this.headingTween?.remove();
    this.headingTween = null;
    this.spinTween?.remove();
    this.spinTween = null;
    this.bob?.remove();
    this.tiltTween?.remove();
    super.destroy(fromScene);
  }
}

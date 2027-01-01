import Phaser from "phaser";
import { burstStars } from "../fx.ts";
import { beeFlightPose, type BeeFacing } from "../../logic/beeFlight.ts";

/** Display box (px) at scale 1, tuned to match the previous mascot's visible footprint. */
const MASCOT_BOX = 300;

/**
 * Szikra — the friendly non-verbal bee guide (Flaticon "Kawaii Lineal color"
 * bee, Magnific 809052). The raw PNG faces right; rest facing defaults to
 * "left" (mirrored with `flipX`) and flight mirrors left/right with an upright
 * ±25° climb/dive tilt so wings and antennae stay on top.
 */
export class Mascot extends Phaser.GameObjects.Container {
  readonly image: Phaser.GameObjects.Image;
  readonly textureKey = "mascot:bee";
  private baseX: number;
  private baseY: number;
  private bob: Phaser.Tweens.Tween | null = null;
  private tiltTween: Phaser.Tweens.Tween | null = null;
  private stationary: boolean;
  private restFacing: BeeFacing;
  private flightToken = 0;
  private pendingLegResolve: (() => void) | null = null;
  private pendingFacingResolve: (() => void) | null = null;
  private pendingSpinResolve: (() => void) | null = null;
  private headingTween: Phaser.Tweens.Tween | null = null;
  private spinTween: Phaser.Tweens.Tween | null = null;
  private facingFlight = false;
  recentFlight: Phaser.Tweens.Tween | null = null;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    scale = 0.44,
    opts: { stationary?: boolean; restFacing?: BeeFacing } = {},
  ) {
    super(scene, x, y);
    this.baseX = x;
    this.baseY = y;
    this.stationary = opts.stationary ?? false;
    this.restFacing = opts.restFacing ?? "left";
    this.image = scene.add.image(0, 0, this.textureKey).setDisplaySize(MASCOT_BOX * scale, MASCOT_BOX * scale);
    // Raw 809052 PNG has its yellow smiling face on the right.
    this.image.setFlipX(this.restFacing === "left");
    this.add(this.image);
    scene.add.existing(this);
    this.startIdle();
  }

  /** Current horizontal facing derived from the image flip. */
  get facing(): BeeFacing {
    return this.image.flipX ? "left" : "right";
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

  /** Settle any pending reset-facing promise before removing its tween. */
  private clearHeadingTween(): void {
    const resolve = this.pendingFacingResolve;
    this.pendingFacingResolve = null;
    this.headingTween?.remove();
    this.headingTween = null;
    resolve?.();
  }

  /** Settle any pending spin promise before removing its tween. */
  private clearSpinTween(): void {
    const resolve = this.pendingSpinResolve;
    this.pendingSpinResolve = null;
    this.spinTween?.remove();
    this.spinTween = null;
    resolve?.();
  }

  private tweenPoint(x: number, y: number, duration: number, face = false): Promise<void> {
    if (face && !this.stationary) {
      const pose = beeFlightPose(x - this.x, y - this.y, this.facing);
      this.facingFlight = true;
      this.tiltTween?.pause();
      this.clearHeadingTween();
      if (pose.flipX !== this.image.flipX) this.image.setFlipX(pose.flipX);
      const current = Phaser.Math.Angle.WrapDegrees(this.image.angle);
      if (Math.abs(pose.angle - current) >= 0.5) {
        this.headingTween = this.scene.tweens.add({
          targets: this.image,
          angle: pose.angle,
          duration: Math.min(160, Math.max(80, duration * 0.35)),
          ease: "Sine.Out",
          onComplete: () => {
            this.headingTween = null;
          },
        });
      } else {
        this.image.setAngle(pose.angle);
      }
    }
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
    if (this.stationary) return Promise.resolve(false);
    const token = ++this.flightToken;
    this.clearHeadingTween();
    this.clearSpinTween();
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
      await this.resetFacing();
      if (token !== this.flightToken || !this.active) return false;
      return true;
    };
    return run();
  }

  /** Return smoothly to upright idle tilt/bob and rest facing once the flight lands. Never hangs. */
  private resetFacing(): Promise<void> {
    this.facingFlight = false;
    this.clearHeadingTween();
    this.image.setFlipX(this.restFacing === "left");
    const wrapped = Phaser.Math.Angle.WrapDegrees(this.image.angle);
    this.image.angle = wrapped;
    if (Math.abs(wrapped) < 0.01) {
      this.image.setAngle(0);
      if (this.active) {
        this.tiltTween?.resume();
        this.bob?.resume();
      }
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      let done = false;
      let tw: Phaser.Tweens.Tween | null = null;
      const finish = () => {
        if (done) return;
        done = true;
        if (this.pendingFacingResolve === finish) this.pendingFacingResolve = null;
        if (this.headingTween === tw) this.headingTween = null;
        resolve();
      };
      this.pendingFacingResolve = finish;
      tw = this.scene.tweens.add({
        targets: this.image,
        angle: 0,
        duration: 180,
        ease: "Sine.Out",
        onComplete: () => {
          finish();
          if (!this.facingFlight && this.active) {
            this.tiltTween?.resume();
            this.bob?.resume();
          }
        },
        onStop: finish,
      } as Phaser.Types.Tweens.TweenBuilderConfig);
      this.headingTween = tw;
    });
  }

  /**
   * Celebration flight to a newly unlocked island: fly right over the target,
   * perform a full 360° spin above it, hover briefly, then fly home upright and
   * settle facing left. Resolves true only when completed.
   */
  celebrateIslandFlight(targetX: number, targetY: number, hooks?: { onSpinStart?: () => void }): Promise<boolean> {
    if (this.stationary) return Promise.resolve(false);
    const token = ++this.flightToken;
    this.clearHeadingTween();
    this.clearSpinTween();
    this.bob?.pause();
    this.tiltTween?.pause();
    this.facingFlight = true;

    const run = async (): Promise<boolean> => {
      await this.tweenPoint(targetX, targetY - 18, 760, true);
      if (token !== this.flightToken || !this.active) return false;

      this.clearHeadingTween();
      this.image.setAngle(0);
      hooks?.onSpinStart?.();
      await new Promise<void>((resolve) => {
        let settled = false;
        let tw: Phaser.Tweens.Tween | null = null;
        const finish = () => {
          if (settled) return;
          settled = true;
          if (this.pendingSpinResolve === finish) this.pendingSpinResolve = null;
          if (this.spinTween === tw) this.spinTween = null;
          resolve();
        };
        this.pendingSpinResolve = finish;
        tw = this.scene.tweens.add({
          targets: this.image,
          angle: 360,
          duration: 780,
          ease: "Sine.InOut",
          onComplete: finish,
          onStop: finish,
        } as Phaser.Types.Tweens.TweenBuilderConfig);
        this.spinTween = tw;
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
      await this.resetFacing();
      if (token !== this.flightToken || !this.active) return false;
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
    this.clearHeadingTween();
    this.clearSpinTween();
    this.bob?.remove();
    this.tiltTween?.remove();
    super.destroy(fromScene);
  }
}

import Phaser from "phaser";

export interface TapHandHintOptions {
  /** Fingertip contact point in logical scene coordinates. */
  readonly x: number;
  readonly y: number;
  readonly depth?: number;
  readonly scale?: number;
  /** Number of press cycles before fading out; omit for an endless loop. */
  readonly cycles?: number;
  /** Called after a finite number of cycles has faded out (not on manual destroy). */
  readonly onFinished?: () => void;
}

export interface TapHandHint {
  readonly container: Phaser.GameObjects.Container;
  readonly active: boolean;
  destroy(): void;
}

const TAP_HOVER_PX = 14;
const TAP_PRESS_MS = 230;
const TAP_REPEAT_DELAY_MS = 520;

/**
 * Decorative pointing-hand hint: flies in toward (x, y), then taps with a ripple.
 * Purely visual — the container is never interactive.
 */
export function addTapHandHint(scene: Phaser.Scene, opts: TapHandHintOptions): TapHandHint {
  const depth = opts.depth ?? 70;
  const baseScale = opts.scale ?? 0.82;
  const cycles = opts.cycles ?? Number.POSITIVE_INFINITY;
  const hoverY = opts.y - TAP_HOVER_PX;

  const container = scene.add.container(opts.x + 118, opts.y + 76).setDepth(depth).setAlpha(0).setScale(baseScale * 0.82);
  // Flaticon "Tap" (Magnific, 603532). Origin is the index fingertip pad / tap-ring
  // center at (224, 112) on the 512px source so contact lands on the target icon/island.
  const handImg = scene.add
    .image(0, 0, "ui:hint_hand")
    .setOrigin(224 / 512, 112 / 512)
    .setDisplaySize(164, 164);
  container.add(handImg);

  const ripples = new Set<Phaser.GameObjects.Arc>();
  const tweens: Phaser.Tweens.Tween[] = [];
  let destroyed = false;
  let fadeTween: Phaser.Tweens.Tween | null = null;

  const spawnRipple = (): void => {
    if (destroyed) return;
    const ring = scene.add.circle(opts.x, opts.y, 28, 0, 0).setStrokeStyle(5, 0xffd23f, 0.95).setDepth(depth - 1).setScale(0.45);
    ripples.add(ring);
    const tw = scene.tweens.add({
      targets: ring,
      scale: 1.3,
      alpha: 0,
      duration: 520,
      ease: "Cubic.Out",
      onComplete: () => {
        ripples.delete(ring);
        if (ring.active) ring.destroy();
      },
    });
    tweens.push(tw);
  };

  const destroy = (): void => {
    if (destroyed) return;
    destroyed = true;
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, destroy);
    for (const tw of tweens) tw.remove();
    tweens.length = 0;
    if (fadeTween) fadeTween.remove();
    fadeTween = null;
    for (const ring of [...ripples]) {
      if (ring.active) ring.destroy();
    }
    ripples.clear();
    if (container.active) container.destroy(true);
  };

  const startPressLoop = (): void => {
    if (destroyed) return;
    container.setPosition(opts.x, hoverY);
    const press = scene.tweens.add({
      targets: container,
      y: opts.y,
      duration: TAP_PRESS_MS,
      yoyo: true,
      repeat: cycles === Number.POSITIVE_INFINITY ? -1 : Math.max(0, cycles - 1),
      repeatDelay: TAP_REPEAT_DELAY_MS,
      ease: "Sine.InOut",
      onYoyo: spawnRipple,
      onComplete: () => {
        if (destroyed || cycles === Number.POSITIVE_INFINITY) return;
        fadeTween = scene.tweens.add({
          targets: container,
          alpha: 0,
          duration: 170,
          ease: "Sine.In",
          onComplete: () => {
            if (destroyed) return;
            fadeTween = null;
            const finished = opts.onFinished;
            destroy();
            finished?.();
          },
        });
      },
    });
    tweens.push(press);
  };

  const intro = scene.tweens.add({
    targets: container,
    x: opts.x,
    y: hoverY,
    scale: baseScale,
    alpha: 1,
    duration: 360,
    ease: "Cubic.Out",
    onComplete: startPressLoop,
  });
  tweens.push(intro);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, destroy);

  return {
    container,
    get active() {
      return !destroyed && container.active;
    },
    destroy,
  };
}

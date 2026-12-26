import Phaser from "phaser";
import { gameState } from "../GameContext.ts";
import { Mascot } from "../actors/Mascot.ts";
import { burstStars } from "../fx.ts";
import { TIMING } from "../timing.ts";
import { addFullscreenButton, addIconButton, hotspot, setPageBackdrop, txt } from "../ui.ts";
import { prefetchMapAndIslandIcons, startSceneWarm } from "../sceneNav.ts";
import { UI_CLIPS } from "../../data/clipScript.ts";

/** Title / first-tap screen: waking Szikra unlocks Web Audio & persistent storage. */
export class TitleScene extends Phaser.Scene {
  private mascot!: Mascot;
  private speakerBadge!: Phaser.GameObjects.Container;
  private speakerRing!: Phaser.GameObjects.Graphics;
  private waking = false;
  private rings: Phaser.GameObjects.Arc[] = [];

  constructor() {
    super({ key: "Title" });
  }

  create(): void {
    this.waking = false;
    gameState.sceneContext = { key: "Title", data: {} };
    gameState.setSnapshot("Title", { awake: false });
    setPageBackdrop("#FFE7D4", "#F9B396", "title");

    this.add.image(640, 360, "bg:title").setDisplaySize(1280, 720).setDepth(-10);

    // decorative floating stars / sparkles
    const deco = [
      [190, 190, "fx:star4", 0.8],
      [1080, 230, "fx:star5", 0.75],
      [310, 460, "fx:sparkle", 0.7],
      [990, 470, "fx:sparkle", 0.65],
      [860, 150, "fx:star4", 0.5],
      [420, 140, "fx:star5", 0.45],
    ] as const;
    deco.forEach(([x, y, tex, scale], i) => {
      const img = this.add.image(x, y, tex).setScale(scale).setAlpha(0.85).setDepth(-2);
      this.tweens.add({
        targets: img,
        y: y - 14 - (i % 3) * 5,
        angle: (i % 2 === 0 ? 1 : -1) * 18,
        alpha: 0.55,
        duration: 1800 + i * 240,
        yoyo: true,
        repeat: -1,
        ease: "Sine.InOut",
      });
    });

    // pulsing concentric rings behind Szikra
    this.speakerRing = this.add.graphics();
    for (let i = 0; i < 3; i += 1) {
      const ring = this.add.circle(640, 318, 140, 0xfff7e4, 0).setStrokeStyle(6, 0xffffff, 0.7).setDepth(-3);
      this.rings.push(ring);
      this.tweens.add({
        targets: ring,
        scale: { from: 0.72, to: 1.55 },
        alpha: { from: 0.85, to: 0 },
        duration: 2400,
        delay: i * 800,
        repeat: -1,
        ease: "Sine.Out",
      });
    }
    this.speakerRing.setVisible(false);

    this.mascot = new Mascot(this, 640, 306, 0.92);
    this.mascot.setDepth(2);
    gameState.patchSnapshot({ mascotTexture: this.mascot.textureKey });

    // pulsing "tap to wake" speaker badge (wrap image in a scale-1 container for absolute scale tweens)
    const badgeBg = this.add.circle(640, 560, 64, 0xfffbf3, 0.95).setStrokeStyle(6, 0xffd23f, 1).setDepth(3);
    this.speakerBadge = this.add.container(640, 560).setDepth(4);
    const spImg = this.add.image(0, 0, "ui:speaker").setDisplaySize(96, 96);
    this.speakerBadge.add(spImg);
    this.tweens.add({ targets: [badgeBg, this.speakerBadge], scale: 1.1, duration: 640, yoyo: true, repeat: -1, ease: "Sine.InOut" });

    // full-screen tap zone (below the adult gear in input order)
    const zone = this.add.zone(640, 360, 1280, 720).setInteractive({ useHandCursor: true });
    zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      void this.wakeUp();
    });

    hotspot(this, { id: "title-tap", x: 640, y: 360, r: 340 });
    addIconButton(this, {
      x: 1232,
      y: 46,
      icon: "adult",
      size: 68,
      alpha: 0.82,
      sound: false,
      hotspot: "adult-gate",
      onClick: () => gameState.openAdultGate(),
    });
    // Added after the full-screen wake zone so tapping it never wakes Szikra.
    addFullscreenButton(this, { x: 1136, y: 46, size: 64, hotspot: "fullscreen-toggle" });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      gameState.clearHotspots("Title");
    });

    // Remove opaque HTML boot loader only after Phaser has painted Title's first
    // complete frame, and signal readiness atomically so tests/users never see a gap.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document.getElementById("boot-loader")?.remove();
        const w = window as unknown as { __szovarazsReady?: boolean };
        w.__szovarazsReady = true;
        document.body.dataset.ready = "true";
      });
    });

    // Main screen is on screen now: prefetch island/map overview assets in the background
    // so waking to the islands map never hits a cold download gap.
    prefetchMapAndIslandIcons(this.textures);
  }

  private wakeUp(): void {
    if (this.waking) return;
    this.waking = true;
    gameState.setSnapshot("Title", { awake: true });

    // 1) Start Web Audio unlock synchronously inside the gesture, but NEVER let
    //    a hanging/rejecting AudioContext block the title transition.
    try {
      const unlockPromise = gameState.audio.unlock().catch(() => undefined);
      void Promise.race([unlockPromise, new Promise<void>((resolve) => window.setTimeout(resolve, 700))]).then(() => {
        gameState.audio.applySettings(gameState.progress.settings);
        if (!gameState.audio.unlocked) return;
        gameState.audio.preload(UI_CLIPS.map((c) => c.key));
        gameState.audio.playSfx("ui_sparkle");
        void gameState.audio.playVoice("ui:wake");
        gameState.audio.resumeMusicIfNeeded();
      });
    } catch (err) {
      console.warn("[title] audio unlock skipped", err);
    }
    try {
      if (navigator.storage?.persist) void navigator.storage.persist().catch(() => false);
    } catch {
      /* best-effort */
    }

    // 2) Visual wake + navigation happen immediately, independent of audio.
    this.tweens.killTweensOf(this.speakerBadge);
    this.tweens.add({ targets: this.speakerBadge, scale: 0, alpha: 0, duration: 240, ease: "Back.In" });
    for (const r of this.rings) r.destroy();
    this.rings = [];
    this.tweens.add({ targets: this.mascot, scaleX: 1.08, scaleY: 0.9, duration: 120, yoyo: true, ease: "Sine.InOut" });
    burstStars(this, 640, 310, { count: 20, radius: 230, life: 900, scale: 1.0 });
    this.time.delayedCall(220, () => {
      if (this.scene.isActive()) this.mascot.cheer();
    });
    this.time.delayedCall(TIMING.wakeMs, () => {
      startSceneWarm(this, "Map");
    });
  }
}

import Phaser from "phaser";
import { gameState } from "../GameContext.ts";
import { ISLANDS, ISLAND_BY_ID, ISLAND_POINTS_NEEDED, type IslandDef, type IslandId } from "../../data/islands.ts";
import { hasRevisitActivities, islandPoints, isIslandBarren, isIslandUnlocked, metCount, pickRevisitHintIsland } from "../../logic/progress.ts";
import {
  HUD_BOOK_ICON_SIZE,
  MAP_ISLAND_HIT_RADIUS,
  MAP_REFERENCE_HEIGHT,
  MAP_REFERENCE_WIDTH,
  hasGoldenAura,
  mapHudLayout,
  mapLushStage,
  mapScatterPositions,
} from "../../logic/mapLayout.ts";
import { Mascot } from "../actors/Mascot.ts";
import { earthLayersRefs, solarSystemRefs, startSceneWarm } from "../sceneNav.ts";
import { onBackgroundPrefetchStats, updateBackgroundPrefetch } from "../assetLoader.ts";
import { computePrefetchPlan } from "../../logic/prefetchPlan.ts";
import { panUpToSky } from "../skyTransition.ts";
import { diveDownToEarthLayers } from "../earthDiveTransition.ts";
import { burstStars } from "../fx.ts";
import { addFullscreenButton, addIconButton, hotspot, pressBounce, setPageBackdrop } from "../ui.ts";
import { addTapHandHint, type TapHandHint } from "../hintHand.ts";
import { TIMING } from "../timing.ts";

export interface MapSceneData {
  celebrateIslandId?: IslandId;
  /** Island whose 5th point just opened this Map visit. */
  completedIslandId?: IslandId;
}

interface MapIslandView {
  readonly island: IslandDef;
  readonly container: Phaser.GameObjects.Container;
  readonly landmass: Phaser.GameObjects.Image;
  readonly meta: Record<string, unknown>;
}

interface WaveBand {
  readonly tile: Phaser.GameObjects.TileSprite;
  readonly yRatio: number;
  readonly speed: number;
  readonly phase: number;
}

interface DriftCloud {
  readonly img: Phaser.GameObjects.Image;
  u: number;
  readonly yRatio: number;
  readonly speed: number;
  readonly sizeScale: number;
}

const CLOUD_SPAN_PAD = 560;
const BOAT_SIZE_SCALE = 2 / 3;
const WAVE_EXTRA_WIDTH = 640;

export class MapScene extends Phaser.Scene {
  private skyBtn: Phaser.GameObjects.Container | null = null;
  private layersBtn: Phaser.GameObjects.Container | null = null;
  private mascot!: Mascot;
  private sunGroup!: Phaser.GameObjects.Container;
  private boatGroup!: Phaser.GameObjects.Container;
  private boatSprite!: Phaser.GameObjects.Image;
  private boatTapTween: Phaser.Tweens.Tween | null = null;
  private sunRays!: Phaser.GameObjects.Image;
  private sunRaysIdleTween: Phaser.Tweens.Tween | null = null;
  private sunSpinTween: Phaser.Tweens.Tween | null = null;
  private beeFlights = 0;
  private beeUnlockSpins = 0;
  private boatRocks = 0;
  private sunGiggles = 0;
  private sunSpins = 0;
  private beeFlying = false;
  private lastBeeTrail = 0;
  private bgMap!: Phaser.GameObjects.Image;
  private routeG!: Phaser.GameObjects.Graphics;
  private islandLayer!: Phaser.GameObjects.Container;
  private islandViews: MapIslandView[] = [];
  private islandPositions: Partial<Record<IslandId, { x: number; y: number }>> = {};
  private waves: WaveBand[] = [];
  private clouds: DriftCloud[] = [];
  private elapsedSeconds = 0;
  private albumBtn!: Phaser.GameObjects.Container;
  private adultBtn!: Phaser.GameObjects.Container;
  private fullscreenBtn: Phaser.GameObjects.Container | null = null;
  private logicalW = MAP_REFERENCE_WIDTH;
  private logicalH = MAP_REFERENCE_HEIGHT;
  private dataIn: MapSceneData = {};
  private revisitHintHand: TapHandHint | null = null;
  private revisitHintIsland: IslandId | null = null;
  private revisitHintTimer: Phaser.Time.TimerEvent | null = null;
  private revisitPreferred: IslandId | null = null;
  private suggestedIslandId: IslandId | null = null;
  private activeIslandHintHand: TapHandHint | null = null;
  private activeIslandHintTarget: IslandId | null = null;
  private readonly handleScaleResize = (): void => {
    if (!this.scene.isActive()) return;
    this.layoutMap();
    this.clearActiveIslandHintHand();
    if (this.revisitHintHand) {
      this.clearRevisitHintHand();
      this.scheduleRevisitHint();
    }
  };
  private readonly handleMapPointerDown = (): void => {
    this.clearActiveIslandHintHand();
    this.clearRevisitHintHand();
    this.scheduleRevisitHint();
  };

  constructor() {
    super({ key: "Map" });
  }

  init(data: MapSceneData = {}): void {
    this.dataIn = data;
    this.islandViews = [];
    this.islandPositions = {};
    this.waves = [];
    this.clouds = [];
    this.elapsedSeconds = 0;
    this.beeFlights = 0;
    this.beeUnlockSpins = 0;
    this.boatRocks = 0;
    this.sunGiggles = 0;
    this.beeFlying = false;
    this.lastBeeTrail = 0;
    this.boatTapTween = null;
    this.sunRaysIdleTween = null;
    this.sunSpinTween = null;
    this.sunSpins = 0;
    this.revisitHintHand = null;
    this.revisitHintIsland = null;
    this.revisitHintTimer = null;
    this.revisitPreferred = this.dataIn.completedIslandId ?? null;
    this.suggestedIslandId = null;
    this.activeIslandHintHand = null;
    this.activeIslandHintTarget = null;
  }

  create(): void {
    const newlyUnlocked = gameState.recentlyUnlocked;
    const celebrationTarget: IslandId | null = newlyUnlocked ?? this.dataIn.celebrateIslandId ?? null;
    gameState.recentlyUnlocked = null;

    gameState.sceneContext = { key: "Map", data: {} };
    gameState.setSnapshot("Map", {
      celebratingIsland: celebrationTarget,
      beeFlights: 0,
      beeUnlockSpins: 0,
      celebratingBeeSpin: false,
      celebratingBeeTarget: celebrationTarget,
      boatRocks: 0,
      sunGiggles: 0,
      sunSpins: 0,
      sunSpinning: false,
      sunRaysAngle: 0,
      sunGroupAngle: 0,
      beeAngle: 0,
      beeFacing: "left",
      beeFlying: false,
      skyTilt: null,
      prefetchPending: 0,
      prefetchTier1Pending: 0,
      revisitHintIsland: null,
      revisitHintHandActive: false,
      activeIslandHintTarget: null,
      activeIslandHintHandActive: false,
    });
    // Subtle ocean waves + warm pad ambience on the islands map (starts softly on first tap audio unlock).
    gameState.audio.setMusic("map", { volumeScale: 0.65 });

    // Map-only full-viewport scaling (other scenes stay on centered 16:9 FIT).
    this.scale.scaleMode = Phaser.Scale.EXPAND;
    this.scale.displaySize.setAspectMode(Phaser.Scale.NONE);
    this.scale.setGameSize(MAP_REFERENCE_WIDTH, MAP_REFERENCE_HEIGHT);
    this.logicalW = this.scale.width;
    this.logicalH = this.scale.height;
    this.cameras.main.setSize(this.logicalW, this.logicalH);

    setPageBackdrop("#7FD4E4", "#FFD58C", "map");
    this.bgMap = this.add.image(this.logicalW / 2, this.logicalH / 2, "bg:map").setDepth(-20);
    this.buildSun();
    this.buildWaves();
    this.routeG = this.add.graphics().setDepth(-8);
    this.islandLayer = this.add.container(0, 0).setDepth(10);
    this.buildIslandViews();
    this.buildBoat();

    // Album button (above clouds)
    this.albumBtn = addIconButton(this, {
      x: 82,
      y: this.logicalH - 68,
      icon: "album",
      size: HUD_BOOK_ICON_SIZE,
      depth: 40,
      hotspot: "album",
      pulse: false,
      onClick: () => {
        startSceneWarm(this, "StickerAlbum", { returnTo: "Map" });
      },
    });

    // Sky / telescope button next to Album: opens the solar-system sky explorer.
    const skyAnchor = mapHudLayout(this.logicalW, this.logicalH).sky;
    this.skyBtn = addIconButton(this, {
      x: skyAnchor.x,
      y: skyAnchor.y,
      icon: "telescope",
      size: 104,
      depth: 40,
      hotspot: "solar-system-button",
      pulse: true,
      meta: { target: "SolarSystem" },
      onClick: () => {
        panUpToSky(this, solarSystemRefs());
      },
    });
    this.skyBtn.setDepth(40);

    // Earth's layers button in the open ocean area bottom-right-left of mascot: opens Föld rétegei explorer.
    const layersAnchor = mapHudLayout(this.logicalW, this.logicalH).layers;
    this.layersBtn = addIconButton(this, {
      x: layersAnchor.x,
      y: layersAnchor.y,
      icon: "earth_layers",
      size: 104,
      depth: 40,
      hotspot: "earth-layers-button",
      pulse: true,
      meta: { target: "EarthLayers" },
      onClick: () => {
        diveDownToEarthLayers(this, earthLayersRefs());
      },
    });
    this.layersBtn.setDepth(40);

    this.mascot = new Mascot(this, this.logicalW - 80, this.logicalH - 68, 0.5);
    this.mascot.setDepth(30);
    this.mascot.setInteractive(new Phaser.Geom.Circle(0, 0, 78), Phaser.Geom.Circle.Contains);
    this.mascot.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.triggerBeeFlight());

    this.adultBtn = addIconButton(this, {
      x: this.logicalW - 48,
      y: 46,
      icon: "adult",
      size: 66,
      depth: 40,
      alpha: 0.82,
      sound: false,
      hotspot: "adult-gate",
      onClick: () => gameState.openAdultGate(),
    });
    this.fullscreenBtn = addFullscreenButton(this, {
      x: this.logicalW - 144,
      y: 46,
      size: 64,
      depth: 40,
      hotspot: "fullscreen-toggle",
    });
    this.fullscreenBtn?.setDepth(40);

    // Test/tap reference hotspots for the three ambient interactive props.
    const hud0 = mapHudLayout(this.logicalW, this.logicalH);
    hotspot(this, { id: "map-bee", x: hud0.mascot.x, y: hud0.mascot.y, r: 78, meta: { prop: "bee" } });
    hotspot(this, { id: "map-boat", x: hud0.boat.x, y: hud0.boat.y, r: 66, meta: { prop: "boat" } });
    hotspot(this, { id: "map-sun", x: hud0.sun.x, y: hud0.sun.y, r: 88, meta: { prop: "sun" } });

    this.buildClouds();
    this.layoutMap();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.handleScaleResize);

    // Priority-ordered background warm via ONE shared bounded scheduler:
    // Tier 1 (1–4 pt unfinished islands, most recently played first) → Tier 2 (other unlocked)
    // → Tier 3 (other stages, explorer art, remaining audio). Foreground taps never queue behind it.
    // Start background warm AFTER first paint / splash removal (250ms grace) so it never
    // steals mobile bandwidth from the first interactive frame. Phaser clock auto-cleans timer on shutdown.
    const unsubscribeRef: { fn: (() => void) | null } = { fn: null };
    this.time.delayedCall(250, () => {
      if (!this.scene.isActive()) return;
      unsubscribeRef.fn = onBackgroundPrefetchStats((s) => {
        if (this.scene.isActive()) {
          gameState.patchSnapshot({ prefetchPending: s.pending, prefetchTier1Pending: s.pendingTier1 });
        }
      });
      updateBackgroundPrefetch(this.textures, computePrefetchPlan(gameState.progress).items);
    });
    const unsubscribePrefetchStats = () => unsubscribeRef.fn?.();

    // Boot straight into the islands map (no wake screen). Remove the opaque HTML
    // splash only after Map has painted its first complete frame, atomically with
    // readiness flags so tests/users never see a blank gap.
    let readyRaf = requestAnimationFrame(() => {
      readyRaf = requestAnimationFrame(() => {
        if (!this.scene.isActive()) return;
        document.getElementById("boot-loader")?.remove();
        const w = window as unknown as { __szovarazsReady?: boolean };
        w.__szovarazsReady = true;
        document.body.dataset.ready = "true";
      });
    });

    if (celebrationTarget) {
      this.playIslandCelebration(celebrationTarget, newlyUnlocked !== null || this.dataIn.celebrateIslandId !== undefined);
    }

    // Ambient map greeting only speaks if the child hasn't interacted yet; any
    // pointer-down cancels it so it can never interrupt a tapped island/icon voice.
    let ambientGreetTimer: Phaser.Time.TimerEvent | null = null;
    const cancelAmbientGreeting = (): void => {
      ambientGreetTimer?.remove(false);
      ambientGreetTimer = null;
    };
    if (!gameState.mapGreeted) {
      gameState.mapGreeted = true;
      ambientGreetTimer = this.time.delayedCall(450, () => {
        ambientGreetTimer = null;
        if (this.scene.isActive() && !celebrationTarget) void gameState.audio.playVoice("ui:map_greeting");
      });
    }
    this.input.once(Phaser.Input.Events.POINTER_DOWN, cancelAmbientGreeting);
    this.input.on(Phaser.Input.Events.POINTER_DOWN, this.handleMapPointerDown, this);
    this.scheduleRevisitHint();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      cancelAnimationFrame(readyRaf);
      this.clearRevisitHintTimer();
      this.clearRevisitHintHand();
      this.clearActiveIslandHintHand();
      this.input.off(Phaser.Input.Events.POINTER_DOWN, this.handleMapPointerDown, this);
      unsubscribePrefetchStats();
      this.scale.off(Phaser.Scale.Events.RESIZE, this.handleScaleResize);
      this.restoreFixedViewport();
      gameState.clearHotspots("Map");
    });
  }

  private clearActiveIslandHintHand(): void {
    if (!this.activeIslandHintHand && this.activeIslandHintTarget === null) return;
    this.activeIslandHintHand?.destroy();
    this.activeIslandHintHand = null;
    this.activeIslandHintTarget = null;
    if (this.scene.isActive()) {
      gameState.patchSnapshot({ activeIslandHintTarget: null, activeIslandHintHandActive: false });
    }
  }

  /** After the locked-island hint finishes, show the hand tapping the current unfinished island. */
  private showActiveIslandHint(): void {
    if (!this.scene.isActive() || this.activeIslandHintHand) return;
    this.clearRevisitHintHand();
    this.scheduleRevisitHint();
    const target = this.suggestedIslandId;
    if (!target) return;
    const island = ISLAND_BY_ID[target];
    const pos = this.islandPositions[target] ?? mapScatterPositions(this.logicalW, this.logicalH)[island.index]!;
    this.clearActiveIslandHintHand();
    this.activeIslandHintTarget = target;
    gameState.patchSnapshot({ activeIslandHintTarget: target, activeIslandHintHandActive: true });
    const hand = addTapHandHint(this, {
      x: pos.x + 36,
      y: pos.y + 20,
      depth: 70,
      scale: 0.68,
      cycles: 2,
      onFinished: () => {
        if (this.activeIslandHintHand !== hand) return;
        this.activeIslandHintHand = null;
        this.activeIslandHintTarget = null;
        if (this.scene.isActive()) {
          gameState.patchSnapshot({ activeIslandHintTarget: null, activeIslandHintHandActive: false });
        }
      },
    });
    this.activeIslandHintHand = hand;
  }

  private clearRevisitHintTimer(): void {
    if (this.revisitHintTimer) {
      this.revisitHintTimer.remove(false);
      this.revisitHintTimer = null;
    }
  }

  private clearRevisitHintHand(): void {
    if (!this.revisitHintHand && this.revisitHintIsland === null) return;
    this.revisitHintHand?.destroy();
    this.revisitHintHand = null;
    this.revisitHintIsland = null;
    if (this.scene.isActive()) {
      gameState.patchSnapshot({ revisitHintIsland: null, revisitHintHandActive: false });
    }
  }

  private scheduleRevisitHint(): void {
    this.clearRevisitHintTimer();
    this.revisitHintTimer = this.time.delayedCall(TIMING.mapRevisitHintMs, () => {
      this.revisitHintTimer = null;
      this.showRevisitHint();
    });
  }

  private showRevisitHint(): void {
    if (!this.scene.isActive() || this.revisitHintHand) return;
    if (this.activeIslandHintHand) {
      this.scheduleRevisitHint();
      return;
    }
    const state = gameState.progress;
    const target = pickRevisitHintIsland(state, this.revisitPreferred);
    this.revisitPreferred = null;
    if (!target) return;
    const island = ISLAND_BY_ID[target];
    const pos = this.islandPositions[target] ?? mapScatterPositions(this.logicalW, this.logicalH)[island.index]!;
    this.revisitHintIsland = target;
    gameState.patchSnapshot({ revisitHintIsland: target, revisitHintHandActive: true });
    const hand = addTapHandHint(this, {
      // Tap near the lower-right of the island so the island art stays visible.
      x: pos.x + 36,
      y: pos.y + 20,
      depth: 70,
      scale: 0.68,
      cycles: 2,
      onFinished: () => {
        if (this.revisitHintHand !== hand) return;
        this.revisitHintHand = null;
        this.revisitHintIsland = null;
        if (this.scene.isActive()) {
          gameState.patchSnapshot({ revisitHintIsland: null, revisitHintHandActive: false });
          this.scheduleRevisitHint();
        }
      },
    });
    this.revisitHintHand = hand;
  }

  override update(_time: number, delta: number): void {
    const dt = Math.min(Math.max(delta, 0), 100) / 1000;
    if (dt <= 0 || !this.scene.isActive()) return;
    this.elapsedSeconds += dt;

    for (const w of this.waves) {
      w.tile.tilePositionX += w.speed * dt;
      w.tile.tilePositionY = Math.sin(this.elapsedSeconds * 0.8 + w.phase) * 2.5;
    }

    const span = this.logicalW + CLOUD_SPAN_PAD;
    for (const c of this.clouds) {
      c.u = (c.u + (c.speed * dt) / span) % 1;
      this.placeCloudPosition(c, span);
    }

    // Small golden-dot trail left behind along the bee's path while it flies.
    if (this.beeFlying && this.elapsedSeconds - this.lastBeeTrail >= 0.05) {
      this.lastBeeTrail = this.elapsedSeconds;
      gameState.patchSnapshot({
        beePos: { x: Math.round(this.mascot.x), y: Math.round(this.mascot.y) },
        beeAngle: Math.round(Phaser.Math.Angle.WrapDegrees(this.mascot.image.angle) * 10) / 10,
        beeFacing: this.mascot.facing,
      });
      const dot = this.add.image(this.mascot.x, this.mascot.y, "fx:dot").setDepth(29).setTint(0xffd23f).setAlpha(0.85).setScale(0.24);
      this.tweens.add({
        targets: dot,
        alpha: 0,
        scale: 0.05,
        duration: 450,
        ease: "Sine.Out",
        onComplete: () => dot.destroy(),
      });
    }
  }

  private restoreFixedViewport(): void {
    this.scale.scaleMode = Phaser.Scale.FIT;
    this.scale.displaySize.setAspectMode(Phaser.Scale.FIT);
    this.scale.setGameSize(MAP_REFERENCE_WIDTH, MAP_REFERENCE_HEIGHT);
  }

  private buildSun(): void {
    const group = this.add.container(0, 0).setDepth(-12);
    const sunScale = 2 / 3;
    const glow = this.add.image(0, 0, "mapArt:glow").setDisplaySize(272 * sunScale, 272 * sunScale).setAlpha(0.5);
    group.add(glow);
    this.tweens.add({
      targets: glow,
      alpha: { from: 0.3, to: 0.64 },
      duration: 2300,
      yoyo: true,
      repeat: -1,
      ease: "Sine.InOut",
    });

    const rays = this.add.image(0, 0, "mapArt:sun-rays").setDisplaySize(216 * sunScale, 216 * sunScale);
    rays.disableInteractive();
    group.add(rays);
    this.sunRays = rays;
    this.startSunRaysIdle();

    const core = this.add.image(0, 0, "mapArt:sun-core").setDisplaySize(164 * sunScale, 164 * sunScale);
    core.disableInteractive();
    group.add(core);
    const csx = core.scaleX;
    const csy = core.scaleY;
    this.tweens.add({
      targets: core,
      scaleX: csx * 1.045,
      scaleY: csy * 1.045,
      duration: 1750,
      yoyo: true,
      repeat: -1,
      ease: "Sine.InOut",
    });

    group.setInteractive(new Phaser.Geom.Circle(0, 0, 96), Phaser.Geom.Circle.Contains);
    group.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.triggerSunGiggle());
    this.sunGroup = group;
  }

  private buildBoat(): void {
    this.boatGroup = this.add.container(0, 0).setDepth(16);
    const idle = this.add.container(0, 0);
    this.boatGroup.add(idle);
    this.boatSprite = this.add.image(0, 0, "mapArt:boat").setDisplaySize(134 * BOAT_SIZE_SCALE, 134 * BOAT_SIZE_SCALE);
    idle.add(this.boatSprite);
    this.tweens.add({
      targets: idle,
      angle: { from: -3.5, to: 3.5 },
      duration: 1500,
      yoyo: true,
      repeat: -1,
      ease: "Sine.InOut",
    });
    this.tweens.add({
      targets: idle,
      y: { from: -2, to: 2 },
      duration: 1300,
      yoyo: true,
      repeat: -1,
      ease: "Sine.InOut",
    });
    this.boatGroup.setInteractive(new Phaser.Geom.Circle(0, 0, 66), Phaser.Geom.Circle.Contains);
    this.boatGroup.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.triggerBoatRock());
  }

  private triggerBeeFlight(): void {
    gameState.audio.playSfx("squeak", 0.55);
    this.beeFlights += 1;
    this.beeFlying = true;
    gameState.patchSnapshot({ beeFlights: this.beeFlights, beeFlying: true });
    const W = this.logicalW;
    const H = this.logicalH;
    const waypoints = [
      { x: W * 0.3, y: H * 0.24 },
      { x: W * 0.54, y: H * 0.15 },
      { x: W * 0.8, y: H * 0.26 },
      { x: W * 0.46, y: H * 0.54 },
    ];
    void this.mascot
      .flyAround(waypoints, 420)
      .then((finished) => {
        if (!finished || !this.scene.isActive()) return;
        this.beeFlying = false;
        gameState.patchSnapshot({
          beeFlying: false,
          beePos: { x: Math.round(this.mascot.x), y: Math.round(this.mascot.y) },
          beeAngle: Math.round(Phaser.Math.Angle.WrapDegrees(this.mascot.image.angle) * 10) / 10,
          beeFacing: this.mascot.facing,
        });
        this.time.delayedCall(220, () => {
          if (this.scene.isActive()) {
            gameState.patchSnapshot({
              beeAngle: Math.round(Phaser.Math.Angle.WrapDegrees(this.mascot.image.angle) * 10) / 10,
              beeFacing: this.mascot.facing,
            });
          }
        });
      })
      .catch(() => {
        this.beeFlying = false;
        if (this.scene.isActive()) gameState.patchSnapshot({ beeFlying: false, beeFacing: this.mascot.facing });
      });
  }

  private triggerBoatRock(): void {
    this.boatRocks += 1;
    gameState.patchSnapshot({ boatRocks: this.boatRocks });
    gameState.audio.playSfx("bloop", 0.75);
    this.boatTapTween?.remove();
    this.boatSprite.setAngle(-14).setY(0);
    this.boatTapTween = this.tweens.add({
      targets: this.boatSprite,
      angle: { from: -14, to: 15 },
      y: { from: -4, to: 4 },
      duration: 210,
      yoyo: true,
      repeat: 4,
      ease: "Sine.InOut",
      onComplete: () => {
        this.boatTapTween = null;
        this.tweens.add({
          targets: this.boatSprite,
          angle: 0,
          y: 0,
          duration: 140,
          ease: "Sine.Out",
          onComplete: () => this.boatSprite.setPosition(0, 0).setAngle(0),
        });
      },
    });

    const bx = this.boatGroup.x;
    const by = this.boatGroup.y + 44 * BOAT_SIZE_SCALE;
    const ring = this.add.circle(bx, by, 30 * BOAT_SIZE_SCALE, 0xffffff, 0).setStrokeStyle(3, 0xffffff, 0.85).setDepth(15);
    ring.disableInteractive();
    this.tweens.add({
      targets: ring,
      scaleX: 2.3,
      scaleY: 1.6,
      alpha: 0,
      duration: 850,
      ease: "Sine.Out",
      onComplete: () => ring.destroy(),
    });
  }

  private startSunRaysIdle(): void {
    this.sunRaysIdleTween?.remove();
    this.sunRaysIdleTween = null;
    const from = this.sunRays.angle;
    // +360° end keeps seamless wrap even on non-zero starting angles.
    this.sunRaysIdleTween = this.tweens.add({
      targets: this.sunRays,
      angle: from + 360,
      duration: 80_000,
      repeat: -1,
      ease: "Linear",
    });
  }

  private triggerSunGiggle(): void {
    this.sunGiggles += 1;
    this.sunSpins += 1;
    gameState.audio.playSfx("giggle", 0.85);
    // Only the rays spin — the sun's face/group never shakes or tilts.
    this.sunRaysIdleTween?.remove();
    this.sunRaysIdleTween = null;
    this.sunSpinTween?.remove();
    gameState.patchSnapshot({
      sunGiggles: this.sunGiggles,
      sunSpins: this.sunSpins,
      sunSpinning: true,
      sunGroupAngle: Math.round(this.sunGroup.angle * 10) / 10,
    });
    this.sunSpinTween = this.tweens.add({
      targets: this.sunRays,
      angle: "+=360",
      duration: 1000,
      ease: "Sine.InOut",
      onUpdate: () => {
        gameState.patchSnapshot({ sunRaysAngle: Math.round(this.sunRays.angle * 10) / 10, sunGroupAngle: Math.round(this.sunGroup.angle * 10) / 10 });
      },
      onComplete: () => {
        this.sunSpinTween = null;
        gameState.patchSnapshot({ sunSpinning: false, sunRaysAngle: Math.round(this.sunRays.angle * 10) / 10, sunGroupAngle: Math.round(this.sunGroup.angle * 10) / 10 });
        if (this.scene.isActive()) this.startSunRaysIdle();
      },
    });
  }

  private buildWaves(): void {
    const specs = [
      { yRatio: 0.24, speed: 20, alpha: 0.24, phase: 0, offset: 0 },
      { yRatio: 0.39, speed: -15, alpha: 0.2, phase: 1.4, offset: 170 },
      { yRatio: 0.57, speed: 25, alpha: 0.25, phase: 2.3, offset: 85 },
      { yRatio: 0.77, speed: -17, alpha: 0.2, phase: 0.8, offset: 260 },
    ];
    for (const s of specs) {
      const tile = this.add
        .tileSprite(this.logicalW / 2, this.logicalH * s.yRatio, this.logicalW + WAVE_EXTRA_WIDTH, 96, "mapArt:wave-strip")
        .setDepth(-15)
        .setAlpha(s.alpha);
      tile.tilePositionX = s.offset;
      tile.disableInteractive();
      this.waves.push({ tile, yRatio: s.yRatio, speed: s.speed, phase: s.phase });
    }
  }

  private buildClouds(): void {
    const specs = [
      { u: 0.06, yRatio: 0.2, speed: 32, sizeScale: 0.85, alpha: 0.36 },
      { u: 0.26, yRatio: 0.35, speed: 44, sizeScale: 1.05, alpha: 0.34 },
      { u: 0.48, yRatio: 0.52, speed: 28, sizeScale: 1.2, alpha: 0.38 },
      { u: 0.7, yRatio: 0.67, speed: 38, sizeScale: 0.95, alpha: 0.35 },
      { u: 0.9, yRatio: 0.27, speed: 50, sizeScale: 0.78, alpha: 0.32 },
    ];
    for (const s of specs) {
      const img = this.add.image(0, 0, "mapArt:cloud").setDepth(20).setAlpha(s.alpha);
      img.disableInteractive();
      const c: DriftCloud = { img, u: s.u, yRatio: s.yRatio, speed: s.speed, sizeScale: s.sizeScale };
      this.clouds.push(c);
      this.layoutCloudSize(c);
      this.placeCloudPosition(c, this.logicalW + CLOUD_SPAN_PAD);
    }
  }

  private layoutCloudSize(c: DriftCloud): void {
    const w = 280 * c.sizeScale;
    c.img.setDisplaySize(w, (w * 170) / 320);
  }

  private placeCloudPosition(c: DriftCloud, span: number): void {
    const x = -(CLOUD_SPAN_PAD / 2) + c.u * span;
    c.img.setPosition(x, this.logicalH * c.yRatio);
  }

  private buildIslandViews(): void {
    const state = gameState.progress;
    let suggestedId: IslandId | null = null;
    for (const island of ISLANDS) {
      const unlocked = isIslandUnlocked(state, island.id);
      if (unlocked && islandPoints(state, island.id) < ISLAND_POINTS_NEEDED) {
        suggestedId = island.id;
        break;
      }
    }
    if (!suggestedId) {
      suggestedId = ISLANDS.find((i) => islandPoints(state, i.id) < ISLAND_POINTS_NEEDED)?.id ?? null;
    }
    this.suggestedIslandId = suggestedId;

    for (const island of ISLANDS) {
      const pos = mapScatterPositions(this.logicalW, this.logicalH)[island.index]!;
      const unlocked = isIslandUnlocked(state, island.id);
      const points = islandPoints(state, island.id);
      const met = metCount(state, island.id);
      const stage = unlocked ? mapLushStage(points) : 0;
      const golden = !unlocked ? false : hasGoldenAura(met);

      const c = this.add.container(pos.x, pos.y);
      this.islandLayer.add(c);

      // Suggested halo or all-8-words golden aura behind the landmass (soft glows, never badges).
      if (golden) {
        const aura = this.add.image(0, 0, "mapArt:glow").setDisplaySize(260, 200).setAlpha(0.7);
        c.add(aura);
        this.tweens.add({
          targets: aura,
          scaleX: aura.scaleX * 1.14,
          scaleY: aura.scaleY * 1.14,
          alpha: { from: 0.5, to: 0.88 },
          duration: 1500,
          yoyo: true,
          repeat: -1,
          ease: "Sine.InOut",
        });
      } else if (suggestedId === island.id) {
        const halo = this.add.image(0, 0, "mapArt:glow").setTint(0xdff8ff).setDisplaySize(236, 180).setAlpha(0.35);
        c.add(halo);
        this.tweens.add({
          targets: halo,
          alpha: { from: 0.22, to: 0.52 },
          duration: 1150,
          yoyo: true,
          repeat: -1,
          ease: "Sine.InOut",
        });
      }

      // Pure illustrated island landmass (no icon, lock or progress-dot badges).
      const textureKey = unlocked ? `mapArt:${island.id}_s${stage}` : `mapArt:${island.id}_locked`;
      const landmass = this.add.image(0, 0, textureKey).setDisplaySize(208, 156).setAlpha(unlocked ? 1 : 0.94);
      c.add(landmass);
      this.tweens.add({
        targets: landmass,
        y: { from: -2.5, to: 2.5 },
        duration: 2200 + (island.index % 5) * 230,
        yoyo: true,
        repeat: -1,
        ease: "Sine.InOut",
      });

      if (golden) {
        for (let i = 0; i < 5; i += 1) {
          const angle = (Math.PI * 2 * i) / 5 + island.index * 0.4;
          const sp = this.add
            .image(Math.cos(angle) * 96, Math.sin(angle) * 62 - 8, "fx:sparkle")
            .setScale(0.28 + (i % 2) * 0.08)
            .setTint(i % 2 === 0 ? 0xffd23f : 0xfff2b2)
            .setAlpha(0.8);
          c.add(sp);
          this.tweens.add({
            targets: sp,
            alpha: { from: 0.2, to: 0.95 },
            duration: 1100 + i * 170,
            yoyo: true,
            repeat: -1,
            ease: "Sine.InOut",
          });
        }
      }

      if (!unlocked) {
        for (let i = 0; i < 3; i += 1) {
          const baseY = -44 - i * 16;
          const z = this.add
            .image(-10 + i * 18, baseY, "fx:z")
            .setScale(0.3 + i * 0.06)
            .setTint(0xeaf6ff)
            .setAlpha(0.85);
          c.add(z);
          this.tweens.add({
            targets: z,
            y: baseY - 20,
            alpha: { from: 0.85, to: 0 },
            duration: 2400,
            delay: i * 700,
            repeat: -1,
            ease: "Sine.Out",
          });
        }
      }

      c.setInteractive(new Phaser.Geom.Circle(0, 0, MAP_ISLAND_HIT_RADIUS), Phaser.Geom.Circle.Contains);
      c.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
        if (unlocked) {
          gameState.audio.playSfx("ui_button");
          pressBounce(this, c);
          this.time.delayedCall(110, () => {
            if (!this.scene.isActive()) return;
            // Barren islands (0 points) jump straight into play instead of an empty hub.
            startSceneWarm(this, isIslandBarren(points) ? "IslandGame" : "Island", { islandId: island.id });
          });
        } else {
          gameState.audio.playSfx("ui_zzz");
          const baseX = this.islandPositions[island.id]?.x ?? pos.x;
          this.tweens.add({
            targets: c,
            x: baseX + 9,
            duration: 55,
            yoyo: true,
            repeat: 3,
            ease: "Sine.InOut",
            onComplete: () => {
              const latest = this.islandPositions[island.id] ?? pos;
              c.setX(latest.x);
            },
          });
          void gameState.audio.playVoice("ui:locked_island").then((played) => {
            if (!played || !this.scene.isActive()) return;
            this.showActiveIslandHint();
          });
        }
      });

      const meta = { unlocked, points, met, stage, goldenAura: golden, revisitAvailable: hasRevisitActivities(state, island.id) };
      this.islandPositions[island.id] = pos;
      hotspot(this, { id: `island:${island.id}`, x: pos.x, y: pos.y, r: MAP_ISLAND_HIT_RADIUS, meta });
      this.islandViews.push({ island, container: c, landmass, meta });
    }
  }

  private layoutMap(): void {
    const W = this.scale.width;
    const H = this.scale.height;
    this.logicalW = W;
    this.logicalH = H;
    this.cameras.main.setSize(W, H);

    const coverScale = Math.max(W / MAP_REFERENCE_WIDTH, H / MAP_REFERENCE_HEIGHT);
    this.bgMap
      .setPosition(W / 2, H / 2)
      .setDisplaySize(MAP_REFERENCE_WIDTH * coverScale, MAP_REFERENCE_HEIGHT * coverScale);

    for (const w of this.waves) {
      w.tile.setSize(W + WAVE_EXTRA_WIDTH, 96);
      w.tile.setPosition(W / 2, H * w.yRatio);
    }

    const hud = mapHudLayout(W, H);
    this.sunGroup.setPosition(hud.sun.x, hud.sun.y);
    gameState.patchSnapshot({
      mascotHome: { x: hud.mascot.x, y: hud.mascot.y },
      beePos: { x: Math.round(this.mascot.x), y: Math.round(this.mascot.y) },
    });
    this.albumBtn.setPosition(hud.album.x, hud.album.y);
    this.adultBtn.setPosition(hud.adult.x, hud.adult.y);
    this.fullscreenBtn?.setPosition(hud.fullscreen.x, hud.fullscreen.y);
    gameState.updateHotspot("album", { x: hud.album.x, y: hud.album.y });
    this.skyBtn?.setPosition(hud.sky.x, hud.sky.y);
    gameState.updateHotspot("solar-system-button", { x: hud.sky.x, y: hud.sky.y });
    this.layersBtn?.setPosition(hud.layers.x, hud.layers.y);
    gameState.updateHotspot("earth-layers-button", { x: hud.layers.x, y: hud.layers.y });
    gameState.updateHotspot("adult-gate", { x: hud.adult.x, y: hud.adult.y });
    if (this.fullscreenBtn) gameState.updateHotspot("fullscreen-toggle", { x: hud.fullscreen.x, y: hud.fullscreen.y });
    this.boatGroup.setPosition(hud.boat.x, hud.boat.y);
    this.mascot.setHome(hud.mascot.x, hud.mascot.y);
    gameState.updateHotspot("map-bee", { x: hud.mascot.x, y: hud.mascot.y });
    gameState.updateHotspot("map-boat", { x: hud.boat.x, y: hud.boat.y });
    gameState.updateHotspot("map-sun", { x: hud.sun.x, y: hud.sun.y });

    const positions = mapScatterPositions(W, H);
    for (const view of this.islandViews) {
      const pos = positions[view.island.index]!;
      view.container.setPosition(pos.x, pos.y);
      this.islandPositions[view.island.id] = pos;
      gameState.updateHotspot(`island:${view.island.id}`, { x: pos.x, y: pos.y });
    }

    for (const c of this.clouds) {
      this.layoutCloudSize(c);
      this.placeCloudPosition(c, W + CLOUD_SPAN_PAD);
    }

    this.drawRoute(W, H);
  }

  /** Soft treasure-map dotted trail in unlock order between the scattered islands. */
  private drawRoute(W: number, H: number): void {
    const g = this.routeG;
    g.clear();
    const pts = ISLANDS.map((island) => this.islandPositions[island.id] ?? mapScatterPositions(W, H)[island.index]!);
    g.fillStyle(0xffffff, 0.52);
    for (let i = 0; i < pts.length - 1; i += 1) {
      const p1 = pts[i]!;
      const p2 = pts[i + 1]!;
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const len = Math.hypot(dx, dy) || 1;
      const bend = Math.min(34, len * 0.1) * (i % 2 === 0 ? 1 : -1);
      const cx = (p1.x + p2.x) / 2 + (-dy / len) * bend;
      const cy = (p1.y + p2.y) / 2 + (dx / len) * bend;
      let accum = 0;
      let prev = p1;
      const steps = 48;
      for (let k = 1; k <= steps; k += 1) {
        const t = k / steps;
        const u = 1 - t;
        const p = {
          x: u * u * p1.x + 2 * u * t * cx + t * t * p2.x,
          y: u * u * p1.y + 2 * u * t * cy + t * t * p2.y,
        };
        accum += Math.hypot(p.x - prev.x, p.y - prev.y);
        if (accum >= 20) {
          accum = 0;
          g.fillCircle(p.x, p.y, 3);
        }
        prev = p;
      }
    }
  }

  private playIslandCelebration(islandId: IslandId, newlyUnlocked: boolean): void {
    this.time.delayedCall(320, () => {
      if (!this.scene.isActive()) return;
      const island = ISLAND_BY_ID[islandId];
      if (!island) return;
      const pos = this.islandPositions[islandId] ?? mapScatterPositions(this.logicalW, this.logicalH)[island.index]!;
      gameState.audio.playSfx("ui_island");
      if (newlyUnlocked) void gameState.audio.playVoice("ui:new_island");
      burstStars(this, pos.x, pos.y, { count: 24, radius: 175, life: 900, scale: 1.0 });
      if (newlyUnlocked) {
        // Fly right over the newly unlocked island and do a 360° spin above it,
        // then fly home. Non-interactive mid-celebration so taps on islands below land.
        const targetPos = this.islandPositions[islandId] ?? pos;
        this.mascot.disableInteractive();
        this.beeFlying = true;
        gameState.audio.playSfx("squeak", 0.5);
        gameState.patchSnapshot({ beeFlying: true, celebratingBeeTarget: islandId, celebratingBeeSpin: false });
        void this.mascot
          .celebrateIslandFlight(targetPos.x, targetPos.y, {
            onSpinStart: () => {
              if (!this.scene.isActive()) return;
              this.beeUnlockSpins += 1;
              burstStars(this, this.mascot.x, this.mascot.y, { count: 18, radius: 115, life: 800, scale: 0.9 });
              gameState.audio.playSfx("ui_sparkle", 0.6);
              gameState.patchSnapshot({ beeUnlockSpins: this.beeUnlockSpins, celebratingBeeSpin: true });
            },
          })
          .then((done) => {
            if (!this.scene.isActive()) return;
            this.mascot.setInteractive(new Phaser.Geom.Circle(0, 0, 78), Phaser.Geom.Circle.Contains);
            if (!done) return;
            this.beeFlying = false;
            gameState.patchSnapshot({
              beeFlying: false,
              celebratingBeeSpin: false,
              beePos: { x: Math.round(this.mascot.x), y: Math.round(this.mascot.y) },
              beeAngle: 0,
              beeFacing: this.mascot.facing,
            });
          });
      } else {
        this.mascot.cheer();
        this.time.delayedCall(260, () => {
          if (!this.scene.isActive()) return;
          const latest = this.islandPositions[islandId] ?? pos;
          burstStars(this, latest.x, latest.y, { count: 16, radius: 130, life: 780, scale: 0.85 });
        });
      }
    });
  }
}

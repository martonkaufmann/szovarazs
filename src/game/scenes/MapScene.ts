import Phaser from "phaser";
import { gameState } from "../GameContext.ts";
import { ISLANDS, ISLAND_BY_ID, ISLAND_POINTS_NEEDED, type IslandDef, type IslandId } from "../../data/islands.ts";
import { islandPoints, isIslandUnlocked, metCount } from "../../logic/progress.ts";
import {
  MAP_BUBBLE_DOT_OFFSET_Y,
  MAP_BUBBLE_HIT_RADIUS,
  MAP_BUBBLE_RADIUS,
  MAP_DOT_GAP,
  MAP_DOT_RADIUS,
  MAP_REFERENCE_HEIGHT,
  MAP_REFERENCE_WIDTH,
  mapBubblePosition,
  mapHudLayout,
} from "../../logic/mapLayout.ts";
import { Mascot } from "../actors/Mascot.ts";
import { burstStars } from "../fx.ts";
import { addFullscreenButton, addIconButton, drawDots, hotspot, pressBounce, setPageBackdrop } from "../ui.ts";

export interface MapSceneData {
  celebrateIslandId?: IslandId;
}

interface IslandBubble {
  readonly island: IslandDef;
  readonly container: Phaser.GameObjects.Container;
  readonly meta: Record<string, unknown>;
}

export class MapScene extends Phaser.Scene {
  private mascot!: Mascot;
  private bgMap!: Phaser.GameObjects.Image;
  private routeG!: Phaser.GameObjects.Graphics;
  private bubbleLayer!: Phaser.GameObjects.Container;
  private bubbleObjs: IslandBubble[] = [];
  private bubblePositions: Partial<Record<IslandId, { x: number; y: number }>> = {};
  private albumBtn!: Phaser.GameObjects.Container;
  private adultBtn!: Phaser.GameObjects.Container;
  private fullscreenBtn: Phaser.GameObjects.Container | null = null;
  private logicalW = MAP_REFERENCE_WIDTH;
  private logicalH = MAP_REFERENCE_HEIGHT;
  private dataIn: MapSceneData = {};
  private celebrating = false;
  private readonly handleScaleResize = (): void => {
    if (!this.scene.isActive()) return;
    this.logicalW = this.scale.width;
    this.logicalH = this.scale.height;
    this.cameras.main.setSize(this.logicalW, this.logicalH);
    this.layoutMap();
  };

  constructor() {
    super({ key: "Map" });
  }

  init(data: MapSceneData = {}): void {
    this.dataIn = data;
    this.celebrating = false;
    this.bubbleObjs = [];
    this.bubblePositions = {};
  }

  create(): void {
    const newlyUnlocked = gameState.recentlyUnlocked;
    const celebrationTarget: IslandId | null = newlyUnlocked ?? this.dataIn.celebrateIslandId ?? null;
    gameState.recentlyUnlocked = null;
    this.celebrating = newlyUnlocked !== null;

    gameState.sceneContext = { key: "Map", data: {} };
    gameState.setSnapshot("Map", { celebratingIsland: celebrationTarget });
    gameState.audio.setMusic(null);

    // Fill the whole viewport (including fullscreen mobile) with the map only.
    // Other scenes stay on the standard centered 16:9 FIT viewport.
    this.scale.scaleMode = Phaser.Scale.EXPAND;
    this.scale.displaySize.setAspectMode(Phaser.Scale.NONE);
    this.scale.setGameSize(MAP_REFERENCE_WIDTH, MAP_REFERENCE_HEIGHT);
    this.logicalW = this.scale.width;
    this.logicalH = this.scale.height;
    this.cameras.main.setSize(this.logicalW, this.logicalH);

    setPageBackdrop("#7FD4E4", "#FFD58C", "map");
    this.bgMap = this.add.image(this.logicalW / 2, this.logicalH / 2, "bg:map").setDepth(-20);
    this.routeG = this.add.graphics().setDepth(-10);
    this.bubbleLayer = this.add.container(0, 0).setDepth(10);

    // Sticker album (bottom-left)
    this.albumBtn = addIconButton(this, {
      x: 82,
      y: this.logicalH - 68,
      icon: "album",
      size: 132,
      hotspot: "album",
      pulse: true,
      onClick: () => {
        this.scene.start("StickerAlbum", { returnTo: "Map" });
      },
    });

    this.mascot = new Mascot(this, this.logicalW - 102, this.logicalH - 80, 0.5);
    this.mascot.setDepth(30);

    this.adultBtn = addIconButton(this, {
      x: this.logicalW - 48,
      y: 46,
      icon: "adult",
      size: 66,
      alpha: 0.82,
      sound: false,
      hotspot: "adult-gate",
      onClick: () => gameState.openAdultGate(),
    });
    this.fullscreenBtn = addFullscreenButton(this, {
      x: this.logicalW - 144,
      y: 46,
      size: 64,
      hotspot: "fullscreen-toggle",
    });

    this.buildIslandBubbles();
    this.layoutMap();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.handleScaleResize);

    if (celebrationTarget) {
      this.playIslandCelebration(celebrationTarget, newlyUnlocked !== null);
    }

    if (!gameState.mapGreeted) {
      gameState.mapGreeted = true;
      this.time.delayedCall(450, () => {
        if (this.scene.isActive() && !celebrationTarget) void gameState.audio.playVoice("ui:map_greeting");
      });
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.handleScaleResize);
      this.restoreFixedViewport();
      gameState.clearHotspots("Map");
    });
  }

  /** Restore the standard centered 16:9 FIT viewport for all other scenes. */
  private restoreFixedViewport(): void {
    this.scale.scaleMode = Phaser.Scale.FIT;
    this.scale.displaySize.setAspectMode(Phaser.Scale.FIT);
    this.scale.setGameSize(MAP_REFERENCE_WIDTH, MAP_REFERENCE_HEIGHT);
  }

  private buildIslandBubbles(): void {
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
    for (const island of ISLANDS) this.createIslandButton(island, suggestedId);
  }

  private layoutMap(): void {
    const W = this.logicalW;
    const H = this.logicalH;

    // Cover the whole map viewport with the sea/sky plate without distortion.
    const coverScale = Math.max(W / MAP_REFERENCE_WIDTH, H / MAP_REFERENCE_HEIGHT);
    this.bgMap
      .setPosition(W / 2, H / 2)
      .setDisplaySize(MAP_REFERENCE_WIDTH * coverScale, MAP_REFERENCE_HEIGHT * coverScale);

    const hud = mapHudLayout(W, H);
    this.albumBtn.setPosition(hud.album.x, hud.album.y);
    this.adultBtn.setPosition(hud.adult.x, hud.adult.y);
    this.fullscreenBtn?.setPosition(hud.fullscreen.x, hud.fullscreen.y);
    gameState.updateHotspot("album", { x: hud.album.x, y: hud.album.y });
    gameState.updateHotspot("adult-gate", { x: hud.adult.x, y: hud.adult.y });
    if (this.fullscreenBtn) gameState.updateHotspot("fullscreen-toggle", { x: hud.fullscreen.x, y: hud.fullscreen.y });
    this.mascot.setHome(hud.mascot.x, hud.mascot.y);

    for (const bubble of this.bubbleObjs) {
      const pos = mapBubblePosition(bubble.island.index, W, H);
      bubble.container.setPosition(pos.x, pos.y);
      this.bubblePositions[bubble.island.id] = pos;
      gameState.updateHotspot(`island:${bubble.island.id}`, { x: pos.x, y: pos.y });
    }

    this.drawRoute(W, H);
  }

  /** Dotted sailing route through all 10 islands in curriculum unlock order. */
  private drawRoute(W: number, H: number): void {
    const g = this.routeG;
    g.clear();
    const pts = ISLANDS.map((island) => this.bubblePositions[island.id] ?? mapBubblePosition(island.index, W, H));
    g.fillStyle(0xffffff, 0.85);
    for (let i = 0; i < pts.length - 1; i += 1) {
      const p1 = pts[i]!;
      const p2 = pts[i + 1]!;
      const horizontal = Math.abs(p2.x - p1.x) >= Math.abs(p2.y - p1.y);
      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;
      let cx = midX;
      let cy = midY;
      if (horizontal) {
        cy += p1.y < H / 2 ? -24 : 24;
      } else {
        cx += p2.y > p1.y ? 34 : -34;
      }
      const samples: Array<{ x: number; y: number }> = [];
      const n = 64;
      for (let k = 0; k <= n; k += 1) {
        const t = k / n;
        const u = 1 - t;
        samples.push({
          x: u * u * p1.x + 2 * u * t * cx + t * t * p2.x,
          y: u * u * p1.y + 2 * u * t * cy + t * t * p2.y,
        });
      }
      const step = 22;
      let accum = 0;
      for (let k = 1; k < samples.length; k += 1) {
        const a = samples[k - 1]!;
        const b = samples[k]!;
        accum += Math.hypot(b.x - a.x, b.y - a.y);
        if (accum >= step) {
          accum = 0;
          g.fillCircle(b.x, b.y, 3.5);
        }
      }
    }
  }

  private playIslandCelebration(islandId: IslandId, newlyUnlocked: boolean): void {
    this.time.delayedCall(320, () => {
      if (!this.scene.isActive()) return;
      const island = ISLAND_BY_ID[islandId];
      if (!island) return;
      const pos = this.bubblePositions[islandId] ?? mapBubblePosition(island.index, this.logicalW, this.logicalH);
      gameState.audio.playSfx("ui_island");
      if (newlyUnlocked) void gameState.audio.playVoice("ui:new_island");
      burstStars(this, pos.x, pos.y, { count: 24, radius: 170, life: 900, scale: 1.0 });
      if (newlyUnlocked) {
        this.mascot.flyTo(pos.x + 86, pos.y - 64, 420).then(() => {
          if (!this.scene.isActive()) return;
          this.mascot.cheer();
          this.time.delayedCall(900, () => this.mascot.flyHome(500));
        });
      } else {
        this.mascot.cheer();
        this.time.delayedCall(260, () => {
          if (!this.scene.isActive()) return;
          const latest = this.bubblePositions[islandId] ?? pos;
          burstStars(this, latest.x, latest.y, { count: 16, radius: 125, life: 780, scale: 0.85 });
        });
      }
    });
  }

  private createIslandButton(island: IslandDef, suggestedId: IslandId | null): void {
    const state = gameState.progress;
    const met = metCount(state, island.id);
    const points = islandPoints(state, island.id);
    const unlocked = isIslandUnlocked(state, island.id);
    const color = Phaser.Display.Color.HexStringToColor(island.color).color;
    const pos = mapBubblePosition(island.index, this.logicalW, this.logicalH);

    const c = this.add.container(pos.x, pos.y);
    this.bubbleLayer.add(c);
    const g = this.add.graphics();
    // soft shadow + bubble
    g.fillStyle(0x14424f, 0.18);
    g.fillCircle(0, 8, MAP_BUBBLE_RADIUS + 2);
    g.fillStyle(unlocked ? color : 0xb9c6d3, 1);
    g.fillCircle(0, 0, MAP_BUBBLE_RADIUS);
    g.fillStyle(unlocked ? 0xfffbf3 : 0xdfe7ee, 1);
    g.fillCircle(0, -3, 62);
    c.add(g);

    if (unlocked) {
      const icon = this.add.image(0, -6, `island:${island.icon}`).setDisplaySize(106, 106);
      c.add(icon);
      if (suggestedId === island.id) {
        const glow = this.add.graphics();
        glow.lineStyle(6, 0xffffff, 0.95);
        glow.strokeCircle(0, 0, MAP_BUBBLE_RADIUS + 6);
        c.addAt(glow, 0);
        this.tweens.add({
          targets: glow,
          alpha: 0.25,
          scaleX: 1.04,
          scaleY: 1.04,
          duration: 850,
          yoyo: true,
          repeat: -1,
          ease: "Sine.InOut",
        });
      }
    } else {
      const lock = this.add.image(0, -5, "ui:locked_island").setDisplaySize(76, 76);
      c.add(lock);
      const z1 = this.add.image(34, -50, "fx:z").setScale(0.34).setAlpha(0.85);
      const z2 = this.add.image(54, -74, "fx:z").setScale(0.44).setAlpha(0.55);
      c.add(z1);
      c.add(z2);
      this.tweens.add({ targets: [z1, z2], y: "-=8", alpha: 0.35, duration: 1300, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    }

    // 5-point unlock progress row
    const dots = this.add.graphics();
    const dotRow = this.add.container(0, MAP_BUBBLE_DOT_OFFSET_Y);
    drawDots(dots, {
      total: ISLAND_POINTS_NEEDED,
      filled: points,
      color,
      radius: MAP_DOT_RADIUS,
      gap: MAP_DOT_GAP,
      stroke: 0x3d2c20,
    });
    dotRow.add(dots);
    c.add(dotRow);

    c.setInteractive(new Phaser.Geom.Circle(0, 0, MAP_BUBBLE_HIT_RADIUS), Phaser.Geom.Circle.Contains);
    c.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      if (unlocked) {
        gameState.audio.playSfx("ui_button");
        pressBounce(this, c);
        this.time.delayedCall(110, () => {
          if (this.scene.isActive()) this.scene.start("Island", { islandId: island.id });
        });
      } else {
        gameState.audio.playSfx("ui_zzz");
        const base = this.bubblePositions[island.id] ?? pos;
        this.tweens.add({
          targets: c,
          x: base.x + 8,
          duration: 55,
          yoyo: true,
          repeat: 3,
          ease: "Sine.InOut",
          onComplete: () => {
            const latest = this.bubblePositions[island.id] ?? base;
            c.setX(latest.x);
          },
        });
        void gameState.audio.playVoice("ui:locked_island");
      }
    });

    const meta = { unlocked, met, points };
    this.bubblePositions[island.id] = pos;
    hotspot(this, { id: `island:${island.id}`, x: pos.x, y: pos.y, r: MAP_BUBBLE_HIT_RADIUS, meta });
    this.bubbleObjs.push({ island, container: c, meta });
  }
}

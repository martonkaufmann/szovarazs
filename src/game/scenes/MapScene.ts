import Phaser from "phaser";
import { gameState } from "../GameContext.ts";
import { ISLANDS, ISLAND_BY_ID, ISLAND_POINTS_NEEDED, CORE_ISLAND_COUNT, type IslandDef, type IslandId } from "../../data/islands.ts";
import { islandPoints, isIslandUnlocked, metCount } from "../../logic/progress.ts";
import { Mascot } from "../actors/Mascot.ts";
import { burstStars } from "../fx.ts";
import { addFullscreenButton, addIconButton, drawDots, hotspot, pressBounce, setPageBackdrop } from "../ui.ts";

export interface MapSceneData {
  mapPage?: number;
  celebrateIslandId?: IslandId;
}

const MAP_PAGE_COUNT = 2;

function pageOfIsland(island: IslandDef): number {
  return island.index < CORE_ISLAND_COUNT ? 0 : 1;
}

export class MapScene extends Phaser.Scene {
  private mascot!: Mascot;
  private bgMap!: Phaser.GameObjects.Image;
  private pageLayer: Phaser.GameObjects.Container | null = null;
  private pageTweens: Phaser.Tweens.Tween[] = [];
  private pageHotspotIds: string[] = [];
  private prevPageBtn!: Phaser.GameObjects.Container;
  private nextPageBtn!: Phaser.GameObjects.Container;
  private pageDotsG!: Phaser.GameObjects.Graphics;
  private mapPage = 0;
  private dataIn: MapSceneData = {};
  private celebrating = false;

  constructor() {
    super({ key: "Map" });
  }

  init(data: MapSceneData = {}): void {
    this.dataIn = data;
    this.mapPage = data.mapPage ?? 0;
    this.celebrating = false;
    this.pageLayer = null;
    this.pageTweens = [];
    this.pageHotspotIds = [];
  }

  create(): void {
    const newlyUnlocked = gameState.recentlyUnlocked;
    const celebrationTarget: IslandId | null = newlyUnlocked ?? this.dataIn.celebrateIslandId ?? null;
    gameState.recentlyUnlocked = null;
    this.celebrating = newlyUnlocked !== null;

    if (celebrationTarget) {
      this.mapPage = pageOfIsland(ISLAND_BY_ID[celebrationTarget]);
    } else {
      this.mapPage = Math.min(MAP_PAGE_COUNT - 1, Math.max(0, Math.floor(this.dataIn.mapPage ?? 0)));
    }

    gameState.sceneContext = { key: "Map", data: { mapPage: this.mapPage } };
    gameState.setSnapshot("Map", { celebratingIsland: celebrationTarget, mapPage: this.mapPage, mapPageCount: MAP_PAGE_COUNT });
    gameState.audio.setMusic(null);

    this.bgMap = this.add.image(640, 360, "bg:map").setDisplaySize(1280, 720).setDepth(-20);
    this.createPageControls();

    // Sticker album (bottom-left)
    addIconButton(this, {
      x: 100,
      y: 650,
      icon: "album",
      size: 148,
      hotspot: "album",
      pulse: true,
      onClick: () => {
        this.scene.start("StickerAlbum", { returnTo: "Map", page: this.firstIslandOnPage() });
      },
    });

    this.mascot = new Mascot(this, 1178, 640, 0.5);
    this.mascot.setDepth(30);

    addIconButton(this, {
      x: 1232,
      y: 46,
      icon: "adult",
      size: 66,
      alpha: 0.82,
      sound: false,
      hotspot: "adult-gate",
      onClick: () => gameState.openAdultGate(),
    });
    addFullscreenButton(this, { x: 1136, y: 46, size: 64, hotspot: "fullscreen-toggle" });

    this.renderMapPage();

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
      this.clearPage();
      gameState.clearHotspots("Map");
    });
  }

  private pageIslands(): readonly IslandDef[] {
    return ISLANDS.filter((island) => pageOfIsland(island) === this.mapPage);
  }

  private firstIslandOnPage(): IslandId {
    return this.pageIslands()[0]?.id ?? ISLANDS[0]!.id;
  }

  private createPageControls(): void {
    const y = 646;
    this.prevPageBtn = addIconButton(this, {
      x: 794,
      y,
      icon: "back_map",
      size: 84,
      depth: 22,
      sound: false,
      onClick: () => this.changeMapPage(-1),
    });
    this.nextPageBtn = addIconButton(this, {
      x: 1006,
      y,
      icon: "back_map",
      size: 84,
      depth: 22,
      sound: false,
      onClick: () => this.changeMapPage(1),
    });
    const nextImg = this.nextPageBtn.getAt(0) as Phaser.GameObjects.Image;
    nextImg.setFlipX(true);
    this.pageDotsG = this.add.graphics().setDepth(22);
    hotspot(this, { id: "map-page-prev", x: 794, y, r: 42, meta: { page: this.mapPage, disabled: true } });
    hotspot(this, { id: "map-page-next", x: 1006, y, r: 42, meta: { page: this.mapPage, disabled: false } });
  }

  private changeMapPage(delta: number): void {
    const next = Math.min(MAP_PAGE_COUNT - 1, Math.max(0, this.mapPage + delta));
    if (next === this.mapPage) return;
    gameState.audio.playSfx("ui_page");
    this.mapPage = next;
    gameState.sceneContext = { key: "Map", data: { mapPage: this.mapPage } };
    gameState.patchSnapshot({ mapPage: this.mapPage });
    this.renderMapPage();
  }

  private refreshPagingControls(): void {
    const onFirst = this.mapPage <= 0;
    const onLast = this.mapPage >= MAP_PAGE_COUNT - 1;
    this.prevPageBtn.setAlpha(onFirst ? 0.3 : 0.96);
    this.nextPageBtn.setAlpha(onLast ? 0.3 : 0.96);
    gameState.updateHotspot("map-page-prev", { meta: { page: this.mapPage, disabled: onFirst } });
    gameState.updateHotspot("map-page-next", { meta: { page: this.mapPage, disabled: onLast } });

    const g = this.pageDotsG;
    g.clear();
    const gap = 30;
    const startX = 900 - ((MAP_PAGE_COUNT - 1) * gap) / 2;
    for (let i = 0; i < MAP_PAGE_COUNT; i += 1) {
      const x = startX + i * gap;
      if (i === this.mapPage) {
        g.fillStyle(0xffd23f, 1);
        g.fillCircle(x, 646, 11);
        g.lineStyle(4, 0xffffff, 0.95);
        g.strokeCircle(x, 646, 11);
      } else {
        g.fillStyle(0xffffff, 0.8);
        g.fillCircle(x, 646, 9);
        g.lineStyle(3, 0x8a7462, 0.5);
        g.strokeCircle(x, 646, 9);
      }
    }
  }

  private clearPage(): void {
    for (const tw of this.pageTweens) tw.remove();
    this.pageTweens = [];
    if (this.pageLayer) {
      this.tweens.killTweensOf(this.pageLayer.list);
      this.pageLayer.destroy(true);
      this.pageLayer = null;
    }
    for (const id of this.pageHotspotIds) gameState.removeHotspot(id);
    this.pageHotspotIds = [];
  }

  private renderMapPage(): void {
    this.clearPage();
    this.refreshPagingControls();
    this.bgMap.setTexture(this.mapPage === 0 ? "bg:map" : "bg:map_continents");
    setPageBackdrop("#7FD4E4", "#FFD58C", this.mapPage === 0 ? "map" : "map_continents");

    const state = gameState.progress;
    // Suggested island: first unlocked island that has not yet reached its 5 points.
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

    this.pageLayer = this.add.container(0, 0).setDepth(10);
    for (const island of this.pageIslands()) this.createIslandButton(island, suggestedId);
  }

  private playIslandCelebration(islandId: IslandId, newlyUnlocked: boolean): void {
    const island = ISLAND_BY_ID[islandId];
    if (!island) return;
    this.time.delayedCall(320, () => {
      if (!this.scene.isActive()) return;
      gameState.audio.playSfx("ui_island");
      if (newlyUnlocked) void gameState.audio.playVoice("ui:new_island");
      burstStars(this, island.mapPos.x, island.mapPos.y, { count: 24, radius: 210, life: 900, scale: 1.05 });
      if (newlyUnlocked) {
        this.mascot.flyTo(island.mapPos.x + 118, island.mapPos.y - 86, 420).then(() => {
          if (!this.scene.isActive()) return;
          this.mascot.cheer();
          this.time.delayedCall(900, () => this.mascot.flyHome(500));
        });
      } else {
        this.mascot.cheer();
        this.time.delayedCall(260, () => {
          if (this.scene.isActive()) burstStars(this, island.mapPos.x, island.mapPos.y, { count: 16, radius: 140, life: 780, scale: 0.85 });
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
    const { x, y } = island.mapPos;

    const c = this.add.container(x, y);
    this.pageLayer?.add(c);
    const g = this.add.graphics();
    // soft shadow + bubble
    g.fillStyle(0x14424f, 0.18);
    g.fillCircle(0, 12, 104);
    g.fillStyle(unlocked ? color : 0xb9c6d3, 1);
    g.fillCircle(0, 0, 102);
    g.fillStyle(unlocked ? 0xfffbf3 : 0xdfe7ee, 1);
    g.fillCircle(0, -4, 86);
    c.add(g);

    if (unlocked) {
      const icon = this.add.image(0, -8, `island:${island.icon}`).setDisplaySize(154, 154);
      c.add(icon);
      if (suggestedId === island.id) {
        const glow = this.add.graphics();
        glow.lineStyle(8, 0xffffff, 0.95);
        glow.strokeCircle(0, 0, 108);
        c.addAt(glow, 0);
        this.pageTweens.push(
          this.tweens.add({ targets: glow, alpha: 0.25, scaleX: 1.04, scaleY: 1.04, duration: 850, yoyo: true, repeat: -1, ease: "Sine.InOut" }),
        );
      }
    } else {
      const lock = this.add.image(0, -8, "ui:locked_island").setDisplaySize(108, 108);
      c.add(lock);
      const z1 = this.add.image(48, -70, "fx:z").setScale(0.42).setAlpha(0.85);
      const z2 = this.add.image(76, -104, "fx:z").setScale(0.56).setAlpha(0.55);
      c.add(z1);
      c.add(z2);
      this.pageTweens.push(
        this.tweens.add({ targets: [z1, z2], y: "-=10", alpha: 0.35, duration: 1300, yoyo: true, repeat: -1, ease: "Sine.InOut" }),
      );
    }

    // 5-point unlock progress row
    const dots = this.add.graphics();
    const dotRow = this.add.container(0, 122);
    drawDots(dots, { total: ISLAND_POINTS_NEEDED, filled: points, color, radius: 8, gap: 26, stroke: 0x3d2c20 });
    dotRow.add(dots);
    c.add(dotRow);

    c.setInteractive(new Phaser.Geom.Circle(0, 0, 108), Phaser.Geom.Circle.Contains);
    c.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      if (unlocked) {
        gameState.audio.playSfx("ui_button");
        pressBounce(this, c);
        this.time.delayedCall(110, () => {
          if (this.scene.isActive()) this.scene.start("Island", { islandId: island.id });
        });
      } else {
        gameState.audio.playSfx("ui_zzz");
        this.pageTweens.push(
          this.tweens.add({
            targets: c,
            x: x + 8,
            duration: 55,
            yoyo: true,
            repeat: 3,
            ease: "Sine.InOut",
            onComplete: () => c.setX(x),
          }),
        );
        void gameState.audio.playVoice("ui:locked_island");
      }
    });

    const hotspotId = `island:${island.id}`;
    this.pageHotspotIds.push(hotspotId);
    hotspot(this, { id: hotspotId, x, y, r: 108, meta: { unlocked, met, points, page: this.mapPage } });
  }
}

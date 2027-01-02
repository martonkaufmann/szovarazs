import Phaser from "phaser";
import { gameState } from "../GameContext.ts";
import { ISLANDS, ISLAND_BY_ID, type IslandId } from "../../data/islands.ts";
import { ISLAND_WORDS } from "../../data/words.ts";
import { wordNormalKey } from "../../data/clipScript.ts";
import { upperWord } from "../../logic/textDisplay.ts";
import { wordProgress } from "../../logic/progress.ts";
import { ObjectActor } from "../actors/ObjectActor.ts";
import { ensureImages } from "../assetLoader.ts";
import { startSceneWarm } from "../sceneNav.ts";
import { burstStars, sparkleAt } from "../fx.ts";
import { addIconButton, addCard, hotspot, setPageBackdrop, txt } from "../ui.ts";

export interface AlbumSceneData {
  returnTo?: "Map" | "Island";
  islandId?: IslandId;
  page?: IslandId;
}

const GRID_POS = [
  { x: 206, y: 310 },
  { x: 496, y: 310 },
  { x: 786, y: 310 },
  { x: 1076, y: 310 },
  { x: 206, y: 536 },
  { x: 496, y: 536 },
  { x: 786, y: 536 },
  { x: 1076, y: 536 },
];

/** Living Sticker Album: one page per island, tapping a sticker replays its word. */
export class StickerAlbumScene extends Phaser.Scene {
  private returnTo: "Map" | "Island" = "Map";
  private returnIslandId: IslandId | undefined;
  private page: IslandId = "otthon";
  private pageLayer!: Phaser.GameObjects.Container;
  private bgImage!: Phaser.GameObjects.Image;
  private tabObjs: Array<{ id: IslandId; ring: Phaser.GameObjects.Graphics; x: number; y: number }> = [];
  private pageTweens: Phaser.Tweens.Tween[] = [];
  private pageLoadToken = 0;
  private cancelPageLoad: (() => void) | null = null;

  constructor() {
    super({ key: "StickerAlbum" });
  }

  init(data: AlbumSceneData): void {
    this.returnTo = data.returnTo ?? "Map";
    this.returnIslandId = data.islandId;
    this.page = data.page ?? data.islandId ?? "otthon";
    this.tabObjs = [];
    this.pageTweens = [];
    this.pageLoadToken = 0;
    this.cancelPageLoad = null;
  }

  private pageImages(islandId: IslandId) {
    return [
      { key: `bg:${islandId}_awake`, url: `./assets/bg/${islandId}_awake.png` },
      ...ISLAND_WORDS[islandId].map((w) => ({
        key: `wordimg:${w.id}`,
        url: `./assets/flaticon/words/${w.id}.png`,
      })),
    ];
  }

  create(): void {
    gameState.sceneContext = {
      key: "StickerAlbum",
      data: { returnTo: this.returnTo, islandId: this.returnIslandId, page: this.page },
    };

    this.bgImage = this.add.image(640, 360, `bg:${this.page}_awake`).setDisplaySize(1280, 720).setDepth(-20).setAlpha(0.65);
    const overlay = this.add.graphics().setDepth(-15);
    overlay.fillStyle(0xfff8ee, 0.55);
    overlay.fillRect(0, 0, 1280, 720);
    addCard(this, 640, 414, 1216, 584, { radius: 40, fill: 0xfffdf8, alpha: 0.95, shadow: true }, -10);

    addIconButton(this, {
      x: 72,
      y: 68,
      icon: "back_map",
      size: 86,
      depth: 45,
      hotspot: "album-back",
      onClick: () => this.goBack(),
    });

    ISLANDS.forEach((island, idx) => {
      // Compact single row fits all 11 islands between the Back button and the Adult padlock.
      const x = 212 + idx * 92;
      const y = 68;
      const c = this.add.container(x, y).setDepth(44);
      const ring = this.add.graphics();
      const circle = this.add.circle(0, 0, 36, 0xfffbf3, 0.96).setStrokeStyle(4, 0xd9c7b4, 1);
      const icon = this.add.image(0, 0, `island:${island.icon}`).setDisplaySize(62, 62);
      c.add([ring, circle, icon]);
      c.setInteractive(new Phaser.Geom.Circle(0, 0, 40), Phaser.Geom.Circle.Contains);
      c.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
        if (this.page === island.id) return;
        gameState.audio.playSfx("ui_page");
        this.page = island.id;
        gameState.audio.setMusic(this.page);
        setPageBackdrop(island.skyColor, island.softColor, `${island.id}_awake`);
        this.redrawTabs();
        const token = ++this.pageLoadToken;
        this.cancelPageLoad?.();
        this.cancelPageLoad = ensureImages(this, this.pageImages(island.id), () => {
          this.cancelPageLoad = null;
          if (token !== this.pageLoadToken || !this.scene.isActive()) return;
          this.drawPage();
        });
      });
      this.tabObjs.push({ id: island.id, ring, x, y });
      hotspot(this, { id: `tab:${island.id}`, x, y, r: 40, meta: { islandId: island.id, index: idx } });
    });

    addIconButton(this, {
      x: 1232,
      y: 46,
      icon: "adult",
      size: 64,
      alpha: 0.8,
      sound: false,
      depth: 45,
      hotspot: "adult-gate",
      onClick: () => gameState.openAdultGate(),
    });

    this.pageLayer = this.add.container(0, 0).setDepth(1);
    this.redrawTabs();
    this.drawPage();
    gameState.audio.setMusic(this.page);

    // Ambient album greeting never competes with or cancels a tapped sticker/tab voice.
    let ambientGreetTimer: Phaser.Time.TimerEvent | null = null;
    const cancelAmbientGreeting = (): void => {
      ambientGreetTimer?.remove(false);
      ambientGreetTimer = null;
    };
    if (!gameState.albumGreeted) {
      gameState.albumGreeted = true;
      ambientGreetTimer = this.time.delayedCall(380, () => {
        ambientGreetTimer = null;
        if (this.scene.isActive()) void gameState.audio.playVoice("ui:album_greeting");
      });
    }
    this.input.once(Phaser.Input.Events.POINTER_DOWN, cancelAmbientGreeting);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.pageLoadToken += 1;
      this.cancelPageLoad?.();
      this.cancelPageLoad = null;
      for (const tw of this.pageTweens) tw.remove();
      this.pageTweens = [];
      gameState.audio.stopVoice(20);
      gameState.clearHotspots("StickerAlbum");
    });
  }

  private goBack(): void {
    gameState.audio.stopVoice(20);
    if (this.returnTo === "Island" && this.returnIslandId) {
      startSceneWarm(this, "Island", { islandId: this.returnIslandId });
    } else {
      startSceneWarm(this, "Map");
    }
  }

  private redrawTabs(): void {
    for (const tab of this.tabObjs) {
      const island = ISLAND_BY_ID[tab.id];
      const active = tab.id === this.page;
      tab.ring.clear();
      if (active) {
        const color = Phaser.Display.Color.HexStringToColor(island.color).color;
        tab.ring.lineStyle(5, color, 1);
        tab.ring.strokeCircle(0, 0, 41);
        tab.ring.fillStyle(color, 0.22);
        tab.ring.fillCircle(0, 0, 38);
      }
    }
  }

  private drawPage(): void {
    // Remove previous page's stickers, tweens & rebuild cleanly.
    for (const tw of this.pageTweens) tw.remove();
    this.pageTweens = [];
    for (const key of [...gameState.hotspots.keys()]) {
      if (key.startsWith("sticker:")) gameState.removeHotspot(key);
    }
    this.pageLayer.destroy(true);
    this.pageLayer = this.add.container(0, 0).setDepth(1);

    const island = ISLAND_BY_ID[this.page];
    setPageBackdrop(island.skyColor, island.softColor, `${this.page}_awake`);
    if (this.bgImage && this.bgImage.scene) this.bgImage.setTexture(`bg:${this.page}_awake`);

    const words = ISLAND_WORDS[this.page];
    const state = gameState.progress;
    let visibleMet = 0;

    words.forEach((word, i) => {
      const pos = GRID_POS[i]!;
      const wp = wordProgress(state, word.id);
      const card = this.add.container(pos.x, pos.y);
      this.pageLayer.add(card);
      const g = this.add.graphics();
      const w = 262;
      const h = 204;
      if (wp.met) {
        visibleMet += 1;
        const color = Phaser.Display.Color.HexStringToColor(word.color).color;
        g.fillStyle(0x4a3728, 0.1);
        g.fillRoundedRect(-w / 2 + 3, -h / 2 + 6, w, h, 28);
        g.fillStyle(color, 0.26);
        g.fillRoundedRect(-w / 2, -h / 2, w, h, 28);
        g.fillStyle(0xfffdf8, 0.74);
        g.fillRoundedRect(-w / 2 + 8, -h / 2 + 8, w - 16, h - 16, 22);
        g.lineStyle(5, color, 0.9);
        g.strokeRoundedRect(-w / 2, -h / 2, w, h, 28);
        card.add(g);

        const actor = new ObjectActor(this, pos.x, pos.y - 24, word, 0.42);
        this.pageLayer.add(actor);
        const label = txt(this, pos.x, pos.y + 74, upperWord(word.text), 34, "#3D2C20");
        this.pageLayer.add(label);

        card.setInteractive(new Phaser.Geom.Rectangle(-w / 2, -h / 2, w, h), Phaser.Geom.Rectangle.Contains);
        card.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
          actor.react();
          gameState.audio.playSfx(word.sfx, 0.85, { speechOverlap: true });
          void gameState.audio.playVoice(wordNormalKey(word.id), { interrupt: true });
          sparkleAt(this, pos.x, pos.y - 30);
          burstStars(this, pos.x, pos.y - 34, { count: 6, radius: 60, life: 460, scale: 0.55 });
        });
        hotspot(this, { id: `sticker:${word.id}`, x: pos.x, y: pos.y, r: 86, meta: { met: true, wordId: word.id } });
      } else {
        g.fillStyle(0x8a97a6, 0.1);
        g.fillRoundedRect(-w / 2 + 3, -h / 2 + 7, w, h, 28);
        g.fillStyle(0xeef2f6, 0.92);
        g.fillRoundedRect(-w / 2, -h / 2, w, h, 28);
        g.lineStyle(5, 0xc4cfdb, 1);
        g.strokeRoundedRect(-w / 2, -h / 2, w, h, 28);
        card.add(g);
        const q = txt(this, pos.x, pos.y - 8, "?", 78, "#B7C3D0");
        this.pageLayer.add(q);
        const z = this.add.image(pos.x + 58, pos.y - 56, "fx:z").setScale(0.5).setAlpha(0.55);
        this.pageLayer.add(z);
        this.pageTweens.push(
          this.tweens.add({ targets: z, y: pos.y - 68, alpha: 0.35, duration: 1400, yoyo: true, repeat: -1, ease: "Sine.InOut" }),
        );
        hotspot(this, { id: `sticker:${word.id}`, x: pos.x, y: pos.y, r: 86, meta: { met: false, wordId: word.id } });
      }
    });

    gameState.setSnapshot("StickerAlbum", {
      page: this.page,
      returnTo: this.returnTo,
      returnIslandId: this.returnIslandId ?? null,
      visibleWordIds: words.filter((w) => wordProgress(state, w.id).met).map((w) => w.id),
      metOnPage: visibleMet,
    });
  }
}

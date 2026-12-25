import Phaser from "phaser";
import { gameState } from "../GameContext.ts";
import { ISLANDS, ISLAND_POINTS_NEEDED, WORDS_PER_ISLAND, type IslandDef } from "../../data/islands.ts";
import { islandPoints, isIslandUnlocked, metCount } from "../../logic/progress.ts";
import { Mascot } from "../actors/Mascot.ts";
import { burstStars } from "../fx.ts";
import { addFullscreenButton, addIconButton, drawDots, hotspot, pressBounce, setPageBackdrop } from "../ui.ts";

export class MapScene extends Phaser.Scene {
  private mascot!: Mascot;
  private celebrating = false;

  constructor() {
    super({ key: "Map" });
  }

  create(): void {
    gameState.sceneContext = { key: "Map", data: {} };
    gameState.setSnapshot("Map", { celebratingIsland: null });
    gameState.audio.setMusic(null);
    setPageBackdrop("#7FD4E4", "#FFD58C", "map");

    this.add.image(640, 360, "bg:map").setDisplaySize(1280, 720).setDepth(-20);

    const state = gameState.progress;
    const celebrating = gameState.recentlyUnlocked;
    gameState.recentlyUnlocked = null;
    this.celebrating = false;

    // Suggested island: first unlocked island that has not yet reached its 5 points.
    let suggestedId: string | null = null;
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

    // Sticker album (bottom-left)
    addIconButton(this, {
      x: 100,
      y: 650,
      icon: "album",
      size: 148,
      hotspot: "album",
      pulse: true,
      onClick: () => {
        this.scene.start("StickerAlbum", { returnTo: "Map" });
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

    // Unlocked-island celebration (e.g. after the 5th word on the previous island)
    if (celebrating) {
      const island = ISLANDS.find((i) => i.id === celebrating);
      if (island) {
        this.celebrating = true;
        gameState.setSnapshot("Map", { celebratingIsland: island.id });
        this.time.delayedCall(320, () => {
          if (!this.scene.isActive()) return;
          gameState.audio.playSfx("ui_island");
          void gameState.audio.playVoice("ui:new_island");
          burstStars(this, island.mapPos.x, island.mapPos.y, { count: 24, radius: 210, life: 900, scale: 1.05 });
          this.mascot.flyTo(island.mapPos.x + 118, island.mapPos.y - 86, 420).then(() => {
            this.mascot.cheer();
            this.time.delayedCall(900, () => this.mascot.flyHome(500));
          });
        });
      }
    }

    if (!gameState.mapGreeted) {
      gameState.mapGreeted = true;
      this.time.delayedCall(450, () => {
        if (this.scene.isActive() && !celebrating) void gameState.audio.playVoice("ui:map_greeting");
      });
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      gameState.clearHotspots("Map");
    });
  }

  private createIslandButton(island: IslandDef, suggestedId: string | null): void {
    const state = gameState.progress;
    const met = metCount(state, island.id);
    const points = islandPoints(state, island.id);
    const unlocked = isIslandUnlocked(state, island.id);
    const color = Phaser.Display.Color.HexStringToColor(island.color).color;
    const { x, y } = island.mapPos;

    const c = this.add.container(x, y).setDepth(10);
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
        this.tweens.add({ targets: glow, alpha: 0.25, scaleX: 1.04, scaleY: 1.04, duration: 850, yoyo: true, repeat: -1, ease: "Sine.InOut" });
      }
    } else {
      const lock = this.add.image(0, -8, "ui:locked_island").setDisplaySize(108, 108);
      c.add(lock);
      const z1 = this.add.image(48, -70, "fx:z").setScale(0.42).setAlpha(0.85);
      const z2 = this.add.image(76, -104, "fx:z").setScale(0.56).setAlpha(0.55);
      c.add(z1);
      c.add(z2);
      this.tweens.add({ targets: [z1, z2], y: "-=10", alpha: 0.35, duration: 1300, yoyo: true, repeat: -1, ease: "Sine.InOut" });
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
          this.scene.start("Island", { islandId: island.id });
        });
      } else {
        gameState.audio.playSfx("ui_zzz");
        this.tweens.add({ targets: c, x: x + 8, duration: 55, yoyo: true, repeat: 3, ease: "Sine.InOut", onComplete: () => c.setX(x) });
        void gameState.audio.playVoice("ui:locked_island");
      }
    });

    hotspot(this, { id: `island:${island.id}`, x, y, r: 108, meta: { unlocked, met, points } });
  }
}

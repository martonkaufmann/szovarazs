import { HUD_BOOK_ICON_SIZE, mapHudLayout } from "../../logic/mapLayout.ts";
import Phaser from "phaser";
import { gameState } from "../GameContext.ts";
import { ISLAND_BY_ID, ISLAND_POINTS_NEEDED, WORDS_PER_ISLAND, type IslandId } from "../../data/islands.ts";
import { ISLAND_WORDS } from "../../data/words.ts";
import { wordNormalKey } from "../../data/clipScript.ts";
import { allIslandWordsComplete, islandComplete, islandPoints, metCount, wordProgress, type RoundActivity } from "../../logic/progress.ts";
import { ObjectActor } from "../actors/ObjectActor.ts";
import { Mascot } from "../actors/Mascot.ts";
import { promoteIslandPrefetch, startSceneWarm } from "../sceneNav.ts";
import { burstStars, confettiRain, sparkleAt } from "../fx.ts";
import { addIconButton, addCard, hotspot, setPageBackdrop, showWordBadge } from "../ui.ts";
import { TIMING } from "../timing.ts";

const ISLAND_PLAY_BUTTON_DELAY_MS = 3500;
const ISLAND_PLAY_BUTTON_FADE_MS = 700;

export interface IslandSceneData {
  islandId: IslandId;
  roundDone?: { activity: RoundActivity; freshWords: string[]; milestone?: boolean };
  freshWords?: string[];
  unlockNotice?: boolean;
}

function drawIslandHud(g: Phaser.GameObjects.Graphics, points: number, met: number, color: number): void {
  g.clear();
  // Row 1: 5 bigger point pips (goal: 5 points completes the island).
  const pointGap = 30;
  const pointsStart = -((ISLAND_POINTS_NEEDED - 1) * pointGap) / 2;
  for (let i = 0; i < ISLAND_POINTS_NEEDED; i += 1) {
    const x = pointsStart + i * pointGap;
    if (i < points) {
      g.fillStyle(color, 1);
      g.fillCircle(x, -12, 10);
      g.lineStyle(3, 0xffffff, 1);
      g.strokeCircle(x, -12, 10);
    } else {
      g.fillStyle(0xffffff, 0.8);
      g.fillCircle(x, -12, 10);
      g.lineStyle(3, 0x8a7462, 0.45);
      g.strokeCircle(x, -12, 10);
    }
  }
  // Row 2: 8 smaller awakened-word dots.
  const wordGap = 15;
  const wordsStart = -((WORDS_PER_ISLAND - 1) * wordGap) / 2;
  for (let i = 0; i < WORDS_PER_ISLAND; i += 1) {
    const x = wordsStart + i * wordGap;
    g.fillStyle(i < met ? color : 0xdfceb9, i < met ? 1 : 0.9);
    g.fillCircle(x, 19, 4.6);
    if (i < met) {
      g.lineStyle(1.5, 0xffffff, 0.9);
      g.strokeCircle(x, 19, 4.6);
    }
  }
}

export class IslandScene extends Phaser.Scene {
  private islandId: IslandId = "otthon";
  private dataIn: IslandSceneData = { islandId: "otthon" };
  private mascot!: Mascot;

  constructor() {
    super({ key: "Island" });
  }

  init(data: IslandSceneData): void {
    this.dataIn = data;
    this.islandId = data.islandId;
  }

  create(): void {
    const island = ISLAND_BY_ID[this.islandId];
    const state = gameState.progress;
    const points = islandPoints(state, this.islandId);
    const met = metCount(state, this.islandId);
    const done = islandComplete(state, this.islandId);
    const allDone = allIslandWordsComplete(state, this.islandId);
    const islandColor = Phaser.Display.Color.HexStringToColor(island.color).color;
    const words = ISLAND_WORDS[this.islandId];
    const freshWords = this.dataIn.roundDone?.freshWords ?? this.dataIn.freshWords ?? [];
    const freshSet = new Set(freshWords);
    const roundDone = this.dataIn.roundDone;

    gameState.sceneContext = { key: "Island", data: { islandId: this.islandId } };
    gameState.setSnapshot("Island", {
      islandId: this.islandId,
      metCount: met,
      points,
      targetPoints: ISLAND_POINTS_NEEDED,
      islandComplete: done,
      roundDone: roundDone?.activity ?? null,
      roundMilestone: roundDone?.milestone === true,
      allGamesDone: allDone,
      freshWords: [...freshWords],
      panelVisible: false,
      hatchSequence: [],
      ctaPulseActive: !allDone && !roundDone,
    });
    setPageBackdrop(island.skyColor, island.softColor, `${island.id}_awake`);
    gameState.audio.setMusic(this.islandId);
    promoteIslandPrefetch(this.textures, this.islandId);

    // Background: sleeping plate + awake plate whose alpha grows with awakened words.
    this.add.image(640, 360, `bg:${this.islandId}_sleeping`).setDisplaySize(1280, 720).setDepth(-20);
    const awakeBg = this.add.image(640, 360, `bg:${this.islandId}_awake`).setDisplaySize(1280, 720).setDepth(-19);
    awakeBg.setAlpha(met === 0 ? 0 : 0.06 + 0.94 * (met / WORDS_PER_ISLAND));
    if (met > 0) awakeBg.setAlpha(0);
    this.tweens.add({ targets: awakeBg, alpha: met === 0 ? 0 : 0.06 + 0.94 * (met / WORDS_PER_ISLAND), duration: 700, ease: "Sine.Out" });

    // Objects & spots (still driven by awakened `met` words).
    const freshOrder: string[] = [];
    words.forEach((word, idx) => {
      const spot = island.spots[idx]!;
      const wp = wordProgress(state, word.id);
      if (!wp.met) {
        // Generic sleeping nest — deliberately reveals no silhouette or shape hint.
        const nest = this.add.container(spot.x, spot.y + 26).setDepth(1);
        const g = this.add.graphics();
        g.fillStyle(0xffffff, 0.26);
        g.fillEllipse(0, 0, 112 * spot.scale + 34, 46 * spot.scale + 14);
        g.lineStyle(4, 0xffffff, 0.5);
        g.strokeEllipse(0, 0, 100 * spot.scale + 30, 38 * spot.scale + 12);
        nest.add(g);
        const star = this.add.image(26, -38, "fx:sparkle").setScale(0.38).setAlpha(0.4);
        nest.add(star);
        this.tweens.add({ targets: star, alpha: 0.15, scale: 0.3, duration: 1500 + idx * 110, yoyo: true, repeat: -1, ease: "Sine.InOut" });
        return;
      }

      const patch = this.add.image(spot.x, spot.y + 26, `patch:${word.id}`).setDisplaySize(210 * (spot.scale / 0.48), 210 * (spot.scale / 0.48));
      patch.setAlpha(0.88).setDepth(1);

      const actor = new ObjectActor(this, spot.x, spot.y, word, spot.scale * 1.02);
      actor.setDepth(6 + idx * 0.01);
      const hitRadius = 152 * spot.scale * 1.04;
      actor.setInteractive(new Phaser.Geom.Circle(0, 0, hitRadius), Phaser.Geom.Circle.Contains);
      actor.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
        actor.react();
        gameState.audio.playSfx(word.sfx, 1, { speechOverlap: true });
        void gameState.audio.playVoice(wordNormalKey(word.id));
        sparkleAt(this, spot.x, spot.y - 24);
        showWordBadge(this, spot.x, spot.y - 104, word.text, { color: 0xfffbf3 });
      });
      hotspot(this, {
        id: `object:${word.id}`,
        x: spot.x,
        y: spot.y,
        r: hitRadius,
        meta: { wordId: word.id, met: true },
      });

      if (freshSet.has(word.id)) {
        const delay = freshOrder.length * 160;
        freshOrder.push(word.id);
        void actor.hatchPop(delay).then(() => {
          if (!this.scene.isActive()) return;
          burstStars(this, spot.x, spot.y, { count: 10, radius: 105, life: 620, scale: 0.72 });
          gameState.audio.playSfx(word.sfx, 0.7);
          this.time.delayedCall(120, () => {
            if (this.scene.isActive()) showWordBadge(this, spot.x, spot.y - 104, word.text, { color: 0xfffbf3 });
          });
        });
      }
    });
    gameState.patchSnapshot({ hatchSequence: freshOrder });

    // Top HUD: back to map, combined points + words card, adult gate.
    addIconButton(this, {
      x: 68,
      y: 64,
      icon: "back_map",
      size: 94,
      hotspot: "back-map",
      onClick: () => {
        startSceneWarm(this, "Map");
      },
    });

    const hudCard = addCard(this, 640, 48, 330, 76, { radius: 32, fill: 0xfffbf3, alpha: 0.92, shadow: false }, 30);
    const hudG = this.add.graphics();
    drawIslandHud(hudG, points, met, islandColor);
    hudCard.container.add(hudG);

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

    // Bottom bar: main island game in center, album book bottom-left and bee bottom-right —
    // identical placement and size to MapScene HUD (driven by shared mapHudLayout + HUD_BOOK_ICON_SIZE).
    // Only the blue play icon is used to start games on the island (never the ABC icon).

    const bottomHud = mapHudLayout(this.scale.width, this.scale.height);
    addIconButton(this, {
      x: bottomHud.album.x,
      y: bottomHud.album.y,
      icon: "album",
      size: HUD_BOOK_ICON_SIZE,
      pulse: false,
      hotspot: "album",
      onClick: () => {
        startSceneWarm(this, "StickerAlbum", { returnTo: "Island", islandId: this.islandId, page: this.islandId });
      },
    });

    this.mascot = new Mascot(this, bottomHud.mascot.x, bottomHud.mascot.y, 0.5);
    this.mascot.setDepth(30);

    if (roundDone) {
      if (allDone) {
        // All 8 games completed: celebrate directly on the island (fanfare + praise),
        // with NO card, NO star emblem, NO home or play/ABC icons. Back button returns to map.
        this.time.delayedCall(900, () => this.celebrateAllGamesDone());
      } else {
        // Not all 8 completed: let the child admire their unlocked things first for a few
        // seconds with NO game icon, then gently fade in the single play button at its spot.
        this.time.delayedCall(ISLAND_PLAY_BUTTON_DELAY_MS, () => this.addPlayButton(points, true));
      }
    } else if (!allDone) {
      this.addPlayButton(points, false);
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      gameState.clearHotspots("Island");
    });
  }

  private addPlayButton(points: number, fadeIn: boolean): void {
    if (allIslandWordsComplete(gameState.progress, this.islandId)) return;
    // The ONLY game-start icon on the island screen is the blue play button (no ABC icon, no box).
    const btn = addIconButton(this, {
      x: 640,
      y: 632,
      icon: "play_again",
      size: 124,
      depth: 40,
      hotspot: "activity:island-game",
      pulse: true,
      meta: { available: true, points, targetPoints: ISLAND_POINTS_NEEDED },
      onClick: () => {
        if (!this.scene.isActive()) return;
        startSceneWarm(this, "IslandGame", { islandId: this.islandId });
      },
    });
    if (fadeIn) {
      // Pure alpha fade-in on the button only (pulse tween only touches scale, never alpha).
      btn.setAlpha(0);
      gameState.patchSnapshot({ ctaPulseActive: true, panelVisible: false });
      this.tweens.add({ targets: btn, alpha: 1, duration: ISLAND_PLAY_BUTTON_FADE_MS, ease: "Sine.Out" });
    }
  }

  private celebrateAllGamesDone(): void {
    if (!this.scene.isActive()) return;
    gameState.patchSnapshot({ allGamesDone: true, panelVisible: false });
    confettiRain(this, 2800);
    burstStars(this, 640, 240, { count: 34, radius: 330, life: 1050, scale: 1.1 });
    this.time.delayedCall(500, () => {
      if (!this.scene.isActive()) return;
      burstStars(this, 330, 220, { count: 20, radius: 190, life: 950, scale: 1 });
      burstStars(this, 950, 220, { count: 20, radius: 190, life: 950, scale: 1 });
      gameState.audio.playSfx("ui_sparkle", 0.5, { speechOverlap: true });
    });
    gameState.audio.playSfx("fanfare", 1, { speechOverlap: true });
    this.time.delayedCall(980, () => {
      if (!this.scene.isActive()) return;
      void gameState.audio.playVoice("ui:island_all_done", { interrupt: false }).then((played) => {
        // After finishing the 8th game, wait until the praise finishes naturally,
        // then return to the islands map 2–3 seconds later. Revisiting the completed
        // island hub (no roundDone) never auto-navigates, and interrupting the voice
        // by tapping an object cancels the auto-return so the child is not rushed.
        if (!played || !this.scene.isActive() || !this.dataIn.roundDone) return;
        this.time.delayedCall(TIMING.allDoneReturnMs, () => {
          if (!this.scene.isActive() || !this.dataIn.roundDone) return;
          if (!allIslandWordsComplete(gameState.progress, this.islandId)) return;
          startSceneWarm(this, "Map");
        });
      });
    });
  }

}

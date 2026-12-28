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
import { addIconButton, addCard, hotspot, pressBounce, setPageBackdrop, showWordBadge } from "../ui.ts";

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
  private panelVisible = false;

  constructor() {
    super({ key: "Island" });
  }

  init(data: IslandSceneData): void {
    this.dataIn = data;
    this.islandId = data.islandId;
    this.panelVisible = false;
  }

  create(): void {
    const island = ISLAND_BY_ID[this.islandId];
    const state = gameState.progress;
    const met = metCount(state, this.islandId);
    const points = islandPoints(state, this.islandId);
    const done = islandComplete(state, this.islandId);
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
      allGamesDone: false,
      freshWords: [...freshWords],
      panelVisible: false,
      hatchSequence: [],
      ctaPulseActive: true,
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
        gameState.audio.playSfx(word.sfx);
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
        if (this.panelVisible) return;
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
    this.createMainGameButton(islandColor, points);

    const bottomHud = mapHudLayout(this.scale.width, this.scale.height);
    addIconButton(this, {
      x: bottomHud.album.x,
      y: bottomHud.album.y,
      icon: "album",
      size: HUD_BOOK_ICON_SIZE,
      pulse: false,
      hotspot: "album",
      onClick: () => {
        if (this.panelVisible) return;
        startSceneWarm(this, "StickerAlbum", { returnTo: "Island", islandId: this.islandId, page: this.islandId });
      },
    });

    this.mascot = new Mascot(this, bottomHud.mascot.x, bottomHud.mascot.y, 0.5);
    this.mascot.setDepth(30);

    if (roundDone) {
      this.time.delayedCall(520, () => this.showRoundPanel(roundDone));
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      gameState.clearHotspots("Island");
    });
  }

  private createMainGameButton(islandColor: number, points: number): void {
    const x = 640;
    // Slightly above the bottom edge so the whole button and its ripple stay visible.
    const y = 632;

    // Always-on breathing halo + expanding ripple rings make the main CTA obvious.
    const halo = this.add.circle(x, y, 86, 0, 0).setStrokeStyle(7, 0xffffff, 0.95).setDepth(39);
    this.tweens.add({
      targets: halo,
      scale: { from: 1, to: 1.07 },
      alpha: { from: 0.95, to: 0.3 },
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: "Sine.InOut",
    });
    for (let i = 0; i < 2; i += 1) {
      const ripple = this.add.circle(x, y, 80, 0, 0).setStrokeStyle(6, i === 0 ? islandColor : 0xffd23f, 0.85).setDepth(39);
      ripple.setScale(0.96).setAlpha(0.8);
      this.tweens.add({
        targets: ripple,
        scale: 1.28,
        alpha: 0,
        duration: 1800,
        delay: i * 900,
        repeat: -1,
        ease: "Sine.Out",
      });
    }

    const c = this.add.container(x, y).setDepth(40);
    const g = this.add.graphics();
    g.fillStyle(0x4a3728, 0.16);
    g.fillCircle(0, 9, 80);
    g.fillStyle(0xfffbf3, 0.98);
    g.fillCircle(0, 0, 76);
    g.lineStyle(7, islandColor, 1);
    g.strokeCircle(0, 0, 76);
    c.add(g);
    const img = this.add.image(0, -2, "ui:island_game").setDisplaySize(142, 142);
    c.add(img);

    c.setInteractive(new Phaser.Geom.Circle(0, 0, 76), Phaser.Geom.Circle.Contains);
    c.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      if (this.panelVisible) return;
      gameState.audio.playSfx("ui_button");
      pressBounce(this, c);
      this.time.delayedCall(90, () => {
        if (this.scene.isActive()) startSceneWarm(this, "IslandGame", { islandId: this.islandId });
      });
    });

    hotspot(this, {
      id: "activity:island-game",
      x,
      y,
      r: 80,
      meta: { available: true, points, targetPoints: ISLAND_POINTS_NEEDED },
    });
  }

  private showRoundPanel(roundDone: { activity: RoundActivity; freshWords: string[]; milestone?: boolean }): void {
    if (!this.scene.isActive()) return;
    this.panelVisible = true;
    const island = ISLAND_BY_ID[this.islandId];
    const color = Phaser.Display.Color.HexStringToColor(island.color).color;
    const allGamesDone = allIslandWordsComplete(gameState.progress, this.islandId);
    const islandDone = islandComplete(gameState.progress, this.islandId);
    const milestone = roundDone.milestone === true;
    gameState.patchSnapshot({ panelVisible: true, islandComplete: islandDone, roundMilestone: milestone, allGamesDone });
    if (allGamesDone) {
      // No play CTA behind or on the all-8-completed card — only the home button is offered.
      gameState.removeHotspot("activity:island-game");
      gameState.removeHotspot("round-continue");
    }

    const blocker = this.add.zone(640, 360, 1280, 720).setOrigin(0.5).setInteractive();
    blocker.setDepth(54);
    blocker.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      /* swallow taps outside buttons */
    });

    const panelW = allGamesDone ? 620 : milestone ? 600 : 560;
    const panelH = allGamesDone ? 360 : milestone ? 300 : 236;
    const panelY = allGamesDone ? 540 : milestone ? 560 : 592;
    const btnY = allGamesDone ? 606 : milestone ? 616 : 590;
    const panel = addCard(
      this,
      640,
      panelY,
      panelW,
      panelH,
      { radius: 36, fill: 0xfffbf3, stroke: allGamesDone || milestone ? 0xffc93c : color, strokeWidth: allGamesDone || milestone ? 9 : 7 },
      60,
    );
    panel.container.setScale(0.75);
    panel.container.setAlpha(0);
    this.tweens.add({ targets: panel.container, scale: 1, alpha: 1, duration: 320, ease: "Back.Out" });

    if (allGamesDone) {
      // Golden 3-star medal emblem (distinct from the home icon below it).
      const emblem = this.add.container(640, 442).setDepth(64);
      const medalBg = this.add.graphics();
      medalBg.fillStyle(0xfff1bd, 1);
      medalBg.fillCircle(0, 0, 66);
      medalBg.lineStyle(6, 0xffc93c, 1);
      medalBg.strokeCircle(0, 0, 66);
      emblem.add(medalBg);
      const leftStar = this.add.image(-40, 14, "fx:star5").setDisplaySize(42, 42).setAngle(-18);
      const rightStar = this.add.image(40, 14, "fx:star5").setDisplaySize(42, 42).setAngle(18);
      const mainStar = this.add.image(0, -8, "fx:star5").setDisplaySize(68, 68);
      emblem.add([leftStar, rightStar, mainStar]);
      emblem.setScale(0.4).setAlpha(0);
      this.tweens.add({ targets: emblem, scale: 1, alpha: 1, duration: 380, delay: 120, ease: "Back.Out" });
      this.tweens.add({ targets: mainStar, angle: 8, duration: 900, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    } else if (milestone) {
      const emblem = this.add.container(640, 480).setDepth(64);
      const emblemImg = this.add.image(0, 0, `island:${island.icon}`).setDisplaySize(96, 96);
      emblem.add(emblemImg);
      emblem.setScale(0.4).setAlpha(0);
      this.tweens.add({ targets: emblem, scale: 1, alpha: 1, duration: 360, delay: 140, ease: "Back.Out" });
      this.tweens.add({ targets: emblem, scale: 1.06, duration: 760, delay: 520, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    }

    // All 8 games completed: ONLY the home button on the card (no dead-end play button).
    if (!allGamesDone) {
      const continueBtn = addIconButton(this, {
        x: 548,
        y: btnY,
        icon: "play_again",
        size: 152,
        depth: 66,
        hotspot: "round-continue",
        pulse: true,
        onClick: () => {
          if (!this.scene.isActive()) return;
          if (islandDone) {
            // At 5/5 points the island goal is complete: return to the awakened
            // hub (practice rounds remain available from the main game button).
            startSceneWarm(this, "Island", { islandId: this.islandId });
            return;
          }
          startSceneWarm(this, "IslandGame", { islandId: this.islandId });
        },
      });
      continueBtn.setScale(0.6);
      this.tweens.add({ targets: continueBtn, scale: 1, duration: 300, delay: 120, ease: "Back.Out" });
    }

    const mapBtn = addIconButton(this, {
      x: allGamesDone ? 640 : 732,
      y: btnY,
      icon: "home",
      size: allGamesDone ? 152 : 140,
      depth: 66,
      hotspot: "round-map",
      onClick: () => {
        if (!this.scene.isActive()) return;
        startSceneWarm(this, "Map");
      },
    });
    mapBtn.setScale(0.6);
    this.tweens.add({ targets: mapBtn, scale: 1, duration: 300, delay: 180, ease: "Back.Out" });

    if (allGamesDone) {
      // Full island celebration: trumpet fanfare + waves of stars and confetti,
      // then a dedicated spoken congratulations that never competes with the sting.
      confettiRain(this, 3000);
      burstStars(this, 640, 250, { count: 34, radius: 320, life: 1050, scale: 1.1 });
      this.time.delayedCall(550, () => {
        if (!this.scene.isActive()) return;
        burstStars(this, 340, 220, { count: 22, radius: 200, life: 950, scale: 1.0 });
        burstStars(this, 940, 220, { count: 22, radius: 200, life: 950, scale: 1.0 });
        gameState.audio.playSfx("ui_sparkle", 0.5);
      });
      gameState.audio.playSfx("fanfare", 1);
      this.time.delayedCall(980, () => {
        if (this.scene.isActive()) void gameState.audio.playVoice("ui:island_all_done", { interrupt: false });
      });
    } else if (milestone) {
      confettiRain(this, 2300);
      burstStars(this, 640, 380, { count: 34, radius: 330, life: 1000, scale: 1.05 });
      gameState.audio.playSfx("ui_island");
      this.time.delayedCall(220, () => {
        if (this.scene.isActive()) void gameState.audio.playVoice("ui:praise_6");
      });
    } else {
      confettiRain(this, 1400);
      burstStars(this, 640, 420, { count: 20, radius: 280, life: 900, scale: 0.95 });
      gameState.audio.playSfx("ui_round");
      this.time.delayedCall(180, () => {
        if (this.scene.isActive()) void gameState.audio.playVoice("ui:round_done");
      });
    }
  }
}

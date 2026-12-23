import Phaser from "phaser";
import { gameState } from "../GameContext.ts";
import {
  ISLAND_BY_ID,
  ISLANDS,
  KINCSKERESO_MIN_MET,
  MELYIK_MIN_MET,
  WORDS_PER_ISLAND,
  type IslandId,
} from "../../data/islands.ts";
import { ISLAND_WORDS } from "../../data/words.ts";
import { wordNormalKey } from "../../data/clipScript.ts";
import { metCount, wordProgress } from "../../logic/progress.ts";
import type { RoundActivity } from "../../logic/progress.ts";
import { ObjectActor } from "../actors/ObjectActor.ts";
import { Mascot } from "../actors/Mascot.ts";
import { burstStars, confettiRain, sparkleAt, zzzSprites } from "../fx.ts";
import { ACTIVITY_ICON, ACTIVITY_SCENE } from "../activityKeys.ts";
import { addIconButton, addCard, drawDots, hotspot, pressBounce, setPageBackdrop, showWordBadge } from "../ui.ts";

export interface IslandSceneData {
  islandId: IslandId;
  roundDone?: { activity: RoundActivity; freshWords: string[] };
  freshWords?: string[];
  unlockNotice?: boolean;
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
    const islandColor = Phaser.Display.Color.HexStringToColor(island.color).color;
    const words = ISLAND_WORDS[this.islandId];
    const freshWords = this.dataIn.roundDone?.freshWords ?? this.dataIn.freshWords ?? [];
    const freshSet = new Set(freshWords);

    gameState.sceneContext = { key: "Island", data: { islandId: this.islandId } };
    gameState.setSnapshot("Island", {
      islandId: this.islandId,
      metCount: met,
      islandComplete: met >= WORDS_PER_ISLAND,
      roundDone: this.dataIn.roundDone?.activity ?? null,
      freshWords: [...freshWords],
      panelVisible: false,
      hatchSequence: [],
    });
    setPageBackdrop(island.skyColor, island.softColor);
    gameState.audio.setMusic(this.islandId);

    // Background: sleeping plate + awake plate whose alpha grows with progress.
    this.add.image(640, 360, `bg:${this.islandId}_sleeping`).setDisplaySize(1280, 720).setDepth(-20);
    const awakeBg = this.add.image(640, 360, `bg:${this.islandId}_awake`).setDisplaySize(1280, 720).setDepth(-19);
    awakeBg.setAlpha(met === 0 ? 0 : 0.06 + 0.94 * (met / WORDS_PER_ISLAND));
    if (met > 0) awakeBg.setAlpha(0);
    this.tweens.add({ targets: awakeBg, alpha: met === 0 ? 0 : 0.06 + 0.94 * (met / WORDS_PER_ISLAND), duration: 700, ease: "Sine.Out" });

    // Objects & spots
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

      // Soft coloured wake-patch glow under the living object.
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

    // Top HUD: back to map, 8-dot progress, adult gate
    addIconButton(this, {
      x: 68,
      y: 64,
      icon: "back_map",
      size: 94,
      hotspot: "back-map",
      onClick: () => {
        if (this.panelVisible) return;
        this.scene.start("Map");
      },
    });

    const dotBar = addCard(this, 640, 48, 286, 46, { radius: 23, fill: 0xfffbf3, alpha: 0.88, shadow: false }, 30);
    const dots = this.add.graphics();
    drawDots(dots, { total: WORDS_PER_ISLAND, filled: met, color: islandColor, radius: 11, gap: 28, cx: 0, cy: 0 });
    dotBar.container.add(dots);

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

    // Bottom activity bar
    const activityDefs: Array<{ activity: RoundActivity; x: number; available: boolean; needed: number }> = [
      { activity: "varazsszo", x: 500, available: true, needed: 0 },
      { activity: "melyik-szo", x: 640, available: met >= MELYIK_MIN_MET, needed: MELYIK_MIN_MET },
      { activity: "kincskereso", x: 780, available: met >= KINCSKERESO_MIN_MET, needed: KINCSKERESO_MIN_MET },
    ];
    for (const def of activityDefs) this.createActivityButton(def.activity, def.x, def.available, def.needed, met, islandColor);

    addIconButton(this, {
      x: 1186,
      y: 646,
      icon: "album",
      size: 112,
      hotspot: "album",
      onClick: () => {
        if (this.panelVisible) return;
        this.scene.start("StickerAlbum", { returnTo: "Island", islandId: this.islandId, page: this.islandId });
      },
    });

    this.mascot = new Mascot(this, 104, 634, 0.46);
    this.mascot.setDepth(30);

    const roundDone = this.dataIn.roundDone;
    if (roundDone) {
      this.time.delayedCall(520, () => this.showRoundPanel(roundDone));
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      gameState.clearHotspots("Island");
    });
  }

  private createActivityButton(
    activity: RoundActivity,
    x: number,
    available: boolean,
    needed: number,
    met: number,
    islandColor: number,
  ): void {
    const c = this.add.container(x, 646).setDepth(40);
    const g = this.add.graphics();
    g.fillStyle(0x4a3728, 0.16);
    g.fillCircle(0, 8, 68);
    g.fillStyle(available ? 0xfffbf3 : 0xe8edf2, 0.97);
    g.fillCircle(0, 0, 66);
    g.lineStyle(6, available ? islandColor : 0xb7c3cf, 1);
    g.strokeCircle(0, 0, 66);
    c.add(g);
    const img = this.add.image(0, 0, `ui:${ACTIVITY_ICON[activity]}`).setDisplaySize(126, 126);
    if (!available) img.setAlpha(0.42);
    c.add(img);
    if (!available) {
      const shade = this.add.graphics();
      shade.fillStyle(0x8d9cab, 0.28);
      shade.fillCircle(0, 0, 62);
      c.add(shade);
      const z = this.add.image(44, -44, "fx:z").setScale(0.5).setAlpha(0.95);
      c.add(z);
      this.tweens.add({ targets: z, y: -56, alpha: 0.6, duration: 1200, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    } else if (activity === "varazsszo" && met === 0) {
      const glow = this.add.graphics();
      glow.lineStyle(6, 0xffffff, 0.95);
      glow.strokeCircle(0, 0, 74);
      c.addAt(glow, 0);
      this.tweens.add({ targets: glow, alpha: 0.2, scaleX: 1.07, scaleY: 1.07, duration: 820, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    }

    c.setInteractive(new Phaser.Geom.Circle(0, 0, 66), Phaser.Geom.Circle.Contains);
    c.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      if (this.panelVisible) return;
      gameState.audio.playSfx("ui_button");
      pressBounce(this, c);
      if (!available) {
        gameState.audio.playSfx("ui_zzz");
        const remaining = needed - met;
        void gameState.audio.playVoice(remaining <= 1 ? "ui:locked_one" : "ui:locked_more");
        this.tweens.add({ targets: c, x: x + 6, duration: 55, yoyo: true, repeat: 2, ease: "Sine.InOut", onComplete: () => c.setX(x) });
        const zs = zzzSprites(this, x + 50, 590, 2);
        this.time.delayedCall(900, () => zs.forEach((s) => s.destroy()));
        return;
      }
      this.time.delayedCall(90, () => {
        if (this.scene.isActive()) this.scene.start(ACTIVITY_SCENE[activity], { islandId: this.islandId });
      });
    });

    hotspot(this, {
      id: `activity:${activity}`,
      x,
      y: 646,
      r: 68,
      meta: { available, met, needed },
    });
  }

  private showRoundPanel(roundDone: { activity: RoundActivity; freshWords: string[] }): void {
    if (!this.scene.isActive()) return;
    this.panelVisible = true;
    const island = ISLAND_BY_ID[this.islandId];
    const color = Phaser.Display.Color.HexStringToColor(island.color).color;
    const islandDone = metCount(gameState.progress, this.islandId) >= WORDS_PER_ISLAND;
    gameState.patchSnapshot({ panelVisible: true, islandComplete: islandDone });

    // Semi-transparent blocker over the whole scene keeps the celebration focused.
    const blocker = this.add.zone(640, 360, 1280, 720).setOrigin(0.5).setInteractive();
    blocker.setDepth(54);
    blocker.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      /* swallow taps outside buttons */
    });

    const panelW = islandDone ? 600 : 560;
    const panelH = islandDone ? 300 : 236;
    const panelY = islandDone ? 560 : 592;
    const btnY = islandDone ? 616 : 590;
    const panel = addCard(
      this,
      640,
      panelY,
      panelW,
      panelH,
      { radius: 36, fill: 0xfffbf3, stroke: islandDone ? 0xffc93c : color, strokeWidth: islandDone ? 9 : 7 },
      60,
    );
    panel.container.setScale(0.75);
    panel.container.setAlpha(0);
    this.tweens.add({ targets: panel.container, scale: 1, alpha: 1, duration: 320, ease: "Back.Out" });

    if (islandDone) {
      // Fully awakened island: emblem centered above the buttons.
      const emblem = this.add.image(640, 480, `island:${island.icon}`).setDisplaySize(90, 90).setDepth(64);
      emblem.setScale(0.4).setAlpha(0);
      this.tweens.add({ targets: emblem, scale: 1, alpha: 1, duration: 360, delay: 140, ease: "Back.Out" });
      this.tweens.add({ targets: emblem, scale: 1.06, duration: 760, delay: 520, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    }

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
          // Once every word on this island is alive, "play" returns to the
          // awakened island view instead of looping into endless review rounds.
          this.scene.start("Island", { islandId: this.islandId });
          return;
        }
        this.scene.start(ACTIVITY_SCENE[roundDone.activity], { islandId: this.islandId });
      },
    });
    continueBtn.setScale(0.6);
    this.tweens.add({ targets: continueBtn, scale: 1, duration: 300, delay: 120, ease: "Back.Out" });

    const mapBtn = addIconButton(this, {
      x: 732,
      y: btnY,
      icon: "home",
      size: 140,
      depth: 66,
      hotspot: "round-map",
      onClick: () => {
        if (!this.scene.isActive()) return;
        this.scene.start("Map");
      },
    });
    mapBtn.setScale(0.6);
    this.tweens.add({ targets: mapBtn, scale: 1, duration: 300, delay: 180, ease: "Back.Out" });

    if (islandDone) {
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

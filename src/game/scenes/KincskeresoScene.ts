import Phaser from "phaser";
import { gameState } from "../GameContext.ts";
import { ISLAND_BY_ID, type IslandId } from "../../data/islands.ts";
import { type WordDef } from "../../data/words.ts";
import { wordNormalKey } from "../../data/clipScript.ts";
import { buildHuntObjects } from "../../logic/distractors.ts";
import { buildRecognitionRound } from "../../logic/progress.ts";
import { createRng } from "../../logic/rng.ts";
import { ObjectActor } from "../actors/ObjectActor.ts";
import { Mascot } from "../actors/Mascot.ts";
import { burstStars, sparkleAt } from "../fx.ts";
import { TIMING } from "../timing.ts";
import { addIconButton, drawCard, hotspot, showWordBadge, txt } from "../ui.ts";
import { buildActivityBackdrop, drawRoundDots } from "./ActivityShared.ts";

const introPlayed = new Set<string>();

const HUNT_LAYOUTS: Record<number, Array<{ x: number; y: number; scale: number }>> = {
  3: [
    { x: 320, y: 392, scale: 0.64 },
    { x: 640, y: 372, scale: 0.68 },
    { x: 960, y: 392, scale: 0.64 },
  ],
  4: [
    { x: 228, y: 366, scale: 0.56 },
    { x: 506, y: 404, scale: 0.58 },
    { x: 782, y: 404, scale: 0.58 },
    { x: 1052, y: 366, scale: 0.56 },
  ],
};

/** Kincskereső — written word card at top; find the matching object in the scene. */
export class KincskeresoScene extends Phaser.Scene {
  private islandId: IslandId = "otthon";
  private round: WordDef[] = [];
  private index = 0;
  private target!: WordDef;
  private phase: "answering" | "correct" | "done" = "answering";
  private hintUsedThisQuestion = false;
  private hintCount = 0;
  private wrongObjectIds = new Set<string>();
  private runToken = 0;

  private mascot!: Mascot;
  private dotsG!: Phaser.GameObjects.Graphics;
  private huntActors: ObjectActor[] = [];
  private cardBox: Phaser.GameObjects.Container | null = null;
  private cardLabel: Phaser.GameObjects.Text | null = null;
  private speakerBtn: Phaser.GameObjects.Container | null = null;
  private nextArrow: Phaser.GameObjects.Container | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private nextTimer: Phaser.Time.TimerEvent | null = null;

  constructor() {
    super({ key: "Kincskereso" });
  }

  init(data: { islandId?: IslandId }): void {
    this.islandId = data.islandId ?? "otthon";
  }

  create(): void {
    const island = ISLAND_BY_ID[this.islandId];
    gameState.sceneContext = { key: "Kincskereso", data: { islandId: this.islandId } };
    gameState.audio.setMusic(this.islandId);

    this.round = buildRecognitionRound(gameState.progress, this.islandId, {
      count: 3,
      rng: createRng((Date.now() ^ 0x2f6e2b1) >>> 0),
    });
    if (this.round.length === 0) {
      this.scene.start("Island", { islandId: this.islandId });
      return;
    }
    this.index = 0;

    buildActivityBackdrop(this, island, () => this.exitToIsland());
    this.dotsG = this.add.graphics().setDepth(32);
    this.mascot = new Mascot(this, 170, 132, 0.4);
    this.mascot.setDepth(50);

    const introKey = `${this.islandId}:kincskereso`;
    if (!introPlayed.has(introKey)) {
      introPlayed.add(introKey);
      this.time.delayedCall(320, () => {
        if (this.scene.isActive()) void gameState.audio.playVoice("ui:intro_kincskereso");
      });
    }

    this.setupQuestion(0);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.runToken += 1;
      this.clearTimers();
      gameState.audio.stopVoice(20);
      gameState.audio.stopPhonemes(20);
      gameState.clearHotspots("Kincskereso");
    });
  }

  private clearTimers(): void {
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.nextTimer?.remove(false);
    this.nextTimer = null;
  }

  private clearQuestionVisuals(): void {
    for (const actor of this.huntActors) actor.destroy(true);
    this.huntActors = [];
    if (this.cardBox) {
      this.tweens.killTweensOf(this.cardBox);
      this.cardBox.destroy(true);
      this.cardBox = null;
      this.cardLabel = null;
    }
    if (this.speakerBtn) {
      this.tweens.killTweensOf(this.speakerBtn);
      this.speakerBtn.destroy(true);
      this.speakerBtn = null;
    }
    if (this.nextArrow) {
      this.tweens.killTweensOf(this.nextArrow);
      this.nextArrow.destroy(true);
      this.nextArrow = null;
    }
  }

  private setupQuestion(index: number): void {
    const token = ++this.runToken;
    this.clearTimers();
    gameState.audio.stopVoice(25);
    gameState.audio.stopPhonemes(25);
    this.clearQuestionVisuals();
    for (const key of [...gameState.hotspots.keys()]) {
      if (key.startsWith("hunt:") || key === "next-arrow") gameState.removeHotspot(key);
    }
    this.phase = "answering";
    this.hintUsedThisQuestion = false;
    this.hintCount = 0;
    this.wrongObjectIds = new Set();
    this.index = index;
    this.target = this.round[index]!;

    const island = ISLAND_BY_ID[this.islandId];
    const islandColor = Phaser.Display.Color.HexStringToColor(island.color).color;
    drawRoundDots(this.dotsG, 640, 44, this.round.length, index, islandColor);

    // ── Written word card (reading is the default; speaker is the scaffold) ──
    const fontSize = this.target.text.length >= 8 ? 52 : this.target.text.length >= 7 ? 56 : 66;
    this.cardLabel = txt(this, 0, -4, this.target.text, fontSize, "#3D2C20");
    const cardW = Math.max(260, this.cardLabel.width + 176);
    const cardH = 94;
    const cardY = 120;
    const card = this.add.container(640, cardY).setDepth(44);
    const g = this.add.graphics();
    drawCard(g, cardW, cardH, { radius: 30, fill: 0xfffdf8, stroke: islandColor, strokeWidth: 7 });
    this.cardLabel.setPosition(-58, -4);
    card.add([g, this.cardLabel]);
    // No setSize(): hit shape coordinates are centered on the container.
    card.setInteractive(new Phaser.Geom.Rectangle(-cardW / 2, -cardH / 2, cardW, cardH), Phaser.Geom.Rectangle.Contains);
    card.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.useHint(token, false));
    this.cardBox = card;
    hotspot(this, { id: "word-card", x: 640 - 30, y: cardY, r: 72, meta: { wordId: this.target.id } });

    const speakerX = 640 + cardW / 2 - 58;
    this.speakerBtn = addIconButton(this, {
      x: speakerX,
      y: cardY,
      icon: "speaker",
      size: 82,
      depth: 48,
      hotspot: "speaker",
      meta: { wordId: this.target.id },
      sound: "ui_button",
      onClick: () => this.useHint(token, false),
    });

    // ── 3–4 awakened objects from already-met words on this island ──
    const metPool = gameState.metWords(this.islandId);
    const count = Math.min(metPool.length, metPool.length >= 4 ? 4 : Math.max(3, metPool.length));
    const rng = createRng(((Date.now() & 0xfffff) ^ (index * 2654435761) ^ 0x7051) >>> 0);
    const hunted = buildHuntObjects(this.target, metPool, count, rng);
    const layout = HUNT_LAYOUTS[hunted.length] ?? HUNT_LAYOUTS[3]!;
    hunted.forEach((word, i) => {
      const pos = layout[i] ?? layout[layout.length - 1]!;
      const actor = new ObjectActor(this, pos.x, pos.y, word, pos.scale);
      actor.setDepth(40);
      const hitR = 155 * pos.scale;
      actor.setInteractive(new Phaser.Geom.Circle(0, 0, hitR), Phaser.Geom.Circle.Contains);
      actor.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.handleObjectTap(actor, token));
      // Gentle pop-in from 0.84→1 so the hit area is never collapsed to zero and
      // eager little fingers can tap immediately.
      actor.setScale(0.84);
      actor.setAlpha(0.35);
      this.tweens.add({ targets: actor, scaleX: 1, scaleY: 1, alpha: 1, delay: i * 80, duration: 340, ease: "Back.Out" });
      this.huntActors.push(actor);
      hotspot(this, { id: `hunt:${word.id}`, x: pos.x, y: pos.y, r: hitR, meta: { wordId: word.id, target: word.id === this.target.id } });
    });

    this.syncSnapshot();
    this.hintTimer = this.time.delayedCall(TIMING.huntHintMs, () => {
      if (token === this.runToken && this.scene.isActive() && this.phase === "answering") {
        this.useHint(token, true);
      }
    });
  }

  private useHint(token: number, auto: boolean): void {
    if (token !== this.runToken || !this.scene.isActive() || this.phase !== "answering") return;
    this.hintUsedThisQuestion = true;
    this.hintCount += 1;
    void gameState.audio.playVoice(wordNormalKey(this.target.id), { interrupt: true });
    sparkleAt(this, 640, 84);
    burstStars(this, 640, 104, { count: 7, radius: 90, life: 520, scale: 0.6 });
    if (this.cardBox) {
      this.tweens.add({ targets: this.cardBox, scaleX: 1.07, scaleY: 1.07, duration: 150, yoyo: true, ease: "Sine.InOut" });
    }
    if (this.speakerBtn) {
      this.tweens.add({ targets: this.speakerBtn, scale: 1.14, duration: 150, yoyo: true, ease: "Sine.InOut" });
    }
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(TIMING.huntHintMs, () => {
      if (token === this.runToken && this.scene.isActive() && this.phase === "answering") {
        this.useHint(token, true);
      }
    });
    this.syncSnapshot();
    void auto;
  }

  private handleObjectTap(actor: ObjectActor, token: number): void {
    if (token !== this.runToken || !this.scene.isActive() || this.phase !== "answering") return;
    const word = actor.word;
    if (word.id === this.target.id) {
      // ── Found it! ──
      this.phase = "correct";
      this.hintTimer?.remove(false);
      this.hintTimer = null;
      gameState.recordRecognition(this.target.id, { correct: true, usedHint: this.hintUsedThisQuestion });
      gameState.audio.stopVoice(25);
      gameState.audio.playSfx("ui_correct");
      gameState.audio.playSfx(word.sfx, 0.85);
      void gameState.audio.playVoice(wordNormalKey(word.id), { interrupt: true });
      actor.cheer();
      this.tweens.add({ targets: actor, scaleX: 1.18, scaleY: 0.86, duration: 120, yoyo: true, ease: "Sine.InOut" });
      burstStars(this, actor.baseX, actor.baseY, { count: 16, radius: 150, life: 750, scale: 0.9 });
      showWordBadge(this, actor.baseX, actor.baseY - 112, word.text, { color: 0xfffdf8, durationMs: 1700 });
      this.mascot.cheer();
      this.syncSnapshot();
      this.nextArrow = addIconButton(this, {
        x: 1158,
        y: 628,
        icon: "play_again",
        size: 96,
        depth: 55,
        hotspot: "next-arrow",
        pulse: true,
        onClick: () => this.advance(token),
      });
      this.nextTimer = this.time.delayedCall(TIMING.nextDelayMs + 700, () => this.advance(token));
      return;
    }

    // ── Wrong object: it says its own name & shows its word badge (teaches, no penalty) ──
    this.wrongObjectIds.add(word.id);
    actor.react();
    gameState.audio.playSfx(word.sfx, 0.8);
    void gameState.audio.playVoice(wordNormalKey(word.id), { interrupt: true });
    showWordBadge(this, actor.baseX, actor.baseY - 106, word.text, { color: 0xfffdf8, durationMs: 1300 });
    this.syncSnapshot();
  }

  private advance(token: number): void {
    if (token !== this.runToken || !this.scene.isActive() || this.phase !== "correct") return;
    this.clearTimers();
    if (this.index >= this.round.length - 1) this.finishRound();
    else this.setupQuestion(this.index + 1);
  }

  private finishRound(): void {
    this.runToken += 1;
    this.phase = "done";
    this.syncSnapshot();
    gameState.completeRound();
    gameState.audio.stopVoice(20);
    this.scene.start("Island", {
      islandId: this.islandId,
      roundDone: { activity: "kincskereso", freshWords: [] },
    });
  }

  private exitToIsland(): void {
    this.runToken += 1;
    gameState.audio.stopVoice(20);
    gameState.audio.stopPhonemes(20);
    this.scene.start("Island", { islandId: this.islandId, freshWords: [] });
  }

  private syncSnapshot(): void {
    gameState.setSnapshot("Kincskereso", {
      islandId: this.islandId,
      roundIds: this.round.map((w) => w.id),
      index: this.index,
      targetId: this.target?.id ?? null,
      huntIds: this.huntActors.map((a) => a.word.id),
      phase: this.phase,
      hintUsed: this.hintUsedThisQuestion,
      hintCount: this.hintCount,
      wrongObjectIds: [...this.wrongObjectIds],
    });
  }
}

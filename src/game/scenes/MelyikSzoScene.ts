import Phaser from "phaser";
import { gameState } from "../GameContext.ts";
import { ISLAND_BY_ID, type IslandId } from "../../data/islands.ts";
import { type WordDef } from "../../data/words.ts";
import { wordNormalKey } from "../../data/clipScript.ts";
import { buildChoices } from "../../logic/distractors.ts";
import { buildRecognitionRound } from "../../logic/progress.ts";
import { createRng } from "../../logic/rng.ts";
import { ObjectActor } from "../actors/ObjectActor.ts";
import { Mascot } from "../actors/Mascot.ts";
import { burstStars } from "../fx.ts";
import { TIMING } from "../timing.ts";
import { addIconButton, drawCard, hotspot, showWordBadge, txt } from "../ui.ts";
import { buildActivityBackdrop, drawRoundDots } from "./ActivityShared.ts";

interface ChoiceOpt {
  word: WordDef;
  x: number;
  y: number;
  w: number;
  h: number;
  container: Phaser.GameObjects.Container;
  g: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  state: "idle" | "blooming" | "correct";
  bloomActor: ObjectActor | null;
  bloomLabel: Phaser.GameObjects.Text | null;
  bloomTimer: Phaser.Time.TimerEvent | null;
}

const introPlayed = new Set<string>();

/** Melyik szó? — hear a spoken word, pick the written word; wrong picks bloom into meaning. */
export class MelyikSzoScene extends Phaser.Scene {
  private islandId: IslandId = "otthon";
  private round: WordDef[] = [];
  private index = 0;
  private target!: WordDef;
  private options: ChoiceOpt[] = [];
  private phase: "answering" | "correct" | "done" = "answering";
  private answeredCount = 0;
  private wrongIds = new Set<string>();
  private wrongThisQuestion = false;
  private promptCount = 0;
  private runToken = 0;
  private speaker: Phaser.GameObjects.Container | null = null;
  private mascot!: Mascot;
  private dotsG!: Phaser.GameObjects.Graphics;
  private autoPromptTimer: Phaser.Time.TimerEvent | null = null;
  private nextTimer: Phaser.Time.TimerEvent | null = null;
  private nextArrow: Phaser.GameObjects.Container | null = null;
  private speakerRing: Phaser.GameObjects.Arc | null = null;
  private speakingTween: Phaser.Tweens.Tween | null = null;

  constructor() {
    super({ key: "MelyikSzo" });
  }

  init(data: { islandId?: IslandId }): void {
    this.islandId = data.islandId ?? "otthon";
  }

  create(): void {
    const island = ISLAND_BY_ID[this.islandId];
    const color = Phaser.Display.Color.HexStringToColor(island.color).color;
    gameState.sceneContext = { key: "MelyikSzo", data: { islandId: this.islandId } };
    gameState.audio.setMusic(this.islandId);

    this.round = buildRecognitionRound(gameState.progress, this.islandId, {
      count: 3,
      rng: createRng((Date.now() ^ 0x51ed270b) >>> 0),
    });
    if (this.round.length === 0) {
      this.scene.start("Island", { islandId: this.islandId });
      return;
    }
    this.index = 0;
    this.answeredCount = 0;

    buildActivityBackdrop(this, island, () => this.exitToIsland());
    this.dotsG = this.add.graphics().setDepth(32);
    this.mascot = new Mascot(this, 170, 132, 0.4);
    this.mascot.setDepth(50);
    void color;

    const introKey = `${this.islandId}:melyik-szo`;
    const firstTimeIntro = !introPlayed.has(introKey);
    introPlayed.add(introKey);
    if (firstTimeIntro) {
      this.time.delayedCall(320, () => {
        if (this.scene.isActive()) void gameState.audio.playVoice("ui:intro_melyik");
      });
    }

    this.setupQuestion(0, firstTimeIntro ? 3000 : 450);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.runToken += 1;
      this.clearTimers();
      this.speakingTween?.remove();
      this.speakingTween = null;
      gameState.audio.stopVoice(20);
      gameState.audio.stopPhonemes(20);
      gameState.clearHotspots("MelyikSzo");
    });
  }

  private clearTimers(): void {
    this.autoPromptTimer?.remove(false);
    this.autoPromptTimer = null;
    this.nextTimer?.remove(false);
    this.nextTimer = null;
    for (const opt of this.options) {
      opt.bloomTimer?.remove(false);
      opt.bloomTimer = null;
    }
  }

  private setupQuestion(index: number, promptDelayMs: number): void {
    const token = ++this.runToken;
    this.clearTimers();
    gameState.audio.stopVoice(25);
    gameState.audio.stopPhonemes(25);
    if (this.nextArrow) {
      this.tweens.killTweensOf(this.nextArrow);
      this.nextArrow.destroy(true);
      this.nextArrow = null;
    }
    this.speakerRing?.destroy();
    this.speakerRing = null;
    this.speakingTween?.remove();
    this.speakingTween = null;
    for (const opt of this.options) {
      opt.bloomTimer?.remove(false);
      opt.bloomActor?.destroy(true);
      opt.bloomLabel?.destroy();
      opt.container.destroy(true);
    }
    this.options = [];
    if (this.speaker) {
      this.tweens.killTweensOf(this.speaker);
      this.speaker.destroy(true);
      this.speaker = null;
    }
    this.wrongIds = new Set();
    this.wrongThisQuestion = false;
    this.promptCount = 0;
    this.phase = "answering";
    this.index = index;
    this.target = this.round[index]!;

    const island = ISLAND_BY_ID[this.islandId];
    drawRoundDots(this.dotsG, 640, 56, this.round.length, index, Phaser.Display.Color.HexStringToColor(island.color).color);

    // Big friendly speaker: tap to hear the word again.
    const speaker = addIconButton(this, {
      x: 640,
      y: 162,
      icon: "speaker",
      size: 172,
      depth: 42,
      hotspot: "speaker",
      meta: { wordId: this.target.id },
      sound: "ui_button",
      onClick: () => this.replayPrompt(token),
    });
    this.speakerRing = this.add
      .circle(640, 162, 86, 0xffffff, 0)
      .setStrokeStyle(6, Phaser.Display.Color.HexStringToColor(island.color).color, 0.75)
      .setDepth(38);
    this.speakingTween = this.tweens.add({
      targets: this.speakerRing,
      scale: { from: 0.94, to: 1.22 },
      alpha: { from: 0.85, to: 0 },
      duration: 1300,
      repeat: -1,
      ease: "Sine.Out",
    });
    this.speaker = speaker;

    // Build pictureless choices from already-met words of this island.
    const metPool = gameState.metWords(this.islandId);
    const rng = createRng(((Date.now() & 0xfffff) ^ (index * 7919) ^ 0x1337) >>> 0);
    const { options } = buildChoices(gameState.progress, this.target, metPool, rng);
    const n = options.length;
    const xs = n === 2 ? [450, 830] : n === 3 ? [330, 640, 950] : [238, 506, 774, 1042];
    const cardW = n === 2 ? 300 : n === 3 ? 276 : 236;
    const cardH = n === 2 ? 142 : 134;
    const maxLen = Math.max(...options.map((o) => o.text.length));
    let fontSize = n === 2 ? 70 : n === 3 ? 62 : 52;
    if (maxLen >= 7) fontSize -= 6;
    if (maxLen >= 8) fontSize -= 4;

    options.forEach((word, idx) => {
      const x = xs[idx]!;
      const y = 442;
      const container = this.add.container(x, y).setDepth(42);
      const g = this.add.graphics();
      const label = txt(this, 0, -4, word.text, fontSize, "#3D2C20");
      container.add([g, label]);
      const opt: ChoiceOpt = {
        word,
        x,
        y,
        w: cardW,
        h: cardH,
        container,
        g,
        label,
        state: "idle",
        bloomActor: null,
        bloomLabel: null,
        bloomTimer: null,
      };
      this.drawChoiceCard(opt, false);
      // No setSize(): hit shape stays centered on the card.
      container.setInteractive(new Phaser.Geom.Rectangle(-cardW / 2, -cardH / 2, cardW, cardH), Phaser.Geom.Rectangle.Contains);
      container.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
        this.handleChoice(opt, token);
      });
      this.options.push(opt);
      hotspot(this, { id: `choice:${word.id}`, x, y, r: Math.min(cardW / 2, 78), meta: { wordId: word.id, index: idx } });
    });

    this.syncSnapshot();
    this.scheduleAutoPrompt(token, promptDelayMs);
  }

  private drawChoiceCard(opt: ChoiceOpt, bloomed: boolean): void {
    const g = opt.g;
    g.clear();
    const { w, h } = opt;
    if (bloomed) {
      const color = Phaser.Display.Color.HexStringToColor(opt.word.color).color;
      drawCard(g, w, h, { radius: 32, fill: color, alpha: 0.28, stroke: color, strokeWidth: 7 });
    } else {
      drawCard(g, w, h, { radius: 32, fill: 0xfffdf8, stroke: 0xead4bb, strokeWidth: 7 });
    }
  }

  private scheduleAutoPrompt(token: number, delayMs: number): void {
    this.autoPromptTimer?.remove(false);
    this.autoPromptTimer = this.time.delayedCall(delayMs, () => {
      this.autoPromptTimer = null;
      if (token !== this.runToken || !this.scene.isActive() || this.phase !== "answering") return;
      this.replayPrompt(token, true);
    });
  }

  private replayPrompt(token: number, auto = false): void {
    if (token !== this.runToken || this.phase !== "answering" || this.options.every((o) => o.state !== "idle")) return;
    this.promptCount += 1;
    if (!auto) this.syncSnapshot();
    void gameState.audio.playVoice(wordNormalKey(this.target.id), { interrupt: true });
  }

  private handleChoice(opt: ChoiceOpt, token: number): void {
    if (token !== this.runToken || !this.scene.isActive()) return;
    if (this.phase !== "answering") return;
    if (opt.state !== "idle") return;

    if (opt.word.id === this.target.id) {
      // ── Correct ──
      this.phase = "correct";
      this.autoPromptTimer?.remove(false);
      this.autoPromptTimer = null;
      opt.state = "correct";
      this.answeredCount = this.index + 1;
      gameState.recordRecognition(this.target.id, { correct: true, usedHint: false });
      gameState.audio.playSfx("ui_correct");
      void gameState.audio.playVoice(wordNormalKey(this.target.id), { interrupt: true });
      this.bloomOption(opt, "correct", token);
      this.tweens.add({ targets: opt.container, scaleX: 1.1, scaleY: 0.9, duration: 100, yoyo: true, ease: "Sine.InOut" });
      this.mascot.cheer();
      this.time.delayedCall(160, () => {
        if (token === this.runToken && this.scene.isActive()) gameState.audio.playSfx(this.target.sfx, 0.85);
      });
      this.syncSnapshot();
      this.scheduleNext(token);
      return;
    }

    // ── Wrong (self-correcting): bloom the picked word into what it means ──
    const firstWrongThisQuestion = !this.wrongThisQuestion;
    this.wrongThisQuestion = true;
    this.wrongIds.add(opt.word.id);
    if (firstWrongThisQuestion) {
      gameState.recordRecognition(this.target.id, { correct: false });
    }
    opt.state = "blooming";
    gameState.audio.playSfx("ui_oops", 0.85);
    gameState.audio.playSfx(opt.word.sfx, 0.75);
    void gameState.audio.playVoice(wordNormalKey(opt.word.id), { interrupt: true });
    this.bloomOption(opt, "wrong", token);
    opt.bloomTimer = this.time.delayedCall(TIMING.bloomMs, () => {
      opt.bloomTimer = null;
      this.unbloomOption(opt);
      if (token === this.runToken) this.syncSnapshot();
    });
    this.syncSnapshot();
  }

  private bloomOption(opt: ChoiceOpt, kind: "wrong" | "correct", token: number): void {
    if (opt.bloomActor) opt.bloomActor.destroy(true);
    if (opt.bloomLabel) opt.bloomLabel.destroy();
    opt.label.setVisible(false);
    this.drawChoiceCard(opt, true);
    const actor = new ObjectActor(this, opt.x, opt.y - 10, opt.word, 0.37);
    actor.setDepth(48);
    actor.hatchPop(0);
    const label = txt(this, opt.x, opt.y + opt.h / 2 - 27, opt.word.text, 26, "#3D2C20");
    label.setDepth(49);
    opt.bloomActor = actor;
    opt.bloomLabel = label;
    burstStars(this, opt.x, opt.y, { count: kind === "correct" ? 14 : 7, radius: kind === "correct" ? 130 : 85, life: 640, scale: 0.7 });
    if (kind === "correct") {
      showWordBadge(this, opt.x, opt.y - opt.h / 2 - 36, opt.word.text, { color: 0xfffdf8, durationMs: 1400 });
    }
    void token;
  }

  private unbloomOption(opt: ChoiceOpt): void {
    if (!opt.container.active) return;
    if (opt.bloomActor) {
      opt.bloomActor.destroy(true);
      opt.bloomActor = null;
    }
    if (opt.bloomLabel) {
      opt.bloomLabel.destroy();
      opt.bloomLabel = null;
    }
    opt.state = "idle";
    opt.label.setVisible(true);
    this.drawChoiceCard(opt, false);
    this.tweens.add({ targets: opt.container, scaleX: 1.05, scaleY: 1.05, duration: 110, yoyo: true, ease: "Sine.InOut" });
  }

  private scheduleNext(token: number): void {
    this.nextTimer?.remove(false);
    this.nextArrow = addIconButton(this, {
      x: 1158,
      y: 626,
      icon: "play_again",
      size: 96,
      depth: 55,
      hotspot: "next-arrow",
      pulse: true,
      onClick: () => this.advance(token),
    });
    this.nextTimer = this.time.delayedCall(TIMING.nextDelayMs + 700, () => this.advance(token));
  }

  private advance(token: number): void {
    if (token !== this.runToken || !this.scene.isActive() || this.phase !== "correct") return;
    this.clearTimers();
    if (this.index >= this.round.length - 1) {
      this.finishRound();
    } else {
      this.setupQuestion(this.index + 1, 450);
    }
  }

  private finishRound(): void {
    this.runToken += 1;
    this.phase = "done";
    this.syncSnapshot();
    gameState.completeRound();
    gameState.audio.stopVoice(20);
    this.scene.start("Island", {
      islandId: this.islandId,
      roundDone: { activity: "melyik-szo", freshWords: [] },
    });
  }

  private exitToIsland(): void {
    this.runToken += 1;
    gameState.audio.stopVoice(20);
    gameState.audio.stopPhonemes(20);
    this.scene.start("Island", { islandId: this.islandId, freshWords: [] });
  }

  private syncSnapshot(): void {
    gameState.setSnapshot("MelyikSzo", {
      islandId: this.islandId,
      roundIds: this.round.map((w) => w.id),
      index: this.index,
      answeredCount: this.answeredCount,
      targetId: this.target?.id ?? null,
      optionIds: this.options.map((o) => o.word.id),
      phase: this.phase,
      bloomingIds: this.options.filter((o) => o.state === "blooming").map((o) => o.word.id),
      correctId: this.options.find((o) => o.state === "correct")?.word.id ?? null,
      wrongIds: [...this.wrongIds],
      wrongThisQuestion: this.wrongThisQuestion,
      promptCount: this.promptCount,
    });
  }
}

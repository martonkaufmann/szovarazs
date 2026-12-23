import Phaser from "phaser";
import { gameState } from "../GameContext.ts";
import { ISLAND_BY_ID, type IslandId } from "../../data/islands.ts";
import { ISLAND_WORDS, type WordDef } from "../../data/words.ts";
import { PHONEME_CLIPS, wordNormalKey, wordPhraseKey, wordSlowKey } from "../../data/clipScript.ts";
import { TRACE_GLYPHS, TRACE_STAGE } from "../../data/traceGlyphs.ts";
import { buildVarazsszoRound, wordProgress } from "../../logic/progress.ts";
import { createRng } from "../../logic/rng.ts";
import { ObjectActor } from "../actors/ObjectActor.ts";
import { MagicPod } from "../actors/MagicPod.ts";
import { Mascot } from "../actors/Mascot.ts";
import { burstStars, sparkleAt } from "../fx.ts";
import { TIMING } from "../timing.ts";
import { addIconButton, hotspot, showWordBadge, txt } from "../ui.ts";
import { buildActivityBackdrop, drawRoundDots } from "./ActivityShared.ts";

/** Logical tracing stage (top-left origin = STAGE.x-180 / STAGE.y-180). */
const STAGE = { x: 640, y: 404 };
const STAGE_LEFT = STAGE.x - TRACE_STAGE / 2;
const STAGE_TOP = STAGE.y - TRACE_STAGE / 2;
const POD_HOME = { x: 640, y: 148, scale: 0.38 };
const POD_CENTER = { x: 640, y: 392 };
const ACTOR_SCALE = 0.74;
const WORD_Y = 650;
const SLOT_H = 72;
const INK = 0x4a3728;
/** Fraction of a stroke that must be traced forward from the start star. */
const COVERAGE_TO_FINISH = 0.96;
/** Pointer-move events are interpolated in steps of this many logical px. */
const POINTER_STEP_PX = 4;
/** Max sample indices progress may advance per interpolated pointer step. */
const MAX_ADVANCE_SAMPLES = 3;
/** How many stroke segments ahead of the frontier to search when projecting. */
const FORWARD_WINDOW_SEGMENTS = 8;

interface WordSlot {
  index: number;
  grapheme: string;
  w: number;
  x: number;
  filled: boolean;
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
}

/**
 * Varázsszó — finger tracing edition.
 *
 * Each letter of the target word appears BIG in uppercase on a tracing stage.
 * Each stroke has a strict rule: the touch must begin at the pulsing star (the
 * stroke start, or the resumable frontier after a lift), then follow the
 * highlighted stroke forward in the shown direction. Touching elsewhere,
 * dragging backwards, or wandering off the stroke does nothing. Finished
 * strokes turn to ink, and ONLY once the whole letter is traced is its pure
 * phoneme played. The lowercase letter then pops into the word strip below.
 * After all letters are traced, the word joins into syllables, speaks its
 * stretched + normal blend, and hatches the living object.
 */
export class VarazsszoScene extends Phaser.Scene {
  private islandId: IslandId = "otthon";
  private round: WordDef[] = [];
  private index = 0;
  private currentWord!: WordDef;
  private wordWasMetAtStart = false;
  private roundRecorded = new Set<number>();
  private freshWords: string[] = [];

  private letterIndex = 0;
  private letterLocked = false;
  private completed = false;
  private wordHadHint = false;
  private hintsShown = 0;
  private runToken = 0;

  // Tracing state
  private glyphKey = "";
  private glyph: (typeof TRACE_GLYPHS)[string] | null = null;
  private strokePoints: Array<Array<[number, number]>> = [];
  /** Cumulative arc length (logical px) for the current stroke's samples. */
  private strokeCum: number[] = [];
  private strokeIndex = 0;
  private covered: boolean[][] = [];
  private strokeCoverage = 0;
  /** Forward progress along the current stroke in sample-index units (0..n-1). */
  private strokeProgress = 0;
  private lastCoverageDecile = -1;
  private tracing = false;
  private lastPointer: { x: number; y: number } | null = null;
  /** Current position of the small guiding star in stage-local coords. */
  private starPos: { x: number; y: number } | null = null;

  private traceLayer: Phaser.GameObjects.Container | null = null;
  private completedStrokesLayer: Phaser.GameObjects.Container | null = null;
  private highlightLayer: Phaser.GameObjects.Container | null = null;
  private markersLayer: Phaser.GameObjects.Container | null = null;
  private fillG: Phaser.GameObjects.Graphics | null = null;
  private highlightImg: Phaser.GameObjects.Image | null = null;
  private highlightTween: Phaser.Tweens.Tween | null = null;
  private startMarker: Phaser.GameObjects.Image | null = null;
  private startTween: Phaser.Tweens.Tween | null = null;
  private demoBead: Phaser.GameObjects.Image | null = null;
  private demoTween: Phaser.Tweens.Tween | null = null;
  private demoPath: Array<[number, number]> = [];
  private demoCum: number[] = [];
  private demoProxy = { t: 0 };

  private slots: WordSlot[] = [];
  private filledCount = 0;

  private layer!: Phaser.GameObjects.Container;
  private mascot!: Mascot;
  private dotsG!: Phaser.GameObjects.Graphics;
  private pod: MagicPod | null = null;

  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private advanceTimer: Phaser.Time.TimerEvent | null = null;
  private nextArrow: Phaser.GameObjects.Container | null = null;
  private hintEpoch = 0;

  constructor() {
    super({ key: "Varazsszo" });
  }

  init(data: { islandId?: IslandId }): void {
    this.islandId = data.islandId ?? "otthon";
  }

  create(): void {
    const island = ISLAND_BY_ID[this.islandId];
    gameState.sceneContext = { key: "Varazsszo", data: { islandId: this.islandId } };
    gameState.audio.setMusic(this.islandId);

    this.round = buildVarazsszoRound(gameState.progress, this.islandId, {
      count: 3,
      rng: createRng((Date.now() ^ 0x9e3779b9) >>> 0),
    });
    if (this.round.length === 0) this.round = [ISLAND_WORDS[this.islandId][0]!];
    this.index = 0;
    this.roundRecorded = new Set();
    this.freshWords = [];

    buildActivityBackdrop(this, island, () => this.exitToIsland());
    this.dotsG = this.add.graphics().setDepth(32);

    // Warm phoneme + word clips for snappy feedback.
    gameState.audio.preload([
      ...PHONEME_CLIPS.map((c) => c.key),
      ...this.round.flatMap((w) => [wordSlowKey(w.id), wordNormalKey(w.id), wordPhraseKey(w.id)]),
    ]);

    this.mascot = new Mascot(this, 162, 128, 0.38);
    this.mascot.setDepth(50);

    this.layer = this.add.container(0, 0);

    this.input.on(Phaser.Input.Events.POINTER_DOWN, this.onPointerDown, this);
    this.input.on(Phaser.Input.Events.POINTER_MOVE, this.onPointerMove, this);
    this.input.on(Phaser.Input.Events.POINTER_UP, this.onPointerUp, this);
    this.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onPointerUp, this);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.runToken += 1;
      this.clearTimers();
      this.stopTraceTweens();
      gameState.audio.stopPhonemes(20);
      gameState.audio.stopVoice(20);
      this.input.off(Phaser.Input.Events.POINTER_DOWN, this.onPointerDown, this);
      this.input.off(Phaser.Input.Events.POINTER_MOVE, this.onPointerMove, this);
      this.input.off(Phaser.Input.Events.POINTER_UP, this.onPointerUp, this);
      this.input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onPointerUp, this);
      gameState.clearHotspots("Varazsszo");
    });

    this.setupWord(0);
    this.time.delayedCall(320, () => {
      if (this.scene.isActive()) void gameState.audio.playVoice("ui:intro_varazsszo");
    });
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }

  // ── Word setup ───────────────────────────────────────────────────────────
  private setupWord(index: number): void {
    const token = ++this.runToken;
    this.hintEpoch += 1;
    this.clearTimers();
    this.stopTraceTweens();
    gameState.audio.stopVoice(25);
    gameState.audio.stopPhonemes(25);

    this.clearWordHotspots();
    if (this.nextArrow) {
      this.tweens.killTweensOf(this.nextArrow);
      this.nextArrow.destroy(true);
      this.nextArrow = null;
    }
    if (this.layer) this.layer.destroy(true);
    this.layer = this.add.container(0, 0);

    this.index = index;
    const word = this.round[index]!;
    this.currentWord = word;
    this.wordWasMetAtStart = wordProgress(gameState.progress, word.id).met;
    this.completed = false;
    this.letterLocked = false;
    this.letterIndex = 0;
    this.wordHadHint = false;
    this.hintsShown = 0;
    this.filledCount = 0;
    this.tracing = false;
    this.lastPointer = null;
    this.strokeProgress = 0;
    this.starPos = null;
    this.pod = null;
    this.traceLayer = null;
    this.glyph = null;
    this.strokeIndex = 0;
    this.strokePoints = [];
    this.strokeCum = [];
    this.covered = [];
    this.strokeCoverage = 0;
    this.slots = [];

    const island = ISLAND_BY_ID[this.islandId];
    const wordColor = Phaser.Display.Color.HexStringToColor(word.color).color;
    const islandColor = Phaser.Display.Color.HexStringToColor(island.color).color;
    drawRoundDots(this.dotsG, 640, 54, this.round.length, index, islandColor);

    // Stage card
    const card = this.add.graphics();
    card.fillStyle(0x4a3728, 0.12);
    card.fillRoundedRect(STAGE_LEFT - 4 + 4, STAGE_TOP - 4 + 9, TRACE_STAGE + 8, TRACE_STAGE + 8, 48);
    card.fillStyle(0xfffdf8, 0.97);
    card.fillRoundedRect(STAGE_LEFT - 4, STAGE_TOP - 4, TRACE_STAGE + 8, TRACE_STAGE + 8, 46);
    card.lineStyle(6, 0xf0d9bf, 1);
    card.strokeRoundedRect(STAGE_LEFT - 4, STAGE_TOP - 4, TRACE_STAGE + 8, TRACE_STAGE + 8, 46);
    card.lineStyle(4, 0xeadbc7, 0.65);
    card.lineBetween(STAGE_LEFT + 36, STAGE.y + 6, STAGE_LEFT + TRACE_STAGE - 36, STAGE.y + 6);
    this.layer.add(card);

    // Closed magic pod waiting at the top.
    this.pod = new MagicPod(this, POD_HOME.x, POD_HOME.y, POD_HOME.scale);
    this.layer.add(this.pod);
    const podZone = this.add.zone(POD_HOME.x, POD_HOME.y, 140, 140).setInteractive({ useHandCursor: true });
    podZone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      if (!this.completed && !this.letterLocked) this.showHint(token);
    });
    this.layer.add(podZone);
    hotspot(this, { id: "pod", x: POD_HOME.x, y: POD_HOME.y, r: 60, meta: { wordId: word.id } });

    // Word strip: empty slots for every letter; traced lowercase letters pop in.
    const widths = word.graphemes.map((g) => (g.length >= 3 ? 106 : g.length === 2 ? 86 : 58));
    const gap = 14;
    const totalW = widths.reduce((a, b) => a + b, 0) + gap * (widths.length - 1);
    let x = 640 - totalW / 2;
    word.graphemes.forEach((grapheme, i) => {
      const w = widths[i]!;
      const cx = x + w / 2;
      const container = this.add.container(cx, WORD_Y);
      const bg = this.add.graphics();
      const label = txt(this, 0, -3, grapheme, grapheme.length >= 3 ? 34 : grapheme.length === 2 ? 42 : 48, "#3D2C20");
      label.setAlpha(0);
      container.add([bg, label]);
      this.layer.add(container);
      const slot: WordSlot = { index: i, grapheme, w, x: cx, filled: false, container, bg, label };
      this.drawSlot(slot);
      this.slots.push(slot);
      x += w + gap;
    });

    hotspot(this, {
      id: "trace-stage",
      x: STAGE.x,
      y: STAGE.y,
      r: 200,
      meta: { x: STAGE.x, y: STAGE.y, size: TRACE_STAGE, left: STAGE_LEFT, top: STAGE_TOP, wordId: word.id },
    });

    void wordColor;
    this.setupLetter(token, 0);
    this.syncSnapshot();
    this.scheduleHint(token);
  }

  private drawSlot(slot: WordSlot): void {
    const g = slot.bg;
    const color = Phaser.Display.Color.HexStringToColor(this.currentWord.color).color;
    g.clear();
    const w = slot.w;
    const h = SLOT_H;
    if (slot.filled) {
      g.fillStyle(0x4a3728, 0.12);
      g.fillRoundedRect(-w / 2 + 2, -h / 2 + 5, w, h, 22);
      g.fillStyle(0xfffdf8, 1);
      g.fillRoundedRect(-w / 2, -h / 2, w, h, 22);
      g.lineStyle(5, color, 1);
      g.strokeRoundedRect(-w / 2, -h / 2, w, h, 22);
    } else {
      g.fillStyle(0xffffff, 0.42);
      g.fillRoundedRect(-w / 2, -h / 2, w, h, 22);
      g.lineStyle(4, 0xdfceb9, 0.95);
      g.strokeRoundedRect(-w / 2, -h / 2, w, h, 22);
      g.fillStyle(0xdfceb9, 0.9);
      g.fillCircle(0, 0, 5);
    }
  }

  private fillSlot(index: number): void {
    const slot = this.slots[index];
    if (!slot || slot.filled) return;
    slot.filled = true;
    this.drawSlot(slot);
    slot.label.setAlpha(0).setScale(0.4);
    this.tweens.add({ targets: slot.label, alpha: 1, scaleX: 1, scaleY: 1, duration: 260, ease: "Back.Out" });
    this.tweens.add({ targets: slot.container, scaleX: 1.13, scaleY: 1.13, duration: 130, yoyo: true, ease: "Sine.InOut" });
    this.filledCount = Math.max(this.filledCount, index + 1);
    this.syncSnapshot();
  }

  private clearWordHotspots(): void {
    for (const id of ["pod", "next-arrow", "object-hatched", "trace-stage"]) gameState.removeHotspot(id);
  }

  // ── Letter & stroke setup ────────────────────────────────────────────────
  private setupLetter(token: number, idx: number): void {
    if (token !== this.runToken) return;
    this.letterIndex = idx;
    this.letterLocked = false;
    this.tracing = false;
    this.lastPointer = null;
    this.strokeProgress = 0;
    this.starPos = null;
    this.strokeIndex = 0;
    this.strokeCoverage = 0;
    this.lastCoverageDecile = -1;

    const grapheme = this.currentWord.graphemes[idx]!;
    const glyph = TRACE_GLYPHS[grapheme];
    if (!glyph) throw new Error(`Missing tracing glyph for "${grapheme}"`);
    this.glyphKey = grapheme;
    this.glyph = glyph;
    this.strokePoints = glyph.strokes as Array<Array<[number, number]>>;
    this.strokeCum = [];
    this.covered = this.strokePoints.map((s) => s.map(() => false));

    this.stopTraceTweens();
    if (this.traceLayer) this.traceLayer.destroy(true);
    const traceLayer = this.add.container(STAGE_LEFT, STAGE_TOP);
    this.traceLayer = traceLayer;
    this.layer.add(traceLayer);

    const ghost = this.add.image(TRACE_STAGE / 2, TRACE_STAGE / 2, `trace:${grapheme}:ghost`).setDisplaySize(TRACE_STAGE, TRACE_STAGE);
    const completed = this.add.container(0, 0);
    const highlight = this.add.container(0, 0);
    const fillG = this.add.graphics();
    const markers = this.add.container(0, 0);
    traceLayer.add([ghost, completed, highlight, fillG, markers]);
    this.completedStrokesLayer = completed;
    this.highlightLayer = highlight;
    this.fillG = fillG;
    this.markersLayer = markers;
    traceLayer.setAlpha(0);
    this.tweens.add({ targets: traceLayer, alpha: 1, duration: 200, ease: "Sine.Out" });

    this.setupStroke(token);
    this.syncSnapshot();
    this.scheduleHint(token);
  }

  private tolerance(): number {
    const sw = this.glyph?.strokeWidth ?? 30;
    return Math.max(25, sw * 1.02);
  }

  private clearHighlightAndMarkers(): void {
    if (this.highlightTween) {
      this.highlightTween.stop();
      this.highlightTween = null;
    }
    if (this.startTween) {
      this.startTween.stop();
      this.startTween = null;
    }
    this.stopDemoTween();
    this.highlightLayer?.removeAll(true);
    this.markersLayer?.removeAll(true);
    this.highlightImg = null;
    this.startMarker = null;
    this.demoBead = null;
  }

  private stopTraceTweens(): void {
    this.clearHighlightAndMarkers();
  }

  private setupStroke(token: number): void {
    if (token !== this.runToken || !this.glyph) return;
    this.clearHighlightAndMarkers();
    this.fillG?.clear();
    this.tracing = false;
    this.lastPointer = null;
    this.strokeProgress = 0;
    this.starPos = null;
    this.strokeCoverage = 0;
    this.lastCoverageDecile = -1;

    const grapheme = this.glyphKey;
    const points = this.strokePoints[this.strokeIndex];
    if (!points || points.length === 0) return;
    this.strokeCum = [0];
    for (let i = 1; i < points.length; i += 1) {
      this.strokeCum.push(this.strokeCum[i - 1]! + Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1]));
    }

    // Softly pulsing "trace me now" stroke overlay.
    const hl = this.add.image(TRACE_STAGE / 2, TRACE_STAGE / 2, `trace:${grapheme}:s${this.strokeIndex}`).setDisplaySize(TRACE_STAGE, TRACE_STAGE);
    hl.setAlpha(0.52);
    this.highlightLayer?.add(hl);
    this.highlightImg = hl;
    this.highlightTween = this.tweens.add({
      targets: hl,
      alpha: { from: 0.3, to: 0.72 },
      duration: 620,
      yoyo: true,
      repeat: -1,
      ease: "Sine.InOut",
    });

    // Pulsing start star.
    const p0 = points[0]!;
    const start = this.add.image(p0[0], p0[1], "fx:star4").setScale(0.46).setAlpha(0.96);
    this.markersLayer?.add(start);
    this.startMarker = start;
    this.startTween = this.tweens.add({
      targets: start,
      scaleX: 0.6,
      scaleY: 0.6,
      alpha: 0.55,
      duration: 620,
      yoyo: true,
      repeat: -1,
      ease: "Sine.InOut",
    });

    // Small guiding star: glides silently along the stroke while idle, then
    // follows the finger (projected inside the letter) during tracing.
    const bead = this.add.image(p0[0], p0[1], "fx:sparkle").setScale(0.56).setAlpha(0.94);
    this.markersLayer?.add(bead);
    this.demoBead = bead;
    this.startDemo();

    this.syncSnapshot();
  }

  private startDemo(): void {
    this.stopDemoTween();
    const pts = this.strokePoints[this.strokeIndex];
    const bead = this.demoBead;
    if (!pts || !bead || pts.length === 0) return;
    const startPt = this.frontierPoint(pts, this.strokeProgress);
    // Start marker sits at the required touch point (stroke start, or the
    // resumable frontier after a lift) and the star demos forward from there.
    this.startMarker?.setPosition(startPt.x, startPt.y).setVisible(true);
    bead.setVisible(true).setScale(0.56).setAlpha(0.94).setPosition(startPt.x, startPt.y);
    this.starPos = { x: startPt.x, y: startPt.y };
    if (pts.length === 1) {
      this.demoTween = this.tweens.add({ targets: bead, scaleX: 0.7, scaleY: 0.7, alpha: 0.65, duration: 600, yoyo: true, repeat: -1, ease: "Sine.InOut" });
      return;
    }
    const startIdx = Math.min(pts.length - 1, Math.max(0, Math.floor(this.strokeProgress)));
    const path: Array<[number, number]> = [[startPt.x, startPt.y]];
    for (let i = startIdx + 1; i < pts.length; i += 1) path.push(pts[i]!);
    if (path.length < 2) {
      this.demoTween = this.tweens.add({ targets: bead, scaleX: 0.7, scaleY: 0.7, alpha: 0.65, duration: 600, yoyo: true, repeat: -1, ease: "Sine.InOut" });
      return;
    }
    const cum = [0];
    for (let i = 1; i < path.length; i += 1) {
      cum.push(cum[i - 1]! + Math.hypot(path[i]![0] - path[i - 1]![0], path[i]![1] - path[i - 1]![1]));
    }
    this.demoPath = path;
    this.demoCum = cum;
    const total = cum[cum.length - 1]!;
    this.demoProxy = { t: 0 };
    this.demoTween = this.tweens.add({
      targets: this.demoProxy,
      t: 1,
      duration: Phaser.Math.Clamp(total * 6.2, 650, 1600),
      delay: 380,
      repeat: -1,
      repeatDelay: 560,
      ease: "Sine.InOut",
      onUpdate: () => {
        if (!this.demoBead || this.demoPath.length === 0) return;
        const target = this.demoProxy.t * total;
        let i = 1;
        while (i < this.demoCum.length - 1 && this.demoCum[i]! < target) i += 1;
        const a = this.demoPath[i - 1]!;
        const b = this.demoPath[i]!;
        const seg = Math.max(0.001, this.demoCum[i]! - this.demoCum[i - 1]!);
        const k = Phaser.Math.Clamp((target - this.demoCum[i - 1]!) / seg, 0, 1);
        const bx = a[0] + (b[0] - a[0]) * k;
        const by = a[1] + (b[1] - a[1]) * k;
        this.demoBead.setPosition(bx, by);
        this.starPos = { x: bx, y: by };
      },
    });
  }

  private stopDemoTween(): void {
    if (this.demoTween) {
      this.demoTween.stop();
      this.demoTween = null;
    }
  }

  /** Move the small star to a stage-local point; it stays visible above the ink. */
  private setStar(x: number, y: number, live: boolean): void {
    this.starPos = { x, y };
    const bead = this.demoBead;
    if (!bead) return;
    bead.setVisible(true);
    bead.setAlpha(live ? 1 : 0.94);
    bead.setScale(live ? 0.7 : 0.56);
    bead.setPosition(x, y);
  }

  /** Point on the stroke at a fractional sample index (stage-local). */
  private frontierPoint(
    pts: Array<[number, number]>,
    progress: number,
  ): { x: number; y: number } {
    const n = pts.length;
    if (n === 1) return { x: pts[0]![0], y: pts[0]![1] };
    const s = Phaser.Math.Clamp(progress, 0, n - 1);
    const i = Math.min(n - 2, Math.floor(s));
    const t = s - i;
    const a = pts[i]!;
    const b = pts[i + 1]!;
    return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t };
  }

  /** Arc length (logical px) along the current stroke at a fractional sample index. */
  private arcAtSample(progress: number): number {
    const pts = this.strokePoints[this.strokeIndex];
    const n = pts?.length ?? 0;
    if (n <= 1 || this.strokeCum.length !== n) return 0;
    const s = Phaser.Math.Clamp(progress, 0, n - 1);
    const i = Math.min(n - 2, Math.floor(s));
    return this.strokeCum[i]! + (this.strokeCum[i + 1]! - this.strokeCum[i]!) * (s - i);
  }

  /** Radius around the required start point within which a stroke may begin. */
  private startRadius(): number {
    const sw = this.glyph?.strokeWidth ?? 30;
    return Math.max(30, sw * 0.85);
  }

  /**
   * Project a point onto the *forward* part of the stroke only, starting at
   * the current progress and looking a few samples ahead. This makes the
   * tracing rule directional: points behind the frontier are never offered.
   */
  private projectForward(
    pts: Array<[number, number]>,
    x: number,
    y: number,
    fromProgress: number,
  ): { dist: number; x: number; y: number; sampleIndex: number } {
    if (pts.length === 1) {
      const p = pts[0]!;
      return { dist: Math.hypot(x - p[0], y - p[1]), x: p[0], y: p[1], sampleIndex: 0 };
    }
    const n = pts.length;
    const fromSeg = Math.min(n - 2, Math.max(0, Math.floor(fromProgress)));
    const toSeg = Math.min(n - 2, fromSeg + FORWARD_WINDOW_SEGMENTS);
    let best = { dist: Number.POSITIVE_INFINITY, x: 0, y: 0, sampleIndex: fromProgress };
    for (let i = fromSeg; i <= toSeg; i += 1) {
      const a = pts[i]!;
      const b = pts[i + 1]!;
      const vx = b[0] - a[0];
      const vy = b[1] - a[1];
      const len2 = vx * vx + vy * vy;
      const t = len2 > 0 ? Phaser.Math.Clamp(((x - a[0]) * vx + (y - a[1]) * vy) / len2, 0, 1) : 0;
      const px = a[0] + vx * t;
      const py = a[1] + vy * t;
      const dist = Math.hypot(x - px, y - py);
      if (dist < best.dist) best = { dist, x: px, y: py, sampleIndex: i + t };
    }
    return best;
  }

  // ── Pointer tracing (strict: start at star, follow forward) ──────────────
  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.completed || this.letterLocked || !this.glyph || !this.traceLayer || this.tracing) return;
    const pts = this.strokePoints[this.strokeIndex];
    if (!pts || pts.length === 0) return;
    const lx = pointer.x - STAGE_LEFT;
    const ly = pointer.y - STAGE_TOP;
    const frontier = this.frontierPoint(pts, this.strokeProgress);
    // Strict rule: every stroke must begin on the pulsing star (the stroke's
    // start, or the resumable frontier after lifting the finger).
    if (Math.hypot(lx - frontier.x, ly - frontier.y) > this.startRadius()) return;

    if (this.hintTimer) {
      this.clearHintTimer();
      this.hintEpoch += 1;
    }
    const token = this.runToken;
    this.stopDemoTween();
    this.startMarker?.setVisible(false);
    if (this.highlightImg) this.highlightImg.setAlpha(0.76);
    if (this.hintsShown > 0) this.mascot.flyHome(320);

    // Single-point strokes (the dots on Ö/Ü) are traced by touching the dot.
    if (pts.length === 1) {
      this.setStar(frontier.x, frontier.y, true);
      this.completeStroke(token);
      this.syncSnapshot();
      return;
    }

    this.tracing = true;
    this.lastPointer = { x: lx, y: ly };
    // The guiding star sits on the required start point; no ink yet.
    this.setStar(frontier.x, frontier.y, true);
    this.syncSnapshot();
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.tracing || this.letterLocked || this.completed) return;
    if (!pointer.isDown) return;
    const lx = pointer.x - STAGE_LEFT;
    const ly = pointer.y - STAGE_TOP;
    const last = this.lastPointer ?? { x: lx, y: ly };
    const dx = lx - last.x;
    const dy = ly - last.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.35) return;
    const token = this.runToken;
    const steps = Math.max(1, Math.ceil(dist / POINTER_STEP_PX));
    let prevX = last.x;
    let prevY = last.y;
    for (let i = 1; i <= steps; i += 1) {
      const px = last.x + (dx * i) / steps;
      const py = last.y + (dy * i) / steps;
      this.traceMoveAt(prevX, prevY, px, py, token);
      prevX = px;
      prevY = py;
      if (!this.tracing || this.letterLocked) break;
    }
    this.lastPointer = { x: lx, y: ly };
    if (this.tracing) this.syncSnapshot();
  }

  private onPointerUp(_pointer: Phaser.Input.Pointer): void {
    if (!this.tracing) return;
    this.tracing = false;
    this.lastPointer = null;
    if (this.completed || this.letterLocked) return;
    if (this.highlightImg) this.highlightImg.setAlpha(0.52);
    // Resume the silent demo from the frontier; the next touch must begin on
    // that star to continue the stroke in the same forward direction.
    if (this.strokeIndex < this.strokePoints.length) {
      this.startDemo();
      this.scheduleHint(this.runToken);
    }
    this.syncSnapshot();
  }

  /**
   * Advance strict forward tracing for one interpolated pointer segment.
   * Ink only grows as a forward prefix from the start star: the finger must
   * stay inside the stroke corridor and move forward along the stroke at a
   * plausible pace (so dragging backwards, cutting across a corner to a far
   * point, or starting elsewhere can never jump progress ahead). The small
   * star follows the finger's valid forward projection; otherwise it waits at
   * the last frontier point.
   */
  private traceMoveAt(prevX: number, prevY: number, x: number, y: number, token: number): void {
    if (token !== this.runToken || !this.glyph || !this.tracing) return;
    const pts = this.strokePoints[this.strokeIndex];
    const cov = this.covered[this.strokeIndex];
    const g = this.fillG;
    if (!pts || !cov || !g) return;
    const n = pts.length;
    if (n <= 1) return;
    const stepLen = Math.hypot(x - prevX, y - prevY);
    if (stepLen < 0.05) return;

    const fromProgress = this.strokeProgress;
    const proj = this.projectForward(pts, x, y, fromProgress);
    if (proj.dist > this.tolerance()) return; // off the highlighted stroke
    const cand = proj.sampleIndex;
    const advArc = this.arcAtSample(cand) - this.arcAtSample(fromProgress);
    if (advArc <= 0.05) return; // stationary or backwards: the star waits
    // A 4px finger step may legitimately traverse a little more path on a
    // tight corner chord, but never a distant segment (which would let a
    // backwards/cross-corner drag leap ahead).
    if (advArc > stepLen * 3 + 1.5) return;
    // Movement direction must agree with the forward path direction.
    const fp = this.frontierPoint(pts, fromProgress);
    const chordX = proj.x - fp.x;
    const chordY = proj.y - fp.y;
    const chordLen = Math.hypot(chordX, chordY);
    if (chordLen > 0.5) {
      const dot = ((x - prevX) * chordX + (y - prevY) * chordY) / (stepLen * chordLen);
      if (dot < 0.55) return;
    }

    this.strokeProgress = cand;
    this.setStar(proj.x, proj.y, true);

    // Ink the newly reached prefix of the stroke.
    const newly: number[] = [];
    const upTo = Math.min(n - 1, Math.floor(this.strokeProgress));
    for (let i = 0; i <= upTo; i += 1) {
      if (!cov[i]) {
        cov[i] = true;
        newly.push(i);
      }
    }
    if (newly.length > 0) {
      const r = this.glyph.strokeWidth * 0.5;
      g.fillStyle(INK, 1);
      for (const i of newly) g.fillCircle(pts[i]![0], pts[i]![1], r);
    }
    this.strokeCoverage = Math.min(1, this.strokeProgress / (n - 1));
    const decile = Math.floor(this.strokeCoverage * 10);
    if (decile !== this.lastCoverageDecile) {
      this.lastCoverageDecile = decile;
      this.syncSnapshot();
    }
    if (this.strokeCoverage >= COVERAGE_TO_FINISH) this.completeStroke(token);
  }

  private completeStroke(token: number): void {
    if (token !== this.runToken || this.letterLocked) return;
    this.tracing = false;
    this.lastPointer = null;
    this.strokeProgress = 0;
    this.fillG?.clear();
    const finishedIdx = this.strokeIndex;
    this.clearHighlightAndMarkers();

    // Commit this stroke as crisp ink overlay.
    const ink = this.add.image(TRACE_STAGE / 2, TRACE_STAGE / 2, `trace:${this.glyphKey}:s${finishedIdx}`).setDisplaySize(TRACE_STAGE, TRACE_STAGE);
    this.completedStrokesLayer?.add(ink);
    gameState.audio.playSfx("ui_button", 0.55);
    const pts = this.strokePoints[finishedIdx];
    if (pts && pts.length > 0) sparkleAt(this, STAGE_LEFT + pts[0]![0], STAGE_TOP + pts[0]![1], 0xffe27a);

    this.strokeIndex = finishedIdx + 1;
    this.strokeCoverage = 1;
    if (this.strokeIndex >= this.strokePoints.length) {
      this.letterComplete(token);
      return;
    }
    this.setupStroke(token);
  }

  // ── Letter completion → sound + lowercase letter into the word strip ────
  private letterComplete(token: number): void {
    if (token !== this.runToken) return;
    this.letterLocked = true;
    this.tracing = false;
    this.clearHintTimer();
    this.clearHighlightAndMarkers();
    this.fillG?.clear();
    const grapheme = this.currentWord.graphemes[this.letterIndex]!;
    const wordColor = Phaser.Display.Color.HexStringToColor(this.currentWord.color).color;

    // Little inky stage celebration, but NO letter-name audio: only the pure phoneme.
    burstStars(this, STAGE.x, STAGE.y, { count: 15, radius: 175, life: 720, scale: 0.85, colors: [wordColor, 0xffe27a, 0xffffff] });
    this.fillSlot(this.letterIndex);
    this.syncSnapshot();

    void (async () => {
      // The letter's pure sound plays ONLY now that tracing is complete.
      await gameState.audio.playPhonemeFull(grapheme, { interrupt: true });
      if (token !== this.runToken || !this.scene.isActive()) return;
      await this.wait(190);
      if (token !== this.runToken || !this.scene.isActive()) return;
      const next = this.letterIndex + 1;
      if (next >= this.currentWord.graphemes.length) {
        this.completeWord(token);
        return;
      }
      this.setupLetter(token, next);
    })();
  }

  // ── Whole word complete → syllables sing, pod flies, word hatches object ─
  private completeWord(token: number): void {
    if (this.completed || token !== this.runToken) return;
    this.completed = true;
    this.letterLocked = true;
    this.tracing = false;
    this.clearHintTimer();
    this.stopTraceTweens();
    this.fillG?.clear();
    this.syncSnapshot();
    void this.runWordCompletion(token);
  }

  private async runWordCompletion(token: number): Promise<void> {
    const isCurrent = (): boolean => token === this.runToken && this.scene.isActive();
    const word = this.currentWord;

    // 1) Syllables hug together in the word strip, one gentle marimba note each.
    const sylGroups: number[][] = [];
    let cursor = 0;
    for (const group of word.syllableGraphemes) {
      sylGroups.push(Array.from({ length: group.length }, (_, k) => cursor + k));
      cursor += group.length;
    }
    const insideGap = 2;
    const betweenGap = 16;
    let totalW = 0;
    sylGroups.forEach((grp, si) => {
      grp.forEach((slotIdx, k) => {
        totalW += this.slots[slotIdx]!.w;
        if (k < grp.length - 1) totalW += insideGap;
      });
      if (si < sylGroups.length - 1) totalW += betweenGap;
    });
    let x = 640 - totalW / 2;
    const targets: Array<{ slot: WordSlot; x: number }> = [];
    sylGroups.forEach((grp, si) => {
      grp.forEach((slotIdx, k) => {
        const slot = this.slots[slotIdx]!;
        targets.push({ slot, x: x + slot.w / 2 });
        x += slot.w + (k < grp.length - 1 ? insideGap : si < sylGroups.length - 1 ? betweenGap : 0);
      });
    });
    sylGroups.forEach((grp, si) => {
      this.time.delayedCall(si * 170, () => {
        if (!this.scene.isActive()) return;
        gameState.audio.playMarimbaNote(si);
        for (const slotIdx of grp) {
          const t = targets.find((q) => q.slot.index === slotIdx)!;
          this.tweens.add({ targets: t.slot.container, x: t.x, y: WORD_Y - 8, duration: 230, ease: "Back.Out" });
        }
      });
    });
    // keep slot.x in sync for any later reference
    for (const t of targets) t.slot.x = t.x;
    await this.wait(sylGroups.length * 170 + 360);
    if (!isCurrent()) return;

    // 2) Stage dissolves; pod glides to the centre while the stretched blend plays.
    const slowPromise = gameState.audio.playVoice(wordSlowKey(word.id), { interrupt: true });
    if (this.traceLayer) {
      this.tweens.add({ targets: this.traceLayer, alpha: 0, scaleX: 0.94, scaleY: 0.94, duration: 260, ease: "Cubic.In" });
    }
    if (this.pod) {
      gameState.audio.playSfx("ui_pop", 0.7);
      this.tweens.add({
        targets: this.pod,
        x: POD_CENTER.x,
        y: POD_CENTER.y,
        scaleX: 2.12,
        scaleY: 2.12,
        duration: 520,
        ease: "Back.Out",
      });
    }
    await slowPromise;
    if (!isCurrent()) return;

    // 3) Crisp word → pod bursts → object hatches.
    this.pod?.excite();
    gameState.audio.playSfx("ui_pop");
    const normalPromise = gameState.audio.playVoice(wordNormalKey(word.id), { interrupt: false });
    await this.wait(70);
    if (!isCurrent()) return;

    const burstPromise = this.pod ? this.pod.burst() : Promise.resolve();
    this.pod = null;
    gameState.audio.playSfx("ui_hatch");
    burstStars(this, POD_CENTER.x, POD_CENTER.y, { count: 20, radius: 200, life: 760, scale: 0.95 });

    const actor = new ObjectActor(this, POD_CENTER.x, POD_CENTER.y - 4, word, ACTOR_SCALE);
    this.layer.add(actor);
    actor.setDepth(26);
    await actor.hatchPop(0);
    if (!isCurrent()) return;
    actor.cheer();
    showWordBadge(this, 640, 158, word.text, { color: 0xfffdf8, durationMs: 1900 });
    actor.setInteractive(new Phaser.Geom.Circle(0, 0, 112), Phaser.Geom.Circle.Contains);
    actor.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      if (!actor.active) return;
      actor.react();
      gameState.audio.playSfx(word.sfx);
      void gameState.audio.playVoice(wordNormalKey(word.id));
      showWordBadge(this, 640, 158, word.text, { color: 0xfffdf8, durationMs: 1200 });
    });
    hotspot(this, { id: "object-hatched", x: POD_CENTER.x, y: POD_CENTER.y, meta: { wordId: word.id }, r: 116 });

    await Promise.all([normalPromise, burstPromise]);
    if (!isCurrent()) return;

    // 4) Save the summon immediately so leaving mid-round keeps progress.
    if (!this.roundRecorded.has(this.index)) {
      this.roundRecorded.add(this.index);
      if (!this.wordWasMetAtStart) this.freshWords.push(word.id);
      gameState.recordSummon(word.id, { hinted: this.wordHadHint });
      this.syncSnapshot();
    }

    // 5) Meaning phrase + signature sound.
    gameState.audio.playSfx(word.sfx, 0.85);
    await gameState.audio.playVoice(wordPhraseKey(word.id), { interrupt: false });
    if (!isCurrent()) return;

    const next = addIconButton(this, {
      x: 1158,
      y: 630,
      icon: "play_again",
      size: 96,
      depth: 45,
      hotspot: "next-arrow",
      pulse: true,
      onClick: () => this.advance(token),
    });
    next.setAlpha(0.96);
    this.nextArrow = next;
    this.advanceTimer = this.time.delayedCall(TIMING.nextDelayMs, () => this.advance(token));
  }

  private advance(token: number): void {
    if (token !== this.runToken || !this.scene.isActive() || !this.completed) return;
    this.clearTimers();
    if (this.index >= this.round.length - 1) this.finishRound();
    else this.setupWord(this.index + 1);
  }

  private finishRound(): void {
    this.runToken += 1;
    gameState.completeRound();
    gameState.audio.stopVoice(20);
    this.scene.start("Island", {
      islandId: this.islandId,
      roundDone: { activity: "varazsszo", freshWords: [...this.freshWords] },
    });
  }

  private exitToIsland(): void {
    this.runToken += 1;
    gameState.audio.stopVoice(20);
    gameState.audio.stopPhonemes(20);
    this.scene.start("Island", { islandId: this.islandId, freshWords: [...this.freshWords] });
  }

  // ── Gentle hints (silent demo only — NEVER plays the letter sound early) ─
  private scheduleHint(token: number): void {
    this.clearHintTimer();
    if (this.completed || this.letterLocked) return;
    this.hintTimer = this.time.delayedCall(TIMING.varazsHintMs, () => {
      if (token !== this.runToken || this.completed || this.letterLocked || !this.scene.isActive()) return;
      this.showHint(token);
    });
  }

  private clearHintTimer(): void {
    if (this.hintTimer) {
      this.hintTimer.remove(false);
      this.hintTimer = null;
    }
  }

  private clearTimers(): void {
    this.clearHintTimer();
    if (this.advanceTimer) {
      this.advanceTimer.remove(false);
      this.advanceTimer = null;
    }
  }

  private showHint(token: number): void {
    if (this.completed || this.letterLocked || this.tracing || token !== this.runToken || !this.scene.isActive()) return;
    if (!this.glyph) return;
    const epoch = ++this.hintEpoch;
    this.wordHadHint = true;
    this.hintsShown += 1;
    this.syncSnapshot();
    // Intensify the silent stroke demo & bring Szikra close; no letter audio.
    this.startDemo();
    if (this.highlightImg) this.highlightImg.setAlpha(0.78);
    void this.mascot.flyTo(STAGE.x + 226, STAGE.y - 118, 320).then(() => {
      if (token !== this.runToken || epoch !== this.hintEpoch || this.completed || this.letterLocked || !this.scene.isActive()) return;
      this.time.delayedCall(2300, () => {
        if (token === this.runToken && epoch === this.hintEpoch && !this.completed && !this.tracing) this.mascot.flyHome(420);
      });
      this.scheduleHint(token);
    });
  }

  private syncSnapshot(): void {
    gameState.setSnapshot("Varazsszo", {
      islandId: this.islandId,
      roundIds: this.round.map((w) => w.id),
      index: this.index,
      wordId: this.currentWord?.id ?? null,
      text: this.currentWord?.text ?? null,
      graphemes: this.currentWord?.graphemes ?? [],
      syllables: this.currentWord?.syllables ?? [],
      completedLetters: this.filledCount,
      letterIndex: this.letterIndex,
      grapheme: this.glyphKey || null,
      display: this.glyph?.display ?? null,
      letterLocked: this.letterLocked,
      strokeIndex: this.strokeIndex,
      strokeCount: this.strokePoints.length,
      strokeCoverage: Math.round(this.strokeCoverage * 100) / 100,
      strokeProgress: Math.round(this.strokeProgress * 100) / 100,
      traceStar: this.starPos
        ? {
            x: Math.round(this.starPos.x * 10) / 10,
            y: Math.round(this.starPos.y * 10) / 10,
            visible: Boolean(this.demoBead?.visible),
          }
        : null,
      completed: this.completed,
      hinted: this.wordHadHint,
      hintsShown: this.hintsShown,
      freshWords: [...this.freshWords],
    });
  }
}

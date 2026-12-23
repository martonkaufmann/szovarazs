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
/** Fraction of a stroke's sample points a contiguous finger trail must cover. */
const COVERAGE_TO_FINISH = 0.8;
/** Finger must move at least this many logical px before ink starts (a tap draws nothing). */
const MIN_MOVE_PX = 12;
/** Pointer-move events are interpolated in steps of this many logical px. */
const POINTER_STEP_PX = 4;
/** Max sample indices a contiguous run may advance per interpolated step. */
const MAX_STEP_SAMPLES = 4;
/** Extra radius beyond stroke tolerance where a touch may grab the stroke. */
const CATCH_EXTRA_PX = 24;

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
 * The child traces the current stroke with a finger (forgiving coverage,
 * any direction); finished strokes turn to ink, and ONLY once the whole
 * letter is traced is its pure phoneme played. The lowercase letter then pops
 * into the word strip below. After all letters are traced, the word joins into
 * syllables, speaks its stretched + normal blend, and hatches the living object.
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
  private strokeIndex = 0;
  private covered: boolean[][] = [];
  private strokeCoverage = 0;
  private lastCoverageDecile = -1;
  private tracing = false;
  private lastPointer: { x: number; y: number } | null = null;
  private runLo = 0;
  private runHi = 0;
  private runStarted = false;
  private runMoved = 0;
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
    this.runStarted = false;
    this.runMoved = 0;
    this.runLo = 0;
    this.runHi = 0;
    this.starPos = null;
    this.pod = null;
    this.traceLayer = null;
    this.glyph = null;
    this.strokeIndex = 0;
    this.strokePoints = [];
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
    this.runStarted = false;
    this.runMoved = 0;
    this.runLo = 0;
    this.runHi = 0;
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
    this.runStarted = false;
    this.runMoved = 0;
    this.runLo = 0;
    this.runHi = 0;
    this.starPos = null;
    this.strokeCoverage = 0;
    this.lastCoverageDecile = -1;

    const grapheme = this.glyphKey;
    const points = this.strokePoints[this.strokeIndex];
    if (!points || points.length === 0) return;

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
    bead.setVisible(true).setScale(0.56).setAlpha(0.94).setPosition(pts[0]![0], pts[0]![1]);
    this.starPos = { x: pts[0]![0], y: pts[0]![1] };
    if (pts.length === 1) {
      this.demoTween = this.tweens.add({ targets: bead, scaleX: 0.7, scaleY: 0.7, alpha: 0.65, duration: 600, yoyo: true, repeat: -1, ease: "Sine.InOut" });
      return;
    }
    const cum = [0];
    for (let i = 1; i < pts.length; i += 1) {
      cum.push(cum[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]));
    }
    this.demoPath = pts;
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

  /** Nearest point on the current stroke polyline (returns stage-local projection). */
  private projectOnStroke(
    pts: Array<[number, number]>,
    x: number,
    y: number,
  ): { dist: number; x: number; y: number; sampleIndex: number } {
    if (pts.length === 1) {
      const p = pts[0]!;
      return { dist: Math.hypot(x - p[0], y - p[1]), x: p[0], y: p[1], sampleIndex: 0 };
    }
    let best = { dist: Number.POSITIVE_INFINITY, x: 0, y: 0, sampleIndex: 0 };
    for (let i = 0; i < pts.length - 1; i += 1) {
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

  // ── Pointer tracing ──────────────────────────────────────────────────────
  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.completed || this.letterLocked || !this.glyph || !this.traceLayer || this.tracing) return;
    const pts = this.strokePoints[this.strokeIndex];
    if (!pts || pts.length === 0) return;
    const lx = pointer.x - STAGE_LEFT;
    const ly = pointer.y - STAGE_TOP;
    const proj = this.projectOnStroke(pts, lx, ly);
    // Touching must happen on (or just beside) the highlighted stroke.
    if (proj.dist > this.tolerance() + CATCH_EXTRA_PX) return;

    if (this.hintTimer) {
      this.clearHintTimer();
      this.hintEpoch += 1;
    }
    const token = this.runToken;
    this.stopDemoTween();
    this.startMarker?.setVisible(false);
    if (this.highlightImg) this.highlightImg.setAlpha(0.76);
    if (this.hintsShown > 0) this.mascot.flyHome(320);

    // A single-point stroke (the dots on Ö/Ü) is traced by a tap; every
    // multi-point stroke only starts filling once the finger actually moves.
    if (pts.length === 1) {
      this.setStar(proj.x, proj.y, true);
      this.completeStroke(token);
      this.syncSnapshot();
      return;
    }

    const anchor = Phaser.Math.Clamp(Math.round(proj.sampleIndex), 0, pts.length - 1);
    this.tracing = true;
    this.lastPointer = { x: lx, y: ly };
    this.runLo = anchor;
    this.runHi = anchor;
    this.runStarted = false;
    this.runMoved = 0;
    // The star snaps onto the letter under the fingertip immediately (no ink).
    this.setStar(proj.x, proj.y, true);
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
    const stepDist = dist / steps;
    for (let i = 1; i <= steps; i += 1) {
      const px = last.x + (dx * i) / steps;
      const py = last.y + (dy * i) / steps;
      this.runMoved += stepDist;
      this.traceMoveAt(px, py, token);
      if (!this.tracing || this.letterLocked) break;
    }
    this.lastPointer = { x: lx, y: ly };
    if (this.tracing) this.syncSnapshot();
  }

  private onPointerUp(_pointer: Phaser.Input.Pointer): void {
    if (!this.tracing) return;
    this.tracing = false;
    this.lastPointer = null;
    this.runStarted = false;
    this.runMoved = 0;
    if (this.completed || this.letterLocked) return;
    this.startMarker?.setVisible(true);
    if (this.highlightImg) this.highlightImg.setAlpha(0.52);
    // Resume the silent demo if the stroke was left unfinished.
    if (this.strokeIndex < this.strokePoints.length) {
      this.startDemo();
      this.scheduleHint(this.runToken);
    }
    this.syncSnapshot();
  }

  /**
   * Advance tracing for one interpolated pointer position. Ink is only laid
   * along a contiguous run of stroke samples adjacent to this touch's anchor,
   * and only after MIN_MOVE_PX of real movement — so a tap alone draws nothing.
   */
  private traceMoveAt(x: number, y: number, token: number): void {
    if (token !== this.runToken || !this.glyph || !this.tracing) return;
    const pts = this.strokePoints[this.strokeIndex];
    const cov = this.covered[this.strokeIndex];
    const g = this.fillG;
    if (!pts || !cov || !g) return;
    const proj = this.projectOnStroke(pts, x, y);
    // The small star follows the finger projected onto the letter itself.
    if (proj.dist <= this.tolerance() * 1.8) this.setStar(proj.x, proj.y, true);

    if (this.runMoved < MIN_MOVE_PX || proj.dist > this.tolerance()) return;
    const n = pts.length;
    const k = Phaser.Math.Clamp(Math.round(proj.sampleIndex), 0, n - 1);
    const newly: number[] = [];
    if (!this.runStarted) {
      this.runStarted = true;
      if (!cov[this.runLo]) {
        cov[this.runLo] = true;
        newly.push(this.runLo);
      }
    }
    if (k < this.runLo) {
      if (this.runLo - k <= MAX_STEP_SAMPLES) {
        for (let i = this.runLo - 1; i >= k; i -= 1) {
          if (!cov[i]) {
            cov[i] = true;
            newly.push(i);
          }
        }
        this.runLo = k;
      }
    } else if (k > this.runHi) {
      if (k - this.runHi <= MAX_STEP_SAMPLES) {
        for (let i = this.runHi + 1; i <= k; i += 1) {
          if (!cov[i]) {
            cov[i] = true;
            newly.push(i);
          }
        }
        this.runHi = k;
      }
    }
    if (newly.length === 0) return;
    const r = this.glyph.strokeWidth * 0.5;
    g.fillStyle(INK, 1);
    for (const i of newly) g.fillCircle(pts[i]![0], pts[i]![1], r);
    const count = cov.filter(Boolean).length;
    this.strokeCoverage = count / n;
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
    this.runStarted = false;
    this.runMoved = 0;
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

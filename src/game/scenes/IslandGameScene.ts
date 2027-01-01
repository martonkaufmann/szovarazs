import Phaser from "phaser";
import { gameState, type Hotspot } from "../GameContext.ts";
import { ISLAND_BY_ID, ISLAND_POINTS_NEEDED, ISLANDS, type IslandId } from "../../data/islands.ts";
import { ISLAND_WORDS, type WordDef } from "../../data/words.ts";
import { PHONEME_CLIPS, wordNormalKey, wordPhraseKey, wordSlowKey } from "../../data/clipScript.ts";
import { TRACE_GLYPHS, TRACE_STAGE } from "../../data/traceGlyphs.ts";
import { upperGrapheme, upperWord } from "../../logic/textDisplay.ts";
import {
  canChainStrokes,
  computeTraceAdvance,
  cumulativeArc,
  hasMinDragTravel,
  pointAtSample,
  sampleArc,
  traceFinishGrace,
  traceStartTouchRadius,
} from "../../logic/traceMath.ts";
import { islandPoints, isIslandBarren, wordProgress, type MiniGameMode } from "../../logic/progress.ts";
import {
  buildIslandGameRound,
  makeMatchChoices,
  makeScrambledTiles,
  ROUND_MAX_CHALLENGES,
  type GameChallenge,
} from "../../logic/unifiedGame.ts";
import { createRng } from "../../logic/rng.ts";
import { orderCellWidth, orderTileFontSize } from "../../logic/orderLayout.ts";
import { phonemeSlug } from "../../logic/tokenizer.ts";
import { ensureImages, preloadInBackground } from "../assetLoader.ts";
import { promoteIslandPrefetch, startSceneWarm } from "../sceneNav.ts";
import { ObjectActor } from "../actors/ObjectActor.ts";
import { Mascot } from "../actors/Mascot.ts";
import { burstStars, fireworksShow, sparkleAt } from "../fx.ts";
import { TIMING } from "../timing.ts";
import { addIconButton, drawCard, hotspot, showWordBadge, txt } from "../ui.ts";
import { addTapHandHint, type TapHandHint } from "../hintHand.ts";
import { buildActivityBackdrop } from "./ActivityShared.ts";

/**
 * Glyph coordinates live in a 360×360 data stage, displayed larger on screen.
 * Pointer input is converted back into the 360-space so tracing math stays stable.
 */
const TRACE_DISPLAY = 430;
const TRACE_SCALE = TRACE_DISPLAY / TRACE_STAGE;
const STAGE = { x: 640, y: 404 };
/** Screen-space top-left of the larger tracing stage. */
const STAGE_LEFT = STAGE.x - TRACE_DISPLAY / 2;
const STAGE_TOP = STAGE.y - TRACE_DISPLAY / 2;
/** The living word object pops in centred over the final traced letter, inside the trace card. */
const OBJECT_REVEAL = { x: STAGE.x, y: STAGE.y, scale: 0.86 };
const WORD_BADGE_POS = { x: 975, y: 134 };
const WORD_Y = 660;
const SLOT_H = 58;
const SLOT_RADIUS = 18;
const INK = 0x4a3728;
/** One fixed outline colour for every placed-letter slot/tile, regardless of word/image. */
const PLACED_OUTLINE = 0x3d2c20;

// ── Letter ordering layout (logical 1280×720 coordinates) ────────────────
const ORDER_ICON = { x: 640, y: 132, scale: 0.52 };
const ORDER_TRAY = { x: 640, y: 326, w: 920, h: 174 };
const ORDER_SLOTS = { x: 640, y: 542, w: 920, h: 178 };
const ORDER_TILE_H = 116;
const ORDER_TILE_GAP = 22;
const ORDER_SLOT_GAP = 22;
const ORDER_DRAG_MARGIN = 14;
/** Uniform gap between letters in the tracing word strip (start and completion). */
const TRACE_WORD_GAP = 12;

// ── Word-to-picture matching layout (logical 1280×720 coordinates) ────────
const MATCH_WORD = { x: 640, y: 136, h: 112, minW: 320 };
const MATCH_CARD = { w: 292, h: 320, image: 210, radius: 32 };
const MATCH_CARD_POSITIONS = [
  { x: 290, y: 418 },
  { x: 640, y: 418 },
  { x: 990, y: 418 },
] as const;
/** Spoken task instruction is played once per island per browser session. */
const matchIntroPlayed = new Set<IslandId>();

/** Pointer-move events are interpolated in steps of this many trace-stage data px. */
const POINTER_STEP_PX = 4;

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

interface OrderTileVisual {
  id: string;
  value: string;
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  w: number;
  h: number;
  state: "tray" | "dragging" | "returning" | "placed";
  x: number;
  y: number;
  posTween: Phaser.Tweens.Tween | null;
  wiggleTween: Phaser.Tweens.Tween | null;
}

interface OrderSlotVisual {
  index: number;
  grapheme: string;
  w: number;
  x: number;
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  filled: boolean;
}

interface MatchChoiceVisual {
  index: number;
  word: WordDef;
  x: number;
  y: number;
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  image: Phaser.GameObjects.Image;
}

function traceSlotWidth(g: string): number {
  return g.length >= 3 ? 98 : g.length === 2 ? 82 : 56;
}
/** Equal-width cells per word so every letter center/gap is evenly spaced. */
function uniformCellWidth(graphemes: readonly string[], widthOf: (g: string) => number): number {
  return Math.max(...graphemes.map(widthOf));
}

/** The unified island game: randomly chosen letter-tracing, letter-ordering or word-to-picture challenges. */
export class IslandGameScene extends Phaser.Scene {
  private islandId: IslandId = "otthon";
  private challenges: GameChallenge[] = [];
  private index = 0;
  private currentChallenge!: GameChallenge;
  private currentWord!: WordDef;
  private wordWasMetAtStart = false;
  private challengeAwarded = false;
  private freshWords: string[] = [];
  private roundStartPoints = 0;
  private points = 0;
  private roundLength = ROUND_MAX_CHALLENGES;
  private mode: MiniGameMode = "trace";
  private hotspotIds: string[] = [];

  private letterIndex = 0;
  private letterLocked = false;
  private completed = false;
  /** True while the required word_slow/word_normal reveal audio is running.
   *  Replay taps during this window must not interrupt the completion sequence. */
  private completionAudioBusy = false;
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
  private strokeCoverage = 0;
  /** Forward progress along the current stroke in sample-index units (0..n-1). */
  private strokeProgress = 0;
  private lastCoverageDecile = -1;
  private tracing = false;
  private lastPointer: { x: number; y: number } | null = null;
  /** Straight-line finger travel from touch-down must pass a small threshold before ink starts. */
  private strokeMoved = false;
  private downPoint: { x: number; y: number } | null = null;
  /** Current position of the small guiding star in stage-local coords. */
  private starPos: { x: number; y: number } | null = null;
  private startHalo: Phaser.GameObjects.Graphics | null = null;

  private traceLayer: Phaser.GameObjects.Container | null = null;
  private traceKeyGroups: string[][] = [];
  private cancelTraceLoad: (() => void) | null = null;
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
  private pipsG!: Phaser.GameObjects.Graphics;

  // Ordering-challenge state
  private orderTiles: OrderTileVisual[] = [];
  private trayOrder: string[] = [];
  private orderSlots: OrderSlotVisual[] = [];
  private orderIcon: Phaser.GameObjects.Container | null = null;
  private orderLocked = false;
  private orderDragging: { tile: OrderTileVisual; pointerId: number; grabDX: number; grabDY: number } | null = null;
  private orderHintTweens: Phaser.Tweens.Tween[] = [];
  private orderHintObjects: Phaser.GameObjects.GameObject[] = [];
  private orderWrongTries = 0;

  // Word-to-picture matching state
  private matchOptions: MatchChoiceVisual[] = [];
  private matchWordCard: Phaser.GameObjects.Container | null = null;
  private matchWordBg: Phaser.GameObjects.Graphics | null = null;
  private matchWordW = MATCH_WORD.minW;
  private matchLocked = false;
  private matchWrongTries = 0;
  private matchHintG: Phaser.GameObjects.Graphics | null = null;
  private matchHintTweens: Phaser.Tweens.Tween[] = [];
  private matchHintActive = false;

  // Word-completion fireworks
  private fireworksCleanup: (() => void) | null = null;
  private fireworksPlayed = 0;

  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private advanceTimer: Phaser.Time.TimerEvent | null = null;
  private nextArrow: Phaser.GameObjects.Container | null = null;
  private hintEpoch = 0;
  private topHintHand: TapHandHint | null = null;
  private topHintTarget: "order-icon" | "match-speaker" | null = null;

  constructor() {
    super({ key: "IslandGame" });
  }

  init(data: { islandId?: IslandId }): void {
    this.islandId = data.islandId ?? "otthon";
  }

  create(): void {
    const island = ISLAND_BY_ID[this.islandId];
    gameState.sceneContext = { key: "IslandGame", data: { islandId: this.islandId } };
    promoteIslandPrefetch(this.textures, this.islandId);
    gameState.audio.setMusic(this.islandId);

    const plan = buildIslandGameRound(gameState.progress, this.islandId, {
      rng: createRng((Date.now() ^ 0x9e3779b9) >>> 0),
    });
    this.challenges = plan.challenges;
    if (this.challenges.length === 0) {
      const word = ISLAND_WORDS[this.islandId][0]!;
      this.challenges = [{ word, mode: "order", pointEarning: false }];
    }
    this.roundLength = this.challenges.length;
    this.roundStartPoints = plan.startPoints;
    this.points = plan.startPoints;
    this.index = 0;
    this.freshWords = [];
    this.hotspotIds = [];

    buildActivityBackdrop(this, island, () => this.exitToIsland());
    this.pipsG = this.add.graphics().setDepth(32);

    gameState.audio.preload([
      "ui:intro_kincskereso",
      ...PHONEME_CLIPS.map((c) => c.key),
      ...ISLAND_WORDS[this.islandId].map((w) => wordNormalKey(w.id)),
      ...this.challenges.flatMap((c) => [wordSlowKey(c.word.id), wordNormalKey(c.word.id), wordPhraseKey(c.word.id)]),
    ]);

    this.mascot = new Mascot(this, 186, 132, 0.34, { stationary: true, restFacing: "right" });
    this.mascot.setDepth(50);

    this.layer = this.add.container(0, 0);

    this.input.on(Phaser.Input.Events.POINTER_DOWN, this.onPointerDown, this);
    this.input.on(Phaser.Input.Events.POINTER_MOVE, this.onPointerMove, this);
    this.input.on(Phaser.Input.Events.POINTER_UP, this.onPointerUp, this);
    this.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onPointerUp, this);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.runToken += 1;
      this.completionAudioBusy = false;
      this.cancelTraceLoad?.();
      this.cancelTraceLoad = null;
      this.clearTraceTextures();
      this.clearTimers();
      this.stopTraceTweens();
      this.stopOrderHintVisuals();
      this.stopMatchHintVisuals();
      this.stopFireworks();
      gameState.audio.stopPhonemes(20);
      gameState.audio.stopVoice(20);
      this.input.off(Phaser.Input.Events.POINTER_DOWN, this.onPointerDown, this);
      this.input.off(Phaser.Input.Events.POINTER_MOVE, this.onPointerMove, this);
      this.input.off(Phaser.Input.Events.POINTER_UP, this.onPointerUp, this);
      this.input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onPointerUp, this);
      gameState.clearHotspots("IslandGame");
    });

    this.setupChallenge(0);
  }

  private isCurrent(token: number): boolean {
    return token === this.runToken && this.scene.isActive();
  }

  private addHotspot(item: Hotspot): void {
    hotspot(this, item);
    this.hotspotIds.push(item.id);
  }

  private clearChallengeHotspots(): void {
    for (const id of this.hotspotIds) gameState.removeHotspot(id);
    this.hotspotIds = [];
    for (const id of ["next-arrow", "object-hatched", "trace-stage", "order-icon", "order-tray"]) {
      gameState.removeHotspot(id);
    }
  }

  private drawPointPips(): void {
    const g = this.pipsG;
    if (!g) return;
    const island = ISLAND_BY_ID[this.islandId];
    const color = Phaser.Display.Color.HexStringToColor(island.color).color;
    g.clear();
    const cx = 1112;
    const cy = 62;
    const gap = 30;
    const start = cx - ((ISLAND_POINTS_NEEDED - 1) * gap) / 2;
    for (let i = 0; i < ISLAND_POINTS_NEEDED; i += 1) {
      const x = start + i * gap;
      if (i < this.points) {
        g.fillStyle(color, 1);
        g.fillCircle(x, cy, 11);
        g.lineStyle(3, 0xffffff, 0.95);
        g.strokeCircle(x, cy, 11);
      } else {
        g.fillStyle(0xffffff, 0.78);
        g.fillCircle(x, cy, 11);
        g.lineStyle(3, 0x8a7462, 0.5);
        g.strokeCircle(x, cy, 11);
      }
    }
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }

  // ── Challenge setup (trace, order or match) ─────────────────────────────
  private clearTraceTextures(keepWindow = false): void {
    if (this.traceLayer?.active) this.traceLayer.destroy(true);
    this.traceLayer = null;
    if (keepWindow) return;
    for (const group of this.traceKeyGroups) {
      for (const key of group) if (this.textures.exists(key)) this.textures.remove(key);
    }
    this.traceKeyGroups = [];
  }

  private setupChallenge(index: number): void {
    this.completionAudioBusy = false;
    const token = ++this.runToken;
    this.hintEpoch += 1;
    this.cancelTraceLoad?.();
    this.cancelTraceLoad = null;
    this.clearTimers();
    this.stopTraceTweens();
    this.stopOrderHintVisuals();
    this.stopMatchHintVisuals();
    this.stopFireworks();
    gameState.audio.stopVoice(25);
    gameState.audio.stopPhonemes(25);

    this.clearChallengeHotspots();
    if (this.nextArrow) {
      this.tweens.killTweensOf(this.nextArrow);
      this.nextArrow.destroy(true);
      this.nextArrow = null;
    }
    this.clearTraceTextures(true);
    if (this.layer) this.layer.destroy(true);
    this.layer = this.add.container(0, 0);

    this.index = index;
    const challenge = this.challenges[index]!;
    this.currentChallenge = challenge;
    const word = challenge.word;
    this.currentWord = word;
    this.mode = challenge.mode;
    this.wordWasMetAtStart = wordProgress(gameState.progress, word.id).met;
    this.challengeAwarded = false;
    this.points = islandPoints(gameState.progress, this.islandId);
    this.completed = false;
    this.letterLocked = false;
    this.orderLocked = false;
    this.letterIndex = 0;
    this.wordHadHint = false;
    this.hintsShown = 0;
    this.filledCount = 0;
    this.tracing = false;
    this.lastPointer = null;
    this.strokeProgress = 0;
    this.starPos = null;
    this.traceLayer = null;
    this.glyph = null;
    this.glyphKey = "";
    this.strokeIndex = 0;
    this.strokePoints = [];
    this.strokeCum = [];
    this.strokeCoverage = 0;
    this.lastCoverageDecile = -1;
    this.slots = [];

    // Reset per-challenge ordering state.
    this.orderTiles = [];
    this.trayOrder = [];
    this.orderSlots = [];
    this.orderIcon = null;
    this.orderDragging = null;
    this.orderWrongTries = 0;

    // Reset per-challenge word-to-picture match state.
    this.matchOptions = [];
    this.matchWordCard = null;
    this.matchWordBg = null;
    this.matchWordW = MATCH_WORD.minW;
    this.matchLocked = false;
    this.matchWrongTries = 0;
    this.matchHintG = null;
    this.matchHintActive = false;
    this.fireworksPlayed = 0;

    this.drawPointPips();

    if (this.mode === "trace") this.setupTraceChallenge(token, word);
    else if (this.mode === "order") this.setupOrderChallenge(word);
    else this.setupMatchChallenge(token, word);

    this.syncSnapshot();
    this.scheduleHint(token);
  }

  private setupTraceChallenge(token: number, word: WordDef): void {
    // Stage card — on completion the word object is revealed right over the last letter.
    const card = this.add.graphics();
    card.fillStyle(0x4a3728, 0.12);
    card.fillRoundedRect(STAGE_LEFT - 4 + 4, STAGE_TOP - 4 + 9, TRACE_DISPLAY + 8, TRACE_DISPLAY + 8, 48);
    card.fillStyle(0xfffdf8, 0.97);
    card.fillRoundedRect(STAGE_LEFT - 4, STAGE_TOP - 4, TRACE_DISPLAY + 8, TRACE_DISPLAY + 8, 46);
    card.lineStyle(6, 0xf0d9bf, 1);
    card.strokeRoundedRect(STAGE_LEFT - 4, STAGE_TOP - 4, TRACE_DISPLAY + 8, TRACE_DISPLAY + 8, 46);
    card.lineStyle(4, 0xeadbc7, 0.65);
    card.lineBetween(STAGE_LEFT + 42, STAGE.y + 6, STAGE_LEFT + TRACE_DISPLAY - 42, STAGE.y + 6);
    this.layer.add(card);

    // Word strip: equal-width cells with one uniform gap so letters stay evenly spaced.
    const w = uniformCellWidth(word.graphemes, traceSlotWidth);
    const gap = TRACE_WORD_GAP;
    const totalW = w * word.graphemes.length + gap * (word.graphemes.length - 1);
    let x = 640 - totalW / 2;
    word.graphemes.forEach((grapheme, i) => {
      const cx = x + w / 2;
      const container = this.add.container(cx, WORD_Y);
      const bg = this.add.graphics();
      const label = txt(
        this,
        0,
        -2,
        upperGrapheme(grapheme),
        grapheme.length >= 3 ? 27 : grapheme.length === 2 ? 34 : 40,
        "#3D2C20",
      );
      label.setAlpha(0);
      container.add([bg, label]);
      this.layer.add(container);
      const slot: WordSlot = { index: i, grapheme, w, x: cx, filled: false, container, bg, label };
      this.drawSlot(slot);
      this.slots.push(slot);
      x += w + gap;
    });

    this.addHotspot({
      id: "trace-stage",
      x: STAGE.x,
      y: STAGE.y,
      r: 240,
      meta: {
        x: STAGE.x,
        y: STAGE.y,
        size: TRACE_DISPLAY,
        dataSize: TRACE_STAGE,
        scale: TRACE_SCALE,
        left: STAGE_LEFT,
        top: STAGE_TOP,
        wordId: word.id,
      },
    });

    this.setupLetter(token, 0);
  }

  private drawSlot(slot: WordSlot): void {
    const g = slot.bg;
    g.clear();
    const w = slot.w;
    const h = SLOT_H;
    if (slot.filled) {
      g.fillStyle(0x4a3728, 0.12);
      g.fillRoundedRect(-w / 2 + 2, -h / 2 + 5, w, h, SLOT_RADIUS);
      g.fillStyle(0xfffdf8, 1);
      g.fillRoundedRect(-w / 2, -h / 2, w, h, SLOT_RADIUS);
      g.lineStyle(5, PLACED_OUTLINE, 1);
      g.strokeRoundedRect(-w / 2, -h / 2, w, h, SLOT_RADIUS);
    } else {
      g.fillStyle(0xffffff, 0.42);
      g.fillRoundedRect(-w / 2, -h / 2, w, h, SLOT_RADIUS);
      g.lineStyle(4, 0xdfceb9, 0.95);
      g.strokeRoundedRect(-w / 2, -h / 2, w, h, SLOT_RADIUS);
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

  // ── Letter-ordering challenge ───────────────────────────────────────────
  private setupOrderChallenge(word: WordDef): void {
    const layer = this.layer;

    // Static object illustration from the start (no bobbing, no printed word label).
    // Container scale stays 1 so squash/stretch tweens scale around 1.
    const icon = this.add.container(ORDER_ICON.x, ORDER_ICON.y);
    const iconImg = this.add.image(0, 0, `wordimg:${word.id}`).setDisplaySize(340 * ORDER_ICON.scale, 340 * ORDER_ICON.scale);
    icon.add(iconImg);
    this.orderIcon = icon;
    layer.add(icon);
    const tapZone = this.add.zone(ORDER_ICON.x, ORDER_ICON.y, 200, 200).setInteractive({ useHandCursor: true });
    tapZone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.onOrderIconTap(this.runToken));
    layer.add(tapZone);

    // Two clearly separated fields: top tray, bottom target slots.
    const panels = this.add.graphics();
    const drawPanel = (cx: number, cy: number, w: number, h: number, stroke: number) => {
      panels.fillStyle(0x4a3728, 0.1);
      panels.fillRoundedRect(cx - w / 2 + 3, cy - h / 2 + 6, w, h, 32);
      panels.fillStyle(0xfffdf8, 0.94);
      panels.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 32);
      panels.lineStyle(5, stroke, 1);
      panels.strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, 32);
      panels.lineStyle(3, 0xffffff, 0.65);
      panels.lineBetween(cx - w / 2 + 30, cy - h / 2 + 12, cx + w / 2 - 30, cy - h / 2 + 12);
    };
    drawPanel(ORDER_TRAY.x, ORDER_TRAY.y, ORDER_TRAY.w, ORDER_TRAY.h, 0xf0d9bf);
    drawPanel(ORDER_SLOTS.x, ORDER_SLOTS.y, ORDER_SLOTS.w, ORDER_SLOTS.h, 0xe6d2bc);
    layer.add(panels);

    // Slots (left-to-right spelling). All tiles/slots in a word share the same
    // cell width so letters are evenly spaced regardless of digraph tiles.
    const cellW = orderCellWidth(word.graphemes);
    this.orderSlots = [];
    word.graphemes.forEach((grapheme, i) => {
      const w = cellW;
      const container = this.add.container(0, ORDER_SLOTS.y);
      const bg = this.add.graphics();
      const label = txt(this, 0, -2, upperGrapheme(grapheme), orderTileFontSize(grapheme, cellW), "#3D2C20");
      label.setAlpha(0);
      container.add([bg, label]);
      layer.add(container);
      this.orderSlots.push({ index: i, grapheme, w, x: 0, container, bg, label, filled: false });
    });
    this.layoutOrderSlots(false);

    // Scrambled top tiles, guaranteed not already spelled correctly by values.
    const rng = createRng((Date.now() ^ (0x7f4a7c15 + (this.index + 1) * 2654435761)) >>> 0);
    const scrambled = makeScrambledTiles(word.graphemes, rng);
    this.orderTiles = scrambled.map((t) => {
      const w = cellW;
      const h = ORDER_TILE_H;
      const container = this.add.container(0, ORDER_TRAY.y);
      const bg = this.add.graphics();
      const label = txt(this, 0, -2, upperGrapheme(t.value), orderTileFontSize(t.value, cellW), "#3D2C20");
      container.add([bg, label]);
      container.setSize(w, h);
      layer.add(container);
      const tile: OrderTileVisual = {
        id: t.id,
        value: t.value,
        container,
        bg,
        label,
        w,
        h,
        state: "tray",
        x: 0,
        y: ORDER_TRAY.y,
        posTween: null,
        wiggleTween: null,
      };
      this.drawOrderTile(tile, false);
      return tile;
    });
    this.trayOrder = this.orderTiles.map((t) => t.id);
    this.reflowOrderTray(false);

    // Hotspots for tests + accessibility-like hit references.
    this.addHotspot({ id: "order-icon", x: ORDER_ICON.x, y: ORDER_ICON.y, r: 96, meta: { wordId: word.id } });
    this.addHotspot({
      id: "order-tray",
      x: ORDER_TRAY.x,
      y: ORDER_TRAY.y,
      r: 330,
      meta: { x: ORDER_TRAY.x, y: ORDER_TRAY.y, w: ORDER_TRAY.w, h: ORDER_TRAY.h },
    });
    for (const tile of this.orderTiles) {
      this.addHotspot({
        id: `order-tile:${tile.id}`,
        x: tile.x,
        y: tile.y,
        r: Math.max(tile.w, tile.h) / 2 + 8,
        meta: { id: tile.id, value: tile.value },
      });
    }
    for (const slot of this.orderSlots) {
      this.addHotspot({
        id: `order-slot:${slot.index}`,
        x: slot.x,
        y: ORDER_SLOTS.y,
        r: slot.w / 2 + 10,
        meta: { index: slot.index, grapheme: slot.grapheme, filled: false },
      });
    }

    this.redrawOrderSlots();
  }

  private getOrderTile(id: string): OrderTileVisual | null {
    return this.orderTiles.find((t) => t.id === id) ?? null;
  }

  private layoutOrderSlots(animate: boolean): void {
    if (this.orderSlots.length === 0) return;
    const total = this.orderSlots.reduce((n, s) => n + s.w, 0) + ORDER_SLOT_GAP * (this.orderSlots.length - 1);
    let x = ORDER_SLOTS.x - total / 2;
    for (const slot of this.orderSlots) {
      const targetX = x + slot.w / 2;
      slot.x = targetX;
      if (animate) {
        this.tweens.add({ targets: slot.container, x: targetX, y: ORDER_SLOTS.y, duration: 230, ease: "Back.Out" });
      } else {
        slot.container.setPosition(targetX, ORDER_SLOTS.y);
      }
      gameState.updateHotspot(`order-slot:${slot.index}`, { x: targetX, y: ORDER_SLOTS.y });
      x += slot.w + ORDER_SLOT_GAP;
    }
  }

  private hugOrderSlots(token: number): number {
    const word = this.currentWord;
    const sylGroups: number[][] = [];
    let cursor = 0;
    for (const group of word.syllableGraphemes) {
      sylGroups.push(Array.from({ length: group.length }, (_, k) => cursor + k));
      cursor += group.length;
    }
    // Keep the same uniform gap and equal-width cells as the initial slot layout;
    // syllables are celebrated with marimba notes and a small vertical lift only.
    const gap = ORDER_SLOT_GAP;
    const total = this.orderSlots.reduce((n, slot) => n + slot.w, 0) + gap * Math.max(0, this.orderSlots.length - 1);
    let x = ORDER_SLOTS.x - total / 2;
    for (const slot of this.orderSlots) {
      slot.x = x + slot.w / 2;
      slot.container.setPosition(slot.x, ORDER_SLOTS.y);
      gameState.updateHotspot(`order-slot:${slot.index}`, { x: slot.x, y: ORDER_SLOTS.y });
      x += slot.w + gap;
    }
    this.syncSnapshot();
    sylGroups.forEach((grp, si) => {
      this.time.delayedCall(si * 170, () => {
        if (!this.isCurrent(token)) return;
        gameState.audio.playMarimbaNote(si);
        for (const slotIdx of grp) {
          const slot = this.orderSlots[slotIdx]!;
          this.tweens.add({ targets: slot.container, y: ORDER_SLOTS.y - 8, duration: 230, ease: "Back.Out" });
          gameState.updateHotspot(`order-slot:${slotIdx}`, { x: slot.x, y: ORDER_SLOTS.y - 8 });
        }
      });
    });
    return sylGroups.length * 170 + 360;
  }

  private drawOrderSlot(slot: OrderSlotVisual): void {
    const g = slot.bg;
    const islandColor = Phaser.Display.Color.HexStringToColor(ISLAND_BY_ID[this.islandId].color).color;
    const w = slot.w;
    const h = ORDER_TILE_H;
    const active = slot.index === this.filledCount && !this.completed && !this.orderLocked;
    g.clear();
    if (slot.filled) {
      g.fillStyle(0x4a3728, 0.12);
      g.fillRoundedRect(-w / 2 + 2, -h / 2 + 5, w, h, 24);
      g.fillStyle(0xfffdf8, 1);
      g.fillRoundedRect(-w / 2, -h / 2, w, h, 24);
      g.lineStyle(5, PLACED_OUTLINE, 1);
      g.strokeRoundedRect(-w / 2, -h / 2, w, h, 24);
    } else {
      g.fillStyle(0xffffff, active ? 0.85 : 0.42);
      g.fillRoundedRect(-w / 2, -h / 2, w, h, 24);
      g.lineStyle(active ? 6 : 4, active ? islandColor : 0xdfceb9, active ? 1 : 0.95);
      g.strokeRoundedRect(-w / 2, -h / 2, w, h, 24);
      g.fillStyle(active ? islandColor : 0xdfceb9, active ? 0.25 : 0.9);
      g.fillCircle(0, 0, active ? 12 : 5);
      if (active) {
        g.lineStyle(3, islandColor, 0.4);
        g.strokeCircle(0, 0, 23);
      }
    }
  }

  private redrawOrderSlots(): void {
    for (const slot of this.orderSlots) {
      this.tweens.killTweensOf(slot.container);
      slot.container.setScale(1);
      this.drawOrderSlot(slot);
      if (slot.filled) slot.label.setAlpha(1).setScale(1);
      else slot.label.setAlpha(0).setScale(1);
      const active = slot.index === this.filledCount && !this.completed && !this.orderLocked;
      if (active) {
        this.tweens.add({
          targets: slot.container,
          scaleX: 1.035,
          scaleY: 1.035,
          duration: 520,
          yoyo: true,
          repeat: -1,
          ease: "Sine.InOut",
        });
      }
    }
  }

  private drawOrderTile(tile: OrderTileVisual, lifted: boolean): void {
    const g = tile.bg;
    const w = tile.w;
    const h = tile.h;
    g.clear();
    g.fillStyle(0x4a3728, lifted ? 0.22 : 0.12);
    g.fillRoundedRect(-w / 2 + 2, -h / 2 + (lifted ? 8 : 5), w, h, 24);
    g.fillStyle(0xfffdf8, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 24);
    g.lineStyle(lifted ? 6 : 5, lifted ? PLACED_OUTLINE : 0xdfceb9, 1);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, 24);
    g.lineStyle(3, 0xffffff, 0.7);
    g.lineBetween(-w / 2 + 18, -h / 2 + 14, w / 2 - 18, -h / 2 + 14);
  }

  private orderTrayTargets(): Map<string, { x: number; y: number }> {
    const tiles = this.trayOrder.map((id) => this.getOrderTile(id)).filter((t): t is OrderTileVisual => t !== null);
    const total = tiles.reduce((n, t) => n + t.w, 0) + ORDER_TILE_GAP * Math.max(0, tiles.length - 1);
    let x = ORDER_TRAY.x - total / 2;
    const map = new Map<string, { x: number; y: number }>();
    for (const tile of tiles) {
      map.set(tile.id, { x: x + tile.w / 2, y: ORDER_TRAY.y });
      x += tile.w + ORDER_TILE_GAP;
    }
    return map;
  }

  /**
   * Layout tray tiles without blocking input: dragged tiles are never moved,
   * wiggling wrong tiles finish their bounce first, and every tile's previous
   * position tween is replaced cleanly. Returning tiles become pickable again
   * as soon as their latest position tween lands in the tray.
   */
  private reflowOrderTray(animate: boolean): void {
    const positions = this.orderTrayTargets();
    const token = this.runToken;
    for (const id of this.trayOrder) {
      const tile = this.getOrderTile(id);
      const pos = positions.get(id);
      if (!tile || !pos) continue;
      if (tile.state === "dragging") continue;
      if (tile.state === "returning" && tile.wiggleTween) continue;
      tile.x = pos.x;
      tile.y = pos.y;
      gameState.updateHotspot(`order-tile:${id}`, { x: pos.x, y: pos.y });
      if (tile.posTween) {
        tile.posTween.remove();
        tile.posTween = null;
      }
      const needsMove = Math.abs(tile.container.x - pos.x) > 0.5 || Math.abs(tile.container.y - pos.y) > 0.5;
      if (animate && needsMove) {
        tile.posTween = this.tweens.add({
          targets: tile.container,
          x: pos.x,
          y: pos.y,
          duration: 160,
          ease: "Sine.Out",
          onComplete: () => {
            tile.posTween = null;
            this.onOrderTileArrived(tile, token);
          },
        });
      } else {
        tile.container.setPosition(pos.x, pos.y);
        this.onOrderTileArrived(tile, token);
      }
    }
  }

  /** State-driven, idempotent return completion: `returning` → `tray` once. */
  private onOrderTileArrived(tile: OrderTileVisual, token: number): void {
    if (!this.isCurrent(token)) return;
    if (tile.state !== "returning") return;
    if (tile.wiggleTween) {
      tile.wiggleTween.remove();
      tile.wiggleTween = null;
    }
    tile.container.setAngle(0);
    tile.container.setScale(1);
    tile.state = "tray";
    this.drawOrderTile(tile, false);
    this.redrawOrderSlots();
    this.scheduleHint(token);
    this.syncSnapshot();
  }

  private removeOrderTileHotspot(id: string): void {
    const hid = `order-tile:${id}`;
    gameState.removeHotspot(hid);
    this.hotspotIds = this.hotspotIds.filter((h) => h !== hid);
  }

  private orderTileAt(x: number, y: number): OrderTileVisual | null {
    for (let i = this.trayOrder.length - 1; i >= 0; i -= 1) {
      const tile = this.getOrderTile(this.trayOrder[i]!);
      if (!tile) continue;
      if (Math.abs(x - tile.x) <= tile.w / 2 + ORDER_DRAG_MARGIN && Math.abs(y - tile.y) <= tile.h / 2 + ORDER_DRAG_MARGIN) {
        return tile;
      }
    }
    return null;
  }

  private onOrderPointerDown(pointer: Phaser.Input.Pointer): void {
    // Input is never globally locked mid-word: only the actively dragged tile
    // or a specific returning tile is unavailable (checked via `tile.state`).
    if (this.completed || this.orderDragging) return;
    if (pointer.rightButtonDown()) return;
    const tile = this.orderTileAt(pointer.x, pointer.y);
    if (!tile || tile.state !== "tray") return;

    if (this.hintTimer) {
      this.clearHintTimer();
      this.hintEpoch += 1;
    }
    this.stopOrderHintVisuals();
    this.orderDragging = {
      tile,
      pointerId: pointer.id,
      grabDX: pointer.x - tile.container.x,
      grabDY: pointer.y - tile.container.y,
    };
    tile.state = "dragging";
    tile.container.setScale(1.06);
    this.drawOrderTile(tile, true);
    this.layer.bringToTop(tile.container);
    this.syncSnapshot();
  }

  private onOrderPointerMove(pointer: Phaser.Input.Pointer): void {
    const drag = this.orderDragging;
    if (!drag || pointer.id !== drag.pointerId || !pointer.isDown) return;
    const nx = Phaser.Math.Clamp(pointer.x - drag.grabDX, 70, 1210);
    const ny = Phaser.Math.Clamp(pointer.y - drag.grabDY, 40, 690);
    drag.tile.container.setPosition(nx, ny);
    drag.tile.x = nx;
    drag.tile.y = ny;
  }

  private onOrderPointerUp(pointer: Phaser.Input.Pointer): void {
    const drag = this.orderDragging;
    if (!drag || pointer.id !== drag.pointerId) return;
    this.orderDragging = null;
    const tile = drag.tile;
    const token = this.runToken;
    const px = pointer.x;
    const py = pointer.y;
    const inSlots = Math.abs(px - ORDER_SLOTS.x) <= ORDER_SLOTS.w / 2 && Math.abs(py - ORDER_SLOTS.y) <= ORDER_SLOTS.h / 2;
    if (!inSlots) {
      this.orderQuietReturn(tile, token);
      return;
    }
    const expected = this.currentWord.graphemes[this.filledCount];
    if (tile.value === expected) this.orderPlaceCorrect(tile, token);
    else this.orderWrongDrop(tile, token);
  }

  private orderPlaceCorrect(tile: OrderTileVisual, token: number): void {
    if (token !== this.runToken) return;
    this.stopOrderHintVisuals();
    if (tile.posTween) {
      tile.posTween.remove();
      tile.posTween = null;
    }
    if (tile.wiggleTween) {
      tile.wiggleTween.remove();
      tile.wiggleTween = null;
    }
    this.trayOrder = this.trayOrder.filter((id) => id !== tile.id);
    tile.state = "placed";
    this.removeOrderTileHotspot(tile.id);
    tile.container.destroy(true);

    const slot = this.orderSlots[this.filledCount]!;
    slot.filled = true;
    this.filledCount = slot.index + 1;
    gameState.updateHotspot(`order-slot:${slot.index}`, { meta: { index: slot.index, grapheme: slot.grapheme, filled: true } });
    this.layoutOrderSlots(false);
    this.redrawOrderSlots();
    slot.label.setAlpha(0).setScale(0.4);
    this.tweens.add({ targets: slot.label, alpha: 1, scaleX: 1, scaleY: 1, duration: 220, ease: "Back.Out" });
    this.tweens.add({ targets: slot.container, scaleX: 1.13, scaleY: 1.13, duration: 120, yoyo: true, ease: "Sine.InOut" });
    this.reflowOrderTray(true);

    const isLast = this.filledCount >= this.currentWord.graphemes.length;
    if (isLast) {
      // No next letter remains: lock only for word completion, save the point
      // and awakened word immediately, and let the final phoneme ring out cleanly
      // before starting the word blend.
      this.orderLocked = true;
      this.redrawOrderSlots();
      this.awardChallenge(token);
      this.syncSnapshot();
      void (async () => {
        await gameState.audio.playPhonemeFull(tile.value, { interrupt: true });
        if (!this.isCurrent(token)) return;
        await this.wait(120);
        if (!this.isCurrent(token)) return;
        this.completeWord(token);
      })();
      return;
    }

    // Next letter is immediately placeable; the phoneme plays non-blocking
    // (crossfading if the child already placed the next letter).
    gameState.audio.playPhonemeSweep(tile.value);
    this.scheduleHint(token);
    this.syncSnapshot();
  }

  private orderWrongDrop(tile: OrderTileVisual, token: number): void {
    this.orderWrongTries += 1;
    if (this.orderWrongTries >= 2) {
      this.showTopIconHandHint("order-icon");
      this.syncSnapshot();
    }
    tile.state = "returning";
    tile.container.setScale(1);
    this.drawOrderTile(tile, false);
    gameState.audio.playSfx("ui_oops", 0.42);
    this.syncSnapshot();
    // Only this tile is unavailable while it wiggles/returns; every other tray
    // tile stays immediately draggable.
    tile.wiggleTween = this.tweens.add({
      targets: tile.container,
      angle: 7,
      duration: 55,
      yoyo: true,
      repeat: 2,
      ease: "Sine.InOut",
      onComplete: () => {
        tile.wiggleTween = null;
        if (!this.isCurrent(token)) return;
        tile.container.setAngle(0);
        this.reflowOrderTray(true);
      },
    });
  }

  private orderQuietReturn(tile: OrderTileVisual, _token: number): void {
    tile.state = "returning";
    tile.container.setScale(1);
    this.drawOrderTile(tile, false);
    this.syncSnapshot();
    this.reflowOrderTray(true);
  }

  private onOrderIconTap(token: number): void {
    if (!this.isCurrent(token)) return;
    const word = this.currentWord;
    const icon = this.orderIcon;
    if (!icon) return;
    if (this.completed) {
      gameState.audio.playSfx(word.sfx, 0.8);
      if (!this.completionAudioBusy) void gameState.audio.playVoice(wordNormalKey(word.id), { interrupt: true });
      this.tweens.add({ targets: icon, scaleX: 1.08, scaleY: 0.92, duration: 100, yoyo: true, ease: "Sine.InOut" });
      return;
    }
    if (this.orderLocked) return;
    this.wordHadHint = true;
    this.hintsShown += 1;
    this.stopOrderHintVisuals();
    gameState.audio.stopPhonemes(25);
    void gameState.audio.playVoice(wordNormalKey(word.id), { interrupt: true });
    this.tweens.add({ targets: icon, scaleX: 1.05, scaleY: 0.95, duration: 110, yoyo: true, ease: "Sine.InOut" });
    this.syncSnapshot();
    this.scheduleHint(token);
  }

  private stopOrderHintVisuals(): void {
    this.stopTopIconHandHint();
    for (const tw of this.orderHintTweens) tw.remove();
    this.orderHintTweens = [];
    for (const obj of this.orderHintObjects) {
      if (obj.active) obj.destroy();
    }
    this.orderHintObjects = [];
  }

  private buildOrderHintVisuals(): void {
    this.stopOrderHintVisuals();
    const expected = this.currentWord.graphemes[this.filledCount];
    if (expected === undefined) return;
    const islandColor = Phaser.Display.Color.HexStringToColor(ISLAND_BY_ID[this.islandId].color).color;
    const wordColor = Phaser.Display.Color.HexStringToColor(this.currentWord.color).color;
    const matches = this.trayOrder
      .map((id) => this.getOrderTile(id))
      .filter((t): t is OrderTileVisual => t !== null && t.value === expected);
    const slot = this.orderSlots[this.filledCount];
    if (!slot) return;

    const g = this.add.graphics();
    this.orderHintObjects.push(g);
    this.layer.add(g);
    g.lineStyle(5, islandColor, 0.95);
    for (const tile of matches) {
      g.strokeCircle(tile.x, tile.y, Math.max(tile.w, tile.h) * 0.62);
    }
    g.fillStyle(wordColor, 0.13);
    g.fillRoundedRect(slot.x - slot.w / 2 - 7, ORDER_SLOTS.y - ORDER_TILE_H / 2 - 7, slot.w + 14, ORDER_TILE_H + 14, 28);
    g.lineStyle(5, wordColor, 0.95);
    g.strokeRoundedRect(slot.x - slot.w / 2 - 7, ORDER_SLOTS.y - ORDER_TILE_H / 2 - 7, slot.w + 14, ORDER_TILE_H + 14, 28);
    this.orderHintTweens.push(
      this.tweens.add({ targets: g, alpha: { from: 0.35, to: 1 }, duration: 520, yoyo: true, repeat: -1, ease: "Sine.InOut" }),
    );

    const first = matches[0];
    if (first) {
      const ghost = this.add.container(first.x, first.y);
      const w = first.w;
      const h = ORDER_TILE_H;
      const bg = this.add.graphics();
      bg.fillStyle(wordColor, 0.22);
      bg.fillRoundedRect(-w / 2, -h / 2, w, h, 24);
      bg.lineStyle(4, wordColor, 0.85);
      bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 24);
      const label = txt(this, 0, -2, upperGrapheme(expected), orderTileFontSize(expected, first.w), "#3D2C20");
      label.setAlpha(0.75);
      ghost.add([bg, label]);
      ghost.setAlpha(0.85);
      this.orderHintObjects.push(ghost);
      this.layer.add(ghost);
      this.orderHintTweens.push(
        this.tweens.add({
          targets: ghost,
          x: slot.x,
          y: ORDER_SLOTS.y,
          duration: 900,
          delay: 180,
          repeat: -1,
          repeatDelay: 260,
          ease: "Sine.InOut",
        }),
      );
      this.orderHintTweens.push(
        this.tweens.add({ targets: ghost, alpha: { from: 0.85, to: 0.45 }, duration: 520, yoyo: true, repeat: -1, ease: "Sine.InOut" }),
      );
    }
    this.showTopIconHandHint("order-icon");
  }

  // ── Word-to-picture matching challenge ──────────────────────────────────
  private setupMatchChallenge(token: number, word: WordDef): void {
    const layer = this.layer;

    // Uppercase written word card with a tappable speaker icon for audio help.
    const card = this.add.container(MATCH_WORD.x, MATCH_WORD.y);
    const g = this.add.graphics();
    const labelText = upperWord(word.text);
    const fontSize = labelText.length >= 7 ? 64 : 72;
    const label = txt(this, 0, -2, labelText, fontSize, "#3D2C20");
    const cardW = Math.max(MATCH_WORD.minW, label.width + 196);
    label.setPosition(-38, -2);
    const speaker = this.add.image(cardW / 2 - 54, 0, "ui:speaker").setDisplaySize(64, 64);
    card.add([g, label, speaker]);
    layer.add(card);
    this.matchWordCard = card;
    this.matchWordBg = g;
    this.matchWordW = cardW;
    this.drawMatchWordCard(false);
    // No setSize(): hit shape stays centered on the card.
    card.setInteractive(new Phaser.Geom.Rectangle(-cardW / 2, -MATCH_WORD.h / 2, cardW, MATCH_WORD.h), Phaser.Geom.Rectangle.Contains);
    card.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.onMatchWordTap(token));
    card.setAlpha(0.35);
    this.tweens.add({ targets: card, alpha: 1, duration: 220, ease: "Sine.Out" });
    this.addHotspot({
      id: "match-word",
      x: MATCH_WORD.x - 38,
      y: MATCH_WORD.y,
      r: 90,
      meta: { wordId: word.id },
    });
    this.addHotspot({
      id: "match-speaker",
      x: MATCH_WORD.x + cardW / 2 - 54,
      y: MATCH_WORD.y,
      r: 44,
      meta: { wordId: word.id },
    });

    // Three picture choices from the island's full word pool, shuffled.
    const rng = createRng((Date.now() ^ (0x51ab3e2d + (this.index + 1) * 2654435761)) >>> 0);
    const choices = makeMatchChoices(word, ISLAND_WORDS[this.islandId], rng);
    this.matchOptions = choices.map((choice, idx) => {
      const pos = MATCH_CARD_POSITIONS[idx] ?? MATCH_CARD_POSITIONS[MATCH_CARD_POSITIONS.length - 1]!;
      const container = this.add.container(pos.x, pos.y);
      const bg = this.add.graphics();
      const image = this.add.image(0, -4, `wordimg:${choice.id}`).setDisplaySize(MATCH_CARD.image, MATCH_CARD.image);
      container.add([bg, image]);
      layer.add(container);
      const option: MatchChoiceVisual = {
        index: idx,
        word: choice,
        x: pos.x,
        y: pos.y,
        container,
        bg,
        image,
      };
      this.drawMatchCard(option, "idle");
      container.setInteractive(
        new Phaser.Geom.Rectangle(-MATCH_CARD.w / 2, -MATCH_CARD.h / 2, MATCH_CARD.w, MATCH_CARD.h),
        Phaser.Geom.Rectangle.Contains,
      );
      container.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.handleMatchChoice(idx, token));
      // Gentle alpha entrance keeps the hit shape full-size from frame 1 (alpha > 0
      // is required by Phaser's willRender check for input hit testing).
      container.setAlpha(0.05);
      this.tweens.add({ targets: container, alpha: 1, duration: 240, delay: idx * 70, ease: "Sine.Out" });
      this.addHotspot({
        id: `match-choice:${choice.id}`,
        x: pos.x,
        y: pos.y,
        r: 128,
        meta: { wordId: choice.id, index: idx },
      });
      return option;
    });

    if (!matchIntroPlayed.has(this.islandId)) {
      matchIntroPlayed.add(this.islandId);
      this.time.delayedCall(300, () => {
        if (!this.isCurrent(token) || this.completed) return;
        void gameState.audio.playVoice("ui:intro_kincskereso", { interrupt: true });
      });
    }
  }

  private drawMatchWordCard(highlighted: boolean): void {
    const g = this.matchWordBg;
    if (!g) return;
    const islandColor = Phaser.Display.Color.HexStringToColor(ISLAND_BY_ID[this.islandId].color).color;
    g.clear();
    drawCard(g, this.matchWordW, MATCH_WORD.h, {
      radius: 30,
      fill: 0xfffdf8,
      stroke: highlighted ? 0xffc93c : islandColor,
      strokeWidth: highlighted ? 9 : 6,
    });
  }

  private drawMatchCard(option: MatchChoiceVisual, state: "idle" | "correct" | "wrong"): void {
    const islandColor = Phaser.Display.Color.HexStringToColor(ISLAND_BY_ID[this.islandId].color).color;
    const stroke = state === "correct" ? 0xffc93c : state === "wrong" ? 0xf08a7a : 0xead4bb;
    option.bg.clear();
    drawCard(option.bg, MATCH_CARD.w, MATCH_CARD.h, {
      radius: MATCH_CARD.radius,
      fill: 0xfffdf8,
      stroke,
      strokeWidth: state === "correct" ? 8 : 6,
    });
    if (state === "correct") {
      option.bg.lineStyle(4, islandColor, 0.9);
      option.bg.strokeRoundedRect(
        -MATCH_CARD.w / 2 + 10,
        -MATCH_CARD.h / 2 + 10,
        MATCH_CARD.w - 20,
        MATCH_CARD.h - 20,
        MATCH_CARD.radius - 6,
      );
    }
  }

  private onMatchWordTap(token: number): void {
    if (!this.isCurrent(token) || this.mode !== "match" || this.completed || this.matchLocked) return;
    const word = this.currentWord;
    if (!word) return;
    this.wordHadHint = true;
    this.hintsShown += 1;
    this.stopMatchHintVisuals();
    gameState.audio.stopPhonemes(25);
    void gameState.audio.playVoice(wordNormalKey(word.id), { interrupt: true });
    if (this.matchWordCard) {
      this.tweens.add({ targets: this.matchWordCard, scaleX: 1.05, scaleY: 1.05, duration: 110, yoyo: true, ease: "Sine.InOut" });
    }
    this.syncSnapshot();
    this.scheduleHint(token);
  }

  private handleMatchChoice(idx: number, token: number): void {
    if (!this.isCurrent(token) || this.mode !== "match") return;
    const option = this.matchOptions[idx];
    if (!option) return;
    if (this.completed) {
      if (option.word.id === this.currentWord.id) {
        gameState.audio.playSfx(option.word.sfx, 0.8);
        if (!this.completionAudioBusy) void gameState.audio.playVoice(wordNormalKey(option.word.id), { interrupt: true });
        this.tweens.add({ targets: option.container, scaleX: 1.08, scaleY: 0.92, duration: 100, yoyo: true, ease: "Sine.InOut" });
      }
      return;
    }
    if (this.matchLocked) return;

    if (option.word.id === this.currentWord.id) {
      this.matchLocked = true;
      this.clearHintTimer();
      this.stopMatchHintVisuals();
      this.drawMatchCard(option, "correct");
      this.drawMatchWordCard(true);
      gameState.audio.playSfx("ui_correct", 0.8);
      this.mascot.cheer();
      this.tweens.add({ targets: option.container, scaleX: 1.09, scaleY: 0.92, duration: 110, yoyo: true, ease: "Sine.InOut" });
      this.awardChallenge(token);
      this.completeWord(token);
      return;
    }

    // Wrong picture: wiggle and say what the tapped picture is, then retry for full credit.
    this.matchLocked = true;
    this.matchWrongTries += 1;
    this.clearHintTimer();
    this.stopMatchHintVisuals();
    this.drawMatchCard(option, "wrong");
    void gameState.audio.playVoice(wordNormalKey(option.word.id), { interrupt: true });
    this.syncSnapshot();
    this.tweens.add({
      targets: option.container,
      angle: 6,
      duration: 55,
      yoyo: true,
      repeat: 2,
      ease: "Sine.InOut",
      onComplete: () => {
        if (!this.isCurrent(token)) return;
        option.container.setAngle(0);
        option.container.setScale(1);
        this.drawMatchCard(option, "idle");
        this.matchLocked = false;
        this.scheduleHint(token);
        if (this.matchWrongTries >= 2) this.showTopIconHandHint("match-speaker");
        this.syncSnapshot();
      },
    });
  }

  private stopMatchHintVisuals(): void {
    this.stopTopIconHandHint();
    for (const tw of this.matchHintTweens) tw.remove();
    this.matchHintTweens = [];
    if (this.matchHintG && this.matchHintG.active) this.matchHintG.destroy();
    this.matchHintG = null;
    this.matchHintActive = false;
    if (this.matchWordCard && this.matchWordCard.active) this.matchWordCard.setScale(1);
  }

  private buildMatchHintVisuals(): void {
    this.stopMatchHintVisuals();
    const correct = this.matchOptions.find((o) => o.word.id === this.currentWord.id);
    if (!correct) return;
    const islandColor = Phaser.Display.Color.HexStringToColor(ISLAND_BY_ID[this.islandId].color).color;
    const g = this.add.graphics();
    this.matchHintG = g;
    this.layer.add(g);
    g.lineStyle(6, islandColor, 1);
    g.strokeRoundedRect(
      correct.x - MATCH_CARD.w / 2 - 8,
      correct.y - MATCH_CARD.h / 2 - 8,
      MATCH_CARD.w + 16,
      MATCH_CARD.h + 16,
      MATCH_CARD.radius + 6,
    );
    g.lineStyle(3, 0xffc93c, 0.9);
    g.strokeRoundedRect(
      correct.x - MATCH_CARD.w / 2 - 16,
      correct.y - MATCH_CARD.h / 2 - 16,
      MATCH_CARD.w + 32,
      MATCH_CARD.h + 32,
      MATCH_CARD.radius + 10,
    );
    this.matchHintActive = true;
    this.matchHintTweens.push(
      this.tweens.add({ targets: g, alpha: { from: 0.3, to: 1 }, duration: 520, yoyo: true, repeat: -1, ease: "Sine.InOut" }),
    );
    if (this.matchWordCard) {
      this.matchHintTweens.push(
        this.tweens.add({
          targets: this.matchWordCard,
          scaleX: 1.03,
          scaleY: 1.03,
          duration: 520,
          yoyo: true,
          repeat: -1,
          ease: "Sine.InOut",
        }),
      );
    }
    this.showTopIconHandHint("match-speaker");
  }

  private stopTopIconHandHint(): void {
    this.topHintHand?.destroy();
    this.topHintHand = null;
    this.topHintTarget = null;
  }

  private showTopIconHandHint(target: "order-icon" | "match-speaker"): void {
    if (this.topHintHand && this.topHintTarget === target) return;
    this.stopTopIconHandHint();
    // Point at the edge of the tappable top icon rather than covering its artwork.
    const x = target === "order-icon" ? ORDER_ICON.x + 58 : MATCH_WORD.x + this.matchWordW / 2 - 54;
    const y = target === "order-icon" ? ORDER_ICON.y + 20 : MATCH_WORD.y + 6;
    this.topHintTarget = target;
    this.topHintHand = addTapHandHint(this, {
      x,
      y,
      depth: 65,
      scale: target === "order-icon" ? 0.72 : 0.7,
    });
  }

  private pointPipPosition(index: number): { x: number; y: number } {
    const gap = 30;
    const start = 1112 - ((ISLAND_POINTS_NEEDED - 1) * gap) / 2;
    return { x: start + index * gap, y: 62 };
  }

  private awardChallenge(token: number): void {
    if (token !== this.runToken || this.challengeAwarded) return;
    this.challengeAwarded = true;
    const word = this.currentWord;
    const prevPoints = this.points;
    const after = gameState.completeChallenge(this.islandId, word.id, {
      hinted: this.wordHadHint,
      awardPoint: this.currentChallenge.pointEarning,
    });
    if (!this.wordWasMetAtStart && !this.freshWords.includes(word.id)) this.freshWords.push(word.id);
    this.points = islandPoints(after, this.islandId);
    this.drawPointPips();
    if (this.points > prevPoints) {
      const islandColor = Phaser.Display.Color.HexStringToColor(ISLAND_BY_ID[this.islandId].color).color;
      const pip = this.pointPipPosition(Math.min(ISLAND_POINTS_NEEDED, this.points) - 1);
      burstStars(this, pip.x, pip.y, { count: 6, radius: 44, life: 480, scale: 0.5, colors: [islandColor, 0xffffff, 0xffe27a] });
    }
    this.syncSnapshot();
  }

  private setupLetter(token: number, idx: number): void {
    if (token !== this.runToken) return;
    this.clearHintTimer();
    this.cancelTraceLoad?.();
    this.cancelTraceLoad = null;
    this.letterIndex = idx;
    // Keep input locked until this letter's textures are mounted.
    this.letterLocked = true;
    this.tracing = false;
    this.strokeMoved = false;
    this.downPoint = null;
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
    this.strokeCum = cumulativeArc(this.strokePoints[0] ?? []);

    this.stopTraceTweens();
    if (this.traceLayer?.active) this.traceLayer.destroy(true);
    this.traceLayer = null;
    this.syncSnapshot();

    const slug = phonemeSlug(grapheme);
    const entries = [
      { key: `trace:${grapheme}:ghost`, url: `./assets/trace/${slug}_ghost.png` },
      ...glyph.strokes.map((_, i) => ({
        key: `trace:${grapheme}:s${i}`,
        url: `./assets/trace/${slug}_s${i}.png`,
      })),
    ];
    // Card frame and word strip are already drawn; trace PNGs arrive via prefetch.
    // No overlay placeholder mascot — keep the stage clean until glyphs mount.
    this.cancelTraceLoad = ensureImages(this, entries, () => {
      this.cancelTraceLoad = null;
      if (!this.isCurrent(token) || this.letterIndex !== idx) {
        return;
      }

      // Keep a small rolling window of recent letter texture groups (bounded memory, instant repeats).
      this.traceKeyGroups.push(entries.map((e) => e.key));
      while (this.traceKeyGroups.length > 4) {
        const oldGroup = this.traceKeyGroups.shift()!;
        for (const oldKey of oldGroup) {
          const stillUsed = this.traceKeyGroups.some((g) => g.includes(oldKey));
          if (!stillUsed && this.textures.exists(oldKey)) this.textures.remove(oldKey);
        }
      }

      const traceLayer = this.add.container(STAGE_LEFT, STAGE_TOP).setScale(TRACE_SCALE);
      this.traceLayer = traceLayer;
      this.layer.add(traceLayer);

      const ghost = this.add.image(TRACE_STAGE / 2, TRACE_STAGE / 2, `trace:${grapheme}:ghost`).setDisplaySize(TRACE_STAGE, TRACE_STAGE);
      const highlight = this.add.container(0, 0);
      // fillG holds the child's REAL drawn ink across all strokes of this letter
      // (never cleared per stroke; replaced only when the next letter builds its layer).
      const fillG = this.add.graphics();
      const markers = this.add.container(0, 0);
      traceLayer.add([ghost, fillG, highlight, markers]);
      this.highlightLayer = highlight;
      this.fillG = fillG;
      this.markersLayer = markers;
      traceLayer.setAlpha(0);
      this.tweens.add({ targets: traceLayer, alpha: 1, duration: 200, ease: "Sine.Out" });

      this.letterLocked = false;
      this.setupStroke(token);
      this.syncSnapshot();
      this.scheduleHint(token);
    }, () => {
      this.cancelTraceLoad = null;
      if (!this.isCurrent(token) || this.letterIndex !== idx) return;
      this.syncSnapshot();
    });

    // Prefetch the next letter's trace glyph in the background while the child traces this one.
    let nextGrapheme: string | null = null;
    if (idx + 1 < this.currentWord.graphemes.length) {
      nextGrapheme = this.currentWord.graphemes[idx + 1]!;
    } else if (this.index + 1 < this.challenges.length && this.challenges[this.index + 1]!.mode === "trace") {
      nextGrapheme = this.challenges[this.index + 1]!.word.graphemes[0] ?? null;
    }
    if (nextGrapheme) {
      const nextGlyph = TRACE_GLYPHS[nextGrapheme];
      if (nextGlyph) {
        const nextSlug = phonemeSlug(nextGrapheme);
        preloadInBackground(this.textures, [
          { key: `trace:${nextGrapheme}:ghost`, url: `./assets/trace/${nextSlug}_ghost.png` },
          ...nextGlyph.strokes.map((_, i) => ({ key: `trace:${nextGrapheme}:s${i}`, url: `./assets/trace/${nextSlug}_s${i}.png` })),
        ], { concurrency: 3 });
      }
    }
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
    this.startHalo = null;
    this.demoBead = null;
  }

  private stopTraceTweens(): void {
    this.clearHighlightAndMarkers();
  }

  private setupStroke(token: number, continueFinger?: { x: number; y: number }): void {
    if (token !== this.runToken || !this.glyph) return;
    this.clearHighlightAndMarkers();
    this.tracing = false;
    this.strokeMoved = false;
    this.downPoint = null;
    this.lastPointer = null;
    this.strokeProgress = 0;
    this.starPos = null;
    this.strokeCoverage = 0;
    this.lastCoverageDecile = -1;

    const grapheme = this.glyphKey;
    const points = this.strokePoints[this.strokeIndex];
    if (!points || points.length === 0) return;
    this.strokeCum = cumulativeArc(points);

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

    // Generous visible start halo showing where touching the stroke works.
    const halo = this.add.graphics();
    this.markersLayer?.add(halo);
    this.startHalo = halo;

    // Pulsing start star.
    const p0 = points[0]!;
    const start = this.add.image(p0[0], p0[1], "fx:star4").setScale(0.54).setAlpha(0.96);
    this.markersLayer?.add(start);
    this.startMarker = start;
    this.startTween = this.tweens.add({
      targets: start,
      scaleX: 0.66,
      scaleY: 0.66,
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

    if (continueFinger) {
      // Finger stayed down across a shared vertex: keep tracing the next
      // stroke immediately without requiring a lift/tap on its start star.
      this.tracing = true;
      this.strokeMoved = true;
      this.downPoint = { x: continueFinger.x, y: continueFinger.y };
      this.lastPointer = { x: continueFinger.x, y: continueFinger.y };
      this.stopDemoTween();
      this.startMarker?.setVisible(false);
      this.startHalo?.setVisible(false);
      this.setStar(p0[0], p0[1], true);
      if (this.highlightImg) this.highlightImg.setAlpha(0.76);
    }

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
    if (this.startHalo) {
      const r = this.startTouchRadius();
      this.startHalo.clear();
      this.startHalo.fillStyle(0xffc93c, 0.12);
      this.startHalo.fillCircle(0, 0, r);
      this.startHalo.lineStyle(3, 0xffc93c, 0.42);
      this.startHalo.strokeCircle(0, 0, r);
      this.startHalo.setPosition(startPt.x, startPt.y).setVisible(true);
    }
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
    return pointAtSample(pts, progress);
  }

  /** Arc length (data px) along the current stroke at a fractional sample index. */
  private arcAtSample(progress: number): number {
    return sampleArc(this.strokeCum, progress);
  }

  /** Total arc length (data px) of the current stroke. */
  private strokeTotalArc(): number {
    return this.strokeCum.length > 0 ? this.strokeCum[this.strokeCum.length - 1]! : 0;
  }

  /** Remaining forward arc from the frontier to the end of the stroke. */
  private strokeRemainingArc(): number {
    return Math.max(0, this.strokeTotalArc() - this.arcAtSample(this.strokeProgress));
  }

  /** Forgiving end zone with a floor for short accent strokes. */
  private strokeFinishGrace(): number {
    return traceFinishGrace(this.strokeTotalArc(), this.glyph?.strokeWidth ?? 30);
  }

  /**
   * Start touch radius around the pulsing star/halo. Normal strokes get a
   * generous target; single-point accent dots get a smaller capped radius so
   * twin dots (Ö/Ü) never overlap.
   */
  private startTouchRadius(): number {
    const sw = this.glyph?.strokeWidth ?? 30;
    const singlePoint = this.strokePoints[this.strokeIndex]?.length === 1;
    return traceStartTouchRadius(sw, singlePoint);
  }

  // ── Pointer tracing (strict: start at star, follow forward) ──────────────
  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.completed) return;
    if (this.mode === "match") return;
    if (this.mode === "order") {
      this.onOrderPointerDown(pointer);
      return;
    }
    if (this.letterLocked || !this.glyph || !this.traceLayer || this.tracing) return;
    const pts = this.strokePoints[this.strokeIndex];
    if (!pts || pts.length === 0) return;
    const lx = (pointer.x - STAGE_LEFT) / TRACE_SCALE;
    const ly = (pointer.y - STAGE_TOP) / TRACE_SCALE;
    const frontier = this.frontierPoint(pts, this.strokeProgress);
    // Every stroke must begin inside the pulsing star's generous halo (the
    // stroke's start, or the resumable frontier after lifting the finger).
    if (Math.hypot(lx - frontier.x, ly - frontier.y) > this.startTouchRadius()) return;

    if (this.hintTimer) {
      this.clearHintTimer();
      this.hintEpoch += 1;
    }
    const token = this.runToken;
    this.stopDemoTween();
    this.startMarker?.setVisible(false);
    this.startHalo?.setVisible(false);
    if (this.highlightImg) this.highlightImg.setAlpha(0.76);

    // Single-point strokes (the dots on Ö/Ü) are traced by touching the dot.
    // Taps never auto-chain into the next dot.
    if (pts.length === 1) {
      this.setStar(frontier.x, frontier.y, true);
      this.completeStroke(token, { stillDown: false });
      this.syncSnapshot();
      return;
    }

    this.tracing = true;
    this.strokeMoved = false;
    this.downPoint = { x: lx, y: ly };
    this.lastPointer = { x: lx, y: ly };
    // The guiding star sits on the required start point; no ink yet.
    this.setStar(frontier.x, frontier.y, true);
    this.syncSnapshot();
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.mode === "match") return;
    if (this.mode === "order") {
      this.onOrderPointerMove(pointer);
      return;
    }
    if (!this.tracing || this.letterLocked || this.completed) return;
    if (!pointer.isDown) return;
    const lx = (pointer.x - STAGE_LEFT) / TRACE_SCALE;
    const ly = (pointer.y - STAGE_TOP) / TRACE_SCALE;
    const last = this.lastPointer ?? { x: lx, y: ly };
    const dx = lx - last.x;
    const dy = ly - last.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.35) return;

    if (!this.strokeMoved) {
      const down = this.downPoint ?? last;
      if (!hasMinDragTravel(down.x, down.y, lx, ly, false)) {
        // Stationary tap / tiny jitter near the star: draw no ink.
        this.lastPointer = { x: lx, y: ly };
        return;
      }
      this.strokeMoved = true;
    }

    const token = this.runToken;
    const steps = Math.max(1, Math.ceil(dist / POINTER_STEP_PX));
    for (let i = 1; i <= steps; i += 1) {
      const px = last.x + (dx * i) / steps;
      const py = last.y + (dy * i) / steps;
      this.traceMoveAt(px, py, token);
      if (!this.tracing || this.letterLocked) break;
    }
    this.lastPointer = { x: lx, y: ly };
    if (this.tracing) this.syncSnapshot();
  }

  private onPointerUp(_pointer: Phaser.Input.Pointer): void {
    if (this.mode === "match") return;
    if (this.mode === "order") {
      this.onOrderPointerUp(_pointer);
      return;
    }
    if (!this.tracing) return;
    this.tracing = false;
    this.strokeMoved = false;
    this.downPoint = null;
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
   * Advance forward tracing one interpolated finger position at a time. Ink
   * only grows as a forward prefix of the stroke: the finger must be inside
   * the forgiving corridor and move forward along the path within a bounded
   * arc lookahead (no backward progress, no teleporting across loops), while
   * briefly drifting off the line never deadlocks catch-up. The small star
   * follows the finger's valid forward projection; otherwise it waits at the
   * last frontier point.
   */
  private traceMoveAt(x: number, y: number, token: number): void {
    if (token !== this.runToken || !this.glyph || !this.tracing || !this.strokeMoved) return;
    const pts = this.strokePoints[this.strokeIndex];
    const g = this.fillG;
    if (!pts || !g) return;
    const n = pts.length;
    if (n <= 1) return;

    const advance = computeTraceAdvance(pts, this.strokeCum, x, y, this.strokeProgress, this.glyph.strokeWidth);
    if (!advance) return; // off corridor, stationary or backwards: the star waits

    this.lastPointer = { x, y };
    const prevProgress = this.strokeProgress;
    this.strokeProgress = advance.sampleIndex;
    this.setStar(advance.x, advance.y, true);

    // Draw the child's own ink along the traced path segment (subdivided along the
    // polyline so fast moves follow curves rather than cutting straight chords).
    if (this.strokeProgress > prevProgress) {
      const sw = this.glyph.strokeWidth;
      const r = sw * 0.5;
      g.lineStyle(sw, INK, 1);
      g.fillStyle(INK, 1);
      const span = this.strokeProgress - prevProgress;
      const steps = Math.max(1, Math.ceil(span / 0.5));
      let prev = pointAtSample(pts, prevProgress);
      for (let k = 1; k <= steps; k += 1) {
        const p = pointAtSample(pts, prevProgress + (span * k) / steps);
        g.lineBetween(prev.x, prev.y, p.x, p.y);
        g.fillCircle(p.x, p.y, r);
        prev = p;
      }
    }
    this.strokeCoverage = Math.min(1, this.strokeProgress / (n - 1));
    const decile = Math.floor(this.strokeCoverage * 10);
    if (decile !== this.lastCoverageDecile) {
      this.lastCoverageDecile = decile;
      this.syncSnapshot();
    }
    if (this.strokeRemainingArc() <= this.strokeFinishGrace()) {
      this.completeStroke(token, { stillDown: true, x, y });
    }
  }

  private completeStroke(token: number, opts: { stillDown?: boolean; x?: number; y?: number } = {}): void {
    if (token !== this.runToken || this.letterLocked || !this.glyph) return;
    const finger = opts.x !== undefined && opts.y !== undefined ? { x: opts.x, y: opts.y } : this.lastPointer;
    const finishedIdx = this.strokeIndex;
    const pts = this.strokePoints[finishedIdx];
    // Bridge ONLY the tiny remaining tip (<= strokeFinishGrace px) and keep the
    // child's real ink intact — never repaint a pre-rendered font stroke PNG.
    const g = this.fillG;
    if (g && pts && pts.length > 0) {
      const sw = this.glyph.strokeWidth;
      const r = sw * 0.5;
      g.lineStyle(sw, INK, 1);
      g.fillStyle(INK, 1);
      if (pts.length === 1) {
        g.fillCircle(pts[0]![0], pts[0]![1], r);
      } else {
        const cur = pointAtSample(pts, this.strokeProgress);
        const [ex, ey] = pts[pts.length - 1]!;
        g.lineBetween(cur.x, cur.y, ex, ey);
        g.fillCircle(ex, ey, r);
      }
    }
    this.tracing = false;
    this.strokeMoved = false;
    this.downPoint = null;
    this.lastPointer = null;
    this.strokeProgress = 0;
    this.clearHighlightAndMarkers();
    gameState.audio.playSfx("ui_button", 0.55);
    if (pts && pts.length > 0) sparkleAt(this, STAGE_LEFT + pts[0]![0] * TRACE_SCALE, STAGE_TOP + pts[0]![1] * TRACE_SCALE, 0xffe27a);

    this.strokeIndex = finishedIdx + 1;
    this.strokeCoverage = 1;
    if (this.strokeIndex >= this.strokePoints.length) {
      this.letterComplete(token);
      return;
    }
    const nextPts = this.strokePoints[this.strokeIndex];
    if (opts.stillDown === true && finger && canChainStrokes(pts, nextPts)) {
      // Finger stayed down across a shared vertex (e.g. A's two legs, V, Z):
      // continue directly into the next stroke without lifting or re-tapping.
      this.setupStroke(token, finger);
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
    const isLastLetter = this.letterIndex >= this.currentWord.graphemes.length - 1;
    if (isLastLetter) this.awardChallenge(token);
    else this.syncSnapshot();

    void (async () => {
      // The letter's pure sound plays ONLY now that tracing is complete.
      await gameState.audio.playPhonemeFull(grapheme, { interrupt: true });
      if (!this.isCurrent(token)) return;
      await this.wait(190);
      if (!this.isCurrent(token)) return;
      const next = this.letterIndex + 1;
      if (next >= this.currentWord.graphemes.length) {
        this.completeWord(token);
        return;
      }
      this.setupLetter(token, next);
    })();
  }

  // ── Whole word complete → syllables sing, object appears over last letter ──
  private completeWord(token: number): void {
    if (this.completed || token !== this.runToken) return;
    this.completed = true;
    this.completionAudioBusy = true;
    this.letterLocked = true;
    this.orderLocked = true;
    this.matchLocked = true;
    this.orderDragging = null;
    this.tracing = false;
    this.clearHintTimer();
    this.stopTraceTweens();
    this.stopOrderHintVisuals();
    this.stopMatchHintVisuals();
    this.fillG?.clear();
    this.syncSnapshot();
    void this.runWordCompletion(token);
  }

  private async runWordCompletion(token: number): Promise<void> {
    if (this.mode === "trace") await this.runTraceWordCompletion(token);
    else if (this.mode === "order") await this.runOrderWordCompletion(token);
    else await this.runMatchWordCompletion(token);
  }

  private async runTraceWordCompletion(token: number): Promise<void> {
    const isCurrent = (): boolean => this.isCurrent(token);
    const word = this.currentWord;

    // 1) Syllables are celebrated with one gentle marimba note each and a small
    // vertical lift; horizontal letter spacing stays uniform (never squeezed).
    const sylGroups: number[][] = [];
    let cursor = 0;
    for (const group of word.syllableGraphemes) {
      sylGroups.push(Array.from({ length: group.length }, (_, k) => cursor + k));
      cursor += group.length;
    }
    const gap = TRACE_WORD_GAP;
    const totalW = this.slots.reduce((n, slot) => n + slot.w, 0) + gap * Math.max(0, this.slots.length - 1);
    let x = 640 - totalW / 2;
    const targets: Array<{ slot: WordSlot; x: number }> = [];
    for (const slot of this.slots) {
      const targetX = x + slot.w / 2;
      targets.push({ slot, x: targetX });
      slot.x = targetX;
      slot.container.setPosition(targetX, WORD_Y);
      x += slot.w + gap;
    }
    this.syncSnapshot();
    sylGroups.forEach((grp, si) => {
      this.time.delayedCall(si * 170, () => {
        if (!this.scene.isActive()) return;
        gameState.audio.playMarimbaNote(si);
        for (const slotIdx of grp) {
          const t = targets.find((q) => q.slot.index === slotIdx)!;
          this.tweens.add({ targets: t.slot.container, y: WORD_Y - 8, duration: 230, ease: "Back.Out" });
        }
      });
    });
    await this.wait(sylGroups.length * 170 + 360);
    if (!isCurrent()) return;

    // 2) Stretched blend plays while the last traced letter stays visible.
    await gameState.audio.playVoice(wordSlowKey(word.id), { interrupt: true });
    if (!isCurrent()) return;

    // 3) Crisp word → the living object pops in OVER the last traced letter.
    gameState.audio.playSfx("ui_pop", 0.7);
    const normalPromise = gameState.audio.playVoice(wordNormalKey(word.id), { interrupt: false });
    // Fade the traced letter inside the card so the object sits cleanly in its place.
    if (this.traceLayer) {
      this.tweens.add({ targets: this.traceLayer, alpha: 0, duration: 260, ease: "Sine.Out" });
    }
    await this.wait(70);
    if (!isCurrent()) return;

    gameState.audio.playSfx("ui_hatch");
    this.celebrateWordReveal();
    burstStars(this, OBJECT_REVEAL.x, OBJECT_REVEAL.y, { count: 20, radius: 190, life: 760, scale: 0.9 });

    const actor = new ObjectActor(this, OBJECT_REVEAL.x, OBJECT_REVEAL.y, word, OBJECT_REVEAL.scale);
    this.layer.add(actor);
    await actor.hatchPop(0);
    if (!isCurrent()) return;
    actor.cheer();
    showWordBadge(this, WORD_BADGE_POS.x, WORD_BADGE_POS.y, word.text, { color: 0xfffdf8, durationMs: 1900, fontSize: 52 });
    actor.setInteractive(new Phaser.Geom.Circle(0, 0, 124), Phaser.Geom.Circle.Contains);
    actor.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      if (!actor.active) return;
      actor.react();
      gameState.audio.playSfx(word.sfx);
      if (!this.completionAudioBusy) void gameState.audio.playVoice(wordNormalKey(word.id));
      showWordBadge(this, WORD_BADGE_POS.x, WORD_BADGE_POS.y, word.text, { color: 0xfffdf8, durationMs: 1200, fontSize: 52 });
    });
    this.addHotspot({ id: "object-hatched", x: OBJECT_REVEAL.x, y: OBJECT_REVEAL.y, meta: { wordId: word.id }, r: 124 });

    await normalPromise;
    if (!isCurrent()) return;
    this.completionAudioBusy = false;
    await this.finishPhraseAndPrompt(token, isCurrent);
  }

  private async runOrderWordCompletion(token: number): Promise<void> {
    const isCurrent = (): boolean => this.isCurrent(token);
    const word = this.currentWord;

    // 1) Bottom slots hug into syllable groups with one marimba note per syllable.
    const waitMs = this.hugOrderSlots(token);
    await this.wait(waitMs);
    if (!isCurrent()) return;

    // 2) Stretched blend.
    await gameState.audio.playVoice(wordSlowKey(word.id), { interrupt: true });
    if (!isCurrent()) return;

    // 3) Crisp word → the already-visible object sticker comes alive in place.
    gameState.audio.playSfx("ui_pop", 0.7);
    const normalPromise = gameState.audio.playVoice(wordNormalKey(word.id), { interrupt: false });
    await this.wait(70);
    if (!isCurrent()) return;

    gameState.audio.playSfx("ui_hatch");
    this.celebrateWordReveal();
    burstStars(this, ORDER_ICON.x, ORDER_ICON.y, { count: 20, radius: 150, life: 760, scale: 0.9 });
    const icon = this.orderIcon;
    if (icon) {
      this.tweens.add({ targets: icon, scaleX: 1.13, scaleY: 0.88, duration: 140, yoyo: true, ease: "Sine.InOut" });
      this.tweens.add({ targets: icon, angle: { from: -4, to: 4 }, duration: 120, yoyo: true, repeat: 3, ease: "Sine.InOut", onComplete: () => icon.setAngle(0) });
    }
    this.addHotspot({ id: "object-hatched", x: ORDER_ICON.x, y: ORDER_ICON.y, meta: { wordId: word.id }, r: 88 });

    await normalPromise;
    if (!isCurrent()) return;
    this.completionAudioBusy = false;
    await this.finishPhraseAndPrompt(token, isCurrent);
  }

  private async runMatchWordCompletion(token: number): Promise<void> {
    const isCurrent = (): boolean => this.isCurrent(token);
    const word = this.currentWord;
    const chosen = this.matchOptions.find((o) => o.word.id === word.id);
    const others = this.matchOptions.filter((o) => o.word.id !== word.id);
    for (const option of others) {
      this.tweens.add({ targets: option.container, alpha: 0.28, scaleX: 0.94, scaleY: 0.94, duration: 260, ease: "Sine.Out" });
    }
    if (chosen) {
      this.drawMatchCard(chosen, "correct");
      this.drawMatchWordCard(true);
    }

    // Stretched blend → crisp word, with the chosen picture cheering in place.
    await gameState.audio.playVoice(wordSlowKey(word.id), { interrupt: true });
    if (!isCurrent()) return;

    gameState.audio.playSfx("ui_pop", 0.7);
    const normalPromise = gameState.audio.playVoice(wordNormalKey(word.id), { interrupt: false });
    await this.wait(70);
    if (!isCurrent()) return;

    gameState.audio.playSfx("ui_hatch");
    this.celebrateWordReveal();
    if (chosen) {
      burstStars(this, chosen.x, chosen.y, { count: 20, radius: 150, life: 760, scale: 0.9 });
      this.tweens.add({ targets: chosen.container, scaleX: 1.13, scaleY: 0.88, duration: 140, yoyo: true, ease: "Sine.InOut" });
      this.tweens.add({
        targets: chosen.container,
        angle: { from: -3, to: 3 },
        duration: 120,
        yoyo: true,
        repeat: 3,
        ease: "Sine.InOut",
        onComplete: () => chosen.container.setAngle(0),
      });
      if (this.matchWordCard) {
        this.tweens.add({ targets: this.matchWordCard, scaleX: 1.04, scaleY: 1.04, duration: 140, yoyo: true, ease: "Sine.InOut" });
      }
      this.addHotspot({ id: "object-hatched", x: chosen.x, y: chosen.y, meta: { wordId: word.id }, r: 100 });
    }

    await normalPromise;
    if (!isCurrent()) return;
    this.completionAudioBusy = false;
    await this.finishPhraseAndPrompt(token, isCurrent);
  }

  private stopFireworks(): void {
    this.fireworksCleanup?.();
    this.fireworksCleanup = null;
  }

  /** Word reveal celebration: colorful firework shells + one soft sparkle SFX. */
  private celebrateWordReveal(): void {
    this.stopFireworks();
    this.fireworksPlayed += 1;
    gameState.audio.playSfx("ui_sparkle", 0.65);
    this.fireworksCleanup = fireworksShow(this);
    this.syncSnapshot();
  }

  private async finishPhraseAndPrompt(token: number, isCurrent: () => boolean): Promise<void> {
    const word = this.currentWord;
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
    if (!this.isCurrent(token) || !this.completed) return;
    this.clearTimers();
    if (this.index >= this.challenges.length - 1) this.finishRound();
    else this.setupChallenge(this.index + 1);
  }

  private finishRound(): void {
    this.runToken += 1;
    gameState.completeRound();
    gameState.audio.stopVoice(20);
    const milestone = this.roundStartPoints < ISLAND_POINTS_NEEDED && this.points >= ISLAND_POINTS_NEEDED;
    if (milestone) {
      // Reaching the 5-point goal goes straight to the islands map: the newly
      // unlocked next island celebrates there and every map button stays active.
      const nextIslandId = ISLANDS[(ISLAND_BY_ID[this.islandId]?.index ?? 0) + 1]?.id ?? this.islandId;
      startSceneWarm(this, "Map", { celebrateIslandId: nextIslandId, completedIslandId: this.islandId });
      return;
    }
    startSceneWarm(this, "Island", {
      islandId: this.islandId,
      roundDone: { activity: "island-game", freshWords: [...this.freshWords], milestone },
    });
  }

  private exitToIsland(): void {
    this.runToken += 1;
    this.stopFireworks();
    gameState.audio.stopVoice(20);
    gameState.audio.stopPhonemes(20);
    if (isIslandBarren(islandPoints(gameState.progress, this.islandId))) {
      // Still barren (no completed point-games yet): return to the map, not an empty hub.
      startSceneWarm(this, "Map");
      return;
    }
    startSceneWarm(this, "Island", { islandId: this.islandId, freshWords: [...this.freshWords] });
  }

  // ── Gentle hints (silent demo only — NEVER plays the letter sound early) ─
  private scheduleHint(token: number): void {
    this.clearHintTimer();
    if (this.completed || this.letterLocked || this.orderLocked || this.matchLocked) return;
    this.hintTimer = this.time.delayedCall(TIMING.varazsHintMs, () => {
      if (
        token !== this.runToken ||
        this.completed ||
        this.letterLocked ||
        this.orderLocked ||
        this.matchLocked ||
        !this.scene.isActive()
      ) {
        return;
      }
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
    if (this.completed || this.letterLocked || !this.isCurrent(token)) return;
    if (this.mode === "match") {
      if (this.matchLocked) return;
      this.hintEpoch += 1;
      this.wordHadHint = true;
      this.hintsShown += 1;
      this.buildMatchHintVisuals();
      this.syncSnapshot();
      this.scheduleHint(token);
      return;
    }
    if (this.mode === "order") {
      if (this.orderLocked || this.orderDragging) return;
      this.hintEpoch += 1;
      this.wordHadHint = true;
      this.hintsShown += 1;
      this.buildOrderHintVisuals();
      this.syncSnapshot();
      this.scheduleHint(token);
      return;
    }
    if (this.tracing || !this.glyph) return;
    this.hintEpoch += 1;
    this.wordHadHint = true;
    this.hintsShown += 1;
    this.syncSnapshot();
    // Silent only: intensify the stroke highlight and restart the demo from
    // the frontier. Szikra stays put and no letter audio plays early.
    this.startDemo();
    if (this.highlightImg) this.highlightImg.setAlpha(0.78);
    this.scheduleHint(token);
  }

  private syncSnapshot(): void {
    const trayTiles =
      this.mode === "order"
        ? this.trayOrder
            .map((id) => this.getOrderTile(id))
            .filter((t): t is OrderTileVisual => t !== null)
            .map((t) => ({
              id: t.id,
              value: t.value,
              x: Math.round(t.x * 10) / 10,
              y: Math.round(t.y * 10) / 10,
              w: t.w,
              h: t.h,
              state: t.state,
            }))
        : [];
    const orderSlots =
      this.mode === "order"
        ? this.orderSlots.map((s) => ({
            index: s.index,
            grapheme: s.grapheme,
            x: Math.round(s.x * 10) / 10,
            y: ORDER_SLOTS.y,
            w: s.w,
            filled: s.filled,
          }))
        : [];
    const placedGraphemes = this.mode === "order" ? this.orderSlots.filter((s) => s.filled).map((s) => s.grapheme) : [];
    const traceSlots =
      this.mode === "trace"
        ? this.slots.map((s) => ({
            index: s.index,
            grapheme: s.grapheme,
            x: Math.round(s.x * 10) / 10,
            w: s.w,
            filled: s.filled,
          }))
        : [];
    gameState.setSnapshot("IslandGame", {
      islandId: this.islandId,
      mode: this.mode,
      roundIds: this.challenges.map((c) => c.word.id),
      roundModes: this.challenges.map((c) => c.mode),
      index: this.index,
      roundLength: this.roundLength,
      wordId: this.currentWord?.id ?? null,
      text: this.currentWord?.text ?? null,
      graphemes: this.currentWord?.graphemes ?? [],
      syllables: this.currentWord?.syllables ?? [],
      completedLetters: this.filledCount,
      points: this.points,
      targetPoints: ISLAND_POINTS_NEEDED,
      roundStartPoints: this.roundStartPoints,
      practiceRound: this.roundStartPoints >= ISLAND_POINTS_NEEDED,
      completed: this.completed,
      hinted: this.wordHadHint,
      hintsShown: this.hintsShown,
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
      orderLocked: this.orderLocked,
      orderWrongTries: this.orderWrongTries,
      draggingTileId: this.orderDragging?.tile.id ?? null,
      nextGrapheme: this.mode === "order" ? (this.currentWord?.graphemes[this.filledCount] ?? null) : null,
      traceSlots,
      trayTiles,
      orderSlots,
      placedGraphemes,
      orderIcon: this.mode === "order" ? { x: ORDER_ICON.x, y: ORDER_ICON.y } : null,
      trayBounds: { x: ORDER_TRAY.x, y: ORDER_TRAY.y, w: ORDER_TRAY.w, h: ORDER_TRAY.h },
      slotBounds: { x: ORDER_SLOTS.x, y: ORDER_SLOTS.y, w: ORDER_SLOTS.w, h: ORDER_SLOTS.h },
      matchChoices:
        this.mode === "match"
          ? this.matchOptions.map((o) => ({ id: o.word.id, wordId: o.word.id, x: o.x, y: o.y }))
          : [],
      matchWord:
        this.mode === "match" ? { x: MATCH_WORD.x, y: MATCH_WORD.y, w: this.matchWordW } : null,
      matchLocked: this.mode === "match" ? this.matchLocked : false,
      matchWrongTries: this.mode === "match" ? this.matchWrongTries : 0,
      matchHintActive: this.mode === "match" ? this.matchHintActive : false,
      topHintTarget: this.topHintTarget,
      topHintHandActive: this.topHintHand?.active === true,
      fireworksPlayed: this.fireworksPlayed,
      mascot: { x: Math.round(this.mascot.x), y: Math.round(this.mascot.y) },
      freshWords: [...this.freshWords],
    });
  }
}

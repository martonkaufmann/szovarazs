import Phaser from "phaser";
import { gameState } from "../GameContext.ts";
import { ISLAND_BY_ID, type IslandId } from "../../data/islands.ts";
import { ISLAND_WORDS, type WordDef } from "../../data/words.ts";
import { PHONEME_CLIPS, wordNormalKey, wordPhraseKey, wordSlowKey } from "../../data/clipScript.ts";
import { buildVarazsszoRound, wordProgress } from "../../logic/progress.ts";
import { createRng } from "../../logic/rng.ts";
import { ObjectActor } from "../actors/ObjectActor.ts";
import { MagicPod } from "../actors/MagicPod.ts";
import { Mascot } from "../actors/Mascot.ts";
import { burstStars, sparkleAt } from "../fx.ts";
import { TIMING } from "../timing.ts";
import { addIconButton, hotspot, setPageBackdrop, showWordBadge, txt } from "../ui.ts";
import { buildActivityBackdrop, drawRoundDots } from "./ActivityShared.ts";

interface TileObj {
  index: number;
  grapheme: string;
  w: number;
  x: number;
  y: number;
  lit: boolean;
  container: Phaser.GameObjects.Container;
  glow: Phaser.GameObjects.Graphics;
}

interface PointerState {
  x: number;
  y: number;
  maxX: number;
  moved: boolean;
  tileIndex: number | null;
  sweepArmed: boolean;
}

const ROW_Y = 548;
const TILE_H = 128;
/** Magic reading rail sits safely BELOW the letters so the finger never covers them. */
const RAIL_Y = 660;
const RAIL_H = 56;
const POD_POS = { x: 640, y: 226 };

function tileWidth(grapheme: string): number {
  if (grapheme.length >= 3) return 172;
  if (grapheme.length === 2) return 138;
  return 104;
}

/** Varázsszó — sound fusion: sweep or tap letters, hatch the word, wake the object. */
export class VarazsszoScene extends Phaser.Scene {
  private islandId: IslandId = "otthon";
  private round: WordDef[] = [];
  private index = 0;
  private currentWord!: WordDef;
  private wordWasMetAtStart = false;
  private roundRecorded = new Set<number>();
  private freshWords: string[] = [];

  private tiles: TileObj[] = [];
  private syllableGroups: number[][] = [];
  private step = 0;
  private completed = false;
  private wordHadHint = false;
  private hintsShown = 0;
  private runToken = 0;

  private layer!: Phaser.GameObjects.Container;
  private mascot!: Mascot;
  private dotsG!: Phaser.GameObjects.Graphics;
  private pod: MagicPod | null = null;
  private pointerDown: PointerState | null = null;

  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private advanceTimer: Phaser.Time.TimerEvent | null = null;
  private nextArrow: Phaser.GameObjects.Container | null = null;

  private railLeft = 0;
  private railRight = 0;
  private railFxG: Phaser.GameObjects.Graphics | null = null;
  private railMarker: Phaser.GameObjects.Image | null = null;
  private railHintBead: Phaser.GameObjects.Image | null = null;
  private railHintTween: Phaser.Tweens.Tween | null = null;

  private tapToken = -1;
  private tapItems: string[] = [];
  private tapDrain: Promise<void> | null = null;
  private hintEpoch = 0;

  constructor() {
    super({ key: "Varazsszo" });
  }

  init(data: { islandId?: IslandId }): void {
    this.islandId = data.islandId ?? "otthon";
  }

  create(): void {
    const island = ISLAND_BY_ID[this.islandId];
    const islandColor = Phaser.Display.Color.HexStringToColor(island.color).color;
    gameState.sceneContext = { key: "Varazsszo", data: { islandId: this.islandId } };
    gameState.audio.setMusic(this.islandId);

    // Round of up to 3 words: next unseen words first, then adaptive review.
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

    // Warm phoneme + word clips for fast, instant sweep crossfades.
    gameState.audio.preload([
      ...PHONEME_CLIPS.map((c) => c.key),
      ...this.round.flatMap((w) => [wordSlowKey(w.id), wordNormalKey(w.id), wordPhraseKey(w.id)]),
    ]);

    this.mascot = new Mascot(this, 170, 132, 0.4);
    this.mascot.setDepth(50);

    this.layer = this.add.container(0, 0);

    this.input.on(Phaser.Input.Events.POINTER_DOWN, this.onPointerDown, this);
    this.input.on(Phaser.Input.Events.POINTER_MOVE, this.onPointerMove, this);
    this.input.on(Phaser.Input.Events.POINTER_UP, this.onPointerUp, this);
    this.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.onPointerUp, this);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.runToken += 1;
      this.clearTimers();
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
    void islandColor;
  }

  // ── Word setup ───────────────────────────────────────────────────────────
  private setupWord(index: number): void {
    const token = ++this.runToken;
    this.hintEpoch += 1;
    this.clearTimers();
    gameState.audio.stopVoice(25);
    gameState.audio.stopPhonemes(25);
    this.tapToken = -1;
    this.tapItems = [];
    this.tapDrain = null;

    this.clearWordHotspots();
    if (this.railHintTween) {
      this.railHintTween.stop();
      this.railHintTween = null;
    }
    if (this.nextArrow) {
      this.tweens.killTweensOf(this.nextArrow);
      this.nextArrow.destroy(true);
      this.nextArrow = null;
    }
    if (this.layer) this.layer.destroy(true);
    this.layer = this.add.container(0, 0);
    this.pod = null;
    this.pointerDown = null;
    this.railFxG = null;
    this.railMarker = null;
    this.railHintBead = null;
    this.railHintTween = null;
    this.panelResetState();

    this.index = index;
    const word = this.round[index]!;
    this.currentWord = word;
    this.wordWasMetAtStart = wordProgress(gameState.progress, word.id).met;
    this.step = 0;
    this.completed = false;
    this.wordHadHint = false;
    this.hintsShown = 0;
    this.tiles = [];

    const island = ISLAND_BY_ID[this.islandId];
    drawRoundDots(this.dotsG, 640, 56, this.round.length, index, Phaser.Display.Color.HexStringToColor(island.color).color);

    // Pod (fully closed & opaque — no silhouette hints).
    this.pod = new MagicPod(this, POD_POS.x, POD_POS.y, 0.6);
    this.layer.add(this.pod);
    const podZone = this.add.zone(POD_POS.x, POD_POS.y, 190, 190).setInteractive({ useHandCursor: true });
    podZone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      if (!this.completed) this.showHint(token);
    });
    this.layer.add(podZone);
    hotspot(this, { id: "pod", x: POD_POS.x, y: POD_POS.y, r: 96, meta: { wordId: word.id } });

    // Precompute syllable groups from explicit data.
    let cursor = 0;
    this.syllableGroups = word.syllableGraphemes.map((group) => {
      const indices = group.map((_, j) => cursor + j);
      cursor += group.length;
      return indices;
    });

    // Tiles layout
    const widths = word.graphemes.map(tileWidth);
    const gap = 16;
    const totalW = widths.reduce((a, b) => a + b, 0) + gap * (widths.length - 1);
    let x = 640 - totalW / 2;
    word.graphemes.forEach((grapheme, i) => {
      const w = widths[i]!;
      const cx = x + w / 2;
      const tile = this.createTile(i, grapheme, w, cx, ROW_Y);
      this.tiles.push(tile);
      this.layer.add(tile.container);
      hotspot(this, {
        id: `tile:${i}`,
        x: cx,
        y: ROW_Y,
        r: Math.min(w / 2 + 8, 72),
        meta: { grapheme, index: i },
      });
      x += w + gap;
    });

    this.createRail(word);
    this.syncSnapshot();
    this.scheduleHint(token);
  }

  /**
   * Magic reading rail: a wide pill-shaped track BELOW the tiles. The child
   * drags a sparkle-wand along it (or uses the optional tap-step on tiles);
   * a golden beam connects the finger position on the rail to the current
   * letter above, so the letters are never covered by the hand.
   */
  private createRail(word: WordDef): void {
    const firstLeft = this.tiles[0]!.x - this.tiles[0]!.w / 2;
    const lastRight = this.tiles[this.tiles.length - 1]!.x + this.tiles[this.tiles.length - 1]!.w / 2;
    this.railLeft = firstLeft - 44;
    this.railRight = lastRight + 44;
    const left = this.railLeft;
    const right = this.railRight;
    const w = right - left;
    const color = Phaser.Display.Color.HexStringToColor(word.color).color;

    const g = this.add.graphics();
    // soft shadow + pill
    g.fillStyle(0x4a3728, 0.13);
    g.fillRoundedRect(left + 3, RAIL_Y - RAIL_H / 2 + 7, w, RAIL_H, RAIL_H / 2);
    g.fillStyle(0xfffdf8, 0.97);
    g.fillRoundedRect(left, RAIL_Y - RAIL_H / 2, w, RAIL_H, RAIL_H / 2);
    g.lineStyle(5, 0xf0c36a, 1);
    g.strokeRoundedRect(left, RAIL_Y - RAIL_H / 2, w, RAIL_H, RAIL_H / 2);
    // soft guide line along the middle
    g.lineStyle(4, color, 0.3);
    g.lineBetween(left + 52, RAIL_Y, right - 40, RAIL_Y);
    // small station dots aligned under each letter
    for (const tile of this.tiles) {
      g.fillStyle(0xfffdf8, 1);
      g.fillCircle(tile.x, RAIL_Y, 9);
      g.lineStyle(4, color, 0.8);
      g.strokeCircle(tile.x, RAIL_Y, 9);
      g.fillStyle(color, 0.55);
      g.fillCircle(tile.x, RAIL_Y, 3.5);
    }
    // direction chevrons between the stations
    for (let i = 0; i < this.tiles.length - 1; i += 1) {
      const ax = (this.tiles[i]!.x + this.tiles[i + 1]!.x) / 2 + 2;
      g.lineStyle(4, 0xb9a58f, 0.75);
      g.beginPath();
      g.moveTo(ax - 6, RAIL_Y - 8);
      g.lineTo(ax + 2, RAIL_Y);
      g.lineTo(ax - 6, RAIL_Y + 8);
      g.strokePath();
    }
    this.layer.add(g);

    // Pulsing start star at the left end of the rail.
    const startStar = this.add.image(left + 27, RAIL_Y, "fx:star4").setScale(0.58).setAlpha(0.95);
    this.layer.add(startStar);
    this.tweens.add({ targets: startStar, scaleX: 0.72, scaleY: 0.72, alpha: 0.6, duration: 700, yoyo: true, repeat: -1, ease: "Sine.InOut" });

    // Gliding sparkle bead demonstrates "drag left → right" without any text.
    const bead = this.add.image(left + 34, RAIL_Y, "fx:sparkle").setScale(0.55).setAlpha(0.92);
    this.layer.add(bead);
    this.railHintBead = bead;
    this.railHintTween = this.tweens.add({
      targets: bead,
      x: right - 38,
      duration: 1700,
      delay: 520,
      repeat: -1,
      repeatDelay: 950,
      ease: "Sine.InOut",
    });

    // Live drag feedback: golden beam from rail up to the current letter + wand marker.
    this.railFxG = this.add.graphics().setAlpha(0);
    this.layer.add(this.railFxG);
    this.railMarker = this.add.image(left + 27, RAIL_Y, "fx:star5").setScale(0.62).setAngle(0).setAlpha(0);
    this.layer.add(this.railMarker);

    hotspot(this, {
      id: "rail",
      x: (left + right) / 2,
      y: RAIL_Y,
      r: (right - left) / 2 + 12,
      meta: { left, right, y: RAIL_Y, height: RAIL_H, startX: left + 28, endX: right - 28, tilesY: ROW_Y, tileBottom: ROW_Y + TILE_H / 2 },
    });
  }

  private updateRailFx(pointerX: number): void {
    if (!this.railFxG || !this.railMarker || this.tiles.length === 0) return;
    const x = Phaser.Math.Clamp(pointerX, this.railLeft + 24, this.railRight - 24);
    const tileIdx = this.step === 0 ? 0 : Math.min(this.step - 1, this.tiles.length - 1);
    const tile = this.tiles[tileIdx]!;
    const g = this.railFxG;
    g.clear();
    g.fillStyle(0xffd23f, 0.55);
    g.fillTriangle(x - 38, RAIL_Y - 26, x + 38, RAIL_Y - 26, tile.x, ROW_Y + TILE_H / 2 + 10);
    g.lineStyle(9, 0xffd23f, 0.8);
    g.lineBetween(x, RAIL_Y - 22, tile.x, ROW_Y + TILE_H / 2 + 8);
    g.fillStyle(0xffe27a, 0.55);
    g.fillCircle(tile.x, ROW_Y + TILE_H / 2 + 8, 14);
    g.setAlpha(1);
    const k = (x - this.railLeft) / Math.max(1, this.railRight - this.railLeft);
    this.railMarker.setPosition(x, RAIL_Y).setAlpha(1).setAngle(k * 360);
  }

  private hideRailFx(): void {
    this.railFxG?.clear();
    this.railFxG?.setAlpha(0);
    this.railMarker?.setAlpha(0);
  }

  private panelResetState(): void {
    this.pointerDown = null;
  }

  private clearWordHotspots(): void {
    for (const id of ["pod", "next-arrow", "object-hatched", "rail"]) gameState.removeHotspot(id);
    for (let i = 0; i <= 8; i += 1) gameState.removeHotspot(`tile:${i}`);
  }

  private createTile(index: number, grapheme: string, w: number, x: number, y: number): TileObj {
    const container = this.add.container(x, y);
    const glow = this.add.graphics();
    glow.fillStyle(0xffe27a, 0.7);
    glow.fillRoundedRect(-w / 2 - 9, -TILE_H / 2 - 9, w + 18, TILE_H + 18, 36);
    glow.setAlpha(0);
    const bg = this.add.graphics();
    bg.fillStyle(0x4a3728, 0.15);
    bg.fillRoundedRect(-w / 2 + 3, -TILE_H / 2 + 8, w, TILE_H, 30);
    bg.fillStyle(0xfffdf8, 1);
    bg.fillRoundedRect(-w / 2, -TILE_H / 2, w, TILE_H, 30);
    bg.lineStyle(7, 0xf0d9bf, 1);
    bg.strokeRoundedRect(-w / 2, -TILE_H / 2, w, TILE_H, 30);
    const size = grapheme.length >= 3 ? 66 : grapheme.length === 2 ? 78 : 84;
    const label = txt(this, 0, -4, grapheme, size, "#3D2C20");
    container.add([glow, bg, label]);
    return { index, grapheme, w, x, y, lit: false, container, glow };
  }

  // ── Pointer handling ─────────────────────────────────────────────────────
  private tileAt(px: number, py: number): number | null {
    if (Math.abs(py - ROW_Y) > TILE_H / 2 + 22) return null;
    for (const tile of this.tiles) {
      if (px >= tile.x - tile.w / 2 - 6 && px <= tile.x + tile.w / 2 + 6) return tile.index;
    }
    return null;
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.completed || this.tiles.length === 0) return;
    const nextTile = this.tiles[this.step];
    if (!nextTile) return;
    // Ignore pointers that are not near the word row at all.
    if (pointer.y < ROW_Y - 150 || pointer.y > ROW_Y + 150) return;
    const rowLeft = this.tiles[0]!.x - this.tiles[0]!.w / 2 - 80;
    const rowRight = this.tiles[this.tiles.length - 1]!.x + this.tiles[this.tiles.length - 1]!.w / 2 + 40;
    if (pointer.x < rowLeft || pointer.x > rowRight) return;
    const tileIndex = this.tileAt(pointer.x, pointer.y);
    const sweepArmed = pointer.x <= nextTile.x + nextTile.w * 0.5 + 8;
    this.pointerDown = {
      x: pointer.x,
      y: pointer.y,
      maxX: pointer.x,
      moved: false,
      tileIndex,
      sweepArmed,
    };
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    const down = this.pointerDown;
    if (!down || this.completed) return;
    if (!pointer.isDown) return;
    if (!down.moved && Math.hypot(pointer.x - down.x, pointer.y - down.y) > 14) down.moved = true;
    if (!down.moved || !down.sweepArmed) return;
    if (pointer.y < ROW_Y - 165 || pointer.y > ROW_Y + 165) return;
    down.maxX = Math.max(down.maxX, pointer.x);
    let guard = 0;
    while (!this.completed && this.step < this.tiles.length && guard < 12) {
      const tile = this.tiles[this.step]!;
      if (down.maxX >= tile.x - 4) {
        this.triggerTile(this.step, "sweep");
        guard += 1;
      } else break;
    }
    if (!this.completed) this.updateRailFx(pointer.x);
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    this.hideRailFx();
    const down = this.pointerDown;
    this.pointerDown = null;
    if (!down || this.completed) return;
    if (!down.moved && down.tileIndex !== null && pointer.y > ROW_Y - 150 && pointer.y < ROW_Y + 150) {
      this.handleTap(down.tileIndex);
    } else if (!this.completed) {
      this.scheduleHint(this.runToken);
    }
  }

  private handleTap(i: number): void {
    if (this.completed || i < 0 || i >= this.tiles.length) return;
    const tile = this.tiles[i]!;
    if (i === this.step) {
      this.triggerTile(i, "tap");
      return;
    }
    // Free exploration: hear any tile's pure sound without advancing the blend.
    this.clearHintTimer();
    this.hintEpoch += 1;
    gameState.audio.stopVoice(25);
    gameState.audio.stopPhonemes(20);
    this.tweens.add({ targets: tile.glow, alpha: { from: 0, to: 0.8 }, duration: 140, yoyo: true });
    this.tweens.add({ targets: tile.container, scaleX: 1.08, scaleY: 1.08, duration: 120, yoyo: true, ease: "Sine.InOut" });
    sparkleAt(this, tile.x, tile.y - 52);
    void gameState.audio.playPhonemeFull(tile.grapheme, { interrupt: true });
    this.scheduleHint(this.runToken);
  }

  // ── Blending core ────────────────────────────────────────────────────────
  private triggerTile(i: number, mode: "sweep" | "tap"): void {
    const token = this.runToken;
    if (this.completed || i < 0 || i >= this.tiles.length || i !== this.step) return;
    const tile = this.tiles[i]!;
    this.clearHintTimer();
    this.hintEpoch += 1;
    if (this.wordHadHint) this.mascot.flyHome(320);
    const firstTile = i === 0;
    if (mode === "sweep" && firstTile) {
      gameState.audio.stopVoice(25);
      gameState.audio.stopPhonemes(20);
    }

    tile.lit = true;
    this.step = i + 1;
    // The gliding demonstration bead has done its job once reading starts.
    if (this.railHintTween) {
      this.railHintTween.stop();
      this.railHintTween = null;
    }
    this.railHintBead?.setVisible(false);
    this.tweens.add({ targets: tile.glow, alpha: 1, duration: 130 });
    this.tweens.add({ targets: tile.container, scaleX: 1.09, scaleY: 1.09, duration: 110, yoyo: true, ease: "Sine.InOut" });
    sparkleAt(this, tile.x + tile.w / 2 - 18, tile.y - 54);
    sparkleAt(this, tile.x, RAIL_Y);

    if (mode === "sweep") gameState.audio.playPhonemeSweep(tile.grapheme);
    else {
      gameState.audio.stopVoice(25);
      this.enqueueTapPhoneme(tile.grapheme, token);
    }

    const syllableIdx = this.syllableGroups.findIndex((group) => group[group.length - 1] === i);
    if (syllableIdx >= 0) this.mergeSyllable(syllableIdx);

    if (this.step >= this.tiles.length) {
      this.completeWord(mode, token);
    } else {
      this.syncSnapshot();
      this.scheduleHint(token);
    }
  }

  private enqueueTapPhoneme(grapheme: string, token: number): void {
    if (this.tapToken !== token) {
      this.tapToken = token;
      this.tapItems = [];
      this.tapDrain = null;
    }
    this.tapItems.push(grapheme);
    if (!this.tapDrain) {
      this.tapDrain = (async () => {
        while (this.tapItems.length > 0) {
          const next = this.tapItems.shift();
          if (next === undefined) break;
          if (token !== this.runToken || !this.scene.isActive()) break;
          await gameState.audio.playPhonemeFull(next);
        }
      })();
    }
  }

  /** Letters in the same syllable slide together and hug; a soft marimba note plays. */
  private mergeSyllable(syllableIdx: number): void {
    const group = this.syllableGroups[syllableIdx];
    if (!group || group.length === 0) return;
    gameState.audio.playMarimbaNote(syllableIdx);
    const groupTiles = group.map((i) => this.tiles[i]!).filter(Boolean);
    if (groupTiles.length === 0) return;
    const center = groupTiles.reduce((sum, t) => sum + t.x, 0) / groupTiles.length;
    const compress = 0.8;
    for (const tile of groupTiles) {
      const targetX = center + (tile.x - center) * compress;
      if (Math.abs(targetX - tile.x) > 0.5) {
        this.tweens.add({ targets: tile.container, x: targetX, duration: 240, ease: "Back.Out" });
        tile.x = targetX;
        gameState.updateHotspot(`tile:${tile.index}`, { x: targetX });
      }
    }
    sparkleAt(this, center, ROW_Y - 70);
  }

  private completeWord(mode: "sweep" | "tap", token: number): void {
    this.completed = true;
    this.clearHintTimer();
    this.pointerDown = null;
    this.hideRailFx();
    this.syncSnapshot();

    void this.runCompletionSequence(mode, token);
  }

  private async runCompletionSequence(mode: "sweep" | "tap", token: number): Promise<void> {
    const isCurrent = (): boolean => token === this.runToken && this.scene.isActive();
    const wait = (ms: number): Promise<void> => new Promise((resolve) => window.setTimeout(resolve, ms));

    if (mode === "tap") {
      if (this.tapDrain) await this.tapDrain;
    }
    if (!isCurrent()) return;
    if (mode === "sweep") await wait(150);
    else await wait(80);
    if (!isCurrent()) return;
    gameState.audio.stopPhonemes(30);
    gameState.audio.stopVoice(25);

    // Snap the lit tiles together into one tight word.
    const gap = 5;
    const widths = this.tiles.map((t) => t.w);
    const totalW = widths.reduce((a, b) => a + b, 0) + gap * (widths.length - 1);
    let x = 640 - totalW / 2;
    for (const tile of this.tiles) {
      const targetX = x + tile.w / 2;
      x += tile.w + gap;
      this.tweens.add({ targets: tile.container, x: targetX, duration: 260, ease: "Back.Out" });
      tile.x = targetX;
    }
    this.tweens.add({ targets: this.tiles.map((t) => t.container), y: ROW_Y - 10, duration: 160, yoyo: true, ease: "Sine.InOut" });

    await wait(300);
    if (!isCurrent()) return;

    const word = this.currentWord;
    // 1) Stretched connected blend, then normal word as the pod bursts.
    const slowPromise = gameState.audio.playVoice(wordSlowKey(word.id), { interrupt: true });
    await slowPromise;
    if (!isCurrent()) return;

    this.pod?.excite();
    gameState.audio.playSfx("ui_pop");
    const normalPromise = gameState.audio.playVoice(wordNormalKey(word.id), { interrupt: false });
    await wait(70);
    if (!isCurrent()) return;

    const burstPromise = this.pod ? this.pod.burst() : Promise.resolve();
    this.pod = null;
    gameState.audio.playSfx("ui_hatch");
    burstStars(this, POD_POS.x, POD_POS.y, { count: 16, radius: 180, life: 720, scale: 0.9 });

    // 2) The word hatches into the living object.
    const actor = new ObjectActor(this, POD_POS.x, POD_POS.y, word, 0.62);
    this.layer.add(actor);
    actor.setDepth(26);
    await actor.hatchPop(0);
    if (!isCurrent()) return;
    actor.cheer();
    showWordBadge(this, POD_POS.x, 104, word.text, { color: 0xfffdf8, durationMs: 1800 });
    actor.setInteractive(new Phaser.Geom.Circle(0, 0, 92), Phaser.Geom.Circle.Contains);
    actor.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      actor.react();
      gameState.audio.playSfx(word.sfx);
      void gameState.audio.playVoice(wordNormalKey(word.id));
      showWordBadge(this, POD_POS.x, 104, word.text, { color: 0xfffdf8, durationMs: 1200 });
    });
    hotspot(this, { id: "object-hatched", x: POD_POS.x, y: POD_POS.y, r: 96, meta: { wordId: word.id } });

    await Promise.all([normalPromise, burstPromise]);
    if (!isCurrent()) return;

    // 3) Record the summon immediately (so progress survives leaving mid-round).
    if (!this.roundRecorded.has(this.index)) {
      this.roundRecorded.add(this.index);
      if (!this.wordWasMetAtStart) this.freshWords.push(word.id);
      gameState.recordSummon(word.id, { hinted: this.wordHadHint });
      this.syncSnapshot();
    }

    // 4) Meaning phrase + signature sound.
    gameState.audio.playSfx(word.sfx, 0.85);
    await gameState.audio.playVoice(wordPhraseKey(word.id), { interrupt: false });
    if (!isCurrent()) return;

    // 5) Visible continue arrow + automatic advance for independent play.
    const next = addIconButton(this, {
      x: 1158,
      y: 626,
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

  // ── Hints ────────────────────────────────────────────────────────────────
  private scheduleHint(token: number): void {
    this.clearHintTimer();
    if (this.completed) return;
    this.hintTimer = this.time.delayedCall(TIMING.varazsHintMs, () => {
      if (token !== this.runToken || this.completed || !this.scene.isActive()) return;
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
    if (this.completed || token !== this.runToken || !this.scene.isActive()) return;
    const tile = this.tiles[this.step];
    if (!tile) return;
    const epoch = ++this.hintEpoch;
    this.wordHadHint = true;
    this.hintsShown += 1;
    this.syncSnapshot();
    void this.mascot.flyTo(tile.x, ROW_Y - 120, 320).then(() => {
      if (token !== this.runToken || epoch !== this.hintEpoch || this.completed || !this.scene.isActive()) return;
      sparkleAt(this, tile.x, ROW_Y - 92);
      this.tweens.add({ targets: tile.glow, alpha: { from: 0.15, to: 1 }, duration: 420, yoyo: true, repeat: 2, ease: "Sine.InOut" });
      this.tweens.add({ targets: tile.container, scaleX: 1.07, scaleY: 1.07, duration: 300, yoyo: true, repeat: 2, ease: "Sine.InOut" });
      gameState.audio.stopVoice(25);
      void gameState.audio.playPhonemeFull(tile.grapheme, { interrupt: true });
      this.time.delayedCall(1900, () => {
        if (token === this.runToken && this.scene.isActive() && !this.completed) this.mascot.flyHome(420);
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
      step: this.step,
      completed: this.completed,
      hinted: this.wordHadHint,
      hintsShown: this.hintsShown,
      freshWords: [...this.freshWords],
    });
  }
}

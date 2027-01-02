import { expect, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { TRACE_GLYPHS } from "../../src/data/traceGlyphs.ts";

/** Fast-but-real timing overrides (only honoured when test=1). */
export const FAST_QUERY =
  "?test=1&wakeMs=250&varazsHintMs=6000&nextDelayMs=350&holdMs=300";

export function withQuery(extra: string): string {
  return `${FAST_QUERY}&${extra}`;
}

export interface HotspotInfo {
  id: string;
  x: number;
  y: number;
  r: number;
  meta?: Record<string, unknown>;
}

export async function getState(page: Page): Promise<any> {
  return page.evaluate(() => (window as any).__szovarazs.getState());
}

export async function clearAudioLog(page: Page): Promise<void> {
  await page.evaluate(() => (window as any).__szovarazs.clearAudioLog());
}

export interface CanvasMapping {
  x: number;
  y: number;
  width: number;
  height: number;
  lw: number;
  lh: number;
  /** Clockwise CSS rotation applied to the canvas: 0, 90 or -90. */
  angle: number;
}

export async function canvasMapping(page: Page): Promise<CanvasMapping> {
  const info = await page.evaluate(() => {
    const el = document.querySelector("#game-root canvas") as HTMLCanvasElement | null;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const angle = Number(document.documentElement.dataset.landscapeAngle ?? 0) || 0;
    return { x: r.left, y: r.top, width: r.width, height: r.height, lw: el.width, lh: el.height, angle };
  });
  if (!info || info.width <= 0 || info.height <= 0) throw new Error("Canvas bounding box unavailable");
  return info;
}

export function mapCanvasPoint(info: CanvasMapping, lx: number, ly: number): { x: number; y: number } {
  // Use the canvas's actual logical dimensions so the expanded full-screen map
  // maps clicks accurately. The AABB of a rotated canvas is swapped.
  const u = lx / info.lw;
  const v = ly / info.lh;
  if (info.angle === 90) return { x: info.x + (1 - v) * info.width, y: info.y + u * info.height };
  if (info.angle === -90) return { x: info.x + v * info.width, y: info.y + (1 - u) * info.height };
  return { x: info.x + u * info.width, y: info.y + v * info.height };
}

export async function screenPoint(page: Page, lx: number, ly: number): Promise<{ x: number; y: number; box: CanvasMapping }> {
  const box = await canvasMapping(page);
  return { ...mapCanvasPoint(box, lx, ly), box };
}

export async function hotspot(page: Page, id: string): Promise<HotspotInfo & { sx: number; sy: number; box: any }> {
  const st = await getState(page);
  const h = (st.hotspots as HotspotInfo[]).find((it) => it.id === id);
  if (!h) {
    throw new Error(`Hotspot "${id}" not found. Available: ${(st.hotspots as HotspotInfo[]).map((it) => it.id).join(", ")}`);
  }
  const p = await screenPoint(page, h.x, h.y);
  return { ...h, sx: p.x, sy: p.y, box: p.box };
}

export async function tapHotspot(page: Page, id: string): Promise<void> {
  // Newly setInteractive objects attach on InputPlugin.preUpdate; wait for that frame
  // so taps right after challenge/scene creation never land before input is live.
  await page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
  const h = await hotspot(page, id);
  await page.mouse.click(h.sx, h.sy);
}

/**
 * Trace the CURRENT uppercase letter on the tracing stage using real pointer
 * input under the strict rules: each stroke begins at its required start star
 * (or resumes at the current frontier) and follows the stroke forward only.
 * Waits until the next letter is unlocked or the word completes.
 */
export async function traceCurrentLetter(page: Page, opts: { stopLastStrokeAtFraction?: number } = {}): Promise<void> {
  await waitTraceLetterReady(page);
  const st = await getState(page);
  const scene = st.scene;
  const wordIndex: number = scene.index;
  const letterIdx: number = scene.letterIndex;
  const grapheme: string = scene.grapheme;
  const glyph = TRACE_GLYPHS[grapheme];
  if (!glyph) throw new Error(`No tracing data for grapheme "${grapheme}" (scene grapheme)`);
  const stage = (st.hotspots as any[]).find((h) => h.id === "trace-stage");
  if (!stage) throw new Error("trace-stage hotspot not found");
  const meta = stage.meta as { left: number; top: number; scale?: number };
  const scale = meta.scale ?? 1;
  const mapping = await canvasMapping(page);
  const toScreen = (x: number, y: number): [number, number] => {
    const p = mapCanvasPoint(mapping, meta.left + x * scale, meta.top + y * scale);
    return [p.x, p.y];
  };

  let resumeProgress = Number(scene.strokeProgress ?? 0);
  const startStroke = Math.min(glyph.strokes.length - 1, Math.max(0, Number(scene.strokeIndex ?? 0)));
  for (let strokeIdx = startStroke; strokeIdx < glyph.strokes.length; strokeIdx += 1) {
    const pts = glyph.strokes[strokeIdx]!;
    if (pts.length === 1) {
      // Single-point accent dots are completed by touching the dot itself.
      const [dx, dy] = toScreen(pts[0]![0], pts[0]![1]);
      await page.mouse.move(dx, dy);
      await page.mouse.down();
      await page.mouse.up();
      await page.waitForTimeout(30);
      resumeProgress = 0;
      continue;
    }
    const startIdx = Math.min(pts.length - 1, Math.max(0, Math.floor(resumeProgress + 1e-6)));
    // Early-stop fraction applies only to the letter's last stroke so tests can
    // prove stopping short (e.g. 80%) does NOT auto-complete the letter.
    const stopAtFraction =
      strokeIdx === glyph.strokes.length - 1 && opts.stopLastStrokeAtFraction !== undefined
        ? Math.max(0, Math.min(1, opts.stopLastStrokeAtFraction))
        : 1;
    const finalIdx = Math.max(startIdx, Math.min(pts.length - 1, Math.floor((pts.length - 1) * stopAtFraction)));
    const [sx, sy] = toScreen(pts[startIdx]![0], pts[startIdx]![1]);
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    // Every 2nd dense sample (~20px apart, far inside the corridor tolerance).
    for (let k = startIdx + 2; k <= finalIdx; k += 2) {
      const [px, py] = toScreen(pts[k]![0], pts[k]![1]);
      await page.mouse.move(px, py, { steps: 1 });
    }
    if (finalIdx > startIdx) {
      const last = pts[finalIdx]!;
      const [lx, ly] = toScreen(last[0], last[1]);
      await page.mouse.move(lx, ly, { steps: 1 });
    }
    await page.mouse.up();
    await page.waitForTimeout(30);
    resumeProgress = 0;
  }

  if (opts.stopLastStrokeAtFraction !== undefined) return;
  // Wait for the next letter (or word end) to become ready after completion.
  await page.waitForFunction(
    ({ wi, li }) => {
      const state = (window as any).__szovarazs?.getState();
      if (!state) return false;
      if (state.activeScene !== "IslandGame") return true;
      const s = state.scene;
      if (s.index !== wi) return true;
      if (s.completed) return true;
      if (s.mode !== "trace") return true;
      return !s.letterLocked && s.letterIndex > li;
    },
    { wi: wordIndex, li: letterIdx },
    { timeout: 12_000 },
  );
}

/** Screen coordinates (and canvas box) for a stage-local point on the trace card. */
interface StageMeta {
  left: number;
  top: number;
  scale?: number;
}

async function traceStageToScreen(
  page: Page,
  stageMeta: StageMeta,
  x: number,
  y: number,
): Promise<[number, number]> {
  const mapping = await canvasMapping(page);
  const scale = stageMeta.scale ?? 1;
  const p = mapCanvasPoint(mapping, stageMeta.left + x * scale, stageMeta.top + y * scale);
  return [p.x, p.y];
}

async function currentTraceInfo(page: Page): Promise<{
  stageMeta: StageMeta;
  stroke: readonly (readonly [number, number])[];
  grapheme: string;
}> {
  const st = await getState(page);
  const grapheme: string = st.scene.grapheme;
  const glyph = TRACE_GLYPHS[grapheme]!;
  const stroke = glyph.strokes[st.scene.strokeIndex]!;
  const stage = (st.hotspots as any[]).find((h) => h.id === "trace-stage");
  if (!stage) throw new Error("trace-stage hotspot not found");
  return { stageMeta: stage.meta as StageMeta, stroke, grapheme };
}

/** A stationary tap on the current stroke's midpoint (must draw no ink / no sound). */
export async function tapCurrentStroke(page: Page, fraction = 0.5): Promise<void> {
  const { stageMeta, stroke } = await currentTraceInfo(page);
  const idx = Math.min(stroke.length - 1, Math.max(0, Math.floor((stroke.length - 1) * fraction)));
  const p = stroke[idx]!;
  const [sx, sy] = await traceStageToScreen(page, stageMeta, p[0], p[1]);
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(100);
}

/**
 * Press on the current stroke's start and drag along its samples up to
 * `fraction`, leaving the pointer down so tests can inspect live tracing
 * state (star position / coverage). Returns the finger's stage-local point.
 */
export async function pressAndDragCurrentStroke(
  page: Page,
  fraction = 0.35,
): Promise<{ x: number; y: number }> {
  const { stageMeta, stroke } = await currentTraceInfo(page);
  const end = Math.min(stroke.length - 1, Math.max(2, Math.floor((stroke.length - 1) * fraction)));
  const [sx, sy] = await traceStageToScreen(page, stageMeta, stroke[0]![0], stroke[0]![1]);
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  for (let k = 2; k <= end; k += 2) {
    const [px, py] = await traceStageToScreen(page, stageMeta, stroke[k]![0], stroke[k]![1]);
    await page.mouse.move(px, py, { steps: 1 });
  }
  if (end % 2 === 1) {
    const last = stroke[end]!;
    const [px, py] = await traceStageToScreen(page, stageMeta, last[0], last[1]);
    await page.mouse.move(px, py, { steps: 1 });
  }
  return { x: stroke[end]![0], y: stroke[end]![1] };
}

export async function releasePointer(page: Page): Promise<void> {
  await page.mouse.up();
  await page.waitForTimeout(100);
}

/** Press at `fromFraction` of the current stroke and drag forward to `toFraction`, then release. */
export async function dragCurrentStrokeSegment(
  page: Page,
  fromFraction = 0.45,
  toFraction = 0.9,
): Promise<void> {
  const { stageMeta, stroke } = await currentTraceInfo(page);
  const from = Math.min(stroke.length - 1, Math.max(0, Math.floor((stroke.length - 1) * fromFraction)));
  const to = Math.min(stroke.length - 1, Math.max(from, Math.floor((stroke.length - 1) * toFraction)));
  const [sx, sy] = await traceStageToScreen(page, stageMeta, stroke[from]![0], stroke[from]![1]);
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  for (let k = from + 2; k <= to; k += 2) {
    const [px, py] = await traceStageToScreen(page, stageMeta, stroke[k]![0], stroke[k]![1]);
    await page.mouse.move(px, py, { steps: 1 });
  }
  const last = stroke[to]!;
  const [ex, ey] = await traceStageToScreen(page, stageMeta, last[0], last[1]);
  await page.mouse.move(ex, ey, { steps: 1 });
  await page.mouse.up();
  await page.waitForTimeout(100);
}

/** Press at the current frontier and drag backwards along the stroke (must not advance). */
export async function dragBackwardsFromFrontier(page: Page): Promise<void> {
  const st = await getState(page);
  const { stageMeta, stroke } = await currentTraceInfo(page);
  const progress = Number(st.scene.strokeProgress ?? 0);
  const from = Math.min(stroke.length - 1, Math.max(0, Math.floor(progress + 1e-6)));
  if (from <= 0) return;
  const [sx, sy] = await traceStageToScreen(page, stageMeta, stroke[from]![0], stroke[from]![1]);
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  for (let k = from - 2; k >= 0; k -= 2) {
    const [px, py] = await traceStageToScreen(page, stageMeta, stroke[k]![0], stroke[k]![1]);
    await page.mouse.move(px, py, { steps: 1 });
  }
  const first = stroke[0]!;
  const [ex, ey] = await traceStageToScreen(page, stageMeta, first[0], first[1]);
  await page.mouse.move(ex, ey, { steps: 1 });
  await page.mouse.up();
  await page.waitForTimeout(100);
}

/**
 * Trace one stroke only partially (default ~30%) without completing it, then
 * lift the finger. Used to prove no letter-sound playback fires during tracing.
 */
export async function tracePartialCurrentStroke(page: Page, fraction = 0.3): Promise<void> {
  await pressAndDragCurrentStroke(page, fraction);
  await releasePointer(page);
  await page.waitForTimeout(90);
}

/** Trace every letter of the current word on the tracing stage. */
export async function traceWord(page: Page, graphemes?: string[]): Promise<void> {
  const st0 = await getState(page);
  const wordIndex: number = st0.scene.index;
  const letters: string[] = graphemes ?? st0.scene.graphemes;
  for (let i = 0; i < letters.length; i += 1) {
    await page.waitForFunction(
      ({ wi, li }) => {
        const state = (window as any).__szovarazs?.getState();
        if (!state || state.activeScene !== "IslandGame") return false;
        const s = state.scene;
        return s.index === wi && s.mode === "trace" && !s.completed && !s.letterLocked && s.letterIndex === li;
      },
      { wi: wordIndex, li: i },
      { timeout: 15_000 },
    );
    await traceCurrentLetter(page);
  }
}

/** Tap tiles one by one left-to-right (with a tiny pause between taps). */
export async function tapTilesInOrder(page: Page, graphemes?: string[]): Promise<void> {
  const st = await getState(page);
  const letters: string[] = graphemes ?? st.scene.graphemes;
  for (let i = 0; i < letters.length; i += 1) {
    await tapHotspot(page, `tile:${i}`);
    await page.waitForTimeout(90);
  }
}

export async function waitScene(page: Page, name: string, timeout = 15_000): Promise<void> {
  await page.waitForFunction((n) => (window as any).__szovarazs?.getState().activeScene === n, name, { timeout });
}

export async function waitMapReady(page: Page, timeout = 30_000): Promise<void> {
  await page.waitForFunction(() => (window as any).__szovarazsReady === true, null, { timeout });
  await page.waitForFunction(() => (window as any).__szovarazs?.getState().activeScene === "Map", null, { timeout });
}

export async function openApp(page: Page, query = FAST_QUERY): Promise<void> {
  await page.goto(`/${query}`, { waitUntil: "domcontentloaded" });
  await waitMapReady(page);
}

export interface SeedWord {
  met?: boolean;
  summoned?: number;
  hinted?: number;
  lastPracticedAt?: number | null;
}

export interface SeedIslandGoal {
  points?: number;
  modeBag?: Array<"trace" | "order" | "match">;
}

/** Seed localStorage progress (v2) before app scripts run (test-only convenience). */
export async function seedProgress(
  page: Page,
  islands: Record<string, Record<string, SeedWord>>,
  settings: Record<string, unknown> = {},
  islandGoals: Record<string, SeedIslandGoal> = {},
): Promise<void> {
  const state = { schemaVersion: 2, islands, islandGoals, settings, stats: { roundsCompleted: 0 } };
  await page.addInitScript((payload) => {
    window.localStorage.setItem("szovarazs.progress.v2", payload);
  }, JSON.stringify(state));
}

/** Seed per-island points/bag helper for mixed-game tests (all valid 2/2/1 splits). */
export const MODE_BAGS = {
  /** Point 0 = ordering, point 1 = ordering, point 2 = tracing. */
  orderFirst: ["order", "order", "trace", "match", "trace"],
  /** Point 0 = tracing, point 1 = tracing, point 2 = ordering, point 3 = match. */
  traceFirst: ["trace", "trace", "order", "match", "order"],
  /** Five points / fifth challenge is tracing. */
  traceLast: ["order", "match", "order", "match", "trace"],
  /** Starts with two consecutive word-to-picture match challenges. */
  matchFirst: ["match", "match", "order", "trace", "trace"],
  traceOrderTrace: ["trace", "order", "trace", "match", "order"],
} as const;

export async function enterIsland(page: Page, islandId = "otthon"): Promise<void> {
  await tapHotspot(page, `island:${islandId}`);
  // Barren (0-point) islands go straight into IslandGame; non-barren islands open the hub.
  await page.waitForFunction(
    (id) => {
      const st = (window as any).__szovarazs.getState();
      const sceneKey = st.scene?.scene;
      return (
        st.scene?.islandId === id &&
        ((st.activeScene === "Island" && sceneKey === "Island") ||
          (st.activeScene === "IslandGame" && sceneKey === "IslandGame"))
      );
    },
    islandId,
    { timeout: 10_000 },
  );
  await page.waitForTimeout(250);
}

async function waitTraceLetterReady(page: Page): Promise<void> {
  await page.waitForFunction(
    () => {
      const st = (window as any).__szovarazs?.getState();
      if (!st || st.activeScene !== "IslandGame") return true;
      if (st.scene.mode !== "trace") return true;
      return !st.scene.letterLocked && st.scene.strokeCount > 0;
    },
    null,
    { timeout: 10_000 },
  );
}

export async function enterIslandGame(page: Page): Promise<void> {
  const st = await getState(page);
  if (st.activeScene === "IslandGame" && st.scene?.islandId && st.scene?.mode) {
    await page.waitForTimeout(350); // already in the game (e.g. entered from a barren map island)
    await waitTraceLetterReady(page);
    return;
  }
  await tapHotspot(page, "activity:island-game");
  await waitScene(page, "IslandGame");
  await page.waitForTimeout(350); // UI settle
  await waitTraceLetterReady(page);
}

/** Drag the next suggested ordering grapheme from the top tray to its empty slot. */
export async function dragNextCorrectOrderTile(page: Page): Promise<void> {
  await dragCurrentOrderWord(page, { stopAfterOne: true });
}

/** Drag a specific ordering tile onto a logical slot index. */
export async function dragOrderTileToSlot(page: Page, tileId: string, slotIndex: number): Promise<void> {
  const st = await getState(page);
  const slot = st.scene.orderSlots?.[slotIndex];
  if (!slot) throw new Error(`Missing ordering slot ${slotIndex}`);
  await dragOrderTileTo(page, tileId, slot.x, st.scene.slotBounds.y);
}

/** Finish the ordering challenge, left to right through the empty slots. */
export async function dragCurrentOrderWord(page: Page, opts: { stopAfterOne?: boolean } = {}): Promise<void> {
  const st0 = await getState(page);
  if (st0.activeScene !== "IslandGame" || st0.scene.mode !== "order") {
    throw new Error(`dragCurrentOrderWord requires an ordering challenge (scene=${st0.activeScene}, mode=${st0.scene?.mode})`);
  }
  const wordIndex: number = st0.scene.index;
  const targetLen: number = st0.scene.graphemes.length;
  for (let step = 0; step < targetLen; step += 1) {
    await page.waitForFunction(
      (wi) => {
        const state = (window as any).__szovarazs?.getState();
        if (!state || state.activeScene !== "IslandGame") return false;
        const s = state.scene;
        if (s.index !== wi || s.mode !== "order") return false;
        if (s.completed) return true;
        const suggestion = (s.orderSlots as any[]).find((slot) => {
          if (slot.filled) return false;
          return (s.trayTiles as any[]).some((t) => t.value === slot.grapheme && t.state === "tray");
        });
        return !s.orderLocked && !s.draggingTileId && suggestion !== undefined;
      },
      wordIndex,
      { timeout: 10_000 },
    );
    const st = await getState(page);
    if (st.scene.completed) return;
    const before: number = st.scene.completedLetters;
    const slot = (st.scene.orderSlots as any[]).find(
      (s) => !s.filled && (st.scene.trayTiles as any[]).some((t) => t.value === s.grapheme && t.state === "tray"),
    );
    const tile = (st.scene.trayTiles as any[]).find((t) => t.value === slot?.grapheme && t.state === "tray");
    if (!tile || !slot) throw new Error("Missing available ordering tile/slot");
    const from = await screenPoint(page, tile.x, tile.y);
    const to = await screenPoint(page, slot.x, st.scene.slotBounds.y);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await page.mouse.up();
    await page.waitForFunction(
      ({ wi, want }) => {
        const state = (window as any).__szovarazs?.getState();
        if (!state || state.activeScene !== "IslandGame") return true;
        const s = state.scene;
        return s.index !== wi || s.completed || s.completedLetters >= want;
      },
      { wi: wordIndex, want: before + 1 },
      { timeout: 10_000 },
    );
    if (opts.stopAfterOne) return;
  }
  await page.waitForFunction(
    () => {
      const state = (window as any).__szovarazs?.getState();
      if (!state || state.activeScene !== "IslandGame") return true;
      return state.scene.completed === true || state.scene.mode !== "order";
    },
    null,
    { timeout: 10_000 },
  );
}

/**
 * Drag a specific tile in the ordering top tray to a logical screen point
 * (used to test wrong drops, quiet return and drag-only behavior).
 */
export async function dragOrderTileTo(page: Page, tileId: string, lx: number, ly: number): Promise<void> {
  const st = await getState(page);
  const tile = (st.scene.trayTiles as any[]).find((t) => t.id === tileId);
  if (!tile) throw new Error(`Ordering tile "${tileId}" not in tray`);
  const from = await screenPoint(page, tile.x, tile.y);
  const to = await screenPoint(page, lx, ly);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
}

/** Drag an available tile whose letter is wrong for an empty ordering slot. */
export async function dragWrongOrderTileToSlots(page: Page): Promise<string> {
  const st = await getState(page);
  const slots = (st.scene.orderSlots as any[]).filter((s) => !s.filled);
  for (const slot of slots) {
    const wrong = (st.scene.trayTiles as any[]).find((t) => t.state === "tray" && t.value !== slot.grapheme);
    if (wrong) {
      await dragOrderTileToSlot(page, wrong.id, slot.index);
      return wrong.value;
    }
  }
  throw new Error("No wrong tile for any empty ordering slot");
}

/** Tap the picture card matching the current match challenge's target word. */
export async function pickCorrectMatchImage(page: Page): Promise<void> {
  const st = await getState(page);
  if (st.activeScene !== "IslandGame" || st.scene.mode !== "match") {
    throw new Error(`pickCorrectMatchImage requires a match challenge (scene=${st.activeScene}, mode=${st.scene?.mode})`);
  }
  const target: string = st.scene.wordId;
  await tapHotspot(page, `match-choice:${target}`);
}

/** Complete the current unified-game challenge using its mode (tracing, ordering or matching). */
export async function playCurrentChallenge(page: Page): Promise<void> {
  const st = await getState(page);
  if (st.activeScene !== "IslandGame") throw new Error(`Not in IslandGame (scene=${st.activeScene})`);
  const wordIndex: number = st.scene.index;
  if (st.scene.mode === "trace") await traceWord(page);
  else if (st.scene.mode === "order") await dragCurrentOrderWord(page);
  else await pickCorrectMatchImage(page);
  await page.waitForFunction(
    (wi) => {
      const state = (window as any).__szovarazs?.getState();
      if (!state || state.activeScene !== "IslandGame") return true;
      return state.scene.index !== wi || state.scene.completed === true;
    },
    wordIndex,
    { timeout: 10_000 },
  );
}

/** Tap the current ordering challenge's object picture to hear the word hint. */
export async function tapOrderIcon(page: Page): Promise<void> {
  await tapHotspot(page, "order-icon");
}

/** Tap the visible speaker on the ordering picture card. */
export async function tapOrderSpeaker(page: Page): Promise<void> {
  await tapHotspot(page, "order-speaker");
}

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
export async function snap(page: Page, name: string): Promise<void> {
  const dir = join(root, "artifacts/screenshots");
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `${name}.png`) });
}

/** Click the first hotspot matching a predicate. */
export async function tapWhere(page: Page, predicate: (h: HotspotInfo, all: HotspotInfo[]) => boolean): Promise<HotspotInfo> {
  const st = await getState(page);
  const all = st.hotspots as HotspotInfo[];
  const target = all.find((h) => predicate(h, all));
  if (!target) throw new Error(`No hotspot matches predicate. Have: ${all.map((h) => h.id).join(", ")}`);
  const p = await screenPoint(page, target.x, target.y);
  await page.mouse.click(p.x, p.y);
  return target;
}

export async function expectAudioContains(page: Page, entry: string): Promise<void> {
  await expect.poll(async () => (await getState(page)).audio.log as string[], { timeout: 12_000 }).toContain(entry);
}

/** Wait until a completed Varázsszó word has fully hatched and was recorded. */
export async function waitSummonRecorded(page: Page, wordId: string): Promise<void> {
  await page.waitForFunction(
    (id) => {
      const st = (window as any).__szovarazs.getState();
      const islandId = st.scene.islandId;
      return st.progress.islands[islandId]?.words[id]?.met === true && st.scene.completed === true;
    },
    wordId,
    { timeout: 15_000 },
  );
}

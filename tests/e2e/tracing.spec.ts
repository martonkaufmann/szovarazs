import { test, expect, type Page } from "@playwright/test";
import { TRACE_GLYPHS } from "../../src/data/traceGlyphs.ts";
import {
  MODE_BAGS,
  clearAudioLog,
  enterIsland,
  enterIslandGame,
  getState,
  openApp,
  seedProgress,
  snap,
  traceCurrentLetter,
} from "./helpers.ts";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

interface StageMeta {
  left: number;
  top: number;
  scale: number;
}

async function currentStageMeta(page: Page): Promise<StageMeta> {
  const st = await getState(page);
  const stage = (st.hotspots as any[]).find((h) => h.id === "trace-stage");
  if (!stage) throw new Error("trace-stage hotspot not found");
  return stage.meta as StageMeta;
}

async function toScreen(page: Page, meta: StageMeta, x: number, y: number): Promise<[number, number]> {
  const box = await page.locator("#game-root canvas").boundingBox();
  if (!box) throw new Error("Canvas bounding box unavailable");
  return [
    box.x + ((meta.left + x * meta.scale) / 1280) * box.width,
    box.y + ((meta.top + y * meta.scale) / 720) * box.height,
  ];
}

type Pt = readonly [number, number];

/** Press at pts[0] (or startIdx) and drag along the samples to the end without lifting mid-stroke. */
async function dragAlongStroke(
  page: Page,
  meta: StageMeta,
  pts: readonly Pt[],
  opts: { startIdx?: number; release?: boolean } = {},
): Promise<void> {
  const startIdx = opts.startIdx ?? 0;
  const [sx, sy] = await toScreen(page, meta, pts[startIdx]![0], pts[startIdx]![1]);
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  for (let k = startIdx + 2; k < pts.length; k += 2) {
    const [px, py] = await toScreen(page, meta, pts[k]![0], pts[k]![1]);
    await page.mouse.move(px, py, { steps: 1 });
  }
  const last = pts[pts.length - 1]!;
  const [lx, ly] = await toScreen(page, meta, last[0], last[1]);
  await page.mouse.move(lx, ly, { steps: 1 });
  if (opts.release !== false) await page.mouse.up();
  await page.waitForTimeout(40);
}

test.describe("Tracing forgiveness and continuous strokes", () => {
  test("tracing never plays letter-sound clips, including repeated letters and completion", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await seedProgress(page, { otthon: {} }, {}, { otthon: { points: 0, modeBag: [...MODE_BAGS.traceFirst] } });
    await openApp(page);
    await enterIsland(page, "otthon");
    await enterIslandGame(page);
    await clearAudioLog(page);

    let st = await getState(page);
    expect(st.scene).toMatchObject({ mode: "trace", wordId: "anya", grapheme: "a", letterIndex: 0, completedLetters: 0 });
    expect(st.scene.strokeCoverage).toBe(0);
    await page.waitForTimeout(200);
    st = await getState(page);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);

    await traceCurrentLetter(page);
    st = await getState(page);
    expect(st.scene).toMatchObject({ grapheme: "ny", letterIndex: 1, completedLetters: 1 });

    await traceCurrentLetter(page);
    st = await getState(page);
    expect(st.scene).toMatchObject({ grapheme: "a", letterIndex: 2, completedLetters: 2 });

    await traceCurrentLetter(page);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completed === true, null, { timeout: 5000 });
    await page.waitForTimeout(250);
    st = await getState(page);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("tap near star with jitter draws nothing; offset start inside halo and drift catch-up complete the letter", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    // Seed anya as met so the first unmet word is "apa" — first letter is "a" (uppercase A).
    await seedProgress(
      page,
      { otthon: { anya: { met: true, summoned: 1 } } },
      {},
      { otthon: { points: 0, modeBag: [...MODE_BAGS.traceFirst] } },
    );
    await openApp(page);
      await enterIsland(page, "otthon");
    await enterIslandGame(page);

    let st = await getState(page);
    expect(st.scene).toMatchObject({ mode: "trace", wordId: "apa", grapheme: "a", display: "A", letterIndex: 0, strokeIndex: 0 });
    const glyph = TRACE_GLYPHS["a"]!;
    const leg0 = glyph.strokes[0]!;
    const leg1 = glyph.strokes[1]!;
    const crossbar = glyph.strokes[2]!;
    const meta = await currentStageMeta(page);

    // 1) Tap inside the start halo near the star with 1.5px jitter: zero ink, no letter sound.
    await clearAudioLog(page);
    const jitterIdx = Math.min(2, leg0.length - 1);
    const [jx, jy] = await toScreen(page, meta, leg0[jitterIdx]![0], leg0[jitterIdx]![1]);
    await page.mouse.move(jx, jy);
    await page.mouse.down();
    const [jx2, jy2] = await toScreen(page, meta, leg0[jitterIdx]![0] + 1.5, leg0[jitterIdx]![1]);
    await page.mouse.move(jx2, jy2, { steps: 1 });
    await page.mouse.up();
    await page.waitForTimeout(80);
    st = await getState(page);
    expect(st.scene.strokeCoverage).toBe(0);
    expect(st.scene.strokeProgress).toBe(0);
    expect(st.scene.completed).toBe(false);
    expect(st.scene.completedLetters).toBe(0);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);

    // 2) Start ~40 data px ahead of the star (inside the 52px halo, beyond the old effective start).
    let arc = 0;
    let offsetIdx = 1;
    for (let i = 1; i < leg0.length; i += 1) {
      arc += Math.hypot(leg0[i]![0] - leg0[i - 1]![0], leg0[i]![1] - leg0[i - 1]![1]);
      offsetIdx = i;
      if (arc >= 40) break;
    }
    expect(arc).toBeGreaterThanOrEqual(40);
    expect(arc).toBeLessThanOrEqual(52);
    await clearAudioLog(page);
    await dragAlongStroke(page, meta, leg0, { startIdx: offsetIdx });
    st = await getState(page);
    expect(st.scene.strokeIndex).toBe(1); // first leg completed without returning to the star
    expect(st.scene.completed).toBe(false);
    expect(st.scene.completedLetters).toBe(0);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);
    await snap(page, "trace-01-offset-start-leg-done");

    // 3) Trace second leg normally (separate touch), then drift off-corridor mid-crossbar and re-enter ahead.
    await dragAlongStroke(page, meta, leg1);
    st = await getState(page);
    expect(st.scene.strokeIndex).toBe(2);
    expect(st.scene.completed).toBe(false);

    const cbStart = crossbar[0]!;
    const cbEnd = crossbar[crossbar.length - 1]!;
    const at = (t: number): Pt => [cbStart[0] + (cbEnd[0] - cbStart[0]) * t, cbStart[1] + (cbEnd[1] - cbStart[1]) * t];
    const m1 = at(0.3);
    const m2 = at(0.65);
    const off: Pt = [m2[0], m2[1] - 70]; // well outside the corridor
    const [sx, sy] = await toScreen(page, meta, cbStart[0], cbStart[1]);
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    const [m1x, m1y] = await toScreen(page, meta, m1[0], m1[1]);
    await page.mouse.move(m1x, m1y, { steps: 4 });
    const [ox, oy] = await toScreen(page, meta, off[0], off[1]);
    await page.mouse.move(ox, oy, { steps: 4 });
    st = await getState(page);
    const pausedCoverage = st.scene.strokeCoverage as number;
    expect(pausedCoverage).toBeGreaterThan(0);
    expect(pausedCoverage).toBeLessThan(0.65);
    // Re-enter the corridor ahead of the paused frontier: must resume forward, not deadlock.
    const [m2x, m2y] = await toScreen(page, meta, m2[0], m2[1]);
    await page.mouse.move(m2x, m2y, { steps: 4 });
    await page.waitForTimeout(40);
    st = await getState(page);
    expect(st.scene.strokeCoverage).toBeGreaterThan(pausedCoverage);
    const [ex, ey] = await toScreen(page, meta, cbEnd[0], cbEnd[1]);
    await page.mouse.move(ex, ey, { steps: 6 });
    await page.mouse.up();
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completedLetters >= 1, null, { timeout: 5000 });
    await expect.poll(async () => ((await getState(page)).audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);
    st = await getState(page);
    expect(st.scene.completed).toBe(false); // word "apa" still has letters left
    expect(st.scene.points).toBe(0);
    await snap(page, "trace-02-drift-recovered-letter-done");
    expect(errors).toEqual([]);
  });

  test("A's two legs can be drawn continuously through the apex in one finger-down gesture", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await seedProgress(
      page,
      { otthon: { anya: { met: true, summoned: 1 } } },
      {},
      { otthon: { points: 0, modeBag: [...MODE_BAGS.traceFirst] } },
    );
    await openApp(page);
      await enterIsland(page, "otthon");
    await enterIslandGame(page);

    let st = await getState(page);
    expect(st.scene).toMatchObject({ mode: "trace", wordId: "apa", grapheme: "a", display: "A", letterIndex: 0, strokeIndex: 0 });
    const glyph = TRACE_GLYPHS["a"]!;
    const leg0 = glyph.strokes[0]!;
    const leg1 = glyph.strokes[1]!;
    const crossbar = glyph.strokes[2]!;
    const meta = await currentStageMeta(page);
    await clearAudioLog(page);

    // Press at the start of leg 1, draw up to the apex and straight down leg 2 — NO mouse.up() in between.
    const [startX, startY] = await toScreen(page, meta, leg0[0]![0], leg0[0]![1]);
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    for (const pts of [leg0, leg1]) {
      const first = pts === leg0 ? 2 : 1; // apex sample is shared by both legs
      for (let k = first; k < pts.length; k += 2) {
        const [px, py] = await toScreen(page, meta, pts[k]![0], pts[k]![1]);
        await page.mouse.move(px, py, { steps: 1 });
      }
      const last = pts[pts.length - 1]!;
      const [lx, ly] = await toScreen(page, meta, last[0], last[1]);
      await page.mouse.move(lx, ly, { steps: 1 });
    }
    await page.mouse.up();
    await page.waitForTimeout(80);

    st = await getState(page);
    expect(st.scene.strokeIndex).toBe(2); // both legs committed; crossbar is next
    expect(st.scene.completed).toBe(false); // full letter still needs the crossbar
    expect(st.scene.completedLetters).toBe(0);
    expect(st.scene.letterLocked).toBe(false);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);
    await snap(page, "trace-03-both-legs-one-go");

    // Crossbar completes A with no letter-sound playback and the next letter P becomes ready.
    await dragAlongStroke(page, meta, crossbar);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completedLetters >= 1, null, { timeout: 5000 });
    await expect.poll(async () => ((await getState(page)).audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);
    await page.waitForFunction(
      () => {
        const s = (window as any).__szovarazs.getState().scene;
        return !s.letterLocked && s.letterIndex === 1;
      },
      null,
      { timeout: 6000 },
    );
    st = await getState(page);
    expect(st.scene.grapheme).toBe("p");
    expect(st.scene.completed).toBe(false);
    expect(errors).toEqual([]);
  });

  test("O loop is traced counterclockwise from the top (clockwise arc does not advance), then top-to-bottom acute completes Ó", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await seedProgress(
      page,
      {},
      {},
      {
        otthon: { points: 5 },
        allatok: { points: 0, modeBag: ["trace", "trace", "order", "match", "order"] },
      },
    );
    await openApp(page);
      await enterIsland(page, "allatok");
    await enterIslandGame(page);

    let st = await getState(page);
    expect(st.scene).toMatchObject({ mode: "trace", wordId: "lo", grapheme: "l" });
    await traceCurrentLetter(page);
    st = await getState(page);
    expect(st.scene).toMatchObject({ completedLetters: 1, grapheme: "ó", display: "Ó" });
    await clearAudioLog(page);

    // Attempt a clockwise arc from the top toward the right side of the O loop.
    const stroke = TRACE_GLYPHS["ó"]!.strokes[0]!;
    const xs = stroke.map((p) => p[0]);
    const ys = stroke.map((p) => p[1]);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const rx = (maxX - minX) / 2;
    const ry = (maxY - minY) / 2;
    const cwPts: Pt[] = Array.from({ length: 13 }, (_, i) => {
      const a = ((-90 + i * 10) * Math.PI) / 180;
      return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry] as const;
    });
    const meta = await currentStageMeta(page);
    await dragAlongStroke(page, meta, cwPts);
    await page.waitForTimeout(150);

    st = await getState(page);
    expect(st.scene.completedLetters).toBe(1);
    expect(st.scene.grapheme).toBe("ó");
    // At most a tiny lookahead-bounded creep; clockwise motion never completes O.
    expect(Number(st.scene.strokeProgress)).toBeLessThan(stroke.length * 0.4);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);

    // Counterclockwise loop + acute completes Ó without repeating its start sound.
    await traceCurrentLetter(page);
    st = await getState(page);
    expect(st.scene.completed).toBe(true);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);
    await snap(page, "trace-o-counterclockwise-lo");
    expect(errors).toEqual([]);
  });

  test("Ő traces counterclockwise loop plus two top-to-bottom double-acute strokes (left then right) in sütő", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    const metOtherSeven = Object.fromEntries(
      ["alma", "korte", "malna", "viz", "cukor", "tok", "banan"].map((id) => [id, { met: true, summoned: 1 }]),
    );
    await seedProgress(
      page,
      { finomsagok: metOtherSeven },
      {},
      {
        otthon: { points: 5 },
        allatok: { points: 5 },
        finomsagok: { points: 0, modeBag: ["trace", "trace", "order", "match", "order"] },
      },
    );
    await openApp(page);
      await enterIsland(page, "finomsagok");
    await enterIslandGame(page);

    let st = await getState(page);
    expect(st.scene).toMatchObject({ mode: "trace", wordId: "suto", graphemes: ["s", "ü", "t", "ő"], grapheme: "s" });
    await traceCurrentLetter(page);
    st = await getState(page);
    expect(st.scene).toMatchObject({ completedLetters: 1, grapheme: "ü", display: "Ü" });
    await traceCurrentLetter(page);
    st = await getState(page);
    expect(st.scene).toMatchObject({ completedLetters: 2, grapheme: "t", display: "T" });
    await traceCurrentLetter(page);
    st = await getState(page);
    expect(st.scene).toMatchObject({ completedLetters: 3, grapheme: "ő", display: "Ő" });
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);
    await clearAudioLog(page);
    await traceCurrentLetter(page);
    st = await getState(page);
    expect(st.scene.wordId).toBe("suto");
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);
    await snap(page, "trace-double-acute-suto");
    expect(errors).toEqual([]);
  });
});

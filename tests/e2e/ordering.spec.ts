import { test, expect, type Page } from "@playwright/test";
import {
  MODE_BAGS,
  clearAudioLog,
  dragCurrentOrderWord,
  dragNextCorrectOrderTile,
  dragOrderTileTo,
  dragWrongOrderTileToSlots,
  enterIsland,
  enterIslandGame,
  expectAudioContains,
  getState,
  openApp,
  screenPoint,
  seedProgress,
  snap,
  tapHotspot,
  tapOrderIcon,
  waitScene,
  wakeTitleToMap,
} from "./helpers.ts";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

test.describe("Letter ordering mini-game", () => {
  test("drag-only, wrong bounce, quiet return, hints, phoneme per locked tile, word reveal and point", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await seedProgress(page, { otthon: {} }, {}, { otthon: { points: 0, modeBag: [...MODE_BAGS.orderFirst] } });
    await openApp(page);
    await wakeTitleToMap(page);
    await enterIsland(page, "otthon");
    await enterIslandGame(page);

    let st = await getState(page);
    expect(st.scene).toMatchObject({
      mode: "order",
      index: 0,
      roundIds: ["mama", "apa", "baba"],
      roundModes: ["order", "order", "trace"],
      wordId: "mama",
      text: "mama",
      graphemes: ["m", "a", "m", "a"],
      completedLetters: 0,
      points: 0,
      targetPoints: 5,
      completed: false,
      orderLocked: false,
      nextGrapheme: "m",
    });
    const target = st.scene.graphemes as string[];
    const tiles = st.scene.trayTiles as Array<{ id: string; value: string; x: number; y: number }>;
    expect(tiles).toHaveLength(4);
    expect(tiles.map((t) => t.value)).toEqual(expect.arrayContaining(target));
    expect(tiles.map((t) => t.value)).not.toEqual(target); // never starts already solved
    expect((st.scene.orderSlots as any[]).map((s) => s.grapheme)).toEqual(target);
    expect(st.hotspots.some((h: any) => h.id === "order-icon")).toBe(true);
    expect(st.hotspots.some((h: any) => h.id === "order-tray")).toBe(true);
    await snap(page, "order-01-start");

    // Drag-only: tapping/clicking a tile does nothing (no placement, no drag, no phoneme).
    await clearAudioLog(page);
    const firstTilePoint = await screenPoint(page, tiles[0]!.x, tiles[0]!.y);
    await page.mouse.click(firstTilePoint.x, firstTilePoint.y);
    await page.waitForTimeout(250);
    st = await getState(page);
    expect(st.scene.completedLetters).toBe(0);
    expect(st.scene.draggingTileId).toBeNull();
    expect(st.scene.trayTiles).toHaveLength(4);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);

    // Wrong letter dropped on the bottom field: soft SFX, no phoneme, returns to tray.
    await clearAudioLog(page);
    const wrongValue = await dragWrongOrderTileToSlots(page);
    expect(wrongValue).not.toBe("m");
    await page.waitForFunction(() => {
      const s = (window as any).__szovarazs.getState().scene;
      return s.orderWrongTries === 1 && !s.orderLocked && s.draggingTileId === null;
    }, null, { timeout: 5000 });
    st = await getState(page);
    expect(st.scene.completedLetters).toBe(0);
    expect(st.scene.points).toBe(0);
    expect(st.scene.trayTiles).toHaveLength(4);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);
    expect(st.audio.log).toContain("sfx:ui_oops");
    expect(st.progress.islands.otthon.words.mama.met).toBe(false);
    await snap(page, "order-02-wrong-returned");

    // Dropping a tile outside the bottom field returns quietly (no oops, no phoneme, not locked).
    await clearAudioLog(page);
    const quietTile = (st.scene.trayTiles as any[])[0];
    await dragOrderTileTo(page, quietTile.id, 640, 205);
    await page.waitForFunction(() => {
      const s = (window as any).__szovarazs.getState().scene;
      return !s.orderLocked && s.draggingTileId === null;
    }, null, { timeout: 5000 });
    st = await getState(page);
    expect(st.scene.completedLetters).toBe(0);
    expect(st.scene.orderWrongTries).toBe(1);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);
    expect(st.audio.log.filter((l: string) => l === "sfx:ui_oops")).toEqual([]); // quiet return plays no oops
    expect(st.scene.trayTiles).toHaveLength(4);

    // Idle ~6s hint: silent visual only (no phoneme, no auto placement, no progress).
    await clearAudioLog(page);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.hinted === true, null, { timeout: 9000 });
    await page.waitForTimeout(300);
    st = await getState(page);
    expect(st.scene.hintsShown).toBeGreaterThanOrEqual(1);
    expect(st.scene.completedLetters).toBe(0);
    expect((st.scene.trayTiles as any[])).toHaveLength(4);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);
    await snap(page, "order-03-idle-hint");

    // Tapping the object picture speaks the word and counts as a hint (still 0 points lost later).
    await clearAudioLog(page);
    await tapOrderIcon(page);
    await expectAudioContains(page, "voice:word:mama:normal");
    st = await getState(page);
    expect(st.scene.hinted).toBe(true);
    expect(st.scene.hintsShown).toBeGreaterThanOrEqual(2);
    expect(st.scene.completedLetters).toBe(0);
    expect(st.scene.points).toBe(0);
    await snap(page, "order-04-icon-word-hint");

    // Correct tiles one at a time: each locks left-to-right and plays its pure phoneme.
    await clearAudioLog(page);
    for (let i = 0; i < target.length; i += 1) {
      await dragNextCorrectOrderTile(page);
      st = await getState(page);
      expect(st.scene.completedLetters).toBe(i + 1);
      await expect.poll(async () => ((await getState(page)).audio.log as string[]).filter((l) => l.startsWith("ph:")).length, { timeout: 4000 }).toBe(i + 1);
      if (i < target.length - 1) {
        expect(st.scene.points).toBe(0);
        expect(st.progress.islands.otthon.words.mama.met).toBe(false);
        await page.waitForFunction((want) => {
          const s = (window as any).__szovarazs.getState().scene;
          return !s.orderLocked && s.completedLetters === want && !s.completed;
        }, i + 1, { timeout: 5000 });
        await snap(page, `order-05-placed-${i + 1}`);
      }
    }
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completed === true, null, { timeout: 5000 });
    st = await getState(page);
    expect(st.scene.placedGraphemes).toEqual(target);
    expect(st.scene.points).toBe(1);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual(["ph:m", "ph:a", "ph:m", "ph:a"]);
    expect(st.progress.islands.otthon.words.mama.met).toBe(true);
    expect(st.progress.islands.otthon.words.mama.hinted).toBeGreaterThanOrEqual(1); // hints used, still full point + awakened
    expect(st.progress.islands.otthon.points).toBe(1);
    const saved = await page.evaluate(() => JSON.parse(window.localStorage.getItem("szovarazs.progress.v2") ?? "{}"));
    expect(saved.islands.otthon.mama.met).toBe(true);
    expect(saved.islandGoals.otthon.points).toBe(1);

    // Word completion reveal: object above fields cheers, word audio plays, phrase + signature.
    await expect.poll(async () => (await getState(page)).hotspots.some((h: any) => h.id === "object-hatched"), { timeout: 5000 }).toBe(true);
    st = await getState(page);
    const hatched = st.hotspots.find((h: any) => h.id === "object-hatched");
    expect(hatched).toMatchObject({ x: 640, y: 132 });
    await expectAudioContains(page, "voice:word:mama:slow");
    await expectAudioContains(page, "voice:word:mama:normal");
    await expectAudioContains(page, "voice:word:mama:phrase");
    await expectAudioContains(page, "sfx:ui_hatch");
    await expectAudioContains(page, "sfx:twinkle");
    await page.waitForTimeout(450);
    await snap(page, "order-06-word-complete-reveal");

    // Tapping the completed object picture just replays the word (not another hint count).
    const hintCount = st.scene.hintsShown;
    await clearAudioLog(page);
    await tapOrderIcon(page);
    await expectAudioContains(page, "voice:word:mama:normal");
    st = await getState(page);
    expect(st.scene.hintsShown).toBe(hintCount);

    // Next challenge is still ordering (apa) and scrambled; points persist.
    await page.waitForFunction(() => (window as any).__szovarazs.getState().hotspots.some((h: any) => h.id === "next-arrow"), null, { timeout: 20_000 });
    await tapHotspot(page, "next-arrow");
    await page.waitForFunction(() => {
      const s = (window as any).__szovarazs.getState().scene;
      return s.index === 1 && s.wordId === "apa" && s.mode === "order" && !s.completed;
    }, null, { timeout: 10000 });
    st = await getState(page);
    expect(st.scene.points).toBe(1);
    expect((st.scene.trayTiles as any[]).map((t) => t.value)).not.toEqual(["a", "p", "a"]);
    await snap(page, "order-07-next-word-apa");

    // Completing the second ordering word earns point 2.
    await clearAudioLog(page);
    await dragCurrentOrderWord(page);
    st = await getState(page);
    expect(st.scene.completed).toBe(true);
    expect(st.scene.points).toBe(2);
    expect(st.progress.islands.otthon.words.apa.met).toBe(true);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual(["ph:a", "ph:p", "ph:a"]);

    // Challenge 3 switches to tracing from the bag (baba).
    await page.waitForFunction(() => (window as any).__szovarazs.getState().hotspots.some((h: any) => h.id === "next-arrow"), null, { timeout: 20_000 });
    await tapHotspot(page, "next-arrow");
    await page.waitForFunction(() => {
      const s = (window as any).__szovarazs.getState().scene;
      return s.index === 2 && s.wordId === "baba" && s.mode === "trace" && !s.completed;
    }, null, { timeout: 10000 });
    st = await getState(page);
    expect(st.scene.points).toBe(2);
    expect(st.hotspots.some((h: any) => h.id === "trace-stage")).toBe(true);
    await page.waitForTimeout(300);
    await snap(page, "order-08-switch-to-tracing");

    // Leave mid-round from the switching point: point/words kept on the island.
    await tapHotspot(page, "back-to-island");
    await waitScene(page, "Island");
    st = await getState(page);
    expect(st.scene).toMatchObject({ points: 2, metCount: 2, roundDone: null });
    expect(st.hotspots.some((h: any) => h.id === "activity:island-game")).toBe(true);
    expect(errors).toEqual([]);
  });
});

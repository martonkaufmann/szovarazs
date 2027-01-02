import { test, expect, type Page } from "@playwright/test";
import {
  MODE_BAGS,
  canvasMapping,
  clearAudioLog,
  dragCurrentOrderWord,
  mapCanvasPoint,
  dragNextCorrectOrderTile,
  dragOrderTileTo,
  dragOrderTileToSlot,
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
  tapOrderSpeaker,
  waitScene,
} from "./helpers.ts";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

test.describe("Letter ordering mini-game", () => {
  test("dragging, moving and placing a tile never plays letter-sound clips", async ({ page }) => {
    test.setTimeout(90_000);
    const errors = trackErrors(page);
    await seedProgress(page, { otthon: {} }, {}, { otthon: { points: 0, modeBag: [...MODE_BAGS.orderFirst] } });
    await openApp(page);
    await enterIsland(page, "otthon");
    await enterIslandGame(page);

    const st0 = await getState(page);
    expect(st0.scene).toMatchObject({ mode: "order", nextGrapheme: "a", completedLetters: 0 });
    const expected: string = st0.scene.nextGrapheme;
    const tile = (st0.scene.trayTiles as any[]).find((t) => t.value === expected);
    const slot = st0.scene.orderSlots?.[0];
    if (!tile || !slot) throw new Error("Missing next correct ordering tile or slot");
    const from = await screenPoint(page, tile.x, tile.y);
    const tiny = await screenPoint(page, tile.x + 2, tile.y);
    const moved = await screenPoint(page, tile.x + 14, tile.y);
    const to = await screenPoint(page, slot.x, st0.scene.slotBounds.y);

    await clearAudioLog(page);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.waitForTimeout(100);
    let st = await getState(page);
    expect(st.scene.draggingTileId).toBe(tile.id);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);

    // Tiny jitter under the drag threshold stays silent.
    await page.mouse.move(tiny.x, tiny.y, { steps: 1 });
    await page.waitForTimeout(100);
    st = await getState(page);
    expect(st.scene.draggingTileId).toBe(tile.id);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);

    // Crossing the drag threshold still produces no letter-sound playback.
    await page.mouse.move(moved.x, moved.y, { steps: 1 });
    await page.waitForTimeout(100);
    st = await getState(page);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);
    expect(st.scene.completedLetters).toBe(0);
    expect(st.scene.draggingTileId).toBe(tile.id);

    // More movement and placing the tile stay silent too.
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await page.waitForTimeout(100);
    st = await getState(page);
    expect(st.scene.completedLetters).toBe(0);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);
    await page.mouse.up();
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completedLetters >= 1, null, { timeout: 5000 });
    st = await getState(page);
    expect(st.scene.completedLetters).toBe(1);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("drag-only, silent letter movement, wrong bounce, quiet return, hints, word reveal and point", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await seedProgress(page, { otthon: {} }, {}, { otthon: { points: 0, modeBag: [...MODE_BAGS.orderFirst] } });
    await openApp(page, "?test=1&wakeMs=250&varazsHintMs=6000&nextDelayMs=5000&holdMs=300");
      await enterIsland(page, "otthon");
    await enterIslandGame(page);

    let st = await getState(page);
    expect(st.scene).toMatchObject({
      mode: "order",
      index: 0,
      roundIds: ["anya", "apa", "baba"],
      roundModes: ["order", "order", "trace"],
      wordId: "anya",
      text: "anya",
      graphemes: ["a", "ny", "a"],
      completedLetters: 0,
      points: 0,
      targetPoints: 5,
      completed: false,
      orderLocked: false,
      nextGrapheme: "a",
    });
    const target = st.scene.graphemes as string[];
    const tiles = st.scene.trayTiles as Array<{ id: string; value: string; x: number; y: number }>;
    expect(tiles).toHaveLength(3);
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
    expect(st.scene.trayTiles).toHaveLength(3);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);

    // Wrong letter dropped on the bottom field: only the soft SFX plays; no letter
    // sound, and the tray is NOT globally locked while that tile returns.
    await clearAudioLog(page);
    const wrongValue = await dragWrongOrderTileToSlots(page);
    expect(wrongValue).not.toBe("a");
    await page.waitForFunction(() => {
      const s = (window as any).__szovarazs.getState().scene;
      return s.orderWrongTries === 1 && s.draggingTileId === null;
    }, null, { timeout: 5000 });
    st = await getState(page);
    expect(st.scene.orderLocked).toBe(false);
    expect(st.scene.completedLetters).toBe(0);
    expect(st.scene.points).toBe(0);
    expect(st.scene.trayTiles).toHaveLength(3);
    expect((st.scene.trayTiles as any[]).some((t) => t.state === "returning")).toBe(true);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);
    expect(st.audio.log).toContain("sfx:ui_oops");
    expect(st.progress.islands.otthon.words.anya.met).toBe(false);
    // Wait until the wrong tile has bounced back to its tray spot for the next steps.
    await page.waitForFunction(() => {
      const s = (window as any).__szovarazs.getState().scene;
      return (s.trayTiles as any[]).every((t) => t.state === "tray");
    }, null, { timeout: 5000 });
    await snap(page, "order-02-wrong-returned");

    // Dropping a tile outside the bottom field returns quietly (no oops, no letter
    // sound, no global lock; only that tile briefly returns).
    await clearAudioLog(page);
    const quietTile = (st.scene.trayTiles as any[]).find((t) => t.state === "tray");
    await dragOrderTileTo(page, quietTile.id, 640, 205);
    await page.waitForFunction(() => {
      const s = (window as any).__szovarazs.getState().scene;
      return s.draggingTileId === null;
    }, null, { timeout: 5000 });
    st = await getState(page);
    expect(st.scene.orderLocked).toBe(false);
    expect(st.scene.completedLetters).toBe(0);
    expect(st.scene.orderWrongTries).toBe(1);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);
    expect(st.audio.log.filter((l: string) => l === "sfx:ui_oops")).toEqual([]); // quiet return plays no oops
    await page.waitForFunction(() => {
      const s = (window as any).__szovarazs.getState().scene;
      return (s.trayTiles as any[]).every((t) => t.state === "tray");
    }, null, { timeout: 5000 });
    expect((await getState(page)).scene.trayTiles).toHaveLength(3);

    // Repeated mistakes: a second wrong drop shows the top-icon hand hint immediately
    // without counting a revealed hint; the next idle cycle shows full hint visuals.
    const hintsBeforeWrong2 = (await getState(page)).scene.hintsShown as number;
    await clearAudioLog(page);
    await dragWrongOrderTileToSlots(page);
    await page.waitForFunction(() => {
      const s = (window as any).__szovarazs.getState().scene;
      return s.orderWrongTries === 2 && (s.trayTiles as any[]).every((t) => t.state === "tray");
    }, null, { timeout: 5000 });
    st = await getState(page);
    expect(st.scene.hintsShown).toBe(hintsBeforeWrong2);
    expect(st.scene.topHintTarget).toBe("order-icon");
    expect(st.scene.topHintHandActive).toBe(true);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);

    // Idle ~6s hint: silent visual only (no letter sound, no auto placement, no progress).
    await clearAudioLog(page);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.hinted === true, null, { timeout: 9000 });
    await page.waitForTimeout(300);
    st = await getState(page);
    expect(st.scene.hintsShown).toBeGreaterThanOrEqual(1);
    expect(st.scene.completedLetters).toBe(0);
    expect((st.scene.trayTiles as any[])).toHaveLength(3);
    expect(st.scene.topHintTarget).toBe("order-icon");
    expect(st.scene.topHintHandActive).toBe(true);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);
    await snap(page, "order-03-idle-hint");

    // Tapping the object picture speaks the word, counts as a hint and clears the hand.
    await clearAudioLog(page);
    await tapOrderIcon(page);
    await expectAudioContains(page, "voice:word:anya:normal");
    st = await getState(page);
    expect(st.scene.hinted).toBe(true);
    expect(st.scene.hintsShown).toBeGreaterThanOrEqual(2);
    expect(st.scene.completedLetters).toBe(0);
    expect(st.scene.points).toBe(0);
    expect(st.scene.topHintTarget).toBeNull();
    expect(st.scene.topHintHandActive).toBe(false);
    await snap(page, "order-04-icon-word-hint");

    // Correct tiles one at a time: each drag is silent, locks left-to-right
    // immediately and never blocks the next letter.
    await clearAudioLog(page);
    for (let i = 0; i < target.length; i += 1) {
      await dragNextCorrectOrderTile(page);
      st = await getState(page);
      expect(st.scene.completedLetters).toBe(i + 1);
      expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);
      if (i < target.length - 1) {
        expect(st.scene.orderLocked).toBe(false);
        expect(st.scene.points).toBe(0);
        expect(st.progress.islands.otthon.words.anya.met).toBe(false);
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
    await expect
      .poll(async () => ((await getState(page)).audio.log as string[]).filter((l) => l.startsWith("ph:")))
      .toEqual([]);
    expect(st.progress.islands.otthon.words.anya.met).toBe(true);
    expect(st.progress.islands.otthon.words.anya.hinted).toBeGreaterThanOrEqual(1); // hints used, still full point + awakened
    expect(st.progress.islands.otthon.points).toBe(1);
    const saved = await page.evaluate(() => JSON.parse(window.localStorage.getItem("szovarazs.progress.v2") ?? "{}"));
    expect(saved.islands.otthon.anya.met).toBe(true);
    expect(saved.islandGoals.otthon.points).toBe(1);

    // Tapping the completed word icon while the required completion phrase audio
    // is playing must not interrupt the sequence or suppress next-arrow.
    await page.waitForFunction(() => (window as any).__szovarazs.getState().audio.log.includes("voice:word:anya:phrase"), null, { timeout: 3000 });
    await tapOrderIcon(page);

    // Word completion reveal: object above fields cheers, word audio plays, phrase + signature.
    await page.waitForFunction(() => ((window as any).__szovarazs.getState().scene.fireworksPlayed ?? 0) >= 1, null, { timeout: 6000 });
    await page.waitForTimeout(550);
    await snap(page, "fireworks-02-order-reveal");
    await expect.poll(async () => (await getState(page)).hotspots.some((h: any) => h.id === "object-hatched"), { timeout: 5000 }).toBe(true);
    st = await getState(page);
    const hatched = st.hotspots.find((h: any) => h.id === "object-hatched");
    expect(hatched).toMatchObject({ x: 598, y: 132 });
    expect(st.scene.fireworksPlayed).toBe(1);
    await expectAudioContains(page, "sfx:ui_sparkle");
    await expectAudioContains(page, "voice:word:anya:phrase");
    await expectAudioContains(page, "sfx:ui_hatch");
    await expectAudioContains(page, "sfx:twinkle");
    await expect
      .poll(async () => ((await getState(page)).audio.log as string[]).filter((l) => l.startsWith("voice:word:anya:")))
      .toEqual(["voice:word:anya:phrase"]);
    await snap(page, "order-06-word-complete-reveal");

    // Wait for the completion phrase to finish (next-arrow), then tapping the
    // completed object picture just replays the word (not another hint count).
    await page.waitForFunction(
      () => (window as any).__szovarazs.getState().hotspots.some((h: any) => h.id === "next-arrow"),
      null,
      { timeout: 10_000 },
    );
    const hintCount = st.scene.hintsShown;
    await clearAudioLog(page);
    await tapOrderIcon(page);
    await expectAudioContains(page, "voice:word:anya:normal");
    st = await getState(page);
    expect(st.scene.hintsShown).toBe(hintCount);
    // Replaying a completed word never fires the completion fireworks again.
    expect(st.scene.fireworksPlayed).toBe(1);
    expect((st.audio.log as string[]).filter((l) => l === "sfx:ui_sparkle")).toEqual([]);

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
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);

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

  test("any letter can be placed first, but only in its own empty slot", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await seedProgress(
      page,
      { finomsagok: {} },
      { unlockAll: true },
      { finomsagok: { points: 0, modeBag: [...MODE_BAGS.orderFirst] } },
    );
    await openApp(page, "?test=1&wakeMs=250&varazsHintMs=800&nextDelayMs=350&holdMs=300");
    await enterIsland(page, "finomsagok");
    await enterIslandGame(page);

    let st = await getState(page);
    expect(st.scene).toMatchObject({ mode: "order", wordId: "alma", graphemes: ["a", "l", "m", "a"] });
    expect(st.hotspots.map((h: any) => h.id)).toEqual(expect.arrayContaining(["order-icon", "order-speaker"]));
    expect(st.scene.hintsShown).toBe(0);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("voice:"))).toEqual([]);

    // Before any timer fires, either part of the picture card speaks the word.
    await tapOrderSpeaker(page);
    await expectAudioContains(page, "voice:word:alma:normal");
    await expect.poll(async () => (await getState(page)).scene.hintsShown).toBe(1);
    st = await getState(page);
    expect((st.audio.log as string[]).filter((l) => l === "voice:word:alma:normal")).toHaveLength(1);
    expect(st.scene.hintsShown).toBe(1);
    expect(st.scene.topHintHandActive).toBe(false);
    expect(st.scene.completedLetters).toBe(0);
    expect(st.scene.points).toBe(0);
    await clearAudioLog(page);
    await tapOrderIcon(page);
    await expectAudioContains(page, "voice:word:alma:normal");
    await expect.poll(async () => (await getState(page)).scene.hintsShown).toBe(2);
    st = await getState(page);
    expect((st.audio.log as string[]).filter((l) => l === "voice:word:alma:normal")).toHaveLength(1);
    expect(st.scene.completedLetters).toBe(0);

    const waitTray = async (): Promise<void> => {
      await page.waitForFunction(() => {
        const s = (window as any).__szovarazs.getState().scene;
        return s.draggingTileId === null && (s.trayTiles as any[]).every((t) => t.state === "tray");
      }, null, { timeout: 5000 });
    };
    const trayTile = async (value: string): Promise<{ id: string }> => {
      const s = (await getState(page)).scene;
      const tile = (s.trayTiles as any[]).find((t) => t.value === value && t.state === "tray");
      if (!tile) throw new Error(`No tray tile "${value}"`);
      return tile;
    };
    const filledMask = async (): Promise<boolean[]> =>
      ((await getState(page)).scene.orderSlots as any[]).map((s) => s.filled);

    // Wrong letter directly on an empty but incorrect slot wiggles back.
    let tile = await trayTile("a");
    await dragOrderTileToSlot(page, tile.id, 1);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.orderWrongTries === 1, null, { timeout: 5000 });
    await waitTray();
    st = await getState(page);
    expect(st.scene.completedLetters).toBe(0);
    expect(st.scene.points).toBe(0);
    expect(await filledMask()).toEqual([false, false, false, false]);

    // Dropping in the gap between slots returns quietly and does not count as a mistake.
    tile = await trayTile("l");
    await dragOrderTileTo(page, tile.id, 640, st.scene.slotBounds.y);
    await waitTray();
    st = await getState(page);
    expect(st.scene.orderWrongTries).toBe(1);
    expect(st.scene.completedLetters).toBe(0);

    // M goes straight into slot 3 without filling slots 1 or 2.
    tile = await trayTile("m");
    await dragOrderTileToSlot(page, tile.id, 2);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completedLetters === 1, null, { timeout: 5000 });
    st = await getState(page);
    expect(await filledMask()).toEqual([false, false, true, false]);
    expect(st.scene.completed).toBe(false);
    expect(st.scene.points).toBe(0);
    // Idle hint suggests the leftmost remaining letter, without taking away free choice.
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.hinted === true, null, { timeout: 5000 });
    st = await getState(page);
    expect(st.scene.nextGrapheme).toBe("a");
    expect(st.scene.completed).toBe(false);

    // The final-position A can be placed before the L and first A.
    tile = await trayTile("a");
    await dragOrderTileToSlot(page, tile.id, 3);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completedLetters === 2, null, { timeout: 5000 });
    expect(await filledMask()).toEqual([false, false, true, true]);

    // The other A cannot overwrite the occupied final slot.
    tile = await trayTile("a");
    await dragOrderTileToSlot(page, tile.id, 3);
    await waitTray();
    st = await getState(page);
    expect(st.scene.orderWrongTries).toBe(1);
    expect(st.scene.completedLetters).toBe(2);
    expect(await filledMask()).toEqual([false, false, true, true]);

    tile = await trayTile("l");
    await dragOrderTileToSlot(page, tile.id, 1);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completedLetters === 3, null, { timeout: 5000 });
    st = await getState(page);
    expect(await filledMask()).toEqual([false, true, true, true]);
    expect(st.scene.completed).toBe(false);
    expect(st.scene.points).toBe(0);

    await clearAudioLog(page);
    tile = await trayTile("a");
    await dragOrderTileToSlot(page, tile.id, 0);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completed === true, null, { timeout: 5000 });
    st = await getState(page);
    expect(await filledMask()).toEqual([true, true, true, true]);
    expect(st.scene.completedLetters).toBe(4);
    expect(st.scene.points).toBe(1);
    expect(st.scene.placedGraphemes).toEqual(["a", "l", "m", "a"]);
    await expectAudioContains(page, "voice:word:alma:phrase");
    await expect
      .poll(async () => ((await getState(page)).audio.log as string[]).filter((l) => l.startsWith("voice:word:alma:")))
      .toEqual(["voice:word:alma:phrase"]);
    expect(errors).toEqual([]);
  });

  test("a digraph tile can be placed directly in its own slot without earlier slots", async ({ page }) => {
    test.setTimeout(90_000);
    const errors = trackErrors(page);
    await seedProgress(page, { otthon: {} }, {}, { otthon: { points: 0, modeBag: [...MODE_BAGS.orderFirst] } });
    await openApp(page);
    await enterIsland(page, "otthon");
    await enterIslandGame(page);

    let st = await getState(page);
    expect(st.scene).toMatchObject({ mode: "order", wordId: "anya", graphemes: ["a", "ny", "a"] });
    const ny = (st.scene.trayTiles as any[]).find((t) => t.value === "ny");
    if (!ny) throw new Error("Missing NY tile");
    await dragOrderTileToSlot(page, ny.id, 1);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completedLetters === 1, null, { timeout: 5000 });
    st = await getState(page);
    expect((st.scene.orderSlots as any[]).map((s) => s.filled)).toEqual([false, true, false]);
    expect(st.scene.completed).toBe(false);
    expect(st.scene.points).toBe(0);

    await dragCurrentOrderWord(page);
    st = await getState(page);
    expect((st.scene.orderSlots as any[]).every((s) => s.filled)).toBe(true);
    expect(st.scene.completed).toBe(true);
    expect(st.scene.points).toBe(1);
    expect(errors).toEqual([]);
  });

  test("next letters are immediately placeable after wrong drops and with no letter-sound waits", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await seedProgress(page, { otthon: {} }, {}, { otthon: { points: 0, modeBag: [...MODE_BAGS.orderFirst] } });
    await openApp(page);
      await enterIsland(page, "otthon");
    await enterIslandGame(page);
    await snap(page, "order-09-no-delay-start");

    // Use single-step drags so gesture overhead doesn't hide the true in-app
    // lock behavior being tested here.
    const dragFastNextCorrect = async (): Promise<void> => {
      const expVal = (await getState(page)).scene.nextGrapheme as string;
      // A duplicate-letter tile from a wrong drop may still be returning; other tiles never wait.
      await page.waitForFunction(
        (val) => Boolean((window as any).__szovarazs?.getState()?.scene?.trayTiles?.some((t: any) => t.value === val && t.state === "tray")),
        expVal,
        { timeout: 4000 },
      );
      const s = await getState(page);
      const before = s.scene.completedLetters as number;
      const slot = (s.scene.orderSlots as any[]).find(
        (candidate) => !candidate.filled && (s.scene.trayTiles as any[]).some((t) => t.value === candidate.grapheme && t.state === "tray"),
      );
      const tile = (s.scene.trayTiles as any[]).find((t) => t.value === slot?.grapheme && t.state === "tray");
      if (!tile || !slot) throw new Error("Missing fast drag tile/slot");
      const mapping = await canvasMapping(page);
      const from = mapCanvasPoint(mapping, tile.x, tile.y);
      const to = mapCanvasPoint(mapping, slot.x, s.scene.slotBounds.y);
      await page.mouse.move(from.x, from.y);
      await page.mouse.down();
      await page.mouse.move(to.x, to.y, { steps: 1 });
      await page.mouse.up();
      await page.waitForFunction(
        (want) => {
          const state = (window as any).__szovarazs?.getState();
          if (!state || state.activeScene !== "IslandGame") return true;
          return state.scene.completedLetters >= want;
        },
        before + 1,
        { timeout: 4000 },
      );
    };

    // 1) Wrong drop does not block grabbing and placing the next letter.
    await clearAudioLog(page);
    await dragWrongOrderTileToSlots(page);
    await page.waitForFunction(() => {
      const s = (window as any).__szovarazs.getState().scene;
      return s.orderWrongTries === 1 && s.draggingTileId === null;
    }, null, { timeout: 5000 });
    let st = await getState(page);
    expect(st.scene.orderLocked).toBe(false);
    expect((st.scene.trayTiles as any[]).some((t) => t.state === "returning")).toBe(true);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);

    // Immediately (while the wrong tile is still returning) place the first letter.
    await dragFastNextCorrect();
    st = await getState(page);
    expect(st.scene.completedLetters).toBe(1);
    expect(st.scene.orderLocked).toBe(false);

    // 2) Remaining letters are placed back-to-back with no letter-sound delays.
    const target = st.scene.graphemes as string[];
    const rapidStart = Date.now();
    for (let i = 1; i < target.length; i += 1) {
      await dragFastNextCorrect();
      st = await getState(page);
      expect(st.scene.completedLetters).toBe(i + 1);
      if (i < target.length - 1) {
        expect(st.scene.orderLocked).toBe(false);
        expect(st.scene.completed).toBe(false);
      }
    }
    // Non-blocking input is asserted via orderLocked=false + immediate placement above;
    // allow extra wall-clock margin on shared CI runners for CDP mouse round-trips.
    expect(Date.now() - rapidStart).toBeLessThan(process.env.GITHUB_ACTIONS ? 9000 : 1800);
    await snap(page, "order-10-rapid-placed");

    // Last letter still saves the point/word immediately and completes cleanly.
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completed === true, null, { timeout: 5000 });
    st = await getState(page);
    expect(st.scene.points).toBe(1);
    expect(st.scene.completedLetters).toBe(target.length);
    expect(st.progress.islands.otthon.words.anya.met).toBe(true);
    await expect
      .poll(async () => ((await getState(page)).audio.log as string[]).filter((l) => l.startsWith("ph:")))
      .toEqual([]);
    await expectAudioContains(page, "voice:word:anya:phrase");
    await expect
      .poll(async () => ((await getState(page)).audio.log as string[]).filter((l) => l.startsWith("voice:word:anya:")))
      .toEqual(["voice:word:anya:phrase"]);
    await snap(page, "order-11-rapid-complete-reveal");
    expect(errors).toEqual([]);
  });
});

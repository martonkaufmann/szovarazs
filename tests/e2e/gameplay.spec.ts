import { test, expect, type Page } from "@playwright/test";
import {
  MODE_BAGS,
  clearAudioLog,
  dragBackwardsFromFrontier,
  dragCurrentOrderWord,
  dragCurrentStrokeSegment,
  enterIsland,
  enterIslandGame,
  expectAudioContains,
  getState,
  openApp,
  pressAndDragCurrentStroke,
  releasePointer,
  seedProgress,
  snap,
  tapCurrentStroke,
  tapHotspot,
  traceCurrentLetter,
  traceWord,
  waitScene,
} from "./helpers.ts";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

test.describe("Islands map & unified island game (tracing)", () => {
  test("Boots straight to islands map with no wake screen; first tap unlocks audio; locked island refusal", async ({ page }) => {
    const errors = trackErrors(page);
    await openApp(page);
    expect(await page.locator("#boot-loader").count()).toBe(0);
    let st = await getState(page);
    expect(st.activeScene).toBe("Map");
    expect(st.scene.scene).toBe("Map");
    expect(st.audio.unlocked).toBe(false); // no gesture yet — audio still locked until first tap
    expect(st.hotspots.some((h: any) => h.id === "title-tap")).toBe(false);
    expect(st.hotspots.some((h: any) => h.id === "fullscreen-toggle")).toBe(true);
    expect(st.hotspots.some((h: any) => h.id === "adult-gate")).toBe(true);
    await snap(page, "01-map-initial");

    const islandHotspots = (st.hotspots as any[]).filter((h) => h.id.startsWith("island:"));
    expect(islandHotspots).toHaveLength(11);
    expect(islandHotspots.find((h) => h.id === "island:otthon").meta).toMatchObject({ unlocked: true, points: 0 });
    expect(islandHotspots.find((h) => h.id === "island:allatok").meta.unlocked).toBe(false);
    expect(islandHotspots.find((h) => h.id === "island:afrika").meta.unlocked).toBe(false);

    // Very first tap on a locked island: global pointerdown unlocks audio and the
    // locked-island Hungarian hint still plays without a wake screen.
    await clearAudioLog(page);
    await tapHotspot(page, "island:allatok");
    await expectAudioContains(page, "voice:ui:locked_island");
    await expect.poll(async () => (await getState(page)).audio.unlocked).toBe(true);
    expect((await getState(page)).activeScene).toBe("Map");
    // Subtle ocean ambience starts on Map after first-tap audio unlock.
    await expectAudioContains(page, "music:map");
    await snap(page, "02-map-locked-refusal");

    // Once the locked-island audio finishes, the hand demonstrates tapping the current
    // unfinished island (Otthon, 0/5 points) so the child knows where to continue.
    await page.waitForFunction(() => {
      const s = (window as any).__szovarazs.getState();
      return s.scene.activeIslandHintTarget === "otthon" && s.scene.activeIslandHintHandActive === true;
    }, null, { timeout: 9000 });
    st = await getState(page);
    expect(st.scene.activeIslandHintTarget).toBe("otthon");
    expect(st.hotspots.find((h: any) => h.id === "island:otthon").meta).toMatchObject({ unlocked: true, points: 0 });
    await page.waitForTimeout(550);
    await snap(page, "02b-map-locked-guide-hand");

    // Starting a barren (0-point) island from the map jumps straight into the game,
    // skipping the empty hub and its bottom start button.
    await tapHotspot(page, "island:otthon");
    await waitScene(page, "IslandGame");
    await page.waitForTimeout(450);
    st = await getState(page);
    expect(st.scene).toMatchObject({ islandId: "otthon", points: 0 });
    expect(["trace", "order", "match"]).toContain(st.scene.mode);
    expect(st.scene.wordId).toBeTruthy();
    expect(st.hotspots.some((h: any) => h.id === "activity:island-game")).toBe(false);
    expect(st.hotspots.some((h: any) => h.id === "back-map")).toBe(false);
    expect((st.hotspots as any[]).filter((h) => h.id.startsWith("object:"))).toHaveLength(0);
    expect(st.hotspots.some((h: any) => h.id === "pod")).toBe(false);
    expect(st.hotspots.some((h: any) => h.id.startsWith("activity:"))).toBe(false);
    // Entering island game switches from map ocean ambience to island music.
    await expectAudioContains(page, "music:otthon");
    await snap(page, "03-barren-island-direct-game");

    // Leaving the still-barren game via back returns to the map, not the empty hub.
    await tapHotspot(page, "back-to-island");
    await waitScene(page, "Map");
    expect((await getState(page)).activeScene).toBe("Map");
    // Returning to the map brings back the ocean ambience.
    await expect.poll(async () => {
      const logs = (await getState(page)).audio.log as string[];
      return logs.filter((l) => l.startsWith("music:")).at(-1);
    }, { timeout: 10_000 }).toBe("music:map");
    expect(errors).toEqual([]);
  });

  test("Tracing strict direction, no completion at 80%, finish completes letter, mixed round, points, awakening, round panel and album", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await seedProgress(page, { otthon: {} }, {}, { otthon: { points: 0, modeBag: [...MODE_BAGS.traceFirst] } });
    await openApp(page);
      await enterIsland(page, "otthon");
    await enterIslandGame(page);

    let st = await getState(page);
    expect(st.scene).toMatchObject({
      mode: "trace",
      index: 0,
      roundLength: 3,
      roundStartPoints: 0,
      points: 0,
      targetPoints: 5,
      practiceRound: false,
      roundIds: ["anya", "apa", "baba"],
      roundModes: ["trace", "trace", "order"],
      wordId: "anya",
      text: "anya",
      graphemes: ["a", "ny", "a"],
      syllables: ["a", "nya"],
      completedLetters: 0,
      letterIndex: 0,
      grapheme: "a",
      display: "A",
      letterLocked: false,
      completed: false,
    });
    expect(st.hotspots.some((h: any) => h.id === "pod")).toBe(false);
    const stage = (st.hotspots as any[]).find((h) => h.id === "trace-stage");
    expect(stage.meta).toMatchObject({ x: 640, y: 404, size: 430, dataSize: 360 });
    expect(stage.meta.scale).toBeCloseTo(430 / 360, 4);

    // Stationary tap on A draws nothing and plays no sound.
    await clearAudioLog(page);
    await tapCurrentStroke(page, 0.5);
    st = await getState(page);
    expect(st.scene.strokeCoverage).toBe(0);
    expect(st.scene.completed).toBe(false);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);
    await snap(page, "04a-tap-no-ink");

    // Strict start: drag from mid-stroke ignored.
    await clearAudioLog(page);
    await dragCurrentStrokeSegment(page, 0.45, 0.9);
    st = await getState(page);
    expect(st.scene.strokeCoverage).toBe(0);
    expect(st.scene.letterLocked).toBe(false);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);
    await snap(page, "04a2-wrong-start-ignored");

    // Partial drag from the start star: star follows finger, no early sound.
    await clearAudioLog(page);
    const dragged = await pressAndDragCurrentStroke(page, 0.2);
    st = await getState(page);
    expect(st.scene.strokeCoverage).toBeGreaterThan(0.05);
    expect(st.scene.strokeCoverage).toBeLessThan(0.5);
    expect(st.scene.traceStar.visible).toBe(true);
    expect(Math.hypot(st.scene.traceStar.x - dragged.x, st.scene.traceStar.y - dragged.y)).toBeLessThan(10);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);
    await snap(page, "04b-star-follows-finger");
    await releasePointer(page);
    st = await getState(page);
    const partialCoverage = st.scene.strokeCoverage as number;
    expect(partialCoverage).toBeGreaterThan(0.05);

    // Strict direction: dragging backwards from the frontier adds nothing.
    await dragBackwardsFromFrontier(page);
    st = await getState(page);
    expect(st.scene.strokeCoverage).toBeCloseTo(partialCoverage, 2);
    expect(st.scene.completed).toBe(false);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);

    // Stopping at 80% of A's crossbar must NOT auto-complete or play the phoneme.
    await clearAudioLog(page);
    await traceCurrentLetter(page, { stopLastStrokeAtFraction: 0.8 });
    st = await getState(page);
    expect(st.scene.completedLetters).toBe(0);
    expect(st.scene.letterIndex).toBe(0);
    expect(st.scene.grapheme).toBe("a");
    expect(st.scene.completed).toBe(false);
    expect(st.scene.strokeCoverage).toBeGreaterThan(0.6);
    expect(st.scene.strokeCoverage).toBeLessThan(0.95);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);

    // Tracing the remaining tail completes A, plays its pure phoneme and fills its slot.
    await clearAudioLog(page);
    await traceCurrentLetter(page);
    st = await getState(page);
    expect(st.scene.completedLetters).toBe(1);
    expect(st.scene.letterIndex).toBe(1);
    expect(st.scene.grapheme).toBe("ny");
    expect(st.scene.display).toBe("NY");
    expect(st.scene.letterLocked).toBe(false);
    expect(st.scene.points).toBe(0); // challenge not complete yet
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual(["ph:a"]);
    await snap(page, "05-first-letter-done");

    // Trace the remaining NY, A. Challenge completion awards 1 point + awakens anya.
    await clearAudioLog(page);
    for (let i = 1; i < 3; i += 1) await traceCurrentLetter(page);
    st = await getState(page);
    expect(st.scene.completed).toBe(true);
    expect(st.scene.completedLetters).toBe(3);
    expect(st.scene.points).toBe(1);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual(["ph:ny", "ph:a"]);
    await page.waitForFunction(() => ((window as any).__szovarazs.getState().scene.fireworksPlayed ?? 0) >= 1, null, { timeout: 6000 });
    await page.waitForTimeout(550);
    await snap(page, "fireworks-01-trace-reveal");
    const hatched = await expect.poll(async () => (await getState(page)).hotspots.some((h: any) => h.id === "object-hatched"), { timeout: 5000 }).toBe(true);
    void hatched;
    st = await getState(page);
    const objHotspot = (st.hotspots as any[]).find((h) => h.id === "object-hatched");
    // Revealed object sits centred over the last traced letter inside the trace card.
    expect(objHotspot).toMatchObject({ x: 640, y: 404 });
    expect(objHotspot.y).toBeGreaterThan(stage.meta.top);
    expect(objHotspot.y).toBeLessThan(stage.meta.top + stage.meta.size);
    expect(st.scene.fireworksPlayed).toBe(1);
    await expectAudioContains(page, "voice:word:anya:slow");
    await expectAudioContains(page, "voice:word:anya:normal");
    await expectAudioContains(page, "voice:word:anya:phrase");
    await expectAudioContains(page, "sfx:ui_hatch");
    await expectAudioContains(page, "sfx:twinkle");
    await expectAudioContains(page, "sfx:ui_sparkle");
    expect(st.progress.islands.otthon.words.anya.met).toBe(true);
    expect(st.progress.islands.otthon.points).toBe(1);
    const savedAfterFirst = await page.evaluate(() => JSON.parse(window.localStorage.getItem("szovarazs.progress.v2") ?? "{}"));
    expect(savedAfterFirst.islands.otthon.anya.met).toBe(true);
    expect(savedAfterFirst.islandGoals.otthon.points).toBe(1);
    await snap(page, "06-anya-reveal-above-last-letter");

    // Go to next challenge (apa, tracing) using next-arrow.
    await page.waitForFunction(() => (window as any).__szovarazs.getState().hotspots.some((h: any) => h.id === "next-arrow"), null, { timeout: 20_000 });
    await tapHotspot(page, "next-arrow");
    await page.waitForFunction(() => {
      const s = (window as any).__szovarazs.getState().scene;
      return s.index === 1 && s.wordId === "apa" && s.mode === "trace" && !s.completed;
    }, null, { timeout: 10_000 });
    await clearAudioLog(page);
    await traceWord(page);
    st = await getState(page);
    expect(st.scene.completed).toBe(true);
    expect(st.scene.points).toBe(2);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual(["ph:a", "ph:p", "ph:a"]);
    expect(st.progress.islands.otthon.words.apa.met).toBe(true);
    await expectAudioContains(page, "voice:word:apa:slow");
    await expectAudioContains(page, "voice:word:apa:normal");

    // Challenge 3 is ordering (baba) from the mode bag.
    await page.waitForFunction(() => (window as any).__szovarazs.getState().hotspots.some((h: any) => h.id === "next-arrow"), null, { timeout: 20_000 });
    await tapHotspot(page, "next-arrow");
    await page.waitForFunction(() => {
      const s = (window as any).__szovarazs.getState().scene;
      return s.index === 2 && s.wordId === "baba" && s.mode === "order" && !s.completed;
    }, null, { timeout: 10_000 });
    await snap(page, "07-mixed-round-ordering-challenge");
    await clearAudioLog(page);
    await dragCurrentOrderWord(page);
    st = await getState(page);
    expect(st.scene.completed).toBe(true);
    expect(st.scene.points).toBe(3);
    expect(st.progress.islands.otthon.words.baba.met).toBe(true);
    await expectAudioContains(page, "voice:word:baba:slow");
    await expectAudioContains(page, "voice:word:baba:normal");

    // Round complete (3 challenges, not all 8 done): NO extra card and NO duplicate play icons.
    // The single play icon (activity:island-game) is not there immediately so unlocked things
    // shine first; home button never exists anywhere on the island screen.
    await waitScene(page, "Island", 25_000);
    st = await getState(page);
    expect(st.scene).toMatchObject({ roundDone: "island-game", roundMilestone: false, points: 3, metCount: 3, islandComplete: false, panelVisible: false, ctaPulseActive: false });
    expect(st.hotspots.some((h: any) => h.id === "activity:island-game")).toBe(false);
    expect(st.hotspots.some((h: any) => h.id === "round-continue")).toBe(false);
    expect(st.hotspots.some((h: any) => h.id === "round-map")).toBe(false);
    expect(st.hotspots.filter((h: any) => h.id.startsWith("object:"))).toHaveLength(3);
    await page.waitForTimeout(600);
    expect((await getState(page)).hotspots.some((h: any) => h.id === "activity:island-game")).toBe(false);

    // After a few seconds the single play icon fades in by itself (no box, no ABC icon, no second play icon).
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.ctaPulseActive === true, null, { timeout: 8000 });
    await page.waitForTimeout(800); // let alpha fade complete for clean screenshot
    st = await getState(page);
    const gpIds = st.hotspots.map((h: any) => h.id);
    expect(st.scene).toMatchObject({ freshWords: expect.arrayContaining(["anya", "apa", "baba"]), panelVisible: false, ctaPulseActive: true });
    expect(gpIds).toContain("activity:island-game");
    expect(gpIds).not.toContain("round-continue");
    expect(gpIds).not.toContain("round-map");
    expect(gpIds).toContain("back-map");
    expect(st.progress.stats.roundsCompleted).toBe(1);
    await expectAudioContains(page, "voice:word:baba:normal"); // from earlier challenge, no round_done card needed
    await snap(page, "08-island-single-play-fade");

    // Tapping the single play button -> next mixed round has the 2 remaining point challenges (match, then order).
    await tapHotspot(page, "activity:island-game");
    await waitScene(page, "IslandGame");
    await page.waitForFunction(() => {
      const s = (window as any).__szovarazs.getState().scene;
      return s.roundIds?.join(",") === "cica,hal";
    }, null, { timeout: 8000 });
    st = await getState(page);
    expect(st.scene).toMatchObject({
      roundLength: 2,
      roundStartPoints: 3,
      points: 3,
      roundModes: ["match", "order"],
      mode: "match",
      wordId: "cica",
    });

    // Back to island mid-round: no panel, earned point/word kept.
    await tapHotspot(page, "back-to-island");
    await waitScene(page, "Island");
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.roundDone === null, null, { timeout: 5000 });
    st = await getState(page);
    expect(st.scene).toMatchObject({ metCount: 3, points: 3, freshWords: [] });
    expect(st.hotspots.filter((h: any) => h.id.startsWith("object:"))).toHaveLength(3);
    await page.waitForTimeout(450);
    await snap(page, "09-island-3-met-3-points");

    // Island objects & album remain driven by awakened met words.
    await clearAudioLog(page);
    await tapHotspot(page, "object:anya");
    await expectAudioContains(page, "voice:word:anya:normal");
    await expectAudioContains(page, "sfx:twinkle");
    await tapHotspot(page, "album");
    await waitScene(page, "StickerAlbum");
    await page.waitForTimeout(400);
    st = await getState(page);
    expect([...st.scene.visibleWordIds].sort()).toEqual(["anya", "apa", "baba"]);
    expect((st.hotspots as any[]).filter((h) => h.id.startsWith("sticker:"))).toHaveLength(8);
    expect(st.hotspots.find((h: any) => h.id === "sticker:hal").meta.met).toBe(false);
    await clearAudioLog(page);
    await tapHotspot(page, "sticker:anya");
    await expectAudioContains(page, "voice:word:anya:normal");
    await snap(page, "10-sticker-album");
    await tapHotspot(page, "album-back");
    await waitScene(page, "Island");

    // Back to map: this island's 5-point meter shows 3 points; next island still locked.
    await tapHotspot(page, "back-map");
    await waitScene(page, "Map");
    await page.waitForTimeout(300);
    st = await getState(page);
    expect(st.hotspots.find((h: any) => h.id === "island:otthon").meta).toMatchObject({ unlocked: true, points: 3, met: 3 });
    expect(st.hotspots.find((h: any) => h.id === "island:allatok").meta.unlocked).toBe(false);
    expect(errors).toEqual([]);
  });

  test("Idle hint is silent, does not progress, and Szikra stays still (no pod needed)", async ({ page }) => {
    const errors = trackErrors(page);
    await seedProgress(page, { otthon: {} }, {}, { otthon: { points: 0, modeBag: [...MODE_BAGS.traceFirst] } });
    await openApp(page, "?test=1&varazsHintMs=500&nextDelayMs=350");
      await enterIsland(page, "otthon");
    await enterIslandGame(page);
    await clearAudioLog(page);
    const before = await getState(page);
    const mascotBefore = before.scene.mascot;
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.hinted === true, null, { timeout: 5000 });
    await page.waitForTimeout(450);
    const st = await getState(page);
    expect(st.scene.hintsShown).toBeGreaterThanOrEqual(1);
    expect(st.scene.completedLetters).toBe(0);
    expect(st.scene.completed).toBe(false);
    expect(st.scene.points).toBe(0);
    expect(st.scene.mascot).toEqual(mascotBefore);
    // Tracing has no tappable top icon, so no top-icon hand hint ever appears.
    expect(st.scene.topHintTarget).toBeNull();
    expect(st.scene.topHintHandActive).toBe(false);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);
    expect(st.progress.islands.otthon.words.anya.met).toBe(false);
    await snap(page, "07b-idle-hint-silent");
    expect(errors).toEqual([]);
  });
});

import { test, expect, type Page } from "@playwright/test";
import {
  clearAudioLog,
  dragBackwardsFromFrontier,
  dragCurrentStrokeSegment,
  enterActivity,
  enterIsland,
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
  wakeTitleToMap,
} from "./helpers.ts";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

test.describe("Title, map & Varázsszó", () => {
  test("Title wakes Szikra, unlocks audio, navigates map → island → locked states", async ({ page }) => {
    const errors = trackErrors(page);
    await openApp(page);
    expect(await page.locator("#boot-loader").count()).toBe(0);
    let st = await getState(page);
    expect(st.activeScene).toBe("Title");
    expect(st.audio.unlocked).toBe(false);
    await snap(page, "01-title");

    await tapHotspot(page, "title-tap");
    await waitScene(page, "Map");
    await page.waitForTimeout(450);
    st = await getState(page);
    expect(st.audio.unlocked).toBe(true);
    expect(st.audio.log).toContain("voice:ui:wake");
    expect(st.scene.scene).toBe("Map");

    const islandHotspots = (st.hotspots as any[]).filter((h) => h.id.startsWith("island:"));
    expect(islandHotspots).toHaveLength(6);
    expect(islandHotspots.find((h) => h.id === "island:otthon").meta.unlocked).toBe(true);
    expect(islandHotspots.find((h) => h.id === "island:allatok").meta.unlocked).toBe(false);

    // Locked island: gentle refusal, stay on map, spoken Hungarian hint.
    await clearAudioLog(page);
    await tapHotspot(page, "island:allatok");
    await page.waitForTimeout(300);
    expect((await getState(page)).activeScene).toBe("Map");
    await expectAudioContains(page, "voice:ui:locked_island");
    await snap(page, "02-map");

    await enterIsland(page, "otthon");
    st = await getState(page);
    expect(st.scene).toMatchObject({ islandId: "otthon", metCount: 0, roundDone: null });
    const activities = (st.hotspots as any[]).filter((h) => h.id.startsWith("activity:"));
    expect(activities.find((h) => h.id === "activity:varazsszo").meta.available).toBe(true);
    expect(activities.find((h) => h.id === "activity:melyik-szo").meta.available).toBe(false);
    expect(activities.find((h) => h.id === "activity:kincskereso").meta.available).toBe(false);
    expect((st.hotspots as any[]).filter((h) => h.id.startsWith("object:"))).toHaveLength(0);
    await snap(page, "03-island-sleeping");

    // Sleeping activity button: Zzz + spoken nudge, stays on island.
    await clearAudioLog(page);
    await tapHotspot(page, "activity:melyik-szo");
    await page.waitForTimeout(320);
    st = await getState(page);
    expect(st.activeScene).toBe("Island");
    expect(st.audio.log.some((l: string) => l.startsWith("voice:ui:locked_"))).toBe(true);

    expect(errors).toEqual([]);
  });

  test("Varázsszó full round: tracing letters, sound only after completion, silent hint, hatching, round panel, album", async ({ page }) => {
    test.setTimeout(160_000);
    const errors = trackErrors(page);
    await seedProgress(page, {});
    await openApp(page);
    await wakeTitleToMap(page);
    await enterIsland(page, "otthon");
    await enterActivity(page, "varazsszo", "Varazsszo");

    let st = await getState(page);
    expect(st.scene).toMatchObject({
      index: 0,
      wordId: "mama",
      text: "mama",
      graphemes: ["m", "a", "m", "a"],
      syllables: ["ma", "ma"],
      completedLetters: 0,
      letterIndex: 0,
      grapheme: "m",
      display: "M",
      letterLocked: false,
      completed: false,
      roundIds: ["mama", "apa", "baba"],
    });
    expect(st.hotspots.some((h: any) => h.id === "trace-stage")).toBe(true);
    expect(st.hotspots.some((h: any) => h.id === "pod")).toBe(true);
    expect(st.hotspots.some((h: any) => h.id.startsWith("tile:"))).toBe(false);
    const stage = (st.hotspots as any[]).find((h) => h.id === "trace-stage");
    expect(stage.meta).toMatchObject({ x: 640, y: 404, size: 360 });

    // ── Letter 1 (M): a stationary tap must draw no ink and play no sound ──
    await clearAudioLog(page);
    await tapCurrentStroke(page, 0.5);
    st = await getState(page);
    expect(st.scene.strokeCoverage).toBe(0);
    expect(st.scene.completedLetters).toBe(0);
    expect(st.scene.letterIndex).toBe(0);
    expect(st.scene.completed).toBe(false);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);
    await snap(page, "04a-varazsszo-tap-no-ink");

    // ── Strict start rule: dragging from the middle of the stroke (not the
    //    start star) must do nothing — no ink, no progress, no sound ──
    await clearAudioLog(page);
    await dragCurrentStrokeSegment(page, 0.45, 0.9);
    st = await getState(page);
    expect(st.scene.strokeCoverage).toBe(0);
    expect(st.scene.completedLetters).toBe(0);
    expect(st.scene.letterIndex).toBe(0);
    expect(st.scene.letterLocked).toBe(false);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);
    await snap(page, "04a2-varazsszo-wrong-start-ignored");

    // ── Dragging part-way from the start star tracks the finger: the small
    //    star rides the letter under the fingertip, ink follows only the
    //    actual forward path, and still no letter sound fires early ──
    //    under the fingertip, ink follows only the actual path, and still no
    //    letter sound fires before the whole letter is traced ──
    await clearAudioLog(page);
    const dragged = await pressAndDragCurrentStroke(page, 0.2);
    st = await getState(page);
    expect(st.scene.strokeCoverage).toBeGreaterThan(0.05);
    expect(st.scene.strokeCoverage).toBeLessThan(0.5);
    expect(st.scene.completedLetters).toBe(0);
    expect(st.scene.letterIndex).toBe(0);
    expect(st.scene.letterLocked).toBe(false);
    expect(st.scene.traceStar).not.toBeNull();
    expect(st.scene.traceStar.visible).toBe(true);
    expect(Math.hypot(st.scene.traceStar.x - dragged.x, st.scene.traceStar.y - dragged.y)).toBeLessThan(10);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);
    await snap(page, "04b-varazsszo-star-follows-finger");
    await releasePointer(page);
    st = await getState(page);
    expect(st.scene.strokeCoverage).toBeGreaterThan(0.05);
    expect(st.scene.letterIndex).toBe(0);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);
    await snap(page, "04c-varazsszo-tracing-partial");

    // ── Strict direction rule: dragging backwards from the frontier must not
    //    add ink or change progress ──
    const partialCoverage = st.scene.strokeCoverage as number;
    await dragBackwardsFromFrontier(page);
    st = await getState(page);
    expect(st.scene.strokeCoverage).toBeCloseTo(partialCoverage, 2);
    expect(st.scene.letterIndex).toBe(0);
    expect(st.scene.completed).toBe(false);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);

    // Finishing the letter plays its pure phoneme once, fills its lowercase slot,
    // and brings up the next uppercase letter (A).
    await clearAudioLog(page);
    await traceCurrentLetter(page);
    st = await getState(page);
    expect(st.scene.completedLetters).toBe(1);
    expect(st.scene.letterIndex).toBe(1);
    expect(st.scene.grapheme).toBe("a");
    expect(st.scene.display).toBe("A");
    expect(st.scene.letterLocked).toBe(false);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual(["ph:m"]);
    // The word blend / pod hatch must not have started yet.
    expect((st.audio.log as string[]).some((l) => l.startsWith("voice:word:"))).toBe(false);
    await snap(page, "05-varazsszo-first-letter-done");

    // ── Trace the remaining letters A, M, A ──
    for (let i = 1; i < 4; i += 1) await traceCurrentLetter(page);
    st = await getState(page);
    expect(st.scene.completed).toBe(true);
    expect(st.scene.completedLetters).toBe(4);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual(["ph:m", "ph:a", "ph:m", "ph:a"]);

    // Pod hatches: stretched blend → normal word → phrase + signature sound.
    await expect.poll(async () => (await getState(page)).hotspots.some((h: any) => h.id === "object-hatched")).toBe(true);
    await expectAudioContains(page, "voice:word:mama:slow");
    await expectAudioContains(page, "voice:word:mama:normal");
    await expectAudioContains(page, "voice:word:mama:phrase");
    await expectAudioContains(page, "sfx:twinkle");
    await expectAudioContains(page, "sfx:ui_hatch");
    await snap(page, "06-varazsszo-mama-hatched");
    await expect.poll(async () => (await getState(page)).progress.islands.otthon.words.mama.met, { timeout: 15_000 }).toBe(true);

    // Independent play auto-advances to word 2 (apa) after the phrase + next delay.
    await page.waitForFunction(
      () => {
        const s = (window as any).__szovarazs.getState().scene;
        return s.index === 1 && s.wordId === "apa" && s.completed === false && s.letterIndex === 0 && !s.letterLocked;
      },
      null,
      { timeout: 25_000 },
    );

    // ── Word 2: apa — trace A, P, A; phonemes fire in order only on completion ──
    await clearAudioLog(page);
    await traceWord(page);
    st = await getState(page);
    expect(st.scene.completed).toBe(true);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual(["ph:a", "ph:p", "ph:a"]);
    await expectAudioContains(page, "voice:word:apa:slow");
    await expectAudioContains(page, "voice:word:apa:normal");

    await page.waitForFunction(
      () => {
        const s = (window as any).__szovarazs.getState().scene;
        return s.index === 2 && s.wordId === "baba" && s.completed === false && s.letterIndex === 0 && !s.letterLocked;
      },
      null,
      { timeout: 25_000 },
    );

    // ── Word 3: baba — pod hint shows silent stroke demo (NO early sound), then trace ──
    await clearAudioLog(page);
    await tapHotspot(page, "pod");
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.hinted === true, null, { timeout: 4000 });
    await page.waitForTimeout(350);
    st = await getState(page);
    expect(st.scene.hintsShown).toBeGreaterThanOrEqual(1);
    expect(st.scene.letterIndex).toBe(0);
    expect(st.scene.completedLetters).toBe(0);
    // Crucial: the hint never plays the letter sound before it is traced.
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);
    await snap(page, "07-varazsszo-silent-hint");
    await traceWord(page);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completed === true, null, { timeout: 8000 });
    await expect.poll(async () => (await getState(page)).progress.islands.otthon.words.baba.met, { timeout: 20_000 }).toBe(true);
    st = await getState(page);
    expect(st.progress.islands.otthon.words.baba.hinted).toBeGreaterThanOrEqual(1);

    // ── Round complete → Island celebration panel ──
    await waitScene(page, "Island", 25_000);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.panelVisible === true, null, { timeout: 8000 });
    st = await getState(page);
    expect(st.scene.roundDone).toBe("varazsszo");
    expect(st.scene.metCount).toBe(3);
    expect([...st.scene.freshWords].sort()).toEqual(["apa", "baba", "mama"]);
    expect(st.hotspots.map((h: any) => h.id)).toEqual(expect.arrayContaining(["round-continue", "round-map"]));
    await expectAudioContains(page, "voice:ui:round_done");
    await page.waitForTimeout(450);
    await snap(page, "08-island-round-panel");

    // Continue → next Varázsszó round introduces the next unseen words in order.
    await tapHotspot(page, "round-continue");
    await waitScene(page, "Varazsszo");
    await page.waitForFunction(() => {
      const s = (window as any).__szovarazs.getState().scene;
      return s.roundIds && s.roundIds.join(",") === "cica,hal,kefe";
    }, null, { timeout: 8000 });

    // Back to island mid-round: no round panel, progress already recorded.
    await tapHotspot(page, "back-to-island");
    await waitScene(page, "Island");
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.roundDone === null, null, { timeout: 5000 });
    st = await getState(page);
    expect(st.scene.metCount).toBe(3);
    expect(st.scene.freshWords).toEqual([]);

    // Objects are alive & tappable in the island hub: tap mama to hear her name.
    await clearAudioLog(page);
    await tapHotspot(page, "object:mama");
    await expectAudioContains(page, "voice:word:mama:normal");
    await expectAudioContains(page, "sfx:twinkle");
    await page.waitForTimeout(450);
    await snap(page, "09-island-awake3");

    // Living sticker album from the island: 3 filled stickers, 5 waiting.
    await tapHotspot(page, "album");
    await waitScene(page, "StickerAlbum");
    await page.waitForTimeout(400);
    st = await getState(page);
    expect(st.scene.page).toBe("otthon");
    expect([...st.scene.visibleWordIds].sort()).toEqual(["apa", "baba", "mama"]);
    const stickers = (st.hotspots as any[]).filter((h) => h.id.startsWith("sticker:"));
    expect(stickers).toHaveLength(8);
    expect(stickers.find((h) => h.id === "sticker:hal").meta.met).toBe(false);
    await clearAudioLog(page);
    await tapHotspot(page, "sticker:mama");
    await expectAudioContains(page, "voice:word:mama:normal");
    await snap(page, "10-sticker-album");
    await tapHotspot(page, "album-back");
    await waitScene(page, "Island");

    // Back to map: dots show 3 awakened words; next island still locked.
    await tapHotspot(page, "back-map");
    await waitScene(page, "Map");
    await page.waitForTimeout(300);
    st = await getState(page);
    expect(st.hotspots.find((h: any) => h.id === "island:otthon").meta.met).toBe(3);
    expect(st.hotspots.find((h: any) => h.id === "island:allatok").meta.unlocked).toBe(false);
    expect(st.progress.stats.roundsCompleted).toBe(1);

    expect(errors).toEqual([]);
  });

  test("Varázsszó idle hint demonstrates the stroke silently after hesitation (no early sound, no progress)", async ({ page }) => {
    const errors = trackErrors(page);
    await seedProgress(page, {});
    await openApp(page, "?test=1&wakeMs=250&varazsHintMs=500&nextDelayMs=350&bloomMs=450");
    await wakeTitleToMap(page);
    await enterIsland(page, "otthon");
    await enterActivity(page, "varazsszo", "Varazsszo");
    await clearAudioLog(page);
    // Do nothing: Szikra eventually lands near the stage and the silent demo intensifies.
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.hinted === true, null, { timeout: 5000 });
    await page.waitForTimeout(450);
    const st = await getState(page);
    expect(st.scene.hintsShown).toBeGreaterThanOrEqual(1);
    expect(st.scene.completedLetters).toBe(0);
    expect(st.scene.letterIndex).toBe(0);
    expect(st.scene.completed).toBe(false);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);
    expect(st.progress.islands.otthon.words.mama.met).toBe(false);
    await snap(page, "07b-varazsszo-idle-hint");
    expect(errors).toEqual([]);
  });
});

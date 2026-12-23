import { test, expect, type Page } from "@playwright/test";
import {
  clearAudioLog,
  enterActivity,
  enterIsland,
  expectAudioContains,
  getState,
  openApp,
  seedProgress,
  snap,
  sweepWord,
  tapHotspot,
  tapTilesInOrder,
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

  test("Varázsszó full round: rail sweep, tap-step, exploration, hint, hatching, round panel, album", async ({ page }) => {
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
      step: 0,
      completed: false,
      roundIds: ["mama", "apa", "baba"],
    });
    expect((st.hotspots as any[]).filter((h) => h.id.startsWith("tile:"))).toHaveLength(4);
    expect(st.hotspots.some((h: any) => h.id === "pod")).toBe(true);
    // Finger-safe magic rail: sits completely BELOW the letter tiles.
    const railHot = (st.hotspots as any[]).find((h) => h.id === "rail");
    expect(railHot).toBeTruthy();
    expect(railHot.meta.y - railHot.meta.height / 2).toBeGreaterThan(railHot.meta.tileBottom);
    expect(railHot.meta.startX).toBeLessThan(railHot.meta.endX);

    // ── Word 1: mama — exploration tap (no advance) then magic rail sweep ──
    await clearAudioLog(page);
    await tapHotspot(page, "tile:2");
    await page.waitForTimeout(150);
    st = await getState(page);
    expect(st.scene.step).toBe(0);
    expect(st.scene.completed).toBe(false);
    expect(st.audio.log).toContain("ph:m");
    await page.waitForTimeout(320);
    await clearAudioLog(page);
    await sweepWord(page);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completed === true, null, { timeout: 5000 });
    st = await getState(page);
    expect(st.scene.step).toBe(4);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual(["ph:m", "ph:a", "ph:m", "ph:a"]);
    // pod hatches the object; slow blend → normal word → phrase; signature sound
    await expect.poll(async () => (await getState(page)).hotspots.some((h: any) => h.id === "object-hatched")).toBe(true);
    await expectAudioContains(page, "voice:word:mama:slow");
    await expectAudioContains(page, "voice:word:mama:normal");
    await expectAudioContains(page, "voice:word:mama:phrase");
    await expectAudioContains(page, "sfx:twinkle");
    await expectAudioContains(page, "sfx:ui_hatch");
    await snap(page, "05-varazsszo-mama-hatched");
    await expect.poll(async () => (await getState(page)).progress.islands.otthon.words.mama.met).toBe(true);

    // Independent play auto-advances to word 2 (apa) after the phrase + next delay.
    await page.waitForFunction(
      () => {
        const s = (window as any).__szovarazs.getState().scene;
        return s.index === 1 && s.wordId === "apa" && s.completed === false;
      },
      null,
      { timeout: 20_000 },
    );
    await page.waitForTimeout(250);

    // ── Word 2: apa — tap-step queue (a → p → a) ──
    await clearAudioLog(page);
    await tapTilesInOrder(page);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completed === true, null, { timeout: 5000 });
    await expectAudioContains(page, "voice:word:apa:slow");
    await expectAudioContains(page, "voice:word:apa:normal");
    st = await getState(page);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual(["ph:a", "ph:p", "ph:a"]);

    await page.waitForFunction(
      () => {
        const s = (window as any).__szovarazs.getState().scene;
        return s.index === 2 && s.wordId === "baba" && s.completed === false;
      },
      null,
      { timeout: 20_000 },
    );

    // ── Word 3: baba — ask for a hint via the pod, then sweep; hint is recorded ──
    await clearAudioLog(page);
    await tapHotspot(page, "pod");
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.hinted === true, null, { timeout: 4000 });
    await expectAudioContains(page, "ph:b");
    st = await getState(page);
    expect(st.scene.hintsShown).toBeGreaterThanOrEqual(1);
    expect(st.scene.step).toBe(0);
    await snap(page, "06-varazsszo-hint");
    await sweepWord(page);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completed === true, null, { timeout: 5000 });
    await expect.poll(async () => (await getState(page)).progress.islands.otthon.words.baba.met, { timeout: 15_000 }).toBe(true);
    st = await getState(page);
    expect(st.progress.islands.otthon.words.baba.hinted).toBeGreaterThanOrEqual(1);

    // ── Round complete → Island celebration panel ──
    await waitScene(page, "Island", 20_000);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.panelVisible === true, null, { timeout: 8000 });
    st = await getState(page);
    expect(st.scene.roundDone).toBe("varazsszo");
    expect(st.scene.metCount).toBe(3);
    expect([...st.scene.freshWords].sort()).toEqual(["apa", "baba", "mama"]);
    expect(st.hotspots.map((h: any) => h.id)).toEqual(expect.arrayContaining(["round-continue", "round-map"]));
    await expectAudioContains(page, "voice:ui:round_done");
    await page.waitForTimeout(450);
    await snap(page, "07-island-round-panel");

    // Continue → new Varázsszó round introduces the next unseen words in order.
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
    await snap(page, "08-island-awake3");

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
    await snap(page, "09-sticker-album");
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

  test("Varázsszó idle hint appears automatically after hesitation without advancing the word", async ({ page }) => {
    const errors = trackErrors(page);
    await seedProgress(page, {});
    await openApp(page, "?test=1&wakeMs=250&varazsHintMs=500&nextDelayMs=350&bloomMs=450");
    await wakeTitleToMap(page);
    await enterIsland(page, "otthon");
    await enterActivity(page, "varazsszo", "Varazsszo");
    await clearAudioLog(page);
    // Do nothing: after ~500ms Szikra flies to the first tile and plays its sound.
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.hinted === true, null, { timeout: 4000 });
    await expectAudioContains(page, "ph:m");
    const st = await getState(page);
    expect(st.scene.hintsShown).toBeGreaterThanOrEqual(1);
    expect(st.scene.step).toBe(0);
    expect(st.scene.completed).toBe(false);
    await snap(page, "06b-varazsszo-idle-hint");
    // The hint is not counted as a completed word.
    expect(st.progress.islands.otthon.words.mama.met).toBe(false);
    expect(errors).toEqual([]);
  });
});

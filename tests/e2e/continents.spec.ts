import { test, expect, type Page } from "@playwright/test";
import {
  clearAudioLog,
  enterIsland,
  enterIslandGame,
  expectAudioContains,
  getState,
  openApp,
  pickCorrectMatchImage,
  seedProgress,
  snap,
  tapHotspot,
  traceCurrentLetter,
  waitScene,
  wakeTitleToMap,
} from "./helpers.ts";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

const FULL_CORE_GOALS = {
  otthon: { points: 5 },
  allatok: { points: 5 },
  finomsagok: { points: 5 },
  termeszet: { points: 5 },
  jatekok: { points: 5 },
};

async function backdropPlate(page: Page): Promise<string> {
  return page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--scene-bg-image").trim());
}

test.describe("Continent animal islands & two-page islands map", () => {
  test("Islands map switches between the original 6 and 4 continent islands; album shows 10 tabs", async ({ page }) => {
    test.setTimeout(90_000);
    const errors = trackErrors(page);
    await openApp(page);
    await wakeTitleToMap(page);

    let st = await getState(page);
    expect(st.scene).toMatchObject({ mapPage: 0, mapPageCount: 2, celebratingIsland: null });
    const page1Hotspots = (st.hotspots as any[]).map((h) => h.id);
    expect(page1Hotspots).toEqual(
      expect.arrayContaining([
        "island:otthon",
        "island:allatok",
        "island:finomsagok",
        "island:termeszet",
        "island:jatekok",
        "island:ruhak",
        "map-page-next",
      ]),
    );
    expect(page1Hotspots).not.toContain("island:afrika");
    expect(st.hotspots.find((h: any) => h.id === "map-page-prev").meta).toMatchObject({ page: 0, disabled: true });
    expect(st.hotspots.find((h: any) => h.id === "map-page-next").meta).toMatchObject({ page: 0, disabled: false });
    expect(await backdropPlate(page)).toContain("bg/map.png");
    await snap(page, "continent-01-map-page1");

    // Go to the continent animal page.
    await tapHotspot(page, "map-page-next");
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.mapPage === 1, null, { timeout: 4000 });
    st = await getState(page);
    const page2Hotspots = (st.hotspots as any[]).map((h) => h.id);
    expect(page2Hotspots).toEqual(expect.arrayContaining(["island:afrika", "island:damerika", "island:azsia", "island:ausztralia"]));
    expect(page2Hotspots).not.toContain("island:otthon");
    for (const id of ["afrika", "damerika", "azsia", "ausztralia"]) {
      expect(st.hotspots.find((h: any) => h.id === `island:${id}`).meta).toMatchObject({ unlocked: false, page: 1 });
    }
    expect(st.hotspots.find((h: any) => h.id === "map-page-prev").meta).toMatchObject({ page: 1, disabled: false });
    expect(st.hotspots.find((h: any) => h.id === "map-page-next").meta).toMatchObject({ page: 1, disabled: true });
    expect(await backdropPlate(page)).toContain("bg/map_continents.png");
    await snap(page, "continent-02-map-page2-locked");

    // Tapping a locked continent island only plays the gentle locked feedback.
    await clearAudioLog(page);
    await tapHotspot(page, "island:afrika");
    await expectAudioContains(page, "voice:ui:locked_island");
    st = await getState(page);
    expect(st.activeScene).toBe("Map");
    expect(st.scene.mapPage).toBe(1);

    await tapHotspot(page, "map-page-prev");
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.mapPage === 0, null, { timeout: 4000 });
    st = await getState(page);
    expect((st.hotspots as any[]).some((h) => h.id === "island:afrika")).toBe(false);
    expect((st.hotspots as any[]).some((h) => h.id === "island:otthon")).toBe(true);
    expect(await backdropPlate(page)).toContain("bg/map.png");

    // Sticker album shows all 10 island tabs in one non-overlapping row.
    await tapHotspot(page, "album");
    await waitScene(page, "StickerAlbum");
    await page.waitForTimeout(300);
    st = await getState(page);
    const tabs = (st.hotspots as any[]).filter((h) => h.id.startsWith("tab:")).sort((a, b) => a.x - b.x);
    expect(tabs).toHaveLength(10);
    expect(tabs.map((t) => t.id)).toEqual([
      "tab:otthon",
      "tab:allatok",
      "tab:finomsagok",
      "tab:termeszet",
      "tab:jatekok",
      "tab:ruhak",
      "tab:afrika",
      "tab:damerika",
      "tab:azsia",
      "tab:ausztralia",
    ]);
    expect(tabs[0]!.x).toBeGreaterThan(150);
    expect(tabs[9]!.x).toBeLessThan(1160);
    for (let i = 1; i < tabs.length; i += 1) {
      expect(tabs[i]!.x - tabs[i - 1]!.x).toBeGreaterThanOrEqual(80);
    }
    await snap(page, "continent-03-album-10-tabs");

    await tapHotspot(page, "tab:afrika");
    await page.waitForFunction(() => (window as any).__szovarazs.getState().hotspots.some((h: any) => h.id === "sticker:zsiraf"), null, { timeout: 4000 });
    st = await getState(page);
    const afrikaStickers = (st.hotspots as any[]).filter((h) => h.id.startsWith("sticker:"));
    expect(afrikaStickers).toHaveLength(8);
    expect(afrikaStickers.map((h) => h.id)).toEqual(expect.arrayContaining(["sticker:zsiraf", "sticker:zebra", "sticker:gorilla"]));
    expect(await backdropPlate(page)).toContain("bg/afrika_awake.png");
    await page.waitForTimeout(300);
    await snap(page, "continent-04-album-afrika-page");
    expect(errors).toEqual([]);
  });

  test("Completing Ruhák's 5th point goes straight to map page 2, celebrates Afrika and opens its game", async ({ page }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    await seedProgress(
      page,
      {
        ruhak: {
          dzseki: { met: true, summoned: 1 },
          sapka: { met: true, summoned: 1 },
          sal: { met: true, summoned: 1 },
          kalap: { met: true, summoned: 1 },
        },
      },
      {},
      {
        ...FULL_CORE_GOALS,
        ruhak: { points: 4, modeBag: ["trace", "order", "trace", "order", "match"] },
      },
    );
    await openApp(page);
    await wakeTitleToMap(page);
    await enterIsland(page, "ruhak");
    let st = await getState(page);
    expect(st.scene).toMatchObject({ islandId: "ruhak", points: 4, metCount: 4, islandComplete: false });

    await enterIslandGame(page);
    st = await getState(page);
    expect(st.scene).toMatchObject({ mode: "match", roundLength: 1, points: 4, wordId: "kesztyu" });
    await clearAudioLog(page);
    await pickCorrectMatchImage(page);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completed === true, null, { timeout: 8000 });
    st = await getState(page);
    expect(st.scene.points).toBe(5);
    expect(st.progress.islands.ruhak.points).toBe(5);
    expect(st.recentlyUnlocked).toBe("afrika");

    // The milestone goes directly to the islands map, auto-opened on the continent page.
    await waitScene(page, "Map", 25_000);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.celebratingIsland === "afrika", null, { timeout: 6000 });
    st = await getState(page);
    expect(st.scene).toMatchObject({ celebratingIsland: "afrika", mapPage: 1, mapPageCount: 2 });
    expect(st.hotspots.some((h: any) => h.id === "round-continue" || h.id === "round-map")).toBe(false);
    expect(st.hotspots.find((h: any) => h.id === "island:afrika").meta).toMatchObject({ unlocked: true, points: 0 });
    expect(st.hotspots.find((h: any) => h.id === "island:damerika").meta).toMatchObject({ unlocked: false, points: 0 });
    expect(st.hotspots.some((h: any) => h.id === "island:otthon")).toBe(false);
    await expectAudioContains(page, "sfx:ui_island");
    await expectAudioContains(page, "voice:ui:new_island");
    expect(await backdropPlate(page)).toContain("bg/map_continents.png");
    await page.waitForTimeout(550);
    await snap(page, "continent-05-ruhak-5points-afrika-unlocked");

    // Enter Afrika: its own hub, backdrop and first 3 animal words.
    await tapHotspot(page, "island:afrika");
    await waitScene(page, "Island", 8000);
    st = await getState(page);
    expect(st.scene).toMatchObject({ islandId: "afrika", points: 0, metCount: 0, islandComplete: false });
    expect(st.hotspots.some((h: any) => h.id === "activity:island-game")).toBe(true);
    expect((st.hotspots as any[]).filter((h) => h.id.startsWith("object:"))).toHaveLength(0);
    expect(await backdropPlate(page)).toContain("bg/afrika_awake.png");
    await page.waitForTimeout(450);
    await snap(page, "continent-06-afrika-hub");

    await enterIslandGame(page);
    st = await getState(page);
    expect(st.scene.islandId).toBe("afrika");
    expect(st.scene.roundIds).toEqual(["zsiraf", "zebra", "gepard"]);
    expect(st.scene.wordId).toBe("zsiraf");
    expect(st.scene.graphemes).toEqual(["zs", "i", "r", "á", "f"]);
    await page.waitForTimeout(350);
    await snap(page, "continent-07-afrika-game-zsiraf");
    expect(errors).toEqual([]);
  });

  test("Tracing the ZS digraph tile of zsiráf plays its new ph:zs phoneme only after completing ZS", async ({ page }) => {
    test.setTimeout(90_000);
    const errors = trackErrors(page);
    await seedProgress(
      page,
      {},
      {},
      {
        ...FULL_CORE_GOALS,
        ruhak: { points: 5 },
        afrika: { points: 0, modeBag: ["trace", "trace", "order", "match", "order"] },
      },
    );
    await openApp(page);
    await wakeTitleToMap(page);
    await tapHotspot(page, "map-page-next");
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.mapPage === 1, null, { timeout: 4000 });
    await enterIsland(page, "afrika");
    await enterIslandGame(page);
    let st = await getState(page);
    expect(st.scene).toMatchObject({ islandId: "afrika", mode: "trace", wordId: "zsiraf", grapheme: "zs", display: "ZS", completedLetters: 0 });

    await clearAudioLog(page);
    await page.waitForTimeout(250);
    st = await getState(page);
    expect((st.audio.log as string[]).filter((l) => l === "ph:zs")).toEqual([]);

    await traceCurrentLetter(page);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completedLetters === 1, null, { timeout: 6000 });
    st = await getState(page);
    expect(st.scene.grapheme).toBe("i");
    expect(st.scene.display).toBe("I");
    expect((st.audio.log as string[]).filter((l) => l === "ph:zs")).toEqual(["ph:zs"]);
    await snap(page, "continent-08-zs-tile-traced");
    expect(errors).toEqual([]);
  });
});

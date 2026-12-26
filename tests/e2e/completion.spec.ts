import { test, expect, type Page } from "@playwright/test";
import {
  clearAudioLog,
  enterIsland,
  enterIslandGame,
  expectAudioContains,
  getState,
  openApp,
  pickCorrectMatchImage,
  playCurrentChallenge,
  seedProgress,
  snap,
  tapHotspot,
  waitScene,
  wakeTitleToMap,
} from "./helpers.ts";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

test.describe("Island 5-point completion milestone & practice", () => {
  test("Reaching 5 points goes straight to the islands map with celebration; practice rounds keep 5/5 and return hub", async ({ page }) => {
    test.setTimeout(240_000);
    const errors = trackErrors(page);

    // Four awakened words + 4 points on Otthon; fifth unseen word "hal",
    // fifth bag card is word-to-picture matching so the milestone round is one match challenge.
    await seedProgress(
      page,
      {
        otthon: {
          mama: { met: true, summoned: 1 },
          apa: { met: true, summoned: 1 },
          baba: { met: true, summoned: 1 },
          cica: { met: true, summoned: 1 },
        },
      },
      {},
      { otthon: { points: 4, modeBag: ["trace", "order", "trace", "order", "match"] } },
    );
    await openApp(page);
    await wakeTitleToMap(page);
    await enterIsland(page, "otthon");
    let st = await getState(page);
    expect(st.scene).toMatchObject({ points: 4, targetPoints: 5, metCount: 4, islandComplete: false });
    expect(st.hotspots.find((h: any) => h.id === "island:allatok")).toBeUndefined();

    await enterIslandGame(page);
    st = await getState(page);
    expect(st.scene).toMatchObject({
      mode: "match",
      index: 0,
      roundLength: 1,
      roundStartPoints: 4,
      points: 4,
      practiceRound: false,
      roundIds: ["hal"],
      roundModes: ["match"],
      wordId: "hal",
    });
    expect(st.scene.matchChoices).toHaveLength(3);
    expect((st.scene.matchChoices as any[]).map((c) => c.wordId)).toContain("hal");

    await clearAudioLog(page);
    await pickCorrectMatchImage(page);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completed === true, null, { timeout: 8000 });
    st = await getState(page);
    expect(st.scene.points).toBe(5);
    expect(st.progress.islands.otthon.points).toBe(5);
    expect(st.progress.islands.otthon.words.hal.met).toBe(true);
    expect(st.progress.islands.allatok.unlocked).toBe(true);
    expect(st.recentlyUnlocked).toBe("allatok");
    await expectAudioContains(page, "voice:word:hal:normal");

    // Reaching 5 goes straight to the islands map: the newly unlocked island
    // celebrates there and every map button is immediately usable (no modal lock card).
    await waitScene(page, "Map", 25_000);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.celebratingIsland === "allatok", null, { timeout: 6000 });
    st = await getState(page);
    expect(st.scene).toMatchObject({ celebratingIsland: "allatok" });
    expect(st.scene.mapPage).toBeUndefined();
    expect(st.progress.stats.roundsCompleted).toBe(1);
    const mapHotspotIds = st.hotspots.map((h: any) => h.id);
    expect(mapHotspotIds).toEqual(
      expect.arrayContaining(["island:otthon", "island:allatok", "album", "adult-gate", "fullscreen-toggle"]),
    );
    expect(mapHotspotIds.filter((id: string) => id.startsWith("island:"))).toHaveLength(10);
    expect(mapHotspotIds.some((id: string) => id.startsWith("map-page-"))).toBe(false);
    expect(st.hotspots.some((h: any) => h.id === "round-continue" || h.id === "round-map")).toBe(false);
    expect(st.hotspots.find((h: any) => h.id === "island:allatok").meta).toMatchObject({ unlocked: true, points: 0 });
    await expectAudioContains(page, "sfx:ui_island");
    await expectAudioContains(page, "voice:ui:new_island");
    await page.waitForTimeout(450);
    await snap(page, "40-island-5points-map-celebration");

    // Tapping the completed island on the map opens its awakened hub.
    await tapHotspot(page, "island:otthon");
    await waitScene(page, "Island", 8000);
    st = await getState(page);
    expect(st.scene).toMatchObject({ islandId: "otthon", points: 5, metCount: 5, islandComplete: true, panelVisible: false });
    expect(st.hotspots.find((h: any) => h.id === "activity:island-game").meta).toMatchObject({ available: true, points: 5, targetPoints: 5 });
    expect((st.hotspots as any[]).filter((h) => h.id.startsWith("object:"))).toHaveLength(5);
    await page.waitForTimeout(400);
    await snap(page, "41-island-hub-5points-5words");

    // Pressing the single main game button at 5/5 starts a 3-challenge practice round.
    await enterIslandGame(page);
    st = await getState(page);
    expect(st.scene).toMatchObject({
      practiceRound: true,
      roundStartPoints: 5,
      points: 5,
      roundLength: 3,
      roundIds: ["kefe", "fog", "nap"],
    });
    expect(st.scene.roundModes).toHaveLength(3);
    for (const m of st.scene.roundModes) expect(["trace", "order", "match"]).toContain(m);

    for (let i = 0; i < 3; i += 1) {
      await page.waitForFunction((idx) => {
        const s = (window as any).__szovarazs.getState().scene;
        return s.index === idx && !s.completed;
      }, i, { timeout: 10_000 });
      st = await getState(page);
      await playCurrentChallenge(page);
      await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completed === true, null, { timeout: 8000 });
      st = await getState(page);
      expect(st.scene.points).toBe(5); // practice never changes the 5/5 meter
      expect(st.scene.completed).toBe(true);
      if (i < 2) {
        await page.waitForFunction(() => (window as any).__szovarazs.getState().hotspots.some((h: any) => h.id === "next-arrow"), null, { timeout: 20_000 });
        await tapHotspot(page, "next-arrow");
      }
    }

    // Practice round at 5/5 ends with the regular round panel (not milestone gold);
    // ▶ on a completed 5/5 island returns to the hub instead of looping.
    await waitScene(page, "Island", 25_000);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.panelVisible === true, null, { timeout: 8000 });
    st = await getState(page);
    expect(st.scene).toMatchObject({
      roundDone: "island-game",
      roundMilestone: false,
      points: 5,
      metCount: 8,
      islandComplete: true,
    });
    await expectAudioContains(page, "voice:ui:round_done");
    expect(st.progress.stats.roundsCompleted).toBe(2);
    await page.waitForTimeout(350);
    await snap(page, "42-island-practice-round-panel");
    await tapHotspot(page, "round-continue");
    await page.waitForFunction(() => {
      const state = (window as any).__szovarazs.getState();
      return state.activeScene === "Island" && state.scene.roundDone === null && state.scene.panelVisible === false;
    }, null, { timeout: 6000 });
    st = await getState(page);
    expect(st.scene).toMatchObject({ points: 5, metCount: 8, islandComplete: true });
    expect(st.hotspots.some((h: any) => h.id === "object:nap")).toBe(true);
    await page.waitForTimeout(400);
    await snap(page, "43-island-10of10-complete");
    expect(errors).toEqual([]);
  });
});

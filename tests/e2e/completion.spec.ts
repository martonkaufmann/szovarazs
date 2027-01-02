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
} from "./helpers.ts";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

test.describe("Island 5-point completion milestone & practice", () => {
  test("Reaching 5 points celebrates on map; finishing all 8 games gives fanfare/praise with no card, no play or home icon (back button returns)", async ({ page }) => {
    test.setTimeout(240_000);
    const errors = trackErrors(page);

    // Four awakened words + 4 points on Otthon; fifth unseen word "hal",
    // fifth bag card is word-to-picture matching so the milestone round is one match challenge.
    await seedProgress(
      page,
      {
        otthon: {
          anya: { met: true, summoned: 1 },
          apa: { met: true, summoned: 1 },
          baba: { met: true, summoned: 1 },
          cica: { met: true, summoned: 1 },
        },
      },
      {},
      { otthon: { points: 4, modeBag: ["trace", "order", "trace", "order", "match"] } },
    );
    await openApp(page);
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
    await expectAudioContains(page, "voice:word:hal:phrase");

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
    expect(mapHotspotIds.filter((id: string) => id.startsWith("island:"))).toHaveLength(11);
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
      roundIds: ["fogkefe", "fog", "nap"],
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
      await page.waitForFunction(() => (window as any).__szovarazs.getState().hotspots.some((h: any) => h.id === "next-arrow"), null, { timeout: 20_000 });
      if (i === 2) await clearAudioLog(page);
      await tapHotspot(page, "next-arrow");
    }

    // Finishing all 8 games (8/8 awakened words): fanfare + spoken praise celebrate on the island itself.
    // NO card/box, NO 3-star icon, NO home button (removed completely), and NO play icon anywhere on the island —
    // the child uses the back button to return to the islands map.
    await waitScene(page, "Island", 25_000);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.allGamesDone === true, null, { timeout: 8000 });
    st = await getState(page);
    expect(st.scene).toMatchObject({
      allGamesDone: true,
      panelVisible: false,
      ctaPulseActive: false,
      points: 5,
      metCount: 8,
      islandComplete: true,
    });
    await expectAudioContains(page, "sfx:fanfare");
    await expectAudioContains(page, "voice:ui:island_all_done");
    st = await getState(page);
    expect(st.audio.log).not.toContain("voice:ui:round_done");

    // Wait well past the delayed-fade window too: no box ever fades in on a fully completed island.
    await page.waitForTimeout(4200);
    st = await getState(page);
    expect(st.scene.panelVisible).toBe(false);
    const doneIds = st.hotspots.map((h: any) => h.id);
    expect(doneIds).not.toContain("round-continue");
    expect(doneIds).not.toContain("round-map");
    expect(doneIds).not.toContain("activity:island-game");
    expect(doneIds).toContain("back-map");
    expect(doneIds.filter((id: string) => id.startsWith("object:"))).toHaveLength(8); // all 8 unlocked things unobstructed
    await snap(page, "42-island-all-8-done-no-card");

    // After the spoken praise ends naturally, the game returns to the islands map
    // by itself ~2.5s later, where the 8/8 island shines with its golden aura.
    await waitScene(page, "Map", 20_000);
    st = await getState(page);
    expect(st.hotspots.find((h: any) => h.id === "island:otthon").meta).toMatchObject({
      unlocked: true,
      points: 5,
      met: 8,
      goldenAura: true,
    });
    await page.waitForTimeout(400);
    await snap(page, "43-island-golden-aura-after-all-8");

    // Re-entering the fully completed island's hub still has NO play icon (neither ▶ nor ABC); back button returns to map.
    await tapHotspot(page, "island:otthon");
    await waitScene(page, "Island", 10_000);
    st = await getState(page);
    expect(st.scene).toMatchObject({ allGamesDone: true, ctaPulseActive: false, metCount: 8, panelVisible: false });
    expect(st.hotspots.some((h: any) => h.id === "activity:island-game" || h.id === "round-map")).toBe(false);
    await page.waitForTimeout(300);
    await snap(page, "44-completed-island-hub-no-play-icon");
    await tapHotspot(page, "back-map");
    await waitScene(page, "Map", 10_000);
    expect(errors).toEqual([]);
  });

  test("unlock-all: 5th point returns to map with no new-island voice, stars or bee flight", async ({ page }) => {
    test.setTimeout(90_000);
    const errors = trackErrors(page);
    await seedProgress(
      page,
      {
        finomsagok: {
          alma: { met: true, summoned: 1 },
          korte: { met: true, summoned: 1 },
          malna: { met: true, summoned: 1 },
          suto: { met: true, summoned: 1 },
        },
      },
      { unlockAll: true },
      { finomsagok: { points: 4, modeBag: ["trace", "order", "trace", "order", "match"] } },
    );
    await openApp(page);
    await enterIsland(page, "finomsagok");
    await enterIslandGame(page);
    let st = await getState(page);
    expect(st.scene).toMatchObject({ mode: "match", roundLength: 1, wordId: "viz", points: 4 });
    await clearAudioLog(page);
    await pickCorrectMatchImage(page);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completed === true, null, { timeout: 8000 });
    await waitScene(page, "Map", 25_000);
    await page.waitForTimeout(900);
    st = await getState(page);
    expect(st.progress.islands.finomsagok.points).toBe(5);
    expect(st.recentlyUnlocked).toBeNull();
    expect(st.scene.celebratingIsland).toBeNull();
    expect(st.scene.beeUnlockSpins).toBe(0);
    expect(st.scene.beeFlying).toBe(false);
    expect(st.audio.log).not.toContain("voice:ui:new_island");
    expect(st.audio.log).not.toContain("sfx:ui_island");
    expect(errors).toEqual([]);
  });

  test("final island: 5th point never celebrates the island itself as newly unlocked", async ({ page }) => {
    test.setTimeout(90_000);
    const errors = trackErrors(page);
    await seedProgress(
      page,
      {
        ausztralia: {
          strucc: { met: true, summoned: 1 },
          kivi: { met: true, summoned: 1 },
          foka: { met: true, summoned: 1 },
          capa: { met: true, summoned: 1 },
        },
      },
      {},
      {
        azsia: { points: 5 },
        ausztralia: { points: 4, modeBag: ["trace", "order", "trace", "order", "match"] },
      },
    );
    await openApp(page);
    await enterIsland(page, "ausztralia");
    await enterIslandGame(page);
    let st = await getState(page);
    expect(st.scene).toMatchObject({ islandId: "ausztralia", mode: "match", roundLength: 1, wordId: "koala", points: 4 });
    await clearAudioLog(page);
    await pickCorrectMatchImage(page);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completed === true, null, { timeout: 8000 });
    await waitScene(page, "Map", 25_000);
    await page.waitForTimeout(900);
    st = await getState(page);
    expect(st.progress.islands.ausztralia.points).toBe(5);
    expect(st.recentlyUnlocked).toBeNull();
    expect(st.scene.celebratingIsland).toBeNull();
    expect(st.scene.beeUnlockSpins).toBe(0);
    expect(st.scene.beeFlying).toBe(false);
    expect(st.audio.log).not.toContain("voice:ui:new_island");
    expect(st.audio.log).not.toContain("sfx:ui_island");
    expect(errors).toEqual([]);
  });
});

import { test, expect } from "@playwright/test";
import {
  enterActivity,
  enterIsland,
  expectAudioContains,
  getState,
  openApp,
  seedProgress,
  snap,
  traceWord,
  tapHotspot,
  waitScene,
  wakeTitleToMap,
} from "./helpers.ts";

test.describe("Fully awakened island", () => {
  test("After the 8th word, play (▶) from the round panel goes to the island hub instead of looping — for Varázsszó and Melyik szó?", async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    // Seven words already alive on Otthon; only "nap" is left.
    await seedProgress(page, {
      otthon: {
        mama: { met: true, summoned: 1 },
        apa: { met: true, summoned: 1 },
        baba: { met: true, summoned: 1 },
        cica: { met: true, summoned: 1 },
        hal: { met: true, summoned: 1 },
        kefe: { met: true, summoned: 1 },
        fog: { met: true, summoned: 1 },
      },
    });
    await openApp(page);
    await wakeTitleToMap(page);
    await enterIsland(page, "otthon");
    let st = await getState(page);
    expect(st.scene.metCount).toBe(7);
    expect(st.scene.islandComplete).toBe(false);

    // Complete the Varázsszó round: the new word "nap" first, then two review words.
    await enterActivity(page, "varazsszo", "Varazsszo");
    st = await getState(page);
    expect(st.scene.roundIds).toHaveLength(3);
    expect(st.scene.roundIds[0]).toBe("nap");
    for (let i = 0; i < 3; i += 1) {
      await page.waitForFunction(
        (idx) => {
          const s = (window as any).__szovarazs.getState().scene;
          return s.index === idx && s.completed === false;
        },
        i,
        { timeout: 30_000 },
      );
      st = await getState(page);
      await traceWord(page, st.scene.graphemes);
      await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completed === true, null, { timeout: 8000 });
    }

    await waitScene(page, "Island", 20_000);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.panelVisible === true, null, { timeout: 8000 });
    st = await getState(page);
    expect(st.scene.roundDone).toBe("varazsszo");
    expect(st.scene.metCount).toBe(8);
    expect(st.scene.islandComplete).toBe(true);
    expect(st.scene.freshWords).toContain("nap");
    expect(st.progress.islands.otthon.words.nap.met).toBe(true);
    await expectAudioContains(page, "voice:ui:praise_6");
    await expectAudioContains(page, "sfx:ui_island");
    await page.waitForTimeout(450);
    await snap(page, "40-island-complete-panel");

    // ▶ must NOT restart Varázsszó (no loop): it opens the awakened island hub.
    await tapHotspot(page, "round-continue");
    await page.waitForFunction(
      () => {
        const s = (window as any).__szovarazs.getState();
        return s.activeScene === "Island" && s.scene.roundDone === null && s.scene.panelVisible === false;
      },
      null,
      { timeout: 6000 },
    );
    st = await getState(page);
    expect(st.scene.islandId).toBe("otthon");
    expect(st.scene.islandComplete).toBe(true);
    expect(st.scene.metCount).toBe(8);
    expect((st.hotspots as any[]).filter((h) => h.id.startsWith("object:"))).toHaveLength(8);
    expect(st.hotspots.find((h: any) => h.id === "activity:varazsszo").meta.available).toBe(true);
    await page.waitForTimeout(450);
    await snap(page, "41-island-all-awake");

    // Recognition activities are still available for playful review on the hub;
    // when their round ends on a complete island, ▶ likewise returns to the hub.
    await enterActivity(page, "melyik-szo", "MelyikSzo");
    for (let i = 0; i < 3; i += 1) {
      await page.waitForFunction(
        (idx) => {
          const s = (window as any).__szovarazs.getState();
          return s.activeScene === "MelyikSzo" && s.scene.index === idx && s.scene.phase === "answering";
        },
        i,
        { timeout: 12_000 },
      );
      st = await getState(page);
      await tapHotspot(page, `choice:${st.scene.targetId}`);
      await page.waitForFunction(() => {
        const s = (window as any).__szovarazs.getState();
        return s.activeScene !== "MelyikSzo" || s.scene.phase === "correct";
      }, null, { timeout: 5000 });
      if (i < 2) {
        await tapHotspot(page, "next-arrow");
      }
    }
    // The auto-advance/next-arrow of question 3 finishes the round.
    await page.waitForFunction(
      () => {
        const s = (window as any).__szovarazs.getState();
        return s.activeScene === "Island";
      },
      null,
      { timeout: 12_000 },
    );
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.panelVisible === true, null, { timeout: 6000 });
    st = await getState(page);
    expect(st.scene.roundDone).toBe("melyik-szo");
    expect(st.scene.islandComplete).toBe(true);
    await tapHotspot(page, "round-continue");
    await page.waitForFunction(
      () => {
        const s = (window as any).__szovarazs.getState();
        return s.activeScene === "Island" && s.scene.roundDone === null && s.scene.panelVisible === false;
      },
      null,
      { timeout: 6000 },
    );
    st = await getState(page);
    expect(st.activeScene).toBe("Island");
    expect(st.scene.metCount).toBe(8);
    // Review stats were recorded, island hub is intact.
    expect((st.hotspots as any[]).filter((h) => h.id.startsWith("object:"))).toHaveLength(8);

    expect(errors).toEqual([]);
  });
});

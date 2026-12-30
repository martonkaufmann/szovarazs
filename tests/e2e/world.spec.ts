import { test, expect, type Page } from "@playwright/test";
import {
  MODE_BAGS,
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
  traceWord,
  waitScene,
  withQuery,
} from "./helpers.ts";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

async function setRange(page: Page, selector: string, value: number): Promise<void> {
  await page.locator(selector).evaluate((el, v) => {
    const input = el as HTMLInputElement;
    input.value = String(v);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
}

test.describe("World progression, album & adult corner", () => {
  test("5th island point unlocks next island, map celebrates once, unlocked island is playable, v2 save persists", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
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
      { otthon: { points: 4, modeBag: [...MODE_BAGS.traceLast] } },
    );
    await openApp(page);
      await enterIsland(page, "otthon");
    let st = await getState(page);
    expect(st.scene).toMatchObject({ metCount: 4, points: 4, targetPoints: 5, islandComplete: false, ctaPulseActive: true });
    expect(st.hotspots.find((h: any) => h.id === "activity:island-game")?.meta).toMatchObject({ available: true, points: 4 });
    expect(st.hotspots.find((h: any) => h.id === "island:allatok")).toBeUndefined();
    await snap(page, "18-island-4points-4words");

    await enterIslandGame(page);
    st = await getState(page);
    expect(st.scene).toMatchObject({ roundIds: ["hal"], mode: "trace", roundLength: 1, points: 4, wordId: "hal" });

    await clearAudioLog(page);
    await traceWord(page);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completed === true, null, { timeout: 8000 });
    // The 5th point awakens the 5th word and unlocks the next island immediately.
    await page.waitForFunction(() => {
      const s = (window as any).__szovarazs.getState();
      return s.progress.islands.otthon.words.hal.met === true && s.recentlyUnlocked === "allatok";
    }, null, { timeout: 12000 });
    st = await getState(page);
    expect(st.progress.islands.otthon.points).toBe(5);
    expect(st.progress.islands.otthon.met).toBe(5);
    expect(st.progress.islands.allatok.unlocked).toBe(true);
    expect(st.progress.islands.finomsagok.unlocked).toBe(false);
    await page.waitForTimeout(250);
    await snap(page, "19-5th-point-hal-awakened");

    // Leave mid-reveal via back: earned point/word are already saved and hatch on the island.
    await tapHotspot(page, "back-to-island");
    await waitScene(page, "Island");
    st = await getState(page);
    expect(st.scene).toMatchObject({ islandId: "otthon", metCount: 5, points: 5, roundDone: null, islandComplete: true });
    expect(st.scene.freshWords).toEqual(["hal"]);
    expect(st.hotspots.some((h: any) => h.id === "object:hal")).toBe(true);
    await page.waitForTimeout(650);
    await snap(page, "20-island-5points-mid-round");

    // Back on the map: newly unlocked island celebrates once (5-point meter on bubbles).
    await clearAudioLog(page);
    await tapHotspot(page, "back-map");
    await waitScene(page, "Map");
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.celebratingIsland === "allatok", null, { timeout: 5000 });
    st = await getState(page);
    expect(st.hotspots.find((h: any) => h.id === "island:otthon").meta).toMatchObject({ unlocked: true, points: 5, met: 5 });
    expect(st.hotspots.find((h: any) => h.id === "island:allatok").meta).toMatchObject({ unlocked: true, points: 0 });
    expect(st.hotspots.find((h: any) => h.id === "island:finomsagok").meta.unlocked).toBe(false);
    await expectAudioContains(page, "voice:ui:new_island");
    await expectAudioContains(page, "sfx:ui_island");
    await page.waitForTimeout(650);
    await snap(page, "21-map-new-island-unlocked");

    // Returning from either explorer must not replay the one-shot unlock celebration
    // just because the previous Map scene data is retained by Phaser.
    await page.waitForTimeout(1000);
    await clearAudioLog(page);
    await tapHotspot(page, "solar-system-button");
    await waitScene(page, "SolarSystem", 8000);
    await page.waitForTimeout(550);
    await tapHotspot(page, "space-back");
    await waitScene(page, "Map", 15_000);
    await page.waitForTimeout(700);
    st = await getState(page);
    expect(st.scene.celebratingIsland).toBeNull();
    expect(st.audio.log).not.toContain("voice:ui:new_island");

    await clearAudioLog(page);
    await tapHotspot(page, "earth-layers-button");
    await waitScene(page, "EarthLayers", 8000);
    await page.waitForTimeout(550);
    await tapHotspot(page, "earth-back");
    await waitScene(page, "Map", 15_000);
    await page.waitForTimeout(700);
    st = await getState(page);
    expect(st.scene.celebratingIsland).toBeNull();
    expect(st.audio.log).not.toContain("voice:ui:new_island");

    // Freshly unlocked barren island (0 points): tapping it on the map jumps straight
    // into its unified game — first round introduces its first 3 unmet words — with
    // no empty hub screen or bottom start button in between.
    await page.waitForTimeout(1000);
    await tapHotspot(page, "island:allatok");
    await waitScene(page, "IslandGame");
    await page.waitForTimeout(400);
    st = await getState(page);
    expect(st.scene).toMatchObject({ islandId: "allatok", roundIds: ["lo", "lud", "beka"], index: 0, points: 0 });
    expect(st.scene.roundModes).toHaveLength(3);
    expect(st.hotspots.some((h: any) => h.id === "activity:island-game")).toBe(false);
    await snap(page, "22-island-allatok-direct-game");

    // While still barren (0 points), mini-game back returns straight to the map.
    // Map celebration is one-shot and progress persists in localStorage v2.
    await tapHotspot(page, "back-to-island");
    await waitScene(page, "Map");
    await page.waitForTimeout(500);
    st = await getState(page);
    expect(st.scene.celebratingIsland).toBeNull();
    expect(st.hotspots.find((h: any) => h.id === "island:allatok").meta.unlocked).toBe(true);
    const saved = await page.evaluate(() => JSON.parse(window.localStorage.getItem("szovarazs.progress.v2") ?? "{}"));
    expect(saved.schemaVersion).toBe(2);
    expect(saved.islands.otthon.hal.met).toBe(true);
    expect(saved.islandGoals.otthon.points).toBe(5);
    expect(saved.islands.allatok?.lo?.met ?? false).toBe(false);
    expect(saved.islandGoals.allatok.points).toBe(0);
    expect(errors).toEqual([]);
  });

  test("Completed island with words left shows occasional hand revisit hint and still opens further activities", async ({ page }) => {
    test.setTimeout(45_000);
    const errors = trackErrors(page);
    await seedProgress(
      page,
      {
        otthon: {
          anya: { met: true, summoned: 1, lastPracticedAt: 1000 },
          apa: { met: true, summoned: 1, lastPracticedAt: 2000 },
          baba: { met: true, summoned: 1, lastPracticedAt: 3000 },
          cica: { met: true, summoned: 1, lastPracticedAt: 4000 },
          hal: { met: true, summoned: 1, lastPracticedAt: 5000 },
        },
      },
      {},
      { otthon: { points: 5, modeBag: [...MODE_BAGS.traceFirst] } },
    );
    await openApp(page, withQuery("mapRevisitHintMs=300"));

    let st = await getState(page);
    const metaOf = (id: string) => st.hotspots.find((h: any) => h.id === `island:${id}`).meta;
    expect(metaOf("otthon")).toMatchObject({ points: 5, met: 5, revisitAvailable: true });
    expect(metaOf("allatok")).toMatchObject({ unlocked: true, points: 0, revisitAvailable: false });

    // Idle reminder: the hand flies to the completed island with words left.
    await page.waitForFunction(() => {
      const s = (window as any).__szovarazs.getState();
      return s.activeScene === "Map" && s.scene.revisitHintIsland === "otthon" && s.scene.revisitHintHandActive === true;
    }, null, { timeout: 5000 });
    await page.waitForTimeout(550);
    await snap(page, "world-revisit-completed-island-hand");

    // Any map tap clears the hand immediately; it returns after another idle delay.
    await tapHotspot(page, "map-sun");
    await expect.poll(async () => (await getState(page)).scene.revisitHintHandActive).toBe(false);
    await page.waitForFunction(() => {
      const s = (window as any).__szovarazs.getState();
      return s.scene.revisitHintHandActive === true && s.scene.revisitHintIsland === "otthon";
    }, null, { timeout: 5000 });

    // The completed island is still tappable and opens the hub with the practice play button.
    await tapHotspot(page, "island:otthon");
    await waitScene(page, "Island", 8000);
    st = await getState(page);
    expect(st.scene).toMatchObject({ islandId: "otthon", points: 5, metCount: 5 });
    expect(st.hotspots.find((h: any) => h.id === "activity:island-game")?.meta).toMatchObject({
      available: true,
      points: 5,
      targetPoints: 5,
    });
    expect(errors).toEqual([]);
  });

  test("Adult corner: 3s hold gate, audio sliders, unlock-all, points+word progress grid, safe reset and scene refresh", async ({ page }) => {
    const errors = trackErrors(page);
    await seedProgress(
      page,
      {
        otthon: {
          anya: { met: true, summoned: 2 },
          apa: { met: true, summoned: 1, hinted: 1 },
          baba: { met: false },
        },
      },
      { voiceVolume: 1, sfxVolume: 0.75, musicVolume: 0.4, unlockAll: false },
      { otthon: { points: 2, modeBag: [...MODE_BAGS.orderFirst] } },
    );
    await openApp(page);
  
    await tapHotspot(page, "adult-gate");
    const gate = page.locator("dialog.gate-dialog[open]");
    await expect(gate).toBeVisible();
    await expect(page.locator("dialog.adult-dialog[open]")).toHaveCount(0);
    await snap(page, "23-adult-gate");

    const hold = page.locator("#adult-hold");
    const box = (await hold.boundingBox())!;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;

    // Cancelling the hold keeps the gate (child-proof).
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.waitForTimeout(110);
    await page.mouse.up();
    await page.waitForTimeout(350);
    await expect(gate).toBeVisible();
    await expect(page.locator("dialog.adult-dialog[open]")).toHaveCount(0);

    // Full hold opens the adult panel.
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.waitForTimeout(520);
    await page.mouse.up();
    const adult = page.locator("dialog.adult-dialog[open]");
    await expect(adult).toBeVisible();
    await expect(page.locator("#adult-title")).toHaveText("Szóvarázs — Szülőknek");
    await expect(adult).toContainText("kép-párosító");
    await expect(adult).toContainText("mind a 11 szigetet");

    // Progress overview: 11 islands × 8 words; simple met/not-met chips; points and words shown separately.
    await expect(page.locator("#adult-progress .island-progress")).toHaveCount(11);
    await expect(page.locator("#adult-progress .word-chip")).toHaveCount(88);
    await expect(page.locator("#adult-progress .word-chip.status-met", { hasText: "anya" })).toHaveCount(1);
    await expect(page.locator("#adult-progress .word-chip.status-met", { hasText: "apa" })).toHaveCount(1);
    await expect(page.locator("#adult-progress .word-chip.status-not-met", { hasText: "baba" })).toHaveCount(1);
    await expect(page.locator("#adult-progress .island-progress", { hasText: "Otthon" })).toContainText("2 / 5 pont · 2 / 8 szó");

    // Separate voice / SFX / music controls.
    await setRange(page, "#adult-music", 20);
    await setRange(page, "#adult-voice", 55);
    await setRange(page, "#adult-sfx", 40);
    let st = await getState(page);
    expect(st.progress.settings.musicVolume).toBeCloseTo(0.2, 5);
    expect(st.progress.settings.voiceVolume).toBeCloseTo(0.55, 5);
    expect(st.progress.settings.sfxVolume).toBeCloseTo(0.4, 5);
    await expect(page.locator("#adult-music-out")).toHaveText("20%");
    await expect(page.locator("#adult-voice-out")).toHaveText("55%");
    await expect(page.locator("#adult-sfx-out")).toHaveText("40%");

    await expect(page.locator("#adult-install")).not.toBeEmpty();
    await expect(page.locator("#adult-update-row")).not.toBeEmpty();

    // Unlock-all switch takes effect in saved state (bypasses 5-point unlock).
    await page.locator("#adult-unlock-all").check();
    st = await getState(page);
    expect(st.progress.settings.unlockAll).toBe(true);
    await expect(page.locator("#adult-live")).toContainText("Minden sziget feloldva");
    await snap(page, "24-adult-panel");

    // Reset requires confirmation; safe "Mégse" focused by default.
    await page.locator("#adult-reset-btn").click();
    const confirm = page.locator("dialog.confirm-dialog[open]");
    await expect(confirm).toBeVisible();
    await expect(page.locator("#confirm-title")).toHaveText("Biztosan törlöd az összes haladást?");
    const focusedText = await page.evaluate(() => document.activeElement?.textContent ?? "");
    expect(focusedText).toContain("Mégse");
    await snap(page, "25-adult-reset-confirm");
    await confirm.locator('button[value="cancel"]').click();
    await expect(confirm).toHaveCount(0);
    st = await getState(page);
    expect(st.progress.islands.otthon.words.anya.met).toBe(true);
    expect(st.progress.islands.otthon.points).toBe(2);
    expect(st.progress.islands.otthon.met).toBe(2);

    // Confirm reset: points, words, stats, unlockAll cleared; audio volumes kept.
    await page.locator("#adult-reset-btn").click();
    await confirm.locator('button[value="confirm"]').click();
    await expect(confirm).toHaveCount(0);
    await expect(page.locator("#adult-live")).toContainText("Minden haladás törölve");
    st = await getState(page);
    expect(st.progress.islands.otthon.met).toBe(0);
    expect(st.progress.islands.otthon.points).toBe(0);
    expect(st.progress.settings.unlockAll).toBe(false);
    expect(st.progress.settings.musicVolume).toBeCloseTo(0.2, 5);
    expect(st.progress.settings.voiceVolume).toBeCloseTo(0.55, 5);
    expect(st.progress.settings.sfxVolume).toBeCloseTo(0.4, 5);
    await expect(page.locator("#adult-progress .word-chip.status-not-met")).toHaveCount(88);
    await expect(page.locator("#adult-progress .word-chip.status-met")).toHaveCount(0);

    // Close the panel: the visible Map scene rebuilds from reset progress.
    await adult.locator('.adult-head button[type="submit"]').click();
    await expect(page.locator("dialog.adult-dialog[open]")).toHaveCount(0);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().activeScene === "Map", null, { timeout: 5000 });
    await page.waitForTimeout(450);
    st = await getState(page);
    expect(st.hotspots.find((h: any) => h.id === "island:otthon").meta).toMatchObject({ met: 0, points: 0, unlocked: true });
    expect(st.hotspots.find((h: any) => h.id === "island:allatok").meta.unlocked).toBe(false);

    const saved = await page.evaluate(() => JSON.parse(window.localStorage.getItem("szovarazs.progress.v2") ?? "{}"));
    expect(saved.schemaVersion).toBe(2);
    expect(saved.islands.otthon.anya.met).toBe(false);
    expect(saved.islandGoals.otthon.points).toBe(0);
    expect(saved.settings.musicVolume).toBeCloseTo(0.2, 5);
    expect(saved.settings.unlockAll).toBe(false);
    await page.waitForTimeout(300);
    await snap(page, "26-map-after-reset");

    expect(errors).toEqual([]);
  });

  test("5-point unlock: bee flies to the newly unlocked island, does a spin over it, then flies home", async ({ page }) => {
    test.setTimeout(90_000);
    const errors = trackErrors(page);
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
    await enterIslandGame(page);
    await pickCorrectMatchImage(page);
    await waitScene(page, "Map", 25_000);

    const st0 = await getState(page);
    expect(st0.scene.celebratingIsland).toBe("allatok");
    const allatok = st0.hotspots.find((h: any) => h.id === "island:allatok");

    // Bee must fly right over the newly unlocked island (within 120 px of its centre).
    await expect
      .poll(
        async () => {
          const s = await getState(page);
          const bp = s.scene.beePos as { x: number; y: number };
          return bp ? Math.hypot(bp.x - allatok.x, bp.y - allatok.y) : 9999;
        },
        { timeout: 10_000, message: "bee flies to newly unlocked island" },
      )
      .toBeLessThan(120);

    // Spin counter increments once the spin over the island starts.
    await expect.poll(async () => (await getState(page)).scene.beeUnlockSpins, { timeout: 6_000 }).toBeGreaterThanOrEqual(1);

    // Bee returns home cleanly afterwards and settles non-flying at its anchor.
    await expect
      .poll(
        async () => {
          const s = await getState(page);
          const bp = s.scene.beePos as { x: number; y: number };
          const home = s.scene.mascotHome as { x: number; y: number };
          return s.scene.beeFlying === false && bp && home ? Math.hypot(bp.x - home.x, bp.y - home.y) : 9999;
        },
        { timeout: 10_000, message: "bee returns home after spin" },
      )
      .toBeLessThan(35);

    expect(errors).toEqual([]);
  });
});

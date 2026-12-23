import { test, expect, type Page } from "@playwright/test";
import {
  FAST_QUERY,
  clearAudioLog,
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
  test("5th summoned word unlocks the next island, map celebrates, unlocked island is playable, save persists", async ({ page }) => {
    const errors = trackErrors(page);
    await seedProgress(page, {
      otthon: {
        mama: { met: true, summoned: 1 },
        apa: { met: true, summoned: 1 },
        baba: { met: true, summoned: 1 },
        cica: { met: true, summoned: 1 },
      },
    });
    await openApp(page);
    await wakeTitleToMap(page);
    await enterIsland(page, "otthon");
    let st = await getState(page);
    expect(st.scene.metCount).toBe(4);
    expect(st.hotspots.find((h: any) => h.id === "island:allatok")).toBeUndefined();
    await snap(page, "18-island-4met");

    await enterActivity(page, "varazsszo", "Varazsszo");
    st = await getState(page);
    expect(st.scene.roundIds).toEqual(["hal", "kefe", "fog"]);
    expect(st.scene.wordId).toBe("hal");

    await clearAudioLog(page);
    await traceWord(page);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completed === true, null, { timeout: 5000 });
    // As soon as the 5th word is recorded, the next island unlocks.
    await page.waitForFunction(() => (window as any).__szovarazs.getState().progress.islands.otthon.words.hal.met === true, null, { timeout: 12_000 });
    st = await getState(page);
    expect(st.progress.islands.otthon.met).toBe(5);
    expect(st.recentlyUnlocked).toBe("allatok");
    expect(st.progress.islands.allatok.unlocked).toBe(true);
    await page.waitForTimeout(250);
    await snap(page, "19-varazsszo-5th-word-hatched");

    // Leave mid-round via back button: already-summoned word is kept & hatches on the island.
    await tapHotspot(page, "back-to-island");
    await waitScene(page, "Island");
    st = await getState(page);
    expect(st.scene.islandId).toBe("otthon");
    expect(st.scene.metCount).toBe(5);
    expect(st.scene.roundDone).toBeNull();
    expect(st.scene.freshWords).toEqual(["hal"]);
    expect(st.hotspots.some((h: any) => h.id === "object:hal")).toBe(true);
    await page.waitForTimeout(650);
    await snap(page, "20-island-5met");

    // Back on the map: the newly unlocked island celebrates once.
    await clearAudioLog(page);
    await tapHotspot(page, "back-map");
    await waitScene(page, "Map");
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.celebratingIsland === "allatok", null, { timeout: 5000 });
    st = await getState(page);
    expect(st.hotspots.find((h: any) => h.id === "island:allatok").meta.unlocked).toBe(true);
    expect(st.hotspots.find((h: any) => h.id === "island:finomsagok").meta.unlocked).toBe(false);
    expect(st.hotspots.find((h: any) => h.id === "island:otthon").meta.met).toBe(5);
    await expectAudioContains(page, "voice:ui:new_island");
    await expectAudioContains(page, "sfx:ui_island");
    await page.waitForTimeout(650);
    await snap(page, "21-map-new-island-unlocked");

    // Play the freshly unlocked island (starts asleep with 0 words and a fresh set).
    await page.waitForTimeout(1000);
    await enterIsland(page, "allatok");
    st = await getState(page);
    expect(st.scene.metCount).toBe(0);
    expect(st.hotspots.find((h: any) => h.id === "activity:varazsszo").meta.available).toBe(true);
    expect(st.hotspots.filter((h: any) => h.id.startsWith("object:"))).toHaveLength(0);
    await page.waitForTimeout(400);
    await snap(page, "22-island-allatok-sleeping");

    // Enter its Varázsszó: the animal island's first round is ló, lúd, béka.
    await enterActivity(page, "varazsszo", "Varazsszo");
    st = await getState(page);
    expect(st.scene.roundIds).toEqual(["lo", "lud", "beka"]);

    // Map celebration is one-shot; progress is saved in localStorage.
    await tapHotspot(page, "back-to-island");
    await waitScene(page, "Island");
    await tapHotspot(page, "back-map");
    await waitScene(page, "Map");
    await page.waitForTimeout(500);
    st = await getState(page);
    expect(st.scene.celebratingIsland).toBeNull();
    expect(st.hotspots.find((h: any) => h.id === "island:allatok").meta.unlocked).toBe(true);
    const saved = await page.evaluate(() => JSON.parse(window.localStorage.getItem("szovarazs.progress.v1") ?? "{}"));
    expect(saved.islands.otthon.hal.met).toBe(true);
    expect(saved.stats.roundsCompleted).toBeGreaterThanOrEqual(0);

    expect(errors).toEqual([]);
  });

  test("Adult corner: 3s hold gate, audio sliders, unlock-all, confidence grid, safe reset confirmation and scene refresh", async ({ page }) => {
    const errors = trackErrors(page);
    await seedProgress(
      page,
      {
        otthon: {
          mama: { met: true, summoned: 2, recognitionCorrect: 3, recognitionStreak: 2, lastPracticedAt: Date.now() - 1000 },
          apa: { met: true, summoned: 1, hinted: 1 },
          baba: { met: false },
        },
      },
      { voiceVolume: 1, sfxVolume: 0.75, musicVolume: 0.4, unlockAll: false },
    );
    await openApp(page);
    await wakeTitleToMap(page);

    // Open the hold gate from the map's adult icon.
    await tapHotspot(page, "adult-gate");
    const gate = page.locator("dialog.gate-dialog[open]");
    await expect(gate).toBeVisible();
    await expect(page.locator("dialog.adult-dialog[open]")).toHaveCount(0);
    await snap(page, "23-adult-gate");

    const hold = page.locator("#adult-hold");
    const box = (await hold.boundingBox())!;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;

    // Releasing before the hold time cancels (child-proof).
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.waitForTimeout(110);
    await page.mouse.up();
    await page.waitForTimeout(350);
    await expect(gate).toBeVisible();
    await expect(page.locator("dialog.adult-dialog[open]")).toHaveCount(0);

    // Full hold (300ms in test mode) opens the adult panel.
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.waitForTimeout(520);
    await page.mouse.up();
    const adult = page.locator("dialog.adult-dialog[open]");
    await expect(adult).toBeVisible();
    await expect(page.locator("#adult-title")).toHaveText("Szóvarázs — Szülőknek");

    // Progress overview: 6 islands × 8 words with confidence states.
    await expect(page.locator("#adult-progress .island-progress")).toHaveCount(6);
    await expect(page.locator("#adult-progress .word-chip")).toHaveCount(48);
    await expect(page.locator("#adult-progress .word-chip.status-confident", { hasText: "mama" })).toHaveCount(1);
    await expect(page.locator("#adult-progress .word-chip.status-hesitant", { hasText: "apa" })).toHaveCount(1);
    await expect(page.locator("#adult-progress .word-chip.status-not-met", { hasText: "baba" })).toHaveCount(1);
    await expect(page.locator("#adult-progress .island-progress", { hasText: "Otthon" })).toContainText("2 / 8 életre keltve");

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

    // Install & update section renders guidance/status.
    await expect(page.locator("#adult-install")).not.toBeEmpty();
    await expect(page.locator("#adult-update-row")).not.toBeEmpty();

    // Unlock-all switch takes effect in saved state.
    await page.locator("#adult-unlock-all").check();
    st = await getState(page);
    expect(st.progress.settings.unlockAll).toBe(true);
    await expect(page.locator("#adult-live")).toContainText("Minden sziget feloldva");
    await snap(page, "24-adult-panel");

    // Reset requires confirmation; the safe action is focused by default.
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
    expect(st.progress.islands.otthon.words.mama.met).toBe(true);
    expect(st.progress.islands.otthon.met).toBe(2);

    // Confirm reset: progress cleared, audio volumes kept, unlock-all off.
    await page.locator("#adult-reset-btn").click();
    await confirm.locator('button[value="confirm"]').click();
    await expect(confirm).toHaveCount(0);
    await expect(page.locator("#adult-live")).toContainText("Minden haladás törölve");
    st = await getState(page);
    expect(st.progress.islands.otthon.met).toBe(0);
    expect(st.progress.settings.unlockAll).toBe(false);
    expect(st.progress.settings.musicVolume).toBeCloseTo(0.2, 5);
    expect(st.progress.settings.voiceVolume).toBeCloseTo(0.55, 5);
    expect(st.progress.settings.sfxVolume).toBeCloseTo(0.4, 5);
    await expect(page.locator("#adult-live")).toContainText("Minden haladás törölve");
    await expect(page.locator("#adult-progress .word-chip.status-not-met")).toHaveCount(48);

    // Close the panel: the visible Map scene rebuilds from the updated progress.
    await adult.locator('.adult-head button[type="submit"]').click();
    await expect(page.locator("dialog.adult-dialog[open]")).toHaveCount(0);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().activeScene === "Map", null, { timeout: 5000 });
    await page.waitForTimeout(450);
    st = await getState(page);
    expect(st.hotspots.find((h: any) => h.id === "island:otthon").meta.met).toBe(0);
    expect(st.hotspots.find((h: any) => h.id === "island:allatok").meta.unlocked).toBe(false);

    const saved = await page.evaluate(() => JSON.parse(window.localStorage.getItem("szovarazs.progress.v1") ?? "{}"));
    expect(saved.islands.otthon.mama.met).toBe(false);
    expect(saved.settings.musicVolume).toBeCloseTo(0.2, 5);
    expect(saved.settings.unlockAll).toBe(false);
    await page.waitForTimeout(300);
    await snap(page, "26-map-after-reset");

    expect(errors).toEqual([]);
  });
});

void FAST_QUERY;

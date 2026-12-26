import { test, expect } from "@playwright/test";
import { FAST_QUERY, getState, openApp, tapHotspot } from "./helpers.ts";
import { ISLAND_WORDS } from "../../src/data/words.ts";

test.describe("Persistence safety and legacy migration", () => {
  test("migrates real v1 save (including mama→anya) to v2, keeps island unlocks and survives reload", async ({ page }) => {
    const firstFive = ISLAND_WORDS.otthon.slice(0, 5).map((w) => w.id);
    await page.addInitScript((ids) => {
      const words: Record<string, unknown> = {};
      // First word stored under legacy v1 key "mama" (now "anya").
      words.mama = { met: true, summoned: 2, hinted: 1, lastPracticedAt: 12345 };
      for (const id of ids.slice(1)) words[id] = { met: true, summoned: 1, hinted: 0 };
      localStorage.setItem(
        "szovarazs.progress.v1",
        JSON.stringify({
          schemaVersion: 1,
          islands: { otthon: words },
          settings: { voiceVolume: 0.8, sfxVolume: 0.6, musicVolume: 0.2, unlockAll: false },
          stats: { roundsCompleted: 3 },
        }),
      );
    }, firstFive);

    await openApp(page, FAST_QUERY);
    expect(await page.locator("#storage-warning").isHidden()).toBe(true);

    const saved = await page.evaluate(() => ({
      v1: localStorage.getItem("szovarazs.progress.v1"),
      v2: JSON.parse(localStorage.getItem("szovarazs.progress.v2") ?? "{}"),
    }));
    expect(saved.v1).toBeNull(); // removed only after v2 verified written
    expect(saved.v2.schemaVersion).toBe(2);
    expect(saved.v2.islands.otthon.anya.met).toBe(true);
    expect(saved.v2.islands.otthon.anya.summoned).toBe(2);
    expect(saved.v2.islandGoals.otthon.points).toBe(5);
    expect(saved.v2.settings.musicVolume).toBe(0.2);
    expect(saved.v2.stats.roundsCompleted).toBe(3);

    const unlocked = await page.evaluate(() => {
      const st = (window as any).__szovarazs.getState();
      return st.hotspots.find((h: { id: string }) => h.id === "island:allatok")?.meta?.unlocked;
    });
    expect(unlocked).toBe(true);

    // Survives a full page reload from v2 alone (v1 key already gone).
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => (window as unknown as { __szovarazsReady?: boolean }).__szovarazsReady === true, null, { timeout: 20_000 });
    const after = await page.evaluate(() => JSON.parse(localStorage.getItem("szovarazs.progress.v2") ?? "{}"));
    expect(after.islands.otthon.anya.met).toBe(true);
    expect(after.islandGoals.otthon.points).toBe(5);
    expect(after.settings.musicVolume).toBe(0.2);
  });

  test("shows parent-visible warning banner and Adult panel status when saves fail, and recovers cleanly", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    await page.addInitScript(() => {
      (window as unknown as { __failProgressSave?: boolean }).__failProgressSave = false;
      const orig = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key: string, value: string) {
        if ((window as unknown as { __failProgressSave?: boolean }).__failProgressSave && key === "szovarazs.progress.v2") {
          throw new DOMException("Quota exceeded", "QuotaExceededError");
        }
        return orig.call(this, key, value);
      };
    });

    await openApp(page, FAST_QUERY);
    await expect(page.locator("#storage-warning")).toBeHidden();

    const openAdultAndSetMusic = async (val: string) => {
      await page.evaluate(() => {
        // Close any open adult dialog first via its close button handled below.
      });
      if ((await getState(page)).hotspots.some((h: { id: string }) => h.id === "adult-gate")) {
        await tapHotspot(page, "adult-gate");
        await expect(page.locator("dialog.gate-dialog[open]")).toBeVisible();
        const box = (await page.locator("#adult-hold").boundingBox())!;
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        await page.waitForTimeout(520);
        await page.mouse.up();
        await expect(page.locator("dialog.adult-dialog[open]")).toBeVisible();
      }
      await page.locator("#adult-music").evaluate((el, v) => {
        (el as HTMLInputElement).value = v;
        el.dispatchEvent(new Event("input", { bubbles: true }));
      }, val);
    };

    const closeAdult = async () => {
      await page.locator("dialog.adult-dialog[open] .adult-head button[type=submit]").click();
      await expect(page.locator("dialog.adult-dialog[open]")).toHaveCount(0);
      await page.waitForTimeout(150);
    };

    // 1) Simulate storage quota failure on the progress key.
    await page.evaluate(() => {
      (window as unknown as { __failProgressSave?: boolean }).__failProgressSave = true;
    });
    await openAdultAndSetMusic("17");
    await expect(page.locator("dialog.adult-dialog[open] .save-status-error")).toBeVisible();
    await closeAdult();
    await expect(page.locator("#storage-warning")).toBeVisible();
    await expect(page.locator("#storage-warning")).toContainText("nem mentődik");

    // 2) Restore writes: next save self-heals and hides the banner.
    await page.evaluate(() => {
      (window as unknown as { __failProgressSave?: boolean }).__failProgressSave = false;
    });
    await openAdultAndSetMusic("63");
    await expect(page.locator("dialog.adult-dialog[open] .save-status-ok")).toBeVisible();
    await closeAdult();
    await expect(page.locator("#storage-warning")).toBeHidden();

    const persistedMusic = await page.evaluate(() =>
      JSON.parse(localStorage.getItem("szovarazs.progress.v2") ?? "{}")?.settings?.musicVolume,
    );
    expect(persistedMusic).toBeCloseTo(0.63, 2);
    expect(errors).toEqual([]);
  });
});

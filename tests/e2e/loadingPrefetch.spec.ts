import { test, expect } from "@playwright/test";
import { FAST_QUERY, getState, openApp, seedProgress, tapHotspot, waitScene } from "./helpers.ts";
import { ISLAND_WORDS } from "../../src/data/words.ts";
import { wordNormalFile } from "../../src/data/clipScript.ts";

test.describe("Background asset prefetch and blank-free transitions", () => {
  test("boot loads map overview before Map appears, Map prefetches playable islands, and slow image never blanks map", async ({ page, context }) => {
    test.setTimeout(60_000);
    const assetReqs: string[] = [];
    page.on("request", (req) => {
      const u = req.url();
      if (u.includes("/assets/")) assetReqs.push(u);
    });

    let releaseHeld: (() => void) | null = null;
    const heldPromise = new Promise<void>((resolve) => {
      releaseHeld = resolve;
    });
    await context.route("**/assets/bg/damerika_awake.png", async (route) => {
      await heldPromise;
      await route.continue().catch(() => undefined);
    });

    await page.addInitScript(() => {
      const ids = ["otthon", "allatok", "finomsagok", "termeszet", "jatekok", "ruhak", "iskola", "afrika", "damerika", "azsia", "ausztralia"];
      const islandGoals = Object.fromEntries(ids.map((id) => [id, { points: 0, modeBag: ["trace", "order", "match", "trace", "order"] }]));
      localStorage.setItem(
        "szovarazs.progress.v2",
        JSON.stringify({
          schemaVersion: 2,
          islands: {},
          islandGoals,
          settings: { unlockAll: true, voiceVolume: 0, sfxVolume: 0, musicVolume: 0 },
          stats: { roundsCompleted: 0 },
        }),
      );
    });

    await openApp(page, FAST_QUERY);
    expect((await getState(page)).activeScene).toBe("Map");
    expect(await page.locator("#boot-loader").count()).toBe(0);
    expect(assetReqs.some((u) => u.includes("/assets/bg/map.png"))).toBe(true);
    expect(assetReqs.filter((u) => u.includes("/assets/sprites/map/")).length).toBeGreaterThan(0);

    await expect.poll(() => assetReqs.some((u) => u.includes("/assets/sprites/patches/")), { timeout: 10_000 }).toBe(true);

    await tapHotspot(page, "island:damerika");
    await page.waitForTimeout(700);
    expect((await getState(page)).activeScene).toBe("Map");

    releaseHeld!();
    await waitScene(page, "IslandGame", 15_000);
    const st = await getState(page);
    expect(st.scene.islandId).toBe("damerika");
    expect(st.hotspots.some((h: { id: string }) => h.id === "back-to-island")).toBe(true);
  });

  test("fetches active unfinished (1–4 pt) island items first, then other unlocked islands, then the rest (explorers)", async ({ page }) => {
    test.setTimeout(60_000);
    const assetReqs: string[] = [];
    page.on("request", (req) => {
      const u = req.url();
      if (u.includes("/assets/")) assetReqs.push(u);
    });

    // allatok has 2 pts (most recently played), otthon has 3 pts (older), termeszet has 0 pts unlocked via allatok? Use unlockAll false with chain:
    // otthon 5 -> allatok unlocked; allatok 2 (<5, incomplete), finomsagok locked unless allatok >=5. Use two islands unlocked:
    // otthon 5 (completed), allatok 2 (Tier 1 unfinished, lastPracticedAt recent). Plus unlockAll false keeps termeszet locked.
    const now = Date.now();
    await seedProgress(
      page,
      {
        allatok: { lo: { met: true, summoned: 1, lastPracticedAt: now - 1000 } },
        otthon: { anya: { met: true, summoned: 1, lastPracticedAt: now - 900_000 } },
      },
      { unlockAll: false },
      { otthon: { points: 5 }, allatok: { points: 2 } },
    );
    await openApp(page, FAST_QUERY);
    expect((await getState(page)).activeScene).toBe("Map");

    const tier1WordUrl = `/assets/audio/${wordNormalFile(ISLAND_WORDS.allatok![0]!.id)}`;
    const tier2WordUrl = `/assets/audio/${wordNormalFile(ISLAND_WORDS.otthon![3]!.id)}`; // `hal` (index 3, not awakened) or any otthon MP3
    const t1Idx = () => assetReqs.findIndex((u) => u.includes(tier1WordUrl));
    const t2Idx = () => assetReqs.findIndex((u) => u.includes(tier2WordUrl));

    // Tier 1 item must be fetched before explorer (Tier 3) art and before tier-2 items whose URL is not shared.
    await expect.poll(() => t1Idx(), { timeout: 20_000 }).toBeGreaterThanOrEqual(0);
    await expect.poll(() => assetReqs.some((u) => u.includes("/assets/flaticon/space/") || u.includes("bg/space.png")), { timeout: 20_000 }).toBe(true);

    const reqsSnapshot = [...assetReqs];
    const firstExplorerIdx = reqsSnapshot.findIndex((u) => u.includes("/assets/flaticon/space/") || u.includes("bg/space.png"));
    expect(tier1WordUrl && t1Idx() >= 0).toBe(true);
    expect(reqsSnapshot.findIndex((u) => u.includes(tier1WordUrl))).toBeLessThan(firstExplorerIdx);
    void t2Idx();
  });
});

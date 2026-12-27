import { test, expect } from "@playwright/test";
import { FAST_QUERY, getState, openApp, tapHotspot, waitScene } from "./helpers.ts";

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
});

import { test, expect } from "@playwright/test";
import { FAST_QUERY, getState, openApp, tapHotspot, waitScene, wakeTitleToMap } from "./helpers.ts";

test.describe("Background asset prefetch and blank-free transitions", () => {
  test("Title prefetches map/island art, Map prefetches playable islands, and slow image never blanks current screen", async ({ page, context }) => {
    test.setTimeout(60_000);
    const assetReqs: string[] = [];
    page.on("request", (req) => {
      const u = req.url();
      if (u.includes("/assets/")) assetReqs.push(u);
    });

    // Hold one island's background download until explicitly released.
    let releaseHeld: (() => void) | null = null;
    const heldPromise = new Promise<void>((resolve) => {
      releaseHeld = resolve;
    });
    await context.route("**/assets/bg/damerika_awake.png", async (route) => {
      await heldPromise;
      await route.continue().catch(() => undefined);
    });

    // All islands playable so Map background-prefetches them (damerika_awake request is held).
    await page.addInitScript(() => {
      const ids = ["otthon", "allatok", "finomsagok", "termeszet", "jatekok", "ruhak", "afrika", "damerika", "azsia", "ausztralia"];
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
    // 1) Still on Title before wake tap: map/island overview PNGs are already loading.
    await expect.poll(() => assetReqs.some((u) => u.includes("/assets/bg/map.png")), { timeout: 10_000 }).toBe(true);
    await expect.poll(() => assetReqs.filter((u) => u.includes("/assets/sprites/map/")).length).toBeGreaterThan(0);
    expect((await getState(page)).activeScene).toBe("Title");

    // 2) On the islands map: playable islands' patches/word images/backgrounds start preloading in background.
    await wakeTitleToMap(page);
    expect((await getState(page)).activeScene).toBe("Map");
    await expect.poll(() => assetReqs.some((u) => u.includes("/assets/sprites/patches/")), { timeout: 10_000 }).toBe(true);

    // 3) Tap an island whose background download is still held: Map must stay on screen
    // (never switch to an empty/half-loaded screen) until assets arrive.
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

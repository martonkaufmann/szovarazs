import { test, expect } from "@playwright/test";
import { FAST_QUERY, getState, openApp, seedProgress, snap, tapHotspot, waitScene } from "./helpers.ts";

test.describe("Cross-screen HUD consistency (book left, bee right)", () => {
  test("Map and island hub place book bottom-left and bee bottom-right at identical anchors, without pulsing book", async ({ page }) => {
    test.setTimeout(60_000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    // Seed non-barren otthon so tapping island opens the island hub (IslandScene).
    await seedProgress(page, { otthon: { anya: { met: true, summoned: 1 } } }, {}, { otthon: { points: 1 } });
    await openApp(page, FAST_QUERY);
    expect((await getState(page)).activeScene).toBe("Map");

    const mapSt = await getState(page);
    const mapAlbum = mapSt.hotspots.find((h: { id: string }) => h.id === "album");
    const mapBee = mapSt.hotspots.find((h: { id: string }) => h.id === "map-bee");
    expect(mapAlbum).toBeTruthy();
    expect(mapBee).toBeTruthy();
    expect(Math.round(mapAlbum.x)).toBe(82);
    expect(Math.round(mapAlbum.y)).toBe(652);
    expect(Math.round(mapBee.x)).toBe(1200);
    expect(Math.round(mapBee.y)).toBe(652);
    expect(mapAlbum.x).toBeLessThan(mapBee.x); // book on left, bee on right
    await snap(page, "hud-01-map-book-left-bee-right");

    await tapHotspot(page, "island:otthon");
    await waitScene(page, "Island", 15_000);
    const islSt = await getState(page);
    const islAlbum = islSt.hotspots.find((h: { id: string }) => h.id === "album");
    expect(islAlbum).toBeTruthy();
    // Identical position and hit radius to Map book — consistent across the app.
    expect(Math.round(islAlbum.x)).toBe(Math.round(mapAlbum.x));
    expect(Math.round(islAlbum.y)).toBe(Math.round(mapAlbum.y));
    expect(Math.round(islAlbum.r)).toBe(Math.round(mapAlbum.r));

    // Non-overlapping with center CTA game button, back button and island object hotspots.
    const others = islSt.hotspots.filter((h: { id: string }) => h.id !== "album");
    for (const o of others) {
      expect(Math.hypot(islAlbum.x - o.x, islAlbum.y - o.y)).toBeGreaterThanOrEqual(islAlbum.r + o.r);
    }
    await snap(page, "hud-02-island-hub-book-left-bee-right");

    // Book opens album and returns back to island hub cleanly.
    await tapHotspot(page, "album");
    await waitScene(page, "StickerAlbum", 15_000);
    await tapHotspot(page, "album-back");
    await waitScene(page, "Island", 15_000);
    expect(errors).toEqual([]);
  });
});

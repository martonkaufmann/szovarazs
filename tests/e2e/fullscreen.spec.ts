import { test, expect, type Page } from "@playwright/test";
import { FAST_QUERY, getState, hotspot, openApp, seedProgress, snap, tapHotspot, waitScene, waitTitleReady } from "./helpers.ts";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

async function tapHotspotTouch(page: Page, id: string): Promise<void> {
  const h = await hotspot(page, id);
  await page.touchscreen.tap(h.sx, h.sy);
}

async function fullscreenElementId(page: Page): Promise<string | null> {
  return page.evaluate(() => document.fullscreenElement?.id ?? null);
}

async function backdropImage(page: Page): Promise<string> {
  return page.evaluate(() => getComputedStyle(document.getElementById("app")!, "::before").backgroundImage);
}

test.describe("Title & Map fullscreen button (touch)", () => {
  test.use({ viewport: { width: 1024, height: 600 }, hasTouch: true, isMobile: true });

  test("touch toggle enters/exits fullscreen on Title and Map without waking; fullscreen persists through gameplay", async ({ page }) => {
    test.setTimeout(90_000);
    const errors = trackErrors(page);
    await seedProgress(page, { otthon: { mama: { met: true, summoned: 1 } } }, {}, { otthon: { points: 1 } });
    await openApp(page);
    expect((await getState(page)).activeScene).toBe("Title");
    expect(await backdropImage(page)).toContain("/bg/title.png");

    const before = await hotspot(page, "fullscreen-toggle");
    expect(before.meta).toMatchObject({ isFullscreen: false });

    // First touch tap: fullscreen on #app, still asleep on Title.
    await page.touchscreen.tap(before.sx, before.sy);
    await expect.poll(() => fullscreenElementId(page)).toBe("app");
    let st = await getState(page);
    expect(st.activeScene).toBe("Title");
    expect(st.scene.awake).toBe(false);
    st.hotspots = (await getState(page)).hotspots;
    expect(st.hotspots.find((h: any) => h.id === "fullscreen-toggle").meta).toMatchObject({ isFullscreen: true });

    // Wait longer than wakeMs: the fullscreen tap never triggered wakeUp().
    await page.waitForTimeout(600);
    st = await getState(page);
    expect(st.activeScene).toBe("Title");
    expect(st.scene.awake).toBe(false);

    const appBox = await page.locator("#app").boundingBox();
    const canvasBox = await page.locator("#game-root canvas").boundingBox();
    expect(appBox).toMatchObject({ x: 0, y: 0, width: 1024, height: 600 });
    expect(canvasBox).not.toBeNull();
    expect(Math.abs(canvasBox!.width / canvasBox!.height - 16 / 9)).toBeLessThan(0.02);
    expect(await backdropImage(page)).toContain("/bg/title.png");
    await snap(page, "fullscreen-01-title-fullscreen");

    // Second touch tap exits fullscreen, still on Title and asleep.
    const inFs = await hotspot(page, "fullscreen-toggle");
    await page.touchscreen.tap(inFs.sx, inFs.sy);
    await expect.poll(() => fullscreenElementId(page)).toBeNull();
    st = await getState(page);
    expect(st.activeScene).toBe("Title");
    expect(st.scene.awake).toBe(false);
    expect(st.hotspots.find((h: any) => h.id === "fullscreen-toggle").meta).toMatchObject({ isFullscreen: false });
    expect(await backdropImage(page)).toContain("/bg/title.png");

    // Enter fullscreen again, then wake via touch: fullscreen stays on Map.
    const again = await hotspot(page, "fullscreen-toggle");
    await page.touchscreen.tap(again.sx, again.sy);
    await expect.poll(() => fullscreenElementId(page)).toBe("app");
    await tapHotspotTouch(page, "title-tap");
    await waitScene(page, "Map", 6000);
    expect(await fullscreenElementId(page)).toBe("app");
    expect((await getState(page)).activeScene).toBe("Map");
    expect(await backdropImage(page)).toContain("/bg/map.png");

    // Map also has the button in the same spot, showing the exit icon state.
    const mapBtn = await hotspot(page, "fullscreen-toggle");
    expect(mapBtn.x).toBe(1136);
    expect(mapBtn.y).toBe(46);
    expect(mapBtn.meta).toMatchObject({ isFullscreen: true });

    // Toggling off on Map stays on Map in windowed mode; toggling on re-enters fullscreen.
    await page.touchscreen.tap(mapBtn.sx, mapBtn.sy);
    await expect.poll(() => fullscreenElementId(page)).toBeNull();
    expect((await getState(page)).activeScene).toBe("Map");
    expect((await getState(page)).hotspots.find((h: any) => h.id === "fullscreen-toggle").meta).toMatchObject({
      isFullscreen: false,
    });
    const mapBtn2 = await hotspot(page, "fullscreen-toggle");
    await page.touchscreen.tap(mapBtn2.sx, mapBtn2.sy);
    await expect.poll(() => fullscreenElementId(page)).toBe("app");
    expect((await getState(page)).activeScene).toBe("Map");
    expect((await getState(page)).hotspots.find((h: any) => h.id === "fullscreen-toggle").meta).toMatchObject({
      isFullscreen: true,
    });
    await snap(page, "fullscreen-02-map-fullscreen");

    // Other screens do not show the button; fullscreen persists across them.
    await tapHotspotTouch(page, "island:otthon");
    await waitScene(page, "Island");
    expect(await fullscreenElementId(page)).toBe("app");
    expect((await getState(page)).hotspots.some((h: any) => h.id === "fullscreen-toggle")).toBe(false);

    await tapHotspotTouch(page, "album");
    await waitScene(page, "StickerAlbum");
    expect(await fullscreenElementId(page)).toBe("app");
    expect((await getState(page)).hotspots.some((h: any) => h.id === "fullscreen-toggle")).toBe(false);
    await tapHotspotTouch(page, "album-back");
    await waitScene(page, "Island");
    await tapHotspotTouch(page, "activity:island-game");
    await waitScene(page, "IslandGame");
    expect(await fullscreenElementId(page)).toBe("app");
    expect((await getState(page)).hotspots.some((h: any) => h.id === "fullscreen-toggle")).toBe(false);

    // External exit (Esc/browser) while in a mini-game returns to windowed mode, scene stays put.
    await page.evaluate(() => document.exitFullscreen());
    await expect.poll(() => fullscreenElementId(page)).toBeNull();
    expect((await getState(page)).activeScene).toBe("IslandGame");

    await snap(page, "fullscreen-03-after-exit-minigame");
    expect(errors).toEqual([]);
  });
});

test.describe("Title & Map fullscreen button (desktop)", () => {
  test("mouse click toggles fullscreen without waking; external exit resets the button state", async ({ page }) => {
    test.setTimeout(60_000);
    const errors = trackErrors(page);
    await openApp(page);
    expect(await backdropImage(page)).toContain("/bg/title.png");

    expect((await getState(page)).hotspots.find((h: any) => h.id === "fullscreen-toggle").meta).toMatchObject({
      isFullscreen: false,
    });
    await tapHotspot(page, "fullscreen-toggle");
    await expect.poll(() => fullscreenElementId(page)).toBe("app");
    expect(await backdropImage(page)).toContain("/bg/title.png");
    await expect
      .poll(async () => (await getState(page)).hotspots.find((h: any) => h.id === "fullscreen-toggle").meta.isFullscreen)
      .toBe(true);
    let st = await getState(page);
    expect(st.activeScene).toBe("Title");
    expect(st.scene.awake).toBe(false);
    expect(st.hotspots.find((h: any) => h.id === "fullscreen-toggle").meta).toMatchObject({ isFullscreen: true });
    await page.waitForTimeout(500);
    expect((await getState(page)).activeScene).toBe("Title");

    // Browser/Esc-style external exit updates the icon state via fullscreenchange.
    await page.evaluate(() => document.exitFullscreen());
    await expect.poll(async () => (await getState(page)).hotspots.find((h: any) => h.id === "fullscreen-toggle").meta.isFullscreen).toBe(false);
    expect(await fullscreenElementId(page)).toBeNull();
    st = await getState(page);
    expect(st.activeScene).toBe("Title");
    expect(st.scene.awake).toBe(false);

    // Toggle back in, then wake the app normally with a mouse click: still fullscreen on Map.
    await tapHotspot(page, "fullscreen-toggle");
    await expect.poll(() => fullscreenElementId(page)).toBe("app");
    await tapHotspot(page, "title-tap");
    await waitScene(page, "Map", 6000);
    expect(await fullscreenElementId(page)).toBe("app");
    expect(await backdropImage(page)).toContain("/bg/map.png");
    expect((await getState(page)).hotspots.find((h: any) => h.id === "fullscreen-toggle").meta).toMatchObject({
      isFullscreen: true,
    });
    expect(errors).toEqual([]);
  });

  test("button is hidden when element fullscreen is disabled (unsupported browser/iframe)", async ({ page }) => {
    const errors = trackErrors(page);
    await page.addInitScript(() => {
      Object.defineProperty(Document.prototype, "fullscreenEnabled", {
        configurable: true,
        get: () => false,
      });
    });
    await openApp(page, FAST_QUERY);
    await waitTitleReady(page);
    const st = await getState(page);
    expect(st.activeScene).toBe("Title");
    expect(st.hotspots.some((h: any) => h.id === "fullscreen-toggle")).toBe(false);
    expect(st.hotspots.some((h: any) => h.id === "adult-gate")).toBe(true);
    expect(st.hotspots.some((h: any) => h.id === "title-tap")).toBe(true);

    // Normal wake still works; the button is hidden on Map too.
    await tapHotspot(page, "title-tap");
    await waitScene(page, "Map", 5000);
    const mapSt = await getState(page);
    expect(mapSt.activeScene).toBe("Map");
    expect(mapSt.hotspots.some((h: any) => h.id === "fullscreen-toggle")).toBe(false);
    expect(errors).toEqual([]);
  });
});

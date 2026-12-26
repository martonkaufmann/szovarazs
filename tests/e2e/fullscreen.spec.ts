import { test, expect, type Page } from "@playwright/test";
import { FAST_QUERY, getState, hotspot, openApp, seedProgress, snap, tapHotspot, waitScene } from "./helpers.ts";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

async function tapHotspotTouch(page: Page, id: string): Promise<void> {
  const h = await hotspot(page, id);
  await page.touchscreen.tap(h.sx, h.sy);
}

async function expectFsMeta(page: Page, value: boolean): Promise<void> {
  await expect
    .poll(async () => (await getState(page)).hotspots.find((h: any) => h.id === "fullscreen-toggle")?.meta?.isFullscreen)
    .toBe(value);
}

async function fullscreenElementId(page: Page): Promise<string | null> {
  return page.evaluate(() => document.fullscreenElement?.id ?? null);
}

async function backdropImage(page: Page): Promise<string> {
  return page.evaluate(() => getComputedStyle(document.getElementById("app")!, "::before").backgroundImage);
}

test.describe("Map fullscreen button (touch)", () => {
  test.use({ viewport: { width: 1024, height: 600 }, hasTouch: true, isMobile: true });

  test("touch toggle enters/exits fullscreen on Map without navigating; fullscreen persists through gameplay", async ({ page }) => {
    test.setTimeout(90_000);
    const errors = trackErrors(page);
    await seedProgress(page, { otthon: { anya: { met: true, summoned: 1 } } }, {}, { otthon: { points: 1 } });
    await openApp(page);
    expect((await getState(page)).activeScene).toBe("Map");
    expect(await backdropImage(page)).toContain("/bg/map.png");

    const before = await hotspot(page, "fullscreen-toggle");
    expect(before.meta).toMatchObject({ isFullscreen: false });

    await page.touchscreen.tap(before.sx, before.sy);
    await expect.poll(() => fullscreenElementId(page)).toBe("app");
    let st = await getState(page);
    expect(st.activeScene).toBe("Map");
    await expectFsMeta(page, true);

    await page.waitForTimeout(500);
    st = await getState(page);
    expect(st.activeScene).toBe("Map");
    const appBox = await page.locator("#app").boundingBox();
    const canvasBox = await page.locator("#game-root canvas").boundingBox();
    expect(appBox).toMatchObject({ x: 0, y: 0, width: 1024, height: 600 });
    expect(canvasBox).not.toBeNull();
    expect(Math.abs(canvasBox!.width - 1024)).toBeLessThan(2);
    expect(Math.abs(canvasBox!.height - 600)).toBeLessThan(2);
    expect(await backdropImage(page)).toContain("/bg/map.png");
    await snap(page, "fullscreen-01-map-fullscreen-touch");

    const inFs = await hotspot(page, "fullscreen-toggle");
    await page.touchscreen.tap(inFs.sx, inFs.sy);
    await expect.poll(() => fullscreenElementId(page)).toBeNull();
    st = await getState(page);
    expect(st.activeScene).toBe("Map");
    await expectFsMeta(page, false);

    const again = await hotspot(page, "fullscreen-toggle");
    await page.touchscreen.tap(again.sx, again.sy);
    await expect.poll(() => fullscreenElementId(page)).toBe("app");
    await expectFsMeta(page, true);
    await snap(page, "fullscreen-02-map-fullscreen");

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

    await page.evaluate(() => document.exitFullscreen());
    await expect.poll(() => fullscreenElementId(page)).toBeNull();
    expect((await getState(page)).activeScene).toBe("IslandGame");

    await snap(page, "fullscreen-03-after-exit-minigame");
    expect(errors).toEqual([]);
  });
});

test.describe("Map fullscreen button (desktop)", () => {
  test("mouse click toggles fullscreen on Map without navigating; external exit resets the button state", async ({ page }) => {
    test.setTimeout(60_000);
    const errors = trackErrors(page);
    await openApp(page);
    expect((await getState(page)).activeScene).toBe("Map");
    expect(await backdropImage(page)).toContain("/bg/map.png");

    await expectFsMeta(page, false);
    await tapHotspot(page, "fullscreen-toggle");
    await expect.poll(() => fullscreenElementId(page)).toBe("app");
    await expectFsMeta(page, true);
    let st = await getState(page);
    expect(st.activeScene).toBe("Map");
    await page.waitForTimeout(400);
    expect((await getState(page)).activeScene).toBe("Map");

    await page.evaluate(() => document.exitFullscreen());
    await expectFsMeta(page, false);
    expect(await fullscreenElementId(page)).toBeNull();
    expect((await getState(page)).activeScene).toBe("Map");
    expect(await backdropImage(page)).toContain("/bg/map.png");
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
    const st = await getState(page);
    expect(st.activeScene).toBe("Map");
    expect(st.hotspots.some((h: any) => h.id === "fullscreen-toggle")).toBe(false);
    expect(st.hotspots.some((h: any) => h.id === "adult-gate")).toBe(true);

    await tapHotspot(page, "island:otthon");
    await waitScene(page, "IslandGame");
    expect(errors).toEqual([]);
  });
});

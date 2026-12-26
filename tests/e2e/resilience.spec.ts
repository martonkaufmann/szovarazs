import { test, expect } from "@playwright/test";
import { FAST_QUERY, enterIsland, getState, hotspot, openApp, waitScene } from "./helpers.ts";

/**
 * Regression tests for real-device resilience on the map-first flow:
 * - booting into Map and playing must never depend on Web Audio succeeding
 * - audio unlock on first tap must never block island navigation
 * - the adult gate / settings dialogs must be usable and leavable from Touch
 */
test.describe("Map-first & adult-gate resilience", () => {
  test("Map boots and island game plays even when AudioContext.resume() never resolves", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 800, height: 390 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => {
      const proto = (window.AudioContext || (window as any).webkitAudioContext)?.prototype;
      if (proto) proto.resume = () => new Promise(() => {});
    });
    await openApp(page, FAST_QUERY);
    expect((await getState(page)).activeScene).toBe("Map");
    const tap = async (id: string) => {
      const h = await hotspot(page, id);
      await page.touchscreen.tap(h.sx, h.sy);
    };
    await tap("map-bee");
    await tap("island:otthon");
    await waitScene(page, "IslandGame", 5000);
    expect((await getState(page)).scene.islandId).toBe("otthon");
    expect(errors).toEqual([]);
    await context.close();
  });

  test("Map boots and island game plays even when AudioContext construction throws", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 800, height: 390 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => {
      class BrokenAudioContext {
        constructor() {
          throw new Error("Web Audio blocked on this device");
        }
      }
      Object.defineProperty(window, "AudioContext", { configurable: true, value: BrokenAudioContext });
      Object.defineProperty(window, "webkitAudioContext", { configurable: true, value: BrokenAudioContext });
    });
    await openApp(page, FAST_QUERY);
    expect((await getState(page)).activeScene).toBe("Map");
    await enterIsland(page, "otthon");
    expect((await getState(page)).activeScene).toBe("IslandGame");
    expect((await getState(page)).scene.islandId).toBe("otthon");
    expect(errors).toEqual([]);
    await context.close();
  });

  test("Touch on a phone: Map gear → gate cancel; then hold with a real touch pointer opens and closes the Adult Corner, then play", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 800, height: 390 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await openApp(page, FAST_QUERY);
    const cdp = await context.newCDPSession(page);
    const tapHotspotTouch = async (id: string) => {
      const h = await hotspot(page, id);
      await page.touchscreen.tap(h.sx, h.sy);
    };

    await tapHotspotTouch("adult-gate");
    await expect(page.locator("dialog.gate-dialog[open]")).toBeVisible();
    await page.locator(".gate-close").tap();
    await expect(page.locator("dialog.gate-dialog[open]")).toHaveCount(0);
    await page.waitForTimeout(300);
    expect((await getState(page)).activeScene).toBe("Map");

    await tapHotspotTouch("adult-gate");
    await expect(page.locator("dialog.gate-dialog[open]")).toBeVisible();
    const holdBox = (await page.locator("#adult-hold").boundingBox())!;
    const hx = holdBox.x + holdBox.width / 2;
    const hy = holdBox.y + holdBox.height / 2;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: hx, y: hy }] });
    await page.waitForTimeout(90);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForTimeout(320);
    await expect(page.locator("dialog.adult-dialog[open]")).toHaveCount(0);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: hx, y: hy }] });
    await page.waitForTimeout(520);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(page.locator("dialog.adult-dialog[open]")).toBeVisible();

    await page.locator("dialog.adult-dialog[open] .adult-head button[type=submit]").tap();
    await expect(page.locator("dialog.adult-dialog[open]")).toHaveCount(0);
    await page.waitForTimeout(350);
    expect((await getState(page)).activeScene).toBe("Map");
    await tapHotspotTouch("island:otthon");
    await waitScene(page, "IslandGame", 5000);
    expect((await getState(page)).scene.islandId).toBe("otthon");
    expect(errors).toEqual([]);
    await context.close();
  });
});

import { test, expect } from "@playwright/test";
import { FAST_QUERY, enterIsland, getState, hotspot, openApp, tapHotspot, waitScene } from "./helpers.ts";

/**
 * Regression tests for real-device resilience:
 * - the Title → Map transition must never depend on Web Audio succeeding
 * - the adult gate / settings dialogs must be usable and leavable from Touch
 */
test.describe("Title & adult-gate resilience", () => {
  test("Title wake reaches Map even when AudioContext.resume() never resolves", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 800, height: 390 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => {
      const proto = (window.AudioContext || (window as any).webkitAudioContext)?.prototype;
      if (proto) proto.resume = () => new Promise(() => {});
    });
    await openApp(page, FAST_QUERY);
    const tap = async (id: string) => {
      const h = await hotspot(page, id);
      await page.touchscreen.tap(h.sx, h.sy);
    };
    await tap("title-tap");
    await waitScene(page, "Map", 4000);
    expect((await getState(page)).activeScene).toBe("Map");
    // Map is interactive too (input was re-enabled / never blocked).
    await tap("island:otthon");
    // Barren (0-point) Otthon goes straight into the mini-game.
    await waitScene(page, "IslandGame", 5000);
    expect((await getState(page)).scene.islandId).toBe("otthon");
    expect(errors).toEqual([]);
    await context.close();
  });

  test("Title wake reaches Map even when AudioContext construction throws", async ({ browser }) => {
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
    await tapHotspot(page, "title-tap");
    await waitScene(page, "Map", 4000);
    expect((await getState(page)).activeScene).toBe("Map");
    await enterIsland(page, "otthon");
    expect((await getState(page)).scene.islandId).toBe("otthon");
    // No unhandled rejections from the silent fallback.
    expect(errors).toEqual([]);
    await context.close();
  });

  test("Touch on a phone: Title gear → gate cancel → wake; then hold with a real touch pointer opens and closes the Adult Corner", async ({ browser }) => {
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

    // 1) Open the gate from Title, cancel it with the ✕ button → still on Title.
    await tapHotspotTouch("adult-gate");
    await expect(page.locator("dialog.gate-dialog[open]")).toBeVisible();
    await page.locator(".gate-close").tap();
    await expect(page.locator("dialog.gate-dialog[open]")).toHaveCount(0);
    await page.waitForTimeout(300);
    expect((await getState(page)).activeScene).toBe("Title");

    // 2) Open the gate again and hold the round button with real touch events.
    await tapHotspotTouch("adult-gate");
    await expect(page.locator("dialog.gate-dialog[open]")).toBeVisible();
    const holdBox = (await page.locator("#adult-hold").boundingBox())!;
    const hx = holdBox.x + holdBox.width / 2;
    const hy = holdBox.y + holdBox.height / 2;
    // A short touch cancels (child-proof).
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: hx, y: hy }] });
    await page.waitForTimeout(90);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForTimeout(320);
    await expect(page.locator("dialog.adult-dialog[open]")).toHaveCount(0);
    // Full hold (300 ms in test mode) opens the adult panel.
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: hx, y: hy }] });
    await page.waitForTimeout(520);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(page.locator("dialog.adult-dialog[open]")).toBeVisible();

    // 3) Close the adult panel by touching „Bezárás”, back on Title, then wake Szikra by touch.
    await page.locator("dialog.adult-dialog[open] .adult-head button[type=submit]").tap();
    await expect(page.locator("dialog.adult-dialog[open]")).toHaveCount(0);
    await page.waitForTimeout(350);
    expect((await getState(page)).activeScene).toBe("Title");
    await tapHotspotTouch("title-tap");
    await waitScene(page, "Map", 5000);
    expect((await getState(page)).activeScene).toBe("Map");
    await tapHotspotTouch("island:otthon");
    await waitScene(page, "IslandGame", 5000);
    expect((await getState(page)).scene.islandId).toBe("otthon");
    expect(errors).toEqual([]);
    await context.close();
  });
});

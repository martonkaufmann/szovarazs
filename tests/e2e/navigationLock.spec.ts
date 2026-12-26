import { test, expect, type Page } from "@playwright/test";
import {
  clearAudioLog,
  enterIsland,
  getState,
  openApp,
  seedProgress,
  tapHotspot,
  waitScene,
  waitTitleReady,
  wakeTitleToMap,
} from "./helpers.ts";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

async function browserBack(page: Page): Promise<void> {
  await page.goBack({ timeout: 2500 }).catch(() => null);
  await page.waitForTimeout(150);
}

test.describe("Browser back/forward lock", () => {
  test("browser Back/Forward never change app screens or leave the URL; in-app buttons still navigate", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);

    // Start with a real cross-document history entry behind the app.
    await page.goto("about:blank");
    // Non-barren island (points 1) keeps the hub flow with its back-map button.
    // Registered after about:blank so localStorage is never touched on that opaque origin.
    await seedProgress(page, { otthon: { mama: { met: true, summoned: 1 } } }, {}, { otthon: { points: 1 } });
    await openApp(page);
    const appUrl = page.url();
    const startedOnTop = await page.evaluate(() => ({ len: history.length, state: history.state }));
    expect(startedOnTop.state).toEqual({ szGuard: 1, pos: "top" });

    // Edge-swipe overscroll / touch panning is already disabled in CSS.
    const styles = await page.evaluate(() => ({
      htmlOverscroll: getComputedStyle(document.documentElement).overscrollBehavior,
      bodyOverscroll: getComputedStyle(document.body).overscrollBehavior,
      bodyTouchAction: getComputedStyle(document.body).touchAction,
      appPosition: getComputedStyle(document.getElementById("app")!).position,
    }));
    expect(styles).toEqual({
      htmlOverscroll: "none",
      bodyOverscroll: "none",
      bodyTouchAction: "none",
      appPosition: "fixed",
    });

    // Normal in-app navigation: Title → Map → Island.
    await wakeTitleToMap(page);
    await enterIsland(page, "otthon");
    expect((await getState(page)).activeScene).toBe("Island");

    // Browser Back button/traversal + direct history APIs stay on Island.
    await browserBack(page);
    expect(page.url()).toBe(appUrl);
    let st = await getState(page);
    expect(st.activeScene).toBe("Island");
    expect(st.scene.islandId).toBe("otthon");

    await page.evaluate(() => history.back());
    await page.waitForTimeout(150);
    expect(page.url()).toBe(appUrl);
    st = await getState(page);
    expect(st.activeScene).toBe("Island");

    // Forward (button/traversal/API) cannot change the screen or URL either.
    await page.goForward({ timeout: 2500 }).catch(() => null);
    await page.evaluate(() => history.forward());
    await page.waitForTimeout(150);
    expect(page.url()).toBe(appUrl);
    st = await getState(page);
    expect(st.activeScene).toBe("Island");
    expect(st.scene.islandId).toBe("otthon");

    // Rapid concurrent browser Back presses all bounce back to the same screen.
    await Promise.all(Array.from({ length: 4 }, () => page.goBack({ timeout: 2500 }).catch(() => null)));
    await page.waitForTimeout(250);
    expect(page.url()).toBe(appUrl);
    st = await getState(page);
    expect(st.activeScene).toBe("Island");
    expect(st.scene.islandId).toBe("otthon");
    const afterBacks = await page.evaluate(() => ({ len: history.length, state: history.state }));
    expect(afterBacks.len).toBe(startedOnTop.len);
    expect(afterBacks.state).toEqual({ szGuard: 1, pos: "top" });

    // A full reload (manual refresh / PWA update) keeps history.length stable
    // and re-installs the guard without adding entries.
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitTitleReady(page);
    const afterReload = await page.evaluate(() => ({ len: history.length, state: history.state }));
    expect(afterReload.len).toBe(startedOnTop.len);
    expect(afterReload.state).toEqual({ szGuard: 1, pos: "top" });
    expect((await getState(page)).activeScene).toBe("Title");

    await wakeTitleToMap(page);
    expect((await getState(page)).activeScene).toBe("Map");
    await browserBack(page);
    expect(page.url()).toBe(appUrl);
    expect((await getState(page)).activeScene).toBe("Map");

    // In-app navigation buttons remain the only way to change screens:
    // Island → back-map → Map works normally.
    await enterIsland(page, "otthon");
    await tapHotspot(page, "back-map");
    await waitScene(page, "Map");
    expect((await getState(page)).activeScene).toBe("Map");
    expect(page.url()).toBe(appUrl);

    await clearAudioLog(page);
    expect(errors).toEqual([]);
  });

  test("back does not dismiss adult dialogs; desktop Esc closes only the topmost dialog", async ({ page }) => {
    test.setTimeout(90_000);
    const errors = trackErrors(page);
    await openApp(page);
    const appUrl = page.url();

    // Open the hold gate.
    await tapHotspot(page, "adult-gate");
    await expect(page.locator("dialog.gate-dialog[open]")).toBeVisible();

    // Browser Back (button + history API) leaves the dialog and Title untouched.
    await browserBack(page);
    await page.evaluate(() => history.back());
    await page.waitForTimeout(150);
    expect(page.url()).toBe(appUrl);
    await expect(page.locator("dialog.gate-dialog[open]")).toBeVisible();
    expect((await getState(page)).activeScene).toBe("Title");

    // The native cancel event is vetoed (blocks Android back / CloseWatcher dismissal).
    const cancelPrevented = await page.evaluate(() => {
      const dialog = document.querySelector<HTMLDialogElement>("dialog.gate-dialog")!;
      const ev = new Event("cancel", { cancelable: true });
      dialog.dispatchEvent(ev);
      return ev.defaultPrevented;
    });
    expect(cancelPrevented).toBe(true);
    await expect(page.locator("dialog.gate-dialog[open]")).toBeVisible();

    // Desktop Esc still closes the gate dialog.
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog.gate-dialog[open]")).toHaveCount(0);
    await page.waitForTimeout(150);
    expect((await getState(page)).activeScene).toBe("Title");

    // Hold to open the settings panel, then open the nested reset confirmation.
    await tapHotspot(page, "adult-gate");
    const hold = page.locator("#adult-hold");
    const box = (await hold.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(520);
    await page.mouse.up();
    await expect(page.locator("dialog.adult-dialog[open]")).toBeVisible();

    // Back while the settings panel is open does not dismiss it.
    await browserBack(page);
    await expect(page.locator("dialog.adult-dialog[open]")).toBeVisible();
    expect(page.url()).toBe(appUrl);

    await page.locator("#adult-reset-btn").click();
    await expect(page.locator("dialog.confirm-dialog[open]")).toBeVisible();

    // First Esc closes only the nested confirmation; settings panel stays open.
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog.confirm-dialog[open]")).toHaveCount(0);
    await expect(page.locator("dialog.adult-dialog[open]")).toBeVisible();

    // Second Esc closes the settings panel and returns input to the game.
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog.adult-dialog[open]")).toHaveCount(0);
    await page.waitForTimeout(150);
    expect((await getState(page)).activeScene).toBe("Title");

    // Cancel event on the reset confirmation is also vetoed.
    await tapHotspot(page, "adult-gate");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(520);
    await page.mouse.up();
    await expect(page.locator("dialog.adult-dialog[open]")).toBeVisible();
    await page.locator("#adult-reset-btn").click();
    const confirmCancelPrevented = await page.evaluate(() => {
      const dialog = document.querySelector<HTMLDialogElement>("dialog.confirm-dialog")!;
      const ev = new Event("cancel", { cancelable: true });
      dialog.dispatchEvent(ev);
      return ev.defaultPrevented;
    });
    expect(confirmCancelPrevented).toBe(true);

    expect(errors).toEqual([]);
  });
});

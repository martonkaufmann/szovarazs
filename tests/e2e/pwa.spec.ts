import { test, expect, type Page } from "@playwright/test";
import {
  FAST_QUERY,
  MODE_BAGS,
  clearAudioLog,
  enterIsland,
  enterIslandGame,
  expectAudioContains,
  getState,
  openApp,
  playCurrentChallenge,
  seedProgress,
  snap,
  tapHotspot,
  waitScene,
  waitTitleReady,
  wakeTitleToMap,
} from "./helpers.ts";

async function expectBackdropPlate(page: Page, plate: string): Promise<void> {
  const info = await page.evaluate(() => {
    const app = document.getElementById("app")!;
    const before = getComputedStyle(app, "::before");
    return {
      variable: getComputedStyle(document.documentElement).getPropertyValue("--scene-bg-image").trim(),
      image: before.backgroundImage,
      size: before.backgroundSize,
      filter: before.filter,
    };
  });
  expect(info.variable).toContain(`bg/${plate}.png`);
  expect(info.image).toContain(`/bg/${plate}.png`);
  expect(info.image).not.toBe("none");
  expect(info.size).toBe("cover");
  expect(info.filter).toContain("blur(10px)");
}

test.describe("PWA offline, responsive & portrait safety", () => {
  test("Service Worker precaches everything; installed app plays a full round completely offline", async ({ page, context }) => {
    const pageErrors: string[] = [];
    const failedRequests: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("requestfailed", (req) => failedRequests.push(req.url()));

    await seedProgress(page, { otthon: {} }, {}, { otthon: { points: 0, modeBag: [...MODE_BAGS.traceFirst] } });
    await openApp(page);

    // Manifest contract
    const manifest = await page.evaluate(async () => (await fetch("./manifest.webmanifest")).json());
    expect(manifest.name).toBe("Szóvarázs");
    expect(manifest.display).toBe("fullscreen");
    expect(manifest.display_override).toEqual(["fullscreen", "standalone"]);
    expect(manifest.orientation).toBe("landscape");
    expect(manifest.start_url).toBe("./");
    expect(manifest.scope).toBe("./");
    expect(manifest.lang).toBe("hu");
    expect(manifest.icons.filter((i: any) => i.purpose === "maskable").length).toBe(2);
    expect(manifest.icons.filter((i: any) => i.purpose === "any").length).toBe(2);

    // Wait until the SW is active, controlling this page & the full precache is populated.
    const swInfo = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise<void>((resolve) => {
          navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), { once: true });
          window.setTimeout(() => resolve(), 6000);
        });
      }
      return { active: Boolean(reg.active), controlled: Boolean(navigator.serviceWorker.controller), scope: reg.scope };
    });
    expect(swInfo.active).toBe(true);
    expect(swInfo.controlled).toBe(true);
    expect(swInfo.scope).toContain("localhost:4173/");

    await expect
      .poll(
        async () =>
          page.evaluate(async () => {
            let total = 0;
            for (const key of await caches.keys()) {
              const cache = await caches.open(key);
              total += (await cache.keys()).length;
            }
            return total;
          }),
        { timeout: 45_000, message: "precache should hold all built assets, sprites & clips" },
      )
      .toBeGreaterThanOrEqual(650);

    // Go completely offline and reload the app from the Service Worker cache.
    await context.setOffline(true);
    expect(await page.evaluate(() => navigator.onLine)).toBe(false);
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitTitleReady(page);
    expect((await getState(page)).activeScene).toBe("Title");

    // Full gameplay offline: wake → map → island → unified game tracing challenge → reveal → saved progress.
    await wakeTitleToMap(page);
    await enterIsland(page, "otthon");
    await enterIslandGame(page);
    await clearAudioLog(page);
    await playCurrentChallenge(page);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completed === true, null, { timeout: 8000 });
    await expectAudioContains(page, "voice:word:mama:slow");
    await expectAudioContains(page, "voice:word:mama:normal");
    await expectAudioContains(page, "sfx:ui_hatch");
    await expect.poll(async () => (await getState(page)).progress.islands.otthon.words.mama.met, { timeout: 15_000 }).toBe(true);
    expect((await getState(page)).progress.islands.otthon.points).toBe(1);
    await page.waitForTimeout(350);
    await snap(page, "31-offline-trace-challenge");

    // Saved offline as well (v2 schema).
    const saved = await page.evaluate(() => JSON.parse(window.localStorage.getItem("szovarazs.progress.v2") ?? "{}"));
    expect(saved.islands.otthon.mama.met).toBe(true);
    expect(saved.islandGoals.otthon.points).toBe(1);
    expect(saved.schemaVersion).toBe(2);

    // The new Flaticon mascot bee is also precached and available while fully offline.
    const mascotOffline = await page.evaluate(async () => {
      const res = await fetch("./assets/flaticon/mascot/bee.png");
      const buf = await res.arrayBuffer();
      return { ok: res.ok, status: res.status, bytes: buf.byteLength };
    });
    expect(mascotOffline.ok).toBe(true);
    expect(mascotOffline.bytes).toBeGreaterThan(3000);

    await context.setOffline(false);
    expect(pageErrors).toEqual([]);
    expect(failedRequests).toEqual([]);
    void FAST_QUERY;
    void tapHotspot;
    void waitScene;
  });

  test("Portrait phones show the non-text rotate overlay; tablet and phone landscape scale cleanly with working hotspots", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    // Narrow portrait → friendly rotating-phone animation, no text.
    await page.setViewportSize({ width: 390, height: 844 });
    await openApp(page);
    const overlay = page.locator("#rotate-overlay");
    await expect(overlay).toBeVisible();
    expect(await overlay.evaluate((el) => getComputedStyle(el).display)).toBe("flex");
    expect((await overlay.innerText()).trim()).toBe("");
    await snap(page, "27-portrait-rotate");

    // Rotate to tablet landscape (4:3): overlay hides, canvas fits 16:9 inside the viewport.
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.waitForTimeout(400);
    await expect(overlay).toBeHidden();
    const canvas = page.locator("#game-root canvas");
    const tabletBox = (await canvas.boundingBox())!;
    expect(tabletBox.width).toBeLessThanOrEqual(1024 + 1);
    expect(tabletBox.height).toBeLessThanOrEqual(768 + 1);
    expect(tabletBox.width / tabletBox.height).toBeCloseTo(16 / 9, 2);
    expect(Math.abs(tabletBox.x + tabletBox.width / 2 - 512)).toBeLessThan(3);
    expect(Math.abs(tabletBox.y + tabletBox.height / 2 - 384)).toBeLessThan(3);
    await expectBackdropPlate(page, "title");
    await snap(page, "28-tablet-title");
    // Hotspot mapping works at non-1280×720 canvas sizes. The islands map
    // expands edge-to-edge instead of letterboxing.
    await tapHotspot(page, "title-tap");
    await waitScene(page, "Map");
    await page.waitForTimeout(450);
    await expectBackdropPlate(page, "map");
    const tabletMapBox = (await canvas.boundingBox())!;
    expect(Math.abs(tabletMapBox.width - 1024)).toBeLessThan(2);
    expect(Math.abs(tabletMapBox.height - 768)).toBeLessThan(2);
    await snap(page, "29-tablet-map");

    // Phone landscape (tall 19.5:9): the map fills the whole 844×390 viewport
    // with its logical canvas expanded to the same aspect ratio.
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(450);
    const phoneBox = (await canvas.boundingBox())!;
    expect(Math.abs(phoneBox.width - 844)).toBeLessThan(2);
    expect(Math.abs(phoneBox.height - 390)).toBeLessThan(2);
    const phoneLogical = await page.evaluate(() => {
      const c = document.querySelector("#game-root canvas") as HTMLCanvasElement;
      return { lw: c.width, lh: c.height };
    });
    expect(phoneLogical.lw / phoneLogical.lh).toBeCloseTo(844 / 390, 2);
    expect(phoneLogical.lw).toBeGreaterThanOrEqual(1280);
    expect(phoneLogical.lh).toBeGreaterThanOrEqual(720);
    await expect(overlay).toBeHidden();
    await snap(page, "30-phone-map-fullscreen");
    await tapHotspot(page, "island:otthon");
    await waitScene(page, "Island");
    const st = await getState(page);
    expect(st.scene.islandId).toBe("otthon");
    // Leaving the map restores the standard centered 16:9 viewport for other scenes.
    const islandBox = (await canvas.boundingBox())!;
    expect(islandBox.width / islandBox.height).toBeCloseTo(16 / 9, 2);
    expect(islandBox.height).toBeLessThanOrEqual(390 + 1);
    expect(islandBox.width).toBeLessThanOrEqual(844 + 1);
    await expectBackdropPlate(page, "otthon_awake");
    await snap(page, "30-phone-island-backdrop");

    // The island artwork continues behind mini-games and the album on wide screens.
    await enterIslandGame(page);
    await waitScene(page, "IslandGame");
    await page.waitForTimeout(300);
    await expectBackdropPlate(page, "otthon_awake");
    await snap(page, "31-phone-game-backdrop");
    await tapHotspot(page, "back-to-island");
    await waitScene(page, "Island");
    await tapHotspot(page, "album");
    await waitScene(page, "StickerAlbum");
    await expectBackdropPlate(page, "otthon_awake");
    await snap(page, "32-phone-album-backdrop");

    expect(pageErrors).toEqual([]);
  });
});

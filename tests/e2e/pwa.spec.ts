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
  waitMapReady,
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
        { timeout: 60_000, message: "shell + media caches should hold all built assets, sprites & clips" },
      )
      .toBeGreaterThanOrEqual(760);

    // Go completely offline and reload the app from the Service Worker cache.
    await context.setOffline(true);
    expect(await page.evaluate(() => navigator.onLine)).toBe(false);
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitMapReady(page);
    expect((await getState(page)).activeScene).toBe("Map");

    // Full gameplay offline: map → island → unified game tracing challenge → reveal → saved progress.
    await enterIsland(page, "otthon");
    await enterIslandGame(page);
    await clearAudioLog(page);
    await playCurrentChallenge(page);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completed === true, null, { timeout: 8000 });
    await expectAudioContains(page, "voice:word:anya:phrase");
    await expectAudioContains(page, "sfx:ui_hatch");
    await expect
      .poll(async () => ((await getState(page)).audio.log as string[]).filter((l) => l.startsWith("voice:word:anya:")))
      .toEqual(["voice:word:anya:phrase"]);
    await expect.poll(async () => (await getState(page)).progress.islands.otthon.words.anya.met, { timeout: 15_000 }).toBe(true);
    expect((await getState(page)).progress.islands.otthon.points).toBe(1);
    await page.waitForTimeout(350);
    await snap(page, "31-offline-trace-challenge");

    // Saved offline as well (v2 schema).
    const saved = await page.evaluate(() => JSON.parse(window.localStorage.getItem("szovarazs.progress.v2") ?? "{}"));
    expect(saved.islands.otthon.anya.met).toBe(true);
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

  test("Portrait viewports rotate the game to landscape immediately; landscape tablet and phone fill cleanly with working hotspots", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    // Portrait phone: no blocking prompt; the map is already landscape and rotated
    // sideways to fill the physical screen, with working rotated taps.
    await page.setViewportSize({ width: 390, height: 844 });
    await openApp(page);
    expect(await page.locator("#rotate-overlay").count()).toBe(0);
    expect(await page.evaluate(() => document.documentElement.dataset.landscapeMode)).toBe("rotated");
    expect(await page.evaluate(() => document.documentElement.dataset.landscapeAngle)).toBe("90");
    const canvas = page.locator("#game-root canvas");
    const portraitPhoneBox = (await canvas.boundingBox())!;
    expect(Math.abs(portraitPhoneBox.width - 390)).toBeLessThan(2);
    expect(Math.abs(portraitPhoneBox.height - 844)).toBeLessThan(2);
    const portraitLogical = await page.evaluate(() => {
      const c = document.querySelector("#game-root canvas") as HTMLCanvasElement;
      return { lw: c.width, lh: c.height };
    });
    expect(portraitLogical.lw / portraitLogical.lh).toBeCloseTo(844 / 390, 2);
    expect(portraitLogical.lw).toBeGreaterThanOrEqual(1280);
    expect(portraitLogical.lh).toBeGreaterThanOrEqual(720);
    await snap(page, "27-portrait-landscape-map");
    await tapHotspot(page, "album");
    await waitScene(page, "StickerAlbum");
    await tapHotspot(page, "album-back");
    await waitScene(page, "Map");

    // Portrait tablet: logical landscape 1024×768 fills the rotated physical screen.
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.waitForTimeout(450);
    expect(await page.evaluate(() => document.documentElement.dataset.landscapeAngle)).toBe("90");
    const portraitTabletBox = (await canvas.boundingBox())!;
    expect(Math.abs(portraitTabletBox.width - 768)).toBeLessThan(2);
    expect(Math.abs(portraitTabletBox.height - 1024)).toBeLessThan(2);
    const portraitTabletLogical = await page.evaluate(() => {
      const c = document.querySelector("#game-root canvas") as HTMLCanvasElement;
      return { lw: c.width, lh: c.height };
    });
    expect(portraitTabletLogical.lw / portraitTabletLogical.lh).toBeCloseTo(1024 / 768, 2);
    await expectBackdropPlate(page, "map");
    await tapHotspot(page, "album");
    await waitScene(page, "StickerAlbum");
    await tapHotspot(page, "album-back");
    await waitScene(page, "Map");
    await page.waitForTimeout(350);
    await snap(page, "28-portrait-tablet-landscape-map");

    // Native landscape tablet (4:3): map EXPAND fills the whole 1024×768 viewport.
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => document.documentElement.dataset.landscapeMode)).toBe("native");
    expect(await page.evaluate(() => document.documentElement.dataset.landscapeAngle)).toBe("0");
    const tabletMapBox = (await canvas.boundingBox())!;
    expect(Math.abs(tabletMapBox.width - 1024)).toBeLessThan(2);
    expect(Math.abs(tabletMapBox.height - 768)).toBeLessThan(2);
    await expectBackdropPlate(page, "map");
    await tapHotspot(page, "album");
    await waitScene(page, "StickerAlbum");
    await tapHotspot(page, "album-back");
    await waitScene(page, "Map");
    await page.waitForTimeout(350);
    await expectBackdropPlate(page, "map");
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
    await snap(page, "30-phone-map-fullscreen");
    await tapHotspot(page, "island:otthon");
    // Barren Otthon goes straight into the game on the standard 16:9 viewport.
    await waitScene(page, "IslandGame");
    const st = await getState(page);
    expect(st.scene.islandId).toBe("otthon");
    expect(st.hotspots.some((h: any) => h.id === "activity:island-game")).toBe(false);
    // Leaving the map restores the standard centered 16:9 viewport for other scenes.
    const islandBox = (await canvas.boundingBox())!;
    expect(islandBox.width / islandBox.height).toBeCloseTo(16 / 9, 2);
    expect(islandBox.height).toBeLessThanOrEqual(390 + 1);
    expect(islandBox.width).toBeLessThanOrEqual(844 + 1);
    await expectBackdropPlate(page, "otthon_awake");
    await snap(page, "31-phone-game-backdrop");

    // Still barren after no completed games: back returns to the map, then album.
    await tapHotspot(page, "back-to-island");
    await waitScene(page, "Map");
    await tapHotspot(page, "album");
    await waitScene(page, "StickerAlbum");
    await expectBackdropPlate(page, "otthon_awake");
    await snap(page, "32-phone-album-backdrop");

    expect(pageErrors).toEqual([]);
  });
});

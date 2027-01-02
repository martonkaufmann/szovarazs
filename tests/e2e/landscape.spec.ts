import { test, expect, type Page } from "@playwright/test";
import {
  FAST_QUERY,
  MODE_BAGS,
  dragOrderTileToSlot,
  dragWrongOrderTileToSlots,
  enterIsland,
  enterIslandGame,
  expectAudioContains,
  getState,
  openApp,
  pressAndDragCurrentStroke,
  releasePointer,
  screenPoint,
  seedProgress,
  snap,
  tapHotspot,
  tapOrderSpeaker,
  traceCurrentLetter,
  waitMapReady,
  waitScene,
} from "./helpers.ts";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

async function tilt(page: Page, gamma: number): Promise<void> {
  await page.evaluate((g) => {
    const ev = new Event("deviceorientation");
    Object.defineProperties(ev, { beta: { value: 0 }, gamma: { value: g }, alpha: { value: 0 } });
    window.dispatchEvent(ev);
  }, gamma);
}

async function flipToCounterClockwise(page: Page): Promise<void> {
  await tilt(page, 90);
  await page.waitForTimeout(300);
  await tilt(page, 90);
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.landscapeAngle)).toBe("-90");
}

async function dragTileByValue(page: Page, value: string, slotIndex: number): Promise<void> {
  const st = await getState(page);
  const tile = (st.scene.trayTiles as any[]).find((t) => t.value === value && t.state === "tray");
  if (!tile) throw new Error(`No tray tile "${value}"`);
  await dragOrderTileToSlot(page, tile.id, slotIndex);
}

test.describe("Always-landscape presentation", () => {
  test("held portrait shows landscape from boot and supports rotated ordering and both directions", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);

    // Before game JS runs, the inline critical shell is already sideways.
    let releaseJs: (() => void) | null = null;
    const gate = new Promise<void>((resolve) => {
      releaseJs = resolve;
    });
    await page.route("**/assets/index-*.js", async (route) => {
      await gate;
      await route.continue();
    });
    await page.setViewportSize({ width: 768, height: 1024 });
    await seedProgress(
      page,
      { finomsagok: {} },
      { unlockAll: true },
      { finomsagok: { points: 0, modeBag: [...MODE_BAGS.orderFirst] } },
    );
    await page.goto(`/${FAST_QUERY}`, { waitUntil: "commit" });
    await expect(page.locator("#boot-loader .boot-title")).toBeVisible();
    const bootInfo = await page.evaluate(() => {
      const loader = document.getElementById("boot-loader")!;
      const r = loader.getBoundingClientRect();
      return {
        box: { x: r.x, y: r.y, width: r.width, height: r.height },
        rotation: getComputedStyle(loader).transform,
      };
    });
    expect(Math.abs(bootInfo.box.width - 768)).toBeLessThan(3);
    expect(Math.abs(bootInfo.box.height - 1024)).toBeLessThan(3);
    expect(bootInfo.rotation).not.toBe("none");
    await snap(page, "landscape-00-portrait-boot");
    releaseJs!();
    await waitMapReady(page);
    expect(await page.evaluate(() => document.documentElement.dataset.landscapeMode)).toBe("rotated");
    expect(await page.evaluate(() => document.documentElement.dataset.landscapeAngle)).toBe("90");

    await enterIsland(page, "finomsagok");
    await enterIslandGame(page);
    let st = await getState(page);
    expect(st.scene).toMatchObject({ mode: "order", wordId: "alma" });

    await tapOrderSpeaker(page);
    await expectAudioContains(page, "voice:word:alma:normal");
    await dragWrongOrderTileToSlots(page);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.orderWrongTries === 1, null, { timeout: 5000 });
    await page.waitForFunction(() => ((window as any).__szovarazs.getState().scene.trayTiles as any[]).every((t) => t.state === "tray"), null, { timeout: 5000 });
    await dragTileByValue(page, "m", 2);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completedLetters === 1, null, { timeout: 5000 });
    st = await getState(page);
    expect((st.scene.orderSlots as any[]).map((s) => s.filled)).toEqual([false, false, true, false]);
    expect(st.scene.points).toBe(0);
    await snap(page, "landscape-01-portrait-order");

    // Turn the tablet the other way while the OS stays in portrait: the UI flips.
    await flipToCounterClockwise(page);
    st = await getState(page);
    expect((st.scene.orderSlots as any[]).map((s) => s.filled)).toEqual([false, false, true, false]);
    expect(st.scene.completedLetters).toBe(1);
    expect(st.scene.points).toBe(0);
    await snap(page, "landscape-02-counterclockwise-order");

    await dragTileByValue(page, "a", 3);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completedLetters === 2, null, { timeout: 5000 });
    await dragTileByValue(page, "l", 1);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completedLetters === 3, null, { timeout: 5000 });
    await dragTileByValue(page, "a", 0);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completed === true, null, { timeout: 5000 });
    st = await getState(page);
    expect((st.scene.orderSlots as any[]).map((s) => s.filled)).toEqual([true, true, true, true]);
    expect(st.scene.points).toBe(1);
    await expectAudioContains(page, "voice:word:alma:phrase");
    await snap(page, "landscape-03-counterclockwise-complete");
    expect(errors).toEqual([]);
  });

  test("a quarter-turn during a drag cancels quietly; tracing resumes from its frontier", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await page.setViewportSize({ width: 768, height: 1024 });
    await seedProgress(
      page,
      { finomsagok: {} },
      { unlockAll: true },
      { finomsagok: { points: 0, modeBag: [...MODE_BAGS.orderFirst] } },
    );
    await openApp(page);
    await enterIsland(page, "finomsagok");
    await enterIslandGame(page);
    let st = await getState(page);
    const mTile = (st.scene.trayTiles as any[]).find((t) => t.value === "m");
    if (!mTile) throw new Error("Missing M tile");
    const from = await screenPoint(page, mTile.x, mTile.y);
    const slot = st.scene.orderSlots[2];
    const halfway = await screenPoint(page, (mTile.x + slot.x) / 2, 400);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(halfway.x, halfway.y, { steps: 4 });
    expect((await getState(page)).scene.draggingTileId).toBe(mTile.id);
    await flipToCounterClockwise(page);
    await page.waitForFunction(
      () => {
        const s = (window as any).__szovarazs.getState().scene;
        return s.draggingTileId === null && (s.trayTiles as any[]).every((t) => t.state === "tray");
      },
      null,
      { timeout: 5000 },
    );
    await page.mouse.up();
    st = await getState(page);
    expect(st.scene.completedLetters).toBe(0);
    expect(st.scene.points).toBe(0);
    expect((st.scene.orderSlots as any[]).every((s) => !s.filled)).toBe(true);
    await dragTileByValue(page, "m", 2);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completedLetters === 1, null, { timeout: 5000 });

    // Separate fresh session on a tracing challenge to test frontier preservation.
    const tracePage = await page.context().newPage();
    tracePage.on("pageerror", (err) => errors.push(err.message));
    await tracePage.setViewportSize({ width: 768, height: 1024 });
    await seedProgress(tracePage, { otthon: {} }, {}, { otthon: { points: 0, modeBag: [...MODE_BAGS.traceFirst] } });
    await openApp(tracePage);
    await enterIsland(tracePage, "otthon");
    await enterIslandGame(tracePage);
    st = await getState(tracePage);
    expect(st.scene).toMatchObject({ mode: "trace", index: 0, letterIndex: 0, completed: false });
    await pressAndDragCurrentStroke(tracePage, 0.4);
    st = await getState(tracePage);
    expect(st.scene.strokeProgress).toBeGreaterThan(0);
    const progressBefore = st.scene.strokeProgress as number;
    await flipToCounterClockwise(tracePage);
    await releasePointer(tracePage);
    st = await getState(tracePage);
    expect(st.scene.letterIndex).toBe(0);
    expect(st.scene.completed).toBe(false);
    expect(st.scene.points).toBe(0);
    expect(st.scene.strokeProgress).toBeGreaterThanOrEqual(progressBefore);
    const letters = st.scene.graphemes as string[];
    for (let i = 0; i < letters.length; i += 1) await traceCurrentLetter(tracePage);
    await tracePage.waitForFunction(() => (window as any).__szovarazs.getState().scene.completed === true, null, { timeout: 8000 });
    st = await getState(tracePage);
    expect(st.scene.points).toBe(1);
    await expectAudioContains(tracePage, "voice:word:anya:phrase");
    await tracePage.close();
    expect(errors).toEqual([]);
  });

  test("native dialogs and the parent warning stay aligned and usable in rotated portrait", async ({ page }) => {
    test.setTimeout(90_000);
    const errors = trackErrors(page);
    await page.addInitScript(() => {
      (window as unknown as { __failProgressSave?: boolean }).__failProgressSave = false;
      const orig = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key: string, value: string) {
        if ((window as unknown as { __failProgressSave?: boolean }).__failProgressSave && key === "szovarazs.progress.v2") {
          throw new DOMException("Quota exceeded", "QuotaExceededError");
        }
        return orig.call(this, key, value);
      };
    });
    await page.setViewportSize({ width: 768, height: 1024 });
    await seedProgress(page, { otthon: { anya: { met: true, summoned: 1 } } }, {}, { otthon: { points: 1 } });
    await openApp(page);

    const fits = async (selector: string): Promise<void> => {
      const box = (await page.locator(selector).boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(-1);
      expect(box.y).toBeGreaterThanOrEqual(-1);
      expect(box.x + box.width).toBeLessThanOrEqual(768 + 1);
      expect(box.y + box.height).toBeLessThanOrEqual(1024 + 1);
      const transform = await page.locator(selector).evaluate((el) => {
        let node: Element | null = el;
        while (node) {
          const value = getComputedStyle(node).transform;
          if (value && value !== "none") return value;
          node = node.parentElement;
        }
        return "none";
      });
      expect(transform).not.toBe("none");
    };

    await tapHotspot(page, "adult-gate");
    await expect(page.locator("dialog.gate-dialog[open]")).toBeVisible();
    await fits("dialog.gate-dialog[open]");
    await snap(page, "landscape-04-rotated-adult-gate");
    await page.locator("dialog.gate-dialog[open] .gate-close").click();
    await expect(page.locator("dialog.gate-dialog[open]")).toHaveCount(0);

    await tapHotspot(page, "adult-gate");
    const holdBox = (await page.locator("#adult-hold").boundingBox())!;
    await page.mouse.move(holdBox.x + holdBox.width / 2, holdBox.y + holdBox.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(520);
    await page.mouse.up();
    await expect(page.locator("dialog.adult-dialog[open]")).toBeVisible();
    await fits("dialog.adult-dialog[open]");
    await snap(page, "landscape-05-rotated-adult-panel");
    await page.locator("dialog.adult-dialog[open] .adult-head button[type=submit]").click();
    await expect(page.locator("dialog.adult-dialog[open]")).toHaveCount(0);

    // Show the real warning element and confirm its rotated hit target fits and closes.
    await page.evaluate(() => {
      document.getElementById("storage-warning")!.hidden = false;
    });
    await expect(page.locator("#storage-warning")).toBeVisible();
    await fits(".storage-warning-box");
    await snap(page, "landscape-06-rotated-storage-warning");
    const closeBox = (await page.locator("#storage-warning .storage-warning-close").boundingBox())!;
    await page.mouse.click(closeBox.x + closeBox.width / 2, closeBox.y + closeBox.height / 2);
    await expect(page.locator("#storage-warning")).toBeHidden();
    expect(errors).toEqual([]);
  });

  test("installed/fullscreen native landscape lock never blocks play in any browser outcome", async ({ context }) => {
    for (const mode of ["success", "reject", "throw", "pending", "unsupported"] as const) {
      const page = await context.newPage();
      const errors = trackErrors(page);
      await page.addInitScript((kind) => {
        (window as unknown as { __lockCalls?: string[] }).__lockCalls = [];
        const originalMatchMedia = window.matchMedia.bind(window);
        window.matchMedia = ((query: string) => {
          if (query.includes("display-mode: standalone")) {
            return { matches: true, media: query, addEventListener() {}, removeEventListener() {} } as unknown as MediaQueryList;
          }
          return originalMatchMedia(query);
        }) as typeof window.matchMedia;
        const listeners = new Set<EventListener>();
        const orientation = {
          angle: 0,
          type: "portrait-primary",
          addEventListener(_type: string, fn: EventListener) {
            listeners.add(fn);
          },
          removeEventListener(_type: string, fn: EventListener) {
            listeners.delete(fn);
          },
          lock(o: string) {
            (window as unknown as { __lockCalls: string[] }).__lockCalls.push(o);
            if (kind === "success") return Promise.resolve();
            if (kind === "reject") return Promise.reject(new DOMException("Not allowed", "NotAllowedError"));
            if (kind === "throw") throw new DOMException("Not allowed", "SecurityError");
            if (kind === "pending") return new Promise<void>(() => {});
            return undefined;
          },
        };
        if (kind === "unsupported") {
          Object.defineProperty(orientation, "lock", { configurable: true, value: undefined });
        }
        Object.defineProperty(window.screen, "orientation", { configurable: true, get: () => orientation });
      }, mode);
      await openApp(page);
      expect((await getState(page)).activeScene).toBe("Map");
      const calls = await page.evaluate(() => (window as unknown as { __lockCalls?: string[] }).__lockCalls ?? []);
      if (mode === "unsupported") expect(calls).toEqual([]);
      else expect(calls).toEqual(["landscape"]);
      await tapHotspot(page, "album");
      await waitScene(page, "StickerAlbum");
      await tapHotspot(page, "album-back");
      await waitScene(page, "Map");
      expect(errors).toEqual([]);
      await page.close();
    }
  });
});

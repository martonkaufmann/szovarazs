import { test, expect, type Page } from "@playwright/test";
import { FAST_QUERY, expectAudioContains, getState, openApp, screenPoint, snap, tapHotspot, waitScene } from "./helpers.ts";
import { EARTH_LAYERS } from "../../src/data/earthLayers.ts";
import { EARTH_RING_FRACS } from "../../src/logic/earthLayout.ts";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

async function tapCanvasLogical(page: Page, lx: number, ly: number): Promise<void> {
  const p = await screenPoint(page, lx, ly);
  await page.mouse.click(p.x, p.y);
}

test.describe("Earth's layers explorer (Föld rétegei)", () => {
  test("Earth button on map dives into Earth layers with first-person camera pan, 6 layers, 3 facts each, ring taps and rise-back", async ({ page }) => {
    test.setTimeout(90_000);
    const errors = trackErrors(page);
    await openApp(page, FAST_QUERY);
    expect((await getState(page)).activeScene).toBe("Map");

    const mapSt = await getState(page);
    const earthBtn = mapSt.hotspots.find((h: { id: string }) => h.id === "earth-layers-button");
    expect(earthBtn).toBeTruthy();
    // Non-overlapping with all island hotspots and existing map HUD buttons.
    const mapCircles = mapSt.hotspots.filter((h: { id: string }) =>
      h.id.startsWith("island:") || ["album", "solar-system-button", "map-bee"].includes(h.id),
    );
    for (const c of mapCircles) {
      expect(Math.hypot(earthBtn.x - c.x, earthBtn.y - c.y)).toBeGreaterThanOrEqual(earthBtn.r + c.r);
    }

    await tapHotspot(page, "earth-layers-button");
    // First-person camera dive-down transition (not an abrupt cut): earthDive "down" while Map stays active.
    await expect.poll(async () => (await getState(page)).scene.earthDive, { timeout: 10_000 }).toBe("down");
    await page.waitForTimeout(320);
    await snap(page, "earth-00a-dive-early");
    expect((await getState(page)).activeScene).toBe("Map");
    await page.waitForTimeout(540);
    await snap(page, "earth-00b-dive-mid");
    await waitScene(page, "EarthLayers", 15_000);
    await expect.poll(async () => (await getState(page)).scene.earthDive).toBeNull();
    await page.waitForTimeout(600);

    const st0 = await getState(page);
    expect(st0.scene.layerCount).toBe(6);
    expect(st0.scene.selectedLayer).toBeNull();
    const btnHs = st0.hotspots.filter((h: { id: string }) => h.id.startsWith("earth-layer:"));
    expect(btnHs).toHaveLength(6);
    for (const h of btnHs) {
      expect(h.x - h.r).toBeGreaterThanOrEqual(4);
      expect(h.x + h.r).toBeLessThanOrEqual(st0.scene.logicalW - 4);
      for (const o of btnHs) {
        if (o.id !== h.id) expect(Math.hypot(h.x - o.x, h.y - o.y)).toBeGreaterThanOrEqual(h.r + o.r);
      }
    }
    // Action buttons only appear after selecting a layer.
    expect(st0.hotspots.some((h: { id: string }) => h.id === "earth-next-fact")).toBe(false);
    await snap(page, "earth-01-overview");

    // Ambient welcome speaks once when nobody has tapped yet; tapping a layer interrupts cleanly with its fact.
    await expectAudioContains(page, "voice:earth:intro");

    // Tap every layer selector row → correct Hungarian label and fact1 audio.
    for (const layer of EARTH_LAYERS) {
      await tapHotspot(page, `earth-layer:${layer.id}`);
      await expect.poll(async () => (await getState(page)).scene.selectedLayer).toBe(layer.id);
      const st = await getState(page);
      expect(st.scene.selectedName).toBe(layer.nameHu.toUpperCase());
      expect(st.scene.factNumber).toBe(1);
      await expectAudioContains(page, `voice:earth:${layer.id}:fact1`);
    }

    // Next-fact cycles 1→2→3→1 with distinct voice clips; replay repeats current fact.
    await tapHotspot(page, "earth-layer:kopeny");
    await expect.poll(async () => (await getState(page)).scene.selectedLayer).toBe("kopeny");
    await tapHotspot(page, "earth-next-fact");
    await expect.poll(async () => (await getState(page)).scene.factNumber).toBe(2);
    await expectAudioContains(page, "voice:earth:kopeny:fact2");
    await tapHotspot(page, "earth-next-fact");
    await expect.poll(async () => (await getState(page)).scene.factNumber).toBe(3);
    await expectAudioContains(page, "voice:earth:kopeny:fact3");
    await tapHotspot(page, "earth-next-fact");
    await expect.poll(async () => (await getState(page)).scene.factNumber).toBe(1);

    const beforeReplay = ((await getState(page)).audio.log as string[]).filter((l) => l === "voice:earth:kopeny:fact1").length;
    await tapHotspot(page, "earth-replay");
    await expect.poll(async () => ((await getState(page)).audio.log as string[]).filter((l) => l === "voice:earth:kopeny:fact1").length).toBeGreaterThan(beforeReplay);
    await snap(page, "earth-02-mantle-fact-card");

    // Tap directly on concentric cross-section rings (radius-based hit test).
    const g = (await getState(page)).scene.globe as { cx: number; cy: number; r: number };
    await tapCanvasLogical(page, g.cx, g.cy); // exact center → inner core
    await expect.poll(async () => (await getState(page)).scene.selectedLayer).toBe("belsomag");
    await expectAudioContains(page, "voice:earth:belsomag:fact1");
    await tapCanvasLogical(page, g.cx + EARTH_RING_FRACS.outerCore * 0.55 * g.r, g.cy); // outer core
    await expect.poll(async () => (await getState(page)).scene.selectedLayer).toBe("kulsomag");
    await expectAudioContains(page, "voice:earth:kulsomag:fact1");
    await tapCanvasLogical(page, g.cx, g.cy + EARTH_RING_FRACS.innerCore * 0.8 * g.r); // inner core lower half
    await expect.poll(async () => (await getState(page)).scene.selectedLayer).toBe("belsomag");
    await snap(page, "earth-03-inner-core-selected");

    // Back button runs upward camera rise back to islands map and ocean music resumes.
    await tapHotspot(page, "earth-back");
    await expect.poll(async () => (await getState(page)).scene.earthDive, { timeout: 10_000 }).toBe("up");
    await waitScene(page, "Map", 15_000);
    await expectAudioContains(page, "music:map");
    expect(errors).toEqual([]);
  });

  test("dive transition keeps islands map visible (never blank) while Earth's background download is held", async ({ page, context }) => {
    test.setTimeout(60_000);
    const errors = trackErrors(page);

    let releaseHeld: (() => void) | null = null;
    const heldGate = new Promise<void>((resolve) => { releaseHeld = resolve; });
    await context.route("**/assets/bg/earth_layers.png", async (route) => {
      await heldGate;
      await route.continue().catch(() => undefined);
    });

    await openApp(page, "?test=1&holdMs=300");
    expect((await getState(page)).activeScene).toBe("Map");

    await tapHotspot(page, "earth-layers-button");
    await page.waitForTimeout(700);
    expect((await getState(page)).activeScene).toBe("Map");
    expect((await getState(page)).scene.earthDive ?? null).toBeNull();

    releaseHeld!();
    await expect.poll(async () => (await getState(page)).scene.earthDive, { timeout: 10_000 }).toBe("down");
    await waitScene(page, "EarthLayers", 15_000);
    await expect.poll(async () => (await getState(page)).scene.earthDive).toBeNull();
    const st = await getState(page);
    expect(st.scene.layerCount).toBe(6);
    expect(st.hotspots.filter((h: { id: string }) => h.id.startsWith("earth-layer:"))).toHaveLength(6);
    expect(errors).toEqual([]);
  });

  test("fills full viewport on 16:10, ultrawide and 4:3 and handles resize + return to map cleanly", async ({ page }) => {
    test.setTimeout(90_000);
    const errors = trackErrors(page);

    await page.setViewportSize({ width: 1440, height: 900 });
    await openApp(page, FAST_QUERY);
    await tapHotspot(page, "earth-layers-button");
    await waitScene(page, "EarthLayers", 15_000);
    await expect.poll(async () => (await getState(page)).scene.earthDive).toBeNull();

    async function checkLayout(cssW: number, cssH: number): Promise<void> {
      const box = await page.evaluate(() => {
        const r = document.querySelector("canvas")!.getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height };
      });
      expect(Math.abs(box.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(box.y)).toBeLessThanOrEqual(1);
      expect(Math.abs(box.w - cssW)).toBeLessThanOrEqual(1);
      expect(Math.abs(box.h - cssH)).toBeLessThanOrEqual(1);

      const st = await getState(page);
      const hs = st.hotspots.filter((h: { id: string }) => h.id.startsWith("earth-layer:"));
      expect(hs).toHaveLength(6);
      for (const h of hs) {
        for (const o of hs) {
          if (o.id !== h.id) expect(Math.hypot(h.x - o.x, h.y - o.y)).toBeGreaterThanOrEqual(h.r + o.r);
        }
      }
      expect(st.scene.globe.cy + st.scene.globe.r).toBeLessThanOrEqual(st.scene.cardTop);
    }

    await checkLayout(1440, 900);
    await page.setViewportSize({ width: 2560, height: 1080 });
    await page.waitForTimeout(350);
    await checkLayout(2560, 1080);
    await snap(page, "earth-04-ultrawide");

    await page.setViewportSize({ width: 1024, height: 768 });
    await page.waitForTimeout(350);
    await checkLayout(1024, 768);
    await tapHotspot(page, "earth-layer:belsomag");
    await expect.poll(async () => (await getState(page)).scene.selectedLayer).toBe("belsomag");
    await snap(page, "earth-05-4x3");

    // Return to map after resize (uses clean direct fallback when viewport changed during visit).
    await tapHotspot(page, "earth-back");
    await waitScene(page, "Map", 15_000);
    expect((await getState(page)).activeScene).toBe("Map");
    expect(errors).toEqual([]);
  });
});

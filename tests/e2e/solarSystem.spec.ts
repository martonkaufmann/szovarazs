import { test, expect } from "@playwright/test";
import { FAST_QUERY, expectAudioContains, getState, openApp, snap, tapHotspot, waitScene } from "./helpers.ts";
import { CELESTIAL_BODIES } from "../../src/data/solarSystem.ts";
import { SPACE_BODY_SPOTS } from "../../src/logic/solarLayout.ts";

function trackErrors(page: Parameters<typeof openApp>[0]): string[] {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return errors;
}

test.describe("Solar System sky explorer", () => {
  test("Telescope button on map opens sky view with 13 bodies, 3 facts per body, next/replay, Moon, belt, Halley, Bennu and back", async ({ page }) => {
    test.setTimeout(90_000);
    const errors = trackErrors(page);
    await openApp(page, FAST_QUERY);
    expect((await getState(page)).activeScene).toBe("Map");

    // Sky button exists on map and does not overlap any island hotspot.
    const mapSt = await getState(page);
    const skyBtn = mapSt.hotspots.find((h: { id: string }) => h.id === "solar-system-button");
    expect(skyBtn).toBeTruthy();
    expect({ x: Math.round(skyBtn.x), y: Math.round(skyBtn.y) }).toEqual({ x: 640, y: 652 }); // screen bottom-center
    const islands = mapSt.hotspots.filter((h: { id: string }) => h.id.startsWith("island:"));
    expect(islands).toHaveLength(11);
    for (const isl of islands) {
      expect(Math.hypot(skyBtn.x - isl.x, skyBtn.y - isl.y)).toBeGreaterThanOrEqual(skyBtn.r + isl.r);
    }

    await tapHotspot(page, "solar-system-button");
    // 1st-person camera pan (not an abrupt cut): skyTilt snapshot stays "up" during motion
    // and activeScene remains Map until landing; capture mid-pan frames for visual review.
    await expect.poll(async () => (await getState(page)).scene.skyTilt, { timeout: 10_000 }).toBe("up");
    await page.waitForTimeout(280);
    await snap(page, "space-00a-mid-pan-early");
    expect((await getState(page)).activeScene).toBe("Map");
    await page.waitForTimeout(520);
    await snap(page, "space-00b-mid-pan-mid");
    expect((await getState(page)).activeScene).toBe("Map");
    await page.waitForTimeout(480);
    await snap(page, "space-00c-mid-pan-late");
    await waitScene(page, "SolarSystem", 15_000);
    await expect.poll(async () => (await getState(page)).scene.skyTilt).toBeNull();
    // Let HUD card/label reveal tween settle before asserting UI card states.
    await page.waitForTimeout(550);
    const st0 = await getState(page);
    expect(st0.scene.bodyCount).toBe(13);
    expect(st0.scene.selectedBody).toBeNull();
    const bodyHotspots = st0.hotspots.filter((h: { id: string }) => h.id.startsWith("space-body:"));
    expect(bodyHotspots).toHaveLength(13);
    for (const b of CELESTIAL_BODIES) {
      expect(bodyHotspots.some((h: { id: string }) => h.id === `space-body:${b.id}`)).toBe(true);
    }
    for (const h of bodyHotspots) {
      expect(h.x - h.r).toBeGreaterThanOrEqual(8);
      expect(h.x + h.r).toBeLessThanOrEqual(st0.scene.logicalW - 8);
      expect(h.y - h.r).toBeGreaterThanOrEqual(78);
      expect(h.y + h.r).toBeLessThanOrEqual(st0.scene.cardTop);
      for (const o of bodyHotspots) {
        if (o.id === h.id) continue;
        expect(Math.hypot(h.x - o.x, h.y - o.y)).toBeGreaterThanOrEqual(h.r + o.r);
      }
    }
    // Action buttons not active before selecting a body.
    expect(st0.hotspots.some((h: { id: string }) => h.id === "space-next-fact")).toBe(false);
    await snap(page, "space-01-sky-overview");

    // Tap Earth → fact 1 spoken, name FÖLD shown, next cycles facts 2 & 3, replay repeats current fact.
    await tapHotspot(page, "space-body:fold");
    await expect.poll(async () => (await getState(page)).scene.selectedBody).toBe("fold");
    let st = await getState(page);
    expect(st.scene.selectedName).toBe("FÖLD");
    expect(st.scene.factNumber).toBe(1);
    await expectAudioContains(page, "voice:space:fold:fact1");
    await snap(page, "space-02-fold-fact1");

    await tapHotspot(page, "space-next-fact");
    await expect.poll(async () => (await getState(page)).scene.factNumber).toBe(2);
    await expectAudioContains(page, "voice:space:fold:fact2");

    await tapHotspot(page, "space-next-fact");
    await expect.poll(async () => (await getState(page)).scene.factNumber).toBe(3);
    await expectAudioContains(page, "voice:space:fold:fact3");

    // Replay increments fact3 count in audio log without changing factNumber.
    const countBefore = ((await getState(page)).audio.log as string[]).filter((l) => l === "voice:space:fold:fact3").length;
    await tapHotspot(page, "space-replay");
    await expect.poll(async () => ((await getState(page)).audio.log as string[]).filter((l) => l === "voice:space:fold:fact3").length).toBeGreaterThan(countBefore);
    expect((await getState(page)).scene.factNumber).toBe(3);

    // Next after fact 3 wraps back to fact 1.
    await tapHotspot(page, "space-next-fact");
    await expect.poll(async () => (await getState(page)).scene.factNumber).toBe(1);

    // Moon, asteroid belt, Halley's comet and Bennu asteroid each selectable with Hungarian label and fact audio.
    for (const [id, label, key] of [
      ["hold", "HOLD", "space:hold:fact1"],
      ["kisbolygoov", "KISBOLYGÓ-ÖV", "space:kisbolygoov:fact1"],
      ["halley", "HALLEY-ÜSTÖKÖS", "space:halley:fact1"],
      ["bennu", "BENNU", "space:bennu:fact1"],
    ] as const) {
      await tapHotspot(page, `space-body:${id}`);
      await expect.poll(async () => (await getState(page)).scene.selectedBody).toBe(id);
      expect((await getState(page)).scene.selectedName).toBe(label);
      await expectAudioContains(page, `voice:${key}`);
    }
    await snap(page, "space-03-bennu-fact");

    // Saturn rings check screenshot with its own fact.
    await tapHotspot(page, "space-body:szaturnusz");
    await expect.poll(async () => (await getState(page)).scene.selectedName).toBe("SZATURNUSZ");
    await expectAudioContains(page, "voice:space:szaturnusz:fact1");
    await snap(page, "space-04-szaturnusz");

    // Back button runs downward first-person camera tilt back to islands and map ocean music resumes.
    await tapHotspot(page, "space-back");
    await expect.poll(async () => (await getState(page)).scene.skyTilt, { timeout: 10_000 }).toBe("down");
    await page.waitForTimeout(600);
    expect((await getState(page)).activeScene).toBe("SolarSystem");
    await snap(page, "space-05-down-pan-mid");
    await waitScene(page, "Map", 15_000);
    await expect.poll(async () => (await getState(page)).scene.skyTilt).toBeNull();
    await expectAudioContains(page, "music:map");
    expect(errors).toEqual([]);
  });

  test("warm navigation keeps islands map visible (never blank) while a space icon download is held", async ({ page, context }) => {
    test.setTimeout(60_000);
    const errors = trackErrors(page);

    let releaseHeld: (() => void) | null = null;
    const heldGate = new Promise<void>((resolve) => {
      releaseHeld = resolve;
    });
    await context.route("**/assets/flaticon/space/szaturnusz.png", async (route) => {
      await heldGate;
      await route.continue().catch(() => undefined);
    });

    await openApp(page, "?test=1&holdMs=300");
    expect((await getState(page)).activeScene).toBe("Map");

    await tapHotspot(page, "solar-system-button");
    await page.waitForTimeout(700);
    expect((await getState(page)).activeScene).toBe("Map"); // still on warm map, no blank scene
    expect((await getState(page)).scene.skyTilt ?? null).toBeNull(); // pan waits until textures warm

    releaseHeld!();
    await expect.poll(async () => (await getState(page)).scene.skyTilt, { timeout: 10_000 }).toBe("up");
    await waitScene(page, "SolarSystem", 15_000);
    await expect.poll(async () => (await getState(page)).scene.skyTilt).toBeNull();
    const st = await getState(page);
    expect(st.scene.bodyCount).toBe(13);
    expect(st.hotspots.filter((h: { id: string }) => h.id.startsWith("space-body:"))).toHaveLength(13);
    expect(errors).toEqual([]);
  });

  test("fills full viewport on 16:10, ultrawide and 4:3 (no FIT letterbox cramming) and relayouts cleanly on live resize", async ({ page }) => {
    test.setTimeout(90_000);
    const errors = trackErrors(page);

    await page.setViewportSize({ width: 1440, height: 900 }); // 16:10 laptop
    await openApp(page, FAST_QUERY);
    await tapHotspot(page, "solar-system-button");
    await waitScene(page, "SolarSystem", 15_000);
    await expect.poll(async () => (await getState(page)).scene.skyTilt).toBeNull();
    await page.waitForTimeout(600);

    async function assertFullBleedAndClean(expectedCssW: number, expectedCssH: number): Promise<void> {
      const box = await page.evaluate(() => {
        const r = document.querySelector("canvas")!.getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height };
      });
      expect(Math.abs(box.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(box.y)).toBeLessThanOrEqual(1);
      expect(Math.abs(box.w - expectedCssW)).toBeLessThanOrEqual(1);
      expect(Math.abs(box.h - expectedCssH)).toBeLessThanOrEqual(1);

      const st = await getState(page);
      const hs = st.hotspots.filter((h: { id: string }) => h.id.startsWith("space-body:"));
      expect(hs).toHaveLength(13);
      for (const h of hs) {
        expect(h.x - h.r).toBeGreaterThanOrEqual(8);
        expect(h.x + h.r).toBeLessThanOrEqual(st.scene.logicalW - 8);
        expect(h.y - h.r).toBeGreaterThanOrEqual(78);
        expect(h.y + h.r).toBeLessThanOrEqual(st.scene.cardTop);
        for (const o of hs) {
          if (o.id === h.id) continue;
          expect(Math.hypot(h.x - o.x, h.y - o.y)).toBeGreaterThanOrEqual(h.r + o.r);
        }
      }
      const xs = hs.map((h: { x: number }) => h.x);
      const spanRatio = (Math.max(...xs) - Math.min(...xs)) / st.scene.logicalW;
      expect(spanRatio).toBeGreaterThan(0.78);
    }

    await assertFullBleedAndClean(1440, 900);
    await tapHotspot(page, "space-body:fold");
    await expect.poll(async () => (await getState(page)).scene.selectedBody).toBe("fold");
    await snap(page, "space-06-wide-16x10");

    await page.setViewportSize({ width: 2560, height: 1080 });
    await page.waitForTimeout(350);
    await assertFullBleedAndClean(2560, 1080);
    await snap(page, "space-07-ultrawide");

    await page.setViewportSize({ width: 1024, height: 768 });
    await page.waitForTimeout(350);
    await assertFullBleedAndClean(1024, 768);
    await tapHotspot(page, "space-body:szaturnusz");
    await expect.poll(async () => (await getState(page)).scene.selectedBody).toBe("szaturnusz");
    await expectAudioContains(page, "voice:space:szaturnusz:fact1");
    await snap(page, "space-08-tablet-4x3");

    expect(errors).toEqual([]);
  });
});

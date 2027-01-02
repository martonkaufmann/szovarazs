import { test, expect, type Page } from "@playwright/test";
import {
  clearAudioLog,
  dragOrderTileToSlot,
  enterIsland,
  enterIslandGame,
  expectAudioContains,
  getState,
  hotspot,
  openApp,
  pickCorrectMatchImage,
  seedProgress,
  snap,
  tapHotspot,
  traceCurrentLetter,
  waitScene,
} from "./helpers.ts";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

const FULL_CORE_GOALS = {
  otthon: { points: 5 },
  allatok: { points: 5 },
  finomsagok: { points: 5 },
  termeszet: { points: 5 },
  jatekok: { points: 5 },
};

async function backdropPlate(page: Page): Promise<string> {
  return page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--scene-bg-image").trim());
}

test.describe("Continent animal islands & single-screen islands map", () => {
  test("Single-screen islands map shows all 11 islands at once without pagination; album shows 11 tabs", async ({ page }) => {
    test.setTimeout(90_000);
    const errors = trackErrors(page);
    await openApp(page);
  
    let st = await getState(page);
    expect(st.scene).toMatchObject({ celebratingIsland: null });
    expect(st.scene.mapPage).toBeUndefined();
    const ids = (st.hotspots as any[]).map((h) => h.id);
    const islandIds = [
      "otthon",
      "allatok",
      "finomsagok",
      "termeszet",
      "jatekok",
      "ruhak",
      "iskola",
      "afrika",
      "damerika",
      "azsia",
      "ausztralia",
    ];
    expect(ids).toEqual(expect.arrayContaining(islandIds.map((id) => `island:${id}`)));
    expect((st.hotspots as any[]).filter((h) => h.id.startsWith("island:"))).toHaveLength(11);
    expect(ids).not.toContain("map-page-prev");
    expect(ids).not.toContain("map-page-next");
    for (const id of ["afrika", "damerika", "azsia", "ausztralia"]) {
      expect(st.hotspots.find((h: any) => h.id === `island:${id}`).meta).toMatchObject({
        unlocked: false,
        stage: 0,
        goldenAura: false,
      });
    }
    expect(await backdropPlate(page)).toContain("bg/map.png");

    // All 11 bubbles fit inside the logical viewport without overlapping hit areas.
    const canvasInfo = await page.evaluate(() => {
      const c = document.querySelector("#game-root canvas") as HTMLCanvasElement;
      const r = c.getBoundingClientRect();
      return { lw: c.width, lh: c.height, cssW: r.width, cssH: r.height, vw: window.innerWidth, vh: window.innerHeight };
    });
    expect(Math.abs(canvasInfo.cssW - canvasInfo.vw)).toBeLessThan(2);
    expect(Math.abs(canvasInfo.cssH - canvasInfo.vh)).toBeLessThan(2);
    expect(Math.abs(canvasInfo.lw / canvasInfo.lh - canvasInfo.vw / canvasInfo.vh)).toBeLessThan(0.02);
    const islands = (st.hotspots as any[]).filter((h) => h.id.startsWith("island:"));
    for (const h of islands) {
      expect(h.x).toBeGreaterThan(0);
      expect(h.x).toBeLessThan(canvasInfo.lw);
      expect(h.y).toBeGreaterThan(0);
      expect(h.y).toBeLessThan(canvasInfo.lh);
      for (const other of islands) {
        if (other.id === h.id) continue;
        expect(Math.hypot(h.x - other.x, h.y - other.y)).toBeGreaterThanOrEqual(h.r + other.r);
      }
    }
    await snap(page, "continent-01-map-single-screen");

    // Deterministic regression: slow locked-island MP3 still loading past the 450ms
    // ambient map_greeting window must NEVER be cancelled by the greeting voice.
    await clearAudioLog(page);
    let releaseSlowClip: (() => void) | null = null;
    const slowGate = new Promise<void>((resolve) => {
      releaseSlowClip = resolve;
    });
    await page.route("**/ui_locked_island.mp3", async (route) => {
      await slowGate;
      await route.continue().catch(() => undefined);
    });
    await tapHotspot(page, "island:afrika"); // first user pointer-down on map (cancels ambient greeting timer)
    await page.waitForTimeout(600); // well past 450ms greeting timer while clip is still held
    releaseSlowClip!();
    await expectAudioContains(page, "voice:ui:locked_island");
    expect((await getState(page)).audio.log).not.toContain("voice:ui:map_greeting");
    await page.unroute("**/ui_locked_island.mp3");
    st = await getState(page);
    expect(st.activeScene).toBe("Map");
    st = await getState(page);
    expect(st.activeScene).toBe("Map");

    // Sticker album shows all 11 island tabs in one non-overlapping row.
    await tapHotspot(page, "album");
    await waitScene(page, "StickerAlbum");
    await page.waitForTimeout(300);
    st = await getState(page);
    const tabs = (st.hotspots as any[]).filter((h) => h.id.startsWith("tab:")).sort((a, b) => a.x - b.x);
    expect(tabs).toHaveLength(11);
    expect(tabs.map((t) => t.id)).toEqual([
      "tab:otthon",
      "tab:allatok",
      "tab:finomsagok",
      "tab:termeszet",
      "tab:jatekok",
      "tab:ruhak",
      "tab:iskola",
      "tab:afrika",
      "tab:damerika",
      "tab:azsia",
      "tab:ausztralia",
    ]);
    expect(tabs[0]!.x).toBeGreaterThan(150);
    expect(tabs[10]!.x).toBeLessThan(1160);
    for (let i = 1; i < tabs.length; i += 1) {
      expect(tabs[i]!.x - tabs[i - 1]!.x).toBeGreaterThanOrEqual(80);
    }
    await snap(page, "continent-02-album-10-tabs");

    await tapHotspot(page, "tab:afrika");
    await page.waitForFunction(() => (window as any).__szovarazs.getState().hotspots.some((h: any) => h.id === "sticker:zsiraf"), null, { timeout: 4000 });
    st = await getState(page);
    const afrikaStickers = (st.hotspots as any[]).filter((h) => h.id.startsWith("sticker:"));
    expect(afrikaStickers).toHaveLength(8);
    expect(afrikaStickers.map((h) => h.id)).toEqual(expect.arrayContaining(["sticker:zsiraf", "sticker:zebra", "sticker:gorilla"]));
    expect(await backdropPlate(page)).toContain("bg/afrika_awake.png");
    await page.waitForTimeout(300);
    await snap(page, "continent-03-album-afrika-page");
    expect(errors).toEqual([]);
  });

  test("Completing Ruhák's 5th point unlocks and celebrates Iskola on the single-screen map, opens Iskola's game while Afrika stays locked", async ({ page }) => {
    test.setTimeout(150_000);
    const errors = trackErrors(page);
    await seedProgress(
      page,
      {
        ruhak: {
          kabat: { met: true, summoned: 1 },
          sapka: { met: true, summoned: 1 },
          sal: { met: true, summoned: 1 },
          kalap: { met: true, summoned: 1 },
        },
      },
      {},
      {
        ...FULL_CORE_GOALS,
        ruhak: { points: 4, modeBag: ["trace", "order", "trace", "order", "match"] },
      },
    );
    await openApp(page);
      await enterIsland(page, "ruhak");
    let st = await getState(page);
    expect(st.scene).toMatchObject({ islandId: "ruhak", points: 4, metCount: 4, islandComplete: false });

    await enterIslandGame(page);
    st = await getState(page);
    expect(st.scene).toMatchObject({ mode: "match", roundLength: 1, points: 4, wordId: "kesztyu" });
    await clearAudioLog(page);
    await pickCorrectMatchImage(page);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completed === true, null, { timeout: 8000 });
    st = await getState(page);
    expect(st.scene.points).toBe(5);
    expect(st.progress.islands.ruhak.points).toBe(5);
    expect(st.recentlyUnlocked).toBe("iskola");

    // The milestone goes directly to the single-screen islands map with Iskola unlocked.
    await waitScene(page, "Map", 25_000);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.celebratingIsland === "iskola", null, { timeout: 6000 });
    st = await getState(page);
    expect(st.scene).toMatchObject({ celebratingIsland: "iskola" });
    expect(st.scene.mapPage).toBeUndefined();
    expect(st.hotspots.some((h: any) => h.id === "round-continue" || h.id === "round-map")).toBe(false);
    expect(st.hotspots.find((h: any) => h.id === "island:iskola").meta).toMatchObject({ unlocked: true, points: 0 });
    expect(st.hotspots.find((h: any) => h.id === "island:afrika").meta).toMatchObject({ unlocked: false, points: 0 });
    expect(st.hotspots.find((h: any) => h.id === "island:damerika").meta).toMatchObject({ unlocked: false, points: 0 });
    expect((st.hotspots as any[]).filter((h) => h.id.startsWith("island:"))).toHaveLength(11);
    expect(st.hotspots.some((h: any) => h.id === "island:otthon")).toBe(true);
    await expectAudioContains(page, "sfx:ui_island");
    await expectAudioContains(page, "voice:ui:new_island");
    expect(await backdropPlate(page)).toContain("bg/map.png");
    await page.waitForTimeout(550);
    await snap(page, "continent-04-ruhak-5points-iskola-unlocked");

    // Iskola is barren (0 points): tapping it on the map jumps straight into its school game.
    await tapHotspot(page, "island:iskola");
    await waitScene(page, "IslandGame", 8000);
    await page.waitForTimeout(650);
    st = await getState(page);
    expect(st.scene.islandId).toBe("iskola");
    expect(st.scene.points).toBe(0);
    expect(st.hotspots.some((h: any) => h.id === "activity:island-game")).toBe(false);
    expect(await backdropPlate(page)).toContain("bg/iskola_awake.png");
    expect(st.scene.roundIds).toEqual(["toll", "fuzet", "tabla"]);
    expect(st.scene.wordId).toBe("toll");
    expect(st.scene.graphemes).toEqual(["t", "o", "l", "l"]);
    await page.waitForTimeout(350);
    await snap(page, "iskola-01-iskola-game-toll");
    expect(errors).toEqual([]);
  });

  test("papagáj replaces ara across ordering, tracing and matching (accent Á distinct from A)", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);

    const startDamerika = async (p: Page, modeBag: string[]): Promise<void> => {
      await seedProgress(p, { damerika: {} }, { unlockAll: true }, { damerika: { points: 0, modeBag: modeBag as any } });
      await openApp(p);
      await enterIsland(p, "damerika");
      await enterIslandGame(p);
    };

    // 1) Ordering: out-of-order placement, accent distinction and approved voice clips.
    await startDamerika(page, ["order", "trace", "match", "order", "trace"]);
    let st = await getState(page);
    expect(st.scene).toMatchObject({
      mode: "order",
      wordId: "papagaj",
      text: "papagáj",
      graphemes: ["p", "a", "p", "a", "g", "á", "j"],
      syllables: ["pa", "pa", "gáj"],
    });
    const place = async (value: string, slotIndex: number): Promise<void> => {
      const s = await getState(page);
      const tile = (s.scene.trayTiles as any[]).find((t) => t.value === value && t.state === "tray");
      if (!tile) throw new Error(`Missing papagáj tray tile "${value}"`);
      const before = s.scene.completedLetters as number;
      await dragOrderTileToSlot(page, tile.id, slotIndex);
      await page.waitForFunction((want) => (window as any).__szovarazs.getState().scene.completedLetters === want, before + 1, { timeout: 5000 });
    };
    await clearAudioLog(page);
    await place("á", 5);
    st = await getState(page);
    expect((st.scene.orderSlots as any[]).map((s) => s.filled)).toEqual([false, false, false, false, false, true, false]);
    // A is wrong in the empty G slot; the tile returns and progress is unchanged.
    let tile = (st.scene.trayTiles as any[]).find((t) => t.value === "a" && t.state === "tray");
    await dragOrderTileToSlot(page, tile.id, 4);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.orderWrongTries === 1, null, { timeout: 5000 });
    await page.waitForFunction(() => ((window as any).__szovarazs.getState().scene.trayTiles as any[]).every((t) => t.state === "tray"), null, { timeout: 5000 });
    st = await getState(page);
    expect(st.scene.completedLetters).toBe(1);
    expect(st.scene.points).toBe(0);
    expect((st.scene.trayTiles as any[]).some((t) => t.value === "á")).toBe(false);
    await place("a", 3);
    await place("p", 2);
    await place("g", 4);
    await place("j", 6);
    await place("p", 0);
    st = await getState(page);
    expect(st.scene.completed).toBe(false);
    expect(st.scene.points).toBe(0);
    await place("a", 1);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completed === true, null, { timeout: 5000 });
    st = await getState(page);
    expect((st.scene.orderSlots as any[]).map((s) => s.filled)).toEqual([true, true, true, true, true, true, true]);
    expect(st.scene.points).toBe(1);
    await expectAudioContains(page, "voice:word:papagaj:phrase");
    await expect
      .poll(async () => ((await getState(page)).audio.log as string[]).filter((l) => l.startsWith("voice:word:papagaj:")))
      .toEqual(["voice:word:papagaj:phrase"]);
    expect((st.audio.log as string[]).some((l) => l.includes(":slow"))).toBe(false);
    await snap(page, "continent-08-papagaj-order-complete");

    // 2) Tracing: the accented Á is its own letter tile and the phrase triggers normally.
    const tracePage = await page.context().newPage();
    tracePage.on("pageerror", (err) => errors.push(err.message));
    await startDamerika(tracePage, ["trace", "trace", "order", "match", "order"]);
    st = await getState(tracePage);
    expect(st.scene).toMatchObject({ mode: "trace", wordId: "papagaj", graphemes: ["p", "a", "p", "a", "g", "á", "j"] });
    await clearAudioLog(tracePage);
    for (let i = 0; i < 5; i += 1) await traceCurrentLetter(tracePage);
    st = await getState(tracePage);
    expect(st.scene).toMatchObject({ letterIndex: 5, grapheme: "á", display: "Á", completed: false });
    await snap(tracePage, "continent-09-papagaj-trace-accent");
    for (let i = 5; i < 7; i += 1) await traceCurrentLetter(tracePage);
    await tracePage.waitForFunction(() => (window as any).__szovarazs.getState().scene.completed === true, null, { timeout: 8000 });
    st = await getState(tracePage);
    expect(st.scene.points).toBe(1);
    await expectAudioContains(tracePage, "voice:word:papagaj:phrase");
    expect((st.audio.log as string[]).some((l) => l.includes(":slow"))).toBe(false);
    await tracePage.close();

    // 3) Matching: papagáj is the target and the question card reads the full accented word.
    const matchPage = await page.context().newPage();
    matchPage.on("pageerror", (err) => errors.push(err.message));
    await startDamerika(matchPage, ["match", "match", "order", "trace", "trace"]);
    st = await getState(matchPage);
    expect(st.scene).toMatchObject({ mode: "match", wordId: "papagaj", text: "papagáj" });
    await clearAudioLog(matchPage);
    await pickCorrectMatchImage(matchPage);
    await matchPage.waitForFunction(() => (window as any).__szovarazs.getState().scene.completed === true, null, { timeout: 8000 });
    st = await getState(matchPage);
    expect(st.scene.points).toBe(1);
    await expectAudioContains(matchPage, "voice:word:papagaj:phrase");
    expect((st.audio.log as string[]).some((l) => l.includes(":slow"))).toBe(false);
    await snap(matchPage, "continent-10-papagaj-match-complete");
    await matchPage.close();
    expect(errors).toEqual([]);
  });

  test("ZS digraph tile of zsiráf traces with no letter-sound playback", async ({ page }) => {
    test.setTimeout(90_000);
    const errors = trackErrors(page);
    await seedProgress(
      page,
      {},
      {},
      {
        ...FULL_CORE_GOALS,
        ruhak: { points: 5 },
        iskola: { points: 5 },
        afrika: { points: 0, modeBag: ["trace", "trace", "order", "match", "order"] },
      },
    );
    await openApp(page);
      await enterIsland(page, "afrika");
    await enterIslandGame(page);
    let st = await getState(page);
    expect(st.scene).toMatchObject({ islandId: "afrika", mode: "trace", wordId: "zsiraf", grapheme: "zs", display: "ZS", completedLetters: 0 });

    await clearAudioLog(page);
    await page.waitForTimeout(250);
    st = await getState(page);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);

    await traceCurrentLetter(page);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completedLetters === 1, null, { timeout: 6000 });
    st = await getState(page);
    expect(st.scene.grapheme).toBe("i");
    expect(st.scene.display).toBe("I");
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:"))).toEqual([]);
    await snap(page, "continent-07-zs-tile-traced");
    expect(errors).toEqual([]);
  });

  test("Illustrated islands progress grey sleeping rock → desert → lush green at 5 points → golden aura for all 8 words", async ({ page }) => {
    test.setTimeout(90_000);
    const errors = trackErrors(page);
    const allOtthonMet = Object.fromEntries(
      ["anya", "apa", "baba", "cica", "hal", "fogkefe", "fog", "nap"].map((id) => [id, { met: true, summoned: 1 }]),
    );
    await seedProgress(
      page,
      {
        otthon: allOtthonMet,
        allatok: {
          lo: { met: true, summoned: 1 },
          lud: { met: true, summoned: 1 },
          beka: { met: true, summoned: 1 },
          roka: { met: true, summoned: 1 },
          mokus: { met: true, summoned: 1 },
        },
        finomsagok: { alma: { met: true, summoned: 1 }, korte: { met: true, summoned: 1 } },
      },
      {},
      {
        otthon: { points: 5 },
        allatok: { points: 5 },
        finomsagok: { points: 3 },
      },
    );
    await openApp(page);
      await page.waitForTimeout(650);

    const findMeta = (st: any, id: string) => st.hotspots.find((h: any) => h.id === `island:${id}`).meta;
    let st = await getState(page);
    expect(findMeta(st, "otthon")).toMatchObject({ unlocked: true, points: 5, met: 8, stage: 5, goldenAura: true, revisitAvailable: false });
    expect(findMeta(st, "allatok")).toMatchObject({ unlocked: true, points: 5, met: 5, stage: 5, goldenAura: false, revisitAvailable: true });
    expect(findMeta(st, "finomsagok")).toMatchObject({ unlocked: true, points: 3, met: 2, stage: 3, goldenAura: false, revisitAvailable: false });
    expect(findMeta(st, "termeszet")).toMatchObject({ unlocked: false, points: 0, met: 0, stage: 0, goldenAura: false, revisitAvailable: false });
    expect(findMeta(st, "afrika")).toMatchObject({ unlocked: false, stage: 0, goldenAura: false, revisitAvailable: false });
    await snap(page, "continent-08-island-lushness-golden-aura");

    // Let clouds drift across the islands — islands remain legible underneath, HUD is clear.
    await page.waitForTimeout(1800);
    await snap(page, "continent-09-clouds-drifting-over-islands");

    // Now let the frontier island be unlocked at 0 points (desert stage 0) and verify via persisted reload.
    await seedProgress(
      page,
      {
        otthon: allOtthonMet,
        allatok: {
          lo: { met: true, summoned: 1 },
          lud: { met: true, summoned: 1 },
          beka: { met: true, summoned: 1 },
          roka: { met: true, summoned: 1 },
          mokus: { met: true, summoned: 1 },
        },
        finomsagok: { alma: { met: true, summoned: 1 }, korte: { met: true, summoned: 1 } },
      },
      {},
      {
        otthon: { points: 5 },
        allatok: { points: 5 },
        finomsagok: { points: 0, modeBag: ["trace", "order", "trace", "order", "match"] },
      },
    );
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => (window as any).__szovarazsReady === true, null, { timeout: 20_000 });
      await page.waitForTimeout(500);
    st = await getState(page);
    expect(findMeta(st, "finomsagok")).toMatchObject({ unlocked: true, points: 0, stage: 0, goldenAura: false });
    expect(findMeta(st, "allatok")).toMatchObject({ unlocked: true, points: 5, stage: 5, goldenAura: false });
    expect(findMeta(st, "termeszet")).toMatchObject({ unlocked: false, stage: 0 });
    await snap(page, "continent-10-unlocked-desert-island");
    expect(errors).toEqual([]);
  });

  test("Map bee flies facing its path with a trail, sailboat rocks and sun rays rotate on tap", async ({ page }) => {
    test.setTimeout(90_000);
    const errors = trackErrors(page);
    await openApp(page);
      await page.waitForTimeout(500);

    // 1) Bee rests facing left at home, side-flies upright around the map (mirrored to travel direction,
    //    gentle ±25° tilt, wings/antennae on top), then returns home facing left and resumes hovering.
    expect((await getState(page)).scene.beeFacing).toBe("left");
    await tapHotspot(page, "map-bee");
    await expect.poll(async () => (await getState(page)).scene.beeFlights).toBe(1);
    expect((await getState(page)).scene.beeFlying).toBe(true);
    await expectAudioContains(page, "sfx:squeak");
    await expect
      .poll(async () => {
        const s = (await getState(page)).scene;
        return s.beePos && s.mascotHome ? Math.hypot(s.beePos.x - s.mascotHome.x, s.beePos.y - s.mascotHome.y) : 0;
      })
      .toBeGreaterThan(120);
    // Sample the whole flight: both facings appear, tilt stays within the upright ±25° clamp.
    let maxAbsAngle = 0;
    const seenFacings = new Set<string>();
    let snappedMidFlight = false;
    const flightDeadline = Date.now() + 12_000;
    while (Date.now() < flightDeadline) {
      const s = (await getState(page)).scene;
      seenFacings.add(String(s.beeFacing));
      maxAbsAngle = Math.max(maxAbsAngle, Math.abs(Number(s.beeAngle)));
      if (!snappedMidFlight && s.beeFacing === "right") {
        snappedMidFlight = true;
        await snap(page, "map-interact-01-bee-flying-around");
      }
      if (!s.beeFlying) break;
      await page.waitForTimeout(35);
    }
    expect(seenFacings.has("left")).toBe(true);
    expect(seenFacings.has("right")).toBe(true);
    expect(maxAbsAngle).toBeGreaterThan(1);
    expect(maxAbsAngle).toBeLessThanOrEqual(25.5);
    expect((await getState(page)).scene.beeFlying).toBe(false);
    expect((await getState(page)).scene.beeFacing).toBe("left");
    await expect.poll(async () => Math.abs((await getState(page)).scene.beeAngle)).toBeLessThan(3);
    await expect
      .poll(async () => {
        const s = (await getState(page)).scene;
        return Math.hypot(s.beePos.x - s.mascotHome.x, s.beePos.y - s.mascotHome.y);
      })
      .toBeLessThan(12);

    // Double-tapping mid-flight keeps beeFlying true until the new flight finishes.
    // Two immediate clicks at home both land before the fast-flying bee moves away.
    const beeHome = await hotspot(page, "map-bee");
    await page.mouse.click(beeHome.sx, beeHome.sy);
    await page.mouse.click(beeHome.sx, beeHome.sy);
    await expect.poll(async () => (await getState(page)).scene.beeFlights).toBe(3);
    await page.waitForTimeout(500);
    expect((await getState(page)).scene.beeFlying).toBe(true);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.beeFlying === false, null, { timeout: 12_000 });
    await expect
      .poll(async () => {
        const s = (await getState(page)).scene;
        return Math.hypot(s.beePos.x - s.mascotHome.x, s.beePos.y - s.mascotHome.y);
      })
      .toBeLessThan(12);

    // 2) Boat rocks with a water sound (repeatable).
    await clearAudioLog(page);
    await tapHotspot(page, "map-boat");
    await expect.poll(async () => (await getState(page)).scene.boatRocks).toBe(1);
    await expectAudioContains(page, "sfx:bloop");
    await page.waitForTimeout(180);
    await snap(page, "map-interact-02-boat-rocking");
    await tapHotspot(page, "map-boat");
    await expect.poll(async () => (await getState(page)).scene.boatRocks).toBe(2);

    // 3) Sun giggles while only its rays rotate around it (no sun-body shake).
    await clearAudioLog(page);
    await tapHotspot(page, "map-sun");
    await expect.poll(async () => (await getState(page)).scene.sunGiggles).toBe(1);
    await expectAudioContains(page, "sfx:giggle");
    await expect.poll(async () => (await getState(page)).scene.sunSpins).toBe(1);
    const startRaysAngle = (await getState(page)).scene.sunRaysAngle as number;
    await expect.poll(async () => Math.abs(((await getState(page)).scene.sunRaysAngle as number) - startRaysAngle)).toBeGreaterThan(30);
    await page.waitForTimeout(120);
    await snap(page, "map-interact-03-sun-giggles");
    expect((await getState(page)).scene.sunGroupAngle).toBe(0);
    await expect.poll(async () => (await getState(page)).scene.sunSpinning).toBe(false);
    await tapHotspot(page, "map-sun");
    await expect.poll(async () => (await getState(page)).scene.sunGiggles).toBe(2);

    // Works on the expanded mobile fullscreen map too (taps pass through clouds).
    await page.setViewportSize({ width: 844, height: 390 });
    await page.waitForTimeout(450);
    await tapHotspot(page, "map-sun");
    await expect.poll(async () => (await getState(page)).scene.sunGiggles).toBe(3);
    await tapHotspot(page, "map-boat");
    await expect.poll(async () => (await getState(page)).scene.boatRocks).toBe(3);

    expect(errors).toEqual([]);
  });
});

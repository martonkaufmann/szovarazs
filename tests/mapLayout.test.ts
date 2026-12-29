import { describe, expect, it } from "vitest";
import { ISLANDS, WORDS_PER_ISLAND } from "../src/data/islands.ts";
import {
  HUD_BOOK_ICON_SIZE,
  MAP_ISLAND_COUNT,
  MAP_ISLAND_HIT_RADIUS,
  MAP_LUSH_STAGES,
  MAP_REFERENCE_HEIGHT,
  MAP_REFERENCE_WIDTH,
  MIN_ISLAND_SPACING,
  hasGoldenAura,
  mapHudLayout,
  mapLushStage,
  mapScatterPositions,
} from "../src/logic/mapLayout.ts";

// Logical map viewports produced by Phaser EXPAND on common screen shapes.
const VIEWPORTS: ReadonlyArray<readonly [number, number, string]> = [
  [1280, 720, "16:9"],
  [1558, 720, "19.5:9 phone"],
  [1280, 960, "4:3 tablet"],
  [1280, 750, "16:10"],
  [1600, 720, "20:9 phone"],
  [1680, 720, "21:9 ultrawide"],
];

describe("organic single-screen 11-island map layout", () => {
  it("is deterministic (fixed organic scatter between visits) and matches islands.ts mapPos", () => {
    const a = mapScatterPositions(MAP_REFERENCE_WIDTH, MAP_REFERENCE_HEIGHT);
    const b = mapScatterPositions(MAP_REFERENCE_WIDTH, MAP_REFERENCE_HEIGHT);
    expect(a).toHaveLength(ISLANDS.length);
    expect(a).toEqual(b);
    expect(a).not.toBe(b); // defensive copy so callers cannot mutate cached scatter
    ISLANDS.forEach((island, index) => expect(island.mapPos).toEqual(a[index]));
  });

  it("is organic rather than a regular row/column grid", () => {
    const pts = mapScatterPositions(1280, 720);
    const distinctRoundedRows = new Set(pts.map((p) => Math.round(p.y / 8)));
    const distinctRoundedCols = new Set(pts.map((p) => Math.round(p.x / 8)));
    expect(distinctRoundedRows.size).toBeGreaterThanOrEqual(8);
    expect(distinctRoundedCols.size).toBeGreaterThanOrEqual(8);
    // x coordinates are not evenly spaced (not 5 uniform columns).
    const xs = [...pts].map((p) => p.x).sort((a, b) => a - b);
    const gaps = xs.slice(1).map((x, i) => x - xs[i]!);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(40);
  });

  it("keeps all 11 hit areas non-overlapping and clear of HUD corners across logical viewports", () => {
    for (const [W, H, label] of VIEWPORTS) {
      const positions = mapScatterPositions(W, H);
      const hud = mapHudLayout(W, H);
      expect(positions).toHaveLength(ISLANDS.length);
      for (let i = 0; i < positions.length; i += 1) {
        const p = positions[i]!;
        // Landmass visual footprint (~208×156) plus top icons stay inside viewport.
        expect(p.x - 100, `${label} ${i} left`).toBeGreaterThanOrEqual(40);
        expect(p.x + 100, `${label} ${i} right`).toBeLessThanOrEqual(W - 40);
        expect(p.y - 72, `${label} ${i} top`).toBeGreaterThanOrEqual(85);
        expect(p.y + 78, `${label} ${i} bottom`).toBeLessThanOrEqual(H);
        // Clear of bottom-left album and bottom-right mascot exclusion circles.
        expect(Math.hypot(p.x - hud.album.x, p.y - hud.album.y), `${label} ${i} album`).toBeGreaterThanOrEqual(150);
        expect(Math.hypot(p.x - hud.mascot.x, p.y - hud.mascot.y), `${label} ${i} mascot`).toBeGreaterThanOrEqual(158);
        expect(Math.hypot(p.x - hud.sun.x, p.y - hud.sun.y), `${label} ${i} sun`).toBeGreaterThanOrEqual(184);
        expect(Math.hypot(p.x - hud.boat.x, p.y - hud.boat.y), `${label} ${i} boat`).toBeGreaterThanOrEqual(140);
        expect(Math.hypot(p.x - hud.sky.x, p.y - hud.sky.y), `${label} ${i} sky`).toBeGreaterThanOrEqual(140);
        expect(Math.hypot(p.x - hud.layers.x, p.y - hud.layers.y), `${label} ${i} layers`).toBeGreaterThanOrEqual(140);
        for (let j = i + 1; j < positions.length; j += 1) {
          const q = positions[j]!;
          const dist = Math.hypot(p.x - q.x, p.y - q.y);
          expect(dist, `${label} ${i}-${j} spacing`).toBeGreaterThanOrEqual(MIN_ISLAND_SPACING - 0.5);
          expect(dist).toBeGreaterThan(MAP_ISLAND_HIT_RADIUS * 2);
        }
      }
    }
  });

  it("maps island points to 6 desert→lush stages and golden aura to all 8 awakened words", () => {
    expect(mapLushStage(0)).toBe(0);
    for (let p = 1; p <= 5; p += 1) expect(mapLushStage(p)).toBe(p);
    expect(mapLushStage(9)).toBe(5);
    expect(mapLushStage(-2)).toBe(0);
    expect(hasGoldenAura(0)).toBe(false);
    expect(hasGoldenAura(5)).toBe(false);
    expect(hasGoldenAura(7)).toBe(false);
    expect(hasGoldenAura(8)).toBe(true);
  });

  it("anchors HUD controls responsively with unchanged reference coordinates at 1280×720", () => {
    const ref = mapHudLayout(1280, 720);
    expect(ref.adult).toEqual({ x: 1232, y: 46 });
    expect(ref.fullscreen).toEqual({ x: 1136, y: 46 });
    expect(ref.album).toEqual({ x: 82, y: 652 });
    expect(HUD_BOOK_ICON_SIZE).toBe(132);
    expect(ref.mascot).toEqual({ x: 1200, y: 652 });
    expect(ref.sun).toEqual({ x: 118, y: 112 });
    expect(ref.boat).toEqual({ x: 1125, y: 302 });
    expect(ref.sky).toEqual({ x: 640, y: 652 });
    expect(mapHudLayout(1558, 720).sky).toEqual({ x: 779, y: 652 });
    expect(ref.layers).toEqual({ x: 960, y: 652 });

    const wide = mapHudLayout(1558, 720);
    expect(wide.adult).toEqual({ x: 1510, y: 46 });
    expect(wide.fullscreen).toEqual({ x: 1414, y: 46 });
    expect(wide.mascot).toEqual({ x: 1478, y: 652 });

    const tall = mapHudLayout(1280, 960);
    expect(tall.album).toEqual({ x: 82, y: 892 });
    expect(tall.mascot).toEqual({ x: 1200, y: 892 });
  });
});


describe("map layout constants stay in sync with curriculum data", () => {
  it("derives island count, lush stages and golden-aura threshold from the real data constants", () => {
    expect(MAP_ISLAND_COUNT).toBe(ISLANDS.length);
    expect(mapLushStage(MAP_LUSH_STAGES - 1)).toBe(MAP_LUSH_STAGES - 1);
    expect(mapLushStage(MAP_LUSH_STAGES)).toBe(MAP_LUSH_STAGES - 1);
    expect(hasGoldenAura(WORDS_PER_ISLAND - 1)).toBe(false);
    expect(hasGoldenAura(WORDS_PER_ISLAND)).toBe(true);
  });
});

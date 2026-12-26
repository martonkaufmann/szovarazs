import { describe, expect, it } from "vitest";
import { ISLANDS } from "../src/data/islands.ts";
import {
  MAP_BUBBLE_DOT_OFFSET_Y,
  MAP_BUBBLE_HIT_RADIUS,
  MAP_BUBBLE_RADIUS,
  MAP_DOT_RADIUS,
  MAP_REFERENCE_HEIGHT,
  MAP_REFERENCE_WIDTH,
  mapBubblePosition,
  mapHudLayout,
} from "../src/logic/mapLayout.ts";

// Logical map viewports produced by Phaser EXPAND on common screen shapes:
// 16:9, 19.5:9 phone, 4:3 tablet, 16:10 window, 20:9 phone, 21:9 ultrawide.
const VIEWPORTS: ReadonlyArray<readonly [number, number, string]> = [
  [1280, 720, "16:9"],
  [1558, 720, "19.5:9 phone"],
  [1280, 960, "4:3 tablet"],
  [1280, 750, "16:10"],
  [1600, 720, "20:9 phone"],
  [1680, 720, "21:9 ultrawide"],
];

describe("single-screen 10-island map layout", () => {
  it("matches the 1280×720 reference positions stored on every island", () => {
    const expected = [
      [205, 216],
      [423, 216],
      [640, 216],
      [858, 216],
      [1075, 216],
      [1075, 475],
      [858, 475],
      [640, 475],
      [423, 475],
      [205, 475],
    ];
    ISLANDS.forEach((island, index) => {
      const ref = mapBubblePosition(index, MAP_REFERENCE_WIDTH, MAP_REFERENCE_HEIGHT);
      expect([ref.x, ref.y]).toEqual(expected[index]);
      expect(island.mapPos).toEqual(ref);
    });
    // Serpentine unlock order: top row left→right, bottom row right→left.
    const top = [0, 1, 2, 3, 4].map((i) => mapBubblePosition(i, 1280, 720));
    const bottom = [5, 6, 7, 8, 9].map((i) => mapBubblePosition(i, 1280, 720));
    for (let i = 1; i < 5; i += 1) {
      expect(top[i]!.x).toBeGreaterThan(top[i - 1]!.x);
      expect(bottom[i]!.x).toBeLessThan(bottom[i - 1]!.x);
    }
    expect(bottom[0]!.y).toBeGreaterThan(top[0]!.y);
  });

  it("fits all 10 non-overlapping touch targets inside every supported viewport", () => {
    for (const [W, H, label] of VIEWPORTS) {
      const positions = ISLANDS.map((island) => mapBubblePosition(island.index, W, H));
      for (let i = 0; i < positions.length; i += 1) {
        const p = positions[i]!;
        // Bubble, dots and generous hit target inside the viewport with margin.
        expect(p.x - MAP_BUBBLE_RADIUS, `${label} bubble ${i} left`).toBeGreaterThanOrEqual(0);
        expect(p.x + MAP_BUBBLE_RADIUS, `${label} bubble ${i} right`).toBeLessThanOrEqual(W);
        expect(p.y - MAP_BUBBLE_RADIUS, `${label} bubble ${i} top`).toBeGreaterThanOrEqual(84);
        expect(p.y + MAP_BUBBLE_DOT_OFFSET_Y + MAP_DOT_RADIUS, `${label} bubble ${i} dots bottom`).toBeLessThanOrEqual(H - 130);
        // No two hit circles can overlap (centers farther apart than 2 × hit radius).
        for (let j = i + 1; j < positions.length; j += 1) {
          const q = positions[j]!;
          const dist = Math.hypot(p.x - q.x, p.y - q.y);
          expect(dist, `${label} ${i}-${j} overlap`).toBeGreaterThanOrEqual(MAP_BUBBLE_HIT_RADIUS * 2);
        }
      }
    }
  });

  it("leaves the bottom-left album and bottom-right mascot clear of the island rows", () => {
    for (const [W, H, label] of VIEWPORTS) {
      const hud = mapHudLayout(W, H);
      const bottom = ISLANDS.slice(5).map((island) => mapBubblePosition(island.index, W, H));
      const first = bottom[0]!; // leftmost bottom bubble (Ausztrália)
      const last = bottom[bottom.length - 1]!; // rightmost bottom bubble (Ruhák)
      const dotsLeft = first.x - (2 * 18 + MAP_DOT_RADIUS);
      const dotsRight = last.x + (2 * 18 + MAP_DOT_RADIUS);
      const dotsBottom = first.y + MAP_BUBBLE_DOT_OFFSET_Y + MAP_DOT_RADIUS;
      // Album visual box is ~132px wide/tall around its center.
      expect(hud.album.x + 66, `${label} album right`).toBeLessThan(dotsLeft);
      // Mascot visual box is ~150px wide/tall around its center.
      expect(hud.mascot.x - 75, `${label} mascot left`).toBeGreaterThan(dotsRight);
      expect(hud.mascot.y - 75, `${label} mascot top`).toBeGreaterThan(dotsBottom);
      expect(hud.album.y + 66).toBeLessThanOrEqual(H);
      expect(hud.mascot.x + 75).toBeLessThanOrEqual(W);
    }
  });

  it("anchors HUD controls responsively while keeping the reference coordinates at 1280×720", () => {
    const ref = mapHudLayout(1280, 720);
    expect(ref.adult).toEqual({ x: 1232, y: 46 });
    expect(ref.fullscreen).toEqual({ x: 1136, y: 46 });
    expect(ref.album).toEqual({ x: 82, y: 652 });
    expect(ref.mascot).toEqual({ x: 1200, y: 652 });

    const wide = mapHudLayout(1558, 720);
    expect(wide.adult).toEqual({ x: 1510, y: 46 });
    expect(wide.fullscreen).toEqual({ x: 1414, y: 46 });
    expect(wide.mascot).toEqual({ x: 1478, y: 652 });

    const tall = mapHudLayout(1280, 960);
    expect(tall.album).toEqual({ x: 82, y: 892 });
    expect(tall.mascot).toEqual({ x: 1200, y: 892 });
  });
});

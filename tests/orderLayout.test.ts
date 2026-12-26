import { describe, expect, it } from "vitest";
import { ORDER_MAX_ROW_WIDTH, ORDER_TILE_GAP, orderCellWidth, orderTileFontSize } from "../src/logic/orderLayout.ts";

function rowWidth(graphemes: readonly string[], cellW: number): number {
  return graphemes.length * cellW + ORDER_TILE_GAP * Math.max(0, graphemes.length - 1);
}

describe("ordering tile/slot layout metrics", () => {
  it("keeps the historical uniform cell widths for the original short words", () => {
    expect(orderCellWidth(["m", "a", "m", "a"])).toBe(104);
    expect(orderCellWidth(["cs", "i", "g", "a"])).toBe(132);
    expect(orderCellWidth(["dzs", "e", "k", "i"])).toBe(164);
    expect(orderCellWidth(["k", "e", "sz", "ty", "ű"])).toBe(132);
    expect(orderTileFontSize("a", 104)).toBe(64);
    expect(orderTileFontSize("sz", 132)).toBe(54);
    expect(orderTileFontSize("dzs", 164)).toBe(44);
  });

  it("centers equal-width glyphs with one uniform gap and shrinks long words to fit the panel", () => {
    const krokodil = ["k", "r", "o", "k", "o", "d", "i", "l"];
    const cellW = orderCellWidth(krokodil);
    expect(cellW).toBeLessThan(104);
    expect(cellW).toBeGreaterThanOrEqual(72);
    expect(rowWidth(krokodil, cellW)).toBeLessThanOrEqual(ORDER_MAX_ROW_WIDTH);
    // Every tile gets the same cell width and the font shrinks uniformly too.
    expect(orderTileFontSize("k", cellW)).toBeLessThan(64);
    expect(orderTileFontSize("k", cellW)).toBeGreaterThanOrEqual(30);
    // 7 single-letter glyphs still fit at full size.
    expect(orderCellWidth(["e", "l", "e", "f", "á", "n", "t"])).toBe(104);
    expect(rowWidth(["e", "l", "e", "f", "á", "n", "t"], 104)).toBeLessThanOrEqual(ORDER_MAX_ROW_WIDTH);
  });

  it("supports custom gaps/max widths and defensively handles empty input", () => {
    expect(orderCellWidth([], ORDER_TILE_GAP, ORDER_MAX_ROW_WIDTH)).toBe(104);
    const narrower = orderCellWidth(["a", "b", "c", "d"], 22, 400);
    expect(narrower).toBe(Math.floor((400 - 66) / 4));
    expect(rowWidth(["a", "b", "c", "d"], narrower)).toBeLessThanOrEqual(400);
    // Never shrinks below the readable minimum even if the provided width is tiny.
    expect(orderCellWidth(["a", "b", "c", "d"], 22, 100)).toBe(72);
  });
});

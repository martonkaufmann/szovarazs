import { describe, expect, it } from "vitest";
import {
  ORDER_MAX_ROW_WIDTH,
  ORDER_TILE_GAP,
  ORDER_TILE_H,
  orderCellWidth,
  orderSlotAt,
  orderTileFontSize,
} from "../src/logic/orderLayout.ts";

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

  it("accepts only the slot under the drop point, never a nearby or occupied position", () => {
    const alma = [451, 577, 703, 829].map((x) => ({ x, w: 104 }));
    expect(orderSlotAt(alma, 542, 703, 542)).toBe(2);
    expect(orderSlotAt(alma, 542, 755, 542)).toBe(2);
    expect(orderSlotAt(alma, 542, 640, 542)).toBeNull();
    expect(orderSlotAt(alma, 542, 703, 601)).toBeNull();

    const digraph = [563, 717].map((x) => ({ x, w: 132 }));
    expect(orderSlotAt(digraph, 542, 563, 542)).toBe(0);
    expect(orderSlotAt(digraph, 542, 629, 542 - ORDER_TILE_H / 2)).toBe(0);
    expect(orderSlotAt(digraph, 542, 640, 542)).toBeNull();

    const krokodil = ["k", "r", "o", "k", "o", "d", "i", "l"];
    const cellW = orderCellWidth(krokodil);
    const gap = ORDER_TILE_GAP;
    const total = cellW * krokodil.length + gap * (krokodil.length - 1);
    const wide = krokodil.map((_, i) => ({ x: 640 - total / 2 + cellW / 2 + i * (cellW + gap), w: cellW }));
    expect(orderSlotAt(wide, 542, 640 - total / 2 + cellW / 2, 542)).toBe(0);
    expect(orderSlotAt(wide, 542, 640, 542)).toBeNull();
    expect(orderSlotAt(wide, 542, 640 - total / 2 + cellW + gap / 2, 542)).toBeNull();
    expect(orderSlotAt([], 542, 640, 542)).toBeNull();
  });
});

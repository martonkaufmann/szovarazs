/** Pure width metrics for the drag-to-order mini-game tiles and slots. */

export const ORDER_TILE_GAP = 22;
/** Available inner width inside the 920px ordering panels. */
export const ORDER_MAX_ROW_WIDTH = 880;

export function orderBaseWidth(grapheme: string): number {
  return grapheme.length >= 3 ? 164 : grapheme.length === 2 ? 132 : 104;
}

export function orderBaseFontSize(grapheme: string): number {
  return grapheme.length >= 3 ? 44 : grapheme.length === 2 ? 54 : 64;
}

/**
 * Uniform cell width for every tile/slot in a word. Preserves the historical
 * widths for short words and shrinks uniformly only when a long expansion word
 * would otherwise overflow the panel.
 */
export function orderCellWidth(
  graphemes: readonly string[],
  gap = ORDER_TILE_GAP,
  maxRowWidth = ORDER_MAX_ROW_WIDTH,
): number {
  if (graphemes.length === 0) return orderBaseWidth("a");
  const base = Math.max(...graphemes.map(orderBaseWidth));
  const total = base * graphemes.length + gap * Math.max(0, graphemes.length - 1);
  if (total <= maxRowWidth) return base;
  return Math.max(72, Math.floor((maxRowWidth - gap * Math.max(0, graphemes.length - 1)) / graphemes.length));
}

export function orderTileFontSize(grapheme: string, cellW: number): number {
  const baseFont = orderBaseFontSize(grapheme);
  const ratio = Math.min(1, cellW / orderBaseWidth(grapheme));
  return Math.max(30, Math.round(baseFont * ratio));
}

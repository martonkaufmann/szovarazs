/** Pure single-screen layout metrics for the 10-island map (serpentine 2 × 5 grid). */

export const MAP_REFERENCE_WIDTH = 1280;
export const MAP_REFERENCE_HEIGHT = 720;
export const MAP_COLUMNS = 5;
export const MAP_ROWS = 2;
export const MAP_BUBBLE_RADIUS = 72;
export const MAP_BUBBLE_HIT_RADIUS = 82;
export const MAP_BUBBLE_DOT_OFFSET_Y = 88;
export const MAP_DOT_RADIUS = 6;
export const MAP_DOT_GAP = 18;

export interface MapPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * Top row (islands 0..4) runs left→right; bottom row (islands 5..9) runs
 * right→left so the dotted route snakes continuously through unlock order.
 * Phaser's EXPAND mode guarantees logical width >= 1280 and height >= 720,
 * so bubbles and 82px hit circles can never collide.
 */
export function mapBubblePosition(index: number, width = MAP_REFERENCE_WIDTH, height = MAP_REFERENCE_HEIGHT): MapPoint {
  const safeIndex = Math.max(0, Math.min(MAP_COLUMNS * MAP_ROWS - 1, Math.floor(index)));
  const row = safeIndex < MAP_COLUMNS ? 0 : 1;
  const col = row === 0 ? safeIndex : MAP_COLUMNS * MAP_ROWS - 1 - safeIndex;
  const marginX = Math.max(190, Math.round(width * 0.16));
  const left = marginX;
  const right = width - marginX;
  const x = Math.round(left + ((right - left) * col) / (MAP_COLUMNS - 1));
  const y = Math.round(height * (row === 0 ? 0.3 : 0.66));
  return { x, y };
}

/** Reference layout used by `IslandDef.mapPos` (1280×720 logical space). */
export function mapReferencePosition(index: number): MapPoint {
  return mapBubblePosition(index, MAP_REFERENCE_WIDTH, MAP_REFERENCE_HEIGHT);
}

export interface MapHudLayout {
  readonly album: MapPoint;
  readonly mascot: MapPoint;
  readonly adult: MapPoint;
  readonly fullscreen: MapPoint;
}

/** Corner HUD anchors for the current logical map size. */
export function mapHudLayout(width: number, height: number): MapHudLayout {
  return {
    album: { x: 82, y: height - 68 },
    mascot: { x: width - 80, y: height - 68 },
    adult: { x: width - 48, y: 46 },
    fullscreen: { x: width - 144, y: 46 },
  };
}

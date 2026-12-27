/** Pure single-screen layout & progression helpers for the 11-island map. */
import { createRng } from "./rng.ts";

export const MAP_REFERENCE_WIDTH = 1280;
export const MAP_REFERENCE_HEIGHT = 720;
export const MAP_ISLAND_HIT_RADIUS = 80;
/** Shared Album book icon size on Map HUD and island hub bottom bar so placement looks identical. */
export const HUD_BOOK_ICON_SIZE = 132;
/** Minimum center-to-center spacing between islands after relaxation. */
export const MIN_ISLAND_SPACING = 184;
/** Total islands on the single-screen map (11 with Iskola). */
export const MAP_ISLAND_COUNT = 11;
/** 6 greenery stages (0 = desert … 5 = fully lush green at 5 island points). */
export const MAP_LUSH_STAGES = 6;

export interface MapPoint {
  readonly x: number;
  readonly y: number;
}

export interface MapHudLayout {
  readonly album: MapPoint;
  readonly mascot: MapPoint;
  readonly adult: MapPoint;
  readonly fullscreen: MapPoint;
  readonly sun: MapPoint;
  readonly boat: MapPoint;
  readonly sky: MapPoint;
  readonly layers: MapPoint;
}

/** Corner HUD anchors for the current logical map size. */
export function mapHudLayout(width: number, height: number): MapHudLayout {
  return {
    album: { x: 82, y: height - 68 },
    mascot: { x: width - 80, y: height - 68 },
    adult: { x: width - 48, y: 46 },
    fullscreen: { x: width - 144, y: 46 },
    sun: { x: 118, y: 112 },
    boat: { x: width - 155, y: Math.round(height * 0.42) },
    sky: { x: Math.round(width / 2), y: height - 68 },
    layers: { x: width - 320, y: height - 68 },
  };
}

const scatterCache = new Map<string, MapPoint[]>();

/**
 * Fixed organic scatter: seeded random initial points in a safe band plus
 * deterministic collision relaxation away from each other and the corner HUD.
 * Same viewport → same arrangement on every visit (no shuffling between visits),
 * while adapting smoothly to expanded phone/tablet logical dimensions.
 */
export function mapScatterPositions(width: number, height: number): MapPoint[] {
  const key = `${Math.round(width)}x${Math.round(height)}`;
  const cached = scatterCache.get(key);
  if (cached) return cached.map((p) => ({ ...p }));

  const minX = 160;
  const maxX = width - 160;
  const minY = 170;
  const maxY = height - 150;
  const hud = mapHudLayout(width, height);
  const rng = createRng(0x51a7c0de);
  const pts: Array<{ x: number; y: number }> = Array.from({ length: MAP_ISLAND_COUNT }, () => ({
    x: minX + rng() * (maxX - minX),
    y: minY + rng() * (maxY - minY),
  }));

  for (let iter = 0; iter < 240; iter += 1) {
    for (let i = 0; i < pts.length; i += 1) {
      for (let j = i + 1; j < pts.length; j += 1) {
        const a = pts[i]!;
        const b = pts[j]!;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let d = Math.hypot(dx, dy);
        if (d < MIN_ISLAND_SPACING) {
          if (d < 0.001) {
            dx = 1;
            dy = 0;
            d = 1;
          }
          const push = (MIN_ISLAND_SPACING - d) / 2;
          a.x -= (dx / d) * push;
          a.y -= (dy / d) * push;
          b.x += (dx / d) * push;
          b.y += (dy / d) * push;
        }
      }
    }
    for (const p of pts) {
      for (const [c, r] of [
        [hud.album, 160],
        [hud.sky, 148],
        [hud.layers, 150],
        [hud.mascot, 168],
        [hud.sun, 192],
        [hud.boat, 150],
      ] as const) {
        const dx = p.x - c.x;
        const dy = p.y - c.y;
        const d = Math.hypot(dx, dy);
        if (d < r && d > 0.001) {
          p.x = c.x + (dx / d) * r;
          p.y = c.y + (dy / d) * r;
        }
      }
      p.x = Math.max(minX, Math.min(maxX, p.x));
      p.y = Math.max(minY, Math.min(maxY, p.y));
    }
  }

  const result = pts.map((p) => ({ x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 }));
  scatterCache.clear();
  scatterCache.set(key, result);
  return result.map((p) => ({ ...p }));
}

/** Reference scatter position (1280×720 logical space) for `IslandDef.mapPos`. */
export function mapReferencePosition(index: number): MapPoint {
  const all = mapScatterPositions(MAP_REFERENCE_WIDTH, MAP_REFERENCE_HEIGHT);
  return all[Math.max(0, Math.min(all.length - 1, Math.floor(index)))]!;
}

/** Map 0..5 island points to desert..fully-green lushness stage. */
export function mapLushStage(points: number): number {
  return Math.max(0, Math.min(MAP_LUSH_STAGES - 1, Math.floor(points)));
}

/** All 8 awakened words on an island unlock its golden aura. */
export function hasGoldenAura(metCount: number): boolean {
  return metCount >= 8;
}

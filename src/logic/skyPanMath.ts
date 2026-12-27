/**
 * Pure 1st-person camera pitch math for the Map ↔ Night Sky transition.
 *
 * Model: the viewer stands on the islands and tilts a pinhole camera UP by angle α
 * from 0 (looking straight at the islands map) to α_final (looking up at the night
 * sky). Map and the pure-sky canvas share the exact same full-bleed EXPAND logical
 * viewport `W × H`, joined along a great-circle horizon seam at elevation `halfFov`
 * with zero gap or overlap at every pitch angle. At α = 0 Map projects 1:1 onto the
 * viewport; at α = α_final the sky canvas projects 1:1 onto the same viewport.
 */

export const SKY_PAN_DURATION_MS = 1500;
export const SKY_PAN_HALF_FOV_DEG = 28;
export const SKY_PAN_HALF_FOV_RAD = (SKY_PAN_HALF_FOV_DEG * Math.PI) / 180;

export type SkyPanDirection = "up" | "down";

export function easeInOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  if (x === 0) return 0;
  if (x === 1) return 1;
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export type Ray3 = readonly [number, number, number];

export interface SkyTiltGeometry {
  readonly width: number;
  readonly height: number;
  readonly cx: number;
  readonly cy: number;
  readonly f: number;
  readonly fitX: number;
  readonly fitY: number;
  readonly fitW: number;
  readonly fitH: number;
  readonly alphaFinal: number;
}

export function skyTiltGeometry(width: number, height: number): SkyTiltGeometry {
  const f = (height / 2) / Math.tan(SKY_PAN_HALF_FOV_RAD);
  // Full-bleed sky source covers the entire logical viewport (both scenes use EXPAND).
  const fitX = 0;
  const fitY = 0;
  const fitW = width;
  const fitH = height;
  const ycamBottom = height / 2 - (fitY + fitH);
  const alphaFinal = SKY_PAN_HALF_FOV_RAD - Math.atan2(ycamBottom, f);
  return { width, height, cx: width / 2, cy: height / 2, f, fitX, fitY, fitW, fitH, alphaFinal };
}

/** World-space direction vector of a pixel seen on screen at camera pitch `pitchRad`. */
export function worldRayAtPitch(g: SkyTiltGeometry, pitchRad: number, xScreen: number, yScreen: number): Ray3 {
  const xc = xScreen - g.cx;
  const yc = g.cy - yScreen;
  const zc = g.f;
  const ca = Math.cos(pitchRad);
  const sa = Math.sin(pitchRad);
  return [xc, yc * ca + zc * sa, -yc * sa + zc * ca];
}

/** Pinhole projection of a world direction vector into screen coords at camera pitch `pitchRad`. */
export function projectWorldRay(g: SkyTiltGeometry, pitchRad: number, ray: Ray3): { x: number; y: number } {
  const [xw, yw, zw] = ray;
  const ca = Math.cos(pitchRad);
  const sa = Math.sin(pitchRad);
  const yc = yw * ca - zw * sa;
  const zc = Math.max(1e-3, yw * sa + zw * ca);
  return { x: g.cx + g.f * (xw / zc), y: g.cy - g.f * (yc / zc) };
}

/** World ray for a viewport pixel `(x, y)` of the islands map (Map is upright at pitch 0). */
export function mapPixelRay(g: SkyTiltGeometry, x: number, y: number): Ray3 {
  return worldRayAtPitch(g, 0, x, y);
}

/** World ray for a pixel `(xLocal, yLocal)` in the full-viewport (`W × H`) pure-sky source canvas. */
export function skyPixelRay(g: SkyTiltGeometry, xLocal: number, yLocal: number): Ray3 {
  const xFit = g.fitX + (xLocal / g.width) * g.fitW;
  const yFit = g.fitY + (yLocal / g.height) * g.fitH;
  return worldRayAtPitch(g, g.alphaFinal, xFit, yFit);
}

/** Camera pitch (radians) at eased progress `progress` for upward or downward camera tilt. */
export function skyTiltPitch(direction: SkyPanDirection, progress: number, alphaFinal: number): number {
  const e = easeInOutCubic(progress);
  return direction === "up" ? alphaFinal * e : alphaFinal * (1 - e);
}

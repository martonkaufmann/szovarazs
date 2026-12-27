/**
 * Pure 1st-person camera pitch math for the Map ↔ Night Sky transition.
 *
 * Model: the viewer stands on the islands and tilts a pinhole camera UP by angle α
 * from 0 (looking straight at the islands map) to α_final (looking up at the night
 * sky). Both the islands view and the starry sky patch live on one continuous sky
 * sphere; a horizontal seam at elevation `halfFov` joins Map's top edge to the
 * bottom edge of the pure-sky patch with zero gap or overlap at every pitch angle.
 * At α = 0 Map projects 1:1 onto the viewport; at α = α_final the sky patch projects
 * 1:1 onto the 1280×720 FIT box where SolarSystemScene will render.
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
  const fitScale = Math.min(width / 1280, height / 720);
  const fitW = 1280 * fitScale;
  const fitH = 720 * fitScale;
  const fitX = (width - fitW) / 2;
  const fitY = (height - fitH) / 2;
  // Elevation of sky patch bottom edge (at FIT bottom) must equal Map top edge (halfFov):
  // atan(YcamBottom / f) + alphaFinal = halfFov.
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

/** World ray for a pixel `(xLocal, yLocal)` in the 1280×720 pure-sky source patch. */
export function skyPixelRay(g: SkyTiltGeometry, xLocal: number, yLocal: number): Ray3 {
  const xFit = g.fitX + (xLocal / 1280) * g.fitW;
  const yFit = g.fitY + (yLocal / 720) * g.fitH;
  return worldRayAtPitch(g, g.alphaFinal, xFit, yFit);
}

/** Camera pitch (radians) at eased progress `progress` for upward or downward camera tilt. */
export function skyTiltPitch(direction: SkyPanDirection, progress: number, alphaFinal: number): number {
  const e = easeInOutCubic(progress);
  return direction === "up" ? alphaFinal * e : alphaFinal * (1 - e);
}

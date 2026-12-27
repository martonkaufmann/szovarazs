/**
 * Pure pinhole camera pitch math for the Map ↔ Earth's interior first-person dive transition.
 *
 * Diving ("down"): camera pitch angle α goes from 0 (looking at islands) down to -alphaFinal
 * (looking down into Earth's cutaway cross-section). Screen features move UP: islands rise
 * off the top while Earth's interior rises into view from below. Rising ("up") is exact reverse.
 * Map occupies world elevations β ∈ [-halfFov, +halfFov]; Earth canvas occupies β ≤ -halfFov.
 */
import {
  easeInOutCubic,
  mapPixelRay,
  projectWorldRay,
  SKY_PAN_HALF_FOV_RAD,
  skyTiltGeometry,
  worldRayAtPitch,
  type Ray3,
  type SkyTiltGeometry,
} from "./skyPanMath.ts";

export const EARTH_DIVE_DURATION_MS = 1550;
export type EarthDiveDirection = "down" | "up";

export function earthDiveGeometry(width: number, height: number): SkyTiltGeometry {
  return skyTiltGeometry(width, height); // full-viewport EXPAND geometry (alphaFinal = 2 * halfFov = 56°)
}

/** Signed camera pitch (radians, positive = up, negative = down) at eased progress. */
export function earthDivePitch(direction: EarthDiveDirection, progress: number, alphaFinal: number): number {
  const e = easeInOutCubic(progress);
  const pitch = direction === "down" ? -alphaFinal * e : -alphaFinal * (1 - e);
  return pitch === 0 ? 0 : pitch;
}

export function mapDivePixelRay(g: SkyTiltGeometry, x: number, y: number): Ray3 {
  return mapPixelRay(g, x, y);
}

export function earthSourcePixelRay(g: SkyTiltGeometry, x: number, y: number): Ray3 {
  return worldRayAtPitch(g, -g.alphaFinal, x, y);
}

/**
 * For a destination screen row `yScreen` at camera pitch `alpha`, compute whether row belongs to Map
 * or Earth source and exact source y coordinates in each source image. Both sources share the seam
 * at world elevation β = -halfFov (Map bottom row = height, Earth top row = 0).
 */
export function diveRowSources(
  g: SkyTiltGeometry,
  alpha: number,
  yScreen: number,
  earthCanvasH: number,
): { isMap: boolean; mapY: number; earthY: number } {
  const betaDest = alpha + Math.atan((g.cy - yScreen) / g.f);
  const seamBeta = -SKY_PAN_HALF_FOV_RAD;
  const isMap = betaDest >= seamBeta;
  const mapY = g.cy - g.f * Math.tan(betaDest);
  // Earth canvas unprojected at final pitch -alphaFinal: β = α_final_signed + atan((cy - yFit)/f)
  // where α_final_signed = -g.alphaFinal → yFit = cy - f*tan(β + g.alphaFinal).
  const yFit = g.cy - g.f * Math.tan(betaDest + g.alphaFinal);
  return { isMap, mapY, earthY: (yFit / g.height) * earthCanvasH };
}

/** Screen y of the moving horizon/underground seam (world elevation -halfFov) at pitch alpha. */
export function diveSeamScreenY(g: SkyTiltGeometry, alpha: number): number {
  return g.cy - g.f * Math.tan(-SKY_PAN_HALF_FOV_RAD - alpha);
}

export { projectWorldRay };

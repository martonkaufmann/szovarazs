/**
 * Pure Phaser-free side-flight pose math for Szikra the bee.
 *
 * The raw Flaticon 809052 bee points its yellow smiling face to the right
 * (`flipX = false` faces right, `flipX = true` faces left). In flight the bee
 * stays upright (wings and antennae on top): it mirrors horizontally to face
 * its horizontal travel direction and leans gently into climbs/dives, clamped
 * to `maxTiltDeg` (25 degrees) so it never turns upside-down.
 */
export type BeeFacing = "left" | "right";

export interface BeeFlightPose {
  readonly flipX: boolean;
  /** Gentle upright climb/dive tilt in degrees (clamped to ±maxTiltDeg); never -0. */
  readonly angle: number;
}

const DEG = 180 / Math.PI;

export function beeFlightPose(
  dx: number,
  dy: number,
  currentFacing: BeeFacing,
  maxTiltDeg = 25,
): BeeFlightPose {
  // Ignore tiny horizontal deltas on near-vertical legs so facing never flickers.
  const facing: BeeFacing = dx > 2 ? "right" : dx < -2 ? "left" : currentFacing;
  const flipX = facing === "left";
  // Facing right, ascending (dy < 0) needs negative (counterclockwise) angle;
  // facing left, ascending needs positive (clockwise) angle.
  const dirSign = flipX ? -1 : 1;
  const rawDeg = Math.atan2(dy, Math.max(Math.abs(dx), 1e-6)) * DEG;
  const clamped = Math.max(-maxTiltDeg, Math.min(maxTiltDeg, rawDeg));
  const angle = dirSign * clamped;
  return { flipX, angle: angle === 0 ? 0 : angle };
}

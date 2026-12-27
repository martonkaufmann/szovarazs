/** Pure layout for the Solar System sky scene (1280×720 logical space). */

export const SOLAR_WIDTH = 1280;
export const SOLAR_HEIGHT = 720;

export interface SpaceBodySpot {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  /** Interactive hit-circle radius (logical px). */
  readonly r: number;
  /** Display size of the body icon (square logical px). */
  readonly size: number;
  /** Text label offset below body center. */
  readonly labelDy: number;
}

/**
 * 13 tappable bodies: Sun on the left, 8 planets fanning out by distance from the
 * Sun, Moon on its orbit beside Earth, asteroid belt band between Mars & Jupiter,
 * Halley's comet on an outer sweeping path and Bennu near Earth's orbit zone.
 * Every pair has ≥28px spare clearance between hit circles; all clear the bottom card.
 */
export const SPACE_BODY_SPOTS: readonly SpaceBodySpot[] = [
  { id: "nap", x: 155, y: 345, r: 78, size: 160, labelDy: 66 },
  { id: "merkur", x: 335, y: 265, r: 50, size: 64, labelDy: 42 },
  { id: "venusz", x: 340, y: 455, r: 52, size: 78, labelDy: 46 },
  { id: "fold", x: 500, y: 220, r: 56, size: 88, labelDy: 48 },
  { id: "hold", x: 610, y: 170, r: 32, size: 50, labelDy: 30 },
  { id: "mars", x: 535, y: 465, r: 52, size: 78, labelDy: 46 },
  { id: "kisbolygoov", x: 665, y: 345, r: 54, size: 0, labelDy: 0 },
  { id: "jupiter", x: 805, y: 465, r: 64, size: 128, labelDy: 54 },
  { id: "szaturnusz", x: 815, y: 220, r: 62, size: 136, labelDy: 56 },
  { id: "uranusz", x: 995, y: 330, r: 54, size: 86, labelDy: 48 },
  { id: "neptunusz", x: 1140, y: 215, r: 54, size: 88, labelDy: 48 },
  { id: "halley", x: 1110, y: 425, r: 56, size: 96, labelDy: 48 },
  { id: "bennu", x: 450, y: 345, r: 50, size: 62, labelDy: 42 },
];

/** Small asteroid rocks forming the visible belt band between Mars and Jupiter. */
export const SPACE_BELT_ROCKS: ReadonlyArray<{ x: number; y: number; size: number }> = [
  { x: 648, y: 160, size: 22 },
  { x: 682, y: 172, size: 18 },
  { x: 714, y: 186, size: 24 },
  { x: 618, y: 206, size: 20 },
  { x: 702, y: 224, size: 26 },
  { x: 626, y: 256, size: 18 },
  { x: 710, y: 276, size: 20 },
  { x: 612, y: 302, size: 24 },
  { x: 718, y: 322, size: 22 },
  { x: 608, y: 372, size: 22 },
  { x: 720, y: 388, size: 26 },
  { x: 616, y: 414, size: 18 },
  { x: 706, y: 432, size: 22 },
  { x: 632, y: 466, size: 24 },
  { x: 688, y: 490, size: 20 },
  { x: 668, y: 518, size: 22 },
];

/** Bottom fact card bounds (y 556..704), never covering any planet. */
export const SPACE_INFO_CARD = { x: 640, y: 630, w: 1220, h: 148 } as const;

/** Safe bounds for body hit circles (below top header, above bottom card). */
export const SPACE_SAFE_BOUNDS = { minX: 24, maxX: 1256, minY: 96, maxY: 548 } as const;

/** Ellipse semi-axes centered on the Sun passing exactly through offset (dx, dy) with fixed aspect k. */
export function orbitForOffset(dx: number, dy: number, aspect = 0.62): { rx: number; ry: number } {
  const rx = Math.sqrt(dx * dx + (dy / aspect) * (dy / aspect));
  return { rx, ry: rx * aspect };
}

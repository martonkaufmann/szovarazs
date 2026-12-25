import type { Rng } from "./rng.ts";

export interface FireworkPoint {
  readonly x: number;
  readonly y: number;
}

export interface FireworksOptions {
  /** Number of shells in the show (1..12, default 5). */
  shells?: number;
  /** Total window over which the shells are launched, in ms (default 1900). */
  spreadMs?: number;
  /** Optional custom burst centers; cycled when fewer than `shells`. */
  spots?: readonly FireworkPoint[];
  rng?: Rng;
}

export interface FireworkShellPlan {
  readonly delayMs: number;
  readonly from: FireworkPoint;
  readonly to: FireworkPoint;
  readonly ascentMs: number;
  readonly burstRadius: number;
  readonly outerCount: number;
  readonly innerCount: number;
  readonly outerLifeMs: number;
  readonly innerLifeMs: number;
  readonly flashDurationMs: number;
  readonly colors: readonly [number, number];
}

export const FIREWORK_PALETTES: readonly (readonly [number, number])[] = [
  [0xff8c7a, 0xffd23f],
  [0x59c8f5, 0x7ba8ff],
  [0xf195ce, 0xffd23f],
  [0xb48ce8, 0xffe27a],
  [0x6cc655, 0xffffff],
  [0xffd23f, 0xffffff],
];

/** Sky spots around the top/sides of the workspace (clear of bottom strip & next-arrow). */
export const DEFAULT_FIREWORK_SPOTS: readonly FireworkPoint[] = [
  { x: 320, y: 200 },
  { x: 1035, y: 200 },
  { x: 640, y: 112 },
  { x: 170, y: 370 },
  { x: 1110, y: 375 },
];

const DEFAULT_SHELLS = 5;
const MAX_SHELLS = 12;
const DEFAULT_SPREAD_MS = 1900;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Deterministically plan the shells of a word-completion firework show.
 * Pure math only — the scene turns each shell into tweened sprites.
 */
export function planFireworks(opts: FireworksOptions = {}): FireworkShellPlan[] {
  const rng = opts.rng ?? Math.random;
  const shells = clamp(Math.floor(opts.shells ?? DEFAULT_SHELLS), 1, MAX_SHELLS);
  const spreadMs = Math.max(0, opts.spreadMs ?? DEFAULT_SPREAD_MS);
  const spots = opts.spots && opts.spots.length > 0 ? opts.spots : DEFAULT_FIREWORK_SPOTS;
  const plans: FireworkShellPlan[] = [];
  for (let i = 0; i < shells; i += 1) {
    const spot = spots[i % spots.length]!;
    const delayMs = shells === 1 ? 0 : Math.round((spreadMs * i) / (shells - 1));
    const jitterX = (rng() - 0.5) * 140;
    const palette = FIREWORK_PALETTES[i % FIREWORK_PALETTES.length]!;
    plans.push({
      delayMs,
      from: {
        x: clamp(spot.x + jitterX * 0.7, 100, 1180),
        y: 740,
      },
      to: { x: spot.x, y: spot.y },
      ascentMs: 330 + Math.floor(rng() * 90),
      burstRadius: Math.round(115 + rng() * 40),
      outerCount: 14 + Math.floor(rng() * 3),
      innerCount: 8 + Math.floor(rng() * 3),
      outerLifeMs: 880 + Math.floor(rng() * 180),
      innerLifeMs: 640 + Math.floor(rng() * 150),
      flashDurationMs: 180 + Math.floor(rng() * 40),
      colors: palette,
    });
  }
  return plans;
}

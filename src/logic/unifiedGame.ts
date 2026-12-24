import { ISLAND_BY_ID, ISLANDS, ISLAND_POINTS_NEEDED, type IslandId } from "../data/islands.ts";
import { ISLAND_WORDS, type WordDef } from "../data/words.ts";
import {
  islandGoal,
  islandPoints,
  reviewWeight,
  wordProgress,
  type MiniGameMode,
  type ProgressState,
} from "./progress.ts";
import { createRng, shuffle, weightedSample, type Rng } from "./rng.ts";

export const ROUND_MAX_CHALLENGES = 3;

export interface GameChallenge {
  readonly word: WordDef;
  readonly mode: MiniGameMode;
  /** Whether completing this challenge awards an island point (false once the island already has 5). */
  readonly pointEarning: boolean;
}

export interface IslandGameRound {
  readonly challenges: GameChallenge[];
  readonly startPoints: number;
  readonly pointsRemaining: number;
  readonly targetPoints: number;
  readonly practice: boolean;
}

/**
 * Build one unified island-game round:
 * - Up to 3 challenges, but never more than the remaining points to 5.
 * - Modes on the 5-point path come from the island's persisted shuffled bag
 *   (guaranteeing both mini-games are experienced before unlocking).
 * - Once the island has 5 points: 3 practice challenges with random modes.
 * - Unmet words are introduced first in curriculum order (distinct within a
 *   round), then met words are sampled by review weight.
 */
export function buildIslandGameRound(
  state: ProgressState,
  islandId: IslandId,
  opts: { now?: number; rng?: Rng } = {},
): IslandGameRound {
  const now = opts.now ?? Date.now();
  const rng = opts.rng ?? createRng(now);
  const goal = islandGoal(state, islandId);
  const startPoints = islandPoints(state, islandId);
  const practice = startPoints >= ISLAND_POINTS_NEEDED;
  const count = practice ? ROUND_MAX_CHALLENGES : Math.min(ROUND_MAX_CHALLENGES, ISLAND_POINTS_NEEDED - startPoints);
  const islandWords = ISLAND_WORDS[islandId];

  const unseen = islandWords.filter((w) => !wordProgress(state, w.id).met);
  const chosen: WordDef[] = unseen.slice(0, count);
  if (chosen.length < count) {
    const metPool = islandWords
      .filter((w) => wordProgress(state, w.id).met)
      .map((w) => ({ item: w, weight: reviewWeight(wordProgress(state, w.id), now) }));
    const review = weightedSample(metPool, count - chosen.length, rng);
    chosen.push(...review);
  }

  const challenges: GameChallenge[] = chosen.map((word, j) => {
    let mode: MiniGameMode;
    if (practice) {
      mode = rng() < 0.5 ? "trace" : "order";
    } else {
      mode = goal.modeBag[startPoints + j] ?? (rng() < 0.5 ? "trace" : "order");
    }
    return { word, mode, pointEarning: !practice };
  });

  return {
    challenges,
    startPoints,
    pointsRemaining: practice ? 0 : count,
    targetPoints: ISLAND_POINTS_NEEDED,
    practice,
  };
}

export interface OrderTile {
  readonly id: string;
  readonly value: string;
}

export function tileSequenceMatches(tiles: readonly OrderTile[], target: readonly string[]): boolean {
  return tiles.length === target.length && tiles.every((tile, i) => tile.value === target[i]);
}

/**
 * Shuffle a word's graphemes into unique-ID tiles, guaranteed not to already
 * spell the target by grapheme values (duplicate letters swapped don't count).
 */
export function makeScrambledTiles(graphemes: readonly string[], rng: Rng): OrderTile[] {
  const base: OrderTile[] = graphemes.map((value, i) => ({ id: `t${i}`, value }));
  let out: OrderTile[] = [...base];
  for (let attempt = 0; attempt < 32; attempt += 1) {
    out = shuffle(base, rng).map((t) => ({ ...t }));
    if (!tileSequenceMatches(out, graphemes)) return out;
  }
  // Deterministic fallback for degenerate random streams: swap two differing values.
  outer: for (let i = 0; i < out.length; i += 1) {
    for (let j = i + 1; j < out.length; j += 1) {
      if (out[i]!.value !== out[j]!.value) {
        const tmp = out[i]!;
        out[i] = out[j]!;
        out[j] = tmp;
        break outer;
      }
    }
  }
  return out;
}

/** True when the next island after `islandId` exists. */
export function hasNextIsland(islandId: IslandId): boolean {
  return ISLAND_BY_ID[islandId].index + 1 < ISLANDS.length;
}

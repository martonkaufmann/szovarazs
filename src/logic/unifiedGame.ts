import { ISLAND_BY_ID, ISLANDS, ISLAND_POINTS_NEEDED, type IslandId } from "../data/islands.ts";
import { ISLAND_WORDS, type WordDef } from "../data/words.ts";
import {
  islandGoal,
  islandPoints,
  MINI_GAME_MODES,
  reviewWeight,
  wordProgress,
  type MiniGameMode,
  type ProgressState,
} from "./progress.ts";
import { createRng, shuffle, weightedSample, type Rng } from "./rng.ts";

export const ROUND_MAX_CHALLENGES = 3;

/** Uniform random mini-game mode (1/3 each). */
export function randomMiniGameMode(rng: Rng): MiniGameMode {
  const idx = Math.min(MINI_GAME_MODES.length - 1, Math.max(0, Math.floor(rng() * MINI_GAME_MODES.length)));
  return MINI_GAME_MODES[idx]!;
}

export interface GameChallenge {
  readonly word: WordDef;
  readonly mode: MiniGameMode;
  /** Whether completing this challenge can award an island point (false for already-met review words or once at 5 points). */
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
 * - Modes on the 5-point path come from the island's persisted shuffled
 *   2/2/1 bag (guaranteeing all three mini-games are experienced before
 *   unlocking).
 * - Once the island has 5 points: 3 practice challenges with uniform random modes.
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
      mode = randomMiniGameMode(rng);
    } else {
      mode = goal.modeBag[startPoints + j] ?? randomMiniGameMode(rng);
    }
    return { word, mode, pointEarning: !practice && !wordProgress(state, word.id).met };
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

/**
 * Pick the target word plus two distinct distractor pictures from the same
 * island, then shuffle all three so the correct card position is random.
 * Uses the island's full word pool (including unmet words) so a fresh island
 * with 0 awakened words still has three choices.
 */
export function makeMatchChoices(
  target: WordDef,
  islandPool: readonly WordDef[],
  rng: Rng,
): WordDef[] {
  const seen = new Set<string>();
  const others: WordDef[] = [];
  for (const word of islandPool) {
    if (word.id === target.id || word.islandId !== target.islandId || seen.has(word.id)) continue;
    seen.add(word.id);
    others.push(word);
  }
  const distractors = shuffle(others, rng).slice(0, 2);
  return shuffle([target, ...distractors], rng);
}

/** True when the next island after `islandId` exists. */
export function hasNextIsland(islandId: IslandId): boolean {
  return ISLAND_BY_ID[islandId].index + 1 < ISLANDS.length;
}

import { isMinimalPair, WORD_BY_ID, type WordDef } from "../data/words.ts";
import { wordProgress, type ProgressState } from "./progress.ts";
import { createRng, shuffle, type Rng } from "./rng.ts";
import { isVowel } from "./tokenizer.ts";

export interface ChoiceResult {
  readonly options: readonly WordDef[];
  readonly targetIndex: number;
}

/** 2 choices at first, 3 after 2 clean recognitions, 4 after 5 (bounded by the met pool). */
export function optionCountForWord(state: ProgressState, target: WordDef, metPoolSize: number): number {
  const wp = wordProgress(state, target.id);
  let desired = 2;
  if (wp.recognitionCorrect >= 2) desired = 3;
  if (wp.recognitionCorrect >= 5) desired = 4;
  return Math.max(1, Math.min(desired, metPoolSize));
}

function vowelSkeleton(word: WordDef): string {
  return word.graphemes.filter((g) => isVowel(g)).join("");
}

/** Number of differing grapheme positions between two same-length words. */
function graphemeDiffCount(a: WordDef, b: WordDef): number {
  if (a.graphemes.length !== b.graphemes.length) return Number.POSITIVE_INFINITY;
  let diff = 0;
  for (let i = 0; i < a.graphemes.length; i += 1) {
    if (a.graphemes[i] !== b.graphemes[i]) diff += 1;
  }
  return diff;
}

function candidateScore(target: WordDef, candidate: WordDef, lateStage: boolean, rng: Rng): number {
  const jitter = rng() * 0.35;
  const sameLength = candidate.graphemes.length === target.graphemes.length;
  const sameFirst = candidate.graphemes[0] === target.graphemes[0];
  const lastA = candidate.graphemes[candidate.graphemes.length - 1];
  const lastB = target.graphemes[target.graphemes.length - 1];
  const sameLast = lastA === lastB;
  const sameLastSyllable =
    candidate.syllables[candidate.syllables.length - 1] === target.syllables[target.syllables.length - 1];

  if (!lateStage) {
    // Early stage: strongly different shapes, sounds and rhythm.
    let score = 0;
    if (!sameFirst) score += 4;
    else score -= 6;
    if (!sameLength) score += 1.2;
    else score -= 0.3;
    if (vowelSkeleton(candidate) !== vowelSkeleton(target)) score += 1;
    else score -= 1.5;
    return score + jitter;
  }

  // Later stage: sound-similar contrasts first (minimal pairs, same vowel
  // skeleton with one or two consonant swaps, shared onset/rime), then any.
  let score = 0;
  if (isMinimalPair(target, candidate)) score += 12;
  const diffs = graphemeDiffCount(target, candidate);
  if (Number.isFinite(diffs)) {
    if (diffs === 2) score += 8 + (sameLast ? 1 : 0);
    else if (diffs > 2) score += 2;
  }
  if (sameFirst) score += 5;
  if (sameLast) score += 1.5;
  if (sameLastSyllable) score += 2;
  return score + jitter;
}

/**
 * Build pictureless multiple-choice options for "Melyik szó?".
 * Only already-met words of the same island can ever become choices.
 */
export function buildChoices(
  state: ProgressState,
  target: WordDef,
  metPool: readonly WordDef[],
  rng: Rng = createRng(1),
): ChoiceResult {
  const pool = metPool.filter(
    (w) =>
      w.islandId === target.islandId &&
      w.id !== target.id &&
      state.islands[target.islandId]?.[w.id]?.met === true,
  );
  const wp = wordProgress(state, target.id);
  const metCountForIsland = metPool.filter(
    (w) => w.islandId === target.islandId && state.islands[target.islandId]?.[w.id]?.met === true,
  ).length;
  const count = optionCountForWord(state, target, Math.max(1, metCountForIsland));
  const lateStage = wp.recognitionCorrect >= 2;
  const ranked = pool
    .map((candidate) => ({ candidate, score: candidateScore(target, candidate, lateStage, rng) }))
    .sort((a, b) => b.score - a.score || a.candidate.id.localeCompare(b.candidate.id));
  const distractors = ranked.slice(0, Math.max(0, count - 1)).map((r) => r.candidate);
  const options = shuffle([target, ...distractors], rng);
  const targetIndex = options.findIndex((w) => w.id === target.id);
  return { options, targetIndex };
}

/** Pick `count` distinct distractor objects for Kincskereső from the island's met pool. */
export function buildHuntObjects(
  target: WordDef,
  metPool: readonly WordDef[],
  count: number,
  rng: Rng,
): WordDef[] {
  const others = shuffle(
    metPool.filter((w) => w.id !== target.id),
    rng,
  );
  const chosen = [target, ...others.slice(0, Math.max(0, count - 1))];
  return shuffle(chosen, rng);
}

export function wordByIdOrThrow(id: string): WordDef {
  const word = WORD_BY_ID[id];
  if (!word) throw new Error(`Unknown word id: ${id}`);
  return word;
}

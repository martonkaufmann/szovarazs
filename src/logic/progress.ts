import {
  ISLANDS,
  ISLAND_BY_ID,
  KINCSKERESO_MIN_MET,
  MELYIK_MIN_MET,
  UNLOCK_WORDS_NEEDED,
  type IslandId,
} from "../data/islands.ts";
import { ISLAND_WORDS, WORD_BY_ID, WORDS, type WordDef } from "../data/words.ts";
import { createRng, shuffle, weightedSample, type Rng } from "./rng.ts";

export const PROGRESS_KEY = "szovarazs.progress.v1";
export const PROGRESS_SCHEMA_VERSION = 1 as const;

export type RoundActivity = "varazsszo" | "melyik-szo" | "kincskereso";

export interface WordProgress {
  met: boolean;
  summoned: number;
  hinted: number;
  recognitionCorrect: number;
  recognitionWrong: number;
  recognitionStreak: number;
  lastPracticedAt: number | null;
}

export interface Settings {
  voiceVolume: number;
  sfxVolume: number;
  musicVolume: number;
  unlockAll: boolean;
}

export interface ProgressState {
  schemaVersion: typeof PROGRESS_SCHEMA_VERSION;
  islands: Record<IslandId, Record<string, WordProgress>>;
  settings: Settings;
  stats: { roundsCompleted: number };
}

export type WordStatus = "not-met" | "hesitant" | "confident";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function emptyWordProgress(): WordProgress {
  return {
    met: false,
    summoned: 0,
    hinted: 0,
    recognitionCorrect: 0,
    recognitionWrong: 0,
    recognitionStreak: 0,
    lastPracticedAt: null,
  };
}

export function defaultSettings(): Settings {
  return { voiceVolume: 1, sfxVolume: 0.75, musicVolume: 0.4, unlockAll: false };
}

export function createFreshProgress(): ProgressState {
  const islands = {} as Record<IslandId, Record<string, WordProgress>>;
  for (const island of ISLANDS) {
    const words: Record<string, WordProgress> = {};
    for (const word of ISLAND_WORDS[island.id]) words[word.id] = emptyWordProgress();
    islands[island.id] = words;
  }
  return {
    schemaVersion: PROGRESS_SCHEMA_VERSION,
    islands,
    settings: defaultSettings(),
    stats: { roundsCompleted: 0 },
  };
}

function clamp01(value: unknown, fallback: number): number {
  if (typeof value !== "number" || Number.isNaN(value)) return fallback;
  return Math.min(1, Math.max(0, value));
}

function normalizeWordProgress(raw: unknown): WordProgress {
  const base = emptyWordProgress();
  if (typeof raw !== "object" || raw === null) return base;
  const r = raw as Partial<WordProgress>;
  return {
    met: r.met === true,
    summoned: Math.max(0, Math.floor(Number(r.summoned) || 0)),
    hinted: Math.max(0, Math.floor(Number(r.hinted) || 0)),
    recognitionCorrect: Math.max(0, Math.floor(Number(r.recognitionCorrect) || 0)),
    recognitionWrong: Math.max(0, Math.floor(Number(r.recognitionWrong) || 0)),
    recognitionStreak: Math.max(0, Math.floor(Number(r.recognitionStreak) || 0)),
    lastPracticedAt: typeof r.lastPracticedAt === "number" && Number.isFinite(r.lastPracticedAt) ? r.lastPracticedAt : null,
  };
}

/** Coerce arbitrary parsed data into a valid state, merging with defaults. */
export function normalizeProgress(raw: unknown): ProgressState {
  const fresh = createFreshProgress();
  if (typeof raw !== "object" || raw === null) return fresh;
  const r = raw as {
    islands?: Record<string, Record<string, unknown>>;
    settings?: Partial<Settings>;
    stats?: { roundsCompleted?: unknown };
  };
  for (const island of ISLANDS) {
    const rawWords = r.islands?.[island.id];
    for (const word of ISLAND_WORDS[island.id]) {
      fresh.islands[island.id][word.id] = normalizeWordProgress(rawWords?.[word.id]);
    }
  }
  fresh.settings = {
    voiceVolume: clamp01(r.settings?.voiceVolume, fresh.settings.voiceVolume),
    sfxVolume: clamp01(r.settings?.sfxVolume, fresh.settings.sfxVolume),
    musicVolume: clamp01(r.settings?.musicVolume, fresh.settings.musicVolume),
    unlockAll: r.settings?.unlockAll === true,
  };
  fresh.stats.roundsCompleted = Math.max(0, Math.floor(Number(r.stats?.roundsCompleted) || 0));
  return fresh;
}

export function wordProgress(state: ProgressState, wordId: string): WordProgress {
  const word = WORD_BY_ID[wordId];
  if (!word) return emptyWordProgress();
  return state.islands[word.islandId]?.[word.id] ?? emptyWordProgress();
}

export function wordStatus(wp: WordProgress): WordStatus {
  if (!wp.met) return "not-met";
  return wp.recognitionStreak >= 2 ? "confident" : "hesitant";
}

export function metCount(state: ProgressState, islandId: IslandId): number {
  const words = state.islands[islandId];
  return ISLAND_WORDS[islandId].reduce((n, w) => n + (words?.[w.id]?.met ? 1 : 0), 0);
}

export function isIslandUnlocked(state: ProgressState, islandId: IslandId): boolean {
  const island = ISLAND_BY_ID[islandId];
  if (island.index === 0 || state.settings.unlockAll) return true;
  const prev = ISLANDS[island.index - 1];
  if (!prev) return false;
  return metCount(state, prev.id) >= UNLOCK_WORDS_NEEDED;
}

export function isActivityAvailable(state: ProgressState, islandId: IslandId, activity: RoundActivity): boolean {
  if (activity === "varazsszo") return true;
  const met = metCount(state, islandId);
  return activity === "melyik-szo" ? met >= MELYIK_MIN_MET : met >= KINCSKERESO_MIN_MET;
}

export function metWords(state: ProgressState, islandId: IslandId): WordDef[] {
  return ISLAND_WORDS[islandId].filter((w) => state.islands[islandId]?.[w.id]?.met === true);
}

function withWord(state: ProgressState, wordId: string, updater: (wp: WordProgress) => WordProgress): ProgressState {
  const word = WORD_BY_ID[wordId];
  if (!word) return state;
  const previous = wordProgress(state, wordId);
  const nextWord = updater({ ...previous });
  const nextIsland = { ...state.islands[word.islandId], [wordId]: nextWord };
  return {
    ...state,
    islands: { ...state.islands, [word.islandId]: nextIsland },
  };
}

export function recordSummon(
  state: ProgressState,
  wordId: string,
  opts: { hinted?: boolean; now?: number } = {},
): ProgressState {
  const now = opts.now ?? Date.now();
  return withWord(state, wordId, (wp) => ({
    ...wp,
    met: true,
    summoned: wp.summoned + 1,
    hinted: wp.hinted + (opts.hinted ? 1 : 0),
    lastPracticedAt: now,
  }));
}

export function recordRecognition(
  state: ProgressState,
  wordId: string,
  opts: { correct: boolean; usedHint?: boolean; now?: number },
): ProgressState {
  const now = opts.now ?? Date.now();
  return withWord(state, wordId, (wp) => {
    if (opts.correct) {
      const clean = opts.usedHint !== true;
      return {
        ...wp,
        recognitionCorrect: wp.recognitionCorrect + 1,
        recognitionStreak: clean ? wp.recognitionStreak + 1 : 0,
        hinted: wp.hinted + (opts.usedHint ? 1 : 0),
        lastPracticedAt: now,
      };
    }
    return {
      ...wp,
      recognitionWrong: wp.recognitionWrong + 1,
      recognitionStreak: 0,
      lastPracticedAt: now,
    };
  });
}

export function completeRound(state: ProgressState): ProgressState {
  return { ...state, stats: { ...state.stats, roundsCompleted: state.stats.roundsCompleted + 1 } };
}

export function updateSettings(state: ProgressState, patch: Partial<Settings>): ProgressState {
  return {
    ...state,
    settings: {
      voiceVolume: patch.voiceVolume === undefined ? state.settings.voiceVolume : clamp01(patch.voiceVolume, state.settings.voiceVolume),
      sfxVolume: patch.sfxVolume === undefined ? state.settings.sfxVolume : clamp01(patch.sfxVolume, state.settings.sfxVolume),
      musicVolume: patch.musicVolume === undefined ? state.settings.musicVolume : clamp01(patch.musicVolume, state.settings.musicVolume),
      unlockAll: patch.unlockAll === undefined ? state.settings.unlockAll : patch.unlockAll === true,
    },
  };
}

/** Reset children's progress, keeping audio volume preferences. */
export function resetProgress(state: ProgressState): ProgressState {
  const fresh = createFreshProgress();
  return {
    ...fresh,
    settings: {
      voiceVolume: state.settings.voiceVolume,
      sfxVolume: state.settings.sfxVolume,
      musicVolume: state.settings.musicVolume,
      unlockAll: false,
    },
  };
}

export function memoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

function defaultStorage(): StorageLike | null {
  try {
    if (typeof localStorage !== "undefined") return localStorage;
  } catch {
    /* storage access can throw in restricted contexts */
  }
  return null;
}

export function loadProgress(storage: StorageLike | null = defaultStorage()): ProgressState {
  if (!storage) return createFreshProgress();
  try {
    const raw = storage.getItem(PROGRESS_KEY);
    if (!raw) return createFreshProgress();
    return normalizeProgress(JSON.parse(raw) as unknown);
  } catch {
    return createFreshProgress();
  }
}

export function saveProgress(state: ProgressState, storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(PROGRESS_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

// ── Round building ──────────────────────────────────────────────────────────

function minutesSince(now: number, then: number | null): number {
  if (then === null) return 240; // never practiced -> stale
  return Math.max(0, (now - then) / 60000);
}

export function reviewWeight(wp: WordProgress, now: number): number {
  let weight = 1;
  const status = wordStatus(wp);
  if (status === "hesitant") weight += 1.5;
  if (status === "confident") weight -= 0.4;
  if (wp.recognitionCorrect === 0 && wp.recognitionWrong === 0) weight += 1.0;
  if (wp.recognitionWrong > wp.recognitionCorrect) weight += 1.5;
  if (wp.hinted > 0 && status !== "confident") weight += 1.0;
  // Older practice surfaces sooner, saturating around two days.
  weight += Math.min(1.2, (minutesSince(now, wp.lastPracticedAt) / (24 * 60)) * 0.6);
  return Math.max(0.2, weight);
}

/**
 * Varázsszó round: introduce the next unseen words in designed order, then
 * fill remaining slots with adaptive review of already-met words.
 */
export function buildVarazsszoRound(
  state: ProgressState,
  islandId: IslandId,
  opts: { count?: number; now?: number; rng?: Rng } = {},
): WordDef[] {
  const count = opts.count ?? 3;
  const now = opts.now ?? Date.now();
  const rng = opts.rng ?? createRng(now);
  const islandWords = ISLAND_WORDS[islandId];
  const newWords = islandWords.filter((w) => !state.islands[islandId]?.[w.id]?.met).slice(0, count);
  const result = [...newWords];
  if (result.length < count) {
    const reviewPool = islandWords
      .filter((w) => state.islands[islandId]?.[w.id]?.met === true)
      .map((w) => ({ item: w, weight: reviewWeight(state.islands[islandId]![w.id]!, now) }));
    const review = weightedSample(reviewPool, count - result.length, rng);
    result.push(...review);
  }
  return result;
}

/**
 * Recognition rounds (Melyik szó? / Kincskereső) draw ONLY from already-met
 * words on the island, weighted towards hesitant / mistaken / stale words.
 */
export function buildRecognitionRound(
  state: ProgressState,
  islandId: IslandId,
  opts: { count?: number; now?: number; rng?: Rng } = {},
): WordDef[] {
  const count = opts.count ?? 3;
  const now = opts.now ?? Date.now();
  const rng = opts.rng ?? createRng(now + 7919);
  const pool = metWords(state, islandId).map((w) => ({
    item: w,
    weight: reviewWeight(state.islands[islandId]![w.id]!, now),
  }));
  return weightedSample(pool, Math.min(count, pool.length), rng);
}

export interface IslandSummary {
  id: IslandId;
  nameHu: string;
  unlocked: boolean;
  met: number;
  confident: number;
  hesitant: number;
}

export function islandSummaries(state: ProgressState): IslandSummary[] {
  return ISLANDS.map((island) => {
    let met = 0;
    let confident = 0;
    let hesitant = 0;
    for (const word of ISLAND_WORDS[island.id]) {
      const status = wordStatus(wordProgress(state, word.id));
      if (status !== "not-met") met += 1;
      if (status === "confident") confident += 1;
      if (status === "hesitant") hesitant += 1;
    }
    return {
      id: island.id,
      nameHu: island.nameHu,
      unlocked: isIslandUnlocked(state, island.id),
      met,
      confident,
      hesitant,
    };
  });
}

/** Helper for tests and debugging: deterministic shuffled copy. */
export function shuffled<T>(items: readonly T[], rng: Rng): T[] {
  return shuffle(items, rng);
}

export { WORDS };

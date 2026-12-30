import { ISLANDS, ISLAND_BY_ID, ISLAND_POINTS_NEEDED, WORDS_PER_ISLAND, type IslandId } from "../data/islands.ts";
import { ISLAND_WORDS, WORD_BY_ID, type WordDef } from "../data/words.ts";
import { createRng, shuffle, type Rng } from "./rng.ts";

export const PROGRESS_KEY = "szovarazs.progress.v2";
export const LEGACY_PROGRESS_KEY = "szovarazs.progress.v1";
export const BACKUP_PROGRESS_KEY = "szovarazs.progress.backup";
export const PROGRESS_SCHEMA_VERSION = 2 as const;

export type MiniGameMode = "trace" | "order" | "match";
export const MINI_GAME_MODES: readonly MiniGameMode[] = ["trace", "order", "match"];
export type RoundActivity = "island-game";

export function isMiniGameMode(value: unknown): value is MiniGameMode {
  return typeof value === "string" && (MINI_GAME_MODES as readonly string[]).includes(value);
}

export interface WordProgress {
  met: boolean;
  summoned: number;
  hinted: number;
  lastPracticedAt: number | null;
}

export interface IslandGoalProgress {
  /** Points earned toward the 5-point island completion goal. */
  points: number;
  /**
   * Shuffled 5-card bag of challenge modes (2/2/1 split covering all three
   * mini-games). Card at index [points] determines the mode for the next
   * point-earning challenge, so abandoning a half-played challenge never
   * consumes a card.
   */
  modeBag: MiniGameMode[];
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
  islandGoals: Record<IslandId, IslandGoalProgress>;
  settings: Settings;
  stats: { roundsCompleted: number };
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function createModeBag(rng: Rng): MiniGameMode[] {
  // One randomly chosen mode appears once, the other two twice each: five
  // cards that always cover all three mini-games before the island unlocks.
  const singletonIndex = Math.min(MINI_GAME_MODES.length - 1, Math.floor(rng() * MINI_GAME_MODES.length));
  const singleton = MINI_GAME_MODES[singletonIndex]!;
  const bag: MiniGameMode[] = [];
  for (const mode of MINI_GAME_MODES) {
    const count = mode === singleton ? 1 : 2;
    for (let i = 0; i < count; i += 1) bag.push(mode);
  }
  return shuffle(bag, rng);
}

export function defaultModeBag(islandId: IslandId): MiniGameMode[] {
  const island = ISLAND_BY_ID[islandId];
  return createModeBag(createRng(0x51a7 + island.index * 7919));
}

export function emptyWordProgress(): WordProgress {
  return { met: false, summoned: 0, hinted: 0, lastPracticedAt: null };
}

export function defaultSettings(): Settings {
  return { voiceVolume: 1, sfxVolume: 0.75, musicVolume: 0.4, unlockAll: false };
}

export function createFreshProgress(): ProgressState {
  const islands = {} as Record<IslandId, Record<string, WordProgress>>;
  const islandGoals = {} as Record<IslandId, IslandGoalProgress>;
  for (const island of ISLANDS) {
    const words: Record<string, WordProgress> = {};
    for (const word of ISLAND_WORDS[island.id]) words[word.id] = emptyWordProgress();
    islands[island.id] = words;
    islandGoals[island.id] = { points: 0, modeBag: defaultModeBag(island.id) };
  }
  return {
    schemaVersion: PROGRESS_SCHEMA_VERSION,
    islands,
    islandGoals,
    settings: defaultSettings(),
    stats: { roundsCompleted: 0 },
  };
}

function clamp01(value: unknown, fallback: number): number {
  if (typeof value !== "number" || Number.isNaN(value)) return fallback;
  return Math.min(1, Math.max(0, value));
}

function clampInt(value: unknown, min: number, max: number, fallback = 0): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(value)));
}

function normalizeCount(value: unknown): number {
  const numeric = typeof value === "number" ? value : Number(value);
  return clampInt(numeric, 0, Number.MAX_SAFE_INTEGER);
}

function normalizeWordProgress(raw: unknown): WordProgress {
  const base = emptyWordProgress();
  if (typeof raw !== "object" || raw === null) return base;
  const r = raw as Partial<WordProgress>;
  return {
    met: r.met === true,
    summoned: normalizeCount(r.summoned),
    hinted: normalizeCount(r.hinted),
    lastPracticedAt: typeof r.lastPracticedAt === "number" && Number.isFinite(r.lastPracticedAt) ? r.lastPracticedAt : null,
  };
}

function normalizeGoal(raw: unknown, fallback: IslandGoalProgress): IslandGoalProgress {
  if (typeof raw !== "object" || raw === null) return { points: fallback.points, modeBag: [...fallback.modeBag] };
  const r = raw as { points?: unknown; modeBag?: unknown };
  const points = clampInt(r.points, 0, ISLAND_POINTS_NEEDED, fallback.points);
  let modeBag = [...fallback.modeBag];
  const rawBag = r.modeBag;
  if (Array.isArray(rawBag) && rawBag.length === ISLAND_POINTS_NEEDED) {
    const valid = rawBag.every(isMiniGameMode);
    // A valid 5-card bag always has one mode once and the other two twice (2/2/1).
    const counts = MINI_GAME_MODES
      .map((mode) => rawBag.filter((value) => value === mode).length)
      .sort((a, b) => a - b);
    if (valid && counts[0] === 1 && counts[1] === 2 && counts[2] === 2) {
      modeBag = [...(rawBag as MiniGameMode[])];
    }
  }
  return { points, modeBag };
}

/** Coerce arbitrary parsed data into a valid state, merging with defaults. */
export function normalizeProgress(raw: unknown): ProgressState {
  const fresh = createFreshProgress();
  if (typeof raw !== "object" || raw === null) return fresh;
  const r = raw as {
    islands?: Record<string, Record<string, unknown>>;
    islandGoals?: Record<string, unknown>;
    settings?: Partial<Settings>;
    stats?: { roundsCompleted?: unknown };
  };
  for (const island of ISLANDS) {
    const rawWords = r.islands?.[island.id];
    for (const word of ISLAND_WORDS[island.id]) {
      fresh.islands[island.id][word.id] = normalizeWordProgress(rawWords?.[word.id]);
    }
    fresh.islandGoals[island.id] = normalizeGoal(r.islandGoals?.[island.id], fresh.islandGoals[island.id]);
  }
  fresh.settings = {
    voiceVolume: clamp01(r.settings?.voiceVolume, fresh.settings.voiceVolume),
    sfxVolume: clamp01(r.settings?.sfxVolume, fresh.settings.sfxVolume),
    musicVolume: clamp01(r.settings?.musicVolume, fresh.settings.musicVolume),
    unlockAll: r.settings?.unlockAll === true,
  };
  fresh.stats.roundsCompleted = normalizeCount(r.stats?.roundsCompleted);
  return fresh;
}

export function wordProgress(state: ProgressState, wordId: string): WordProgress {
  const word = WORD_BY_ID[wordId];
  if (!word) return emptyWordProgress();
  return state.islands[word.islandId]?.[word.id] ?? emptyWordProgress();
}

export function metCount(state: ProgressState, islandId: IslandId): number {
  const words = state.islands[islandId];
  return ISLAND_WORDS[islandId].reduce((n, w) => n + (words?.[w.id]?.met ? 1 : 0), 0);
}

export function islandGoal(state: ProgressState, islandId: IslandId): IslandGoalProgress {
  const goal = state.islandGoals?.[islandId];
  if (goal) return goal;
  return { points: 0, modeBag: defaultModeBag(islandId) };
}

export function islandPoints(state: ProgressState, islandId: IslandId): number {
  return clampInt(islandGoal(state, islandId).points, 0, ISLAND_POINTS_NEEDED);
}

/** Barren islands (0 island points, desert stage 0) skip the empty island hub. */
export function isIslandBarren(points: number): boolean {
  return points <= 0;
}

export function islandComplete(state: ProgressState, islandId: IslandId): boolean {
  return islandPoints(state, islandId) >= ISLAND_POINTS_NEEDED;
}

/** All 8 word games on the island completed (every word awakened — earns the golden aura). */
export function allIslandWordsComplete(state: ProgressState, islandId: IslandId): boolean {
  return metCount(state, islandId) >= WORDS_PER_ISLAND;
}

export function isIslandUnlocked(state: ProgressState, islandId: IslandId): boolean {
  const island = ISLAND_BY_ID[islandId];
  if (island.index === 0 || state.settings.unlockAll) return true;
  const prev = ISLANDS[island.index - 1];
  if (!prev) return false;
  return islandPoints(state, prev.id) >= ISLAND_POINTS_NEEDED;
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

/**
 * One completed word challenge: always records summon/met on the word, but awards an
 * island point ONLY when this completion newly awakens an unmet word. That keeps
 * island points and distinct awakened words in sync (an already-met word never earns
 * another point even if its challenge had pointEarning set).
 */
export function completeWordChallenge(
  state: ProgressState,
  islandId: IslandId,
  wordId: string,
  opts: { hinted?: boolean; awardPoint?: boolean; now?: number } = {},
): ProgressState {
  const word = WORD_BY_ID[wordId];
  if (!word || word.islandId !== islandId) return state;
  const wasMet = wordProgress(state, wordId).met;
  let after = recordSummon(state, wordId, { hinted: opts.hinted, now: opts.now });
  if (opts.awardPoint !== false && !wasMet) after = awardIslandPoint(after, islandId);
  return after;
}

export function awardIslandPoint(state: ProgressState, islandId: IslandId): ProgressState {
  const goal = islandGoal(state, islandId);
  if (goal.points >= ISLAND_POINTS_NEEDED) return state;
  const nextGoal: IslandGoalProgress = { points: goal.points + 1, modeBag: [...goal.modeBag] };
  return {
    ...state,
    islandGoals: { ...state.islandGoals, [islandId]: nextGoal },
  };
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

export function migrateLegacyProgress(raw: unknown): ProgressState {
  const r = (typeof raw === "object" && raw !== null ? raw : {}) as {
    islands?: Record<string, Record<string, unknown>>;
    settings?: Partial<Settings>;
    stats?: { roundsCompleted?: unknown };
  };
  const islands: Record<string, Record<string, unknown>> = {};
  const islandGoals: Record<string, { points: number }> = {};
  for (const island of ISLANDS) {
    const words: Record<string, unknown> = { ...(r.islands?.[island.id] ?? {}) };
    // The original v1 curriculum used "mama" in Otthon before it became "anya".
    if (island.id === "otthon" && words.anya === undefined && words.mama !== undefined) {
      words.anya = words.mama;
    }
    islands[island.id] = words;
    // v1 unlocked the next island at 5 met words (UNLOCK_WORDS_NEEDED). Mapping
    // metCount 1:1 onto v2 points (capped at 5) keeps v1-unlocked islands unlocked.
    const metWords = ISLAND_WORDS[island.id].filter((w) => normalizeWordProgress(words[w.id]).met).length;
    islandGoals[island.id] = { points: Math.min(ISLAND_POINTS_NEEDED, metWords) };
  }
  return normalizeProgress({
    schemaVersion: PROGRESS_SCHEMA_VERSION,
    islands,
    islandGoals,
    settings: r.settings,
    stats: r.stats,
  });
}

function safeParseJson(raw: string): unknown {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
}

function backupRawProgress(storage: StorageLike, raw: string): void {
  try {
    if (storage.getItem(BACKUP_PROGRESS_KEY) === null) storage.setItem(BACKUP_PROGRESS_KEY, raw);
  } catch {
    /* best-effort backup; never blocks loading */
  }
}

function removeLegacyKey(storage: StorageLike): void {
  try {
    storage.removeItem(LEGACY_PROGRESS_KEY);
  } catch {
    /* non-fatal once a valid v2 save exists */
  }
}

/** True when localStorage accepts real writes (not merely getItem access). */
export function checkStorageWritable(storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    const probeKey = "szovarazs.write-probe";
    storage.setItem(probeKey, "1");
    storage.removeItem(probeKey);
    return true;
  } catch {
    return false;
  }
}

export function loadProgress(storage: StorageLike | null = defaultStorage()): ProgressState {
  if (!storage) return createFreshProgress();
  try {
    const v2raw = storage.getItem(PROGRESS_KEY);
    if (v2raw !== null) {
      const parsed = safeParseJson(v2raw);
      const version =
        parsed && typeof parsed === "object" ? (parsed as { schemaVersion?: unknown }).schemaVersion : undefined;
      if (version === PROGRESS_SCHEMA_VERSION) {
        // A valid v2 save already exists — legacy v1 can never be needed again.
        removeLegacyKey(storage);
        return normalizeProgress(parsed);
      }
      if (version === 1 && parsed && typeof parsed === "object") {
        // v1 payload stored inside the v2 key: migrate and persist into v2 slot.
        const migrated = migrateLegacyProgress(parsed);
        if (saveProgress(migrated, storage)) removeLegacyKey(storage);
        return migrated;
      }
      // Unknown newer schema or corrupt JSON: back up original bytes and leave
      // the original key untouched rather than destroying user data.
      backupRawProgress(storage, v2raw);
      return createFreshProgress();
    }

    const legacyRaw = storage.getItem(LEGACY_PROGRESS_KEY);
    if (legacyRaw !== null) {
      const parsed = safeParseJson(legacyRaw);
      if (parsed && typeof parsed === "object") {
        const migrated = migrateLegacyProgress(parsed);
        // Write v2 FIRST; remove the v1 key only after a verified successful write.
        if (saveProgress(migrated, storage)) removeLegacyKey(storage);
        return migrated;
      }
      backupRawProgress(storage, legacyRaw);
      return createFreshProgress();
    }

    return createFreshProgress();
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

// ── Review weighting ─────────────────────────────────────────────────────

function minutesSince(now: number, then: number | null): number {
  if (then === null) return 240; // never practiced -> stale
  return Math.max(0, (now - then) / 60000);
}

/**
 * Prioritise already-met words that have been hinted, barely practised, or
 * left unpractised for a while. Unmet words are always chosen before any
 * review word by the round builder, so this only affects review picks.
 */
export function reviewWeight(wp: WordProgress, now: number): number {
  let weight = 1;
  if (wp.hinted > 0) weight += 1.0;
  if (wp.summoned <= 1) weight += 1.0;
  if (wp.summoned >= 4 && wp.hinted === 0) weight -= 0.4;
  weight += Math.min(1.2, (minutesSince(now, wp.lastPracticedAt) / (24 * 60)) * 0.6);
  return Math.max(0.2, weight);
}

/** A completed island (5/5 points) that still has unawakened words / practice activities. */
export function hasRevisitActivities(state: ProgressState, islandId: IslandId): boolean {
  return islandComplete(state, islandId) && !allIslandWordsComplete(state, islandId);
}

/**
 * Pick the island to remind the child about on the map. Prefer the just-completed
 * island when given, otherwise the eligible island practiced most recently (then
 * island order as a stable tie-breaker).
 */
export function pickRevisitHintIsland(state: ProgressState, preferred?: IslandId | null): IslandId | null {
  if (preferred && hasRevisitActivities(state, preferred)) return preferred;
  let best: IslandId | null = null;
  let bestAt = Number.NEGATIVE_INFINITY;
  for (const island of ISLANDS) {
    if (!hasRevisitActivities(state, island.id)) continue;
    let latest = Number.NEGATIVE_INFINITY;
    for (const word of ISLAND_WORDS[island.id]) {
      const ts = state.islands[island.id]?.[word.id]?.lastPracticedAt;
      if (typeof ts === "number" && Number.isFinite(ts) && ts > latest) latest = ts;
    }
    if (best === null || latest > bestAt) {
      best = island.id;
      bestAt = latest;
    }
  }
  return best;
}

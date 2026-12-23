import { describe, expect, it } from "vitest";
import {
  KINCSKERESO_MIN_MET,
  MELYIK_MIN_MET,
  UNLOCK_WORDS_NEEDED,
} from "../src/data/islands.ts";
import { ISLAND_WORDS, WORD_BY_ID } from "../src/data/words.ts";
import {
  PROGRESS_KEY,
  buildRecognitionRound,
  buildVarazsszoRound,
  createFreshProgress,
  isActivityAvailable,
  isIslandUnlocked,
  loadProgress,
  memoryStorage,
  metCount,
  normalizeProgress,
  recordRecognition,
  recordSummon,
  resetProgress,
  reviewWeight,
  saveProgress,
  updateSettings,
  wordProgress,
  wordStatus,
} from "../src/logic/progress.ts";
import { createRng } from "../src/logic/rng.ts";

function summonFirst(state: ReturnType<typeof createFreshProgress>, islandId: "otthon" | "allatok", n: number, now = 1000) {
  let next = state;
  for (const word of ISLAND_WORDS[islandId].slice(0, n)) {
    next = recordSummon(next, word.id, { now: now + n });
  }
  return next;
}

describe("progress rules", () => {
  it("starts with only island 1 unlocked and all words unmet", () => {
    const state = createFreshProgress();
    expect(isIslandUnlocked(state, "otthon")).toBe(true);
    expect(isIslandUnlocked(state, "allatok")).toBe(false);
    expect(isIslandUnlocked(state, "ruhak")).toBe(false);
    expect(metCount(state, "otthon")).toBe(0);
    expect(isActivityAvailable(state, "otthon", "varazsszo")).toBe(true);
    expect(isActivityAvailable(state, "otthon", "melyik-szo")).toBe(false);
    expect(isActivityAvailable(state, "otthon", "kincskereso")).toBe(false);
  });

  it("unlocks recognition activities only once enough words are met on that island", () => {
    let state = createFreshProgress();
    state = recordSummon(state, "mama", { now: 1 });
    expect(isActivityAvailable(state, "otthon", "melyik-szo")).toBe(false);
    state = recordSummon(state, "apa", { now: 2 });
    expect(isActivityAvailable(state, "otthon", "melyik-szo")).toBe(true);
    expect(isActivityAvailable(state, "otthon", "kincskereso")).toBe(false);
    expect(MELYIK_MIN_MET).toBe(2);
    expect(KINCSKERESO_MIN_MET).toBe(3);
    state = recordSummon(state, "baba", { now: 3 });
    expect(isActivityAvailable(state, "otthon", "kincskereso")).toBe(true);
    // Other islands stay unaffected.
    expect(isActivityAvailable(state, "allatok", "melyik-szo")).toBe(false);
  });

  it("unlocks the next island at 5 of 8 summoned words, and unlockAll overrides everything", () => {
    expect(UNLOCK_WORDS_NEEDED).toBe(5);
    let state = createFreshProgress();
    state = summonFirst(state, "otthon", 4);
    expect(isIslandUnlocked(state, "allatok")).toBe(false);
    state = recordSummon(state, "hal", { now: 50 });
    expect(isIslandUnlocked(state, "allatok")).toBe(true);
    expect(isIslandUnlocked(state, "finomsagok")).toBe(false);
    state = updateSettings(state, { unlockAll: true });
    expect(isIslandUnlocked(state, "ruhak")).toBe(true);
  });

  it("tracks summon hints, recognition streaks and confidence status", () => {
    let state = createFreshProgress();
    state = recordSummon(state, "mama", { hinted: true, now: 10 });
    expect(state.islands.otthon["mama"]).toMatchObject({ met: true, summoned: 1, hinted: 1, lastPracticedAt: 10 });
    expect(wordStatus(wordProgress(state, "mama"))).toBe("hesitant");

    state = recordRecognition(state, "mama", { correct: false, now: 11 });
    expect(wordProgress(state, "mama")).toMatchObject({ recognitionWrong: 1, recognitionStreak: 0 });

    state = recordRecognition(state, "mama", { correct: true, usedHint: true, now: 12 });
    expect(wordProgress(state, "mama")).toMatchObject({
      recognitionCorrect: 1,
      recognitionStreak: 0,
      hinted: 2,
    });
    expect(wordStatus(wordProgress(state, "mama"))).toBe("hesitant");

    state = recordRecognition(state, "mama", { correct: true, now: 13 });
    expect(wordStatus(wordProgress(state, "mama"))).toBe("hesitant");
    state = recordRecognition(state, "mama", { correct: true, now: 14 });
    expect(wordStatus(wordProgress(state, "mama"))).toBe("confident");
    expect(wordProgress(state, "mama").recognitionStreak).toBe(2);

    // A wrong pick resets confidence.
    state = recordRecognition(state, "mama", { correct: false, now: 15 });
    expect(wordStatus(wordProgress(state, "mama"))).toBe("hesitant");
  });

  it("clamps settings, resets progress while keeping audio volumes", () => {
    let state = updateSettings(createFreshProgress(), {
      voiceVolume: 3,
      sfxVolume: -2,
      musicVolume: 0.25,
      unlockAll: true,
    });
    expect(state.settings).toEqual({ voiceVolume: 1, sfxVolume: 0, musicVolume: 0.25, unlockAll: true });
    state = summonFirst(state, "otthon", 3);
    const reset = resetProgress(state);
    expect(metCount(reset, "otthon")).toBe(0);
    expect(reset.settings).toEqual({ voiceVolume: 1, sfxVolume: 0, musicVolume: 0.25, unlockAll: false });
  });

  it("saves and loads with graceful recovery from corrupt or unavailable storage", () => {
    const storage = memoryStorage();
    let state = summonFirst(createFreshProgress(), "otthon", 3, 500);
    state = updateSettings(state, { musicVolume: 0.1 });
    expect(saveProgress(state, storage)).toBe(true);
    const loaded = loadProgress(storage);
    expect(loaded).toEqual(state);
    expect(storage.getItem(PROGRESS_KEY)).toContain('"schemaVersion":1');

    storage.setItem(PROGRESS_KEY, "{not valid json");
    expect(loadProgress(storage)).toEqual(createFreshProgress());

    const broken = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("quota");
      },
      removeItem: () => {},
    };
    expect(loadProgress(broken)).toEqual(createFreshProgress());
    expect(saveProgress(state, broken)).toBe(false);

    const merged = normalizeProgress({ islands: { otthon: { mama: { met: true, summoned: 2 } } }, settings: { voiceVolume: 0.5 } });
    expect(merged.islands.otthon["mama"]).toMatchObject({ met: true, summoned: 2, hinted: 0 });
    expect(merged.islands.otthon["apa"]?.met).toBe(false);
    expect(merged.settings.voiceVolume).toBe(0.5);
    expect(normalizeProgress(null)).toEqual(createFreshProgress());
  });
});

describe("round building & adaptive review", () => {
  it("introduces unseen Varázsszó words strictly in designed order", () => {
    const fresh = createFreshProgress();
    const round1 = buildVarazsszoRound(fresh, "otthon", { rng: createRng(1) });
    expect(round1.map((w) => w.id)).toEqual(["mama", "apa", "baba"]);

    let state = summonFirst(fresh, "otthon", 4);
    const round2 = buildVarazsszoRound(state, "otthon", { rng: createRng(2) });
    // 4 met words: next 3 unseen words come in designed order.
    expect(round2.map((w) => w.id)).toEqual(["hal", "kefe", "fog"]);

    state = summonFirst(fresh, "otthon", 5);
    const round3 = buildVarazsszoRound(state, "otthon", { rng: createRng(3) });
    expect(round3.map((w) => w.id)).toEqual(["kefe", "fog", "nap"]);

    // 7 met words: the single remaining unseen word first, then 2 review words.
    state = summonFirst(fresh, "otthon", 7);
    const round4 = buildVarazsszoRound(state, "otthon", { rng: createRng(5) });
    expect(round4[0]?.id).toBe("nap");
    expect(round4).toHaveLength(3);
    expect(new Set(round4.map((w) => w.id)).size).toBe(3);
    for (const w of round4.slice(1)) expect(state.islands.otthon[w.id]?.met).toBe(true);

    state = summonFirst(fresh, "otthon", 8);
    const reviewRound = buildVarazsszoRound(state, "otthon", { rng: createRng(4) });
    expect(reviewRound).toHaveLength(3);
    expect(new Set(reviewRound.map((w) => w.id)).size).toBe(3);
    for (const w of reviewRound) expect(state.islands.otthon[w.id]?.met).toBe(true);
  });

  it("recognition rounds draw only from already-met words on that island", () => {
    let state = summonFirst(createFreshProgress(), "otthon", 4);
    state = recordRecognition(state, "mama", { correct: false, now: 20 });
    for (let seed = 1; seed <= 25; seed += 1) {
      const round = buildRecognitionRound(state, "otthon", { rng: createRng(seed) });
      expect(round).toHaveLength(3);
      expect(new Set(round.map((w) => w.id)).size).toBe(3);
      for (const w of round) {
        expect(w.islandId).toBe("otthon");
        expect(state.islands.otthon[w.id]?.met).toBe(true);
      }
    }
    expect(buildRecognitionRound(createFreshProgress(), "otthon", { rng: createRng(1) })).toEqual([]);
  });

  it("ranks hesitant, mistaken and stale words above confident ones", () => {
    const now = 1_000_000_000;
    const met = { ...createFreshProgress().islands.otthon["mama"]!, met: true };
    const confident = {
      ...met,
      recognitionCorrect: 6,
      recognitionStreak: 4,
      lastPracticedAt: now - 60_000,
    };
    const hesitant = { ...met, recognitionWrong: 2, recognitionStreak: 0, lastPracticedAt: now - 60_000 };
    const stale = { ...confident, lastPracticedAt: now - 5 * 24 * 3600_000 };
    expect(reviewWeight(hesitant, now)).toBeGreaterThan(reviewWeight(confident, now));
    expect(reviewWeight(stale, now)).toBeGreaterThan(reviewWeight(confident, now));
    // A never-practised word is weighted higher than a fresh confident one.
    expect(reviewWeight(met, now)).toBeGreaterThan(reviewWeight(confident, now));
  });

  it("recognizes every word's island lookup safely", () => {
    expect(WORD_BY_ID["kutya"]?.islandId).toBe("jatekok");
    expect(wordProgress(createFreshProgress(), "kutya").met).toBe(false);
    expect(wordProgress(createFreshProgress(), "nonexistent").met).toBe(false);
  });
});

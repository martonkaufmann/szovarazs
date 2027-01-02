import {describe, expect, it, vi } from "vitest";
import { ISLANDS, ISLAND_POINTS_NEEDED, type IslandId } from "../src/data/islands.ts";
import { ISLAND_WORDS, WORD_BY_ID } from "../src/data/words.ts";
import {
  LEGACY_PROGRESS_KEY,
  BACKUP_PROGRESS_KEY,
  PROGRESS_KEY,
  allIslandWordsComplete,
  completeWordChallenge,
  awardIslandPoint,
  checkStorageWritable,
  completeRound,
  createFreshProgress,
  createModeBag,
  islandComplete,
  islandGoal,
  hasRevisitActivities,
  pickRevisitHintIsland,
  islandPoints,
  isIslandBarren,
  isIslandUnlocked,
  loadProgress,
  memoryStorage,
  metCount,
  normalizeProgress,
  recordSummon,
  resetProgress,
  reviewWeight,
  saveProgress,
  updateSettings,
  wordProgress,
} from "../src/logic/progress.ts";
import { gameState } from "../src/game/GameContext.ts";
import { createRng } from "../src/logic/rng.ts";

function summonFirst(state: ReturnType<typeof createFreshProgress>, islandId: IslandId, n: number, now = 1000) {
  let next = state;
  for (const word of ISLAND_WORDS[islandId].slice(0, n)) {
    next = recordSummon(next, word.id, { now: now + n });
  }
  return next;
}

function awardPoints(state: ReturnType<typeof createFreshProgress>, islandId: IslandId, n: number) {
  let next = state;
  for (let i = 0; i < n; i += 1) next = awardIslandPoint(next, islandId);
  return next;
}

describe("progress rules (v2)", () => {
  it("starts fresh at schema v2 with 0 points, valid mode bags and only island 1 unlocked", () => {
    const state = createFreshProgress();
    expect(state.schemaVersion).toBe(2);
    expect(PROGRESS_KEY).toBe("szovarazs.progress.v2");
    expect(ISLAND_POINTS_NEEDED).toBe(5);
    expect(isIslandUnlocked(state, "otthon")).toBe(true);
    for (const island of ISLANDS.slice(1)) expect(isIslandUnlocked(state, island.id)).toBe(false);
    expect(metCount(state, "otthon")).toBe(0);
    expect(islandPoints(state, "otthon")).toBe(0);
    for (const island of ISLANDS) {
      const bag = islandGoal(state, island.id).modeBag;
      expect(bag).toHaveLength(5);
      const counts = ["trace", "order", "match"].map((m) => bag.filter((v) => v === m).length).sort();
      expect(counts).toEqual([1, 2, 2]);
      expect(bag.every((m) => m === "trace" || m === "order" || m === "match")).toBe(true);
    }
    // Deterministic fresh defaults keep round-trip equality stable.
    expect(createFreshProgress()).toEqual(createFreshProgress());
  });

  it("treats 0-point islands as barren so map taps skip the empty hub", () => {
    expect(isIslandBarren(0)).toBe(true);
    expect(isIslandBarren(-1)).toBe(true);
    for (const p of [1, 2, 3, 4, 5]) expect(isIslandBarren(p)).toBe(false);
  });

  it("awards island points independently of met words; 5 points unlocks the next island", () => {
    let state = createFreshProgress();
    state = awardPoints(state, "otthon", 4);
    expect(islandPoints(state, "otthon")).toBe(4);
    expect(islandComplete(state, "otthon")).toBe(false);
    expect(isIslandUnlocked(state, "allatok")).toBe(false);
    state = awardIslandPoint(state, "otthon");
    expect(islandPoints(state, "otthon")).toBe(5);
    expect(islandComplete(state, "otthon")).toBe(true);
    expect(isIslandUnlocked(state, "allatok")).toBe(true);
    expect(isIslandUnlocked(state, "finomsagok")).toBe(false);
    // Points cap at 5 and extra awards do not overflow.
    state = awardIslandPoint(state, "otthon");
    expect(islandPoints(state, "otthon")).toBe(5);
    // unlockAll overrides every island.
    state = updateSettings(state, { unlockAll: true });
    for (const island of ISLANDS) expect(isIslandUnlocked(state, island.id)).toBe(true);
  });

  it("5 points can complete an island while only some words are awakened; met counts stay separate", () => {
    let state = createFreshProgress();
    state = awardPoints(state, "otthon", 5);
    state = summonFirst(state, "otthon", 5, 200);
    expect(islandComplete(state, "otthon")).toBe(true);
    expect(metCount(state, "otthon")).toBe(5);
    expect(metCount(state, "otthon")).toBeLessThan(8);
  });

  it("recordSummon awakens words, tracks hints/summoned and does not award points", () => {
    let state = createFreshProgress();
    state = recordSummon(state, "anya", { hinted: true, now: 10 });
    state = recordSummon(state, "anya", { now: 20 });
    expect(wordProgress(state, "anya")).toEqual({ met: true, summoned: 2, hinted: 1, lastPracticedAt: 20 });
    expect(islandPoints(state, "otthon")).toBe(0);
    expect(metCount(state, "otthon")).toBe(1);
    expect(islandComplete(state, "otthon")).toBe(false);
    state = completeRound(state);
    expect(state.stats.roundsCompleted).toBe(1);
  });

  it("clamps settings, caps points and resets words/points/stats while keeping audio volumes", () => {
    let state = updateSettings(createFreshProgress(), {
      voiceVolume: 3,
      sfxVolume: -2,
      musicVolume: 0.25,
      unlockAll: true,
    });
    expect(state.settings).toEqual({ voiceVolume: 1, sfxVolume: 0, musicVolume: 0.25, unlockAll: true });
    state = summonFirst(state, "otthon", 3);
    state = awardPoints(state, "otthon", 6);
    expect(islandPoints(state, "otthon")).toBe(5);
    state = completeRound(state);
    const reset = resetProgress(state);
    expect(metCount(reset, "otthon")).toBe(0);
    expect(islandPoints(reset, "otthon")).toBe(0);
    expect(reset.stats.roundsCompleted).toBe(0);
    expect(reset.settings).toEqual({ voiceVolume: 1, sfxVolume: 0, musicVolume: 0.25, unlockAll: false });
  });

  it("persists/loads schema v2 and removes legacy v1 only when a valid v2 save already exists", () => {
    const storage = memoryStorage();
    storage.setItem(LEGACY_PROGRESS_KEY, JSON.stringify({ schemaVersion: 1, islands: { otthon: { anya: { met: true } } } }));
    let state = summonFirst(createFreshProgress(), "otthon", 3, 500);
    state = awardPoints(state, "otthon", 2);
    state = updateSettings(state, { musicVolume: 0.1 });
    expect(saveProgress(state, storage)).toBe(true);
    const loaded = loadProgress(storage);
    expect(storage.getItem(LEGACY_PROGRESS_KEY)).toBeNull();
    expect(loaded).toEqual(state);
    expect(storage.getItem(PROGRESS_KEY)).toContain('"schemaVersion":2');

    // Corrupt JSON is backed up and original bytes left untouched (never destroyed).
    storage.setItem(PROGRESS_KEY, "{not valid json");
    expect(loadProgress(storage)).toEqual(createFreshProgress());
    expect(storage.getItem(BACKUP_PROGRESS_KEY)).toBe("{not valid json");
    expect(storage.getItem(PROGRESS_KEY)).toBe("{not valid json");

    // Unknown future schema version is backed up, original key untouched.
    const future = JSON.stringify({ schemaVersion: 99, custom: [1, 2, 3] });
    storage.setItem(PROGRESS_KEY, future);
    expect(loadProgress(storage)).toEqual(createFreshProgress());
    expect(storage.getItem(PROGRESS_KEY)).toBe(future);
    expect(storage.getItem(BACKUP_PROGRESS_KEY)).toBe("{not valid json"); // first backup preserved, not clobbered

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
    expect(checkStorageWritable(broken)).toBe(false);
    expect(checkStorageWritable(storage)).toBe(true);

    const merged = normalizeProgress({
      schemaVersion: 2,
      islands: { otthon: { anya: { met: true, summoned: 2 } } },
      islandGoals: { otthon: { points: 99, modeBag: ["trace", "order", "match", "trace", "order"] } },
      settings: { voiceVolume: 0.5 },
    });
    expect(merged.islands.otthon["anya"]).toMatchObject({ met: true, summoned: 2, hinted: 0 });
    expect(merged.islands.otthon["apa"]?.met).toBe(false);
    expect(merged.islandGoals.otthon.points).toBe(5);
    expect(merged.islandGoals.otthon.modeBag).toEqual(["trace", "order", "match", "trace", "order"]);
    expect(merged.settings.voiceVolume).toBe(0.5);
    expect(normalizeProgress(null)).toEqual(createFreshProgress());

    // Invalid mode bags fall back to a valid deterministic bag.
    const badBag = normalizeProgress({ islandGoals: { otthon: { points: 2, modeBag: ["trace", "trace", "trace", "trace", "order"] } } });
    const bag = badBag.islandGoals.otthon.modeBag;
    expect(bag).toHaveLength(5);
    expect(new Set(bag)).toEqual(new Set(["trace", "order", "match"]));
    // Unknown modes and wrong-length bags also fall back.
    for (const modeBag of [
      ["trace", "order", "melyik", "trace", "order"],
      ["trace", "order", "match", "trace"],
      ["match", "match", "match", "match", "match"],
    ]) {
      const fallback = normalizeProgress({ islandGoals: { otthon: { points: 2, modeBag } } }).islandGoals.otthon.modeBag;
      expect(fallback).toHaveLength(5);
      expect(new Set(fallback)).toEqual(new Set(["trace", "order", "match"]));
    }
  });

  it("migrates legacy two-mode bags to a valid three-mode bag without losing points or awakened words", () => {
    const state = normalizeProgress({
      schemaVersion: 2,
      islands: { otthon: { anya: { met: true, summoned: 2, hinted: 1 } } },
      islandGoals: { otthon: { points: 3, modeBag: ["trace", "order", "trace", "order", "trace"] } },
      settings: { musicVolume: 0.2 },
      stats: { roundsCompleted: 4 },
    });
    expect(state.islands.otthon["anya"]).toMatchObject({ met: true, summoned: 2, hinted: 1 });
    expect(state.islandGoals.otthon.points).toBe(3);
    expect(state.islandGoals.otthon.modeBag).toHaveLength(5);
    expect(new Set(state.islandGoals.otthon.modeBag)).toEqual(new Set(["trace", "order", "match"]));
    expect(state.settings.musicVolume).toBe(0.2);
    expect(state.stats.roundsCompleted).toBe(4);

    // Same behavior through a real saved v2 payload.
    const storage = memoryStorage();
    storage.setItem(
      PROGRESS_KEY,
      JSON.stringify({
        schemaVersion: 2,
        islands: { otthon: { anya: { met: true, summoned: 1 } } },
        islandGoals: { otthon: { points: 4, modeBag: ["trace", "order", "trace", "order", "trace"] } },
        settings: {},
        stats: { roundsCompleted: 1 },
      }),
    );
    const loaded = loadProgress(storage);
    expect(loaded.islands.otthon["anya"]?.met).toBe(true);
    expect(loaded.islandGoals.otthon.points).toBe(4);
    expect(new Set(loaded.islandGoals.otthon.modeBag)).toEqual(new Set(["trace", "order", "match"]));
  });

  it("unlocks Iskola and the four continent animal islands sequentially after Ruhák", () => {
    let state = createFreshProgress();
    state = updateSettings(state, { unlockAll: false });
    const chain: IslandId[] = ["otthon", "allatok", "finomsagok", "termeszet", "jatekok", "ruhak", "iskola", "afrika", "damerika", "azsia", "ausztralia"];
    expect(ISLANDS.map((i) => i.id)).toEqual(chain);
    // Award points through Ruhák (indices 0..5) -> unlocks Iskola only, Afrika still sleeping.
    for (const id of chain.slice(0, 6)) {
      state = awardPoints(state, id, 5);
    }
    expect(isIslandUnlocked(state, "iskola")).toBe(true);
    expect(isIslandUnlocked(state, "afrika")).toBe(false);
    const afterCore: IslandId[] = ["iskola", "afrika", "damerika", "azsia", "ausztralia"];
    for (let i = 0; i < afterCore.length; i += 1) {
      const id = afterCore[i]!;
      expect(isIslandUnlocked(state, id)).toBe(true);
      const next = afterCore[i + 1];
      if (next) expect(isIslandUnlocked(state, next)).toBe(false);
      state = awardPoints(state, id, 5);
      if (next) expect(isIslandUnlocked(state, next)).toBe(true);
    }
  });

  it("loads an older 6-island v2 save and fills the new continent islands with fresh defaults", () => {
    const storage = memoryStorage();
    storage.setItem(
      PROGRESS_KEY,
      JSON.stringify({
        schemaVersion: 2,
        islands: {
          otthon: { anya: { met: true, summoned: 2, hinted: 1, lastPracticedAt: 5 } },
          ruhak: { cipo: { met: true, summoned: 1, hinted: 0, lastPracticedAt: 7 } },
        },
        islandGoals: {
          otthon: { points: 5, modeBag: ["trace", "order", "trace", "order", "match"] },
          ruhak: { points: 4, modeBag: ["match", "trace", "order", "trace", "order"] },
        },
        settings: { voiceVolume: 0.8, sfxVolume: 0.6, musicVolume: 0.3, unlockAll: false },
        stats: { roundsCompleted: 3 },
      }),
    );
    const loaded = loadProgress(storage);
    expect(loaded.islands.otthon["anya"]).toMatchObject({ met: true, summoned: 2, hinted: 1 });
    expect(loaded.islandGoals.ruhak.points).toBe(4);
    expect(loaded.stats.roundsCompleted).toBe(3);
    expect(isIslandUnlocked(loaded, "iskola")).toBe(false);
    expect(isIslandUnlocked(loaded, "afrika")).toBe(false);
    expect(loaded.islandGoals.iskola.points).toBe(0);
    for (const id of ["afrika", "damerika", "azsia", "ausztralia"] as const) {
      expect(ISLAND_WORDS[id]).toHaveLength(8);
      for (const w of ISLAND_WORDS[id]) expect(loaded.islands[id][w.id]).toEqual({ met: false, summoned: 0, hinted: 0, lastPracticedAt: null });
      expect(loaded.islandGoals[id]).toMatchObject({ points: 0 });
      expect(loaded.islandGoals[id].modeBag).toHaveLength(5);
    }
  });
});

describe("points and awakened words consistency (root-cause guard)", () => {
  it("completeWordChallenge awards a point ONLY when it newly awakens an unmet word, never for an already-met word", () => {
    let s = createFreshProgress();
    s = completeWordChallenge(s, "otthon", "anya", { now: 100, awardPoint: true });
    expect(islandPoints(s, "otthon")).toBe(1);
    expect(wordProgress(s, "anya").met).toBe(true);

    // Re-completing an already-awakened word still increments summoned but NEVER adds a point.
    s = completeWordChallenge(s, "otthon", "anya", { now: 200, awardPoint: true });
    expect(islandPoints(s, "otthon")).toBe(1);
    expect(wordProgress(s, "anya").summoned).toBe(2);

    // Default awardPoint (undefined) also only awards on first awakening.
    s = completeWordChallenge(s, "otthon", "apa", { now: 300 });
    expect(islandPoints(s, "otthon")).toBe(2);
    expect(wordProgress(s, "apa").met).toBe(true);

    // Practice pointEarning false never awards even for new words.
    s = completeWordChallenge(s, "otthon", "baba", { now: 400, awardPoint: false });
    expect(islandPoints(s, "otthon")).toBe(2);
    expect(wordProgress(s, "baba").met).toBe(true);
  });

  it("renamed ara → papagáj without a save shim: old word progress is dropped while island points stay", () => {
    const prev = {
      schemaVersion: 2,
      islands: {
        damerika: {
          ara: { met: true, summoned: 3, hinted: 1, lastPracticedAt: 123 },
          lajhar: { met: true, summoned: 2, hinted: 0, lastPracticedAt: 456 },
        },
      },
      islandGoals: { damerika: { points: 4, modeBag: ["order", "trace", "match", "order", "trace"] } },
      settings: {},
      stats: { roundsCompleted: 1 },
    };
    const next = normalizeProgress(prev);
    expect(wordProgress(next, "papagaj")).toMatchObject({ met: false, summoned: 0 });
    expect(wordProgress(next, "lajhar")).toMatchObject({ met: true, summoned: 2, lastPracticedAt: 456 });
    expect(islandPoints(next, "damerika")).toBe(4);
  });

  it("renamed csuszka → csuszda (csúszda): new id, syllables and text", () => {
    expect(WORD_BY_ID["csuszda"]).toBeDefined();
    expect(WORD_BY_ID["csuszda"]!.text).toBe("csúszda");
    expect(WORD_BY_ID["csuszda"]!.syllables).toEqual(["csúsz", "da"]);
    expect(WORD_BY_ID["csuszda"]!.graphemes).toEqual(["cs", "ú", "sz", "d", "a"]);
    expect(WORD_BY_ID["csuszka"]).toBeUndefined();
    expect(WORD_BY_ID["csuszda"]!.phrase.toLowerCase()).toContain("csúszda");
  });
});


describe("all 8 island word games completed rule", () => {
  it("is true only when all 8 words are awakened (metCount === 8), distinct from the 5-point island unlock goal", () => {
    let s = createFreshProgress();
    s = awardPoints(s, "otthon", ISLAND_POINTS_NEEDED);
    expect(islandComplete(s, "otthon")).toBe(true);
    expect(allIslandWordsComplete(s, "otthon")).toBe(false); // 5 points unlocks next island, still 5/8 words

    s = summonFirst(s, "otthon", 7);
    expect(metCount(s, "otthon")).toBe(7);
    expect(allIslandWordsComplete(s, "otthon")).toBe(false); // 7/8 is not done yet

    s = summonFirst(s, "otthon", 8);
    expect(metCount(s, "otthon")).toBe(8);
    expect(allIslandWordsComplete(s, "otthon")).toBe(true);
    expect(allIslandWordsComplete(s, "allatok")).toBe(false); // per island
  });
});

describe("review weighting & mode bags", () => {
  it("prioritizes hinted, barely practised and stale met words above fresh confident ones", () => {
    const now = 1_000_000_000;
    const base = { met: true, summoned: 4, hinted: 0, lastPracticedAt: now - 60_000 };
    const fresh = { ...base };
    const hinted = { ...base, hinted: 2 };
    const stale = { ...base, lastPracticedAt: now - 5 * 24 * 3600_000 };
    const rarely = { ...base, summoned: 1 };
    expect(reviewWeight(hinted, now)).toBeGreaterThan(reviewWeight(fresh, now));
    expect(reviewWeight(stale, now)).toBeGreaterThan(reviewWeight(fresh, now));
    expect(reviewWeight(rarely, now)).toBeGreaterThan(reviewWeight(fresh, now));
    expect(reviewWeight({ ...base, lastPracticedAt: null }, now)).toBeGreaterThan(reviewWeight(fresh, now));
  });

  it("creates shuffled 5-card mode bags with a 2/2/1 split covering all three modes", () => {
    const singletonModes = new Set<string>();
    for (let seed = 1; seed <= 60; seed += 1) {
      const bag = createModeBag(createRng(seed));
      expect(bag).toHaveLength(5);
      const counts = ["trace", "order", "match"].map((m) => bag.filter((v) => v === m).length);
      expect([...counts].sort()).toEqual([1, 2, 2]);
      expect(counts.filter((n) => n === 1)).toHaveLength(1);
      singletonModes.add(bag.find((m) => counts[["trace", "order", "match"].indexOf(m)] === 1)!);
    }
    // Any of the three modes can be the singleton across shuffled bags.
    expect(singletonModes).toEqual(new Set(["trace", "order", "match"]));
  });
});

describe("persistence migration and failure safety", () => {
  it("migrates v1 legacy progress into v2 preserving words, mama→anya alias, settings and island unlocks", () => {
    const storage = memoryStorage();
    const legacy = {
      schemaVersion: 1,
      islands: {
        otthon: {
          mama: { met: true, summoned: 2, hinted: 1, lastPracticedAt: 12345 },
          ...Object.fromEntries(ISLAND_WORDS.otthon.slice(1, 5).map((w) => [w.id, { met: true }])),
        },
      },
      settings: { voiceVolume: 0.6, sfxVolume: 0.5, musicVolume: 0.2, unlockAll: false },
      stats: { roundsCompleted: 7 },
    };
    storage.setItem(LEGACY_PROGRESS_KEY, JSON.stringify(legacy));

    const loaded = loadProgress(storage);
    expect(loaded.schemaVersion).toBe(2);
    // mama's progress lands on anya
    expect(loaded.islands.otthon.anya!.met).toBe(true);
    expect(loaded.islands.otthon.anya!.summoned).toBe(2);
    expect(loaded.islands.otthon.anya!.hinted).toBe(1);
    expect(loaded.islands.otthon.anya!.lastPracticedAt).toBe(12345);
    expect(metCount(loaded, "otthon")).toBe(5);
    // 5 met words in v1 unlocked next island -> 5 points keeps it unlocked in v2
    expect(islandPoints(loaded, "otthon")).toBe(5);
    expect(isIslandUnlocked(loaded, "allatok")).toBe(true);
    expect(isIslandUnlocked(loaded, "finomsagok")).toBe(false);
    expect(loaded.settings.musicVolume).toBe(0.2);
    expect(loaded.settings.voiceVolume).toBe(0.6);
    expect(loaded.stats.roundsCompleted).toBe(7);
    for (const island of ISLANDS) {
      expect(loaded.islandGoals[island.id].modeBag).toHaveLength(5);
    }

    // v2 was persisted and legacy key removed ONLY after verified write succeeded.
    expect(JSON.parse(storage.getItem(PROGRESS_KEY)!).schemaVersion).toBe(2);
    expect(storage.getItem(LEGACY_PROGRESS_KEY)).toBeNull();

    // Round-trip reload from v2 matches migrated state exactly.
    expect(loadProgress(storage)).toEqual(loaded);
  });

  it("retains legacy v1 key when writing the migrated v2 save fails", () => {
    const map = new Map<string, string>([[LEGACY_PROGRESS_KEY, JSON.stringify({ schemaVersion: 1, islands: { otthon: { apa: { met: true } } } })]]);
    const quotaFull = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (k === PROGRESS_KEY) throw new Error("quota exceeded");
        map.set(k, v);
      },
      removeItem: (k: string) => {
        map.delete(k);
      },
    };
    const loaded = loadProgress(quotaFull);
    expect(loaded.islands.otthon.apa!.met).toBe(true); // session still gets migrated progress
    expect(quotaFull.getItem(LEGACY_PROGRESS_KEY)).not.toBeNull(); // v1 NOT deleted on failed write
    expect(quotaFull.getItem(PROGRESS_KEY)).toBeNull();
  });

  it("migrates a schemaVersion:1 payload found in the v2 slot and persists migrated v2", () => {
    const storage = memoryStorage();
    storage.setItem(PROGRESS_KEY, JSON.stringify({ schemaVersion: 1, islands: { otthon: { baba: { met: true, summoned: 3 } } }, settings: { sfxVolume: 0.1 } }));
    const loaded = loadProgress(storage);
    expect(loaded.schemaVersion).toBe(2);
    expect(loaded.islands.otthon.baba!.met).toBe(true);
    expect(loaded.settings.sfxVolume).toBe(0.1);
    expect(JSON.parse(storage.getItem(PROGRESS_KEY)!).schemaVersion).toBe(2);
  });
  it("GameContext exposes save failure to listeners and self-heals accumulated progress on recovery", () => {
    const backing = new Map<string, string>();
    let failWrites = false;
    const fakeStorage = {
      getItem: (k: string) => backing.get(k) ?? null,
      setItem: (k: string, v: string) => {
        if (failWrites) throw new Error("quota");
        backing.set(k, v);
      },
      removeItem: (k: string) => {
        backing.delete(k);
      },
    };
    vi.stubGlobal("localStorage", fakeStorage);
    const events: boolean[] = [];
    const unsub = gameState.onStorageStatusChange((failed) => events.push(failed));
    try {
      gameState.init();
      expect(gameState.storageSaveFailed).toBe(false);

      // Enabling unlock-all clears any pending new-island celebration marker.
      gameState.recentlyUnlocked = "allatok";
      gameState.updateSettings({ unlockAll: true });
      expect(gameState.recentlyUnlocked).toBeNull();
      gameState.updateSettings({ unlockAll: false });

      failWrites = true;
      gameState.updateSettings({ musicVolume: 0.33 });
      expect(gameState.storageSaveFailed).toBe(true);
      expect(events).toEqual([true]);

      // While failing, further progress accumulates in memory.
      gameState.completeChallenge("otthon", "anya", { awardPoint: true });
      expect(gameState.storageSaveFailed).toBe(true);
      expect(events).toEqual([true]); // no duplicate spam

      failWrites = false;
      gameState.updateSettings({ sfxVolume: 0.44 });
      expect(gameState.storageSaveFailed).toBe(false);
      expect(events).toEqual([true, false]);

      // Saved snapshot contains EVERYTHING earned while failing.
      const persisted = JSON.parse(backing.get(PROGRESS_KEY)!);
      expect(persisted.settings.musicVolume).toBe(0.33);
      expect(persisted.settings.sfxVolume).toBe(0.44);
      expect(persisted.islands.otthon.anya.met).toBe(true);
    } finally {
      unsub();
      vi.unstubAllGlobals();
    }
  });
});

describe("progress normalization and challenge validation hardening", () => {
  it("rejects 3/1/1 mode bags and falls back to a valid 2/2/1 bag while keeping points", () => {
    const normalized = normalizeProgress({
      islandGoals: { otthon: { points: 2, modeBag: ["trace", "trace", "trace", "order", "match"] } },
    });
    const goal = normalized.islandGoals.otthon;
    expect(goal.points).toBe(2);
    expect(goal.modeBag).toEqual(createFreshProgress().islandGoals.otthon.modeBag);
    const counts = ["trace", "order", "match"].map((m) => goal.modeBag.filter((v) => v === m).length).sort();
    expect(counts).toEqual([1, 2, 2]);
  });

  it("normalizes non-finite and overflowing saved counters to finite bounded values", () => {
    const normalized = normalizeProgress({
      islands: { otthon: { anya: { met: true, summoned: Infinity, hinted: -Infinity } } },
      islandGoals: { otthon: { points: Infinity } },
      stats: { roundsCompleted: Number.POSITIVE_INFINITY },
    });
    const wp = normalized.islands.otthon.anya;
    expect(wp).toEqual({ met: true, summoned: 0, hinted: 0, lastPracticedAt: null });
    expect(normalized.islandGoals.otthon.points).toBe(0);
    expect(normalized.stats.roundsCompleted).toBe(0);

    const huge = normalizeProgress({
      islands: { otthon: { anya: { summoned: 1e300 } } },
      stats: { roundsCompleted: 1e300 },
    });
    expect(Number.isFinite(huge.islands.otthon.anya?.summoned)).toBe(true);
    expect(Number.isFinite(huge.stats.roundsCompleted)).toBe(true);
  });

  it("does not award island points for unknown words or words from another island", () => {
    const state = createFreshProgress();
    expect(completeWordChallenge(state, "otthon", "nincs_ilyen_szo", { awardPoint: true })).toEqual(state);

    const foreignId = ISLAND_WORDS.allatok[0]!.id;
    const after = completeWordChallenge(state, "otthon", foreignId, { awardPoint: true });
    expect(after).toEqual(state);
    expect(islandPoints(after, "otthon")).toBe(0);
    expect(wordProgress(after, foreignId).met).toBe(false);
  });
});


describe("completed-island revisit hint helpers", () => {
  it("marks only 5/5 islands with unawakened words left as revisit candidates", () => {
    let state = awardPoints(createFreshProgress(), "otthon", 5);
    expect(hasRevisitActivities(state, "otthon")).toBe(true);
    state = summonFirst(state, "otthon", 8, 100);
    expect(hasRevisitActivities(state, "otthon")).toBe(false);

    let partial = state;
    partial = awardPoints(createFreshProgress(), "otthon", 4);
    partial = summonFirst(partial, "otthon", 4, 100);
    expect(hasRevisitActivities(partial, "otthon")).toBe(false);
  });

  it("prefers the just-completed island, then the most recently practiced eligible island", () => {
    let state = createFreshProgress();
    state.settings.unlockAll = true;
    state = awardPoints(state, "otthon", 5);
    state = awardPoints(state, "allatok", 5);
    state = summonFirst(state, "otthon", 5, 2000);
    state = summonFirst(state, "allatok", 5, 4000);

    expect(pickRevisitHintIsland(state, "otthon")).toBe("otthon");
    expect(pickRevisitHintIsland(state, "allatok")).toBe("allatok");
    expect(pickRevisitHintIsland(state, "finomsagok")).toBe("allatok");

    state = summonFirst(state, "otthon", 8, 8000);
    expect(pickRevisitHintIsland(state, "otthon")).toBe("allatok");
    state = summonFirst(state, "allatok", 8, 9000);
    expect(pickRevisitHintIsland(state)).toBeNull();
  });
});

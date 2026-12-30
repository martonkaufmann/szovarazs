import { describe, expect, it } from "vitest";
import { ISLAND_POINTS_NEEDED, ISLANDS, type IslandId } from "../src/data/islands.ts";
import { ALL_GRAPHEMES, ISLAND_WORDS } from "../src/data/words.ts";
import {
  awardIslandPoint,
  createFreshProgress,
  islandGoal,
  islandPoints,
  recordSummon,
  type ProgressState,
} from "../src/logic/progress.ts";
import { createRng } from "../src/logic/rng.ts";
import {
  buildIslandGameRound,
  hasNextIsland,
  makeMatchChoices,
  makeScrambledTiles,
  ROUND_MAX_CHALLENGES,
  tileSequenceMatches,
} from "../src/logic/unifiedGame.ts";

function completeWord(state: ProgressState, islandId: IslandId, wordId: string, now: number): ProgressState {
  const after = recordSummon(state, wordId, { now });
  return awardIslandPoint(after, islandId);
}

describe("unified island game round plans", () => {
  it("fresh island round: 3 unmet words in curriculum order, modes from bag[0..2], 3 points remaining", () => {
    const state = createFreshProgress();
    const plan = buildIslandGameRound(state, "otthon", { rng: createRng(1), now: 1000 });
    expect(plan.startPoints).toBe(0);
    expect(plan.practice).toBe(false);
    expect(plan.pointsRemaining).toBe(3);
    expect(plan.targetPoints).toBe(ISLAND_POINTS_NEEDED);
    expect(plan.challenges.map((c) => c.word.id)).toEqual(["anya", "apa", "baba"]);
    expect(plan.challenges.every((c) => c.pointEarning)).toBe(true);
    const bag = islandGoal(state, "otthon").modeBag;
    expect(plan.challenges.map((c) => c.mode)).toEqual(bag.slice(0, 3));
    expect(plan.challenges.map((c) => c.word.id)).toHaveLength(ROUND_MAX_CHALLENGES);
  });

  it("caps the round to the remaining points and finishes all 5 bag cards before unlocking", () => {
    let state = createFreshProgress();
    const bag = islandGoal(state, "otthon").modeBag;
    // Earn 3 points through the first round, awakening 3 distinct words.
    const plan1 = buildIslandGameRound(state, "otthon", { rng: createRng(1), now: 1000 });
    for (let i = 0; i < plan1.challenges.length; i += 1) {
      state = completeWord(state, "otthon", plan1.challenges[i]!.word.id, 1000 + i);
    }
    expect(islandPoints(state, "otthon")).toBe(3);
    expect(ISLAND_POINTS_NEEDED).toBe(5);
    // Remaining 2 points -> a 2-challenge round using bag[3] and bag[4].
    const plan2 = buildIslandGameRound(state, "otthon", { rng: createRng(2), now: 2000 });
    expect(plan2.startPoints).toBe(3);
    expect(plan2.pointsRemaining).toBe(2);
    expect(plan2.challenges).toHaveLength(2);
    expect(plan2.challenges.map((c) => c.mode)).toEqual(bag.slice(3, 5));
    // All five bag cards were used across the 5 points and include all three modes.
    const allModes = [...plan1.challenges.map((c) => c.mode), ...plan2.challenges.map((c) => c.mode)];
    expect(allModes).toEqual(bag);
    expect(new Set(allModes).size).toBe(3);
    expect(allModes.sort()).toEqual(["match", "order", "order", "trace", "trace"]);
    // Unmet words continue in curriculum order.
    expect(plan2.challenges.map((c) => c.word.id)).toEqual(["cica", "hal"]);
    for (const c of plan2.challenges) state = completeWord(state, "otthon", c.word.id, 3000);
    expect(islandPoints(state, "otthon")).toBe(5);
    expect(islandGoal(state, "otthon").modeBag).toEqual(bag);
    // First 5 points on a fresh island awakened 5 distinct new words.
    expect(ISLAND_WORDS.otthon.filter((w) => state.islands.otthon[w.id]?.met).map((w) => w.id)).toEqual([
      "anya",
      "apa",
      "baba",
      "cica",
      "hal",
    ]);
  });

  it("a 4-point island gets a single-challenge round using the last bag card", () => {
    let state = createFreshProgress();
    for (let i = 0; i < 4; i += 1) {
      state = completeWord(state, "otthon", ISLAND_WORDS.otthon[i]!.id, 100 + i);
    }
    const plan = buildIslandGameRound(state, "otthon", { rng: createRng(8), now: 500 });
    expect(plan.challenges).toHaveLength(1);
    expect(plan.challenges[0]!.word.id).toBe(ISLAND_WORDS.otthon[4]!.id);
    expect(plan.challenges[0]!.mode).toBe(islandGoal(state, "otthon").modeBag[4]);
    expect(plan.challenges[0]!.pointEarning).toBe(true);
  });

  it("practice rounds at 5 points: 3 challenges, random modes, unmet words still introduced first", () => {
    let state = createFreshProgress();
    for (let i = 0; i < 5; i += 1) state = completeWord(state, "otthon", ISLAND_WORDS.otthon[i]!.id, 100 + i);
    expect(islandPoints(state, "otthon")).toBe(5);
    const seenModes = new Set<string>();
    for (let seed = 1; seed <= 20; seed += 1) {
      const plan = buildIslandGameRound(state, "otthon", { rng: createRng(seed), now: 1000 });
      expect(plan.practice).toBe(true);
      expect(plan.pointsRemaining).toBe(0);
      expect(plan.challenges).toHaveLength(3);
      expect(plan.challenges.every((c) => c.pointEarning === false)).toBe(true);
      expect(plan.challenges.map((c) => c.word.id)).toEqual(["fogkefe", "fog", "nap"]);
      for (const c of plan.challenges) seenModes.add(c.mode);
    }
    expect([...seenModes].sort()).toEqual(["match", "order", "trace"]);

    // Once all 8 are met, practice rounds draw distinct met review words.
    for (let i = 5; i < 8; i += 1) state = recordSummon(state, ISLAND_WORDS.otthon[i]!.id, { now: 500 + i });
    for (let seed = 1; seed <= 20; seed += 1) {
      const plan = buildIslandGameRound(state, "otthon", { rng: createRng(seed), now: 1000 });
      expect(plan.challenges).toHaveLength(3);
      expect(new Set(plan.challenges.map((c) => c.word.id)).size).toBe(3);
      for (const c of plan.challenges) expect(state.islands.otthon[c.word.id]?.met).toBe(true);
    }
  });

  it("never repeats a word inside a round when filling with review words", () => {
    let state = createFreshProgress();
    for (let i = 0; i < 7; i += 1) state = completeWord(state, "otthon", ISLAND_WORDS.otthon[i]!.id, 100 + i);
    state = awardIslandPoint(state, "otthon");
    const plan = buildIslandGameRound(state, "otthon", { rng: createRng(3), now: 1000 });
    expect(plan.practice).toBe(true);
    expect(plan.challenges[0]!.word.id).toBe("nap");
    expect(new Set(plan.challenges.map((c) => c.word.id)).size).toBe(3);
    for (const c of plan.challenges.slice(1)) expect(state.islands.otthon[c.word.id]?.met).toBe(true);
  });

  it("never marks pointEarning true for an already-met review word even when startPoints < 5", () => {
    // 6 met words but 0 points (diverged/seeded state) -> round includes review words alongside unseen.
    let state = createFreshProgress();
    for (let i = 0; i < 6; i += 1) state = recordSummon(state, ISLAND_WORDS.otthon[i]!.id, { now: 100 + i });
    const plan = buildIslandGameRound(state, "otthon", { rng: createRng(5), now: 2000 });
    expect(plan.practice).toBe(false);
    expect(plan.startPoints).toBe(0);
    for (const c of plan.challenges) {
      const wasMet = state.islands.otthon[c.word.id]!.met;
      if (wasMet) expect(c.pointEarning).toBe(false);
      else expect(c.pointEarning).toBe(true);
    }
  });

  it("has next island helpers for chaining", () => {
    expect(hasNextIsland("otthon")).toBe(true);
    expect(hasNextIsland(ISLANDS[ISLANDS.length - 1]!.id)).toBe(false);
  });
});

describe("word-to-picture match choices", () => {
  it("returns the target plus two distinct same-island distractors for every word on a fresh island", () => {
    for (const island of ISLANDS) {
      const pool = ISLAND_WORDS[island.id];
      for (const target of pool) {
        for (let seed = 1; seed <= 20; seed += 1) {
          const choices = makeMatchChoices(target, pool, createRng(seed * 17 + island.index));
          expect(choices).toHaveLength(3);
          expect(new Set(choices.map((c) => c.id)).size).toBe(3);
          expect(choices.filter((c) => c.id === target.id)).toHaveLength(1);
          const distractorIds = choices.filter((c) => c.id !== target.id).map((c) => c.id);
          const allowed = pool.filter((w) => w.id !== target.id).map((w) => w.id);
          for (const id of distractorIds) expect(allowed).toContain(id);
          for (const c of choices) expect(c.islandId).toBe(island.id);
        }
      }
    }
  });

  it("shuffles the target into all three positions and is deterministic for a seed", () => {
    const pool = ISLAND_WORDS.otthon;
    const target = pool[0]!;
    const positions = new Set<number>();
    for (let seed = 1; seed <= 40; seed += 1) {
      const a = makeMatchChoices(target, pool, createRng(seed));
      const b = makeMatchChoices(target, pool, createRng(seed));
      expect(a.map((w) => w.id)).toEqual(b.map((w) => w.id));
      positions.add(a.findIndex((w) => w.id === target.id));
    }
    expect([...positions].sort()).toEqual([0, 1, 2]);
  });

  it("ignores other islands' words even when given a mixed pool", () => {
    const target = ISLAND_WORDS.otthon[0]!;
    for (let seed = 1; seed <= 30; seed += 1) {
      const choices = makeMatchChoices(target, ISLANDS.flatMap((i) => ISLAND_WORDS[i.id]), createRng(seed));
      expect(choices).toHaveLength(3);
      expect(choices.map((c) => c.id)).toContain(target.id);
      for (const c of choices) expect(c.islandId).toBe("otthon");
    }
  });
});

describe("letter-ordering scrambled tiles", () => {
  it("covers every v1 grapheme and never starts already solved (by grapheme values)", () => {
    for (const island of ISLANDS) {
      for (const word of ISLAND_WORDS[island.id]) {
        for (const g of word.graphemes) expect(ALL_GRAPHEMES).toContain(g);
        const distinct = new Set(word.graphemes).size > 1;
        for (let seed = 1; seed <= 20; seed += 1) {
          const tiles = makeScrambledTiles(word.graphemes, createRng(seed * 31 + island.index));
          expect(tiles).toHaveLength(word.graphemes.length);
          expect(new Set(tiles.map((t) => t.id)).size).toBe(tiles.length);
          expect(tiles.map((t) => t.value).sort()).toEqual([...word.graphemes].sort());
          if (distinct) expect(tileSequenceMatches(tiles, word.graphemes), `${word.id} seed ${seed}`).toBe(false);
        }
      }
    }
  });

  it("includes digraphs/trigraphs as single tiles and handles repeated letters", () => {
    const kesztyu = ISLAND_WORDS.otthon.concat(ISLANDS.flatMap((i) => ISLAND_WORDS[i.id])).find((w) => w.id === "kesztyu")!;
    expect(kesztyu.graphemes).toEqual(["k", "e", "sz", "ty", "ű"]);
    const dzseki = ISLANDS.flatMap((i) => ISLAND_WORDS[i.id]).find((w) => w.id === "dzseki")!;
    expect(dzseki.graphemes).toContain("dzs");
    const anya = ISLAND_WORDS.otthon.find((w) => w.id === "anya")!;
    for (let seed = 1; seed <= 60; seed += 1) {
      const tiles = makeScrambledTiles(anya.graphemes, createRng(seed));
      expect(tileSequenceMatches(tiles, anya.graphemes)).toBe(false);
      // Swapping the two identical m tiles or a tiles alone must not look 'solved' in reverse.
      expect(tiles.map((t) => t.value).join("|")).not.toBe("m|a|m|a");
    }
  });
});

import { describe, expect, it } from "vitest";
import { WORD_BY_ID, ISLAND_WORDS, type WordDef } from "../src/data/words.ts";
import { buildChoices, buildHuntObjects, optionCountForWord } from "../src/logic/distractors.ts";
import { createFreshProgress, recordRecognition, recordSummon } from "../src/logic/progress.ts";
import { createRng } from "../src/logic/rng.ts";

const W = (id: string): WordDef => WORD_BY_ID[id]!;

function stateWithMet(ids: string[], correctCounts: Record<string, number> = {}) {
  let state = createFreshProgress();
  for (const id of ids) state = recordSummon(state, id, { now: 1 });
  for (const [id, n] of Object.entries(correctCounts)) {
    for (let i = 0; i < n; i += 1) state = recordRecognition(state, id, { correct: true, now: 2 + i });
  }
  return state;
}

describe("Melyik szó? choice builder", () => {
  it("uses 2 early choices, 3 after 2 clean recognitions, 4 after 5", () => {
    const pool = ISLAND_WORDS.otthon;
    let state = stateWithMet(pool.map((w) => w.id));
    expect(optionCountForWord(state, W("mama"), pool.length)).toBe(2);
    state = stateWithMet(pool.map((w) => w.id), { mama: 2 });
    expect(optionCountForWord(state, W("mama"), pool.length)).toBe(3);
    state = stateWithMet(pool.map((w) => w.id), { mama: 5 });
    expect(optionCountForWord(state, W("mama"), pool.length)).toBe(4);
    // Bounded by pool size (only 2 met words -> only 2 choices).
    const tiny = stateWithMet(["mama", "apa"], { mama: 5 });
    expect(optionCountForWord(tiny, W("mama"), 2)).toBe(2);
  });

  it("early choices are strongly different and avoid same-skeleton pairs", () => {
    const pool = ISLAND_WORDS.otthon;
    const state = stateWithMet(pool.map((w) => w.id));
    for (let seed = 1; seed <= 60; seed += 1) {
      const target = W("mama");
      const { options, targetIndex } = buildChoices(state, target, pool, createRng(seed));
      expect(options).toHaveLength(2);
      expect(new Set(options.map((w) => w.id)).size).toBe(2);
      expect(options[targetIndex]?.id).toBe("mama");
      const distractor = options[1 - targetIndex]!;
      expect(distractor.graphemes[0]).not.toBe("m");
      // Early rounds keep strong contrast: never the close mama/baba pair.
      expect(distractor.id).not.toBe("baba");
      for (const o of options) expect(state.islands.otthon[o.id]?.met).toBe(true);
    }
  });

  it("later rounds prefer sound-similar contrasts within the island", () => {
    const cases: Array<{ islandId: "otthon" | "allatok" | "finomsagok" | "termeszet" | "jatekok" | "ruhak"; target: string; expected: string[] }> = [
      { islandId: "otthon", target: "mama", expected: ["baba"] },
      { islandId: "allatok", target: "beka", expected: ["roka"] },
      { islandId: "finomsagok", target: "viz", expected: ["goz"] },
      { islandId: "termeszet", target: "csiga", expected: ["csokor", "cserep"] },
      { islandId: "termeszet", target: "szel", expected: ["szena"] },
      { islandId: "jatekok", target: "kutya", expected: ["duda"] },
      { islandId: "ruhak", target: "sapka", expected: ["sal"] },
    ];
    for (const c of cases) {
      const pool = ISLAND_WORDS[c.islandId];
      let state = createFreshProgress();
      for (const w of pool) state = recordSummon(state, w.id, { now: 1 });
      for (let i = 0; i < 2; i += 1) state = recordRecognition(state, c.target, { correct: true, now: 5 + i });
      for (let seed = 1; seed <= 25; seed += 1) {
        const { options, targetIndex } = buildChoices(state, W(c.target), pool, createRng(seed));
        expect(options[targetIndex]?.id).toBe(c.target);
        expect(options).toHaveLength(3);
        for (const exp of c.expected) {
          expect(options.map((w) => w.id), `${c.target} should contrast with ${exp} (seed ${seed})`).toContain(exp);
        }
      }
    }
  });

  it("never includes unmet words even if a larger pool is passed in", () => {
    const allOtthon = ISLAND_WORDS.otthon;
    const state = stateWithMet(["mama", "apa"]);
    const { options } = buildChoices(state, W("mama"), allOtthon, createRng(7));
    expect(options.map((w) => w.id).sort()).toEqual(["apa", "mama"]);
  });

  it("is deterministic for a given seed and produces valid shuffle indices", () => {
    const pool = ISLAND_WORDS.otthon;
    const state = stateWithMet(pool.map((w) => w.id), { mama: 2 });
    const a = buildChoices(state, W("mama"), pool, createRng(42));
    const b = buildChoices(state, W("mama"), pool, createRng(42));
    expect(a).toEqual(b);
    expect(a.targetIndex).toBeGreaterThanOrEqual(0);
    expect(a.targetIndex).toBeLessThan(a.options.length);
  });
});

describe("Kincskereső hunt object builder", () => {
  it("returns distinct objects including the target and only met words", () => {
    const pool = ISLAND_WORDS.otthon;
    const state = stateWithMet(["mama", "apa", "baba", "cica"]);
    const metPool = pool.filter((w) => state.islands.otthon[w.id]?.met);
    for (let seed = 1; seed <= 30; seed += 1) {
      const objects = buildHuntObjects(W("cica"), metPool, 3, createRng(seed));
      expect(objects).toHaveLength(3);
      expect(new Set(objects.map((w) => w.id)).size).toBe(3);
      expect(objects.map((w) => w.id)).toContain("cica");
      for (const o of objects) expect(metPool.map((w) => w.id)).toContain(o.id);
    }
  });

  it("clamps to available met objects when the pool is smaller than requested", () => {
    const metPool = [W("mama"), W("apa")];
    const objects = buildHuntObjects(W("mama"), metPool, 4, createRng(3));
    expect(objects.map((w) => w.id).sort()).toEqual(["apa", "mama"]);
  });
});

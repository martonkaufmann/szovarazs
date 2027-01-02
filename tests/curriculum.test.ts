import { describe, expect, it } from "vitest";
import { CORE_ISLAND_COUNT, ISLANDS, ISLAND_POINTS_NEEDED, WORDS_PER_ISLAND } from "../src/data/islands.ts";
import { ALL_GRAPHEMES, ISLAND_WORDS, WORD_BY_ID, WORDS, isMinimalPair } from "../src/data/words.ts";
import { SPACE_CLIPS, EARTH_CLIPS, ALL_CLIPS, CLIP_BY_KEY } from "../src/data/clipScript.ts";
import { isVowel, tokenize } from "../src/logic/tokenizer.ts";

const EXPECTED_NEW_PER_PACK: readonly (readonly string[])[] = [
  ["a", "b", "c", "e", "f", "g", "h", "i", "k", "l", "n", "ny", "o", "p"],
  ["d", "m", "r", "s", "t", "u", "v", "á", "é", "ó", "ú"],
  ["z", "í", "ö", "ü", "ő"],
  ["cs", "sz"],
  ["gy", "ty", "ű"],
  [],
];

const ALLOWED_CROSS_CONSONANT_PAIRS: Readonly<Record<number, readonly string[]>> = {
  // `fogkefe` (fog + kefe) is the one compound exception in Otthon.
  0: ["gk"],
  1: [],
  2: ["lm", "rt", "ln"],
  3: [],
  4: ["bd", "nt", "szk", "szd"],
  5: ["pk", "szty", "kn"],
};

// Expansion packs introduce new graphemes (zs in Afrika; j and ly in Dél-Amerika;
// Ázsia reinforces ly via bivaly and introduces none) and relax the
// short-word/syllable/cluster limits so real animal names fit.
// Expansion packs in ISLANDS order after the 6 core packs: Iskola, Afrika, Dél-Amerika, Ázsia, Ausztrália.
const EXPANSION_NEW_GRAPHEMES: readonly (readonly string[])[] = [[], ["zs"], ["j", "ly"], [], []];

function adjacentConsonantPairs(wordId: string): string[] {
  const word = WORD_BY_ID[wordId]!;
  const pairs: string[] = [];
  const groups = word.syllableGraphemes;
  for (let s = 0; s < groups.length; s += 1) {
    const group = groups[s]!;
    for (let i = 0; i < group.length - 1; i += 1) {
      if (!isVowel(group[i]!) && !isVowel(group[i + 1]!)) {
        throw new Error(`Intra-syllable consonant cluster ${group[i]}${group[i + 1]} in "${word.text}"`);
      }
    }
    if (s < groups.length - 1) {
      const last = group[group.length - 1]!;
      const nextFirst = groups[s + 1]![0]!;
      if (!isVowel(last) && !isVowel(nextFirst)) pairs.push(last + nextFirst);
    }
  }
  return pairs;
}

describe("Hungarian grapheme tokenizer", () => {
  it("keeps Hungarian digraphs and the dzs trigraph as single tiles", () => {
    expect(tokenize("kutya")).toEqual(["k", "u", "ty", "a"]);
    expect(tokenize("csiga")).toEqual(["cs", "i", "g", "a"]);
    expect(tokenize("kesztyű")).toEqual(["k", "e", "sz", "ty", "ű"]);
    expect(tokenize("dzsem")).toEqual(["dzs", "e", "m"]);
    expect(tokenize("szőlő")).toEqual(["sz", "ő", "l", "ő"]);
    expect(tokenize("gyűrű")).toEqual(["gy", "ű", "r", "ű"]);
    expect(tokenize("zsiráf")).toEqual(["zs", "i", "r", "á", "f"]);
    expect(tokenize("bivaly")).toEqual(["b", "i", "v", "a", "ly"]);
    expect(tokenize("anya")).toEqual(["a", "ny", "a"]);
  });

  it("handles word edges where a digraph shares letters with plain consonants (no accidental merges)", () => {
    expect(tokenize("cica")).toEqual(["c", "i", "c", "a"]);
    expect(tokenize("alma")).toEqual(["a", "l", "m", "a"]);
    expect(tokenize("málna")).toEqual(["m", "á", "l", "n", "a"]);
    expect(tokenize("zokni")).toEqual(["z", "o", "k", "n", "i"]);
    expect(tokenize("sas")).toEqual(["s", "a", "s"]);
  });
});

describe("88-word curriculum data", () => {
  it("contains exactly 11 islands × 8 words = 88 unique words", () => {
    expect(ISLANDS).toHaveLength(11);
    expect(WORDS).toHaveLength(88);
    expect(new Set(WORDS.map((w) => w.id)).size).toBe(88);
    expect(new Set(WORDS.map((w) => w.text)).size).toBe(88);
    for (const island of ISLANDS) {
      expect(ISLAND_WORDS[island.id]).toHaveLength(WORDS_PER_ISLAND);
      expect(ISLAND_WORDS[island.id].map((w) => w.order)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    }
    const coreIds = new Set(ISLANDS.slice(0, CORE_ISLAND_COUNT).flatMap((i) => ISLAND_WORDS[i.id].map((w) => w.id)));
    // The original 48 words keep one unique signature sound each; expansion
    // words may reuse suitable animal sound recipes.
    const coreSfx = WORDS.filter((w) => coreIds.has(w.id)).map((w) => w.sfx);
    expect(new Set(coreSfx).size).toBe(48);
    expect(WORDS.every((w) => /^[a-z]+$/.test(w.id))).toBe(true);
  });

  it("stores explicit syllable splits that reconstruct the word and match its grapheme tiles", () => {
    const coreIds = new Set(ISLANDS.slice(0, CORE_ISLAND_COUNT).flatMap((i) => ISLAND_WORDS[i.id].map((w) => w.id)));
    for (const word of WORDS) {
      const isCore = coreIds.has(word.id);
      expect(word.syllables.join("")).toBe(word.text);
      const flat = word.syllableGraphemes.flat();
      expect(flat).toEqual(word.graphemes);
      expect(word.graphemes).toEqual(tokenize(word.text));
      const compoundException = word.id === "fogkefe";
      if (compoundException) {
        expect(word.syllables).toEqual(["fog", "ke", "fe"]);
        expect(word.graphemes).toHaveLength(7);
      }
      expect(word.syllables.length).toBeGreaterThanOrEqual(1);
      expect(word.syllables.length).toBeLessThanOrEqual(isCore && !compoundException ? 2 : 3);
      expect(word.graphemes.length).toBeLessThanOrEqual(isCore && !compoundException ? 5 : 8);
    }
  });

  it("introduces vowels and digraphs strictly in the approved pack order", () => {
    const allowed = new Set<string>();
    const core = ISLANDS.slice(0, CORE_ISLAND_COUNT);
    core.forEach((island, index) => {
      const words = ISLAND_WORDS[island.id];
      const used = new Set(words.flatMap((w) => w.graphemes));
      const newlyIntroduced = [...used].filter((g) => !allowed.has(g)).sort();
      expect(newlyIntroduced).toEqual([...EXPECTED_NEW_PER_PACK[index]!].sort());
      for (const g of used) allowed.add(g);
    });
    const expansions = ISLANDS.slice(CORE_ISLAND_COUNT);
    expansions.forEach((island, index) => {
      const words = ISLAND_WORDS[island.id];
      const used = new Set(words.flatMap((w) => w.graphemes));
      const newlyIntroduced = [...used].filter((g) => !allowed.has(g)).sort();
      expect(newlyIntroduced).toEqual([...EXPANSION_NEW_GRAPHEMES[index]!].sort());
      for (const g of used) allowed.add(g);
    });
    expect(ALL_GRAPHEMES).toHaveLength(38);
    expect([...allowed].sort()).toEqual([...ALL_GRAPHEMES].sort());
  });

  it("keeps core packs under the strict cluster rules while expansion packs allow longer animal words", () => {
    ISLANDS.slice(0, CORE_ISLAND_COUNT).forEach((island, index) => {
      const allowedPairs = new Set(ALLOWED_CROSS_CONSONANT_PAIRS[index]!);
      for (const word of ISLAND_WORDS[island.id]) {
        const pairs = adjacentConsonantPairs(word.id);
        for (const pair of pairs) expect(allowedPairs.has(pair), `${word.text}: pair ${pair}`).toBe(true);
      }
    });
    for (const island of ISLANDS.slice(CORE_ISLAND_COUNT)) {
      for (const word of ISLAND_WORDS[island.id]) {
        // Expansion words still must have well-formed, non-empty syllables.
        expect(word.syllables.every((s) => s.length > 0)).toBe(true);
        expect(word.syllableGraphemes.every((g) => g.length > 0)).toBe(true);
      }
    }
  });

  it("covers core digraphs including ny in Otthon, introduces zs in Afrika and j/ly in Dél-Amerika (Iskola, Ázsia, Ausztrália add none); dz and dzs stay deferred", () => {
    const digraphsUsed = ALL_GRAPHEMES.filter((g) => g.length > 1).sort();
    expect(digraphsUsed).toEqual(["cs", "gy", "ly", "ny", "sz", "ty", "zs"]);
    for (const deferred of ["dz", "dzs"]) {
      expect(digraphsUsed).not.toContain(deferred);
    }
  });

  it("uses the correct compound fogkefe for the toothbrush picture (not standalone kefe)", () => {
    const toothbrush = WORD_BY_ID["fogkefe"]!;
    expect(toothbrush.text).toBe("fogkefe");
    expect(toothbrush.graphemes).toEqual(["f", "o", "g", "k", "e", "f", "e"]);
    expect(toothbrush.syllables).toEqual(["fog", "ke", "fe"]);
    expect(toothbrush.phrase).toContain("fogkefe");
    expect(WORD_BY_ID["kefe"]).toBeUndefined();
  });

  it("uses papagáj in Dél-Amerika instead of ara, with explicit accented syllables", () => {
    expect(ISLAND_WORDS.damerika[0]).toMatchObject({
      id: "papagaj",
      text: "papagáj",
      syllables: ["pa", "pa", "gáj"],
      graphemes: ["p", "a", "p", "a", "g", "á", "j"],
      phrase: "Papagáj! Színes a papagáj!",
      sfx: "screech",
    });
    expect(WORD_BY_ID["ara"]).toBeUndefined();
  });

  it("reinforces the intended object meaning in every phrase", () => {
    for (const word of WORDS) {
      expect(word.phrase.toLowerCase()).toContain(word.text.toLowerCase());
      expect(word.phrase.endsWith("!") || word.phrase.endsWith("?")).toBe(true);
    }
  });

  it("identifies strict one-grapheme minimal pairs (same length, one tile differs)", () => {
    const strict: string[] = [];
    for (let i = 0; i < WORDS.length; i += 1) {
      for (let j = i + 1; j < WORDS.length; j += 1) {
        if (isMinimalPair(WORDS[i]!, WORDS[j]!)) strict.push(`${WORDS[i]!.text}/${WORDS[j]!.text}`);
      }
    }
    expect(isMinimalPair(WORD_BY_ID["lo"]!, WORD_BY_ID["ho"]!)).toBe(true);
    expect(strict).toContain("ló/hó");
    // Same-skeleton contrasts like baba/béka differ in two tiles: they are
    // sound-similar pairs, not strict minimal pairs.
    expect(isMinimalPair(WORD_BY_ID["baba"]!, WORD_BY_ID["beka"]!)).toBe(false);
    expect(isMinimalPair(WORD_BY_ID["alma"]!, WORD_BY_ID["malna"]!)).toBe(false);
  });

  it("has one recording clip for every word and UI line, with no letter-sound clips", () => {
    expect(ISLAND_POINTS_NEEDED).toBe(5);
    expect(ISLANDS.every((i) => i.spots.length === WORDS_PER_ISLAND)).toBe(true);
    expect(ALL_CLIPS.some((c) => c.key.startsWith("ph:"))).toBe(false);
    for (const word of WORDS) {
      expect(CLIP_BY_KEY[`word:${word.id}:normal`]).toBeDefined();
      expect(CLIP_BY_KEY[`word:${word.id}:phrase`]).toBeDefined();
      expect(CLIP_BY_KEY[`word:${word.id}:slow`]).toBeUndefined();
    }
    expect(SPACE_CLIPS).toHaveLength(40);
    expect(EARTH_CLIPS).toHaveLength(19);
    expect(ALL_CLIPS).toHaveLength(88 * 2 + 9 + SPACE_CLIPS.length + EARTH_CLIPS.length);
    expect(new Set(ALL_CLIPS.map((c) => c.key)).size).toBe(ALL_CLIPS.length);
    expect(new Set(ALL_CLIPS.map((c) => c.file)).size).toBe(ALL_CLIPS.length);
  });
});

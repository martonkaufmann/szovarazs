import { describe, expect, it } from "vitest";
import { ISLANDS, ISLAND_POINTS_NEEDED, WORDS_PER_ISLAND } from "../src/data/islands.ts";
import { ALL_GRAPHEMES, ISLAND_WORDS, WORD_BY_ID, WORDS, isMinimalPair } from "../src/data/words.ts";
import { PHONEME_CLIPS, ALL_CLIPS, CLIP_BY_KEY } from "../src/data/clipScript.ts";
import { isVowel, tokenize } from "../src/logic/tokenizer.ts";

const EXPECTED_NEW_PER_PACK: readonly (readonly string[])[] = [
  ["a", "b", "c", "e", "f", "g", "h", "i", "k", "l", "m", "n", "o", "p"],
  ["d", "r", "s", "t", "u", "v", "á", "é", "ó", "ú"],
  ["z", "í", "ö", "ü", "ő"],
  ["cs", "sz"],
  ["gy", "ty", "ű"],
  ["dzs"],
];

const ALLOWED_CROSS_CONSONANT_PAIRS: Readonly<Record<number, readonly string[]>> = {
  0: [],
  1: [],
  2: ["lm", "rt", "ln"],
  3: [],
  4: ["bd", "nt", "szk"],
  5: ["pk", "szty", "kn"],
};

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
    expect(tokenize("dzseki")).toEqual(["dzs", "e", "k", "i"]);
    expect(tokenize("szőlő")).toEqual(["sz", "ő", "l", "ő"]);
    expect(tokenize("gyűrű")).toEqual(["gy", "ű", "r", "ű"]);
  });

  it("handles word edges where a digraph shares letters with plain consonants (no accidental merges)", () => {
    expect(tokenize("cica")).toEqual(["c", "i", "c", "a"]);
    expect(tokenize("alma")).toEqual(["a", "l", "m", "a"]);
    expect(tokenize("málna")).toEqual(["m", "á", "l", "n", "a"]);
    expect(tokenize("zokni")).toEqual(["z", "o", "k", "n", "i"]);
    expect(tokenize("sas")).toEqual(["s", "a", "s"]);
  });
});

describe("48-word curriculum data", () => {
  it("contains exactly 6 islands × 8 words = 48 unique words", () => {
    expect(ISLANDS).toHaveLength(6);
    expect(WORDS).toHaveLength(48);
    expect(new Set(WORDS.map((w) => w.id)).size).toBe(48);
    expect(new Set(WORDS.map((w) => w.text)).size).toBe(48);
    for (const island of ISLANDS) {
      expect(ISLAND_WORDS[island.id]).toHaveLength(WORDS_PER_ISLAND);
      expect(ISLAND_WORDS[island.id].map((w) => w.order)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    }
    expect(new Set(WORDS.map((w) => w.sfx)).size).toBe(48);
    expect(WORDS.every((w) => /^[a-z]+$/.test(w.id))).toBe(true);
  });

  it("stores explicit syllable splits that reconstruct the word and match its grapheme tiles", () => {
    for (const word of WORDS) {
      expect(word.syllables.join("")).toBe(word.text);
      const flat = word.syllableGraphemes.flat();
      expect(flat).toEqual(word.graphemes);
      expect(word.graphemes).toEqual(tokenize(word.text));
      expect(word.syllables.length).toBeGreaterThanOrEqual(1);
      expect(word.syllables.length).toBeLessThanOrEqual(2);
      expect(word.graphemes.length).toBeLessThanOrEqual(5);
    }
  });

  it("introduces vowels and digraphs strictly in the approved pack order", () => {
    const allowed = new Set<string>();
    ISLANDS.forEach((island, index) => {
      const words = ISLAND_WORDS[island.id];
      const used = new Set(words.flatMap((w) => w.graphemes));
      const newlyIntroduced = [...used].filter((g) => !allowed.has(g)).sort();
      expect(newlyIntroduced).toEqual([...EXPECTED_NEW_PER_PACK[index]!].sort());
      for (const g of used) allowed.add(g);
    });
    expect(ALL_GRAPHEMES).toHaveLength(35);
    expect([...allowed].sort()).toEqual([...ALL_GRAPHEMES].sort());
  });

  it("only uses approved cross-syllable consonant pairs and never intra-syllable clusters", () => {
    ISLANDS.forEach((island, index) => {
      const allowedPairs = new Set(ALLOWED_CROSS_CONSONANT_PAIRS[index]!);
      for (const word of ISLAND_WORDS[island.id]) {
        const pairs = adjacentConsonantPairs(word.id);
        for (const pair of pairs) expect(allowedPairs.has(pair), `${word.text}: pair ${pair}`).toBe(true);
      }
    });
  });

  it("covers cs, sz, ty, gy, dzs in v1 and leaves ny, ly, dz for expansion packs", () => {
    const digraphsUsed = ALL_GRAPHEMES.filter((g) => g.length > 1).sort();
    expect(digraphsUsed).toEqual(["cs", "dzs", "gy", "sz", "ty"]);
    for (const deferred of ["ny", "ly", "dz"]) {
      expect(digraphsUsed).not.toContain(deferred);
    }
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
    // Same-skeleton contrasts like mama/baba differ in two tiles: they are
    // sound-similar pairs handled by the distractor scoring, not strict minimal pairs.
    expect(isMinimalPair(WORD_BY_ID["mama"]!, WORD_BY_ID["baba"]!)).toBe(false);
    expect(isMinimalPair(WORD_BY_ID["alma"]!, WORD_BY_ID["malna"]!)).toBe(false);
  });

  it("has one recording clip for every word, phoneme and UI line", () => {
    expect(ISLAND_POINTS_NEEDED).toBe(5);
    expect(ISLANDS.every((i) => i.spots.length === WORDS_PER_ISLAND)).toBe(true);
    expect(PHONEME_CLIPS).toHaveLength(35);
    expect(PHONEME_CLIPS.map((c) => c.grapheme).sort()).toEqual([...ALL_GRAPHEMES].sort());
    for (const word of WORDS) {
      expect(CLIP_BY_KEY[`word:${word.id}:slow`]).toBeDefined();
      expect(CLIP_BY_KEY[`word:${word.id}:normal`]).toBeDefined();
      expect(CLIP_BY_KEY[`word:${word.id}:phrase`]).toBeDefined();
    }
    expect(ALL_CLIPS).toHaveLength(35 + 48 * 3 + 20);
    expect(new Set(ALL_CLIPS.map((c) => c.key)).size).toBe(ALL_CLIPS.length);
    expect(new Set(ALL_CLIPS.map((c) => c.file)).size).toBe(ALL_CLIPS.length);
  });
});

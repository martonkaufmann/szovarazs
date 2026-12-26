/**
 * Hungarian grapheme tokenizer.
 *
 * Hungarian digraphs (and the trigraph `dzs`) are single letters of the
 * alphabet and must always stay together as one tile. Longest match wins:
 * `dzs` before `dz`/`dzs` never split, `cs`, `sz`, `ty`, `gy`, `ny`, `ly`, `dz`.
 */
export const HUNGARIAN_DIGRAPHS = ["dzs", "cs", "sz", "ty", "gy", "ny", "ly", "dz", "zs"] as const;

export const SHORT_VOWELS = new Set(["a", "e", "i", "o", "u", "ö", "ü"]);
export const LONG_VOWELS = new Set(["á", "é", "í", "ó", "ő", "ú", "ű"]);

export function isVowel(grapheme: string): boolean {
  return SHORT_VOWELS.has(grapheme) || LONG_VOWELS.has(grapheme);
}

export function tokenize(text: string): string[] {
  const word = text.toLocaleLowerCase("hu-HU");
  const out: string[] = [];
  let i = 0;
  while (i < word.length) {
    const three = word.slice(i, i + 3);
    if (three === "dzs") {
      out.push(three);
      i += 3;
      continue;
    }
    const two = word.slice(i, i + 2);
    if ((HUNGARIAN_DIGRAPHS as readonly string[]).includes(two)) {
      out.push(two);
      i += 2;
      continue;
    }
    const ch = word[i];
    if (ch !== undefined) out.push(ch);
    i += 1;
  }
  return out;
}

/** ASCII-safe slug for every Hungarian grapheme, used in audio file names. */
const PHONEME_SLUGS: Readonly<Record<string, string>> = {
  a: "a",
  á: "aa",
  e: "e",
  é: "ee",
  i: "i",
  í: "ii",
  o: "o",
  ó: "oo",
  ö: "oe",
  ő: "oee",
  u: "u",
  ú: "uu",
  ü: "ue",
  ű: "uee",
};

export function phonemeSlug(grapheme: string): string {
  return PHONEME_SLUGS[grapheme] ?? grapheme;
}

/** ASCII-safe slug for a whole Hungarian word (used for ids / asset names). */
const WORD_ASCII: Readonly<Record<string, string>> = {
  á: "a",
  é: "e",
  í: "i",
  ó: "o",
  ö: "o",
  ő: "o",
  ú: "u",
  ü: "u",
  ű: "u",
};

export function asciiWordSlug(text: string): string {
  return [...text.toLocaleLowerCase("hu-HU")].map((c) => WORD_ASCII[c] ?? c).join("");
}

/** Pure phoneme audio key for a grapheme tile. */
export function phonemeKey(grapheme: string): string {
  return `ph:${grapheme}`;
}

export function phonemeFile(grapheme: string): string {
  return `hu/ph_${phonemeSlug(grapheme)}.mp3`;
}

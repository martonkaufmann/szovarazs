import { WORDS, type WordDef } from "./words.ts";
import { type IslandId } from "./islands.ts";
import { CELESTIAL_BODIES, SPACE_INTRO_FILE, SPACE_INTRO_KEY, SPACE_INTRO_TEXT, spaceFactFile, spaceFactKey } from "./solarSystem.ts";
import { EARTH_INTRO_FILE, EARTH_INTRO_KEY, EARTH_INTRO_TEXT, EARTH_LAYERS, earthFactFile, earthFactKey } from "./earthLayers.ts";

export type ClipCategory = "word_slow" | "word_normal" | "phrase" | "ui";

export interface ClipDef {
  readonly key: string;
  /** Path relative to assets/audio/ (e.g. hu/word_anya_normal.mp3). */
  readonly file: string;
  readonly category: ClipCategory;
  /** Hungarian text the speaker records (synthesis input / display text). */
  readonly text: string;
  /** Hungarian pronunciation tip for this clip. */
  readonly hint: string;
  readonly maxDurationMs: number;
  readonly islandId?: IslandId;
  readonly wordId?: string;
}

export const wordSlowKey = (wordId: string): string => `word:${wordId}:slow`;
export const wordNormalKey = (wordId: string): string => `word:${wordId}:normal`;
export const wordPhraseKey = (wordId: string): string => `word:${wordId}:phrase`;
export const wordSlowFile = (wordId: string): string => `hu/word_${wordId}_slow.mp3`;
export const wordNormalFile = (wordId: string): string => `hu/word_${wordId}_normal.mp3`;
export const wordPhraseFile = (wordId: string): string => `hu/word_${wordId}_phrase.mp3`;

export interface UiClipDef {
  readonly slug: string;
  readonly key: string;
  readonly file: string;
  readonly text: string;
  readonly hint: string;
}

function ui(slug: string, text: string, hint: string): UiClipDef {
  return { slug, key: `ui:${slug}`, file: `hu/ui_${slug.replaceAll(":", "_")}.mp3`, text, hint };
}

export const UI_CLIPS: readonly UiClipDef[] = [
  ui("wake", "Szia! Gyere, olvassunk!", "Vidáman, kedvesen, mint egy barátságos kis barát: „Szia! Gyere, olvassunk!”"),
  ui("intro_kincskereso", "Olvasd el a szót, és találd meg a hozzá tartozó képet!", "Kíváncsian, biztatóan."),
  ui("praise_6", "Ez már igazi varázslat!", "Elvarázsolva, kacagva."),
  ui("locked_island", "Ez a sziget még alszik. Kelts életre több szót az előző szigeten!", "Kedvesen, sejtelmesen."),
  ui("round_done", "Hűha, de szép munka! Jöhet a következő kör?", "Lelkesen, kíváncsian."),
  ui("new_island", "Új sziget ébredt fel!", "Ünnepélyesen, örömmel!"),
  ui("map_greeting", "Válassz egy szigetet!", "Vidáman, hívogatóan."),
  ui("album_greeting", "Nézd meg a varázsalbumodat!", "Csodálkozva, büszkén."),
  ui("island_all_done", "Szép munka! Mind a nyolc játékot végigcsináltad! Ügyes vagy!", "Ünnepélyesen, lelkesen, büszkén: „Szép munka! Mind a nyolc játékot végigcsináltad! Ügyes vagy!”"),
];

function wordClips(word: WordDef): ClipDef[] {
  const syllableHint = word.syllables.join("…");
  return [
    {
      key: wordSlowKey(word.id),
      file: wordSlowFile(word.id),
      category: "word_slow",
      text: word.text,
      hint: `Nyújtott, összekapcsolt olvasás: „${syllableHint}…” — a hangok folyamatosan kapcsolódjanak, ne szakítsd meg őket!`,
      maxDurationMs: 3500,
      islandId: word.islandId,
      wordId: word.id,
    },
    {
      key: wordNormalKey(word.id),
      file: wordNormalFile(word.id),
      category: "word_normal",
      text: word.text,
      hint: `Természetes, vidám hangon, tisztán: „${word.text}!”`,
      maxDurationMs: 2000,
      islandId: word.islandId,
      wordId: word.id,
    },
    {
      key: wordPhraseKey(word.id),
      file: wordPhraseFile(word.id),
      category: "phrase",
      text: word.phrase,
      hint: `Mosolyogva, mesélve: „${word.phrase}”`,
      maxDurationMs: 5000,
      islandId: word.islandId,
      wordId: word.id,
    },
  ];
}

export const WORD_CLIPS: readonly ClipDef[] = WORDS.flatMap(wordClips);

export const UI_CLIP_DEFS: readonly ClipDef[] = UI_CLIPS.map((c) => ({
  key: c.key,
  file: c.file,
  category: "ui" as const,
  text: c.text,
  hint: c.hint,
  maxDurationMs: 6000,
}));

export const SPACE_CLIPS: readonly ClipDef[] = [
  ...CELESTIAL_BODIES.flatMap((body) =>
    ([1, 2, 3] as const).map((n): ClipDef => ({
      key: spaceFactKey(body.id, n),
      file: spaceFactFile(body.id, n),
      category: "phrase",
      text: body.facts[n - 1]!,
      hint: `Tiszta, érthető, mesélő hangon: „${body.facts[n - 1]}”`,
      maxDurationMs: 9000,
    })),
  ),
  {
    key: SPACE_INTRO_KEY,
    file: SPACE_INTRO_FILE,
    category: "phrase",
    text: SPACE_INTRO_TEXT,
    hint: `Lelkes, barátságos hangon: „${SPACE_INTRO_TEXT}”`,
    maxDurationMs: 9000,
  },
];

export const EARTH_CLIPS: readonly ClipDef[] = [
  ...EARTH_LAYERS.flatMap((layer) =>
    ([1, 2, 3] as const).map((n): ClipDef => ({
      key: earthFactKey(layer.id, n),
      file: earthFactFile(layer.id, n),
      category: "phrase",
      text: layer.facts[n - 1]!,
      hint: `Tiszta, érthető, mesélő hangon: „${layer.facts[n - 1]}”`,
      maxDurationMs: 12000,
    })),
  ),
  {
    key: EARTH_INTRO_KEY,
    file: EARTH_INTRO_FILE,
    category: "phrase",
    text: EARTH_INTRO_TEXT,
    hint: `Lelkes, barátságos hangon: „${EARTH_INTRO_TEXT}”`,
    maxDurationMs: 9000,
  },
];

/** Every clip that must exist for the game to be complete (332 clips). */
export const ALL_CLIPS: readonly ClipDef[] = [...WORD_CLIPS, ...UI_CLIP_DEFS, ...SPACE_CLIPS, ...EARTH_CLIPS];

export const CLIP_BY_KEY: Readonly<Record<string, ClipDef>> = Object.fromEntries(
  ALL_CLIPS.map((c) => [c.key, c]),
);

/** Every sound-effect clip stem in public/assets/audio/sfx/ (no .mp3 suffix); single inventory for warm/coverage tests. */
export const ALL_SFX_IDS = [
  "bark", "berry", "bite", "bloom", "bloop", "boing", "bounce",
  "brush", "bubble", "chug", "clap", "clink", "clop", "crunch",
  "ding", "drum", "fanfare", "giggle", "grunt", "honk",
  "horn", "knock", "meow", "nibble", "pat", "plop",
  "pluck", "pssh", "rain", "ribbit", "rustle", "screech", "shaker",
  "shine", "slide", "slime", "snow", "squeak", "squish",
  "step", "swing", "swish", "thump", "tickle", "ting",
  "tip", "twinkle", "twirl", "ui_button", "ui_correct", "ui_hatch",
  "ui_island", "ui_oops", "ui_page", "ui_pop", "ui_round", "ui_sparkle",
  "ui_zzz", "wind", "yip", "zip",
] as const;

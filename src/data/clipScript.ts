import { ALL_GRAPHEMES, WORDS, type WordDef } from "./words.ts";
import { type IslandId } from "./islands.ts";
import { phonemeFile, phonemeKey } from "../logic/tokenizer.ts";

export type ClipCategory = "phoneme" | "word_slow" | "word_normal" | "phrase" | "ui";

export interface ClipDef {
  readonly key: string;
  /** Path relative to assets/audio/ (e.g. hu/ph_m.mp3). */
  readonly file: string;
  readonly category: ClipCategory;
  /** Hungarian text the speaker records (for placeholders, espeak input). */
  readonly text: string;
  /** Hungarian recording instruction shown in the recorder studio. */
  readonly hint: string;
  readonly maxDurationMs: number;
  readonly islandId?: IslandId;
  readonly wordId?: string;
  readonly grapheme?: string;
}

export const wordSlowKey = (wordId: string): string => `word:${wordId}:slow`;
export const wordNormalKey = (wordId: string): string => `word:${wordId}:normal`;
export const wordPhraseKey = (wordId: string): string => `word:${wordId}:phrase`;
export const wordSlowFile = (wordId: string): string => `hu/word_${wordId}_slow.mp3`;
export const wordNormalFile = (wordId: string): string => `hu/word_${wordId}_normal.mp3`;
export const wordPhraseFile = (wordId: string): string => `hu/word_${wordId}_phrase.mp3`;

/**
 * Recording hints for isolated pure phonemes. Crucial: never letter names
 * ("em", "cé"), continuants are held smoothly, stops are ultra-short.
 */
export const PHONEME_HINTS: Readonly<Record<string, string>> = {
  a: "Rövid „a” hang, mint a „hal” szóban. Ne a betű nevét mondd!",
  á: "Hosszú „á” hang, mint a „láb” szóban.",
  e: "Rövid „e” hang, mint a „teve” szóban.",
  é: "Hosszú „é” hang, mint a „béka” szóban.",
  i: "Rövid „i” hang, mint a „cica” végén.",
  í: "Hosszú „í” hang, mint a „víz” szóban.",
  o: "Rövid „o” hang, mint a „fog” szóban.",
  ó: "Hosszú „ó” hang, mint a „ló” szóban.",
  ö: "Rövid „ö” hang, mint a „tök” szóban.",
  ő: "Hosszú „ő” hang, mint a „gőz” szóban.",
  u: "Rövid „u” hang, mint a „cukor” elején.",
  ú: "Hosszú „ú” hang, mint a „lúd” szóban.",
  ü: "Rövid „ü” hang, mint a „sütő” elején.",
  ű: "Hosszú „ű” hang, mint a „gyűrű” végén.",
  b: "Pattanó „b”, mint a „baba” elején — a lehető legrövidebben, ne legyen utána „ö” hang!",
  c: "„c” hang, mint a „cica” elején — rövid, tiszta, nem „cé” betűnév!",
  cs: "„cs” hang, mint a „csiga” elején — egyetlen hangként.",
  d: "Pattanó „d”, mint a „dob” elején — röviden, ne legyen utána magánhangzó!",
  dzs: "„dzs” hang, mint a „dzseki” elején — egyetlen hangként.",
  f: "„f” hang, mint a „fog” elején — kitartva, súrlódva: fff.",
  g: "Pattanó „g”, mint a „gőz” elején — röviden, ne legyen utána magánhangzó!",
  gy: "Lágy „gy” hang, mint a „gyűrű” elején — egyetlen hangként.",
  h: "Lágy „h” hang, mint a „hó” elején — finom lehelet: hhh.",
  k: "Pattanó „k”, mint a „kefe” elején — röviden, ne legyen utána magánhangzó!",
  l: "„l” hang, mint a „ló” elején — kitartva: lll.",
  m: "„m” hang, mint a „mama” elején — kitartva, zárt ajakkal: mmm.",
  n: "„n” hang, mint a „nap” elején — kitartva: nnn.",
  p: "Pattanó „p”, mint a „páva” elején — röviden, ne legyen utána magánhangzó!",
  r: "Pergő „r” hang, mint a „róka” elején.",
  s: "„s” hang, mint a „sas” elején — úgy hangzik, mint az angol „sh”.",
  sz: "„sz” hang, mint a „szél” elején — éles „sz”, mint az angol „s”.",
  t: "Pattanó „t”, mint a „tök” elején — röviden, ne legyen utána magánhangzó!",
  ty: "Lágy „ty” hang, mint a „kutya” közepén — egyetlen hangként.",
  v: "„v” hang, mint a „víz” elején.",
  z: "Zümmögő „z” hang, mint a „zokni” elején — zzz.",
};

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
  ui(
    "intro_varazsszo",
    "Rajzold át az ujjaddal a nagy betűket! Ha kész vagy egy betűvel, meghallod a hangját.",
    "Bátorító, játékos hangon. A gyerek az ujjával a nagybetűt rajzolja át; a betű hangja csak a teljes átrajzolás után szólal meg.",
  ),
  ui(
    "intro_melyik",
    "Hallgasd meg a szót, és keresd meg az írott szót!",
    "Kíváncsian, játékosan.",
  ),
  ui(
    "intro_kincskereso",
    "Olvasd el a szót, és találd meg a képen!",
    "Kíváncsian, biztatóan.",
  ),
  ui("praise_1", "Ügyes vagy!", "Nagy lelkesedéssel, mosolyogva!"),
  ui("praise_2", "Szuper!", "Vidáman, energiával!"),
  ui("praise_3", "De szép olvasás!", "Csodálkozva, büszkén."),
  ui("praise_4", "Hű, de ügyes vagy!", "Lelkesen, hangsúlyosan."),
  ui("praise_5", "Bravó!", "Nagy ovációval!"),
  ui("praise_6", "Ez már igazi varázslat!", "Elvarázsolva, kacagva."),
  ui("encourage_1", "Próbáld meg még egyszer, semmi baj!", "Melegen, nyugtatóan — soha ne legyen szigorú!"),
  ui("encourage_2", "Nézd csak, segítek!", "Kedvesen, biztatóan."),
  ui("encourage_3", "Hallgasd meg újra, és próbáld meg!", "Türelmesen, bátorítóan."),
  ui("locked_one", "Kelts életre még egy szót ezen a szigeten!", "Kedvesen, kicsit titokzatosan."),
  ui("locked_more", "Előbb kelts életre még több szót ezen a szigeten!", "Kedvesen, biztatóan."),
  ui("locked_island", "Ez a sziget még alszik. Kelts életre több szót az előző szigeten!", "Kedvesen, sejtelmesen."),
  ui("round_done", "Hűha, de szép munka! Jöhet a következő kör?", "Lelkesen, kíváncsian."),
  ui("new_island", "Új sziget ébredt fel!", "Ünnepélyesen, örömmel!"),
  ui("map_greeting", "Válassz egy szigetet!", "Vidáman, hívogatóan."),
  ui("album_greeting", "Nézd meg a varázsalbumodat!", "Csodálkozva, büszkén."),
];

export const PHONEME_CLIPS: readonly ClipDef[] = ALL_GRAPHEMES.map((grapheme) => ({
  key: phonemeKey(grapheme),
  file: phonemeFile(grapheme),
  category: "phoneme" as const,
  text: grapheme,
  hint: PHONEME_HINTS[grapheme] ?? "Tiszta hang, betűnév nélkül.",
  maxDurationMs: 1500,
  grapheme,
}));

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

/** Every clip that must exist for the game to be complete (199 clips). */
export const ALL_CLIPS: readonly ClipDef[] = [...PHONEME_CLIPS, ...WORD_CLIPS, ...UI_CLIP_DEFS];

export const CLIP_BY_KEY: Readonly<Record<string, ClipDef>> = Object.fromEntries(
  ALL_CLIPS.map((c) => [c.key, c]),
);

export function clipsForIsland(islandId: IslandId): readonly ClipDef[] {
  return ALL_CLIPS.filter((c) => c.islandId === islandId);
}

export function uiKey(slug: string): string {
  return `ui:${slug}`;
}

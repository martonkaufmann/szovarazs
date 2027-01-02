import { ISLAND_BY_ID, ISLANDS, WORDS_PER_ISLAND, type IslandId } from "./islands.ts";
import { isVowel, tokenize } from "../logic/tokenizer.ts";

export interface WordDef {
  readonly id: string;
  readonly islandId: IslandId;
  readonly order: number;
  readonly text: string;
  /** Explicit Hungarian syllable split, e.g. ["ma", "ma"]. */
  readonly syllables: readonly string[];
  /** Flat grapheme tiles derived from `text` by the tokenizer. */
  readonly graphemes: readonly string[];
  /** Grapheme groups per syllable, matching `syllables`. */
  readonly syllableGraphemes: readonly (readonly string[])[];
  /** Short spoken Hungarian phrase reinforcing the pictured meaning. */
  readonly phrase: string;
  /** Signature sound effect file name under assets/audio/sfx/<sfx>.mp3. */
  readonly sfx: string;
  /** Accent colour for sticker / patch / composition. */
  readonly color: string;
}

interface RawWord {
  readonly id: string;
  readonly islandId: IslandId;
  readonly syllables: readonly string[];
  readonly phrase: string;
  readonly sfx: string;
  readonly color: string;
}

const RAW_WORDS: readonly RawWord[] = [
  // ── 1. Otthon ── short a,e,i,o + first consonants, no digraphs, no adjacent consonants
  { id: "anya", islandId: "otthon", syllables: ["a", "nya"], phrase: "Anya! Mosolyog az anya!", sfx: "twinkle", color: "#F2789F" },
  { id: "apa", islandId: "otthon", syllables: ["a", "pa"], phrase: "Apa! Erős az apa!", sfx: "boing", color: "#5C8FD9" },
  { id: "baba", islandId: "otthon", syllables: ["ba", "ba"], phrase: "Baba! Mosolyog a baba!", sfx: "giggle", color: "#F6A8C8" },
  { id: "cica", islandId: "otthon", syllables: ["ci", "ca"], phrase: "Cica! Nyávog a cica!", sfx: "meow", color: "#F5A742" },
  { id: "hal", islandId: "otthon", syllables: ["hal"], phrase: "Hal! Úszik a hal!", sfx: "bubble", color: "#57B7E8" },
  { id: "fogkefe", islandId: "otthon", syllables: ["fog", "ke", "fe"], phrase: "Fogkefe! Súrol a fogkefe!", sfx: "brush", color: "#57C4B8" },
  { id: "fog", islandId: "otthon", syllables: ["fog"], phrase: "Fog! Fehér a fog!", sfx: "clink", color: "#FFFDF4" },
  { id: "nap", islandId: "otthon", syllables: ["nap"], phrase: "Nap! Süt a nap!", sfx: "shine", color: "#FFC93C" },

  // ── 2. Állatok ── adds u + long á,é,ó,ú (contrasted with short vowels); still no digraphs / adjacent C
  { id: "lo", islandId: "allatok", syllables: ["ló"], phrase: "Ló! Vágtat a ló!", sfx: "clop", color: "#C98A5B" },
  { id: "lud", islandId: "allatok", syllables: ["lúd"], phrase: "Lúd! Gágog a lúd!", sfx: "honk", color: "#F2EFE6" },
  { id: "beka", islandId: "allatok", syllables: ["bé", "ka"], phrase: "Béka! Brekeg a béka!", sfx: "ribbit", color: "#6CC655" },
  { id: "roka", islandId: "allatok", syllables: ["ró", "ka"], phrase: "Róka! Szalad a róka!", sfx: "yip", color: "#F08A3C" },
  { id: "mokus", islandId: "allatok", syllables: ["mó", "kus"], phrase: "Mókus! Ugrál a mókus!", sfx: "nibble", color: "#B97A4E" },
  { id: "sas", islandId: "allatok", syllables: ["sas"], phrase: "Sas! Repül a sas!", sfx: "screech", color: "#8D6E63" },
  { id: "teve", islandId: "allatok", syllables: ["te", "ve"], phrase: "Teve! Ballag a teve!", sfx: "grunt", color: "#DDB46C" },
  { id: "pava", islandId: "allatok", syllables: ["pá", "va"], phrase: "Páva! Szép a páva!", sfx: "fanfare", color: "#36B3A8" },

  // ── 3. Finomságok ── adds short ö,ü + long ő,í; friendly cross-syllable pairs lm, rt, ln
  { id: "alma", islandId: "finomsagok", syllables: ["al", "ma"], phrase: "Alma! Piros alma!", sfx: "crunch", color: "#EF5350" },
  { id: "korte", islandId: "finomsagok", syllables: ["kör", "te"], phrase: "Körte! Édes körte!", sfx: "plop", color: "#C8D64B" },
  { id: "malna", islandId: "finomsagok", syllables: ["mál", "na"], phrase: "Málna! Piros málna!", sfx: "berry", color: "#E8436E" },
  { id: "suto", islandId: "finomsagok", syllables: ["sü", "tő"], phrase: "Sütő! Meleg a sütő!", sfx: "ding", color: "#8FA6C4" },
  { id: "viz", islandId: "finomsagok", syllables: ["víz"], phrase: "Víz! Csobog a víz!", sfx: "bloop", color: "#4FA9E8" },
  { id: "cukor", islandId: "finomsagok", syllables: ["cu", "kor"], phrase: "Cukor! Édes cukor!", sfx: "shaker", color: "#F5D7E3" },
  { id: "tok", islandId: "finomsagok", syllables: ["tök"], phrase: "Tök! Nagy tök!", sfx: "thump", color: "#F2993B" },
  { id: "banan", islandId: "finomsagok", syllables: ["ba", "nán"], phrase: "Banán! Sárga a banán!", sfx: "bite", color: "#FFD23F" },

  // ── 4. Természet ── adds digraph tiles cs, sz; zero adjacent consonants
  { id: "csiga", islandId: "termeszet", syllables: ["csi", "ga"], phrase: "Csiga! Mászik a csiga!", sfx: "slime", color: "#C68A6B" },
  { id: "szolo", islandId: "termeszet", syllables: ["sző", "lő"], phrase: "Szőlő! Édes szőlő!", sfx: "squish", color: "#9B5FC0" },
  { id: "csokor", islandId: "termeszet", syllables: ["cso", "kor"], phrase: "Csokor! Szép csokor!", sfx: "bloom", color: "#F47CA8" },
  { id: "szena", islandId: "termeszet", syllables: ["szé", "na"], phrase: "Széna! Száraz széna!", sfx: "rustle", color: "#E8C55A" },
  { id: "eso", islandId: "termeszet", syllables: ["e", "ső"], phrase: "Eső! Esik az eső!", sfx: "rain", color: "#72AEE8" },
  { id: "szel", islandId: "termeszet", syllables: ["szél"], phrase: "Szél! Fúj a szél!", sfx: "wind", color: "#9FD8E8" },
  { id: "ho", islandId: "termeszet", syllables: ["hó"], phrase: "Hó! Hull a hó!", sfx: "snow", color: "#EAF6FF" },
  { id: "cserep", islandId: "termeszet", syllables: ["cse", "rép"], phrase: "Cserép! Virág a cserépben!", sfx: "knock", color: "#D9815B" },

  // ── 5. Játékok ── adds digraph tiles ty, gy + long ű; cross pairs b+d, n+t, sz+k, sz+d
  { id: "labda", islandId: "jatekok", syllables: ["lab", "da"], phrase: "Labda! Pattog a labda!", sfx: "bounce", color: "#F25F5C" },
  { id: "kutya", islandId: "jatekok", syllables: ["ku", "tya"], phrase: "Kutya! Ugat a kutya!", sfx: "bark", color: "#D99A5B" },
  { id: "gyuru", islandId: "jatekok", syllables: ["gyű", "rű"], phrase: "Gyűrű! Csillog a gyűrű!", sfx: "ting", color: "#FFD23F" },
  { id: "hinta", islandId: "jatekok", syllables: ["hin", "ta"], phrase: "Hinta! Leng a hinta!", sfx: "swing", color: "#6CC7D9" },
  { id: "csuszda", islandId: "jatekok", syllables: ["csúsz", "da"], phrase: "Csúszda! Csúszik a csúszdán!", sfx: "slide", color: "#FFA552" },
  { id: "vonat", islandId: "jatekok", syllables: ["vo", "nat"], phrase: "Vonat! Dübörög a vonat!", sfx: "chug", color: "#E85D75" },
  { id: "dob", islandId: "jatekok", syllables: ["dob"], phrase: "Dob! Szól a dob!", sfx: "drum", color: "#E85D75" },
  { id: "gitar", islandId: "jatekok", syllables: ["gi", "tár"], phrase: "Gitár! Szól a gitár!", sfx: "pluck", color: "#D98A4B" },

  // ── 6. Ruhák ── introduces no new graphemes (kabát replaced dzseki); advanced mixed digraphs (kesztyű); pairs p+k, sz+ty, k+n
  { id: "kabat", islandId: "ruhak", syllables: ["ka", "bát"], phrase: "Kabát! Meleg a kabát!", sfx: "zip", color: "#F29C4B" },
  { id: "sapka", islandId: "ruhak", syllables: ["sap", "ka"], phrase: "Sapka! Piros sapka!", sfx: "pat", color: "#EF6F6C" },
  { id: "sal", islandId: "ruhak", syllables: ["sál"], phrase: "Sál! Puha sál!", sfx: "swish", color: "#D96BA8" },
  { id: "kalap", islandId: "ruhak", syllables: ["ka", "lap"], phrase: "Kalap! Szép kalap!", sfx: "tip", color: "#C9A26B" },
  { id: "kesztyu", islandId: "ruhak", syllables: ["kesz", "tyű"], phrase: "Kesztyű! Meleg kesztyű!", sfx: "clap", color: "#7BBF6A" },
  { id: "ruha", islandId: "ruhak", syllables: ["ru", "ha"], phrase: "Ruha! Szép ruha!", sfx: "twirl", color: "#E87BB5" },
  { id: "cipo", islandId: "ruhak", syllables: ["ci", "pő"], phrase: "Cipő! Új cipő!", sfx: "step", color: "#7C6FE8" },
  { id: "zokni", islandId: "ruhak", syllables: ["zok", "ni"], phrase: "Zokni! Meleg zokni!", sfx: "tickle", color: "#F2B04B" },

  // ── 7. Iskola — school essentials (expansion-length pack, no new graphemes) ──
  { id: "toll", islandId: "iskola", syllables: ["toll"], phrase: "Toll! Ír a toll!", sfx: "swish", color: "#4C78B8" },
  { id: "fuzet", islandId: "iskola", syllables: ["fü", "zet"], phrase: "Füzet! Írok a füzetbe!", sfx: "rustle", color: "#5B9BD5" },
  { id: "tabla", islandId: "iskola", syllables: ["táb", "la"], phrase: "Tábla! Fekete a tábla!", sfx: "knock", color: "#3F7D5C" },
  { id: "ceruza", islandId: "iskola", syllables: ["ce", "ru", "za"], phrase: "Ceruza! Hegyes a ceruza!", sfx: "brush", color: "#F2B134" },
  { id: "taska", islandId: "iskola", syllables: ["tás", "ka"], phrase: "Táska! Tele a táska!", sfx: "thump", color: "#D9534F" },
  { id: "radir", islandId: "iskola", syllables: ["ra", "dír"], phrase: "Radír! Töröl a radír!", sfx: "pat", color: "#F2789F" },
  { id: "vonalzo", islandId: "iskola", syllables: ["vo", "nal", "zó"], phrase: "Vonalzó! Egyenes a vonalzó!", sfx: "ding", color: "#F4C430" },
  { id: "konyv", islandId: "iskola", syllables: ["könyv"], phrase: "Könyv! Szép a könyv!", sfx: "clink", color: "#8E6BB8" },

  // ── 8. Afrika ── continent animal expansion pack (adds zs digraph tile)
  { id: "zsiraf", islandId: "afrika", syllables: ["zsi", "ráf"], phrase: "Zsiráf! Magas a zsiráf!", sfx: "squeak", color: "#F4B63F" },
  { id: "zebra", islandId: "afrika", syllables: ["ze", "bra"], phrase: "Zebra! Csíkos a zebra!", sfx: "clop", color: "#8A8FA3" },
  { id: "flamingo", islandId: "afrika", syllables: ["fla", "min", "gó"], phrase: "Flamingó! Rózsaszín a flamingó!", sfx: "pat", color: "#F48FB1" },
  { id: "vizilo", islandId: "afrika", syllables: ["ví", "zi", "ló"], phrase: "Víziló! Nagy a víziló!", sfx: "bloop", color: "#9B87C4" },
  { id: "gorilla", islandId: "afrika", syllables: ["go", "ril", "la"], phrase: "Gorilla! Erős a gorilla!", sfx: "grunt", color: "#7A8194" },
  { id: "elefant", islandId: "afrika", syllables: ["e", "le", "fánt"], phrase: "Elefánt! Nagy az elefánt!", sfx: "horn", color: "#A7B4C8" },
  { id: "antilop", islandId: "afrika", syllables: ["an", "ti", "lop"], phrase: "Antilop! Szalad az antilop!", sfx: "step", color: "#E8B86B" },
  { id: "oroszlan", islandId: "afrika", syllables: ["o", "rosz", "lán"], phrase: "Oroszlán! Üvölt az oroszlán!", sfx: "fanfare", color: "#F0A33A" },

  // ── 9. Dél-Amerika ── continent animal expansion pack (introduces j via lajhár and ly via keselyű; longer real animal words, 3 syllables)
  { id: "papagaj", islandId: "damerika", syllables: ["pa", "pa", "gáj"], phrase: "Papagáj! Színes a papagáj!", sfx: "screech", color: "#E85D75" },
  { id: "lajhar", islandId: "damerika", syllables: ["laj", "hár"], phrase: "Lajhár! Lassú a lajhár!", sfx: "pat", color: "#A68B6A" },
  { id: "teknos", islandId: "damerika", syllables: ["tek", "nős"], phrase: "Teknős! Úszik a teknős!", sfx: "bubble", color: "#7BC47F" },
  { id: "tukan", islandId: "damerika", syllables: ["tu", "kán"], phrase: "Tukán! Nagy a csőre a tukánnak!", sfx: "knock", color: "#E8953F" },
  { id: "kolibri", islandId: "damerika", syllables: ["ko", "lib", "ri"], phrase: "Kolibri! Kicsi a kolibri!", sfx: "pat", color: "#4ECDC4" },
  { id: "keselyu", islandId: "damerika", syllables: ["ke", "se", "lyű"], phrase: "Keselyű! Magasan száll a keselyű!", sfx: "wind", color: "#C96A5B" },
  { id: "pelikan", islandId: "damerika", syllables: ["pe", "li", "kán"], phrase: "Pelikán! Repül a pelikán!", sfx: "pat", color: "#F4A261" },
  { id: "krokodil", islandId: "damerika", syllables: ["kro", "ko", "dil"], phrase: "Krokodil! Zöld a krokodil!", sfx: "clap", color: "#6FA457" },

  // ── 10. Ázsia ── continent animal expansion pack (reinforces ly via bivaly; introduces no new grapheme; reinforces sz, gy)
  { id: "kigyo", islandId: "azsia", syllables: ["kí", "gyó"], phrase: "Kígyó! Kúszik a kígyó!", sfx: "pssh", color: "#7BC47F" },
  { id: "bivaly", islandId: "azsia", syllables: ["bi", "valy"], phrase: "Bivaly! Erős a bivaly!", sfx: "thump", color: "#7A6A5E" },
  { id: "panda", islandId: "azsia", syllables: ["pan", "da"], phrase: "Panda! Rágja a bambuszt a panda!", sfx: "crunch", color: "#EDEDED" },
  { id: "medve", islandId: "azsia", syllables: ["med", "ve"], phrase: "Medve! Integet a medve!", sfx: "grunt", color: "#C98A7A" },
  { id: "tigris", islandId: "azsia", syllables: ["tig", "ris"], phrase: "Tigris! Csíkos a tigris!", sfx: "grunt", color: "#F08A3C" },
  { id: "delfin", islandId: "azsia", syllables: ["del", "fin"], phrase: "Delfin! Ugrál a delfin!", sfx: "bubble", color: "#6C9BD2" },
  { id: "makako", islandId: "azsia", syllables: ["ma", "ká", "kó"], phrase: "Makákó! Ugrál a makákó!", sfx: "giggle", color: "#C99A6B" },
  { id: "bagoly", islandId: "azsia", syllables: ["ba", "goly"], phrase: "Bagoly! Csücsül a bagoly!", sfx: "wind", color: "#A68B6A" },

  // ── 11. Ausztrália ── continent animal expansion pack
  { id: "strucc", islandId: "ausztralia", syllables: ["strucc"], phrase: "Strucc! Fut a strucc!", sfx: "step", color: "#9B8E82" },
  { id: "kivi", islandId: "ausztralia", syllables: ["ki", "vi"], phrase: "Kivi! Kicsi a kivi!", sfx: "tickle", color: "#8B6F4E" },
  { id: "foka", islandId: "ausztralia", syllables: ["fó", "ka"], phrase: "Fóka! Úszik a fóka!", sfx: "bubble", color: "#9AA7B5" },
  { id: "capa", islandId: "ausztralia", syllables: ["cá", "pa"], phrase: "Cápa! Úszik a cápa!", sfx: "swish", color: "#7A93A8" },
  { id: "koala", islandId: "ausztralia", syllables: ["ko", "a", "la"], phrase: "Koala! Alszik a koala!", sfx: "giggle", color: "#A8B8C8" },
  { id: "balna", islandId: "ausztralia", syllables: ["bál", "na"], phrase: "Bálna! Nagy a bálna!", sfx: "bloop", color: "#6C9BD2" },
  { id: "kakadu", islandId: "ausztralia", syllables: ["ka", "ka", "du"], phrase: "Kakadu! Beszél a kakadu!", sfx: "squeak", color: "#F2C94C" },
  { id: "kenguru", islandId: "ausztralia", syllables: ["ken", "gu", "ru"], phrase: "Kenguru! Ugrál a kenguru!", sfx: "bounce", color: "#D98E5B" },
];

function buildWord(raw: RawWord): WordDef {
  const text = raw.syllables.join("");
  const graphemes = tokenize(text);
  const syllableGraphemes = raw.syllables.map((syllable) => tokenize(syllable));
  const flat = syllableGraphemes.flat();
  if (flat.length !== graphemes.length || flat.some((g, i) => g !== graphemes[i])) {
    throw new Error(`Syllable split of "${text}" does not line up with its grapheme tiles.`);
  }
  const wordInIsland = RAW_WORDS.filter((w) => w.islandId === raw.islandId).findIndex((w) => w.id === raw.id);
  const island = ISLAND_BY_ID[raw.islandId];
  if (!island) throw new Error(`Unknown island ${raw.islandId}`);
  return {
    id: raw.id,
    islandId: raw.islandId,
    order: wordInIsland,
    text,
    syllables: raw.syllables,
    graphemes,
    syllableGraphemes,
    phrase: raw.phrase,
    sfx: raw.sfx,
    color: raw.color,
  };
}

export const WORDS: readonly WordDef[] = RAW_WORDS.map(buildWord);

export const WORD_BY_ID: Readonly<Record<string, WordDef>> = Object.fromEntries(
  WORDS.map((w) => [w.id, w]),
);

export function wordsOfIsland(islandId: IslandId): readonly WordDef[] {
  const list = WORDS.filter((w) => w.islandId === islandId);
  if (list.length !== WORDS_PER_ISLAND) {
    throw new Error(`Island ${islandId} must contain ${WORDS_PER_ISLAND} words, got ${list.length}`);
  }
  return list;
}

export const ISLAND_WORDS: Readonly<Record<IslandId, readonly WordDef[]>> = Object.fromEntries(
  ISLANDS.map((island) => [island.id, wordsOfIsland(island.id)]),
) as Record<IslandId, readonly WordDef[]>;

/** Every grapheme tile used across all words, sorted Hungarian-alphabet-ish. */
export const ALL_GRAPHEMES: readonly string[] = [...new Set(WORDS.flatMap((w) => w.graphemes))]
  .sort((a, b) => a.localeCompare(b, "hu"));

/** Check whether two words are a one-grapheme minimal pair (same length, differ in 1 tile). */
export function isMinimalPair(a: WordDef, b: WordDef): boolean {
  if (a.id === b.id) return false;
  if (a.graphemes.length !== b.graphemes.length) return false;
  let diff = 0;
  for (let i = 0; i < a.graphemes.length; i += 1) {
    if (a.graphemes[i] !== b.graphemes[i]) diff += 1;
  }
  return diff === 1;
}

export { isVowel };

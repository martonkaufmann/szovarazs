// Fast build-time integrity check (no espeak-ng / ffmpeg needed on CI):
// verifies every committed sprite, background, icon, font and audio clip
// referenced by the game exists and is non-empty.
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ALL_CLIPS, CLIP_BY_KEY } from "../src/data/clipScript.ts";
import { ALL_GRAPHEMES, WORDS } from "../src/data/words.ts";
import { ISLANDS } from "../src/data/islands.ts";
import { TRACE_GLYPHS } from "../src/data/traceGlyphs.ts";
import { phonemeSlug } from "../src/logic/tokenizer.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pub = join(root, "public");
const errors = [];

function mustExist(rel, minBytes = 200) {
  const abs = join(pub, rel);
  if (!existsSync(abs)) errors.push(`missing ${rel}`);
  else if (statSync(abs).size < minBytes) errors.push(`too small (${statSync(abs).size} B) ${rel}`);
}

// Art manifest & sprites
let art = null;
try {
  art = JSON.parse(readFileSync(join(pub, "assets/art-manifest.json"), "utf8"));
} catch {
  errors.push("missing/invalid public/assets/art-manifest.json — run `npm run assets:art`");
}
if (art) {
  for (const word of WORDS) {
    // Legacy layered SVG objects remain required only for the original core
    // words; expansion words use Flaticon wordimg PNGs + a generic patch.
    const meta = art.objects?.[word.id];
    if (meta) {
      for (const layer of ["body", "eyes", "mouth"]) {
        if (!meta.layers?.includes(layer)) errors.push(`object ${word.id} missing required layer ${layer}`);
      }
      for (const layer of meta.layers ?? []) mustExist(`assets/sprites/objects/${word.id}/${layer}.png`, 400);
    }
    mustExist(`assets/sprites/patches/${word.id}.png`, 400);
  }
  for (const layer of art.pod.layers) mustExist(`assets/sprites/pod/${layer}.png`, 400);
  for (const name of ["map", "title", ...ISLANDS.flatMap((i) => [`${i.id}_awake`, `${i.id}_sleeping`])]) {
    mustExist(`assets/bg/${name}.png`, 4000);
  }
  for (const icon of art.uiIcons) mustExist(`assets/sprites/ui/${icon}.png`, 400);
  for (const icon of art.islandIcons) mustExist(`assets/sprites/islands/${icon}.png`, 400);
  for (const fx of art.fx) mustExist(`assets/sprites/fx/${fx}.png`, 200);
  const mapSprites = art.mapSprites ?? [];
  if (mapSprites.length !== ISLANDS.length * 7 + 5) {
    errors.push(`art manifest has ${mapSprites.length} mapSprites, expected ${ISLANDS.length * 7 + 5}`);
  }
  for (const s of mapSprites) mustExist(`assets/sprites/map/${s.name}.png`, s.name === "glow" ? 500 : 1500);
  for (const f of ["icon-192.png", "icon-512.png", "icon-512-maskable.png", "apple-touch-icon.png", "favicon-32.png"]) mustExist(`icons/${f}`, 500);
}

// Flaticon graphics (generated into gitignored public/assets/flaticon/ by `npm run assets:flaticon`)
for (const word of WORDS) mustExist(`assets/flaticon/words/${word.id}.png`, 3000);
for (const icon of ["back_map", "album", "adult", "install", "play_again", "home", "speaker", "island_game", "locked_island"]) {
  mustExist(`assets/flaticon/ui/${icon}.png`, 3000);
}
for (const icon of art?.islandIcons ?? []) mustExist(`assets/flaticon/islands/${icon}.png`, 3000);
mustExist("assets/flaticon/mascot/bee.png", 3000);
for (const f of [
  "icon-192.png",
  "icon-512.png",
  "icon-192-maskable.png",
  "icon-512-maskable.png",
  "apple-touch-icon.png",
  "favicon-32.png",
  "favicon-64.png",
]) {
  mustExist(`assets/flaticon/icons/${f}`, 500);
}

// Fonts
for (const weight of [600, 700, 800]) {
  for (const subset of ["latin", "latin-ext"]) mustExist(`../src/assets/fonts/baloo2-${weight}-${subset}.woff2`, 1000);
}
mustExist("../src/assets/fonts/OFL-Baloo-2.txt", 100);

// Uppercase tracing glyphs (ghost + every stroke layer)
if (Object.keys(TRACE_GLYPHS).length !== ALL_GRAPHEMES.length) {
  errors.push(`traceGlyphs.ts has ${Object.keys(TRACE_GLYPHS).length} glyphs, expected ${ALL_GRAPHEMES.length}`);
}
for (const grapheme of ALL_GRAPHEMES) {
  const glyph = TRACE_GLYPHS[grapheme];
  const slug = phonemeSlug(grapheme);
  if (!glyph || glyph.strokes.length === 0) {
    errors.push(`missing tracing glyph for "${grapheme}" — run npm run assets:trace`);
    continue;
  }
  mustExist(`assets/trace/${slug}_ghost.png`, 300);
  glyph.strokes.forEach((_, i) => mustExist(`assets/trace/${slug}_s${i}.png`, 150));
}
mustExist("../src/data/traceGlyphs.ts", 1000);

// Audio (manifest + every clip file + SFX + music)
let audio = null;
try {
  audio = JSON.parse(readFileSync(join(pub, "assets/audio/manifest.json"), "utf8"));
} catch {
  errors.push("missing/invalid public/assets/audio/manifest.json — run `npm run assets:audio`");
}
if (audio) {
  let human = 0;
  for (const clip of ALL_CLIPS) {
    const entry = audio.clips?.[clip.key];
    if (!entry) errors.push(`audio manifest missing ${clip.key}`);
    if (entry?.source === "human") human += 1;
    mustExist(`assets/audio/${clip.file}`, clip.category === "phoneme" ? 600 : 400);
  }
  console.log(`Audio coverage: ${human}/${ALL_CLIPS.length} human, ${ALL_CLIPS.length - human} placeholder.`);
}
for (const word of WORDS) mustExist(`assets/audio/sfx/${word.sfx}.mp3`, 300);
for (const name of ["ui_sparkle", "ui_pop", "ui_hatch", "ui_bloom", "ui_oops", "ui_button", "ui_correct", "ui_zzz", "ui_island", "ui_round", "ui_page", "ui_stamp"]) {
  mustExist(`assets/audio/sfx/${name}.mp3`, 300);
}
for (const island of ISLANDS) mustExist(`assets/audio/music/${island.id}.mp3`, 5000);

// Unused import guard for the type checkers
void CLIP_BY_KEY;

if (errors.length > 0) {
  console.error(`❌ Asset verification failed with ${errors.length} problem(s):`);
  for (const e of errors.slice(0, 40)) console.error("  -", e);
  if (errors.length > 40) console.error(`  … and ${errors.length - 40} more`);
  process.exit(1);
}
console.log(`✅ Assets verified: ${WORDS.length} objects, ${ISLANDS.length} islands, icons, fonts, ` + `${ALL_CLIPS.length} voice clips, SFX & music.`);

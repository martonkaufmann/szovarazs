// Reports human vs placeholder voice clip coverage. `--check` exits non-zero if
// the manifest is incomplete or any clip file is missing.
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ALL_CLIPS, CLIP_BY_KEY, WORD_CLIPS } from "../src/data/clipScript.ts";
import { WORDS } from "../src/data/words.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const audioRoot = join(root, "public/assets/audio");
const manifestPath = join(audioRoot, "manifest.json");
const check = process.argv.includes("--check");

let manifest = null;
try {
  manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
} catch {
  manifest = null;
}
const clips = manifest?.clips ?? {};

const missing = [];
const shortFiles = [];
const placeholders = [];
let human = 0;
for (const def of ALL_CLIPS) {
  const entry = clips[def.key];
  const abs = join(audioRoot, def.file);
  if (!entry || !existsSync(abs) || statSync(abs).size < 200) {
    missing.push(def.key);
    continue;
  }
  if (entry.source === "human") human += 1;
  else {
    placeholders.push(def.key);
    if (entry.source !== "placeholder") shortFiles.push(`${def.key} (unknown source)`);
  }
}

const total = ALL_CLIPS.length;
const byCategory = {};
for (const def of ALL_CLIPS) {
  const cat = def.category;
  byCategory[cat] ??= { total: 0, human: 0 };
  byCategory[cat].total += 1;
  if (clips[def.key]?.source === "human" && existsSync(join(audioRoot, def.file))) byCategory[cat].human += 1;
}
const wordHuman = WORDS.filter((w) => ["slow", "normal", "phrase"].every((k) => clips[`word:${w.id}:${k}`]?.source === "human")).length;

console.log(`\n🗣  Szóvarázs voice clip coverage: ${human}/${total} human, ${placeholders.length} placeholder, ${missing.length} missing`);
console.log(`   Complete human words: ${wordHuman}/${WORDS.length}`);
for (const [cat, v] of Object.entries(byCategory)) console.log(`   - ${cat.padEnd(11)} ${v.human}/${v.total} human`);

if (placeholders.length > 0) {
  const phWordClips = WORD_CLIPS.filter((c) => placeholders.includes(c.key)).length;
  const phUi = placeholders.filter((k) => CLIP_BY_KEY[k]?.category === "ui").length;
  const phPh = placeholders.filter((k) => CLIP_BY_KEY[k]?.category === "phoneme").length;
  console.log(`   Still placeholder: ${phPh} phonemes, ${phWordClips} word clips, ${phUi} UI lines.`);
  console.log("   Run `npm run record` to replace them with your own Hungarian voice.");
}
if (missing.length > 0) {
  console.log(`\n❌ Missing ${missing.length} clips: ${missing.slice(0, 12).join(", ")}${missing.length > 12 ? ", …" : ""}`);
  console.log("   Run `npm run assets:audio` to regenerate placeholders.");
}
for (const weird of shortFiles) console.log(`⚠ ${weird}`);
if (check && (missing.length > 0 || shortFiles.length > 0)) process.exit(1);

if (placeholders.length > 0) {
  console.log("\nℹ️  This build contains placeholder (robotic) voice clips. The game is fully playable; record the human voice to finish it.");
}

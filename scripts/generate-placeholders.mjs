// Generates dev placeholder voice clips with local espeak-ng (Hungarian) +
// ffmpeg for every clip that does not yet have a human recording.
// Human recordings have manifest entries with source:"human" and are NEVER
// overwritten. Placeholders are robotic dev stand-ins only — M4 replaces them.
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { ALL_CLIPS } from "../src/data/clipScript.ts";

const execFileAsync = promisify(execFile);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const audioRoot = join(root, "public/assets/audio");
const tmpDir = join(root, "node_modules/.cache/szovarazs-placeholders");
const manifestPath = join(audioRoot, "manifest.json");
rmSync(tmpDir, { recursive: true, force: true });
mkdirSync(tmpDir, { recursive: true });
mkdirSync(join(audioRoot, "hu"), { recursive: true });

// espeak-ng phoneme mnemonics for each Hungarian grapheme (approximate robotic
// placeholders; real human phonemes come from the recording studio).
const ESPEAK_PHONEME = {
  a: "Q", á: "a:", e: "E", é: "e:", i: "i", í: "i:", o: "o", ó: "o:",
  ö: "Y", ő: "Y", u: "u", ú: "u:", ü: "y", ű: "y:",
  b: "b", c: "ts", cs: "tS", d: "d", dzs: "dZ", f: "f", g: "g", gy: "J",
  h: "h", k: "k", l: "l", m: "m", n: "n", p: "p", r: "r", s: "S", sz: "s",
  t: "t", ty: "c", v: "v", z: "z",
};

let previous = {};
if (existsSync(manifestPath)) {
  try {
    previous = JSON.parse(readFileSync(manifestPath, "utf8")).clips ?? {};
  } catch {
    previous = {};
  }
}

function espeakInput(clip) {
  if (clip.category === "phoneme") {
    const ph = ESPEAK_PHONEME[clip.grapheme];
    if (!ph) throw new Error(`No espeak phoneme mapping for "${clip.grapheme}"`);
    return { text: `[[${ph}]]`, speed: 105, pitch: 60 };
  }
  if (clip.category === "word_slow") return { text: clip.text, speed: 68, pitch: 55 };
  if (clip.category === "word_normal") return { text: clip.text, speed: 128, pitch: 60 };
  return { text: clip.text, speed: 136, pitch: 62 };
}

/** Phonemes: keep the full espeak render (no silence-trimming) + gentle boost/fades. */
const PHONEME_AF = [
  "volume=2.4",
  "alimiter=limit=0.88",
  "afade=t=in:st=0:d=0.004",
  "areverse",
  "afade=t=in:st=0:d=0.008",
  "areverse",
  "apad=pad_dur=0.04",
].join(",");

const AF = [
  "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.02",
  "areverse",
  "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03",
  "areverse",
  "loudnorm=I=-18:TP=-2:LRA=11",
  "afade=t=in:st=0:d=0.006",
  "areverse",
  "afade=t=in:st=0:d=0.008",
  "areverse",
].join(",");
// (Phonemes use PHONEME_AF above so short plosives are never trimmed to silence.)

async function probeDuration(file) {
  try {
    const { stdout } = await execFileAsync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", file]);
    return Number(Number(stdout.trim()).toFixed(2));
  } catch {
    return 0;
  }
}

async function synthPlaceholder(clip) {
  const outFile = join(audioRoot, clip.file);
  mkdirSync(dirname(outFile), { recursive: true });
  const wav = join(tmpDir, clip.file.replace(/[^a-z0-9]/gi, "_") + ".wav");
  const { text, speed, pitch } = espeakInput(clip);
  await execFileAsync("espeak-ng", ["-v", "hu", "-s", String(speed), "-p", String(pitch), "-w", wav, text]);
  const filter = clip.category === "phoneme" ? PHONEME_AF : AF;
  await execFileAsync("ffmpeg", ["-y", "-loglevel", "error", "-i", wav, "-af", filter, "-codec:a", "libmp3lame", "-b:a", "64k", "-ar", "44100", "-ac", "1", outFile]);
  rmSync(wav, { force: true });
  const durationSec = await probeDuration(outFile);
  if (durationSec < 0.08) throw new Error(`Placeholder too short for ${clip.key}: ${durationSec}s`);
  return { file: clip.file, source: "placeholder", category: clip.category, text: clip.text, durationSec };
}

const clipsOut = {};
const queue = [];
for (const clip of ALL_CLIPS) {
  const prev = previous[clip.key];
  const abs = join(audioRoot, clip.file);
  const keepHuman = prev && prev.source === "human" && existsSync(abs) && statSync(abs).size > 200;
  if (keepHuman) {
    clipsOut[clip.key] = {
      ...prev,
      file: clip.file,
      category: clip.category,
      text: clip.text,
      islandId: clip.islandId,
      wordId: clip.wordId,
      grapheme: clip.grapheme,
      durationSec: prev.durationSec ?? (await probeDuration(abs)),
      source: "human",
    };
  } else {
    queue.push({ clip, prev });
  }
}

let done = 0;
let cursor = 0;
const CONCURRENCY = 8;
async function worker() {
  while (cursor < queue.length) {
    const item = queue[cursor];
    cursor += 1;
    const generated = await synthPlaceholder(item.clip);
    clipsOut[item.clip.key] = {
      ...generated,
      islandId: item.clip.islandId,
      wordId: item.clip.wordId,
      grapheme: item.clip.grapheme,
    };
    done += 1;
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));

// Deterministic key order matching ALL_CLIPS.
const ordered = {};
for (const clip of ALL_CLIPS) ordered[clip.key] = clipsOut[clip.key];
writeFileSync(manifestPath, JSON.stringify({ version: 1, clips: ordered }, null, 2) + "\n");

const human = Object.values(ordered).filter((c) => c.source === "human").length;
const placeholder = Object.values(ordered).filter((c) => c.source === "placeholder").length;
console.log(`Audio clips ready: ${human} human, ${placeholder} placeholder (${queue.length} generated this run).`);
console.log("Placeholders are robotic espeak-ng dev stand-ins — replace them with the human voice using: npm run record");

// Generates dev placeholder voice clips with local espeak-ng (Hungarian) +
// ffmpeg for clips that do not already have a human recording.
// Existing manifest entries with source:"human" are NEVER overwritten.
// Placeholders are robotic espeak-ng dev stand-ins.
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, unlinkSync, writeFileSync } from "node:fs";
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
  h: "h", k: "k", l: "l", ly: "j", m: "m", n: "n", p: "p", r: "r", s: "S", sz: "s",
  t: "t", ty: "c", v: "v", z: "z", zs: "Z", ny: "n^",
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

/**
 * Some eSpeak phoneme mnemonics (voiced plosives / affricates) render as pure
 * digital silence. For those we synthesize a short audible consonant burst so
 * the placeholder still demonstrates "sound only after the letter is traced".
 */
const FALLBACK_PHONEME = {
  b: { dur: 0.16, freq: 105, noise: 0.4, lowpass: 650, volume: 2.2 },
  d: { dur: 0.16, freq: 155, noise: 0.45, lowpass: 1300, volume: 2.2 },
  g: { dur: 0.18, freq: 190, noise: 0.5, lowpass: 950, volume: 2.2 },
  gy: { dur: 0.19, freq: 210, noise: 0.6, lowpass: 1700, volume: 2.2 },
  dzs: { dur: 0.24, freq: 175, noise: 0.75, lowpass: 2400, volume: 2.2 },
};
const TARGET_PHONEME_PEAK_DB = -1.5;

function phonemeFilter(gainDb) {
  // Keep the full render (no silence trimming that could cut a plosive) but
  // peak-normalize every phoneme to a consistent, clearly audible level.
  return [
    `volume=${gainDb.toFixed(1)}dB`,
    "alimiter=limit=0.9",
    "afade=t=in:st=0:d=0.004",
    "areverse",
    "afade=t=in:st=0:d=0.008",
    "areverse",
    "apad=pad_dur=0.04",
  ].join(",");
}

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

async function rawMaxVolumeDb(wav) {
  const { stderr } = await execFileAsync("ffmpeg", ["-hide_banner", "-i", wav, "-af", "volumedetect", "-f", "null", "-"]);
  const m = /max_volume:\s*(-?[\d.]+) dB/.exec(stderr);
  return m ? Number(m[1]) : -91;
}

async function synthesizeFallbackPhoneme(grapheme, wav) {
  const spec = FALLBACK_PHONEME[grapheme] ?? { dur: 0.18, freq: 180, noise: 0.5, lowpass: 1200, volume: 2.2 };
  const outAt = spec.dur * 0.35;
  const outDur = spec.dur * 0.65;
  const filter =
    `[0:a]volume=0.8[a];` +
    `[1:a]lowpass=f=${spec.lowpass},highpass=f=70[b];` +
    `[a][b]amix=inputs=2:duration=shortest,` +
    `afade=t=in:st=0:d=0.006,` +
    `afade=t=out:st=${outAt.toFixed(3)}:d=${outDur.toFixed(3)},volume=${spec.volume}`;
  await execFileAsync("ffmpeg", [
    "-y", "-loglevel", "error",
    "-f", "lavfi", "-i", `sine=frequency=${spec.freq}:duration=${spec.dur}`,
    "-f", "lavfi", "-i", `anoisesrc=d=${spec.dur}:c=pink:r=44100:a=0.6`,
    "-filter_complex", filter,
    "-ar", "44100", "-ac", "1", wav,
  ]);
}

async function synthPlaceholder(clip) {
  const outFile = join(audioRoot, clip.file);
  mkdirSync(dirname(outFile), { recursive: true });
  const wav = join(tmpDir, clip.file.replace(/[^a-z0-9]/gi, "_") + ".wav");
  const { text, speed, pitch } = espeakInput(clip);
  await execFileAsync("espeak-ng", ["-v", "hu", "-s", String(speed), "-p", String(pitch), "-w", wav, text]);

  let filter = AF;
  if (clip.category === "phoneme") {
    let peak = await rawMaxVolumeDb(wav);
    if (peak <= -70) {
      // eSpeak rendered this phoneme as silence — synthesize a clear placeholder burst.
      await synthesizeFallbackPhoneme(clip.grapheme, wav);
      peak = await rawMaxVolumeDb(wav);
    }
    if (peak <= -70) throw new Error(`Phoneme placeholder rendered silent for ${clip.key}`);
    const gainDb = Math.max(0, Math.min(30, TARGET_PHONEME_PEAK_DB - peak));
    filter = phonemeFilter(gainDb);
  }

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
// Prune stale voice MP3s for clips no longer in ALL_CLIPS (after all are written).
const expectedVoiceFiles = new Set(ALL_CLIPS.map((c) => join(audioRoot, c.file)));
const huDir = join(audioRoot, "hu");
if (existsSync(huDir)) {
  for (const name of readdirSync(huDir)) {
    const full = join(huDir, name);
    if (name.endsWith(".mp3") && !expectedVoiceFiles.has(full)) unlinkSync(full);
  }
}

console.log(`Audio clips ready: ${human} human, ${placeholder} placeholder (${queue.length} generated this run).`);
console.log("Placeholders are robotic espeak-ng stand-in voice clips.");

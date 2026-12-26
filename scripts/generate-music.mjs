// Procedural gentle music loops (one per island), original & license-free.
// 8 bars of 4/4 each (~20-24s), soft music-box / marimba / pad tones that
// loop seamlessly and automatically duck under speech in the game.
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ISLANDS } from "../src/data/islands.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "public/assets/audio/music");
const tmpDir = join(root, "node_modules/.cache/szovarazs-music");
rmSync(outDir, { recursive: true, force: true });
rmSync(tmpDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
mkdirSync(tmpDir, { recursive: true });

const SR = 44100;
const TAU = Math.PI * 2;
const midi = (n) => 440 * 2 ** ((n - 69) / 12);

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function addTone(buf, startSec, durSec, freq, { vol = 0.2, kind = "bell", attack = 0.008, decay = 0.3, detune = 0 } = {}) {
  const s0 = Math.floor(startSec * SR);
  const n = Math.floor(durSec * SR);
  let phase = 0;
  for (let i = 0; i < n && s0 + i < buf.length; i += 1) {
    const t = i / SR;
    phase += (TAU * freq * (1 + detune)) / SR;
    let s;
    if (kind === "bell") s = Math.sin(phase) * 0.7 + Math.sin(phase * 2.0) * 0.22 + Math.sin(phase * 4.02) * 0.08;
    else if (kind === "marimba") s = Math.sin(phase) * 0.8 + Math.sin(phase * 4.0) * 0.22 * Math.exp(-t * 14);
    else if (kind === "pad") s = Math.sin(phase) * 0.6 + Math.sin(phase * 1.5) * 0.18 + Math.sin(phase * 2) * 0.1;
    else if (kind === "bass") s = Math.sin(phase) * 0.85 + Math.sin(phase * 2) * 0.1;
    else s = Math.sin(phase);
    let env;
    if (kind === "pad") {
      const a = Math.min(1, t / attack);
      const r = Math.min(1, (durSec - t) / Math.min(0.5, durSec * 0.3));
      env = a * r * (0.85 + 0.15 * Math.sin(TAU * 0.22 * t));
    } else if (kind === "bass") {
      env = Math.min(1, t / attack) * Math.exp(-t / (decay * 2.2));
    } else {
      env = (t < attack ? t / attack : 1) * Math.exp(-t / decay);
    }
    buf[s0 + i] += s * env * vol;
  }
}

// Island music personalities
const STYLES = {
  otthon: { root: 60, bpm: 84, lead: "bell", seed: 11, chords: [[0, 4, 7, 12], [9, 12, 16, 19], [5, 9, 12, 16], [7, 11, 14, 19]], notesOnly: false },
  allatok: { root: 55, bpm: 92, lead: "marimba", seed: 22, chords: [[0, 4, 7, 12], [5, 9, 12, 17], [7, 11, 14, 19], [0, 4, 7, 12]], notesOnly: false },
  finomsagok: { root: 62, bpm: 88, lead: "bell", seed: 33, chords: [[0, 4, 7, 11], [5, 9, 12, 16], [9, 12, 16, 19], [7, 11, 14, 17]], notesOnly: false },
  termeszet: { root: 57, bpm: 78, lead: "bell", seed: 44, chords: [[0, 4, 7, 14], [5, 9, 12, 16], [0, 4, 7, 14], [7, 11, 14, 19]], notesOnly: false },
  jatekok: { root: 60, bpm: 98, lead: "marimba", seed: 55, chords: [[0, 4, 7, 12], [7, 11, 14, 19], [9, 12, 16, 19], [5, 9, 12, 16]], notesOnly: false },
  ruhak: { root: 65, bpm: 86, lead: "bell", seed: 66, chords: [[0, 4, 7, 12], [9, 12, 16, 19], [5, 9, 12, 16], [7, 11, 14, 19]], notesOnly: false },
  afrika: { root: 58, bpm: 96, lead: "marimba", seed: 77, chords: [[0, 4, 7, 12], [7, 11, 14, 19], [5, 9, 12, 16], [0, 4, 7, 14]], notesOnly: false },
  damerika: { root: 60, bpm: 90, lead: "marimba", seed: 88, chords: [[0, 4, 7, 12], [5, 9, 12, 17], [9, 12, 16, 19], [7, 11, 14, 19]], notesOnly: false },
  azsia: { root: 62, bpm: 82, lead: "bell", seed: 99, chords: [[0, 4, 7, 14], [5, 9, 12, 16], [7, 11, 14, 19], [0, 4, 7, 11]], notesOnly: false },
  ausztralia: { root: 55, bpm: 94, lead: "bell", seed: 110, chords: [[0, 4, 7, 12], [9, 12, 16, 19], [7, 11, 14, 19], [5, 9, 12, 16]], notesOnly: false },
};

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19];
const BAR_BEATS = 4;
const TOTAL_BARS = 8;

for (const island of ISLANDS) {
  const st = STYLES[island.id];
  const beat = 60 / st.bpm;
  const totalSec = TOTAL_BARS * BAR_BEATS * beat;
  const buf = new Float32Array(Math.ceil(totalSec * SR));
  const rand = rng(st.seed);
  let melodyCursor = 3;

  for (let bar = 0; bar < TOTAL_BARS; bar += 1) {
    const barStart = bar * BAR_BEATS * beat;
    const chord = st.chords[bar % st.chords.length];
    const secondHalf = bar >= 4;

    // Soft pad bed
    for (const semi of chord.slice(0, 3)) {
      addTone(buf, barStart, BAR_BEATS * beat * 1.02, midi(st.root - 12 + semi), { vol: 0.055, kind: "pad", attack: 0.5, decay: 1 });
    }
    // Gentle bass on beats 1 and 3
    addTone(buf, barStart, beat * 1.6, midi(st.root - 24 + chord[0]), { vol: 0.16, kind: "bass", attack: 0.02, decay: 0.5 });
    addTone(buf, barStart + 2 * beat, beat * 1.2, midi(st.root - 24 + chord[2]), { vol: 0.1, kind: "bass", attack: 0.02, decay: 0.4 });

    // Arpeggio accompaniment in eighth notes (soft)
    for (let step = 0; step < 8; step += 1) {
      if (step % 2 === 1 && rand() < 0.35) continue;
      const semi = chord[(step + bar) % chord.length];
      const octave = step % 4 === 3 ? 12 : 0;
      addTone(buf, barStart + step * (beat / 2), beat * 1.6, midi(st.root - 12 + semi + octave), {
        vol: 0.075,
        kind: "marimba",
        attack: 0.004,
        decay: 0.16,
      });
    }

    // Sparse sweet melody on top
    for (let step = 0; step < 8; step += 1) {
      const t = barStart + step * (beat / 2);
      const density = secondHalf ? 0.52 : 0.38;
      if (rand() > density) continue;
      const semi = rand() < 0.55 ? chord[Math.floor(rand() * chord.length)] : PENTA[Math.floor(rand() * PENTA.length)];
      const octave = rand() < 0.6 ? 24 : 12;
      // Slight pentatonic shaping around the chord tone
      addTone(buf, t, beat * 1.7, midi(st.root + octave + semi), {
        vol: secondHalf ? 0.16 : 0.13,
        kind: st.lead,
        attack: 0.006,
        decay: st.lead === "bell" ? 0.34 : 0.24,
      });
      melodyCursor += 1;
    }
  }
  void melodyCursor;

  // Normalize to a gentle level & edge-fade both ends for seamless loop.
  let max = 0;
  for (const v of buf) max = Math.max(max, Math.abs(v));
  const gain = 0.72 / (max || 1);
  for (let i = 0; i < buf.length; i += 1) buf[i] *= gain;
  const fade = Math.floor(0.5 * SR); // half-second fade-in/out matching loop restart
  for (let i = 0; i < fade; i += 1) {
    const k = i / fade;
    buf[i] *= k;
    buf[buf.length - 1 - i] *= k;
  }

  const wavPath = join(tmpDir, `${island.id}.wav`);
  const mp3Path = join(outDir, `${island.id}.mp3`);
  const n = buf.length;
  const wav = Buffer.alloc(44 + n * 2);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + n * 2, 4);
  wav.write("WAVE", 8);
  wav.write("fmt ", 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(SR, 24);
  wav.writeUInt32LE(SR * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i += 1) wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, buf[i])) * 32767), 44 + i * 2);
  writeFileSync(wavPath, wav);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", wavPath, "-codec:a", "libmp3lame", "-b:a", "64k", "-ar", "44100", "-ac", "1", mp3Path]);
  console.log(`music/${island.id}.mp3  ${totalSec.toFixed(1)}s  ${(buf.length / SR).toFixed(2)}s loop`);
}
rmSync(tmpDir, { recursive: true, force: true });

// Procedural sound-effect synthesizer (original, license-free audio).
// Writes public/assets/audio/sfx/<name>.mp3 for UI feedback + every word's
// signature sound. Uses ffmpeg libmp3lame (verified installed locally).
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { WORDS } from "../src/data/words.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "public/assets/audio/sfx");
const tmpDir = join(root, "node_modules/.cache/szovarazs-sfx");
rmSync(outDir, { recursive: true, force: true });
rmSync(tmpDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
mkdirSync(tmpDir, { recursive: true });

const SR = 44100;
const TAU = Math.PI * 2;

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

function makeBuf(sec) {
  return new Float32Array(Math.max(1, Math.floor(sec * SR)));
}

/** Add a pitch-swept tone with exponential decay envelope. */
function tone(buf, start, dur, f0, f1, opts = {}) {
  const { vol = 0.4, type = "sine", attack = 0.006, decay = 0.18, hold = 0, vibrato = 0, vibRate = 7 } = opts;
  const s0 = Math.floor(start * SR);
  const n = Math.floor(dur * SR);
  let phase = 0;
  for (let i = 0; i < n && s0 + i < buf.length; i += 1) {
    const t = i / SR;
    const k = dur > 0 ? t / dur : 1;
    const f = f0 + (f1 - f0) * k;
    const vib = vibrato ? 1 + Math.sin(TAU * vibRate * t) * vibrato : 1;
    phase += (TAU * f * vib) / SR;
    let s = Math.sin(phase);
    if (type === "tri") s = (2 / Math.PI) * Math.asin(Math.sin(phase));
    else if (type === "saw") s = 0.6 * ((phase / Math.PI) % 2) - 0.3;
    else if (type === "square") s = Math.sin(phase) >= 0 ? 0.6 : -0.6;
    else if (type === "bell") s = Math.sin(phase) * 0.62 + Math.sin(phase * 2.76) * 0.26 + Math.sin(phase * 5.4) * 0.12;
    const env = t < attack ? t / attack : hold && t < attack + hold ? 1 : Math.exp(-(t - attack - hold) / decay);
    buf[s0 + i] += s * env * vol;
  }
}

/** Add filtered noise burst. mode: lp | hp | bp-ish (lp then subtract hp). */
function noise(buf, start, dur, opts = {}) {
  const { vol = 0.25, cutoff = 1200, glideTo = cutoff, q = 0.5, attack = 0.01, decay = 0.2, seed = 1 } = opts;
  const r = rng(seed);
  const s0 = Math.floor(start * SR);
  const n = Math.floor(dur * SR);
  let lp = 0;
  let hp = 0;
  for (let i = 0; i < n && s0 + i < buf.length; i += 1) {
    const t = i / SR;
    const k = dur > 0 ? t / dur : 1;
    const cut = cutoff + (glideTo - cutoff) * k;
    const a = Math.min(0.98, 1 - Math.exp((-TAU * cut) / SR));
    const x = r() * 2 - 1;
    lp += a * (x - lp);
    // simple highpass contribution based on slower envelope of lp to create band feel
    hp += (lp - hp) * 0.08;
    const band = lp - hp * (1 - q);
    const env = t < attack ? t / attack : Math.exp(-(t - attack) / decay);
    buf[s0 + i] += band * env * vol;
  }
}

function normalize(buf, peak = 0.82) {
  let max = 0;
  for (const v of buf) max = Math.max(max, Math.abs(v));
  if (max > 0) {
    const g = peak / max;
    for (let i = 0; i < buf.length; i += 1) buf[i] *= g;
  }
  // tiny edge fade
  const fade = Math.min(400, Math.floor(buf.length / 12));
  for (let i = 0; i < fade; i += 1) {
    const k = i / fade;
    buf[i] *= k;
    buf[buf.length - 1 - i] *= k;
  }
  return buf;
}

function writeMp3(name, buf) {
  normalize(buf);
  const wavPath = join(tmpDir, `${name}.wav`);
  const mp3Path = join(outDir, `${name}.mp3`);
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
  for (let i = 0; i < n; i += 1) {
    const v = Math.max(-1, Math.min(1, buf[i]));
    wav.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  writeFileSync(wavPath, wav);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", wavPath, "-codec:a", "libmp3lame", "-b:a", "96k", "-ar", "44100", "-ac", "1", mp3Path]);
}

const arp = (buf, notes, step, dur, type = "bell", vol = 0.32) => notes.forEach((f, i) => tone(buf, i * step, dur, f, f, { type, vol, decay: dur * 0.45 }));

// ── UI sounds (12) ──────────────────────────────────────────────────────────
const UI = {
  ui_sparkle() {
    const b = makeBuf(0.7);
    arp(b, [1046, 1318, 1568, 2093, 2637], 0.075, 0.34, "sine", 0.3);
    noise(b, 0.05, 0.5, { vol: 0.06, cutoff: 6000, decay: 0.2, seed: 4 });
    return b;
  },
  ui_pop() {
    const b = makeBuf(0.18);
    tone(b, 0, 0.14, 620, 180, { vol: 0.5, decay: 0.05 });
    return b;
  },
  ui_hatch() {
    const b = makeBuf(0.95);
    tone(b, 0, 0.16, 500, 140, { vol: 0.55, decay: 0.06 });
    noise(b, 0.02, 0.35, { vol: 0.22, cutoff: 3500, glideTo: 900, decay: 0.12, seed: 9 });
    arp(b, [784, 1046, 1318, 1568, 2093], 0.09, 0.45, "bell", 0.3);
    noise(b, 0.25, 0.5, { vol: 0.07, cutoff: 7000, decay: 0.22, seed: 12 });
    return b;
  },
  ui_bloom() {
    const b = makeBuf(0.55);
    tone(b, 0, 0.24, 494, 660, { vol: 0.34, decay: 0.14 });
    tone(b, 0.12, 0.34, 880, 1175, { vol: 0.32, type: "bell", decay: 0.16 });
    noise(b, 0, 0.3, { vol: 0.08, cutoff: 5000, decay: 0.12, seed: 3 });
    return b;
  },
  ui_oops() {
    const b = makeBuf(0.42);
    tone(b, 0, 0.16, 392, 370, { vol: 0.3, type: "tri", decay: 0.08 });
    tone(b, 0.14, 0.22, 330, 294, { vol: 0.28, type: "tri", decay: 0.11 });
    return b;
  },
  ui_button() {
    const b = makeBuf(0.14);
    tone(b, 0, 0.06, 980, 760, { vol: 0.35, decay: 0.025 });
    tone(b, 0, 0.1, 320, 260, { vol: 0.25, decay: 0.05 });
    return b;
  },
  ui_correct() {
    const b = makeBuf(0.8);
    arp(b, [523, 659, 784, 1046], 0.085, 0.45, "tri", 0.32);
    noise(b, 0.2, 0.4, { vol: 0.06, cutoff: 6000, decay: 0.18, seed: 8 });
    return b;
  },
  ui_zzz() {
    const b = makeBuf(1.1);
    noise(b, 0, 0.85, { vol: 0.14, cutoff: 500, glideTo: 900, attack: 0.25, decay: 0.45, seed: 5 });
    tone(b, 0.1, 0.6, 196, 180, { vol: 0.14, type: "tri", attack: 0.2, decay: 0.35, vibrato: 0.01 });
    return b;
  },
  ui_island() {
    const b = makeBuf(1.7);
    arp(b, [392, 523, 659, 784, 1046], 0.11, 0.6, "tri", 0.34);
    noise(b, 0.35, 0.9, { vol: 0.07, cutoff: 6500, decay: 0.4, seed: 21 });
    tone(b, 0.5, 0.9, 1568, 1568, { vol: 0.16, type: "bell", decay: 0.4 });
    return b;
  },
  ui_round() {
    const b = makeBuf(1.25);
    arp(b, [523, 659, 784, 1046, 1318], 0.08, 0.5, "bell", 0.3);
    noise(b, 0.15, 0.8, { vol: 0.07, cutoff: 7000, decay: 0.35, seed: 15 });
    return b;
  },
  ui_page() {
    const b = makeBuf(0.3);
    noise(b, 0, 0.22, { vol: 0.3, cutoff: 2600, glideTo: 5200, attack: 0.04, decay: 0.09, seed: 7 });
    return b;
  },
  ui_stamp() {
    const b = makeBuf(0.35);
    tone(b, 0, 0.14, 220, 120, { vol: 0.5, decay: 0.05 });
    noise(b, 0.01, 0.1, { vol: 0.2, cutoff: 1800, decay: 0.04, seed: 2 });
    tone(b, 0.1, 0.22, 1568, 1568, { vol: 0.2, type: "bell", decay: 0.09 });
    return b;
  },
};

// ── 48 word signature sounds ────────────────────────────────────────────────
const WORD_SFX = {
  twinkle(b) { arp(b, [523, 659, 784], 0.1, 0.5, "bell", 0.32); noise(b, 0.1, 0.5, { vol: 0.06, cutoff: 6000, decay: 0.2, seed: 1 }); },
  boing(b) { tone(b, 0, 0.55, 300, 130, { vol: 0.5, type: "sine", decay: 0.22, vibrato: 0.12, vibRate: 13 }); },
  giggle(b) { [620, 760, 900, 820].forEach((f, i) => tone(b, i * 0.09, 0.11, f, f * 1.15, { vol: 0.35, type: "tri", decay: 0.05 })); },
  meow(b) {
    tone(b, 0, 0.55, 640, 980, { vol: 0.36, type: "saw", attack: 0.04, decay: 0.18, vibrato: 0.03, vibRate: 6 });
    tone(b, 0.28, 0.36, 980, 620, { vol: 0.34, type: "saw", attack: 0.02, decay: 0.16, vibrato: 0.03, vibRate: 6 });
    noise(b, 0, 0.5, { vol: 0.05, cutoff: 1800, glideTo: 900, attack: 0.05, decay: 0.2, seed: 3 });
  },
  bubble(b) { [0, 0.14, 0.27, 0.36].forEach((s, i) => tone(b, s, 0.1, 240 + i * 90, 520 + i * 130, { vol: 0.42, decay: 0.04 })); },
  brush(b) { for (let i = 0; i < 2; i += 1) noise(b, i * 0.2, 0.18, { vol: 0.32, cutoff: 3200, glideTo: 1800, attack: 0.03, decay: 0.06, seed: 4 + i }); },
  clink(b) { tone(b, 0, 0.28, 2093, 2093, { vol: 0.3, type: "bell", decay: 0.07 }); tone(b, 0.01, 0.24, 3136, 3136, { vol: 0.2, decay: 0.06 }); },
  shine(b) { arp(b, [784, 988, 1175, 1568], 0.09, 0.55, "bell", 0.3); noise(b, 0.1, 0.55, { vol: 0.05, cutoff: 7000, decay: 0.25, seed: 5 }); },
  clop(b) { [0, 0.12, 0.24, 0.36].forEach((s, i) => { tone(b, s, 0.08, 300 + (i % 2) * 40, 180, { vol: 0.42, decay: 0.03 }); noise(b, s, 0.05, { vol: 0.2, cutoff: 1400, decay: 0.018, seed: 10 + i }); }); },
  honk(b) { [0, 0.22].forEach((s) => { tone(b, s, 0.2, 420, 300, { vol: 0.36, type: "saw", decay: 0.09, vibrato: 0.02 }); tone(b, s, 0.2, 840, 600, { vol: 0.16, type: "tri", decay: 0.09 }); }); },
  ribbit(b) { for (let k = 0; k < 2; k += 1) { tone(b, k * 0.28, 0.18, 120, 86, { vol: 0.42, type: "saw", decay: 0.09, vibrato: 0.16, vibRate: 32 }); noise(b, k * 0.28, 0.16, { vol: 0.14, cutoff: 700, decay: 0.08, seed: 20 + k }); } },
  yip(b) { [0, 0.16].forEach((s) => tone(b, s, 0.12, 760, 1260, { vol: 0.36, type: "tri", decay: 0.045 })); },
  nibble(b) { for (let i = 0; i < 6; i += 1) noise(b, i * 0.06, 0.045, { vol: 0.36, cutoff: 2600 + i * 300, decay: 0.015, seed: 30 + i }); tone(b, 0.08, 0.3, 1320, 1568, { vol: 0.14, type: "bell", decay: 0.1 }); },
  screech(b) { tone(b, 0, 0.5, 2350, 1500, { vol: 0.26, type: "tri", decay: 0.2, vibrato: 0.05, vibRate: 18 }); noise(b, 0.05, 0.45, { vol: 0.1, cutoff: 3200, glideTo: 1800, decay: 0.18, seed: 33 }); },
  grunt(b) { tone(b, 0, 0.5, 150, 110, { vol: 0.42, type: "saw", decay: 0.2, vibrato: 0.14, vibRate: 24 }); noise(b, 0, 0.4, { vol: 0.1, cutoff: 600, decay: 0.18, seed: 36 }); },
  fanfare(b) { arp(b, [523, 659, 784, 1046, 1318], 0.085, 0.55, "bell", 0.3); noise(b, 0.2, 0.6, { vol: 0.06, cutoff: 6500, decay: 0.25, seed: 38 }); },
  crunch(b) { [0, 0.14].forEach((s, i) => { noise(b, s, 0.13, { vol: 0.4, cutoff: 1700 - i * 300, decay: 0.045, seed: 40 + i }); tone(b, s, 0.07, 190 - i * 30, 110, { vol: 0.18, decay: 0.03 }); }); },
  plop(b) { tone(b, 0, 0.22, 340, 120, { vol: 0.5, decay: 0.07 }); noise(b, 0.02, 0.12, { vol: 0.1, cutoff: 800, decay: 0.04, seed: 42 }); },
  berry(b) { noise(b, 0, 0.12, { vol: 0.26, cutoff: 1600, glideTo: 900, decay: 0.04, seed: 43 }); tone(b, 0.06, 0.22, 660, 990, { vol: 0.32, type: "bell", decay: 0.08 }); },
  ding(b) { tone(b, 0, 0.75, 1318, 1318, { vol: 0.34, type: "bell", decay: 0.26 }); tone(b, 0, 0.6, 2637, 2637, { vol: 0.14, decay: 0.18 }); },
  bloop(b) { tone(b, 0, 0.16, 240, 720, { vol: 0.46, decay: 0.05 }); tone(b, 0.2, 0.2, 300, 880, { vol: 0.38, decay: 0.06 }); },
  shaker(b) { for (let i = 0; i < 7; i += 1) noise(b, i * 0.055 + (i % 2) * 0.012, 0.06, { vol: 0.22 + (i % 3) * 0.04, cutoff: 5800, decay: 0.02, seed: 50 + i }); },
  thump(b) { tone(b, 0, 0.32, 120, 62, { vol: 0.56, decay: 0.1 }); noise(b, 0, 0.12, { vol: 0.18, cutoff: 500, decay: 0.04, seed: 54 }); },
  pssh(b) { noise(b, 0, 0.75, { vol: 0.34, cutoff: 5200, glideTo: 3200, attack: 0.08, decay: 0.32, seed: 55 }); },
  slime(b) { tone(b, 0, 0.55, 200, 330, { vol: 0.24, type: "tri", decay: 0.24, vibrato: 0.03, vibRate: 5 }); noise(b, 0, 0.5, { vol: 0.14, cutoff: 700, glideTo: 1200, attack: 0.08, decay: 0.2, seed: 56 }); },
  squish(b) { noise(b, 0, 0.2, { vol: 0.34, cutoff: 1200, glideTo: 600, decay: 0.06, seed: 57 }); tone(b, 0.1, 0.16, 300, 520, { vol: 0.3, decay: 0.05 }); },
  bloom(b) { arp(b, [523, 659, 784, 1046], 0.085, 0.5, "sine", 0.3); noise(b, 0.05, 0.5, { vol: 0.06, cutoff: 5000, decay: 0.2, seed: 58 }); },
  rustle(b) { for (let i = 0; i < 5; i += 1) noise(b, i * 0.075, 0.09, { vol: 0.2 + (i % 2) * 0.07, cutoff: 3400 + (i % 3) * 500, decay: 0.03, seed: 60 + i }); },
  rain(b) { noise(b, 0, 1.25, { vol: 0.22, cutoff: 3600, glideTo: 3000, attack: 0.12, decay: 0.9, seed: 66 }); for (let i = 0; i < 12; i += 1) tone(b, 0.08 + i * 0.09, 0.05, 900 + (i % 4) * 220, 700, { vol: 0.07, decay: 0.02 }); },
  wind(b) { noise(b, 0, 1.25, { vol: 0.34, cutoff: 500, glideTo: 1400, attack: 0.35, decay: 1.4, seed: 67 }); noise(b, 0.35, 0.8, { vol: 0.16, cutoff: 1300, glideTo: 650, attack: 0.2, decay: 0.7, seed: 68 }); },
  snow(b) { noise(b, 0, 0.9, { vol: 0.2, cutoff: 5200, glideTo: 4200, attack: 0.15, decay: 0.45, seed: 69 }); arp(b, [1568, 2093, 2637], 0.14, 0.4, "bell", 0.16); },
  knock(b) { [0, 0.14].forEach((s, i) => { tone(b, s, 0.1, 430 - i * 30, 380 - i * 30, { vol: 0.42, type: "tri", decay: 0.035 }); noise(b, s, 0.05, { vol: 0.16, cutoff: 1500, decay: 0.02, seed: 70 + i }); }); },
  bounce(b) { [0, 0.22].forEach((s, i) => tone(b, s, 0.24 - i * 0.05, 190 + i * 30, 360 - i * 20, { vol: 0.46, decay: 0.09, vibrato: 0.06, vibRate: 10 })); },
  bark(b) { [0, 0.2].forEach((s, i) => { tone(b, s, 0.13, 260 - i * 20, 170, { vol: 0.42, type: "saw", attack: 0.01, decay: 0.045, vibrato: 0.04, vibRate: 22 }); noise(b, s, 0.1, { vol: 0.16, cutoff: 1100, decay: 0.04, seed: 74 + i }); }); },
  ting(b) { tone(b, 0, 0.8, 2093, 2093, { vol: 0.26, type: "bell", decay: 0.26 }); tone(b, 0.05, 0.7, 3136, 3136, { vol: 0.14, decay: 0.2 }); },
  swing(b) { noise(b, 0, 0.85, { vol: 0.3, cutoff: 700, glideTo: 1800, attack: 0.3, decay: 0.4, seed: 76 }); tone(b, 0.1, 0.6, 300, 420, { vol: 0.16, type: "tri", attack: 0.2, decay: 0.3, vibrato: 0.03 }); },
  slide(b) { tone(b, 0, 0.75, 980, 320, { vol: 0.36, type: "tri", decay: 0.42, vibrato: 0.015 }); arp(b, [1046, 1318], 0.08, 0.4, "bell", 0.16); },
  squeak(b) { [0, 0.22].forEach((s) => { tone(b, s, 0.14, 880, 1500, { vol: 0.32, type: "tri", decay: 0.05 }); tone(b, s + 0.1, 0.12, 1500, 900, { vol: 0.26, type: "tri", decay: 0.05 }); }); },
  drum(b) { tone(b, 0, 0.34, 150, 58, { vol: 0.6, decay: 0.1 }); tone(b, 0, 0.2, 240, 180, { vol: 0.22, decay: 0.06 }); noise(b, 0, 0.08, { vol: 0.2, cutoff: 1300, decay: 0.03, seed: 80 }); },
  horn(b) { [0, 0.24].forEach((s, i) => { const f = i === 0 ? 440 : 554; tone(b, s, 0.22, f, f, { vol: 0.34, type: "saw", hold: 0.12, decay: 0.08, vibrato: 0.015, vibRate: 9 }); tone(b, s, 0.22, f * 2, f * 2, { vol: 0.1, type: "tri", hold: 0.1, decay: 0.08 }); }); },
  zip(b) { for (let i = 0; i < 18; i += 1) noise(b, i * 0.022, 0.025, { vol: 0.22 + (i % 3) * 0.05, cutoff: 2200 + i * 160, decay: 0.008, seed: 82 + i }); },
  pat(b) { noise(b, 0, 0.1, { vol: 0.32, cutoff: 1300, decay: 0.03, seed: 90 }); tone(b, 0.02, 0.14, 300, 170, { vol: 0.36, decay: 0.05 }); },
  swish(b) { noise(b, 0, 0.5, { vol: 0.32, cutoff: 1000, glideTo: 4000, attack: 0.14, decay: 0.16, seed: 91 }); },
  tip(b) { tone(b, 0, 0.07, 1100, 900, { vol: 0.3, decay: 0.025 }); tone(b, 0.12, 0.26, 1760, 1760, { vol: 0.28, type: "bell", decay: 0.08 }); },
  clap(b) { [0, 0.15].forEach((s, i) => noise(b, s, 0.12, { vol: 0.42, cutoff: 1500 + i * 200, decay: 0.035, seed: 93 + i })); },
  twirl(b) { noise(b, 0, 0.55, { vol: 0.24, cutoff: 1200, glideTo: 3600, attack: 0.14, decay: 0.18, seed: 95 }); arp(b, [784, 1046, 1318], 0.1, 0.4, "bell", 0.2); },
  step(b) { [0, 0.18].forEach((s) => { tone(b, s, 0.11, 170, 90, { vol: 0.42, decay: 0.035 }); noise(b, s, 0.05, { vol: 0.14, cutoff: 900, decay: 0.02, seed: 97 }); }); },
  tickle(b) { [0, 0.08, 0.17, 0.25, 0.33].forEach((s, i) => tone(b, s, 0.08, 900 + (i % 2) * 260, 1250 - (i % 2) * 100, { vol: 0.26, type: "tri", decay: 0.035 })); },
};

const SFX_DUR = {
  twinkle: 0.9, boing: 0.6, giggle: 0.55, meow: 0.75, bubble: 0.6, brush: 0.55, clink: 0.35, shine: 0.9,
  clop: 0.55, honk: 0.55, ribbit: 0.65, yip: 0.4, nibble: 0.6, screech: 0.65, grunt: 0.65, fanfare: 0.95,
  crunch: 0.38, plop: 0.3, berry: 0.38, ding: 0.85, bloop: 0.5, shaker: 0.5, thump: 0.42, pssh: 0.85,
  slime: 0.7, squish: 0.4, bloom: 0.8, rustle: 0.55, rain: 1.35, wind: 1.35, snow: 1.05, knock: 0.33,
  bounce: 0.55, bark: 0.45, ting: 0.9, swing: 0.95, slide: 0.88, squeak: 0.5, drum: 0.42, horn: 0.55,
  zip: 0.55, pat: 0.26, swish: 0.6, tip: 0.45, clap: 0.4, twirl: 0.68, step: 0.4, tickle: 0.5,
};

const manifest = {};
let count = 0;
for (const [name, build] of Object.entries(UI)) {
  const durMap = { ui_sparkle: 0.7, ui_pop: 0.18, ui_hatch: 0.95, ui_bloom: 0.55, ui_oops: 0.42, ui_button: 0.14, ui_correct: 0.8, ui_zzz: 1.1, ui_island: 1.7, ui_round: 1.25, ui_page: 0.3, ui_stamp: 0.35 };
  // UI builders allocate and return their own buffer (word builders mutate the passed one).
  const b = build(makeBuf(durMap[name] ?? 0.6)) ?? makeBuf(durMap[name] ?? 0.6);
  writeMp3(name, b);
  manifest[name] = { dur: +(b.length / SR).toFixed(2) };
  count += 1;
}
for (const word of WORDS) {
  const build = WORD_SFX[word.sfx];
  if (!build) throw new Error(`Missing SFX recipe for ${word.sfx}`);
  const b = makeBuf(SFX_DUR[word.sfx] ?? 0.7);
  build(b);
  writeMp3(word.sfx, b);
  manifest[word.sfx] = { dur: +(b.length / SR).toFixed(2), word: word.id };
  count += 1;
}
for (const id of ["void"]) void id;
rmSync(tmpDir, { recursive: true, force: true });
console.log(`Generated ${count} SFX mp3 files (${Object.keys(UI).length} UI + ${WORDS.length} word signatures)`);

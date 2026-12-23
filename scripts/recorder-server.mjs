// Dev-only guided Hungarian voice-recording studio server.
// Run: npm run record   → opens http://localhost:5179
// Captures raw takes into voice-takes/ (gitignored), normalizes via ffmpeg
// into public/assets/audio/hu/*.mp3 and updates audio manifest provenance.
// Never shipped in the kid-facing PWA bundle.
import http from "node:http";
import { spawn, execFile } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { ALL_CLIPS, CLIP_BY_KEY, UI_CLIPS } from "../src/data/clipScript.ts";
import { WORDS, WORD_BY_ID } from "../src/data/words.ts";
import { ISLANDS, ISLAND_BY_ID } from "../src/data/islands.ts";

const execFileAsync = promisify(execFile);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const AUDIO_ROOT = join(root, "public/assets/audio");
const MANIFEST_PATH = join(AUDIO_ROOT, "manifest.json");
const TAKES_DIR = join(root, "voice-takes");
const WEB_DIR = join(root, "scripts/recorder");
const PORT = Number(process.env.RECORD_PORT || 5179);
const HOST = "127.0.0.1";
mkdirSync(TAKES_DIR, { recursive: true });

function loadManifest() {
  try {
    return JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
  } catch {
    return { version: 1, clips: {} };
  }
}

function saveManifest(manifest) {
  writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + "\n");
}

function scriptPayload() {
  const manifest = loadManifest();
  const clips = ALL_CLIPS.map((clip) => {
    const entry = manifest.clips?.[clip.key] ?? {};
    const word = clip.wordId ? WORD_BY_ID[clip.wordId] : undefined;
    const island = clip.islandId ? ISLAND_BY_ID[clip.islandId] : undefined;
    const abs = join(AUDIO_ROOT, clip.file);
    const exists = existsSync(abs) && statSync(abs).size > 200;
    return {
      key: clip.key,
      category: clip.category,
      text: clip.text,
      hint: clip.hint,
      file: clip.file,
      islandId: clip.islandId ?? null,
      islandName: island?.nameHu ?? null,
      wordText: word?.text ?? null,
      grapheme: clip.grapheme ?? null,
      maxDurationMs: clip.maxDurationMs,
      source: exists ? (entry.source === "human" ? "human" : "placeholder") : "missing",
      durationSec: entry.durationSec ?? null,
      recordedAt: entry.recordedAt ?? null,
      audioUrl: exists ? `./audio/${clip.file}?v=${encodeURIComponent(entry.recordedAt ?? "ph")}` : null,
    };
  });
  const groups = [];
  groups.push({
    id: "ui",
    title: "Hangok a játékból (Szikra és a feladatok)",
    clipKeys: ALL_CLIPS.filter((c) => c.category === "ui").map((c) => c.key),
  });
  // Each grapheme phoneme belongs to the island whose words introduce it first.
  const phonemeIsland = new Map();
  for (const word of WORDS) {
    for (const grapheme of word.graphemes) {
      if (!phonemeIsland.has(grapheme)) phonemeIsland.set(grapheme, word.islandId);
    }
  }
  for (const island of ISLANDS) {
    const phonemes = [...phonemeIsland.entries()].filter(([, islandId]) => islandId === island.id).map(([grapheme]) => `ph:${grapheme}`);
    const words = WORDS.filter((w) => w.islandId === island.id).flatMap((w) => [`word:${w.id}:slow`, `word:${w.id}:normal`, `word:${w.id}:phrase`]);
    groups.push({
      id: `island:${island.id}`,
      title: `${island.index + 1}. sziget — ${island.nameHu}`,
      clipKeys: [...phonemes, ...words],
    });
  }
  return { clips, groups, totals: { total: clips.length, human: clips.filter((c) => c.source === "human").length, placeholder: clips.filter((c) => c.source === "placeholder").length, missing: clips.filter((c) => c.source === "missing").length } };
}

const PHONEME_FILTER = [
  "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.02",
  "areverse",
  "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03",
  "areverse",
  "dynaudnorm=f=180:g=9:p=0.9",
  "alimiter=limit=0.88",
  "afade=t=in:st=0:d=0.006",
  "areverse",
  "afade=t=in:st=0:d=0.008",
  "areverse",
].join(",");

const SPEECH_FILTER = [
  "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03",
  "areverse",
  "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05",
  "areverse",
  "loudnorm=I=-16:TP=-1.5:LRA=11",
  "afade=t=in:st=0:d=0.008",
  "areverse",
  "afade=t=in:st=0:d=0.012",
  "areverse",
].join(",");

async function probeDuration(file) {
  try {
    const { stdout } = await execFileAsync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", file]);
    return Number(Number(stdout.trim()).toFixed(2));
  } catch {
    return 0;
  }
}

const MIME_EXT = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/wave": "wav",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
};

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(body);
}

function readBody(req, maxBytes = 30 * 1024 * 1024) {
  return new Promise((resolvePromise, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error("A felvétel túl nagy."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolvePromise(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

async function handleSave(req, res, url) {
  const key = url.searchParams.get("key") ?? "";
  const clip = CLIP_BY_KEY[key];
  if (!clip) return sendJson(res, 400, { ok: false, error: "Ismeretlen hangkulcs." });
  const rawBuf = await readBody(req);
  if (rawBuf.length < 300) return sendJson(res, 400, { ok: false, error: "A felvétel üres lett. Próbáld újra!" });
  const contentType = (req.headers["content-type"] ?? "audio/webm").split(";")[0].trim();
  const ext = MIME_EXT[contentType] ?? "webm";
  const slug = clip.file.replace(/[^a-zA-Z0-9]+/g, "_");
  const rawPath = join(TAKES_DIR, `${slug}.${ext}`);
  writeFileSync(rawPath, rawBuf);

  const outFile = join(AUDIO_ROOT, clip.file);
  mkdirSync(dirname(outFile), { recursive: true });
  const tmpOut = outFile + ".tmp.mp3";
  const filter = clip.category === "phoneme" ? PHONEME_FILTER : SPEECH_FILTER;
  try {
    await execFileAsync("ffmpeg", ["-y", "-loglevel", "error", "-i", rawPath, "-af", filter, "-codec:a", "libmp3lame", "-b:a", "96k", "-ar", "44100", "-ac", "1", tmpOut]);
  } catch (err) {
    rmSync(tmpOut, { force: true });
    return sendJson(res, 422, { ok: false, error: "A hang feldolgozása nem sikerült. Próbáld újra felvenni!", detail: String(err?.stderr ?? err).slice(0, 300) });
  }
  const durationSec = await probeDuration(tmpOut);
  if (durationSec < 0.08) {
    rmSync(tmpOut, { force: true });
    return sendJson(res, 422, { ok: false, error: "Túl rövid vagy néma felvétel. Vedd fel újra egy kicsit hosszabban!" });
  }
  if (durationSec > (clip.maxDurationMs / 1000) * 1.6) {
    rmSync(tmpOut, { force: true });
    return sendJson(res, 422, { ok: false, error: `Túl hosszú felvétel (${durationSec.toFixed(1)} mp). Legfeljebb kb. ${(clip.maxDurationMs / 1000).toFixed(1)} mp legyen — próbáld újra!` });
  }
  renameSync(tmpOut, outFile);
  const manifest = loadManifest();
  const prev = manifest.clips?.[key] ?? {};
  manifest.clips = manifest.clips ?? {};
  manifest.clips[key] = {
    ...prev,
    file: clip.file,
    category: clip.category,
    text: clip.text,
    islandId: clip.islandId,
    wordId: clip.wordId,
    grapheme: clip.grapheme,
    durationSec,
    source: "human",
    recordedAt: new Date().toISOString(),
  };
  // Keep deterministic key order following ALL_CLIPS
  const ordered = {};
  for (const c of ALL_CLIPS) if (manifest.clips[c.key]) ordered[c.key] = manifest.clips[c.key];
  manifest.clips = ordered;
  manifest.version = 1;
  saveManifest(manifest);
  return sendJson(res, 200, { ok: true, key, durationSec, source: "human", url: `./audio/${clip.file}?v=${Date.now()}` });
}

const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".mp3": "audio/mpeg", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png" };

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);
    if (req.method === "GET" && url.pathname === "/api/script") return sendJson(res, 200, scriptPayload());
    if (req.method === "POST" && url.pathname === "/api/save") return await handleSave(req, res, url);
    if (req.method === "GET" && url.pathname.startsWith("/audio/")) {
      const rel = normalize(decodeURIComponent(url.pathname.slice("/audio/".length)));
      const abs = resolve(AUDIO_ROOT, rel);
      if (!abs.startsWith(resolve(AUDIO_ROOT)) || !existsSync(abs)) {
        res.writeHead(404);
        res.end("not found");
        return;
      }
      res.writeHead(200, { "Content-Type": MIME[extname(abs)] ?? "application/octet-stream", "Cache-Control": "no-store" });
      res.end(readFileSync(abs));
      return;
    }
    const pathname = url.pathname === "/" ? "/recorder.html" : url.pathname;
    const abs = resolve(WEB_DIR, "." + normalize(pathname));
    if (!abs.startsWith(resolve(WEB_DIR)) || !existsSync(abs)) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Nem található.");
      return;
    }
    res.writeHead(200, { "Content-Type": MIME[extname(abs)] ?? "application/octet-stream", "Cache-Control": "no-store" });
    res.end(readFileSync(abs));
  } catch (err) {
    sendJson(res, 500, { ok: false, error: String(err?.message ?? err) });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`\n🎙  Szóvarázs Hangstúdió fut: http://localhost:${PORT}`);
  console.log("   A böngészőben engedélyezd a mikrofon használatát. Mentés: Ctrl+C-val állítsd le.");
  if (!process.argv.includes("--no-open") && !process.env.NO_OPEN) {
    try {
      const opener = spawn("xdg-open", [`http://localhost:${PORT}`], { stdio: "ignore", detached: true });
      opener.unref();
    } catch {
      /* opening the browser is best-effort; URL is printed above */
    }
  }
});

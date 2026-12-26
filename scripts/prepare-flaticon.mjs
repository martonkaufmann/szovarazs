// Downloads the selected Flaticon PNGs into a gitignored local cache and
// prepares gitignored runtime assets under public/assets/flaticon/.
// Flaticon PNG binaries are NEVER committed to git (see art/flaticon-selection.json).
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { WORDS } from "../src/data/words.ts";
import { ISLANDS } from "../src/data/islands.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const cacheDir = join(root, ".flaticon-cache");
const outRoot = join(root, "public/assets/flaticon");
const force = process.argv.includes("--force");

const selection = JSON.parse(readFileSync(join(root, "art/flaticon-selection.json"), "utf8"));

// The 7 UI icon keys that the running game displays.
const UI_SOURCES = {
  back_map: selection.ui.back_map,
  album: selection.ui.album,
  adult: selection.ui.adult,
  play_again: selection.ui.play_again,
  home: selection.ui.home,
  speaker: selection.ui.speaker,
  island_game: selection.ui.island_game,
};

// Validate selection completeness against curriculum data.
const wordIds = Object.keys(selection.words ?? {});
for (const w of WORDS) {
  if (!selection.words[w.id]) throw new Error(`flaticon-selection.json missing word "${w.id}"`);
}
for (const id of wordIds) {
  if (!WORDS.some((w) => w.id === id)) throw new Error(`flaticon-selection.json has unknown word id "${id}"`);
}
for (const island of ISLANDS) {
  if (!selection.islands?.[island.id]) throw new Error(`flaticon-selection.json missing island icon for "${island.id}"`);
}
if (!selection.mascot) throw new Error("flaticon-selection.json missing mascot entry");

async function verify512(filePath) {
  const meta = await sharp(filePath).metadata();
  if (meta.format !== "png" || meta.width !== 512 || meta.height !== 512) {
    throw new Error(`expected 512x512 PNG at ${filePath}, got ${meta.format} ${meta.width}x${meta.height}`);
  }
  if (statSync(filePath).size < 3000) throw new Error(`suspiciously small PNG at ${filePath}`);
}

const sourceItems = new Map(); // flaticon numeric id -> selection item
const collect = (item) => {
  if (!item || !item.pngUrl512) throw new Error(`Invalid Flaticon selection entry: ${JSON.stringify(item)}`);
  sourceItems.set(String(item.id), item);
};
for (const w of WORDS) collect(selection.words[w.id]);
for (const item of Object.values(UI_SOURCES)) collect(item);
for (const island of ISLANDS) collect(selection.islands[island.id]);
collect(selection.mascot);
collect(selection.appIcon);

mkdirSync(cacheDir, { recursive: true });

async function downloadOne(item) {
  const id = String(item.id);
  const dest = join(cacheDir, `${id}.png`);
  if (!force && existsSync(dest)) {
    try {
      await verify512(dest);
      return dest;
    } catch {
      // Corrupt cache entry — re-download below.
    }
  }
  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const res = await fetch(item.pngUrl512, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; SzovarazsAssetPrep/1.0)" },
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      const tmp = `${dest}.tmp`;
      writeFileSync(tmp, buf);
      await verify512(tmp);
      renameSync(tmp, dest);
      return dest;
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 500 * attempt));
    }
  }
  throw new Error(`Failed to download Flaticon ${id} (${item.pngUrl512}): ${lastErr?.message ?? lastErr}`);
}

const ids = [...sourceItems.keys()];
let nextIdx = 0;
let fetched = 0;
async function worker() {
  while (nextIdx < ids.length) {
    const id = ids[nextIdx];
    nextIdx += 1;
    await downloadOne(sourceItems.get(id));
    fetched += 1;
  }
}
await Promise.all(Array.from({ length: 8 }, worker));
console.log(`Flaticon source cache ready (${fetched} PNGs verified in .flaticon-cache/).`);

// Write in place without deleting directories: deleting & recreating folders
// makes chokidar miss add events so running Vite dev servers stop serving them.
for (const sub of ["words", "ui", "islands", "mascot", "icons"]) mkdirSync(join(outRoot, sub), { recursive: true });

const cachedPath = (item) => join(cacheDir, `${item.id}.png`);

for (const w of WORDS) {
  copyFileSync(cachedPath(selection.words[w.id]), join(outRoot, "words", `${w.id}.png`));
}
for (const [icon, item] of Object.entries(UI_SOURCES)) {
  copyFileSync(cachedPath(item), join(outRoot, "ui", `${icon}.png`));
}
for (const island of ISLANDS) {
  // Stored under island.icon so existing `island:${island.icon}` texture keys work directly.
  copyFileSync(cachedPath(selection.islands[island.id]), join(outRoot, "islands", `${island.icon}.png`));
}
copyFileSync(cachedPath(selection.mascot), join(outRoot, "mascot", "bee.png"));

// PWA / app icons composited onto a warm Szóvarázs cream-apricot background.
const appIconPath = cachedPath(selection.appIcon);
function bgSvg(size, rounded) {
  const r = rounded ? Math.round(size * 0.22) : 0;
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">` +
      `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
      `<stop offset="0%" stop-color="#FFF4DE"/><stop offset="100%" stop-color="#FFD2A6"/>` +
      `</linearGradient></defs>` +
      `<rect width="${size}" height="${size}" rx="${r}" fill="url(#g)"/></svg>`,
  );
}

async function makeAppIcon(fileName, size, artRatio, rounded) {
  const artSize = Math.max(16, Math.round(size * artRatio));
  const art = await sharp(appIconPath).resize(artSize, artSize, { fit: "inside" }).png().toBuffer();
  await sharp(bgSvg(size, rounded))
    .composite([{ input: art, gravity: "centre" }])
    .png({ compressionLevel: 9 })
    .toFile(join(outRoot, "icons", fileName));
}

await makeAppIcon("icon-192.png", 192, 0.72, true);
await makeAppIcon("icon-512.png", 512, 0.72, true);
await makeAppIcon("icon-192-maskable.png", 192, 0.56, false);
await makeAppIcon("icon-512-maskable.png", 512, 0.56, false);
await makeAppIcon("apple-touch-icon.png", 180, 0.72, false);
await makeAppIcon("favicon-64.png", 64, 0.76, true);
await makeAppIcon("favicon-32.png", 32, 0.78, false);

// Prune only files that are no longer expected, after all expected files exist.
const expectedBySub = {
  words: new Set(WORDS.map((w) => `${w.id}.png`)),
  ui: new Set(Object.keys(UI_SOURCES).map((k) => `${k}.png`)),
  islands: new Set(ISLANDS.map((i) => `${i.icon}.png`)),
  mascot: new Set(["bee.png"]),
  icons: new Set([
    "icon-192.png", "icon-512.png", "icon-192-maskable.png", "icon-512-maskable.png",
    "apple-touch-icon.png", "favicon-64.png", "favicon-32.png",
  ]),
};
for (const [sub, keep] of Object.entries(expectedBySub)) {
  const dir = join(outRoot, sub);
  for (const name of readdirSync(dir)) {
    if (!keep.has(name)) unlinkSync(join(dir, name));
  }
}

const wordCount = WORDS.length;
console.log(
  `Prepared public/assets/flaticon/: ${wordCount} word PNGs, ${Object.keys(UI_SOURCES).length} UI icons, ` +
    `${ISLANDS.length} island icons, 1 mascot PNG, 7 PWA/favicon icons.`,
);

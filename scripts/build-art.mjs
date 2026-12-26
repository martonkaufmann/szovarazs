// Rasterizes art/svg/** to optimized PNG sprites under public/assets/ and
// writes public/assets/art-manifest.json (pivots, draw order, motion hints).
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SVG = join(root, "art/svg");
const SPRITES = join(root, "public/assets/sprites");
const BG = join(root, "public/assets/bg");
const source = JSON.parse(readFileSync(join(root, "art/art-source.json"), "utf8"));

rmSync(SPRITES, { recursive: true, force: true });
rmSync(BG, { recursive: true, force: true });
mkdirSync(SPRITES, { recursive: true });
mkdirSync(BG, { recursive: true });

const jobs = [];
function addJob(svgRel, outAbs, w, h) {
  jobs.push({ svg: join(SVG, svgRel), out: outAbs, w, h });
}

for (const [id, meta] of Object.entries(source.objects)) {
  for (const layer of meta.layers) {
    addJob(`objects/${id}/${layer}.svg`, join(SPRITES, "objects", id, `${layer}.png`), 320, 320);
  }
}
for (const layer of source.pod.layers) {
  addJob(`pod/pod.svg`, join(SPRITES, "pod", `${layer}.png`), 320, 320);
}
for (const icon of source.icons) addJob(`ui/${icon}.svg`, join(SPRITES, "ui", `${icon}.png`), 160, 160);
for (const icon of source.islandIcons) addJob(`islands/${icon}.svg`, join(SPRITES, "islands", `${icon}.png`), 160, 160);
const FX_SIZES = { star4: [64, 64], star5: [64, 64], dot: [48, 48], sparkle: [48, 48], z: [96, 96] };
for (const fx of source.fx) addJob(`fx/${fx}.svg`, join(SPRITES, "fx", `${fx}.png`), ...FX_SIZES[fx]);
for (const id of source.patches) addJob(`patches/${id}.svg`, join(SPRITES, "patches", `${id}.png`), 256, 256);
for (const bg of source.backgrounds) addJob(`backgrounds/${bg}.svg`, join(BG, `${bg}.png`), 1280, 720);
for (const s of source.mapSprites ?? []) addJob(`map/${s.name}.svg`, join(SPRITES, "map", `${s.name}.png`), s.w, s.h);

async function runJob(job) {
  if (!existsSync(job.svg)) throw new Error(`Missing SVG: ${job.svg}`);
  mkdirSync(dirname(job.out), { recursive: true });
  await sharp(readFileSync(job.svg), { density: 96 })
    .resize(job.w, job.h, { fit: "fill" })
    .png({ compressionLevel: 9, effort: 7 })
    .toFile(job.out);
}

let cursor = 0;
const CONCURRENCY = 8;
const workers = Array.from({ length: CONCURRENCY }, async () => {
  while (cursor < jobs.length) {
    const job = jobs[cursor];
    cursor += 1;
    await runJob(job);
  }
});
await Promise.all(workers);

// Art manifest consumed by Phaser (pivot normalized [0..1], order, motion).
const manifest = {
  objects: source.objects,
  pod: source.pod,
  backgrounds: source.backgrounds,
  uiIcons: source.icons,
  islandIcons: source.islandIcons,
  fx: source.fx,
  patches: source.patches,
  mapSprites: source.mapSprites ?? [],
};
writeFileSync(join(root, "public/assets/art-manifest.json"), JSON.stringify(manifest, null, 2) + "\n");

function dirSize(dir) {
  let total = 0;
  for (const entry of readdirRec(dir)) total += statSync(entry).size;
  return total;
}
function* readdirRec(dir) {
  const fs = require("node:fs");
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, d.name);
    if (d.isDirectory()) yield* readdirRec(p);
    else yield p;
  }
}
// Use ESM-friendly recursive listing instead of require in module scope.
import { readdirSync } from "node:fs";
function sumDir(dir) {
  let total = 0;
  for (const d of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, d.name);
    total += d.isDirectory() ? sumDir(p) : statSync(p).size;
  }
  return total;
}
const totalKb = Math.round((sumDir(SPRITES) + sumDir(BG)) / 1024);
console.log(`Rasterized ${jobs.length} PNGs (${totalKb} KB) + art-manifest.json`);

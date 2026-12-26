// Rasterizes art/svg/** to PNG sprites under public/assets/ and writes
// public/assets/art-manifest.json (fx + map sprite list).
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SVG = join(root, "art/svg");
const SPRITES = join(root, "public/assets/sprites");
const BG = join(root, "public/assets/bg");
const source = JSON.parse(readFileSync(join(root, "art/art-source.json"), "utf8"));

// Overwrite files in place (never delete the asset root folders under a running dev server).
mkdirSync(SPRITES, { recursive: true });
mkdirSync(BG, { recursive: true });

const jobs = [];
function addJob(svgRel, outAbs, w, h) {
  jobs.push({ svg: join(SVG, svgRel), out: outAbs, w, h });
}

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

// Remove only stale output files that no longer belong to any job.
const expectedOut = new Set(jobs.map((j) => j.out));
function pruneStale(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) pruneStale(p);
    else if (!expectedOut.has(p)) unlinkSync(p);
  }
}
pruneStale(SPRITES);
pruneStale(BG);

const manifest = {
  fx: source.fx,
  mapSprites: source.mapSprites ?? [],
};
writeFileSync(join(root, "public/assets/art-manifest.json"), JSON.stringify(manifest, null, 2) + "\n");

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

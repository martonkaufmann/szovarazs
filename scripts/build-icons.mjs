// Generates PWA icons, maskable icon, apple-touch-icon and favicon from the
// authored app-icon SVG masters using sharp.
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "public/icons");
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const normal = readFileSync(join(root, "art/svg/app-icon.svg"));
const maskable = readFileSync(join(root, "art/svg/app-icon-maskable.svg"));

const targets = [
  { src: normal, file: "icon-192.png", size: 192 },
  { src: normal, file: "icon-512.png", size: 512 },
  { src: maskable, file: "icon-512-maskable.png", size: 512 },
  { src: maskable, file: "icon-192-maskable.png", size: 192 },
  { src: normal, file: "apple-touch-icon.png", size: 180 },
  { src: normal, file: "favicon-64.png", size: 64 },
  { src: normal, file: "favicon-32.png", size: 32 },
];

for (const t of targets) {
  await sharp(t.src, { density: 192 }).resize(t.size, t.size, { fit: "fill" }).png({ compressionLevel: 9 }).toFile(join(outDir, t.file));
}
console.log(`Generated ${targets.length} PNG icons in public/icons/`);

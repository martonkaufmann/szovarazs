// Dev helper: renders contact sheets of generated art into artifacts/ for review.
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { WORDS } from "../src/data/words.ts";
import { ISLANDS } from "../src/data/islands.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(readFileSync(join(root, "public/assets/art-manifest.json"), "utf8"));
mkdirSync(join(root, "artifacts"), { recursive: true });

const dataUri = (p) => `data:image/png;base64,${readFileSync(p).toString("base64")}`;
const SPR = join(root, "public/assets/sprites");

// Objects sheet: 8 cols × 6 rows
const CELL = 210;
const cols = 8;
const rows = 6;
const objSvg = [];
for (const [i, word] of WORDS.entries()) {
  const meta = manifest.objects[word.id];
  const cx = (i % cols) * CELL;
  const cy = Math.floor(i / cols) * CELL;
  const order = ["body", "details", "cheeks", "eyes", "mouth"];
  const extraLayer = meta.layers.includes("extra") ? `<image href="${dataUri(join(SPR, "objects", word.id, "extra.png"))}" x="${cx + 21}" y="${cy + 6}" width="168" height="168"/>` : "";
  let inner = "";
  for (const layer of order) {
    if (meta.layers.includes(layer)) {
      inner += `<image href="${dataUri(join(SPR, "objects", word.id, `${layer}.png`))}" x="${cx + 21}" y="${cy + 6}" width="168" height="168"/>`;
    }
  }
  const extraFront = meta.extraBack ? "" : extraLayer;
  const extraBack = meta.extraBack ? extraLayer : "";
  objSvg.push(`<circle cx="${cx + 105}" cy="${cy + 92}" r="82" fill="${word.color}" opacity="0.22"/>${extraBack}${inner}${extraFront}<text x="${cx + 105}" y="${cy + 196}" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="17" fill="#3B2B20">${word.text}</text>`);
}
const objectsSheet = `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * CELL}" height="${rows * CELL}"><rect width="100%" height="100%" fill="#FFF9EF"/>${objSvg.join("")}</svg>`;
await sharp(Buffer.from(objectsSheet)).png().toFile(join(root, "artifacts/contact-sheet-objects.png"));

// Backgrounds sheet: each island awake next to sleeping, 400x225 each
const bgCells = [];
const bgW = 400;
const bgH = 225;
let row = 0;
for (const name of ["title", "map", ...ISLANDS.flatMap((i) => [`${i.id}_awake`, `${i.id}_sleeping`])]) {
  const col = row % 2;
  const r = Math.floor(row / 2);
  bgCells.push(`<image href="${dataUri(join(root, "public/assets/bg", `${name}.png`))}" x="${col * bgW}" y="${r * (bgH + 26)}" width="${bgW}" height="${bgH}"/><text x="${col * bgW + 10}" y="${r * (bgH + 26) + bgH + 18}" font-family="DejaVu Sans, sans-serif" font-size="14" fill="#3B2B20">${name}</text>`);
  row += 1;
}
const bgSheetSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${bgW * 2}" height="${Math.ceil(row / 2) * (bgH + 26)}"><rect width="100%" height="100%" fill="#FFFFFF"/>${bgCells.join("")}</svg>`;
await sharp(Buffer.from(bgSheetSvg)).png().toFile(join(root, "artifacts/contact-sheet-bg.png"));

// Icons/mascot/pod sheet
const extras = [...manifest.uiIcons.map((n) => ["ui", n]), ...manifest.islandIcons.map((n) => ["islands", n])];
const iconCells = [
  `<circle cx="100" cy="92" r="90" fill="#FFF3E0"/>`,
  ...manifest.mascot.layers.filter((l) => l !== "extra").map((l) => `<image href="${dataUri(join(SPR, "mascot", `${l}.png`))}" x="22" y="14" width="156" height="156"/>`),
  `<image href="${dataUri(join(SPR, "mascot/extra.png"))}" x="22" y="14" width="156" height="156" opacity="0.85"/>`,
  `<text x="100" y="216" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="16" fill="#3B2B20">Szikra</text>`,
];
const iconsSvg = [
  `<circle cx="520" cy="110" r="92" fill="#FFF3E0"/>`,
  `<image href="${dataUri(join(SPR, "pod/pod.png"))}" x="426" y="16" width="188" height="188"/>`,
  `<text x="520" y="238" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-weight="700" font-size="16" fill="#3B2B20">pod</text>`,
  ...extras.map(([dir, name], i) => `<image href="${dataUri(join(SPR, `${dir}/${name}.png`))}" x="${(i % 9) * 130}" y="${270 + Math.floor(i / 9) * 140}" width="120" height="120"/><text x="${(i % 9) * 130 + 60}" y="${270 + Math.floor(i / 9) * 140 + 132}" text-anchor="middle" font-family="DejaVu Sans, sans-serif" font-size="12" fill="#3B2B20">${name}</text>`),
  ...iconCells,
];
const iconSheetSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1170" height="560"><rect width="100%" height="100%" fill="#FFF9EF"/>${iconsSvg.join("")}</svg>`;
await sharp(Buffer.from(iconSheetSvg)).png().toFile(join(root, "artifacts/contact-sheet-icons.png"));
console.log("Contact sheets written to artifacts/");

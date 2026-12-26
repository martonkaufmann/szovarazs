// Authors the SVG sources still used by the game (island backgrounds, ground
// patches, FX sprites and single-screen map art) into art/svg/ and writes
// art/art-source.json. Word objects and UI/island icons are Flaticon PNGs
// prepared by prepare-flaticon.mjs instead.
// Run: node scripts/author-art.mjs  (then build-art.mjs rasterizes via sharp)
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { WORDS } from "../src/data/words.ts";
import { ISLANDS } from "../src/data/islands.ts";
import {
  backgroundSvg,
  mapBackgroundSvg,
  titleBackgroundSvg,
  patchSvg,
  starFx,
} from "./art-lib.mjs";
import { buildMapArtSpecs } from "./map-art-lib.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SVG_DIR = join(root, "art/svg");
rmSync(SVG_DIR, { recursive: true, force: true });

function writeSvg(relPath, content) {
  const full = join(SVG_DIR, relPath);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

const source = { backgrounds: [], fx: [], patches: [], mapSprites: [] };

for (const island of ISLANDS) {
  for (const awake of [true, false]) {
    const name = `${island.id}_${awake ? "awake" : "sleeping"}`;
    writeSvg(`backgrounds/${name}.svg`, backgroundSvg(island.id, awake));
    source.backgrounds.push(name);
  }
}
writeSvg("backgrounds/map.svg", mapBackgroundSvg());
writeSvg("backgrounds/title.svg", titleBackgroundSvg());
source.backgrounds.push("map", "title");

for (const [file, content] of Object.entries(starFx())) writeSvg(`fx/${file}`, content);
source.fx = ["star4", "star5", "dot", "sparkle", "z"];

for (const word of WORDS) {
  writeSvg(`patches/${word.id}.svg`, patchSvg(word.color));
  source.patches.push(word.id);
}

for (const spec of buildMapArtSpecs(ISLANDS)) {
  writeSvg(`map/${spec.name}.svg`, spec.svg);
  source.mapSprites.push({ name: spec.name, w: spec.w, h: spec.h });
}

writeFileSync(join(root, "art/art-source.json"), JSON.stringify(source, null, 2) + "\n");
console.log(`Authored SVG sources: ${source.backgrounds.length} backgrounds, ${source.patches.length} patches, ${source.mapSprites.length} map sprites, ${source.fx.length} fx.`);

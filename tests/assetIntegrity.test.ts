import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ALL_CLIPS } from "../src/data/clipScript.ts";
import { ALL_GRAPHEMES, WORDS } from "../src/data/words.ts";
import { ISLANDS } from "../src/data/islands.ts";
import { TRACE_GLYPHS } from "../src/data/traceGlyphs.ts";
import { phonemeSlug } from "../src/logic/tokenizer.ts";
import { SPACE_ICON_FILES } from "../src/data/solarSystem.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pub = join(root, "public");

function fileProblems(abs: string, label: string, minBytes: number): string[] {
  if (!existsSync(abs)) return [`missing ${label}`];
  const size = statSync(abs).size;
  return size < minBytes ? [`too small (${size} B) ${label}`] : [];
}

function pngSize(abs: string): { width: number; height: number } | null {
  if (!existsSync(abs)) return null;
  const buf = readFileSync(abs);
  if (buf.length < 24 || buf.toString("ascii", 1, 4) !== "PNG") return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

describe("committed asset integrity (no generation scripts needed)", () => {
  it("ships all ground patches, backgrounds, FX sprites and map sprites listed in art-manifest.json", () => {
    const problems: string[] = [];
    const art = JSON.parse(readFileSync(join(pub, "assets/art-manifest.json"), "utf8"));
    for (const word of WORDS) {
      problems.push(...fileProblems(join(pub, `assets/sprites/patches/${word.id}.png`), `patches/${word.id}.png`, 400));
    }
    const bgs = ["map", "space", "earth_layers", ...ISLANDS.flatMap((i) => [`${i.id}_awake`, `${i.id}_sleeping`])];
    for (const name of bgs) {
      problems.push(...fileProblems(join(pub, `assets/bg/${name}.png`), `bg/${name}.png`, 4000));
    }
    for (const fx of art.fx) {
      problems.push(...fileProblems(join(pub, `assets/sprites/fx/${fx}.png`), `fx/${fx}.png`, 200));
    }
    const mapSprites = art.mapSprites ?? [];
    if (mapSprites.length !== ISLANDS.length * 7 + 6) {
      problems.push(`art manifest has ${mapSprites.length} mapSprites, expected ${ISLANDS.length * 7 + 6}`);
    }
    for (const s of mapSprites) {
      problems.push(...fileProblems(join(pub, `assets/sprites/map/${s.name}.png`), `map/${s.name}.png`, s.name === "glow" ? 500 : 1500));
    }
    expect(problems).toEqual([]);
  });

  it("ships all Flaticon word, UI, island, mascot and PWA icon PNGs at valid dimensions", () => {
    const problems: string[] = [];
    for (const word of WORDS) {
      const rel = `assets/flaticon/words/${word.id}.png`;
      problems.push(...fileProblems(join(pub, rel), rel, 3000));
      const dim = pngSize(join(pub, rel));
      if (!dim || dim.width < 256 || dim.height < 256) problems.push(`invalid word icon PNG ${rel}: ${JSON.stringify(dim)}`);
    }
    for (const icon of ["back_map", "album", "adult", "play_again", "home", "speaker", "island_game", "telescope", "earth_layers", "hint_hand"]) {
      const rel = `assets/flaticon/ui/${icon}.png`;
      problems.push(...fileProblems(join(pub, rel), rel, 2000));
      if (!pngSize(join(pub, rel))) problems.push(`not a valid PNG: ${rel}`);
    }
    for (const island of ISLANDS) {
      const rel = `assets/flaticon/islands/${island.icon}.png`;
      problems.push(...fileProblems(join(pub, rel), rel, 2000));
      if (!pngSize(join(pub, rel))) problems.push(`not a valid PNG: ${rel}`);
    }
    const mascotRel = "assets/flaticon/mascot/bee.png";
    problems.push(...fileProblems(join(pub, mascotRel), mascotRel, 2000));
    if (!pngSize(join(pub, mascotRel))) problems.push(`not a valid PNG: ${mascotRel}`);

    for (const icon of SPACE_ICON_FILES) {
      const rel = `assets/flaticon/space/${icon}.png`;
      problems.push(...fileProblems(join(pub, rel), rel, 2000));
      const dim = pngSize(join(pub, rel));
      if (!dim || dim.width !== 512 || dim.height !== 512) problems.push(`${rel} expected 512x512, got ${JSON.stringify(dim)}`);
    }

    const expectedIcons: Record<string, [number, number]> = {
      "icon-192.png": [192, 192],
      "icon-512.png": [512, 512],
      "icon-192-maskable.png": [192, 192],
      "icon-512-maskable.png": [512, 512],
      "apple-touch-icon.png": [180, 180],
      "favicon-32.png": [32, 32],
      "favicon-64.png": [64, 64],
    };
    for (const [file, [w, h]] of Object.entries(expectedIcons)) {
      const rel = `assets/flaticon/icons/${file}`;
      problems.push(...fileProblems(join(pub, rel), rel, 500));
      const dim = pngSize(join(pub, rel));
      if (!dim || dim.width !== w || dim.height !== h) problems.push(`${rel} expected ${w}x${h}, got ${JSON.stringify(dim)}`);
    }
    expect(problems).toEqual([]);
  });

  it("ships CREDITS.md provenance file for bundled assets", () => {
    const problems: string[] = [];
    problems.push(...fileProblems(join(root, "CREDITS.md"), "CREDITS.md", 500));
    const credits = readFileSync(join(root, "CREDITS.md"), "utf8");
    const start = credits.indexOf("## Flaticon graphics");
    expect(start).toBeGreaterThanOrEqual(0);
    const section = credits.slice(start);
    const rows = section.split("\n").filter((line) => line.trim().startsWith("|"));
    let dataRows = 0;
    for (const line of rows) {
      if (/^\|\s*(Used for|[-: ]+\|)/.test(line.trim())) continue;
      const cells = line.split("|").slice(1, -1).map((c) => c.trim());
      if (cells.length < 6) continue;
      dataRows += 1;
      const usedFor = cells[0] ?? "";
      const idCell = cells[2] ?? "";
      const author = cells[3] ?? "";
      const source = cells[5] ?? "";
      if (!/\d+/.test(idCell)) problems.push(`CREDITS row missing Flaticon ID: ${usedFor}`);
      if (author !== "Magnific") problems.push(`CREDITS non-Magnific author for ${usedFor}: ${author}`);
      if (!/^https:\/\/www\.flaticon\.com\/free-icon\//.test(source)) problems.push(`CREDITS non-free-icon source for ${usedFor}: ${source}`);
    }
    if (dataRows < 120) problems.push(`CREDITS expected at least 120 Flaticon rows, got ${dataRows}`);
    expect(problems).toEqual([]);
  });

  it("ships every trace glyph definition and its ghost/stroke PNG layers", () => {
    const problems: string[] = [];
    if (Object.keys(TRACE_GLYPHS).length !== ALL_GRAPHEMES.length) {
      problems.push(`traceGlyphs.ts has ${Object.keys(TRACE_GLYPHS).length} glyphs, expected ${ALL_GRAPHEMES.length}`);
    }
    for (const grapheme of ALL_GRAPHEMES) {
      const glyph = TRACE_GLYPHS[grapheme];
      const slug = phonemeSlug(grapheme);
      if (!glyph || glyph.strokes.length === 0) {
        problems.push(`missing tracing glyph for "${grapheme}"`);
        continue;
      }
      problems.push(...fileProblems(join(pub, `assets/trace/${slug}_ghost.png`), `trace/${slug}_ghost.png`, 300));
      glyph.strokes.forEach((_, i) => {
        problems.push(...fileProblems(join(pub, `assets/trace/${slug}_s${i}.png`), `trace/${slug}_s${i}.png`, 150));
      });
    }
    expect(problems).toEqual([]);
  });

  it(`ships all ${ALL_CLIPS.length} voice clips in audio manifest, plus every SFX and music loop`, () => {
    const problems: string[] = [];
    const audio = JSON.parse(readFileSync(join(pub, "assets/audio/manifest.json"), "utf8"));
    for (const clip of ALL_CLIPS) {
      const entry = audio.clips?.[clip.key];
      if (!entry) problems.push(`audio manifest missing ${clip.key}`);
      else {
        // voice/generate.py reads manifest text as its synthesis inventory: it must never drift from ALL_CLIPS.
        if (entry.text !== clip.text) problems.push(`audio manifest text drift for ${clip.key}`);
        if (entry.file !== clip.file) problems.push(`audio manifest file drift for ${clip.key}`);
        if (!["human", "placeholder", "omnivoice"].includes(entry.source)) problems.push(`audio manifest bad source for ${clip.key}: ${entry.source}`);
        if (!(entry.durationSec > 0) || entry.durationSec * 1000 > clip.maxDurationMs) problems.push(`audio manifest duration out of range for ${clip.key}: ${entry.durationSec}`);
      }
      problems.push(...fileProblems(join(pub, `assets/audio/${clip.file}`), `audio/${clip.file}`, 400));
    }
    for (const word of WORDS) {
      problems.push(...fileProblems(join(pub, `assets/audio/sfx/${word.sfx}.mp3`), `sfx/${word.sfx}.mp3`, 300));
    }
    for (const name of ["ui_sparkle", "ui_pop", "ui_hatch", "ui_oops", "ui_button", "ui_correct", "ui_zzz", "ui_island", "ui_round", "ui_page"]) {
      problems.push(...fileProblems(join(pub, `assets/audio/sfx/${name}.mp3`), `sfx/${name}.mp3`, 300));
    }
    for (const id of ["map", ...ISLANDS.map((i) => i.id)]) {
      problems.push(...fileProblems(join(pub, `assets/audio/music/${id}.mp3`), `music/${id}.mp3`, 5000));
    }
    // No orphaned/legacy voice files (for example removed word_slow clips) remain on disk.
    const diskVoiceFiles = readdirSync(join(pub, "assets/audio/hu")).sort();
    const expectedVoiceFiles = ALL_CLIPS.map((c) => c.file.replace(/^hu\//, "")).sort();
    if (JSON.stringify(diskVoiceFiles) !== JSON.stringify(expectedVoiceFiles)) {
      problems.push("public/assets/audio/hu files do not exactly match ALL_CLIPS");
    }
    expect(problems).toEqual([]);
  });
});

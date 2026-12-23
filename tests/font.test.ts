import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as fontkit from "fontkit";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fontDir = join(root, "src/assets/fonts");
const HUNGARIAN_REQUIRED = "aáeéiíoóöőuúüűbcdfghjklmnpqrstvz";

describe("self-hosted Baloo 2 font", () => {
  it("ships latin + latin-ext woff2 files for weights 600, 700 and 800", () => {
    for (const weight of [600, 700, 800]) {
      for (const subset of ["latin", "latin-ext"]) {
        const file = join(fontDir, `baloo2-${weight}-${subset}.woff2`);
        expect(existsSync(file), file).toBe(true);
      }
    }
    expect(existsSync(join(fontDir, "OFL-Baloo-2.txt"))).toBe(true);
  });

  it("covers every Hungarian vowel (including ő, ű), every tile letter and uppercase accents", () => {
    const coverage = new Set();
    for (const subset of ["latin", "latin-ext"]) {
      const font = fontkit.create(readFileSync(join(fontDir, `baloo2-800-${subset}.woff2`))) as fontkit.Font;
      for (const ch of HUNGARIAN_REQUIRED + HUNGARIAN_REQUIRED.toUpperCase() + "ŐŰÍÁÉÓÖÚÜ") {
        if ("hasGlyphForCodePoint" in font && font.hasGlyphForCodePoint(ch.codePointAt(0)!)) coverage.add(ch);
      }
    }
    for (const ch of HUNGARIAN_REQUIRED + HUNGARIAN_REQUIRED.toUpperCase() + "ŐŰÍÁÉÓÖÚÜ") {
      expect(coverage.has(ch), `missing glyph for ${ch}`).toBe(true);
    }
  });

  it("has no external font CDN references in the generated font stylesheet", () => {
    const css = readFileSync(join(root, "src/styles/fonts.css"), "utf8");
    expect(css).not.toMatch(/https?:\/\//);
    expect(css).toContain("latin-ext");
    expect(css).toContain("woff2");
  });
});

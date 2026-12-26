import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ALL_GRAPHEMES, WORDS } from "../src/data/words.ts";
import { TRACE_GLYPHS, TRACE_STAGE } from "../src/data/traceGlyphs.ts";
import { phonemeSlug } from "../src/logic/tokenizer.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

describe("Varázsszó uppercase tracing glyph dataset", () => {
  it("defines one glyph for every grapheme (37) and nothing extra", () => {
    expect(Object.keys(TRACE_GLYPHS).sort()).toEqual([...ALL_GRAPHEMES].sort());
    expect(Object.keys(TRACE_GLYPHS)).toHaveLength(37);
    const strokeCount = Object.values(TRACE_GLYPHS).reduce((n, g) => n + g.strokes.length, 0);
    expect(strokeCount).toBe(102);
  });

  it("maps every word letter to an uppercase display glyph with at least one stroke", () => {
    for (const word of WORDS) {
      for (const g of word.graphemes) {
        const glyph = TRACE_GLYPHS[g]!;
        expect(glyph, g).toBeDefined();
        expect(glyph.display).toMatch(/^[A-ZÁÉÍÓÖŐÚÜŰ]+$/);
        expect(glyph.strokes.length, `${g} strokes`).toBeGreaterThanOrEqual(1);
        expect(glyph.strokes.length, `${g} strokes`).toBeLessThanOrEqual(8);
      }
    }
    // Digraphs are traced as their component capitals side by side.
    expect(TRACE_GLYPHS["cs"]!.display).toBe("CS");
    expect(TRACE_GLYPHS["sz"]!.display).toBe("SZ");
    expect(TRACE_GLYPHS["ty"]!.display).toBe("TY");
    expect(TRACE_GLYPHS["gy"]!.display).toBe("GY");
    expect(TRACE_GLYPHS["dzs"]!.display).toBe("DZS");
    expect(TRACE_GLYPHS["ly"]!.display).toBe("LY");
    expect(TRACE_GLYPHS["zs"]!.display).toBe("ZS");
    expect(TRACE_GLYPHS["b"]!.display).toBe("B");
    expect(TRACE_GLYPHS["ő"]!.display).toBe("Ő");
  });

  it("keeps every stroke point inside the 360×360 stage with dense, traceable spacing", () => {
    for (const [g, glyph] of Object.entries(TRACE_GLYPHS)) {
      expect(glyph.grapheme).toBe(g);
      expect(glyph.strokeWidth).toBeGreaterThanOrEqual(20);
      expect(glyph.strokeWidth).toBeLessThanOrEqual(40);
      for (const stroke of glyph.strokes) {
        expect(stroke.length, g).toBeGreaterThanOrEqual(1);
        for (const [x, y] of stroke) {
          expect(Number.isFinite(x), `${g} x`).toBe(true);
          expect(Number.isFinite(y), `${g} y`).toBe(true);
          expect(x, `${g} x within stage`).toBeGreaterThanOrEqual(-2);
          expect(x, `${g} x within stage`).toBeLessThanOrEqual(TRACE_STAGE + 2);
          expect(y, `${g} y within stage`).toBeGreaterThanOrEqual(-2);
          expect(y, `${g} y within stage`).toBeLessThanOrEqual(TRACE_STAGE + 2);
        }
        for (let i = 1; i < stroke.length; i += 1) {
          const dist = Math.hypot(stroke[i]![0] - stroke[i - 1]![0], stroke[i]![1] - stroke[i - 1]![1]);
          expect(dist, `${g} sample spacing`).toBeLessThanOrEqual(10.6);
          expect(dist, `${g} duplicate sample`).toBeGreaterThan(0.3);
        }
      }
    }
  });

  it("ships a ghost PNG and one PNG per stroke for every grapheme", () => {
    for (const glyph of Object.values(TRACE_GLYPHS)) {
      const slug = phonemeSlug(glyph.grapheme);
      expect(existsSync(join(root, "public/assets/trace", `${slug}_ghost.png`)), `${slug} ghost`).toBe(true);
      glyph.strokes.forEach((_, i) => {
        expect(existsSync(join(root, "public/assets/trace", `${slug}_s${i}.png`)), `${slug} stroke ${i}`).toBe(true);
      });
    }
  });
});

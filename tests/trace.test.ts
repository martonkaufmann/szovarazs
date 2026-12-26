import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ALL_GRAPHEMES, WORDS } from "../src/data/words.ts";
import { TRACE_GLYPHS, TRACE_STAGE } from "../src/data/traceGlyphs.ts";
import { phonemeSlug } from "../src/logic/tokenizer.ts";
import {
  TRACE_CHAIN_MAX_GAP,
  computeTraceAdvance,
  cumulativeArc,
  sampleArc,
  traceFinishGrace,
  type TraceStroke,
} from "../src/logic/traceMath.ts";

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

  it("draws the O loop (and Ó/Ö/Ő base loops) counterclockwise from the top, rejecting clockwise motion", () => {
    const s = TRACE_GLYPHS["o"]!.strokes[0]!;
    const start = s[0]!;
    const q1 = s[Math.floor(s.length * 0.25)]!;
    const mid = s[Math.floor(s.length * 0.5)]!;
    const q3 = s[Math.floor(s.length * 0.75)]!;
    const last = s[s.length - 1]!;
    expect(start[1]).toBeLessThan(120);
    expect(Math.abs(start[0] - 180)).toBeLessThan(12);
    expect(q1[0]).toBeLessThan(start[0] - 30);
    expect(mid[1]).toBeGreaterThan(280);
    expect(q3[0]).toBeGreaterThan(start[0] + 30);
    expect(Math.hypot(last[0] - start[0], last[1] - start[1])).toBeLessThan(15);
    for (const key of ["ó", "ö", "ő"]) {
      expect(TRACE_GLYPHS[key]!.strokes[0]).toEqual(s);
    }

    const strokeWidth = TRACE_GLYPHS["o"]!.strokeWidth;
    const cum = cumulativeArc(s);
    const totalArc = cum[cum.length - 1]!;
    const grace = traceFinishGrace(totalArc, strokeWidth);
    let progress = 0;
    for (let i = 1; i < s.length; i += 1) {
      const p = s[i]!;
      const adv = computeTraceAdvance(s, cum, p[0], p[1], progress, strokeWidth);
      if (adv) progress = adv.sampleIndex;
    }
    expect(totalArc - sampleArc(cum, progress)).toBeLessThanOrEqual(grace);

    // Clockwise loop motion can only creep up to the 72px lookahead cap (~13% of the loop) and then stalls.
    const clockwise = [...s].reverse() as TraceStroke;
    let best = 0;
    for (const p of clockwise) {
      const adv = computeTraceAdvance(s, cum, p[0], p[1], best, strokeWidth);
      if (adv) best = Math.max(best, adv.sampleIndex);
    }
    expect(sampleArc(cum, best) / totalArc).toBeLessThan(0.25);
  });

  it("traces slanted acute and double-acute accents top to bottom (left then right), while dots stay taps", () => {
    const forwardCompletes = (stroke: TraceStroke, sw: number): boolean => {
      const cum = cumulativeArc(stroke);
      const totalArc = cum[cum.length - 1]!;
      const grace = traceFinishGrace(totalArc, sw);
      let progress = 0;
      for (let i = 1; i < stroke.length; i += 1) {
        const p = stroke[i]!;
        const adv = computeTraceAdvance(stroke, cum, p[0], p[1], progress, sw);
        if (adv) progress = adv.sampleIndex;
      }
      return totalArc - sampleArc(cum, progress) <= grace;
    };

    for (const key of ["á", "é", "í", "ó", "ú"]) {
      const glyph = TRACE_GLYPHS[key]!;
      const accent = glyph.strokes[glyph.strokes.length - 1]!;
      expect(accent[0]![1], `${key} starts at top`).toBeLessThan(accent[accent.length - 1]![1] - 20);
      expect(accent[0]![0], `${key} acute slants down-left`).toBeGreaterThan(accent[accent.length - 1]![0]);
      expect(forwardCompletes(accent, glyph.strokeWidth), `${key} top→bottom forward`).toBe(true);
    }

    for (const key of ["ő", "ű"]) {
      const glyph = TRACE_GLYPHS[key]!;
      const pair = glyph.strokes.slice(1);
      expect(pair).toHaveLength(2);
      const [left, right] = [pair[0]!, pair[1]!];
      for (const [i, st] of [left, right].entries()) {
        expect(st[0]![1], `${key} stroke ${i} top→bottom`).toBeLessThan(st[st.length - 1]![1] - 20);
        expect(st[0]![0]).toBeGreaterThan(st[st.length - 1]![0]);
        expect(forwardCompletes(st, glyph.strokeWidth)).toBe(true);
      }
      const meanX = (pts: TraceStroke): number => pts.reduce((n, p) => n + p[0], 0) / pts.length;
      expect(meanX(left)).toBeLessThan(meanX(right));
      const a = left[left.length - 1]!;
      const b = right[0]!;
      expect(Math.hypot(b[0] - a[0], b[1] - a[1])).toBeGreaterThan(TRACE_CHAIN_MAX_GAP);
    }

    for (const key of ["ö", "ü"]) {
      const glyph = TRACE_GLYPHS[key]!;
      expect(glyph.strokes).toHaveLength(3);
      expect(glyph.strokes[1]).toHaveLength(1);
      expect(glyph.strokes[2]).toHaveLength(1);
    }
  });
});

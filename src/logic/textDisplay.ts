import { TRACE_GLYPHS } from "../data/traceGlyphs.ts";

/**
 * Uppercase display form of a single grapheme, matching the uppercase tracing
 * glyph shown on stage (e.g. "cs" -> "CS", "dzs" -> "DZS", "ő" -> "Ő").
 * Display-only: internal grapheme values, audio keys and matching keep their
 * canonical lowercase form.
 */
export function upperGrapheme(g: string): string {
  return TRACE_GLYPHS[g]?.display ?? g.toLocaleUpperCase("hu");
}

/** Uppercase display form of a whole Hungarian word (e.g. "szőlő" -> "SZŐLŐ"). */
export function upperWord(text: string): string {
  return text.toLocaleUpperCase("hu");
}

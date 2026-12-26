import { describe, expect, it } from "vitest";
import { WORDS } from "../src/data/words.ts";
import { TRACE_GLYPHS } from "../src/data/traceGlyphs.ts";
import { upperGrapheme, upperWord } from "../src/logic/textDisplay.ts";

describe("uppercase display helpers", () => {
  it("renders every curriculum grapheme in uppercase matching its traced glyph", () => {
    expect(upperGrapheme("m")).toBe("M");
    expect(upperGrapheme("cs")).toBe("CS");
    expect(upperGrapheme("sz")).toBe("SZ");
    expect(upperGrapheme("gy")).toBe("GY");
    expect(upperGrapheme("ty")).toBe("TY");
    expect(upperGrapheme("dzs")).toBe("DZS");
    expect(upperGrapheme("ő")).toBe("Ő");
    expect(upperGrapheme("ű")).toBe("Ű");
    for (const word of WORDS) {
      for (const g of word.graphemes) {
        expect(upperGrapheme(g)).toBe(TRACE_GLYPHS[g]!.display);
        expect(upperGrapheme(g)).toBe(g.toLocaleUpperCase("hu"));
      }
    }
  });

  it("renders whole Hungarian words in uppercase", () => {
    expect(upperWord("anya")).toBe("ANYA");
    expect(upperWord("szőlő")).toBe("SZŐLŐ");
    expect(upperWord("gyűrű")).toBe("GYŰRŰ");
    expect(upperWord("dzseki")).toBe("DZSEKI");
    expect(upperWord("csúszka")).toBe("CSÚSZKA");
    for (const word of WORDS) {
      expect(upperWord(word.text)).toBe(word.text.toLocaleUpperCase("hu"));
    }
  });
});

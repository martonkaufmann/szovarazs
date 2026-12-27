import { describe, expect, it } from "vitest";
import {
  CELESTIAL_BODIES,
  CELESTIAL_BODY_BY_ID,
  PLANET_IDS_IN_ORDER,
  SPACE_ICON_FILES,
  SPACE_INTRO_KEY,
  spaceFactKey,
} from "../src/data/solarSystem.ts";
import {
  orbitForOffset,
  SPACE_BELT_ROCKS,
  SPACE_BODY_SPOTS,
  SPACE_INFO_CARD,
  SPACE_SAFE_BOUNDS,
} from "../src/logic/solarLayout.ts";
import { ALL_CLIPS, CLIP_BY_KEY, SPACE_CLIPS } from "../src/data/clipScript.ts";
import { upperWord } from "../src/logic/textDisplay.ts";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

describe("solar system sky explorer data, layout and clips", () => {
  it("contains Sun + 8 planets in distance order plus Moon, asteroid belt, Halley and Bennu (13 bodies)", () => {
    expect(CELESTIAL_BODIES).toHaveLength(13);
    expect(CELESTIAL_BODIES.map((b) => b.id)).toEqual([
      "nap",
      ...PLANET_IDS_IN_ORDER,
      "hold",
      "kisbolygoov",
      "halley",
      "bennu",
    ]);
    expect(CELESTIAL_BODIES.filter((b) => b.kind === "planet")).toHaveLength(8);
    expect(new Set(CELESTIAL_BODIES.map((b) => b.id)).size).toBe(13);
    expect(new Set(CELESTIAL_BODIES.map((b) => b.nameHu)).size).toBe(13);
    expect(SPACE_ICON_FILES).toHaveLength(12);
    expect(SPACE_ICON_FILES).toContain("asteroid");
    expect(SPACE_ICON_FILES).toContain("comet");
  });

  it("provides 3 short clean Hungarian facts per body and correct uppercase Hungarian labels", () => {
    for (const body of CELESTIAL_BODIES) {
      expect(body.facts).toHaveLength(3);
      expect(new Set(body.facts).size).toBe(3);
      for (const fact of body.facts) {
        expect(fact.length).toBeGreaterThanOrEqual(25);
        expect(fact.length).toBeLessThanOrEqual(100);
        expect(fact.endsWith(".") || fact.endsWith("!")).toBe(true);
        // Spoken TTS readability: numbers written in Hungarian words, no symbols.
        expect(fact).not.toMatch(/[\d°%]/);
      }
      expect(body.facts.join(" ").toLowerCase()).toContain(body.nameHu === "kisbolygó-öv" ? "kisbolygóöv" : body.nameHu.split("-")[0]!.toLowerCase());
    }
    expect(upperWord(CELESTIAL_BODY_BY_ID["merkur"]!.nameHu)).toBe("MERKÚR");
    expect(upperWord(CELESTIAL_BODY_BY_ID["uranusz"]!.nameHu)).toBe("URÁNUSZ");
    expect(upperWord(CELESTIAL_BODY_BY_ID["kisbolygoov"]!.nameHu)).toBe("KISBOLYGÓ-ÖV");
    expect(upperWord(CELESTIAL_BODY_BY_ID["halley"]!.nameHu)).toBe("HALLEY-ÜSTÖKÖS");

    // Spot-check scientifically key facts are present in Hungarian words.
    expect(CELESTIAL_BODY_BY_ID["halley"]!.facts.join(" ")).toContain("hetvenhat");
    expect(CELESTIAL_BODY_BY_ID["halley"]!.facts.join(" ")).toContain("kétezerhatvanegy");
    expect(CELESTIAL_BODY_BY_ID["merkur"]!.facts.join(" ")).toContain("nyolcvannyolc");
    expect(CELESTIAL_BODY_BY_ID["szaturnusz"]!.facts.join(" ")).toContain("gyűrű");
    expect(CELESTIAL_BODY_BY_ID["bennu"]!.facts.join(" ")).toContain("űrszonda");
  });

  it("lays out all 13 hit circles inside safe bounds, non-overlapping, above bottom card; planets on orbits", () => {
    expect(SPACE_BODY_SPOTS).toHaveLength(13);
    expect(SPACE_BODY_SPOTS.map((s) => s.id).sort()).toEqual(CELESTIAL_BODIES.map((b) => b.id).sort());
    for (const sp of SPACE_BODY_SPOTS) {
      expect(sp.x - sp.r).toBeGreaterThanOrEqual(SPACE_SAFE_BOUNDS.minX);
      expect(sp.x + sp.r).toBeLessThanOrEqual(SPACE_SAFE_BOUNDS.maxX);
      expect(sp.y - sp.r).toBeGreaterThanOrEqual(SPACE_SAFE_BOUNDS.minY);
      expect(sp.y + sp.r).toBeLessThanOrEqual(SPACE_SAFE_BOUNDS.maxY);
      expect(sp.y + sp.r).toBeLessThan(SPACE_INFO_CARD.y - SPACE_INFO_CARD.h / 2);
    }
    for (let i = 0; i < SPACE_BODY_SPOTS.length; i += 1) {
      for (let j = i + 1; j < SPACE_BODY_SPOTS.length; j += 1) {
        const a = SPACE_BODY_SPOTS[i]!, b = SPACE_BODY_SPOTS[j]!;
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        expect(dist, `${a.id}/${b.id}`).toBeGreaterThanOrEqual(a.r + b.r + 8);
      }
    }

    // Every planet lies exactly on its fitted elliptical orbit around the Sun.
    const sun = SPACE_BODY_SPOTS.find((s) => s.id === "nap")!;
    for (const id of PLANET_IDS_IN_ORDER) {
      const sp = SPACE_BODY_SPOTS.find((s) => s.id === id)!;
      const { rx, ry } = orbitForOffset(sp.x - sun.x, sp.y - sun.y, 0.62);
      const norm = ((sp.x - sun.x) / rx) ** 2 + ((sp.y - sun.y) / ry) ** 2;
      expect(norm).toBeCloseTo(1, 6);
    }

    // Belt label band at belt center y±12 is free of rock graphics.
    const belt = SPACE_BODY_SPOTS.find((s) => s.id === "kisbolygoov")!;
    for (const rock of SPACE_BELT_ROCKS) {
      const overlapY = Math.abs(rock.y - belt.y) < 12 + rock.size / 2;
      expect(overlapY).toBe(false);
    }
  });

  it("ships 40 SPACE_CLIPS (39 facts + 1 welcome), all in ALL_CLIPS and audio manifest", () => {
    expect(SPACE_CLIPS).toHaveLength(40);
    expect(ALL_CLIPS).toHaveLength(350);
    expect(new Set(ALL_CLIPS.map((c) => c.key)).size).toBe(ALL_CLIPS.length);
    expect(new Set(ALL_CLIPS.map((c) => c.file)).size).toBe(ALL_CLIPS.length);
    expect(SPACE_INTRO_KEY).toBe("space:intro");
    for (const clip of SPACE_CLIPS) {
      expect(CLIP_BY_KEY[clip.key]).toBeDefined();
    }
    for (const body of CELESTIAL_BODIES) {
      ([1, 2, 3] as const).forEach((n) => {
        const k = spaceFactKey(body.id, n);
        expect(CLIP_BY_KEY[k]?.text).toBe(body.facts[n - 1]);
      });
    }
    const manifest = JSON.parse(readFileSync(join(root, "public/assets/audio/manifest.json"), "utf8"));
    for (const clip of SPACE_CLIPS) {
      expect(manifest.clips[clip.key]?.file).toBe(clip.file);
      expect(manifest.clips[clip.key]?.durationSec).toBeGreaterThan(0.5);
    }
  });
});

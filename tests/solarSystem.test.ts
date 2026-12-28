import { describe, expect, it } from "vitest";
import {
  CELESTIAL_BODIES,
  CELESTIAL_BODY_BY_ID,
  PLANET_IDS_IN_ORDER,
  SPACE_ICON_FILES,
  SPACE_INTRO_KEY,
  PLANET_ORDINAL_HU,
  spaceFactKey,
} from "../src/data/solarSystem.ts";
import { computeSolarLayout, orbitForOffset, spotInLayout } from "../src/logic/solarLayout.ts";
import { ALL_CLIPS, CLIP_BY_KEY, EARTH_CLIPS, SPACE_CLIPS } from "../src/data/clipScript.ts";
import { upperWord } from "../src/logic/textDisplay.ts";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const TEST_VIEWPORTS: ReadonlyArray<readonly [number, number]> = [
  [1280, 720], // 16:9
  [1280, 800], // 16:10 laptop
  [1706, 720], // 21:9 ultrawide
  [1280, 960], // 4:3 tablet
  [1536, 720], // 2.13:1
  [1280, 860], // tall browser window
];

describe("solar system sky explorer data, responsive layout and clips", () => {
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
  });

  it("provides 3 short clean Hungarian facts per body and correct uppercase Hungarian labels", () => {
    for (const body of CELESTIAL_BODIES) {
      expect(body.facts).toHaveLength(3);
      expect(new Set(body.facts).size).toBe(3);
      for (const fact of body.facts) {
        expect(fact.length).toBeGreaterThanOrEqual(25);
        expect(fact.length).toBeLessThanOrEqual(100);
        expect(fact.endsWith(".") || fact.endsWith("!")).toBe(true);
        expect(fact).not.toMatch(/[\d°%]/);
      }
      expect(body.facts.join(" ").toLowerCase()).toContain(
        body.nameHu === "kisbolygó-öv" ? "kisbolygóöv" : body.nameHu.split("-")[0]!.toLowerCase(),
      );
    }
    // User requirement: spoken facts about every planet mention which-number planet it is from the Sun.
    for (const body of CELESTIAL_BODIES.filter((b) => b.kind === "planet")) {
      expect(body.planetOrder).toBeGreaterThanOrEqual(1);
      expect(body.planetOrder).toBeLessThanOrEqual(8);
      const ord = PLANET_ORDINAL_HU[body.planetOrder! - 1]!;
      for (const f of body.facts) {
        expect(f.toLowerCase(), `${body.id} fact should state ordinal "${ord}"`).toContain(ord);
      }
    }

    expect(upperWord(CELESTIAL_BODY_BY_ID["merkur"]!.nameHu)).toBe("MERKÚR");
    expect(upperWord(CELESTIAL_BODY_BY_ID["kisbolygoov"]!.nameHu)).toBe("KISBOLYGÓ-ÖV");
    expect(upperWord(CELESTIAL_BODY_BY_ID["halley"]!.nameHu)).toBe("HALLEY-ÜSTÖKÖS");

    expect(CELESTIAL_BODY_BY_ID["halley"]!.facts.join(" ")).toContain("hetvenhat");
    expect(CELESTIAL_BODY_BY_ID["halley"]!.facts.join(" ")).toContain("kétezerhatvanegy");
    expect(CELESTIAL_BODY_BY_ID["merkur"]!.facts.join(" ")).toContain("nyolcvannyolc");
    expect(CELESTIAL_BODY_BY_ID["szaturnusz"]!.facts.join(" ")).toContain("gyűrű");
    expect(CELESTIAL_BODY_BY_ID["bennu"]!.facts.join(" ")).toContain("űrszonda");
  });

  it("fills any viewport generously: non-overlapping bodies, collision-free labels and nested non-crossing orbits", () => {
    for (const [W, H] of TEST_VIEWPORTS) {
      const layout = computeSolarLayout(W, H);
      expect(layout.spots).toHaveLength(13);
      expect(layout.width).toBe(W);
      expect(layout.height).toBe(H);
      expect(layout.card.w).toBeGreaterThanOrEqual(W * 0.96); // card spans nearly full viewport width
      expect(layout.card.y + layout.card.h / 2).toBeLessThanOrEqual(H);

      const labelRects: Array<{ id: string; x0: number; x1: number; y0: number; y1: number }> = [];
      for (const sp of layout.spots) {
        expect(sp.x - sp.r, `${sp.id} minX ${W}x${H}`).toBeGreaterThanOrEqual(8);
        expect(sp.x + sp.r, `${sp.id} maxX ${W}x${H}`).toBeLessThanOrEqual(W - 8);
        expect(sp.y - sp.size / 2, `${sp.id} top below header ${W}x${H}`).toBeGreaterThanOrEqual(84);
        expect(sp.y + sp.r, `${sp.id} above card ${W}x${H}`).toBeLessThan(cardTopOf(layout));

        labelRects.push({
          id: sp.id,
          x0: sp.x + sp.labelDx - sp.labelW / 2,
          x1: sp.x + sp.labelDx + sp.labelW / 2,
          y0: sp.y + sp.labelDy - sp.labelH / 2,
          y1: sp.y + sp.labelDy + sp.labelH / 2,
        });
      }

      for (let i = 0; i < layout.spots.length; i += 1) {
        for (let j = i + 1; j < layout.spots.length; j += 1) {
          const a = layout.spots[i]!, b = layout.spots[j]!;
          const dist = Math.hypot(a.x - b.x, a.y - b.y);
          expect(dist, `${W}x${H} ${a.id}/${b.id} hit circles`).toBeGreaterThanOrEqual(a.r + b.r + 20);
        }
      }

      // Label pills never overlap any other label pill or any body icon square, and stay inside safe card/header bounds.
      for (const r of labelRects) {
        expect(r.x0, `${r.id} label minX ${W}x${H}`).toBeGreaterThanOrEqual(4);
        expect(r.x1, `${r.id} label maxX ${W}x${H}`).toBeLessThanOrEqual(W - 4);
        expect(r.y0, `${r.id} label top ${W}x${H}`).toBeGreaterThanOrEqual(82);
        expect(r.y1, `${r.id} label bottom above card ${W}x${H}`).toBeLessThanOrEqual(cardTopOf(layout) - 4);
        for (const sp of layout.spots) {
          if (sp.size <= 0) continue;
          const half = sp.size / 2;
          const overlapIcon = r.x0 < sp.x + half && r.x1 > sp.x - half && r.y0 < sp.y + half && r.y1 > sp.y - half;
          expect(overlapIcon, `${W}x${H} label ${r.id} overlaps icon ${sp.id}`).toBe(false);
        }
      }
      for (let i = 0; i < labelRects.length; i += 1) {
        for (let j = i + 1; j < labelRects.length; j += 1) {
          const a = labelRects[i]!, b = labelRects[j]!;
          const overlap = a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
          expect(overlap, `${W}x${H} labels ${a.id}/${b.id}`).toBe(false);
        }
      }

      // Planet orbits: exact ellipse math and strictly nested non-crossing semi-axes around the Sun.
      const sun = spotInLayout(layout, "nap");
      let prevRx = 0, prevRy = 0;
      for (const id of PLANET_IDS_IN_ORDER) {
        const sp = spotInLayout(layout, id);
        const norm = ((sp.x - sun.x) / sp.orbitRx) ** 2 + ((sp.y - sun.y) / sp.orbitRy) ** 2;
        expect(norm, `${W}x${H} ${id} on orbit ellipse`).toBeCloseTo(1, 7);
        expect(sp.orbitRx).toBeGreaterThan(prevRx);
        expect(sp.orbitRy).toBeGreaterThan(prevRy);
        prevRx = sp.orbitRx;
        prevRy = sp.orbitRy;
      }

      // Slim belt arch: rocks sit strictly between Mars's and Jupiter's elliptical orbits,
      // form a thin ribbon in the gap, stay well outside every body hit circle and arch cleanly.
      const mars = spotInLayout(layout, "mars");
      const jup = spotInLayout(layout, "jupiter");
      const belt = spotInLayout(layout, "kisbolygoov");
      expect(layout.beltRocks.length).toBeGreaterThanOrEqual(24);

      const beltLabelRect = {
        x0: belt.x + belt.labelDx - belt.labelW / 2,
        x1: belt.x + belt.labelDx + belt.labelW / 2,
        y0: belt.y + belt.labelDy - belt.labelH / 2,
        y1: belt.y + belt.labelDy + belt.labelH / 2,
      };
      const rxList: number[] = [];
      for (const rock of layout.beltRocks) {
        const dMars = Math.hypot((rock.x - sun.x) / mars.orbitRx, (rock.y - sun.y) / mars.orbitRy);
        const dJup = Math.hypot((rock.x - sun.x) / jup.orbitRx, (rock.y - sun.y) / jup.orbitRy);
        expect(dMars, `${W}x${H} rock outside Mars orbit`).toBeGreaterThan(1);
        expect(dJup, `${W}x${H} rock inside Jupiter orbit`).toBeLessThan(1);
        rxList.push(dMars * mars.orbitRx);
        expect(rock.y - rock.size / 2).toBeGreaterThanOrEqual(84);
        expect(rock.y + rock.size / 2).toBeLessThanOrEqual(cardTopOf(layout));
        const inBeltLabel =
          rock.x + rock.size / 2 > beltLabelRect.x0 &&
          rock.x - rock.size / 2 < beltLabelRect.x1 &&
          rock.y + rock.size / 2 > beltLabelRect.y0 &&
          rock.y - rock.size / 2 < beltLabelRect.y1;
        expect(inBeltLabel, `${W}x${H} rock over belt label`).toBe(false);
        // Every rock sprite must sit well outside every non-belt hit circle (Moon & planets).
        for (const sp of layout.spots) {
          if (sp.id === "kisbolygoov") continue;
          const clearBeyondHitCircle = Math.hypot(rock.x - sp.x, rock.y - sp.y) - rock.size / 2 - sp.r;
          expect(clearBeyondHitCircle, `${W}x${H} rock clear of ${sp.id} hit circle`).toBeGreaterThanOrEqual(8);
        }
      }

      // Slimness: rock band radial thickness is <=30% of the Mars–Jupiter orbit spacing.
      const bandThicknessRatio = (Math.max(...rxList) - Math.min(...rxList)) / (jup.orbitRx - mars.orbitRx);
      expect(bandThicknessRatio, `${W}x${H} belt thin ribbon ratio`).toBeLessThanOrEqual(0.3);

      // Widely spread along the orbit arc (NOT bunched in one spot): wide vertical & angular coverage,
      // and every third of the arc has multiple rocks.
      const ys = layout.beltRocks.map((r) => r.y).sort((a, b) => a - b);
      const ySpan = ys[ys.length - 1]! - ys[0]!;
      expect(ySpan, `${W}x${H} belt vertical spread`).toBeGreaterThan(250);
      const thirdH = ySpan / 3;
      const thirdCounts = [0, 0, 0];
      for (const y of ys) {
        const idx = Math.min(2, Math.floor((y - ys[0]!) / (thirdH + 0.01)));
        thirdCounts[idx]! += 1;
      }
      for (const c of thirdCounts) {
        expect(c, `${W}x${H} belt rocks in each third`).toBeGreaterThanOrEqual(4);
      }
      const asp = mars.orbitRy / mars.orbitRx;
      const angles = layout.beltRocks
        .map((r) => (Math.atan2(r.y - sun.y, (r.x - sun.x)) * 180) / Math.PI)
        .sort((a, b) => a - b);
      void asp;
      const ellipseAngles = layout.beltRocks
        .map((r) => (Math.atan2((r.y - sun.y) / asp, r.x - sun.x) * 180) / Math.PI)
        .sort((a, b) => a - b);
      expect(ellipseAngles[ellipseAngles.length - 1]! - ellipseAngles[0]!, `${W}x${H} ellipse angle spread`).toBeGreaterThan(45);
      void angles;
    }
  });

  it("keeps orbitForOffset math consistent and ships 40 SPACE_CLIPS in ALL_CLIPS and manifest", () => {
    const { rx, ry } = orbitForOffset(300, 124, 0.62);
    expect(((300 / rx) ** 2 + (124 / ry) ** 2)).toBeCloseTo(1, 8);

    expect(SPACE_CLIPS).toHaveLength(40);
    expect(ALL_CLIPS).toHaveLength(351 + EARTH_CLIPS.length);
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

function cardTopOf(layout: ReturnType<typeof computeSolarLayout>): number {
  return layout.card.y - layout.card.h / 2;
}

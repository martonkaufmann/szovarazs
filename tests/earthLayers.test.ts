import { describe, expect, it } from "vitest";
import {
  EARTH_INTRO_KEY,
  EARTH_LAYER_BY_ID,
  EARTH_LAYERS,
  EARTH_LAYER_IDS,
  earthFactKey,
} from "../src/data/earthLayers.ts";
import { computeEarthLayout, EARTH_RING_FRACS, LAYER_HIGHLIGHT_SPAN, layerAtRadiusRatio } from "../src/logic/earthLayout.ts";
import {
  diveRowSources,
  diveSeamScreenY,
  earthDiveGeometry,
  earthDivePitch,
} from "../src/logic/earthDiveMath.ts";
import { ALL_CLIPS, CLIP_BY_KEY, EARTH_CLIPS } from "../src/data/clipScript.ts";
import { upperWord } from "../src/logic/textDisplay.ts";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const VIEWPORTS: ReadonlyArray<readonly [number, number]> = [
  [1280, 720], [1280, 800], [1706, 720], [1280, 960], [1536, 720], [1280, 860],
];

describe("Earth layers data, current scientific facts, clips and responsive layout", () => {
  it("defines 6 unique layers from surface to center (crust, lithosphere, asthenosphere, mantle, outer & inner core)", () => {
    expect(EARTH_LAYERS).toHaveLength(6);
    expect(EARTH_LAYER_IDS).toEqual(["kereg", "litoszfera", "asztenszfera", "kopeny", "kulsomag", "belsomag"]);
    for (const l of EARTH_LAYERS) {
      expect(l.id).toMatch(/^[a-z]+$/);
      expect(EARTH_LAYER_BY_ID[l.id]).toBe(l);
    }
    expect(new Set(EARTH_LAYERS.map((l) => l.nameHu)).size).toBe(6);
  });

  it("provides 3 clean spoken Hungarian facts per layer with current (2024–2026) science and clean TTS number phrasing", () => {
    for (const layer of EARTH_LAYERS) {
      expect(layer.facts).toHaveLength(3);
      expect(new Set(layer.facts).size).toBe(3);
      for (const f of layer.facts) {
        expect(f.length).toBeGreaterThanOrEqual(50);
        expect(f.length).toBeLessThanOrEqual(105);
        expect(f.endsWith(".") || f.endsWith("!")).toBe(true);
        // Never write digit ranges with hyphen/en-dash (eSpeak would read "mínusz").
        expect(f).not.toMatch(/\d\s*[-–]\s*\d/);
      }
    }
    // Up-to-date / modern seismology & geophysics highlights:
    expect(EARTH_LAYER_BY_ID["belsomag"]!.facts.join(" ")).toContain("2025-ös");
    expect(EARTH_LAYER_BY_ID["belsomag"]!.facts.join(" ")).toContain("deformálódhat");
    expect(EARTH_LAYER_BY_ID["belsomag"]!.facts.join(" ")).toContain("3,6 millió");
    expect(EARTH_LAYER_BY_ID["kopeny"]!.facts.join(" ")).toContain("84 százaléka");
    expect(EARTH_LAYER_BY_ID["kopeny"]!.facts.join(" ")).toContain("2900");
    expect(EARTH_LAYER_BY_ID["kulsomag"]!.facts.join(" ")).toContain("nyíróhullámok");
    expect(EARTH_LAYER_BY_ID["kulsomag"]!.facts.join(" ")).toContain("hidrogénnel");
    expect(EARTH_LAYER_BY_ID["asztenszfera"]!.facts.join(" ")).toContain("Nem olvadt magma");
    expect(EARTH_LAYER_BY_ID["litoszfera"]!.facts.join(" ")).toContain("1 és 15 centimétert");
    expect(upperWord("Litoszféra")).toBe("LITOSZFÉRA");
    expect(upperWord("Aszténoszféra")).toBe("ASZTÉNOSZFÉRA");
  });

  it("ships 19 EARTH_CLIPS (18 facts + 1 welcome), all in ALL_CLIPS (370) and audio manifest", () => {
    expect(EARTH_CLIPS).toHaveLength(19);
    expect(ALL_CLIPS).toHaveLength(370);
    expect(new Set(ALL_CLIPS.map((c) => c.key)).size).toBe(ALL_CLIPS.length);
    expect(new Set(ALL_CLIPS.map((c) => c.file)).size).toBe(ALL_CLIPS.length);
    expect(EARTH_INTRO_KEY).toBe("earth:intro");
    for (const layer of EARTH_LAYERS) {
      ([1, 2, 3] as const).forEach((n) => {
        expect(CLIP_BY_KEY[earthFactKey(layer.id, n)]?.text).toBe(layer.facts[n - 1]);
      });
    }
    const manifest = JSON.parse(readFileSync(join(root, "public/assets/audio/manifest.json"), "utf8"));
    for (const clip of EARTH_CLIPS) {
      expect(manifest.clips[clip.key]?.file).toBe(clip.file);
      expect(["placeholder", "omnivoice"]).toContain(manifest.clips[clip.key]?.source);
      expect(manifest.clips[clip.key]?.durationSec).toBeGreaterThan(2);
    }
  });

  it("lays out non-overlapping buttons and clear globe cross-section on all viewports", () => {
    for (const [W, H] of VIEWPORTS) {
      const L = computeEarthLayout(W, H);
      expect(L.buttons).toHaveLength(6);
      expect(L.card.w).toBeGreaterThanOrEqual(W * 0.96);
      expect(L.globe.cy - L.globe.r).toBeGreaterThanOrEqual(L.headerBottom);
      expect(L.globe.cy + L.globe.r).toBeLessThanOrEqual(L.cardTop);
      expect(L.globe.cx - L.globe.r).toBeGreaterThanOrEqual(8);
      for (const b of L.buttons) {
        expect(b.y - b.h / 2).toBeGreaterThanOrEqual(L.headerBottom);
        expect(b.y + b.h / 2).toBeLessThanOrEqual(L.cardTop);
        expect(b.x - b.w / 2).toBeGreaterThan(L.globe.cx + L.globe.r); // buttons never overlap globe
        expect(b.x + b.w / 2).toBeLessThanOrEqual(W);
        expect(Math.hypot(b.x - b.x, 0)).toBe(0);
      }
      for (let i = 0; i < L.buttons.length; i += 1) {
        for (let j = i + 1; j < L.buttons.length; j += 1) {
          const a = L.buttons[i]!, b = L.buttons[j]!;
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          expect(d, `${W}x${H} hotspot circles`).toBeGreaterThan(a.hotspotR + b.hotspotR);
          expect(Math.abs(a.y - b.y)).toBeGreaterThan((a.h + b.h) / 2); // button rects non-overlapping
        }
      }
    }

    // Ring radius ratio hit-test and highlight spans cover all layers consistently.
    expect(layerAtRadiusRatio(0.1)).toBe("belsomag");
    expect(layerAtRadiusRatio(0.35)).toBe("kulsomag");
    expect(layerAtRadiusRatio(0.7)).toBe("kopeny");
    expect(layerAtRadiusRatio(0.9)).toBe("asztenszfera");
    expect(layerAtRadiusRatio(0.955)).toBe("litoszfera");
    expect(layerAtRadiusRatio(0.995)).toBe("kereg");
    expect(EARTH_RING_FRACS.innerCore).toBeLessThan(EARTH_RING_FRACS.outerCore);
    for (const id of EARTH_LAYER_IDS) {
      const [a, b] = LAYER_HIGHLIGHT_SPAN[id];
      expect(b).toBeGreaterThan(a);
    }
  });

  it("first-person dive pitch math lands pixel-exactly on Earth source and joins seam without gaps or overlaps", () => {
    for (const [W, H] of [[1280, 720], [1280, 800], [1706, 720], [1280, 960]] as const) {
      const g = earthDiveGeometry(W, H);
      // Down: 0 -> -alphaFinal; up: -alphaFinal -> 0
      expect(earthDivePitch("down", 0, g.alphaFinal)).toBe(0);
      expect(earthDivePitch("down", 1, g.alphaFinal)).toBeCloseTo(-g.alphaFinal, 10);
      expect(earthDivePitch("up", 0, g.alphaFinal)).toBeCloseTo(-g.alphaFinal, 10);
      expect(earthDivePitch("up", 1, g.alphaFinal)).toBe(0);

      // Start frame: every screen row maps to itself in Map.
      for (const ys of [0, 50, 200, 500, H - 1, H - 0.1]) {
        const r = diveRowSources(g, 0, ys, H);
        expect(r.isMap).toBe(true);
        expect(r.mapY).toBeCloseTo(ys, 8);
      }

      // End frame (landing): every interior screen row maps to itself in Earth canvas.
      for (const ys of [0.5, 1, 50, 300, 600, H - 1]) {
        const r = diveRowSources(g, -g.alphaFinal, ys, H);
        expect(r.isMap, `${W}x${H} ys=${ys} should be Earth`).toBe(false);
        expect(r.earthY).toBeCloseTo(ys, 4);
      }

      // Seam continuity at all intermediate pitches: just above seam is Map bottom, just below is Earth top.
      for (const p of [0.1, 0.3, 0.5, 0.7, 0.9]) {
        const alpha = earthDivePitch("down", p, g.alphaFinal);
        const ySeam = diveSeamScreenY(g, alpha);
        const above = diveRowSources(g, alpha, ySeam - 0.5, H);
        const below = diveRowSources(g, alpha, ySeam + 0.5, H);
        expect(above.isMap).toBe(true);
        expect(above.mapY).toBeLessThanOrEqual(H);
        expect(below.isMap).toBe(false);
        expect(below.earthY).toBeGreaterThanOrEqual(-1e-6);
      }
    }
  });
});

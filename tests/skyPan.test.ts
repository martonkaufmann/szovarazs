import { describe, expect, it } from "vitest";
import {
  SKY_PAN_DURATION_MS,
  SKY_PAN_HALF_FOV_DEG,
  easeInOutCubic,
  mapPixelRay,
  projectWorldRay,
  skyPixelRay,
  skyTiltGeometry,
  skyTiltPitch,
} from "../src/logic/skyPanMath.ts";
import { computeSolarLayout } from "../src/logic/solarLayout.ts";

describe("1st-person spherical pinhole camera tilt math (full-viewport EXPAND)", () => {
  it("eases smoothly from exact 0 to exact 1 (no -0)", () => {
    expect(Object.is(easeInOutCubic(0), 0)).toBe(true);
    expect(Object.is(easeInOutCubic(-0.5), 0)).toBe(true);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.5)).toBe(0.5);
    expect(SKY_PAN_DURATION_MS).toBeGreaterThanOrEqual(1200);
    expect(SKY_PAN_HALF_FOV_DEG).toBe(28);
  });

  it("covers the entire logical viewport full-bleed (no letterbox box) on all aspect ratios", () => {
    for (const [w, h] of [[1280, 720], [1280, 800], [1706, 720], [1280, 960]] as const) {
      const g = skyTiltGeometry(w, h);
      expect(g.fitX).toBe(0);
      expect(g.fitY).toBe(0);
      expect(g.fitW).toBe(w);
      expect(g.fitH).toBe(h);
      expect((g.alphaFinal * 180) / Math.PI).toBeCloseTo(56, 5);
    }
  });

  it("stitches horizon seam seamlessly: Map top edge equals Sky bottom edge at every pitch angle and aspect ratio", () => {
    for (const [w, h] of [[1280, 720], [1706, 720], [1280, 960]] as const) {
      const g = skyTiltGeometry(w, h);
      for (const p of [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1]) {
        const alpha = skyTiltPitch("up", p, g.alphaFinal);
        for (const frac of [0, 0.2, 0.5, 0.8, 1]) {
          const skyRay = skyPixelRay(g, frac * w, h);
          const x0 = g.cx + (g.f * skyRay[0]) / skyRay[2];
          const mapTop = projectWorldRay(g, alpha, mapPixelRay(g, x0, 0));
          const skyBottom = projectWorldRay(g, alpha, skyRay);
          expect(skyBottom.x, `x seam ${w}x${h} p=${p}`).toBeCloseTo(mapTop.x, 6);
          expect(skyBottom.y, `y seam ${w}x${h} p=${p}`).toBeCloseTo(mapTop.y, 6);
        }
      }
    }
  });

  it("lands every celestial body pixel-perfectly on its responsive SolarSystem position at end of upward tilt", () => {
    for (const [w, h] of [[1280, 720], [1280, 800], [1706, 720], [1280, 960]] as const) {
      const g = skyTiltGeometry(w, h);
      const layout = computeSolarLayout(w, h);
      const alphaEnd = skyTiltPitch("up", 1, g.alphaFinal);
      for (const sp of layout.spots) {
        const endPos = projectWorldRay(g, alphaEnd, skyPixelRay(g, sp.x, sp.y));
        expect(endPos.x, sp.id).toBeCloseTo(sp.x, 7);
        expect(endPos.y, sp.id).toBeCloseTo(sp.y, 7);
      }
      // At pitch 0 the entire pure-sky bottom edge starts at/above the top of the screen.
      for (const frac of [0, 0.25, 0.5, 0.75, 1]) {
        const startBottom = projectWorldRay(g, 0, skyPixelRay(g, frac * w, h));
        expect(startBottom.y).toBeLessThanOrEqual(0.001);
      }
    }
  });

  it("moves islands downward on upward tilt and reverses monotonically on downward tilt", () => {
    const g = skyTiltGeometry(1280, 720);
    const mapCenterRay = mapPixelRay(g, 640, 360);
    const c0 = projectWorldRay(g, skyTiltPitch("up", 0, g.alphaFinal), mapCenterRay);
    const cMid = projectWorldRay(g, skyTiltPitch("up", 0.5, g.alphaFinal), mapCenterRay);
    const cEnd = projectWorldRay(g, skyTiltPitch("up", 1, g.alphaFinal), mapCenterRay);
    expect(c0.y).toBeCloseTo(360, 6);
    expect(cMid.y).toBeGreaterThan(c0.y);
    expect(cEnd.y).toBeGreaterThan(720);

    expect(skyTiltPitch("down", 0, g.alphaFinal)).toBeCloseTo(g.alphaFinal, 10);
    expect(skyTiltPitch("down", 1, g.alphaFinal)).toBe(0);
  });
});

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
import { SPACE_BODY_SPOTS } from "../src/logic/solarLayout.ts";

describe("1st-person spherical pinhole camera tilt math", () => {
  it("eases smoothly from exact 0 to exact 1 (no -0)", () => {
    expect(Object.is(easeInOutCubic(0), 0)).toBe(true);
    expect(Object.is(easeInOutCubic(-0.5), 0)).toBe(true);
    expect(easeInOutCubic(1)).toBe(1);
    expect(easeInOutCubic(0.5)).toBe(0.5);
    expect(SKY_PAN_DURATION_MS).toBeGreaterThanOrEqual(1200);
    expect(SKY_PAN_HALF_FOV_DEG).toBe(28);
  });

  it("fits 1280x720 box inside any aspect ratio and pitches ~56 degrees up on 16:9", () => {
    const g = skyTiltGeometry(1280, 720);
    expect(g.fitX).toBe(0);
    expect(g.fitY).toBe(0);
    expect(g.fitW).toBe(1280);
    expect(g.fitH).toBe(720);
    expect((g.alphaFinal * 180) / Math.PI).toBeCloseTo(56, 5);

    const wide = skyTiltGeometry(1600, 720);
    expect(wide.fitH).toBe(720);
    expect(wide.fitW).toBeCloseTo(1280, 6);
    expect(wide.fitX).toBeCloseTo(160, 6);

    const tall = skyTiltGeometry(1024, 768);
    expect(tall.fitW).toBe(1024);
    expect(tall.fitH).toBe(576);
    expect(tall.fitY).toBe(96);
  });

  it("stitches horizon seam seamlessly: Map top edge equals Sky bottom edge at every pitch angle", () => {
    for (const [w, h] of [[1280, 720], [1440, 720], [1024, 768]] as const) {
      const g = skyTiltGeometry(w, h)!;
      for (const p of [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1]) {
        const alpha = skyTiltPitch("up", p, g.alphaFinal);
        for (const frac of [0, 0.2, 0.5, 0.8, 1]) {
          // Sky bottom point's world ray intersects Map's top edge (y=0) at x0 along the same great circle.
          const skyRay = skyPixelRay(g, frac * 1280, 720);
          const x0 = g.cx + (g.f * skyRay[0]) / skyRay[2];
          const mapTop = projectWorldRay(g, alpha, mapPixelRay(g, x0, 0));
          const skyBottom = projectWorldRay(g, alpha, skyRay);
          expect(skyBottom.x, `x seam w=${w} p=${p}`).toBeCloseTo(mapTop.x, 6);
          expect(skyBottom.y, `y seam w=${w} p=${p}`).toBeCloseTo(mapTop.y, 6);
        }
      }
    }
  });

  it("lands every celestial body pixel-perfectly on its final SolarSystem position at end of upward tilt", () => {
    const g = skyTiltGeometry(1280, 720);
    const alphaEnd = skyTiltPitch("up", 1, g.alphaFinal);
    for (const sp of SPACE_BODY_SPOTS) {
      const endPos = projectWorldRay(g, alphaEnd, skyPixelRay(g, sp.x, sp.y));
      expect(endPos.x, sp.id).toBeCloseTo(sp.x, 8);
      expect(endPos.y, sp.id).toBeCloseTo(sp.y, 8);

      // Before tilting (pitch 0) each body starts above the screen and moves downward into place.
      const startPos = projectWorldRay(g, 0, skyPixelRay(g, sp.x, sp.y));
      expect(startPos.y, `${sp.id} starts above`).toBeLessThanOrEqual(0.001);
      expect(endPos.y).toBeGreaterThanOrEqual(startPos.y);
    }
  });

  it("moves islands downward with perspective foreshortening on upward tilt and reverses on downward", () => {
    const g = skyTiltGeometry(1280, 720);
    const mapCenterRay = mapPixelRay(g, 640, 360);
    const mapBottomCenterRay = mapPixelRay(g, 640, 720);

    const c0 = projectWorldRay(g, skyTiltPitch("up", 0, g.alphaFinal), mapCenterRay);
    const cMid = projectWorldRay(g, skyTiltPitch("up", 0.5, g.alphaFinal), mapCenterRay);
    const cEnd = projectWorldRay(g, skyTiltPitch("up", 1, g.alphaFinal), mapBottomCenterRay);

    expect(c0.y).toBeCloseTo(360, 6);
    expect(cMid.y).toBeGreaterThan(c0.y); // horizon / map sinking down as camera tilts up
    expect(cEnd.y).toBeGreaterThan(720); // map bottom sunk completely below viewport bottom

    // Horizontal perspective foreshortening: map width near horizon narrows vs bottom.
    const alphaMid = skyTiltPitch("up", 0.5, g.alphaFinal);
    const topLeft = projectWorldRay(g, alphaMid, mapPixelRay(g, 0, 40));
    const topRight = projectWorldRay(g, alphaMid, mapPixelRay(g, 1280, 40));
    expect(topRight.x - topLeft.x).toBeLessThan(1280); // perspective narrowing

    // Downward tilt runs the exact reverse: starts at alphaFinal and ends at 0.
    expect(skyTiltPitch("down", 0, g.alphaFinal)).toBeCloseTo(g.alphaFinal, 10);
    expect(skyTiltPitch("down", 1, g.alphaFinal)).toBe(0);
    expect(skyTiltPitch("down", 0.5, g.alphaFinal)).toBeCloseTo(g.alphaFinal / 2, 10);
  });
});

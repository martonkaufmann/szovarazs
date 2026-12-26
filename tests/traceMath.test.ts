import { describe, expect, it } from "vitest";
import { TRACE_GLYPHS } from "../src/data/traceGlyphs.ts";
import {
  TRACE_CHAIN_MAX_GAP,
  TRACE_FORWARD_ARC,
  TRACE_MIN_DRAG_TRAVEL,
  canChainStrokes,
  computeTraceAdvance,
  cumulativeArc,
  hasMinDragTravel,
  pointAtSample,
  projectForwardOnStroke,
  sampleArc,
  traceCorridorRadius,
  traceFinishGrace,
  traceStartRadius,
  traceStartTouchRadius,
  type TracePoint,
} from "../src/logic/traceMath.ts";

describe("trace tolerances", () => {
  it("gives normal strokes a big start radius and a dot-safe radius for single-point accents", () => {
    expect(traceStartRadius(38)).toBeGreaterThanOrEqual(52);
    expect(traceStartRadius(30.6)).toBeGreaterThanOrEqual(52);
    expect(traceStartRadius(25)).toBeGreaterThanOrEqual(52);
    // Normal start target is larger than the corridor radius itself.
    expect(traceStartRadius(38)).toBeGreaterThan(traceCorridorRadius(38));
    // Ö/Ü dots are ~54 data px apart; two dot tap zones must never overlap.
    expect(traceStartTouchRadius(25, true)).toBeLessThan(54.1 / 2);
    expect(traceStartTouchRadius(25, false)).toBe(traceStartRadius(25));
  });

  it("keeps wide corridor radius but tight tip-only completion grace", () => {
    expect(traceCorridorRadius(38)).toBeCloseTo(45.6, 5);
    expect(traceCorridorRadius(30.6)).toBeCloseTo(36.72, 5);
    expect(traceCorridorRadius(25)).toBe(32);
    // Tip tolerance is tiny (6–12 data px), never 28% of the stroke.
    expect(traceFinishGrace(44, 25)).toBe(6);
    expect(traceFinishGrace(180, 30)).toBeCloseTo(9, 5);
    expect(traceFinishGrace(600, 38)).toBe(12);
    // 20% left on a 200px stroke (40px remaining) is well outside grace.
    expect(traceFinishGrace(200, 30)).toBeLessThan(200 * 0.2);
  });
});

describe("trace sample and arc helpers", () => {
  const pts: TracePoint[] = [
    [0, 0],
    [100, 0],
  ];

  it("interpolates points and cumulative arc at fractional sample indices", () => {
    const cum = cumulativeArc(pts);
    expect(cum).toEqual([0, 100]);
    expect(pointAtSample(pts, 0.25)).toEqual({ x: 25, y: 0 });
    expect(pointAtSample(pts, 1)).toEqual({ x: 100, y: 0 });
    expect(sampleArc(cum, 0.25)).toBeCloseTo(25, 6);
    expect(sampleArc(cum, 1)).toBeCloseTo(100, 6);
  });

  it("projects only forward within the arc lookahead window and never behind the frontier", () => {
    const cum = cumulativeArc(pts);
    const behind = projectForwardOnStroke(pts, cum, 10, 0, 0.5, TRACE_FORWARD_ARC);
    expect(behind.arc).toBeCloseTo(50, 6);
    expect(behind.sampleIndex).toBeCloseTo(0.5, 6);

    const farAhead = projectForwardOnStroke(pts, cum, 180, 0, 0, TRACE_FORWARD_ARC);
    expect(farAhead.arc).toBeLessThanOrEqual(TRACE_FORWARD_ARC + 1e-6);
    expect(farAhead.x).toBeCloseTo(TRACE_FORWARD_ARC, 6);
  });
});

describe("trace advance rules (no start/drift deadlock)", () => {
  const strokeWidth = 38;
  const pts: TracePoint[] = [
    [0, 0],
    [200, 0],
  ];
  const cum = cumulativeArc(pts);
  const totalArc = cum[cum.length - 1]!;

  it("touching 38px past the star inside the start circle then dragging forward advances every step without stalling", () => {
    const startRadius = traceStartTouchRadius(strokeWidth, false);
    const down = { x: 38, y: 0 };
    expect(down.x - pts[0]![0]).toBeLessThanOrEqual(startRadius);

    let progress = 0;
    let moved = false;
    let advancedSteps = 0;
    let stalledSteps = 0;
    const endGrace = traceFinishGrace(totalArc, strokeWidth);

    for (let x = down.x + 4; x <= 200; x += 4) {
      moved = hasMinDragTravel(down.x, down.y, x, 0, moved);
      if (!moved) continue;
      const adv = computeTraceAdvance(pts, cum, x, 0, progress, strokeWidth);
      if (adv) {
        progress = adv.sampleIndex;
        advancedSteps += 1;
      } else if (totalArc - sampleArc(cum, progress) > endGrace) {
        stalledSteps += 1;
      }
      if (totalArc - sampleArc(cum, progress) <= endGrace) break;
    }
    expect(stalledSteps).toBe(0);
    expect(advancedSteps).toBeGreaterThan(10);
    expect(totalArc - sampleArc(cum, progress)).toBeLessThanOrEqual(endGrace);
  });

  it("requires a small real drag before first ink so taps near the star with jitter draw nothing", () => {
    expect(TRACE_MIN_DRAG_TRAVEL).toBeGreaterThanOrEqual(5);
    // 2px tap jitter from the touch-down point: not enough to start drawing.
    expect(hasMinDragTravel(25, 0, 26.4, 1.4, false)).toBe(false);
    // Once dragged past the threshold it stays latched for this touch.
    expect(hasMinDragTravel(25, 0, 32, 0, false)).toBe(true);
    expect(hasMinDragTravel(25, 0, 26.4, 1.4, true)).toBe(true);
  });

  it("resumes smoothly after the finger briefly leaves the corridor and re-enters ahead", () => {
    // Frontier at arc 40 (sample index 0.2).
    const corridor = traceCorridorRadius(strokeWidth);
    expect(computeTraceAdvance(pts, cum, 90, corridor + 30, 0.2, strokeWidth)).toBeNull();
    const resumed = computeTraceAdvance(pts, cum, 95, 10, 0.2, strokeWidth);
    expect(resumed).not.toBeNull();
    expect(resumed!.arc).toBeCloseTo(95, 5);
    expect(resumed!.sampleIndex).toBeCloseTo(95 / 200, 5);
  });

  it("ignores backward finger movement and caps huge forward teleports to the lookahead window", () => {
    expect(computeTraceAdvance(pts, cum, 10, 0, 0.5, strokeWidth)).toBeNull();
    expect(computeTraceAdvance(pts, cum, 300, 0, 0, strokeWidth)).toBeNull();
    const capped = computeTraceAdvance(pts, cum, 100, 0, 0, strokeWidth);
    expect(capped).not.toBeNull();
    expect(capped!.arc).toBeLessThanOrEqual(TRACE_FORWARD_ARC + 1e-6);
  });
});

describe("continuous chaining across shared stroke vertices", () => {
  it("chains the two legs of A, the whole V, L corner and all strokes of Z", () => {
    const g = TRACE_GLYPHS;
    expect(canChainStrokes(g["a"]!.strokes[0], g["a"]!.strokes[1])).toBe(true); // A legs share apex
    expect(canChainStrokes(g["a"]!.strokes[1], g["a"]!.strokes[2])).toBe(false); // crossbar requires lift
    expect(canChainStrokes(g["v"]!.strokes[0], g["v"]!.strokes[1])).toBe(true);
    expect(canChainStrokes(g["l"]!.strokes[0], g["l"]!.strokes[1])).toBe(true);
    expect(canChainStrokes(g["z"]!.strokes[0], g["z"]!.strokes[1])).toBe(true);
    expect(canChainStrokes(g["z"]!.strokes[1], g["z"]!.strokes[2])).toBe(true);
  });

  it("does not chain from a letter into accents, between duplicated dots, or across digraph letters", () => {
    const g = TRACE_GLYPHS;
    expect(canChainStrokes(g["ó"]!.strokes[0], g["ó"]!.strokes[1])).toBe(false);
    expect(canChainStrokes(g["ö"]!.strokes[0], g["ö"]!.strokes[1])).toBe(false);
    expect(canChainStrokes(g["ő"]!.strokes[1], g["ő"]!.strokes[2])).toBe(false);
    expect(canChainStrokes(g["cs"]!.strokes[0], g["cs"]!.strokes[1])).toBe(false);
  });

  it("handles missing strokes and respects the maximum junction gap", () => {
    expect(canChainStrokes(undefined, [[0, 0]])).toBe(false);
    expect(canChainStrokes([[0, 0]], undefined)).toBe(false);
    expect(canChainStrokes([], [[0, 0]])).toBe(false);
    expect(canChainStrokes([[0, 0]], [[TRACE_CHAIN_MAX_GAP, 0]])).toBe(true);
    expect(canChainStrokes([[0, 0]], [[TRACE_CHAIN_MAX_GAP + 0.5, 0]])).toBe(false);
  });
});

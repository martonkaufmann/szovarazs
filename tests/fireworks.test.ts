import { describe, expect, it } from "vitest";
import { planFireworks } from "../src/logic/fireworksPlan.ts";
import { createRng } from "../src/logic/rng.ts";

describe("fireworks planner", () => {
  it("plans 5 staggered shells over ~2s in the sky area away from bottom UI", () => {
    const shells = planFireworks({ rng: createRng(7) });
    expect(shells).toHaveLength(5);
    expect(shells[0]!.delayMs).toBe(0);
    for (let i = 1; i < shells.length; i += 1) {
      expect(shells[i]!.delayMs).toBeGreaterThan(shells[i - 1]!.delayMs);
    }
    expect(shells[shells.length - 1]!.delayMs).toBeLessThanOrEqual(2500);
    for (const s of shells) {
      // Targets stay in the upper/side play area, clear of the word strip and next-arrow.
      expect(s.to.x).toBeGreaterThanOrEqual(120);
      expect(s.to.x).toBeLessThanOrEqual(1160);
      expect(s.to.y).toBeGreaterThanOrEqual(70);
      expect(s.to.y).toBeLessThanOrEqual(480);
      expect(s.from.y).toBeGreaterThan(720);
      expect(s.ascentMs).toBeGreaterThanOrEqual(300);
      expect(s.ascentMs).toBeLessThanOrEqual(450);
      expect(s.burstRadius).toBeGreaterThanOrEqual(115);
      expect(s.burstRadius).toBeLessThanOrEqual(155);
      expect(s.outerCount).toBeGreaterThanOrEqual(14);
      expect(s.outerCount).toBeLessThanOrEqual(16);
      expect(s.innerCount).toBeGreaterThanOrEqual(8);
      expect(s.innerCount).toBeLessThanOrEqual(10);
      expect(s.outerLifeMs).toBeGreaterThan(700);
      expect(s.innerLifeMs).toBeGreaterThan(500);
      expect(s.flashDurationMs).toBeGreaterThan(120);
      expect(s.colors).toHaveLength(2);
      expect(s.colors[0]).not.toBe(s.colors[1]);
    }
  });

  it("is deterministic for a given rng seed", () => {
    const a = planFireworks({ rng: createRng(42) });
    const b = planFireworks({ rng: createRng(42) });
    expect(a).toEqual(b);
    const c = planFireworks({ rng: createRng(43) });
    expect(c).not.toEqual(a);
  });

  it("uses several color palettes across a default show", () => {
    const shells = planFireworks({ rng: createRng(5) });
    const unique = new Set(shells.map((s) => `${s.colors[0]}-${s.colors[1]}`));
    expect(unique.size).toBeGreaterThanOrEqual(3);
  });

  it("supports overrides, cycles custom spots, and clamps shell count", () => {
    const spot = { x: 500, y: 200 };
    const shells = planFireworks(
      { shells: 8, spreadMs: 1400, spots: [spot], rng: createRng(2) },
    );
    expect(shells).toHaveLength(8);
    for (const s of shells) expect(s.to).toEqual(spot);
    expect(shells[shells.length - 1]!.delayMs).toBe(1400);

    expect(planFireworks({ shells: 0, rng: createRng(2) })).toHaveLength(1);
    expect(planFireworks({ shells: 99, rng: createRng(2) })).toHaveLength(12);
    // Empty custom spot list falls back to the default sky spots.
    expect(planFireworks({ shells: 5, spots: [], rng: createRng(2) })).toHaveLength(5);
  });
});

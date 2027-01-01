import { describe, expect, it } from "vitest";
import { beeFlightPose } from "../src/logic/beeFlight.ts";

describe("bee upright side-flight pose", () => {
  it("mirrors horizontally to the travel direction (right = unflipped, left = flipped)", () => {
    expect(beeFlightPose(120, 0, "left").flipX).toBe(false);
    expect(beeFlightPose(120, -40, "left").flipX).toBe(false);
    expect(beeFlightPose(-120, 0, "right").flipX).toBe(true);
    expect(beeFlightPose(-120, 30, "right").flipX).toBe(true);
  });

  it("keeps the current facing on near-vertical legs so it never flickers", () => {
    expect(beeFlightPose(0, 200, "left").flipX).toBe(true);
    expect(beeFlightPose(1.5, -200, "right").flipX).toBe(false);
    expect(beeFlightPose(-1.9, 50, "right").flipX).toBe(false);
  });

  it("climbs and dives with correct upright tilt signs in both facings", () => {
    // Facing right: climbing tilts up (negative), diving tilts down (positive).
    expect(beeFlightPose(200, -50, "left").angle).toBeLessThan(0);
    expect(beeFlightPose(200, 50, "left").angle).toBeGreaterThan(0);
    // Facing left: climbing up-left rotates clockwise (+), diving down-left rotates counterclockwise (-).
    expect(beeFlightPose(-200, -50, "right").angle).toBeGreaterThan(0);
    expect(beeFlightPose(-200, 50, "right").angle).toBeLessThan(0);
  });

  it("clamps steep legs to ±25 degrees so the bee stays upright with wings on top", () => {
    for (const dx of [-300, -40, 40, 300]) {
      for (const dy of [-600, -100, 100, 600]) {
        const pose = beeFlightPose(dx, dy, "left");
        expect(Math.abs(pose.angle)).toBeLessThanOrEqual(25);
      }
    }
    expect(beeFlightPose(10, -600, "left").angle).toBe(-25);
    expect(beeFlightPose(-10, -600, "right").angle).toBe(25);
  });

  it("returns +0 (never -0) when level or stationary", () => {
    const level = beeFlightPose(100, 0, "left");
    expect(level.angle).toBe(0);
    expect(Object.is(level.angle, -0)).toBe(false);
    const still = beeFlightPose(0, 0, "right");
    expect(still.angle).toBe(0);
    expect(Object.is(still.angle, -0)).toBe(false);
  });
});

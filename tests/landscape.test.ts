import { describe, expect, it } from "vitest";
import { gravityDirection, landscapeGeometry } from "../src/pwa/landscape.ts";

describe("always-landscape geometry", () => {
  it("uses landscape directly when the viewport is already wider than tall", () => {
    expect(landscapeGeometry(1280, 720, "ccw", 270)).toEqual({
      rotated: false,
      stageWidth: 1280,
      stageHeight: 720,
      angle: 0,
      direction: "cw",
    });
    expect(landscapeGeometry(390, 390, "cw", 0).rotated).toBe(false);
  });

  it("swaps dimensions and rotates a portrait viewport into a landscape stage", () => {
    expect(landscapeGeometry(768, 1024, null, 0)).toEqual({
      rotated: true,
      stageWidth: 1024,
      stageHeight: 768,
      angle: 90,
      direction: "cw",
    });
    expect(landscapeGeometry(390, 844, "ccw", 0)).toEqual({
      rotated: true,
      stageWidth: 844,
      stageHeight: 390,
      angle: -90,
      direction: "ccw",
    });
    expect(landscapeGeometry(768, 1024, null, 180).angle).toBe(-90);
    expect(landscapeGeometry(768, 1024, null, 540).angle).toBe(-90);
  });
});

describe("landscape direction from gravity", () => {
  it("detects both sideways holds while the screen remains in portrait", () => {
    expect(gravityDirection(0, 90, 0)).toBe("ccw");
    expect(gravityDirection(0, -90, 0)).toBe("cw");
    expect(gravityDirection(8, 74, 0)).toBe("ccw");
    expect(gravityDirection(-6, -74, 0)).toBe("cw");
  });

  it("ignores flat, upright and invalid readings, and accounts for screen rotation", () => {
    expect(gravityDirection(90, 0, 0)).toBeNull();
    expect(gravityDirection(0, 0, 0)).toBeNull();
    expect(gravityDirection(null, 80, 0)).toBeNull();
    expect(gravityDirection(undefined, 80, 0)).toBeNull();
    expect(gravityDirection(Number.NaN, 90, 0)).toBeNull();
    expect(gravityDirection(0, 25, 0)).toBeNull();
    // With the screen already rotated 180°, the gravity direction maps to the opposite turn.
    expect(gravityDirection(0, 90, 180)).toBe("cw");
    expect(gravityDirection(0, -90, 180)).toBe("ccw");
  });
});

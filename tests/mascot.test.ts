import { readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (rel: string): any => JSON.parse(readFileSync(join(root, rel), "utf8"));

describe("mascot bee and art manifest assets", () => {
  it("ships the mascot bee PNG and documents its Flaticon source in CREDITS.md", () => {
    const beePath = join(root, "public/assets/flaticon/mascot/bee.png");
    expect(statSync(beePath).size).toBeGreaterThan(2000);
    const header = readFileSync(beePath).subarray(0, 24).toString("ascii");
    expect(header).toContain("PNG");

    const credits = readFileSync(join(root, "CREDITS.md"), "utf8");
    expect(credits).toContain("809052");
    expect(credits).toContain("Magnific");
  });

  it("keeps legacy mascot, magic pod and layered object art out of the committed art manifest", () => {
    const manifest = readJson("public/assets/art-manifest.json");
    for (const key of ["mascot", "pod", "objects", "uiIcons", "islandIcons"]) {
      expect(manifest[key], `manifest.${key}`).toBeUndefined();
    }
    expect(manifest.mapSprites.length).toBeGreaterThan(0);
    expect(manifest.fx).toEqual(["star4", "star5", "dot", "sparkle", "z"]);
  });
});

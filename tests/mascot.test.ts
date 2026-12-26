import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (rel: string): any => JSON.parse(readFileSync(join(root, rel), "utf8"));

describe("mascot bee asset metadata", () => {
  it("uses the same Magnific / style 15 Special Lineal color family as the other Flaticon icons", () => {
    const selection = readJson("art/flaticon-selection.json");
    expect(selection.mascot).toEqual({
      id: "347297",
      name: "Bee",
      kind: "icon",
      style: "15",
      familyName: "Special",
      author: "Magnific",
      packName: "Easter",
      pngUrl512: "https://cdn-icons-png.flaticon.com/512/347/347297.png",
      pageUrl: "https://www.flaticon.com/free-icon/bee_347297",
      licenseUrl: "https://media.flaticon.com/license/license.pdf",
    });
    // Matches the dominant UI/island/app-icon family: Magnific "Special Lineal color" (style 15).
    const family = [
      selection.appIcon,
      selection.mascot,
      selection.ui.adult,
      selection.ui.album,
      selection.ui.play_again,
      selection.ui.island_game,
      selection.islands.otthon,
    ] as Array<{ author: string; style: string; familyName: string }>;
    for (const item of family) {
      expect(item.author).toBe("Magnific");
      expect(item.style).toBe("15");
      expect(item.familyName).toBe("Special");
    }
  });

  it("keeps legacy mascot, magic pod and layered object art out of the art source and manifest", () => {
    const source = readJson("art/art-source.json");
    const manifest = readJson("public/assets/art-manifest.json");
    for (const key of ["mascot", "pod", "objects", "uiIcons", "islandIcons"]) {
      expect(source[key], `source.${key}`).toBeUndefined();
      expect(manifest[key], `manifest.${key}`).toBeUndefined();
    }
    expect(manifest.mapSprites.length).toBeGreaterThan(0);
    expect(manifest.fx).toEqual(["star4", "star5", "dot", "sparkle", "z"]);
  });
});

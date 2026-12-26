// Authors every layered SVG source file for Szóvarázs into art/svg/ and
// writes art/art-source.json (layer metadata: pivots, draw order, motion).
// Run: node scripts/author-art.mjs  (then build-art.mjs rasterizes via sharp)
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { WORDS } from "../src/data/words.ts";
import { ISLANDS } from "../src/data/islands.ts";
import * as A from "./art-lib.mjs";
import { buildMapArtSpecs } from "./map-art-lib.mjs";

const {
  OUT, SW, SKIN, SKIN_2, svg, circ, ell, rrect, pth, ln, dot, ovalFill, flip, star4, star5,
  eyes, eyesAt, bigEye, openSmile, cheeks, freckles, flower, grassTufts, butterfly,
  backgroundSvg, mapBackgroundSvg, titleBackgroundSvg, podLayers, patchSvg, starFx,
  iconSvg, islandIconSvg, appIconSvg, dressObjectLayerSvg,
} = A;

// Every recipe calls bag() once; capture it so the recipe only has to return
// metadata and the authored SVG layers are collected automatically.
let lastBag = null;
function bag() {
  lastBag = A.bag();
  return lastBag;
}

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SVG_DIR = join(root, "art/svg");
rmSync(SVG_DIR, { recursive: true, force: true });

function writeSvg(relPath, content) {
  const full = join(SVG_DIR, relPath);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

// Helper: leaf shape
const leaf = (x, y, len, ang, fill = "#6CC655") => {
  const d = `M 0 0 Q ${len * 0.45} ${-len * 0.42} ${len} 0 Q ${len * 0.45} ${len * 0.32} 0 0 Z`;
  return `<g transform="translate(${x} ${y}) rotate(${ang})">${pth(d, fill)}</g>`;
};

const teardrop = (x, y, s, fill) =>
  `<g transform="translate(${x} ${y}) scale(${s})">${pth("M 0 -16 Q 12 2 0 11 Q -12 2 0 -16 Z", fill, OUT, 6)}</g>`;

const OBJECT_RECIPES = {
  // ── 1. Otthon ──────────────────────────────────────────────────────────
  mama() {
    const b = bag();
    b.add("body",
      pth("M 68 302 Q 74 234 126 222 L 194 222 Q 246 234 252 302 Z", "#F2789F"),
      pth("M 142 214 L 142 236 Q 160 250 178 236 L 178 214 Z", SKIN),
      ell(160, 152, 60, 64, SKIN),
      ell(100, 162, 11, 15, SKIN), ell(220, 162, 11, 15, SKIN),
      pth("M 100 152 Q 96 80 160 74 Q 224 80 220 152 Q 212 112 184 106 Q 150 98 122 122 Q 108 132 100 152 Z", "#7A4B2A"),
      circ(160, 68, 26, "#7A4B2A"),
    );
    b.add("details",
      pth("M 118 238 Q 160 262 202 238", "none", "#FFD0DF", 7),
      dot(160, 278, 6, "#FFE27A"), dot(160, 294, 6, "#FFE27A"),
      // flower in hair
      circ(214, 108, 13, "#FFD23F", OUT, 5), circ(200, 98, 9, "#FF9BB5", OUT, 4), circ(228, 98, 9, "#FF9BB5", OUT, 4), circ(214, 120, 9, "#FF9BB5", OUT, 4),
      circ(100, 180, 5, "#FFD23F", OUT, 4), circ(220, 180, 5, "#FFD23F", OUT, 4),
    );
    b.add("cheeks", cheeks(160, 180, 44, 15, 9));
    b.add("eyes", eyes(160, 152, 25, 15));
    b.add("mouth", openSmile(160, 186, 19, 19));
    b.add("extra",
      pth("M 234 262 Q 262 234 270 206", "none", OUT, 26),
      pth("M 234 262 Q 262 234 270 206", "none", "#F2789F", 14),
      circ(272, 198, 16, SKIN, OUT, 6),
      pth("M 262 196 Q 258 186 264 182 M 272 190 Q 270 180 276 178 M 280 196 Q 282 186 288 188", "none", OUT, 4),
    );
    return { extraBack: false, extraPivot: [272, 248], motion: "bob", extraAnim: "wave" };
  },

  apa() {
    const b = bag();
    b.add("body",
      pth("M 64 302 Q 70 232 126 220 L 194 220 Q 250 232 256 302 Z", "#5C8FD9"),
      pth("M 142 212 L 142 236 Q 160 250 178 236 L 178 212 Z", SKIN_2),
      ell(160, 152, 58, 64, SKIN_2),
      ell(100, 166, 11, 15, SKIN_2), ell(220, 166, 11, 15, SKIN_2),
      pth("M 102 148 Q 100 82 160 74 Q 220 82 218 148 Q 208 110 160 106 Q 116 110 102 148 Z", "#5B3A22"),
      circ(118, 82, 16, "#5B3A22"), circ(146, 68, 18, "#5B3A22"), circ(178, 68, 18, "#5B3A22"), circ(204, 84, 15, "#5B3A22"),
    );
    b.add("details",
      pth("M 128 224 L 160 250 L 192 224", "none", "#FFFFFF", 8),
      pth("M 130 186 Q 146 174 160 182 Q 174 174 190 186 Q 174 194 160 188 Q 146 194 130 186 Z", "#5B3A22", OUT, 5),
      dot(160, 272, 6, "#FFE27A"), dot(160, 288, 6, "#FFE27A"),
    );
    b.add("cheeks", cheeks(160, 178, 46, 14, 8));
    b.add("eyes", eyes(160, 150, 24, 14));
    b.add("mouth", pth("M 142 204 Q 160 218 178 204", "none", OUT, 6));
    b.add("extra",
      pth("M 86 260 Q 58 232 50 204", "none", OUT, 26),
      pth("M 86 260 Q 58 232 50 204", "none", "#5C8FD9", 14),
      circ(48, 196, 16, SKIN_2, OUT, 6),
      pth("M 38 194 Q 34 184 40 180 M 48 188 Q 46 178 52 176 M 56 194 Q 58 184 64 186", "none", OUT, 4),
    );
    return { extraBack: false, extraPivot: [48, 246], motion: "bob", extraAnim: "wave" };
  },

  baba() {
    const b = bag();
    b.add("body",
      ell(160, 252, 72, 52, "#F6A8C8"),
      circ(104, 286, 18, "#F6A8C8", OUT, 7), circ(216, 286, 18, "#F6A8C8", OUT, 7),
      circ(160, 158, 72, "#F9D1B5"),
      ell(88, 168, 11, 14, "#F9D1B5"), ell(232, 168, 11, 14, "#F9D1B5"),
    );
    b.add("details",
      ell(160, 236, 36, 16, "#FFFFFF", OUT, 5),
      dot(160, 262, 6, "#FFFFFF", 0.9), dot(160, 274, 6, "#FFFFFF", 0.9),
      star4(104, 246, 11, "#FFE27A", OUT, 4), star4(216, 250, 10, "#FFE27A", OUT, 4),
    );
    b.add("cheeks", cheeks(160, 190, 45, 17, 10));
    b.add("eyes", eyes(160, 154, 26, 16));
    b.add("mouth", openSmile(160, 196, 16, 17));
    b.add("extra",
      pth("M 160 90 Q 150 56 176 55 Q 198 55 191 77 Q 186 91 174 80", "none", OUT, 17),
      pth("M 160 90 Q 150 56 176 55 Q 198 55 191 77 Q 186 91 174 80", "none", "#8B5A2B", 8),
    );
    return { extraBack: false, extraPivot: [160, 92], motion: "bob", extraAnim: "wiggle" };
  },

  cica() {
    const b = bag();
    b.add("body",
      ell(160, 254, 62, 48, "#F5A742"),
      ell(160, 268, 34, 28, "#FFE3B8", "none", 0),
      pth("M 100 118 L 112 40 L 160 86 Z", "#F5A742"),
      pth("M 220 118 L 208 40 L 160 86 Z", "#F5A742"),
      pth("M 112 104 L 118 62 L 144 88 Z", "#FFB3C7", "none", 0),
      pth("M 208 104 L 202 62 L 176 88 Z", "#FFB3C7", "none", 0),
      circ(160, 158, 68, "#F5A742"),
    );
    b.add("details",
      pth("M 142 100 Q 160 86 178 100", "none", "#D97A1E", 8),
      pth("M 118 150 Q 90 142 70 154 M 118 164 Q 92 164 74 176 M 202 150 Q 230 142 250 154 M 202 164 Q 228 164 246 176", "none", OUT, 5),
      pth("M 196 240 Q 210 254 204 272", "none", "#D97A1E", 9), pth("M 184 232 Q 196 246 190 260", "none", "#D97A1E", 9),
    );
    b.add("cheeks", cheeks(160, 186, 44, 15, 9));
    b.add("eyes", eyes(160, 154, 26, 15));
    b.add("mouth",
      pth("M 150 174 L 170 174 L 160 186 Z", "#F27B8F", OUT, 5),
      pth("M 160 186 Q 148 202 134 191", "none", OUT, 6),
      pth("M 160 186 Q 172 202 186 191", "none", OUT, 6),
    );
    b.add("extra",
      pth("M 204 264 Q 270 278 280 224 Q 284 196 262 200", "none", OUT, 28),
      pth("M 204 264 Q 270 278 280 224 Q 284 196 262 200", "none", "#F5A742", 15),
      pth("M 252 258 Q 258 246 270 246", "none", "#D97A1E", 7),
      pth("M 276 224 Q 270 214 258 214", "none", "#D97A1E", 7),
    );
    return { extraBack: true, extraPivot: [208, 262], motion: "bob", extraAnim: "wag" };
  },

  hal() {
    const b = bag();
    b.add("body",
      pth("M 64 170 Q 102 86 186 96 Q 250 108 264 168 Q 250 226 186 238 Q 102 248 64 170 Z", "#57B7E8"),
      pth("M 140 98 Q 162 46 200 102 Z", "#3E97D1"),
      pth("M 150 234 Q 170 270 202 232 Z", "#3E97D1"),
      pth("M 172 160 Q 206 174 178 206 Q 162 188 172 160 Z", "#8FD5F5"),
      ovalFill(150, 130, 44, 20, "#FFFFFF", 0.28, -16),
    );
    b.add("details",
      pth("M 196 128 Q 214 140 204 160 M 212 142 Q 228 154 220 172 M 224 158 Q 238 168 232 184", "none", "#2F86BC", 6),
      circ(64, 106, 11, "#CFF1FF", "#6DB6DD", 5), circ(48, 82, 7, "#CFF1FF", "#6DB6DD", 4), circ(84, 78, 6, "#CFF1FF", "#6DB6DD", 4),
    );
    b.add("cheeks", ovalFill(116, 190, 15, 10, "#FF9BB5", 0.5));
    b.add("eyes", bigEye(120, 150, 22));
    b.add("mouth", pth("M 76 180 Q 90 198 108 186", "none", OUT, 6));
    b.add("extra",
      pth("M 240 170 Q 288 130 296 110 Q 310 166 296 216 Q 278 200 240 182 Z", "#3E97D1"),
      pth("M 262 168 Q 276 160 288 142 M 264 182 Q 280 190 292 198", "none", "#2F86BC", 6),
    );
    return { extraBack: true, extraPivot: [242, 172], motion: "bob", extraAnim: "wag" };
  },

  kefe() {
    const b = bag();
    b.add("body",
      rrect(132, 198, 56, 96, 26, "#C98A5B"),
      rrect(70, 88, 180, 124, 44, "#57C4B8"),
      // bristles
      ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => rrect(86 + i * 19, 52, 13, 48, 6, "#FFE7A8", OUT, 5)).join(""),
    );
    b.add("details",
      rrect(88, 104, 144, 92, 32, "#8FE0D6", "none", 0),
      circ(160, 246, 12, "#FFE7A8", OUT, 5),
      dot(104, 124, 5, "#FFFFFF", 0.8), dot(216, 124, 5, "#FFFFFF", 0.8),
    );
    b.add("cheeks", cheeks(160, 176, 48, 14, 8));
    b.add("eyes", eyes(160, 140, 24, 13));
    b.add("mouth", openSmile(160, 172, 17, 15));
    b.add("extra",
      circ(252, 82, 14, "#FFFFFF", OUT, 5), circ(274, 108, 10, "#D9FBF6", OUT, 5), circ(232, 56, 8, "#FFFFFF", OUT, 4),
      star4(276, 62, 9, "#FFE27A", OUT, 3),
    );
    return { extraBack: false, extraPivot: [252, 90], motion: "bob", extraAnim: "float" };
  },

  fog() {
    const b = bag();
    b.add("body",
      pth("M 92 132 Q 86 68 132 62 Q 160 56 188 62 Q 234 68 228 132 Q 228 196 206 246 Q 192 284 176 252 Q 168 226 160 226 Q 152 226 144 252 Q 128 284 114 246 Q 92 196 92 132 Z", "#FFFDF4"),
    );
    b.add("details",
      pth("M 116 100 Q 128 84 152 88", "none", "#ECE5D4", 8),
      pth("M 196 96 Q 206 108 202 124", "none", "#ECE5D4", 7),
      star4(122, 116, 16, "#FFE27A", OUT, 4),
      ovalFill(196, 206, 14, 28, "#EDE6D6", 0.6, 20),
    );
    b.add("cheeks", cheeks(160, 182, 42, 14, 8));
    b.add("eyes", eyes(160, 144, 24, 14));
    b.add("mouth", openSmile(160, 178, 18, 17));
    b.add("extra",
      star4(258, 92, 17, "#FFE27A", OUT, 4), star4(70, 78, 12, "#FFFFFF", OUT, 4), star4(276, 170, 10, "#FFFFFF", OUT, 3), star4(54, 176, 8, "#FFE27A", OUT, 3),
    );
    return { extraBack: false, extraPivot: [160, 160], motion: "bob", extraAnim: "float" };
  },

  nap() {
    const b = bag();
    const rays = [];
    for (let i = 0; i < 10; i += 1) {
      rays.push(`<g transform="rotate(${i * 36} 160 164)">${pth("M 160 26 L 172 62 L 148 62 Z", "#FFB52E")}</g>`);
    }
    b.add("body",
      circ(160, 164, 84, "#FFD23F"),
      circ(160, 164, 66, "#FFE27A", "none", 0),
    );
    b.add("details",
      ovalFill(126, 134, 24, 14, "#FFFFFF", 0.35, -32),
    );
    b.add("cheeks", cheeks(160, 188, 48, 16, 10, "#FF9A62", 0.7));
    b.add("eyes", eyes(160, 156, 27, 16));
    b.add("mouth", openSmile(160, 188, 22, 22));
    b.add("extra", rays.join(""));
    return { extraBack: true, extraPivot: [160, 164], motion: "bob", extraAnim: "spin" };
  },

  // ── 2. Állatok ─────────────────────────────────────────────────────────
  lo() {
    const b = bag();
    b.add("body",
      pth("M 144 302 Q 128 240 138 188 L 196 188 Q 206 240 212 302 Z", "#C98A5B"),
      pth("M 112 116 Q 100 48 136 64 Q 150 76 152 96 Z", "#C98A5B"),
      pth("M 208 116 Q 220 48 184 64 Q 170 76 168 96 Z", "#C98A5B"),
      pth("M 120 84 Q 112 62 128 72 Z", "#F2C7A5", OUT, 5),
      pth("M 200 84 Q 208 62 192 72 Z", "#F2C7A5", OUT, 5),
      ell(160, 150, 64, 70, "#C98A5B"),
      ell(160, 220, 48, 34, "#E8B98A"),
    );
    b.add("details",
      pth("M 138 88 Q 160 68 182 88 Q 172 104 160 96 Q 148 106 138 88 Z", "#6B442A"),
      pth("M 152 142 Q 144 156 152 170", "none", "#A96F42", 7),
      ovalFill(140, 132, 12, 8, "#FFFFFF", 0.3),
      circ(146, 212, 5, "#6B442A", "none", 0), circ(174, 212, 5, "#6B442A", "none", 0),
    );
    b.add("cheeks", cheeks(160, 188, 44, 14, 8));
    b.add("eyes", eyes(160, 148, 26, 15));
    b.add("mouth", pth("M 140 226 Q 160 240 180 226", "none", OUT, 6));
    b.add("extra",
      pth("M 206 284 Q 272 282 272 232 Q 272 208 254 216", "none", OUT, 26),
      pth("M 206 284 Q 272 282 272 232 Q 272 208 254 216", "none", "#6B442A", 14),
    );
    return { extraBack: true, extraPivot: [212, 282], motion: "bob", extraAnim: "wag" };
  },

  lud() {
    const b = bag();
    b.add("body",
      pth("M 92 208 Q 44 192 52 228 Q 72 236 100 228 Z", "#FFFFFF"),
      pth("M 126 282 L 110 300 L 156 300 L 148 280 Z", "#FFA53C", OUT, 6),
      pth("M 184 282 L 176 300 L 222 300 L 208 280 Z", "#FFA53C", OUT, 6),
      ell(152, 228, 78, 58, "#FFFFFF"),
      pth("M 178 196 Q 190 124 198 92 Q 200 60 226 60 Q 252 60 252 88 Q 252 110 228 116 Q 216 140 218 200 Z", "#FFFFFF"),
    );
    b.add("details",
      pth("M 118 220 Q 162 194 204 226 Q 172 258 118 246 Z", "#EEF3F7", OUT, 6),
      pth("M 138 228 Q 160 216 184 230", "none", "#C9D7E2", 6),
      pth("M 126 208 Q 140 200 156 204", "none", "#C9D7E2", 6),
    );
    b.add("cheeks", ovalFill(214, 104, 12, 8, "#FFB3C7", 0.6));
    b.add("eyes", bigEye(226, 84, 12));
    b.add("mouth",
      pth("M 246 82 L 286 92 L 250 106 Z", "#FF9E2C", OUT, 6),
      pth("M 250 98 L 274 96", "none", "#D9771E", 4),
    );
    b.add("extra",
      pth("M 222 60 Q 214 34 236 42", "none", OUT, 16),
      pth("M 222 60 Q 214 34 236 42", "none", "#FFFFFF", 8),
    );
    return { extraBack: false, extraPivot: [224, 64], motion: "bob", extraAnim: "wiggle" };
  },

  beka() {
    const b = bag();
    b.add("body",
      ell(76, 264, 34, 24, "#6CC655"), ell(244, 264, 34, 24, "#6CC655"),
      ell(160, 238, 86, 58, "#6CC655"),
      circ(112, 112, 31, "#6CC655"), circ(208, 112, 31, "#6CC655"),
      ell(160, 160, 84, 68, "#6CC655"),
      ell(122, 288, 22, 12, "#6CC655", OUT, 6), ell(198, 288, 22, 12, "#6CC655", OUT, 6),
    );
    b.add("details",
      ell(160, 246, 54, 38, "#E2F6CD", "none", 0),
      dot(104, 238, 8, "#4FAE3C"), dot(220, 228, 8, "#4FAE3C"), dot(232, 252, 6, "#4FAE3C"),
      dot(150, 148, 4, "#3E8F30"), dot(170, 148, 4, "#3E8F30"),
    );
    b.add("cheeks", cheeks(160, 190, 54, 16, 9));
    b.add("eyes", eyesAt([[112, 110], [208, 110]], 19));
    b.add("mouth", pth("M 100 178 Q 160 216 220 178", "none", OUT, 7));
    b.add("extra",
      (() => {
        const fly = circ(274, 86, 9, "#4A6FA5", OUT, 5) + ell(264, 76, 11, 6, "#DFF4FF", OUT, 4, -24) + ell(284, 76, 11, 6, "#DFF4FF", OUT, 4, 24);
        return `<g transform="translate(-10 0)">${fly}</g>`;
      })(),
    );
    return { extraBack: false, extraPivot: [264, 86], motion: "bob", extraAnim: "float" };
  },

  roka() {
    const b = bag();
    b.add("body",
      ell(160, 254, 58, 44, "#F08A3C"),
      ell(160, 262, 34, 32, "#FFF1DF", "none", 0),
      pth("M 104 96 L 92 32 L 150 78 Z", "#F08A3C"),
      pth("M 216 96 L 228 32 L 170 78 Z", "#F08A3C"),
      pth("M 110 86 L 104 54 L 132 78 Z", "#6B3F2A", "none", 0),
      pth("M 210 86 L 216 54 L 188 78 Z", "#6B3F2A", "none", 0),
      pth("M 160 88 Q 230 92 250 152 Q 258 176 224 186 Q 204 212 160 214 Q 116 212 96 186 Q 62 176 70 152 Q 90 92 160 88 Z", "#F08A3C"),
    );
    b.add("details",
      pth("M 160 140 Q 206 142 232 176 Q 200 212 160 212 Q 120 212 88 176 Q 114 142 160 140 Z", "#FFF4E6", "none", 0),
      pth("M 102 166 Q 118 150 138 148 M 218 166 Q 202 150 182 148", "none", "#F8C9A0", 6),
    );
    b.add("cheeks", cheeks(160, 178, 36, 12, 7, "#FFB3A8", 0.6));
    b.add("eyes", eyes(160, 142, 27, 15));
    b.add("mouth",
      pth("M 148 166 Q 160 158 172 166 Q 172 180 160 186 Q 148 180 148 166 Z", "#3A2A20", OUT, 5),
      pth("M 160 186 Q 148 198 134 190", "none", OUT, 6),
      pth("M 160 186 Q 172 198 186 190", "none", OUT, 6),
    );
    b.add("extra",
      pth("M 198 268 Q 268 280 288 214 Q 298 176 272 168 Q 262 206 232 228 Q 208 244 190 246 Z", "#F08A3C"),
      pth("M 288 214 Q 298 176 272 168 Q 264 196 252 206 Q 272 204 276 226 Z", "#FFF4E6", OUT, 6),
    );
    return { extraBack: true, extraPivot: [202, 264], motion: "bob", extraAnim: "wag" };
  },

  mokus() {
    const b = bag();
    b.add("body",
      ell(146, 242, 60, 62, "#B97A4E"),
      ell(104, 104, 15, 19, "#B97A4E", OUT, 7), ell(188, 104, 15, 19, "#B97A4E", OUT, 7),
      ell(104, 108, 7, 10, "#F2B3B8", "none", 0), ell(188, 108, 7, 10, "#F2B3B8", "none", 0),
      ell(146, 154, 58, 54, "#B97A4E"),
    );
    b.add("details",
      ell(146, 250, 34, 40, "#F3D2AE", "none", 0),
      ell(140, 252, 17, 21, "#C98A5B", OUT, 6),
      pth("M 123 240 Q 140 226 157 240 Z", "#7A4B2A", OUT, 5),
      ell(112, 246, 12, 10, "#B97A4E", OUT, 6), ell(170, 246, 12, 10, "#B97A4E", OUT, 6),
      ovalFill(126, 130, 16, 8, "#FFFFFF", 0.25, -20),
    );
    b.add("cheeks", cheeks(146, 186, 40, 13, 8));
    b.add("eyes", eyes(146, 150, 24, 14));
    b.add("mouth", openSmile(146, 182, 15, 15));
    b.add("extra",
      pth("M 204 266 Q 300 264 294 172 Q 288 92 230 90 Q 190 92 194 132 Q 196 160 228 154 Q 242 150 238 132", "none", OUT, 46),
      pth("M 204 266 Q 300 264 294 172 Q 288 92 230 90 Q 190 92 194 132 Q 196 160 228 154 Q 242 150 238 132", "none", "#C98A5B", 30),
      pth("M 250 110 Q 274 130 268 170", "none", "#A66A42", 9),
      pth("M 222 208 Q 250 220 266 206", "none", "#A66A42", 9),
    );
    return { extraBack: true, extraPivot: [206, 262], motion: "bob", extraAnim: "wag" };
  },

  sas() {
    const b = bag();
    b.add("body",
      ell(160, 242, 56, 64, "#6B4F3A"),
      pth("M 108 238 Q 160 262 212 238 L 206 270 Q 160 292 114 270 Z", "#6B4F3A"),
      ell(160, 144, 52, 52, "#FFFFFF"),
      pth("M 140 196 Q 160 220 180 196 Q 160 232 140 196 Z", "#6B4F3A", "none", 0),
    );
    b.add("details",
      pth("M 128 232 Q 144 242 160 236 Q 176 242 192 232", "none", "#8D6E63", 6),
      pth("M 134 252 Q 146 260 160 256 Q 174 260 186 252", "none", "#8D6E63", 6),
      pth("M 132 108 Q 160 96 188 108", "none", "#E4D9CE", 6),
    );
    b.add("cheeks", cheeks(160, 158, 34, 11, 6, "#FFB3A8", 0.45));
    b.add("eyes", eyes(160, 138, 22, 13));
    b.add("mouth",
      pth("M 140 158 Q 160 166 180 158 Q 178 188 160 202 Q 150 190 140 158 Z", "#FFC23C", OUT, 7),
      pth("M 146 174 Q 160 182 174 174", "none", "#D98A1E", 5),
    );
    b.add("extra",
      pth("M 130 180 Q 70 122 28 152 Q 38 182 54 186 Q 42 212 68 214 Q 66 240 96 230 Q 110 248 132 224 Z", "#8D6E63"),
      flip(pth("M 130 180 Q 70 122 28 152 Q 38 182 54 186 Q 42 212 68 214 Q 66 240 96 230 Q 110 248 132 224 Z", "#8D6E63")),
      pth("M 108 186 Q 78 156 50 160", "none", "#6B4F3A", 7), flip(pth("M 108 186 Q 78 156 50 160", "none", "#6B4F3A", 7)),
    );
    return { extraBack: true, extraPivot: [160, 176], motion: "float", extraAnim: "flap" };
  },

  teve() {
    const b = bag();
    b.add("body",
      rrect(106, 258, 24, 40, 12, "#DDB46C"), rrect(138, 262, 24, 36, 12, "#DDB46C"),
      rrect(196, 262, 24, 36, 12, "#DDB46C"), rrect(226, 258, 24, 40, 12, "#DDB46C"),
      ell(164, 240, 86, 48, "#DDB46C"),
      pth("M 106 220 Q 112 154 148 174 Q 160 152 180 176 Q 210 154 218 220 Z", "#DDB46C"),
      pth("M 228 236 Q 252 206 248 172 Q 242 134 262 114 Q 288 96 298 122 Q 302 146 278 152 Q 270 176 276 224 Z", "#DDB46C"),
    );
    b.add("details",
      pth("M 134 210 Q 164 228 194 210 L 188 192 Q 164 204 140 192 Z", "#E85D75", OUT, 6),
      circ(152, 212, 5, "#FFD23F", OUT, 3), circ(166, 214, 5, "#FFD23F", OUT, 3), circ(180, 212, 5, "#FFD23F", OUT, 3),
      pth("M 228 208 Q 242 214 246 204", "none", "#C99A52", 6),
      ovalFill(150, 228, 24, 9, "#F4D9A6", 0.45, -8),
    );
    b.add("cheeks", ovalFill(280, 142, 13, 8, "#FFB3A8", 0.65));
    b.add("eyes", bigEye(264, 128, 13));
    b.add("mouth", pth("M 270 150 Q 280 160 292 148", "none", OUT, 6));
    b.add("extra",
      pth("M 84 232 Q 40 240 44 264 Q 46 278 62 270", "none", OUT, 18),
      pth("M 84 232 Q 40 240 44 264 Q 46 278 62 270", "none", "#DDB46C", 9),
    );
    return { extraBack: true, extraPivot: [86, 232], motion: "bob", extraAnim: "wag" };
  },

  pava() {
    const b = bag();
    const featherCols = ["#36B3A8", "#3D8FD9", "#6CC655", "#36B3A8", "#3D8FD9", "#6CC655", "#36B3A8"];
    const fan = featherCols
      .map((col, i) => {
        const ang = -54 + i * 18;
        return `<g transform="rotate(${ang} 160 196)">${ell(160, 112, 23, 76, col, OUT, 7)}${circ(160, 52, 15, "#FFD23F", OUT, 5)}${circ(160, 52, 9, "#E85D75", "none", 0)}${circ(160, 52, 4, "#3A2A20", "none", 0)}</g>`;
      })
      .join("");
    b.add("body",
      pth("M 152 160 L 146 138","none",OUT,6), pth("M 160 156 L 160 132","none",OUT,6), pth("M 168 160 L 174 138","none",OUT,6),
      circ(146, 136, 7, "#FFD23F", OUT, 4), circ(160, 130, 8, "#FFD23F", OUT, 4), circ(174, 136, 7, "#FFD23F", OUT, 4),
      ell(160, 250, 48, 52, "#2F8F9D"),
      circ(160, 174, 36, "#36B3A8"),
    );
    b.add("details",
      ell(160, 258, 28, 34, "#5CC7BE", "none", 0),
      pth("M 132 250 Q 160 264 188 250", "none", "#2F8F9D", 6),
      pth("M 136 270 Q 160 282 184 270", "none", "#2F8F9D", 6),
    );
    b.add("cheeks", cheeks(160, 192, 24, 10, 6));
    b.add("eyes", eyes(160, 168, 15, 11));
    b.add("mouth", pth("M 146 182 L 160 200 L 174 182 Z", "#FFC23C", OUT, 6));
    b.add("extra", fan);
    return { extraBack: true, extraPivot: [160, 196], motion: "bob", extraAnim: "spinSoft" };
  },

  // ── 3. Finomságok ──────────────────────────────────────────────────────
  alma() {
    const b = bag();
    b.add("body",
      pth("M 160 92 Q 116 66 84 102 Q 52 140 74 204 Q 92 268 138 278 Q 152 262 160 262 Q 168 262 182 278 Q 228 268 246 204 Q 268 140 236 102 Q 204 66 160 92 Z", "#EF5350"),
    );
    b.add("details",
      pth("M 104 136 Q 96 112 122 100 Q 112 122 118 142 Z", "#FF9E96", "none", 0),
      ovalFill(118, 110, 12, 24, "#FFFFFF", 0.3, 28),
      ovalFill(202, 248, 24, 10, "#D63B3B", 0.55, -24),
    );
    b.add("cheeks", cheeks(160, 192, 48, 16, 9));
    b.add("eyes", eyes(160, 168, 26, 15));
    b.add("mouth", openSmile(160, 200, 20, 19));
    b.add("extra",
      pth("M 160 92 Q 160 68 170 54", "none", OUT, 15),
      pth("M 160 92 Q 160 68 170 54", "none", "#8B5A2B", 7),
      pth("M 168 70 Q 198 40 230 58 Q 206 88 168 70 Z", "#6CC655"),
    );
    return { extraBack: false, extraPivot: [162, 90], motion: "bob", extraAnim: "wiggle" };
  },

  korte() {
    const b = bag();
    b.add("body",
      pth("M 160 80 Q 196 82 196 132 Q 196 158 222 186 Q 258 226 234 266 Q 216 286 160 282 Q 104 286 86 266 Q 62 226 98 186 Q 124 158 124 132 Q 124 82 160 80 Z", "#C8D64B"),
    );
    b.add("details",
      ovalFill(132, 232, 22, 28, "#DDE87C", 0.75, 22),
      ovalFill(126, 114, 10, 22, "#FFFFFF", 0.35, 20),
      dot(202, 232, 5, "#A4B236"), dot(214, 250, 4, "#A4B236"), dot(188, 252, 4, "#A4B236"), dot(208, 210, 4, "#A4B236"),
    );
    b.add("cheeks", cheeks(160, 222, 44, 15, 9, "#FF9D6C", 0.55));
    b.add("eyes", eyes(160, 168, 24, 14));
    b.add("mouth", openSmile(160, 200, 18, 17));
    b.add("extra",
      pth("M 160 84 Q 160 62 172 48", "none", OUT, 15),
      pth("M 160 84 Q 160 62 172 48", "none", "#8B5A2B", 7),
      pth("M 168 66 Q 198 38 228 56 Q 202 84 168 66 Z", "#5FB85A"),
    );
    return { extraBack: false, extraPivot: [162, 82], motion: "bob", extraAnim: "wiggle" };
  },

  malna() {
    const b = bag();
    b.add("body",
      pth("M 160 84 Q 238 84 244 176 Q 244 268 160 280 Q 76 268 76 176 Q 82 84 160 84 Z", "#E8436E"),
    );
    const bumps = [
      [126, 110], [160, 100], [194, 110], [106, 144], [140, 136], [176, 136], [210, 144],
      [98, 180], [134, 172], [170, 172], [206, 180], [112, 216], [152, 214], [192, 216],
      [130, 248], [168, 250], [146, 272],
    ];
    b.add("details",
      bumps.map(([x, y], i) => circ(x, y, 22, i % 2 === 0 ? "#F15C84" : "#EE4C78", "none", 0)).join(""),
      dotsOnBumps(),
    );
    b.add("cheeks", cheeks(160, 206, 42, 14, 8, "#FFB3C4", 0.45));
    b.add("eyes", eyes(160, 168, 25, 14));
    b.add("mouth", openSmile(160, 198, 18, 17));
    b.add("extra",
      pth("M 126 92 Q 112 56 144 64 Q 154 78 142 94 Z", "#6CC655"),
      pth("M 160 86 Q 146 46 166 40 Q 186 46 172 88 Z", "#7BD469"),
      pth("M 194 94 Q 206 58 176 64 Q 166 78 178 94 Z", "#6CC655"),
    );
    return { extraBack: false, extraPivot: [160, 86], motion: "bob", extraAnim: "wiggle" };
  },

  suto() {
    const b = bag();
    b.add("body",
      rrect(84, 282, 30, 16, 8, "#8FA6C4"), rrect(206, 282, 30, 16, 8, "#8FA6C4"),
      rrect(64, 94, 192, 190, 28, "#D9E4F2"),
    );
    b.add("details",
      rrect(82, 112, 156, 38, 14, "#F4F8FF", OUT, 6),
      circ(112, 131, 10, "#8FA6C4", OUT, 5), circ(160, 131, 10, "#8FA6C4", OUT, 5), circ(208, 131, 10, "#8FA6C4", OUT, 5),
      rrect(86, 166, 148, 96, 20, "#FFE7A8", OUT, 7),
      rrect(118, 158, 84, 13, 6.5, "#8FA6C4", OUT, 5),
      // warm glow & little cake inside window
      ovalFill(160, 244, 62, 14, "#FFD687", 0.8),
      pth("M 146 232 L 174 232 L 178 252 L 142 252 Z", "#F4A261", OUT, 5), circ(160, 228, 6, "#E85D75", OUT, 4),
    );
    b.add("cheeks", cheeks(160, 224, 48, 13, 8, "#FF9A7A", 0.55));
    b.add("eyes", eyes(160, 196, 26, 14));
    b.add("mouth", openSmile(160, 228, 17, 15));
    b.add("extra",
      circ(244, 76, 16, "#FFFFFF", "#B9CFE3", 5), circ(268, 58, 11, "#FFFFFF", "#B9CFE3", 4), circ(224, 54, 9, "#FFFFFF", "#B9CFE3", 4),
    );
    return { extraBack: false, extraPivot: [244, 86], motion: "bob", extraAnim: "float" };
  },

  viz() {
    const b = bag();
    b.add("body",
      pth("M 160 46 Q 178 112 222 162 Q 266 216 232 262 Q 206 296 160 296 Q 114 296 88 262 Q 54 216 98 162 Q 142 112 160 46 Z", "#4FA9E8"),
    );
    b.add("details",
      pth("M 106 198 Q 96 234 126 256", "none", "#BCE6FF", 11),
      pth("M 196 128 Q 212 146 224 164", "none", "#BCE6FF", 8),
      ovalFill(206, 250, 20, 10, "#2D8CD1", 0.55, 30),
      dot(118, 236, 6, "#D6F1FF"), dot(136, 262, 4, "#D6F1FF"),
    );
    b.add("cheeks", cheeks(160, 226, 44, 15, 9, "#8FD3FF", 0.7));
    b.add("eyes", eyes(160, 190, 25, 15));
    b.add("mouth", openSmile(160, 222, 19, 18));
    b.add("extra",
      circulardrop(58, 230, 1.0, "#8FD3FF"), circulardrop(266, 208, 0.9, "#8FD3FF"), circulardrop(252, 116, 0.7, "#BCE6FF"), circulardrop(80, 132, 0.65, "#BCE6FF"),
    );
    return { extraBack: false, extraPivot: [160, 170], motion: "bob", extraAnim: "float" };
  },

  cukor() {
    const b = bag();
    b.add("body",
      rrect(76, 122, 168, 144, 28, "#FFF4FA"),
      pth("M 76 150 Q 160 118 244 150 L 244 142 Q 160 108 76 142 Z", "#FBD9EC", "none", 0),
    );
    b.add("details",
      star4(104, 112, 12, "#FFE27A", OUT, 4), star4(216, 112, 12, "#FFE27A", OUT, 4),
      dot(104, 154, 6, "#F5B8D0"), dot(216, 154, 6, "#F5B8D0"), dot(110, 244, 5, "#F5B8D0"), dot(212, 244, 5, "#F5B8D0"),
      dot(92, 188, 4, "#F5B8D0"), dot(228, 188, 4, "#F5B8D0"),
      ovalFill(160, 256, 40, 6, "#F5D7E3", 0.7),
    );
    b.add("cheeks", cheeks(160, 204, 46, 15, 9));
    b.add("eyes", eyes(160, 166, 25, 14));
    b.add("mouth", openSmile(160, 198, 18, 17));
    b.add("extra",
      star4(258, 88, 17, "#FFE27A", OUT, 4), star4(68, 80, 13, "#FFFFFF", OUT, 4), star4(274, 168, 10, "#FFE27A", OUT, 3),
      pth("M 68 208 Q 48 200 44 182", "none", "#F5B8D0", 9),
    );
    return { extraBack: false, extraPivot: [160, 170], motion: "bob", extraAnim: "float" };
  },

  tok() {
    const b = bag();
    b.add("body",
      ell(114, 186, 46, 82, "#F2993B"), ell(206, 186, 46, 82, "#F2993B"),
      ell(160, 186, 58, 88, "#FFAE4A"),
    );
    b.add("details",
      pth("M 134 104 Q 124 170 134 256", "none", "#E5872B", 7, 'opacity="0.75"'),
      pth("M 186 104 Q 196 170 186 256", "none", "#E5872B", 7, 'opacity="0.75"'),
      ovalFill(120, 130, 14, 24, "#FFD08C", 0.55, 16),
    );
    b.add("cheeks", cheeks(160, 208, 50, 15, 9, "#FF7A59", 0.55));
    b.add("eyes", eyes(160, 176, 27, 15));
    b.add("mouth", openSmile(160, 208, 22, 20));
    b.add("extra",
      pth("M 160 102 Q 152 72 176 62 Q 200 52 192 76", "none", OUT, 22),
      pth("M 160 102 Q 152 72 176 62 Q 200 52 192 76", "none", "#6CC655", 11),
      leaf(160, 96, 44, 200, "#8CCF62"),
    );
    return { extraBack: false, extraPivot: [160, 100], motion: "bob", extraAnim: "wiggle" };
  },

  goz() {
    const b = bag();
    b.add("body",
      pth("M 86 228 Q 44 222 48 184 Q 52 152 88 154 Q 94 106 146 110 Q 180 72 218 110 Q 264 110 266 158 Q 292 176 276 210 Q 262 238 228 232 Q 210 266 172 260 Q 130 262 86 228 Z", "#DFEEF8"),
    );
    b.add("details",
      pth("M 104 200 Q 100 170 128 168 Q 152 168 152 190 Q 152 206 138 206 Q 126 206 126 192", "none", "#9CC4E0", 8),
      pth("M 206 132 Q 192 112 170 122 Q 152 132 164 152 Q 176 168 192 158 Q 202 150 194 138", "none", "#9CC4E0", 8),
      pth("M 232 204 Q 252 212 260 194", "none", "#9CC4E0", 7),
    );
    b.add("cheeks", cheeks(160, 212, 46, 15, 9, "#FFA8C0", 0.5));
    b.add("eyes", eyes(160, 184, 25, 14));
    b.add("mouth", openSmile(160, 214, 18, 16));
    b.add("extra",
      circ(122, 76, 16, "#F6FBFF", "#B9CFE3", 6), circ(160, 52, 21, "#FFFFFF", "#B9CFE3", 6), circ(202, 80, 14, "#F6FBFF", "#B9CFE3", 6),
      pth("M 106 96 Q 116 84 130 90", "none", "#C9DCEB", 6), pth("M 220 96 Q 232 82 246 90", "none", "#C9DCEB", 6),
    );
    return { extraBack: false, extraPivot: [160, 70], motion: "float", extraAnim: "float" };
  },

  // ── 4. Természet ───────────────────────────────────────────────────────
  csiga() {
    const b = bag();
    b.add("body",
      pth("M 44 252 Q 42 214 88 212 L 204 212 Q 258 212 268 246 Q 274 268 242 270 L 74 270 Q 44 270 44 252 Z", "#E8D88C"),
      pth("M 224 226 Q 214 164 236 136 Q 250 120 268 138 Q 282 156 266 178 Q 258 192 264 226 Z", "#E8D88C"),
      ln(240, 142, 232, 104, OUT, 7), ln(264, 146, 274, 108, OUT, 7),
      circ(140, 160, 84, "#D99A5B"),
    );
    b.add("details",
      pth("M 140 158 Q 140 130 170 130 Q 200 130 200 162 Q 200 198 158 198 Q 106 198 106 154 Q 106 96 166 92 Q 196 92 210 112", "none", "#9B5F33", 10),
      pth("M 100 196 Q 160 226 230 200", "none", "#F4E7B4", 7),
      star4(92, 114, 10, "#FFE27A", OUT, 3),
      ovalFill(116, 118, 16, 9, "#FFFFFF", 0.3, -28),
    );
    b.add("cheeks", ovalFill(250, 186, 12, 8, "#FF9AAE", 0.6));
    b.add("eyes", eyesAt([[232, 102], [276, 106]], 13));
    b.add("mouth", pth("M 244 182 Q 254 192 264 182", "none", OUT, 6));
    b.add("extra",
      star4(58, 206, 11, "#FFE27A", OUT, 3), star4(82, 236, 8, "#FFFFFF", OUT, 3), star4(290, 244, 9, "#FFE27A", OUT, 3),
    );
    return { extraBack: false, extraPivot: [160, 200], motion: "bob", extraAnim: "float" };
  },

  szolo() {
    const b = bag();
    const rows = [
      [98, 112, 27, 0], [140, 106, 27, 1], [182, 106, 27, 0], [224, 112, 27, 1],
      [118, 148, 29, 1], [162, 144, 30, 0], [206, 148, 29, 1],
      [128, 190, 29, 0], [174, 190, 29, 1],
      [150, 234, 30, 0],
    ];
    b.add("body", rows.map(([x, y, r, alt]) => circ(x, y, r, alt ? "#9B5FC0" : "#A970D2", "#5D3A7E", 7)).join(""));
    b.add("details",
      rows.map(([x, y, r]) => ovalFill(x - r * 0.3, y - r * 0.35, r * 0.32, r * 0.2, "#FFFFFF", 0.35, -30)).join(""),
      ovalFill(160, 246, 30, 6, "#6F4694", 0.35),
    );
    b.add("cheeks", cheeks(160, 178, 44, 13, 8, "#F2B3F0", 0.45));
    b.add("eyes", eyes(160, 150, 25, 14));
    b.add("mouth", openSmile(160, 180, 18, 17));
    b.add("extra",
      pth("M 160 92 Q 162 68 178 58", "none", OUT, 14),
      pth("M 160 92 Q 162 68 178 58", "none", "#7A4B2A", 6),
      pth("M 160 76 Q 132 42 96 58 Q 118 92 160 76 Z", "#6CC655"),
      pth("M 176 64 Q 206 40 232 60 Q 206 86 176 64 Z", "#7BD469"),
      pth("M 192 74 Q 214 68 220 88 Q 202 96 192 84", "none", "#6CC655", 7),
    );
    return { extraBack: false, extraPivot: [164, 90], motion: "bob", extraAnim: "wiggle" };
  },

  csokor() {
    const b = bag();
    b.add("body",
      pth("M 150 152 Q 150 112 160 80", "none", "#5FA84A", 8),
      pth("M 150 152 Q 122 118 104 100", "none", "#5FA84A", 8),
      pth("M 170 152 Q 198 118 216 100", "none", "#5FA84A", 8),
      pth("M 160 154 Q 160 116 156 94", "none", "#5FA84A", 8),
      leaf(132, 140, 44, 210, "#7BD469"), leaf(186, 140, 44, -30, "#7BD469"), leaf(160, 170, 38, 195, "#6CC655"), leaf(160, 170, 38, -15, "#6CC655"),
      pth("M 94 156 L 226 156 Q 218 250 160 290 Q 102 250 94 156 Z", "#F9B7C9"),
      pth("M 160 164 L 160 286", "none", "#E88FA9", 6),
      pth("M 118 176 Q 160 212 202 176", "none", "#FFE3EC", 7),
    );
    b.add("details",
      flowerAt(120, 112, 24, "#F47CA8"), flowerAt(160, 88, 27, "#FFD23F"), flowerAt(202, 112, 24, "#B48CE8"), flowerAt(136, 140, 19, "#FF8674"), flowerAt(186, 140, 19, "#FF9BB5"),
      dot(124, 236, 6, "#FFE3EC"), dot(198, 236, 6, "#FFE3EC"), dot(160, 262, 5, "#FFE3EC"),
    );
    b.add("cheeks", cheeks(160, 234, 44, 13, 8, "#FF9BB5", 0.5));
    b.add("eyes", eyes(160, 214, 24, 13));
    b.add("mouth", openSmile(160, 240, 16, 14));
    b.add("extra",
      pth("M 160 170 Q 124 142 108 166 Q 128 188 160 174 Z", "#E85D75", OUT, 6),
      pth("M 160 170 Q 196 142 212 166 Q 192 188 160 174 Z", "#E85D75", OUT, 6),
      pth("M 152 176 Q 136 206 120 210 M 168 176 Q 184 206 200 210", "none", "#E85D75", 8),
      circ(160, 172, 10, "#FFD23F", OUT, 5),
    );
    return { extraBack: false, extraPivot: [160, 172], motion: "bob", extraAnim: "wiggle" };
  },

  szena() {
    const b = bag();
    b.add("body",
      pth("M 54 280 Q 42 216 94 190 Q 108 122 160 104 Q 212 122 226 190 Q 278 216 266 280 Z", "#E8C55A"),
    );
    b.add("details",
      // straw texture
      ...[[96, 238, 74, 6], [128, 262, 72, -4], [168, 246, 78, 8], [206, 266, 70, -6], [220, 228, 64, 12], [76, 264, 60, -10], [150, 214, 66, -8], [110, 198, 52, 16], [200, 196, 50, -14], [130, 150, 46, 12], [182, 148, 44, -16]]
        .map(([x, y, len, rot]) => `<g transform="translate(${x} ${y}) rotate(${rot})">${ln(0, 0, len, 0, "#C49A2E", 6)}</g>`).join(""),
      pth("M 74 268 Q 160 292 246 268", "none", "#C49A2E", 7, 'opacity="0.6"'),
    );
    b.add("cheeks", cheeks(160, 218, 48, 15, 9, "#FF9E6B", 0.55));
    b.add("eyes", eyes(160, 182, 26, 15));
    b.add("mouth", openSmile(160, 214, 20, 18));
    b.add("extra",
      pth("M 132 112 Q 118 74 92 72", "none", OUT, 16), pth("M 132 112 Q 118 74 92 72", "none", "#F2D87A", 7),
      pth("M 190 112 Q 206 72 234 76", "none", OUT, 16), pth("M 190 112 Q 206 72 234 76", "none", "#F2D87A", 7),
      pth("M 160 106 Q 154 78 160 62", "none", OUT, 15), pth("M 160 106 Q 154 78 160 62", "none", "#F2D87A", 6),
    );
    return { extraBack: false, extraPivot: [160, 108], motion: "bob", extraAnim: "wiggle" };
  },

  eso() {
    const b = bag();
    b.add("body",
      pth("M 86 206 Q 44 202 48 164 Q 52 134 88 136 Q 90 88 142 88 Q 170 54 212 88 Q 262 84 268 136 Q 296 152 282 188 Q 270 216 234 210 Q 216 236 180 228 Q 142 238 86 206 Z", "#9CC4E8"),
    );
    b.add("details",
      pth("M 104 160 Q 120 146 142 152", "none", "#C9E2F8", 8),
      pth("M 196 126 Q 220 128 232 144", "none", "#C9E2F8", 8),
      pth("M 178 214 Q 190 222 204 216", "none", "#7FAEDC", 7),
    );
    b.add("cheeks", cheeks(160, 178, 48, 15, 9, "#FFA8C0", 0.5));
    b.add("eyes", eyes(160, 152, 26, 15));
    b.add("mouth", openSmile(160, 182, 19, 17));
    b.add("extra",
      teardrop(108, 250, 1.15, "#4FA9E8"), teardrop(152, 272, 1.0, "#4FA9E8"), teardrop(200, 268, 1.1, "#4FA9E8"), teardrop(240, 246, 0.92, "#6BBCF2"),
      teardrop(62, 226, 0.8, "#6BBCF2"), teardrop(274, 222, 0.78, "#6BBCF2"),
    );
    return { extraBack: false, extraPivot: [160, 236], motion: "float", extraAnim: "float" };
  },

  szel() {
    const b = bag();
    b.add("body",
      pth("M 66 210 Q 40 178 72 158 Q 58 112 110 108 Q 132 70 178 94 Q 224 78 246 118 Q 286 134 268 176 Q 296 212 256 234 Q 240 258 206 244 Q 172 264 140 242 Q 96 252 66 210 Z", "#DFF5F8"),
    );
    b.add("details",
      pth("M 98 170 Q 114 146 142 150 Q 162 154 162 172 Q 162 188 146 188 Q 132 188 132 174", "none", "#8CCEDB", 8),
      pth("M 206 126 Q 224 114 238 128", "none", "#8CCEDB", 8),
      pth("M 104 222 Q 124 236 146 228", "none", "#8CCEDB", 7),
      pth("M 224 224 Q 242 232 258 218", "none", "#8CCEDB", 7),
    );
    b.add("cheeks", cheeks(160, 202, 42, 14, 8, "#FFA8C0", 0.5));
    b.add("eyes", eyes(160, 176, 25, 14));
    b.add("mouth", openSmile(160, 204, 18, 16));
    b.add("extra",
      pth("M 236 78 Q 268 60 300 86 Q 272 108 236 88 Z", "#8CCF62", OUT, 6),
      pth("M 252 46 Q 276 34 298 50 Q 278 68 252 54 Z", "#FFD23F", OUT, 6),
      pth("M 288 138 Q 302 148 290 160", "none", "#9FD8E8", 8),
    );
    return { extraBack: false, extraPivot: [160, 150], motion: "float", extraAnim: "float" };
  },

  ho() {
    const b = bag();
    b.add("body",
      ell(160, 272, 96, 26, "#E3F2FC"),
      circ(160, 238, 66, "#F4FBFF"),
      circ(160, 152, 62, "#FFFFFF"),
    );
    b.add("details",
      circ(160, 238, 9, "#3A2A20", OUT, 4), circ(160, 266, 9, "#3A2A20", OUT, 4),
      pth("M 104 232 Q 160 254 216 232", "none", "#C9DDEB", 7),
      pth("M 102 128 Q 120 108 146 112", "none", "#E6F2FA", 8),
      ovalFill(120, 108, 16, 9, "#FFFFFF", 0.9, -24),
    );
    b.add("cheeks", cheeks(160, 172, 42, 14, 8, "#FFB0C6", 0.55));
    b.add("eyes", eyes(160, 144, 25, 14));
    b.add("mouth", openSmile(160, 176, 16, 15));
    b.add("extra",
      snowflake(66, 96, 1.0), snowflake(258, 82, 0.9), snowflake(286, 168, 0.7), snowflake(56, 192, 0.75), snowflake(248, 132, 0.55), snowflake(112, 58, 0.5),
    );
    return { extraBack: false, extraPivot: [160, 160], motion: "bob", extraAnim: "float" };
  },

  cserep() {
    const b = bag();
    b.add("body",
      pth("M 84 198 L 236 198 L 218 282 Q 216 292 204 292 L 116 292 Q 104 292 102 282 Z", "#D9815B"),
      rrect(70, 166, 180, 40, 16, "#E8966E"),
    );
    b.add("details",
      ovalFill(104, 278, 12, 22, "#F0A782", 0.5, 16),
      pth("M 100 232 Q 160 250 220 232", "none", "#C06E49", 7, 'opacity="0.6"'),
      ell(160, 170, 62, 11, "#7A4B2A", OUT, 6),
    );
    b.add("cheeks", cheeks(160, 242, 42, 14, 8, "#FFB199", 0.6));
    b.add("eyes", eyes(160, 226, 24, 13));
    b.add("mouth", openSmile(160, 252, 16, 14));
    b.add("extra",
      pth("M 160 172 Q 156 128 160 102", "none", OUT, 17),
      pth("M 160 172 Q 156 128 160 102", "none", "#5FA84A", 8),
      pth("M 160 138 Q 128 106 92 126 Q 118 156 160 138 Z", "#6CC655"),
      pth("M 160 132 Q 192 100 228 120 Q 202 150 160 132 Z", "#7BD469"),
      circ(160, 90, 24, "#F47CA8", OUT, 7),
      circ(160, 90, 9, "#FFD23F", OUT, 4),
    );
    return { extraBack: true, extraPivot: [160, 184], motion: "bob", extraAnim: "wiggle" };
  },

  // ── 5. Játékok ─────────────────────────────────────────────────────────
  labda() {
    const b = bag();
    b.add("body",
      circ(160, 164, 88, "#F25F5C"),
      pth("M 160 76 Q 92 110 92 164 Q 92 218 160 252 Q 118 190 160 76 Z", "#5C8FD9", "none", 0),
      pth("M 160 76 Q 228 110 228 164 Q 228 218 160 252 Q 202 190 160 76 Z", "#FFD23F", "none", 0),
      pth("M 160 76 Q 130 164 160 252 Q 190 164 160 76 Z", "#FFF7E8", "none", 0),
      circ(160, 164, 88, "none", OUT, 8),
    );
    b.add("details",
      ovalFill(124, 112, 22, 12, "#FFFFFF", 0.35, -30),
      circ(160, 164, 7, "#FFF7E8", OUT, 4),
    );
    b.add("cheeks", cheeks(160, 190, 50, 15, 9, "#FF8A9B", 0.45));
    b.add("eyes", eyes(160, 158, 27, 15));
    b.add("mouth", openSmile(160, 190, 22, 20));
    b.add("extra",
      star4(60, 84, 14, "#FFE27A", OUT, 4), star4(266, 96, 11, "#FFFFFF", OUT, 4), star4(276, 230, 13, "#FFE27A", OUT, 4), star4(52, 240, 9, "#FFFFFF", OUT, 3),
    );
    return { extraBack: false, extraPivot: [160, 164], motion: "bob", extraAnim: "float" };
  },

  kutya() {
    const b = bag();
    b.add("body",
      ell(160, 258, 62, 42, "#D99A5B"),
      ell(160, 264, 34, 30, "#FFF1DF", "none", 0),
      ell(160, 158, 68, 62, "#D99A5B"),
      ell(160, 198, 40, 28, "#FFF1DF", OUT, 6),
    );
    b.add("details",
      ell(128, 136, 23, 21, "#B97A4E", "none", 0),
      pth("M 108 230 Q 160 252 212 230 L 208 250 Q 160 270 112 250 Z", "#E85D75", OUT, 6),
      circ(160, 258, 9, "#FFD23F", OUT, 4),
    );
    b.add("cheeks", cheeks(160, 206, 48, 13, 8, "#FF9A8A", 0.5));
    b.add("eyes", eyes(160, 152, 25, 15));
    b.add("mouth",
      ell(160, 192, 16, 11, "#3A2A20", OUT, 5),
      pth("M 160 204 L 160 214", "none", OUT, 6),
      pth("M 150 214 Q 160 238 176 216 Z", "#FF8A9B", OUT, 6),
    );
    b.add("extra",
      pth("M 102 120 Q 62 108 56 164 Q 58 204 88 198 Q 106 176 114 148 Z", "#B97A4E"),
      flip(pth("M 102 120 Q 62 108 56 164 Q 58 204 88 198 Q 106 176 114 148 Z", "#B97A4E")),
      ovalFill(84, 160, 12, 24, "#D99A5B", 0.8, 12), ovalFill(236, 160, 12, 24, "#D99A5B", 0.8, -12),
    );
    return { extraBack: true, extraPivot: [160, 138], motion: "bob", extraAnim: "flap" };
  },

  gyuru() {
    const b = bag();
    b.add("body",
      pth("M 160 98 A 86 86 0 1 0 160.1 98 Z M 160 142 A 34 34 0 1 1 159.9 142 Z", "#FFD23F", OUT, 8, 'fill-rule="evenodd"'),
    );
    b.add("details",
      pth("M 92 164 Q 98 128 130 110", "none", "#FFF0A8", 11),
      pth("M 196 250 Q 224 232 230 204", "none", "#E8AC24", 9, 'opacity="0.65"'),
      star4(108, 250, 11, "#FFF0A8", "none", 0),
    );
    b.add("cheeks", cheeks(160, 252, 42, 14, 8, "#FF9A7A", 0.55));
    b.add("eyes", eyes(160, 224, 24, 13));
    b.add("mouth", openSmile(160, 250, 16, 14));
    b.add("extra",
      pth("M 132 82 L 160 112 L 188 82 L 160 44 Z", "#6FE0F2"),
      pth("M 136 78 L 160 98 L 184 78 M 146 62 L 160 44 L 174 62", "none", "#C8F7FF", 5),
      star4(260, 70, 14, "#FFE27A", OUT, 4), star4(64, 110, 10, "#FFFFFF", OUT, 4), star4(276, 136, 9, "#FFFFFF", OUT, 3),
    );
    return { extraBack: false, extraPivot: [160, 88], motion: "bob", extraAnim: "float" };
  },

  hinta() {
    const b = bag();
    b.add("body",
      ln(110, 26, 110, 200, OUT, 14), ln(110, 26, 110, 200, "#C98A5B", 7),
      ln(210, 26, 210, 200, OUT, 14), ln(210, 26, 210, 200, "#C98A5B", 7),
      rrect(68, 16, 184, 24, 12, "#C98A5B"),
      rrect(80, 194, 160, 74, 22, "#FFA552"),
    );
    b.add("details",
      pth("M 96 208 Q 130 204 160 208 M 100 254 Q 140 250 180 254", "none", "#E08A3A", 6, 'opacity="0.7"'),
      ovalFill(104, 214, 20, 8, "#FFD0A1", 0.55, 0),
      circ(160, 24, 7, "#FFE27A", OUT, 4),
    );
    b.add("cheeks", cheeks(160, 248, 42, 13, 8, "#FF8A6B", 0.5));
    b.add("eyes", eyes(160, 224, 24, 13));
    b.add("mouth", openSmile(160, 250, 16, 14));
    b.add("extra",
      pth("M 46 228 Q 30 200 44 176", "none", "#FFFFFF", 8), pth("M 274 168 Q 290 198 276 222", "none", "#FFFFFF", 8),
      star4(52, 150, 11, "#FFE27A", OUT, 4), star4(272, 248, 10, "#FFFFFF", OUT, 4),
    );
    return { extraBack: false, extraPivot: [160, 24], motion: "swing", extraAnim: "float" };
  },

  csuszka() {
    const b = bag();
    b.add("body",
      // ladder
      rrect(58, 108, 18, 162, 9, "#5C8FD9"), rrect(102, 108, 18, 162, 9, "#5C8FD9"),
      rrect(72, 148, 34, 13, 6, "#C98A5B", OUT, 5), rrect(72, 194, 34, 13, 6, "#C98A5B", OUT, 5), rrect(72, 240, 34, 13, 6, "#C98A5B", OUT, 5),
      // platform + flag pole
      ln(58, 84, 58, 36, OUT, 12), pth("M 58 38 L 102 52 L 58 68 Z", "#E85D75", OUT, 6),
      rrect(52, 78, 108, 34, 15, "#FFA552"),
      // chute
      pth("M 138 86 L 210 86 Q 236 86 244 114 L 288 238 Q 298 268 264 272 L 214 272 Q 190 272 182 246 L 142 128 Z", "#FFD23F"),
      pth("M 164 106 L 206 106 Q 218 106 224 124 L 262 242 Q 268 254 248 254 L 230 254 Q 218 254 212 240 L 172 128 Z", "#FFF1B8", "none", 0),
    );
    b.add("details",
      pth("M 196 116 Q 214 150 226 190", "none", "#FFFFFF", 8, 'opacity="0.65"'),
      pth("M 244 244 Q 256 264 276 258", "none", "#E8B03A", 6),
      rrect(52, 78, 60, 12, 6, "#FFC781", "none", 0),
    );
    b.add("cheeks", cheeks(216, 206, 24, 10, 6, "#FF9A7A", 0.5));
    b.add("eyes", eyes(216, 186, 16, 11));
    b.add("mouth", openSmile(218, 208, 13, 12));
    b.add("extra",
      star4(270, 160, 15, "#FFE27A", OUT, 4),
      pth("M 288 184 Q 300 196 288 208 M 254 132 Q 268 140 260 154", "none", "#FFFFFF", 7),
    );
    return { extraBack: false, extraPivot: [268, 162], motion: "bob", extraAnim: "float" };
  },

  babu() {
    const b = bag();
    b.add("body",
      pth("M 106 290 Q 106 218 132 198 L 188 198 Q 214 218 214 290 Z", "#B48CE8"),
      pth("M 114 206 L 128 224 L 142 206 L 160 224 L 178 206 L 192 224 L 206 206 L 196 184 L 124 184 Z", "#FFD23F"),
      circ(160, 150, 56, SKIN),
    );
    b.add("details",
      star4(130, 250, 12, "#FFE27A", OUT, 4), star4(190, 264, 10, "#FFE27A", OUT, 4),
      pth("M 144 232 L 176 232 L 172 266 L 148 266 Z", "#F4A9D8", OUT, 5),
    );
    b.add("cheeks", cheeks(160, 176, 36, 13, 8));
    b.add("eyes", eyes(160, 146, 22, 13));
    b.add("mouth", openSmile(160, 174, 16, 15));
    b.add("extra",
      pth("M 110 116 Q 98 58 62 74 Q 84 102 120 124 Z", "#E85D75"),
      flip(pth("M 110 116 Q 98 58 62 74 Q 84 102 120 124 Z", "#5C8FD9")),
      pth("M 122 118 Q 160 26 198 118 Z", "#FFD23F"),
      circ(60, 74, 12, "#FFD23F", OUT, 5), circ(260, 74, 12, "#FFD23F", OUT, 5), circ(160, 44, 12, "#FFD23F", OUT, 5),
      dot(160, 92, 7, "#FF8674"), dot(138, 102, 6, "#7BA8FF"), dot(182, 102, 6, "#8CCF62"),
    );
    return { extraBack: false, extraPivot: [160, 116], motion: "bob", extraAnim: "wiggle" };
  },

  dob() {
    const b = bag();
    b.add("body",
      pth("M 68 108 Q 68 146 160 146 Q 252 146 252 108 L 252 214 Q 252 264 160 266 Q 68 264 68 214 Z", "#E85D75"),
      ell(160, 108, 92, 29, "#FFE3D6"),
      ell(160, 108, 74, 20, "#F4B8A6", "none", 0),
    );
    b.add("details",
      // zigzag lacing
      pth("M 78 138 L 98 154 L 118 140 L 138 158 L 160 142 L 182 158 L 202 140 L 222 154 L 242 138", "none", "#FFE3D6", 7),
      pth("M 78 228 L 98 244 L 118 230 L 138 248 L 160 232 L 182 248 L 202 230 L 222 244 L 242 228", "none", "#FFE3D6", 7),
      ovalFill(102, 188, 10, 26, "#FFFFFF", 0.18, 8),
    );
    b.add("cheeks", cheeks(160, 202, 46, 14, 8, "#FFB3A8", 0.55));
    b.add("eyes", eyes(160, 172, 26, 14));
    b.add("mouth", openSmile(160, 202, 20, 18));
    b.add("extra",
      pth("M 222 48 L 268 92", "none", OUT, 15), pth("M 222 48 L 268 92", "none", "#C98A5B", 7), circ(270, 94, 11, "#FFD23F", OUT, 5),
      pth("M 272 44 L 232 94", "none", OUT, 15), pth("M 272 44 L 232 94", "none", "#C98A5B", 7), circ(230, 96, 11, "#FFD23F", OUT, 5),
    );
    return { extraBack: false, extraPivot: [246, 70], motion: "bob", extraAnim: "wiggle" };
  },

  duda() {
    const b = bag();
    b.add("body",
      rrect(36, 168, 38, 28, 12, "#FFD23F"),
      pth("M 196 84 Q 290 160 196 236 Z", "#FFD23F"),
      ell(268, 160, 24, 78, "#FF9E2C"),
      ell(268, 160, 12, 52, "#D9771E", "none", 0),
      rrect(62, 132, 142, 76, 34, "#5CC8A8"),
      rrect(176, 136, 28, 68, 10, "#FFD23F"),
    );
    b.add("details",
      rrect(96, 102, 26, 34, 12, "#E85D75", OUT, 6), rrect(134, 100, 26, 36, 12, "#E85D75", OUT, 6), rrect(116, 74, 24, 30, 10, "#7BA8FF", OUT, 6),
      pth("M 78 182 Q 132 196 186 182", "none", "#49B398", 7),
      ovalFill(92, 150, 22, 9, "#FFFFFF", 0.28, 0),
    );
    b.add("cheeks", cheeks(132, 186, 42, 12, 7, "#FF9A8A", 0.5));
    b.add("eyes", eyes(132, 158, 24, 13));
    b.add("mouth", openSmile(132, 184, 16, 14));
    b.add("extra",
      // floating music notes
      note(236, 52, 1.0, "#7BA8FF"), note(278, 92, 0.8, "#E85D75"), note(204, 36, 0.72, "#5CC8A8"),
    );
    return { extraBack: false, extraPivot: [246, 60], motion: "bob", extraAnim: "float" };
  },

  // ── 6. Ruhák ───────────────────────────────────────────────────────────
  dzseki() {
    const b = bag();
    b.add("body",
      rrect(42, 130, 52, 130, 25, "#4A78C4"), rrect(226, 130, 52, 130, 25, "#4A78C4"),
      rrect(84, 108, 152, 180, 34, "#5B8BD9"),
      rrect(84, 258, 152, 30, 15, "#4A78C4"),
      pth("M 104 114 Q 160 66 216 114 Q 200 144 160 136 Q 120 144 104 114 Z", "#4A78C4"),
    );
    b.add("details",
      pth("M 160 136 L 160 266", "none", "#FFF4D6", 7),
      rrect(98, 214, 40, 34, 12, "#4A78C4", OUT, 6), rrect(182, 214, 40, 34, 12, "#4A78C4", OUT, 6),
      pth("M 128 120 Q 146 140 160 126 Q 174 140 192 120", "none", "#D9E6FF", 7),
      dot(128, 262, 4, "#FFF4D6"), dot(192, 262, 4, "#FFF4D6"),
      ovalFill(146, 152, 10, 34, "#FFFFFF", 0.18, 0),
    );
    b.add("cheeks", cheeks(160, 208, 44, 13, 8, "#FFB0B8", 0.5));
    b.add("eyes", eyes(160, 176, 24, 14));
    b.add("mouth", openSmile(160, 204, 17, 15));
    b.add("extra",
      rrect(150, 140, 20, 30, 8, "#FFD23F", OUT, 5),
      pth("M 160 170 L 160 192", "none", OUT, 10), pth("M 160 170 L 160 192", "none", "#FFD23F", 5),
      circ(160, 196, 9, "#FFD23F", OUT, 4),
    );
    return { extraBack: false, extraPivot: [160, 142], motion: "bob", extraAnim: "wave" };
  },

  sapka() {
    const b = bag();
    b.add("body",
      pth("M 70 198 Q 70 94 160 90 Q 250 94 250 198 Z", "#EF6F6C"),
      pth("M 222 170 Q 286 168 300 206 Q 286 234 238 222 Q 226 206 222 170 Z", "#D95552"),
    );
    b.add("details",
      pth("M 160 92 Q 130 132 126 196 M 160 92 Q 190 132 194 196", "none", "#C9494A", 7, 'opacity="0.65"'),
      pth("M 82 188 Q 160 172 238 188", "none", "#FFD0C8", 8, 'opacity="0.7"'),
      ovalFill(120, 134, 18, 10, "#FFFFFF", 0.25, -24),
      star5(160, 122, 15, "#FFD23F", OUT, 5),
    );
    b.add("cheeks", cheeks(154, 190, 42, 14, 8, "#FFB3A8", 0.55));
    b.add("eyes", eyes(154, 160, 24, 14));
    b.add("mouth", openSmile(154, 188, 17, 15));
    b.add("extra",
      circ(160, 80, 20, "#FFD23F", OUT, 7), circ(142, 82, 12, "#FFE27A", OUT, 5), circ(178, 82, 12, "#FFE27A", OUT, 5), circ(160, 62, 11, "#FFE27A", OUT, 5),
    );
    return { extraBack: false, extraPivot: [160, 94], motion: "bob", extraAnim: "wiggle" };
  },

  sal() {
    const b = bag();
    b.add("body",
      pth("M 176 186 L 242 186 L 250 284 Q 232 298 212 288 L 200 186 Z", "#E88BC0"),
      pth("M 66 152 Q 62 100 160 100 Q 258 100 254 152 Q 250 194 206 194 L 114 194 Q 70 194 66 152 Z", "#D96BA8"),
    );
    b.add("details",
      // stripes on loop
      ...[92, 132, 172, 212].map((x) => rrect(x, 118, 15, 64, 7, "#FFE3F1", "none", 0)).join(""),
      // stripes on tail
      ...[204, 230, 256].map((y) => `<g transform="rotate(-6 ${y} 160)">${rrect(194, y, 52, 13, 6, "#FFE3F1", "none", 0)}</g>`).join(""),
      ovalFill(104, 122, 26, 9, "#FFFFFF", 0.25, -10),
    );
    b.add("cheeks", cheeks(130, 172, 36, 12, 7, "#FFB3D1", 0.55));
    b.add("eyes", eyes(130, 146, 22, 13));
    b.add("mouth", openSmile(130, 170, 15, 13));
    b.add("extra",
      pth("M 196 292 L 190 310 M 214 294 L 214 312 M 232 292 L 238 310 M 244 286 L 254 302", "none", OUT, 12),
      pth("M 196 292 L 190 310 M 214 294 L 214 312 M 232 292 L 238 310 M 244 286 L 254 302", "none", "#FFE3F1", 5),
    );
    return { extraBack: false, extraPivot: [220, 286], motion: "bob", extraAnim: "wag" };
  },

  kalap() {
    const b = bag();
    b.add("body",
      ell(160, 230, 138, 34, "#C9A26B"),
      pth("M 96 218 Q 92 100 160 96 Q 228 100 224 218 Z", "#D9B37C"),
    );
    b.add("details",
      pth("M 128 106 Q 160 124 192 106", "none", "#A57C48", 8),
      rrect(98, 180, 124, 28, 12, "#7A4B2A", OUT, 6),
      star5(190, 194, 13, "#FFD23F", OUT, 4),
      ovalFill(124, 136, 16, 10, "#FFFFFF", 0.25, -20),
      pth("M 70 236 Q 160 262 250 236", "none", "#B08A56", 6, 'opacity="0.6"'),
    );
    b.add("cheeks", cheeks(160, 172, 42, 14, 8, "#FFB3A8", 0.5));
    b.add("eyes", eyes(160, 146, 24, 13));
    b.add("mouth", openSmile(160, 170, 16, 13));
    b.add("extra",
      pth("M 206 188 Q 244 124 282 86 Q 262 128 220 190 Z", "#FF8A65"),
      pth("M 210 186 Q 246 128 278 92", "none", "#D96A4A", 5),
    );
    return { extraBack: false, extraPivot: [212, 186], motion: "bob", extraAnim: "wiggle" };
  },

  kesztyu() {
    const b = bag();
    b.add("body",
      pth("M 78 242 L 78 138 Q 78 72 138 72 Q 186 72 198 120 Q 240 112 252 152 Q 266 194 238 222 Q 236 240 234 242 Z", "#7BBF6A"),
    );
    b.add("details",
      rrect(70, 226, 172, 60, 20, "#FFF4E6"),
      pth("M 92 264 L 92 248 M 112 264 L 112 248 M 132 264 L 132 248 M 152 264 L 152 248 M 172 264 L 172 248 M 192 264 L 192 248 M 212 264 L 212 248", "none", "#E6D4BE", 6),
      // knit ribbing lines on mitten
      pth("M 96 150 Q 100 106 134 94 M 110 168 Q 116 132 156 102 M 210 150 Q 226 168 222 198", "none", "#5FA84A", 6, 'opacity="0.7"'),
      snowflake(140, 112, 0.62, "#FFFFFF"),
      ovalFill(108, 100, 14, 20, "#FFFFFF", 0.25, 20),
    );
    b.add("cheeks", cheeks(140, 198, 40, 13, 8, "#FF9A8A", 0.5));
    b.add("eyes", eyes(140, 170, 24, 14));
    b.add("mouth", openSmile(140, 198, 17, 15));
    b.add("extra",
      snowflake(264, 80, 0.85, "#BFE6FF"), snowflake(62, 106, 0.62, "#BFE6FF"), snowflake(276, 162, 0.55, "#FFFFFF"), star4(54, 168, 9, "#FFE27A", OUT, 3),
    );
    return { extraBack: false, extraPivot: [160, 150], motion: "bob", extraAnim: "float" };
  },

  ruha() {
    const b = bag();
    b.add("body",
      circ(96, 164, 27, "#E87BB5"), circ(224, 164, 27, "#E87BB5"),
      pth("M 112 150 Q 160 166 208 150 L 196 218 L 124 218 Z", "#E87BB5"),
      pth("M 124 214 Q 160 200 196 214 L 268 286 Q 160 314 52 286 Z", "#F195CE"),
      pth("M 128 150 Q 160 178 192 150 Q 176 142 160 156 Q 144 142 128 150 Z", "#FFFFFF"),
    );
    b.add("details",
      pth("M 64 282 Q 160 306 256 282", "none", "#FFFFFF", 8),
      dot(100, 250, 6, "#FFE3F1"), dot(220, 250, 6, "#FFE3F1"), dot(132, 272, 5, "#FFE3F1"), dot(188, 272, 5, "#FFE3F1"), dot(160, 244, 5, "#FFE3F1"),
      rrect(122, 206, 76, 14, 7, "#FFD23F", OUT, 5),
      ovalFill(110, 234, 12, 20, "#FFFFFF", 0.25, 24),
    );
    b.add("cheeks", cheeks(160, 268, 46, 13, 8, "#FF9BB5", 0.55));
    b.add("eyes", eyes(160, 242, 25, 13));
    b.add("mouth", openSmile(160, 268, 18, 15));
    b.add("extra",
      pth("M 160 160 Q 130 136 114 156 Q 132 176 160 164 Z", "#FFD23F", OUT, 6),
      pth("M 160 160 Q 190 136 206 156 Q 188 176 160 164 Z", "#FFD23F", OUT, 6),
      circ(160, 164, 9, "#FFE27A", OUT, 5),
    );
    return { extraBack: false, extraPivot: [160, 160], motion: "bob", extraAnim: "wiggle" };
  },

  cipo() {
    const b = bag();
    b.add("body",
      pth("M 34 240 Q 34 272 86 274 L 262 274 Q 288 272 288 246 Q 286 226 258 224 L 52 224 Q 34 226 34 240 Z", "#FFFFFF"),
      pth("M 52 226 Q 50 130 108 128 Q 144 128 160 160 Q 186 186 240 190 Q 284 194 284 226 Z", "#7C6FE8"),
      pth("M 54 226 Q 52 184 78 160 Q 96 182 100 226 Z", "#FFD23F"),
      pth("M 238 194 Q 284 198 284 226 L 234 226 Q 228 208 238 194 Z", "#FFF7E8"),
    );
    b.add("details",
      pth("M 142 148 L 168 144 M 152 164 L 182 158 M 166 180 L 198 172 M 184 194 L 214 186", "none", "#FFFFFF", 8),
      pth("M 148 156 Q 162 150 170 160", "none", "#5A4FC7", 5, 'opacity="0.5"'),
      circ(270, 204, 8, "#FF8C7A", OUT, 5),
      pth("M 44 246 L 280 246", "none", "#D9D4F4", 5, 'opacity="0.7"'),
    );
    b.add("cheeks", cheeks(140, 214, 34, 11, 7, "#FF9BB5", 0.5));
    b.add("eyes", eyes(140, 190, 22, 12));
    b.add("mouth", openSmile(140, 212, 14, 12));
    b.add("extra",
      star4(268, 106, 14, "#FFE27A", OUT, 4), star4(72, 96, 10, "#FFFFFF", OUT, 4), star4(292, 150, 8, "#FFE27A", OUT, 3),
    );
    return { extraBack: false, extraPivot: [160, 160], motion: "bob", extraAnim: "float" };
  },

  zokni() {
    const b = bag();
    b.add("body",
      pth("M 80 74 Q 80 52 106 52 L 166 52 Q 190 52 190 78 L 190 204 Q 226 198 254 218 Q 290 244 274 280 Q 262 298 226 296 L 110 296 Q 80 296 80 266 Z", "#F2B04B"),
    );
    b.add("details",
      rrect(80, 52, 110, 44, 20, "#FFFFFF"),
      pth("M 84 114 L 188 114 M 84 138 L 188 138 M 84 162 L 188 162", "none", "#FFFFFF", 13, 'opacity="0.85"'),
      pth("M 80 236 Q 82 272 116 293 L 80 293 Z", "#E85D75", OUT, 6),
      pth("M 244 232 Q 288 250 276 282 Q 262 298 230 296 Q 242 270 244 232 Z", "#E85D75", OUT, 6),
      ovalFill(102, 76, 12, 16, "#FFFFFF", 0.35, 10),
    );
    b.add("cheeks", cheeks(150, 254, 42, 13, 8, "#FF9A8A", 0.5));
    b.add("eyes", eyes(150, 228, 24, 13));
    b.add("mouth", openSmile(150, 254, 17, 15));
    b.add("extra",
      star4(244, 92, 13, "#FFE27A", OUT, 4), star4(272, 138, 9, "#FFFFFF", OUT, 3), star4(222, 62, 8, "#FFE27A", OUT, 3),
    );
    return { extraBack: false, extraPivot: [160, 160], motion: "bob", extraAnim: "float" };
  },
};

// ── Local helper snippets used above ────────────────────────────────────────

function dotsOnBumps() {
  const pts = [[132, 110], [166, 102], [196, 128], [112, 156], [150, 144], [190, 152], [112, 192], [154, 190], [192, 200], [130, 228], [170, 232]];
  return pts.map(([x, y]) => ovalFill(x, y, 5, 8, "#FFFFFF", 0.35)).join("") + pts.slice(0, 9).map(([x, y]) => ovalFill(x + 6, y + 8, 4, 6, "#C22B55", 0.35)).join("");
}

function circulardrop(x, y, s, fill) {
  return `<g transform="translate(${x} ${y}) scale(${s})">${pth("M 0 -22 Q 16 0 0 14 Q -16 0 0 -22 Z", fill, OUT, 6)}</g>`;
}

function snowflake(x, y, s, color = "#BFE6FF") {
  const arms = [0, 60, 120].map((deg) => `<g transform="rotate(${deg})"><line x1="-18" y1="0" x2="18" y2="0" stroke="${color}" stroke-width="5" stroke-linecap="round"/><line x1="-12" y1="-6" x2="-8" y2="0" stroke="${color}" stroke-width="4" stroke-linecap="round"/><line x1="-12" y1="6" x2="-8" y2="0" stroke="${color}" stroke-width="4" stroke-linecap="round"/><line x1="12" y1="-6" x2="8" y2="0" stroke="${color}" stroke-width="4" stroke-linecap="round"/><line x1="12" y1="6" x2="8" y2="0" stroke="${color}" stroke-width="4" stroke-linecap="round"/></g>`).join("");
  return `<g transform="translate(${x} ${y}) scale(${s})">${arms}<circle cx="0" cy="0" r="4" fill="${color}"/></g>`;
}

function flowerAt(x, y, r, petal, center = "#FFD23F") {
  const petals = [0, 72, 144, 216, 288].map((deg) => `<circle cx="${x + Math.cos(((deg - 90) * Math.PI) / 180) * r * 0.62}" cy="${y + Math.sin(((deg - 90) * Math.PI) / 180) * r * 0.62}" r="${r * 0.46}" fill="${petal}" stroke="${OUT}" stroke-width="6"/>`).join("");
  return petals + circ(x, y, r * 0.42, center, OUT, 5);
}

function note(x, y, s, color) {
  return `<g transform="translate(${x} ${y}) scale(${s}) rotate(-12)"><ellipse cx="0" cy="0" rx="14" ry="10" fill="${color}" transform="rotate(-20)"/><path d="M 12 -4 L 12 -44 Q 28 -40 32 -24" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round"/><path d="M 26 -38 Q 42 -32 44 -16" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round"/></g>`;
}

// ── Author everything ───────────────────────────────────────────────────────

const wordIds = new Set(WORDS.map((w) => w.id));
const recipeIds = new Set(Object.keys(OBJECT_RECIPES));
for (const id of recipeIds) if (!wordIds.has(id)) throw new Error(`Art recipe "${id}" is not a word in words.ts`);

const source = { objects: {}, pod: null, backgrounds: [], icons: [], islandIcons: [], fx: [], patches: [], mapSprites: [], appIcon: null };

for (const word of WORDS) {
  // Expansion-pack words use Flaticon wordimg PNGs (plus a generic patch);
  // legacy layered SVG recipes are only built for the original core words.
  if (!OBJECT_RECIPES[word.id]) continue;
  lastBag = null;
  const recipe = OBJECT_RECIPES[word.id]();
  if (!lastBag) throw new Error(`Art recipe for "${word.id}" never called bag()`);
  const layerSvgs = lastBag.build();
  const layerOrder = ["body", "details", "cheeks", "eyes", "mouth", "extra"];
  const layers = {};
  for (const layer of layerOrder) {
    const content = layerSvgs[layer];
    if (typeof content === "string" && content.length > 0) {
      layers[layer] = true;
      writeSvg(`objects/${word.id}/${layer}.svg`, dressObjectLayerSvg(content, layer));
    }
  }
  if (!layers.body || !layers.eyes || !layers.mouth) {
    throw new Error(`Art recipe for "${word.id}" must provide body, eyes and mouth layers`);
  }
  const pivots = {};
  if (recipe.extraPivot) pivots.extra = [recipe.extraPivot[0] / 320, recipe.extraPivot[1] / 320];
  if (recipe.eyesPivot) pivots.eyes = [recipe.eyesPivot[0] / 320, recipe.eyesPivot[1] / 320];
  source.objects[word.id] = {
    layers: layerOrder.filter((l) => layers[l]),
    pivots,
    extraBack: recipe.extraBack !== false,
    motion: recipe.motion ?? "bob",
    extraAnim: recipe.extraAnim ?? "wiggle",
  };
}

// Magic pod (raw SVG content -> full files). Szikra the mascot is a Flaticon bee PNG (see art/flaticon-selection.json).
{
  writeSvg("pod/pod.svg", svg(320, 320, podLayers()));
  source.pod = { layers: ["pod"] };
}

// Backgrounds
for (const island of ISLANDS) {
  for (const awake of [true, false]) {
    const name = `${island.id}_${awake ? "awake" : "sleeping"}`;
    writeSvg(`backgrounds/${name}.svg`, backgroundSvg(island.id, awake));
    source.backgrounds.push(name);
  }
}
writeSvg("backgrounds/map.svg", mapBackgroundSvg());
writeSvg("backgrounds/title.svg", titleBackgroundSvg());
source.backgrounds.push("map", "title");

// Icons
for (const icon of ["varazsszo", "island_game", "melyik", "kincskereso", "album", "speaker", "back_map", "play_again", "home", "adult", "install", "locked_island", "refresh"]) {
  writeSvg(`ui/${icon}.svg`, iconSvg(icon));
  source.icons.push(icon);
}
for (const island of ISLANDS) {
  writeSvg(`islands/${island.icon}.svg`, islandIconSvg(island.icon));
  source.islandIcons.push(island.icon);
}

// FX sprites
for (const [file, content] of Object.entries(starFx())) writeSvg(`fx/${file}`, content);
source.fx = ["star4", "star5", "dot", "sparkle", "z"];

// Patches (one soft colour glow per word)
for (const word of WORDS) {
  writeSvg(`patches/${word.id}.svg`, patchSvg(word.color));
  source.patches.push(word.id);
}

// Single-screen map sprites: 10 × (locked grey + 6 lushness stages) + cloud, wave strip, golden glow.
for (const spec of buildMapArtSpecs(ISLANDS)) {
  writeSvg(`map/${spec.name}.svg`, spec.svg);
  source.mapSprites.push({ name: spec.name, w: spec.w, h: spec.h });
}

// App icon masters
writeSvg("app-icon.svg", appIconSvg(false));
writeSvg("app-icon-maskable.svg", appIconSvg(true));
source.appIcon = { normal: "app-icon", maskable: "app-icon-maskable" };

writeFileSync(join(root, "art/art-source.json"), JSON.stringify(source, null, 2) + "\n");
console.log(`Authored SVG sources: ${Object.keys(source.objects).length} objects, ${source.backgrounds.length} backgrounds, ${source.icons.length} UI icons, ${source.islandIcons.length} island icons, pod, fx, ${source.patches.length} patches.`);

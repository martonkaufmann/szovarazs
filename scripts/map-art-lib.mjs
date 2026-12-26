// Original illustrated mountainous mini-island artwork for the single-screen map:
// layered 3D mountain peaks rising from a sandy beach coastline, growing from
// sleeping grey rock → desert rocky peaks → foothill greenery climbing the slopes →
// fully lush green forested mountains with snowy summit caps at 5 points
// (+ golden aura overlay in MapScene when all 8 words are awakened).
import { svg, circ, ell, rrect, pth, star4, radialGradient } from "./art-lib.mjs";
import { createRng } from "../src/logic/rng.ts";

const T = "#5B4333";

function round1(n) {
  return Math.round(n * 10) / 10;
}
function mid(a, b) {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

function smoothClosed(pts) {
  const start = mid(pts[pts.length - 1], pts[0]);
  let d = `M ${round1(start[0])} ${round1(start[1])}`;
  for (let i = 0; i < pts.length; i += 1) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    const m = mid(p, q);
    d += ` Q ${round1(p[0])} ${round1(p[1])} ${round1(m[0])} ${round1(m[1])}`;
  }
  return d + " Z";
}

function ringPoints(cx, cy, rx, ry, rng, count = 18, jitter = 0.09) {
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + (rng() - 0.5) * 0.12;
    const r = 1 + (rng() - 0.5) * 2 * jitter + 0.04 * Math.sin(i * 2.1);
    out.push([cx + Math.cos(angle) * rx * r, cy + Math.sin(angle) * ry * r]);
  }
  return out;
}

const PALETTES = {
  otthon: { outer: "#F7DFA6", inner: "#EBCB8B", shade: "#D2A866", rock: "#B9A48E", mLight: "#C9A17A", mDark: "#9B724E", grass: "#6FCB59", mid: "#9ADB74", dark: "#49AC47", leafA: "#58B85C", leafB: "#83D376", tree: "round", flowers: ["#FF7FA8", "#FFD23F", "#FFFFFF"] },
  allatok: { outer: "#F1DA9E", inner: "#E4C680", shade: "#CCA25F", rock: "#B3A18B", mLight: "#BBA085", mDark: "#8B7056", grass: "#6EC958", mid: "#98D975", dark: "#47A647", leafA: "#4EAF54", leafB: "#7ACE6D", tree: "round", flowers: ["#FFD23F", "#FF8FA8", "#B48CE8"] },
  finomsagok: { outer: "#F8DCC2", inner: "#EBC39C", shade: "#CFA071", rock: "#C2A08D", mLight: "#D5A487", mDark: "#A5765A", grass: "#7ACD62", mid: "#A5E085", dark: "#52AC4C", leafA: "#62BC5C", leafB: "#8BD47C", tree: "orchard", flowers: ["#FF6B8B", "#FF9E2C", "#FF526E"] },
  termeszet: { outer: "#F0DFB2", inner: "#DFCB93", shade: "#BFA568", rock: "#9AAE9C", mLight: "#9FB0BB", mDark: "#708392", grass: "#69CA8B", mid: "#97DCA6", dark: "#43A86E", leafA: "#4EA97C", leafB: "#78CAA0", tree: "pine", flowers: ["#FFFFFF", "#7EC8FF", "#FFD23F"], pond: true },
  jatekok: { outer: "#F7DFA3", inner: "#E9C77F", shade: "#CE9F58", rock: "#BBA588", mLight: "#C79C74", mDark: "#976B46", grass: "#74CE63", mid: "#A3E18A", dark: "#4CAF4E", leafA: "#55B85E", leafB: "#86D47A", tree: "round", flowers: ["#FF6B8B", "#5CC8FF", "#FFD23F", "#B48CE8"] },
  ruhak: { outer: "#F8D8CE", inner: "#ECC1B4", shade: "#CC9C8D", rock: "#B9A19E", mLight: "#C99E95", mDark: "#9B726A", grass: "#82CE70", mid: "#ACDF94", dark: "#55AA52", leafA: "#64B96B", leafB: "#8FD289", tree: "blossom", flowers: ["#F47CA8", "#B48CE8", "#FFFFFF"] },
  afrika: { outer: "#F4D08A", inner: "#E2B667", shade: "#BF8B3F", rock: "#B98556", mLight: "#C9864E", mDark: "#935A2F", grass: "#86CB52", mid: "#B0D86E", dark: "#5AA43E", leafA: "#64B84A", leafB: "#8CD063", tree: "acacia", flowers: ["#FFB63E", "#FF8054", "#FFF3C4"] },
  damerika: { outer: "#F6DC9F", inner: "#E6C67C", shade: "#C49E54", rock: "#A8947E", mLight: "#B28A66", mDark: "#7F5D40", grass: "#5ECB67", mid: "#8DDA83", dark: "#3FA852", leafA: "#35B86B", leafB: "#62D388", tree: "palm", flowers: ["#FF6B7A", "#FFD23F", "#FF9E3D"] },
  azsia: { outer: "#F7DFC0", inner: "#E7C99D", shade: "#C6A171", rock: "#A99E98", mLight: "#92A7B5", mDark: "#688091", grass: "#7ACD7A", mid: "#A5E09C", dark: "#4EA65B", leafA: "#62B67A", leafB: "#88CB96", tree: "blossom", flowers: ["#F79CC2", "#FFFFFF", "#FFD9EC"] },
  ausztralia: { outer: "#F1BD8D", inner: "#DE9A67", shade: "#BC7448", rock: "#B46A47", mLight: "#CC7048", mDark: "#954724", grass: "#78C96B", mid: "#A4DC8B", dark: "#4EA34B", leafA: "#5BAF95", leafB: "#82C8B0", tree: "eucalyptus", flowers: ["#FFE06B", "#FF8B66", "#FFFFFF"] },
};

const LOCKED = {
  outer: "#CEDBE7",
  inner: "#B4C6D7",
  shade: "#93AABF",
  rock: "#8DA4BB",
  mLight: "#9DB3C9",
  mDark: "#7690AC",
  grass: "#A9BDD0",
  mid: "#B7C9D9",
  dark: "#8FA7BE",
  leafA: "#A2B6C9",
  leafB: "#B4C7D8",
  flowers: ["#FFFFFF"],
};

/** Point at distance-fraction t along a polyline starting at its first point. */
function pointAlongPolyline(pts, t) {
  if (t <= 0) return pts[0];
  if (t >= 1) return pts[pts.length - 1];
  const segs = [];
  let total = 0;
  for (let i = 1; i < pts.length; i += 1) {
    const len = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    segs.push(len);
    total += len;
  }
  let target = total * t;
  for (let i = 0; i < segs.length; i += 1) {
    if (target <= segs[i]) {
      const u = segs[i] === 0 ? 0 : target / segs[i];
      const a = pts[i];
      const b = pts[i + 1];
      return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
    }
    target -= segs[i];
  }
  return pts[pts.length - 1];
}

function polyPath(pts) {
  return "M " + pts.map((p) => `${round1(p[0])} ${round1(p[1])}`).join(" L ") + " Z";
}

/**
 * One faceted 3D mountain with sunlit left face, shaded right face,
 * progressive green foothills climbing the slopes, and optional snowy cap.
 */
function mountainSvg(m, pal, lightFill, darkFill, greenFrac, snowFrac) {
  const { apex, kL, leftB, kR, rightB, valleyTopX, valleyBotY, baseSagX, baseSagY } = m;
  const leftLine = [apex, kL, leftB];
  const rightLine = [apex, kR, rightB];
  const parts = [];

  const silhouetteD = `M ${round1(leftB[0])} ${round1(leftB[1])} L ${round1(kL[0])} ${round1(kL[1])} L ${round1(apex[0])} ${round1(apex[1])} L ${round1(kR[0])} ${round1(kR[1])} L ${round1(rightB[0])} ${round1(rightB[1])} Q ${round1(baseSagX)} ${round1(baseSagY)} ${round1(leftB[0])} ${round1(leftB[1])} Z`;
  const rightFaceD = `M ${round1(apex[0])} ${round1(apex[1])} L ${round1(kR[0])} ${round1(kR[1])} L ${round1(rightB[0])} ${round1(rightB[1])} Q ${round1(baseSagX)} ${round1(baseSagY)} ${round1(valleyTopX + (rightB[0] - valleyTopX) * 0.12)} ${round1(valleyBotY)} Q ${round1(valleyTopX - 4)} ${round1((apex[1] + valleyBotY) / 2)} ${round1(apex[0])} ${round1(apex[1])} Z`;

  parts.push(`<path d="${silhouetteD}" fill="${lightFill}" stroke="${T}" stroke-width="3.6" stroke-linejoin="round"/>`);
  parts.push(`<path d="${rightFaceD}" fill="${darkFill}" stroke="none"/>`);
  // Crisp ridge highlight along the sunlit left face.
  parts.push(pth(`M ${round1(apex[0])} ${round1(apex[1])} L ${round1(kL[0])} ${round1(kL[1])}`, "none", lightFill, 2).replace('stroke="none"', 'stroke-linecap="round"'));

  // Green foothills covering bottom `greenFrac` of the mountain slopes (exactly along edges).
  if (greenFrac > 0 && greenFrac < 0.995) {
    const tR = 1 - greenFrac;
    const Lg = pointAlongPolyline(leftLine, tR);
    const Rg = pointAlongPolyline(rightLine, tR);
    const midTop = [(Lg[0] + Rg[0]) / 2, (Lg[1] + Rg[1]) / 2 + 8];
    const footLeftD = `M ${round1(Lg[0])} ${round1(Lg[1])} Q ${round1(midTop[0])} ${round1(midTop[1])} ${round1(Rg[0])} ${round1(Rg[1])} L ${round1(rightB[0])} ${round1(rightB[1])} Q ${round1(baseSagX)} ${round1(baseSagY)} ${round1(leftB[0])} ${round1(leftB[1])} Z`;
    const footRightD = `M ${round1(midTop[0])} ${round1(midTop[1])} L ${round1(Rg[0])} ${round1(Rg[1])} L ${round1(rightB[0])} ${round1(rightB[1])} Q ${round1(baseSagX)} ${round1(baseSagY)} ${round1(valleyTopX + (rightB[0] - valleyTopX) * 0.12)} ${round1(valleyBotY)} Q ${round1(valleyTopX)} ${round1((midTop[1] + valleyBotY) / 2)} ${round1(midTop[0])} ${round1(midTop[1])} Z`;
    parts.push(`<path d="${footLeftD}" fill="${pal.mid}" stroke="none"/>`);
    parts.push(`<path d="${footRightD}" fill="${pal.grass}" stroke="none"/>`);
  }

  // Snowy summit cap (classic mountain peak cue).
  if (snowFrac > 0) {
    const Ls = pointAlongPolyline(leftLine, snowFrac);
    const Rs = pointAlongPolyline(rightLine, snowFrac * 0.95);
    const m1 = [(Ls[0] + apex[0]) / 2 + 2, (Ls[1] + apex[1]) / 2 + 6];
    const m2 = [(Rs[0] + apex[0]) / 2 - 2, (Rs[1] + apex[1]) / 2 + 8];
    parts.push(`<path d="${polyPath([apex, Ls, m1, [(Ls[0] + Rs[0]) / 2, (Ls[1] + Rs[1]) / 2 + 5], m2, Rs])}" fill="#FFFFFF" stroke="none"/>`);
    parts.push(`<path d="${polyPath([apex, Rs, m2, [(Ls[0] + Rs[0]) / 2, (Ls[1] + Rs[1]) / 2 + 5], [apex[0] + 2, apex[1] + 8]])}" fill="#DCECF8" stroke="none"/>`);
  }

  return `<g>${parts.join("")}</g>`;
}

function treeGroup(kind, x, y, s, pal) {
  const trunk = pal === LOCKED ? "#8FA3B8" : "#A87148";
  let body = "";
  if (kind === "pine") {
    body =
      rrect(-6, -20, 12, 22, 4, trunk, T, 3.2) +
      pth("M 0 -78 L 30 -32 L -30 -32 Z", pal.leafA, T, 3.6) +
      pth("M 0 -60 L 37 -12 L -37 -12 Z", pal.leafB, T, 3.6);
  } else if (kind === "palm") {
    body =
      pth("M -7 2 Q -14 -28 -2 -58 L 8 -58 Q 0 -28 7 2 Z", trunk, T, 3.4) +
      pth("M 3 -58 Q -26 -82 -48 -64 Q -24 -58 3 -55 Z", pal.leafA, T, 3.2) +
      pth("M 3 -58 Q -10 -94 -30 -90 Q -12 -72 3 -56 Z", pal.leafB, T, 3.2) +
      pth("M 5 -58 Q 18 -94 38 -88 Q 20 -70 5 -56 Z", pal.leafA, T, 3.2) +
      pth("M 5 -58 Q 34 -80 52 -60 Q 28 -58 5 -55 Z", pal.leafB, T, 3.2) +
      circ(-1, -55, 4.5, "#8D5B36", T, 2.2) +
      circ(7, -54, 4.5, "#8D5B36", T, 2.2);
  } else if (kind === "acacia") {
    body =
      pth("M -7 2 L -3 -42 L -26 -56 M -3 -42 L 24 -56", "none", trunk, 7) +
      ell(-28, -60, 28, 11, pal.leafB, T, 3.4) +
      ell(26, -60, 28, 11, pal.leafB, T, 3.4) +
      ell(0, -68, 42, 14, pal.leafA, T, 3.6);
  } else if (kind === "eucalyptus") {
    body =
      pth("M -6 2 Q -2 -28 -8 -56 M -4 -34 L 20 -52", "none", pal.rock === "#B46A47" ? "#E9D9C8" : trunk, 7) +
      ell(-28, -64, 28, 13, pal.leafA, T, 3.4, -20) +
      ell(28, -68, 30, 14, pal.leafB, T, 3.4, 16) +
      ell(0, -82, 28, 14, pal.leafA, T, 3.4);
  } else {
    const la = kind === "blossom" ? "#F79CC2" : pal.leafA;
    const lb = kind === "blossom" ? "#FCC6DC" : pal.leafB;
    body =
      rrect(-7, -36, 14, 38, 6, trunk, T, 3.6) +
      circ(-22, -48, 20, la, T, 3.4) +
      circ(22, -48, 20, la, T, 3.4) +
      circ(0, -64, 27, la, T, 3.8) +
      ell(-8, -70, 11, 7, lb, "none", 0);
    if (kind === "orchard") {
      body += circ(-18, -44, 4.5, pal.flowers[0], "none", 0) + circ(16, -54, 4.5, pal.flowers[1], "none", 0) + circ(2, -34, 4.5, pal.flowers[2], "none", 0);
    } else if (kind === "blossom") {
      body += circ(-16, -62, 3.5, "#FFFFFF", "none", 0) + circ(14, -66, 3.5, "#FFFFFF", "none", 0) + circ(4, -46, 3.2, "#FFFFFF", "none", 0);
    }
  }
  return `<g transform="translate(${round1(x)} ${round1(y)}) scale(${s})">${body}</g>`;
}

function bush(x, y, s, pal) {
  return `<g transform="translate(${round1(x)} ${round1(y)}) scale(${s})">${
    circ(-9, -4, 10, pal.leafA, T, 3) + circ(9, -4, 10, pal.leafA, T, 3) + circ(0, -10, 12, pal.leafB, T, 3.2)
  }</g>`;
}

function grassTuft(x, y, s, color) {
  return `<g transform="translate(${round1(x)} ${round1(y)}) scale(${s})" fill="none" stroke="${color}" stroke-width="3.2" stroke-linecap="round">${
    `<path d="M 0 0 Q -5 -10 -11 -13"/><path d="M 0 0 Q 0 -14 2 -18"/><path d="M 0 0 Q 7 -9 12 -11"/>`
  }</g>`;
}

function flower(x, y, color) {
  return `<g transform="translate(${round1(x)} ${round1(y)})">${
    circ(-4, 0, 4.2, color, "none", 0) +
    circ(4, 0, 4.2, color, "none", 0) +
    circ(0, -4, 4.2, color, "none", 0) +
    circ(0, 4, 4.2, color, "none", 0) +
    circ(0, 0, 2.6, "#FFD23F", "none", 0)
  }</g>`;
}

export function mapIslandSvg(island, index, locked, stage) {
  const seed = 4100 + index * 977;
  const rng = createRng(seed);
  const pal = locked ? LOCKED : PALETTES[island.id] ?? PALETTES.otthon;
  const cx = 160;
  const cy = 172; // shoreline base sits in lower half so mountain peaks rise above it
  const rx = 122 + (rng() - 0.5) * 12;
  const ry = 42 + (rng() - 0.5) * 6;

  const outerPts = ringPoints(cx, cy, rx, ry, rng, 18, 0.08);
  const innerPts = outerPts.map(([x, y]) => [cx + (x - cx) * 0.8, cy + 3 + (y - cy) * 0.74]);
  const outerD = smoothClosed(outerPts);
  const innerD = smoothClosed(innerPts);

  // Fixed mountain silhouettes per island (persist across all lushness stages).
  const peakMainX = cx + (rng() - 0.5) * 26;
  const peakLeftX = cx - 46 - rng() * 10;
  const peakRightX = cx + 48 + rng() * 10;
  const baseY = cy - 8;
  const peaksBack = [
    {
      // Left mountain (slightly behind)
      apex: [peakLeftX, 74 + rng() * 10],
      kL: [peakLeftX - 20, 108 + rng() * 6],
      leftB: [peakLeftX - 62, baseY + 6],
      kR: [peakLeftX + 24, 104 + rng() * 6],
      rightB: [peakLeftX + 56, baseY + 4],
      valleyTopX: peakLeftX + 2,
      valleyBotY: baseY + 4,
      baseSagX: peakLeftX - 4,
      baseSagY: baseY + 18,
    },
    {
      // Right mountain (slightly behind)
      apex: [peakRightX, 80 + rng() * 10],
      kL: [peakRightX - 22, 110 + rng() * 6],
      leftB: [peakRightX - 58, baseY + 4],
      kR: [peakRightX + 22, 112 + rng() * 6],
      rightB: [peakRightX + 62, baseY + 6],
      valleyTopX: peakRightX - 2,
      valleyBotY: baseY + 4,
      baseSagX: peakRightX + 4,
      baseSagY: baseY + 18,
    },
  ];
  const mainPeak = {
    apex: [peakMainX, 32 + rng() * 12],
    kL: [peakMainX - 26, 82 + rng() * 6],
    leftB: [peakMainX - 78, baseY + 8],
    kR: [peakMainX + 28, 84 + rng() * 6],
    rightB: [peakMainX + 80, baseY + 8],
    valleyTopX: peakMainX + 4,
    valleyBotY: baseY + 8,
    baseSagX: peakMainX + 2,
    baseSagY: baseY + 26,
  };

  const parts = [];
  // Water shimmer and soft shadow beneath island.
  parts.push(ell(cx, cy + 22, rx * 1.1, ry * 1.25, "#7AD9E6", "none", 0, 0).replace('fill="', 'opacity="0.32" fill="'));
  parts.push(ell(cx, cy + 34, rx * 0.96, ry * 0.6, "#174F68", "none", 0, 0).replace('fill="', 'opacity="0.16" fill="'));

  // Beach shoreline base.
  parts.push(`<path d="${outerD}" fill="${pal.outer}" stroke="${locked ? "#9CB3C8" : "#E8C98C"}" stroke-width="3.5" stroke-linejoin="round"/>`);
  const groundGreenBase = !locked && stage >= 4 ? pal.grass : locked ? pal.inner : pal.inner;
  parts.push(`<path d="${innerD}" fill="${groundGreenBase}" stroke="${locked ? "#A8BCD0" : !locked && stage >= 4 ? pal.mid : pal.shade}" stroke-width="2.6" stroke-linejoin="round"/>`);

  // Mountain range: back peaks first, then the tall main peak on top.
  const greenFrac = locked ? 0 : stage === 0 ? 0 : stage === 1 ? 0.18 : stage === 2 ? 0.36 : stage === 3 ? 0.62 : stage === 4 ? 0.84 : 1;
  const rockLight = locked ? pal.mLight : stage >= 4 && greenFrac >= 1 ? pal.grass : pal.mLight;
  const rockDark = locked ? pal.mDark : stage >= 4 && greenFrac >= 1 ? pal.dark : pal.mDark;

  for (const m of peaksBack) {
    parts.push(mountainSvg(m, pal, rockLight, rockDark, greenFrac * 0.95, 0));
  }
  parts.push(mountainSvg(mainPeak, pal, rockLight, rockDark, greenFrac, !locked && stage === 4 ? 0.14 : !locked && stage === 5 ? 0.2 : 0));
  // Small snow caps on side peaks when fully lush at 5 points.
  if (!locked && stage === 5) {
    // Redraw tiny summit glints over side peaks with small caps.
    for (const m of peaksBack) {
      const Ls = pointAlongPolyline([m.apex, m.kL, m.leftB], 0.14);
      const Rs = pointAlongPolyline([m.apex, m.kR, m.rightB], 0.13);
      parts.push(`<path d="${polyPath([m.apex, Ls, [(Ls[0] + Rs[0]) / 2, (Ls[1] + Rs[1]) / 2 + 4], Rs])}" fill="#FFFFFF" stroke="none"/>`);
    }
  }

  if (locked) {
    // Sleeping mist / frost glints on grey rock — zero vegetation.
    parts.push(ell(cx - 42, cy - 18, 22, 6, "#E4EEF7", "none", 0).replace('fill="', 'opacity="0.45" fill="'));
    parts.push(ell(cx + 48, cy - 8, 20, 5, "#E4EEF7", "none", 0).replace('fill="', 'opacity="0.4" fill="'));
  } else {
    // Foothill meadow flowers and grass on the island ground (in front of mountains).
    const flowers = [];
    for (let i = 0; i < 18; i += 1) {
      const a = rng() * Math.PI * 2;
      const r = 0.55 + rng() * 0.3;
      flowers.push({ x: cx + Math.cos(a) * rx * 0.74 * r, y: cy + 2 + Math.sin(a) * ry * 0.62 * r, color: pal.flowers[i % pal.flowers.length] });
    }
    const tufts = [];
    for (let i = 0; i < 12; i += 1) {
      tufts.push({ x: cx - 90 + i * 16 + (rng() - 0.5) * 6, y: cy - 2 + (rng() - 0.5) * 26, s: 0.7 + rng() * 0.3 });
    }
    for (let i = 0; i < [0, 4, 7, 10, 12, 12][stage]; i += 1) {
      parts.push(grassTuft(tufts[i].x, tufts[i].y, tufts[i].s, pal.dark));
    }
    for (let i = 0; i < [0, 0, 5, 9, 14, 18][stage]; i += 1) {
      const f = flowers[i];
      parts.push(flower(f.x, f.y, f.color));
    }

    if (pal.pond && stage >= 3) {
      parts.push(ell(cx - 12, cy + 18, 22, 10, "#75D8E8", "#4CB2CC", 3));
      parts.push(ell(cx - 17, cy + 15, 9, 2.6, "#FFFFFF", "none", 0).replace('fill="', 'opacity="0.6" fill="'));
    }

    const bushCount = [0, 0, 0, 1, 3, 4][stage] ?? 4;
    const bushPos = [[cx - 64, cy + 12], [cx + 64, cy + 12], [cx - 6, cy + 16], [cx + 26, cy + 18]];
    for (let i = 0; i < bushCount; i += 1) {
      parts.push(bush(bushPos[i][0], bushPos[i][1], 0.78, pal));
    }

    // Themed trees standing at the foot of the mountains (never hiding the peaks).
    const trees = [];
    if (stage === 3) trees.push({ x: cx - 18, y: cy + 2, s: 0.62 });
    if (stage === 4) trees.push({ x: cx - 42, y: cy + 4, s: 0.78 }, { x: cx + 44, y: cy + 6, s: 0.7 });
    if (stage === 5) {
      trees.push({ x: cx - 56, y: cy + 4, s: 0.84 }, { x: cx + 58, y: cy + 6, s: 0.78 }, { x: cx + 4, y: cy + 12, s: 0.68 });
    }
    trees.sort((a, b) => a.y - b.y);
    for (const t of trees) parts.push(treeGroup(pal.tree, t.x, t.y, t.s, pal));

    // Shore rocks / pebbles on the sandy beach rim.
    const shoreRocks = [[cx - 82, cy + 16, 10, 6], [cx + 86, cy + 14, 11, 6.5], [cx - 48, cy + 26, 8, 5]];
    for (const [x, y, rrx, rry] of shoreRocks) {
      parts.push(ell(x, y, rrx * (stage >= 4 ? 0.85 : 1), rry * (stage >= 4 ? 0.85 : 1), stage >= 3 ? "#8FA58A" : pal.rock, T, 3));
    }
  }

  // Gentle coastal foam highlight along the bottom beach rim.
  parts.push(
    pth(`M ${cx - rx * 0.62} ${cy + ry * 0.74} Q ${cx} ${cy + ry * 1.16} ${cx + rx * 0.6} ${cy + ry * 0.76}`, "none", locked ? "#E8F2FA" : "#FFFFFF", 3.5).replace('fill="none"', 'opacity="0.8" fill="none"'),
  );

  void star4;
  return svg(320, 240, parts.join(""));
}

export function mapCloudSvg() {
  const parts = [];
  parts.push(pth("M 48 120 Q 160 152 272 120 L 262 138 Q 160 166 58 138 Z", "#CFE6F3", "none", 0).replace('fill="none"', 'opacity="0.85" fill="none"'));
  parts.push(
    ell(84, 110, 44, 32, "#FFFFFF", "none", 0) +
      circ(118, 82, 52, "#FFFFFF", "none", 0) +
      circ(176, 76, 56, "#FFFFFF", "none", 0) +
      circ(228, 106, 42, "#FFFFFF", "none", 0) +
      rrect(42, 104, 236, 32, 16, "#FFFFFF", "none", 0),
  );
  parts.push(ell(156, 118, 96, 16, "#EAF5FB", "none", 0).replace('fill="', 'opacity="0.8" fill="'));
  return svg(320, 170, parts.join(""));
}

export function mapWaveStripSvg() {
  const parts = [];
  const wavePath = (baseY, amp, periods, phase, step = 8) => {
    let d = `M 0 ${round1(baseY + amp * Math.sin(phase))}`;
    for (let x = step; x <= 512 + step; x += step) {
      const y = baseY + amp * Math.sin(phase + (2 * Math.PI * periods * x) / 512);
      d += ` L ${round1(x)} ${round1(y)}`;
    }
    return d;
  };
  parts.push(pth(wavePath(26, 7, 4, 0), "none", "#FFFFFF", 5));
  parts.push(pth(wavePath(58, 5, 3, 1.2), "none", "#FFFFFF", 4));
  parts.push(pth(wavePath(78, 4, 6, 0.5), "none", "#FFFFFF", 3));
  for (const [x, y] of [[40, 20], [168, 20], [296, 20], [424, 20], [100, 56], [356, 56]]) {
    parts.push(ell(x, y, 7, 3, "#FFFFFF", "none", 0).replace('fill="', 'opacity="0.65" fill="'));
  }
  return svg(512, 96, parts.join(""));
}

export function mapSunRaysSvg() {
  // 12 rounded golden teardrop rays (long + short alternating), rotating in MapScene.
  const rays = [];
  for (let i = 0; i < 12; i += 1) {
    const deg = i * 30;
    const tip = i % 2 === 0 ? -146 : -128;
    const shoulder = i % 2 === 0 ? -108 : -100;
    const d = `M -14 -80 Q -22 ${shoulder} 0 ${tip} Q 22 ${shoulder} 14 -80 Q 0 -75 -14 -80 Z`;
    rays.push(`<g transform="translate(160 160) rotate(${deg})"><path d="${d}" fill="${i % 2 === 0 ? "#FFD23F" : "#FFBE26"}" stroke="#E99A18" stroke-width="4.5" stroke-linejoin="round"/></g>`);
  }
  return svg(320, 320, rays.join(""));
}

export function mapSunCoreSvg() {
  // Glossy warm smiling sun face (stays upright while rays rotate behind it).
  const defs = radialGradient("sunGrad", "36%", "30%", "72%", [
    [0, "#FFF8C8", 1],
    [0.48, "#FFE14D", 1],
    [1, "#FFB11B", 1],
  ]);
  const parts = [];
  parts.push(circ(160, 162, 88, "#FFB11B", "none", 0));
  parts.push(circ(160, 160, 85, "url(#sunGrad)", "#E89614", 5));
  parts.push(ell(126, 112, 28, 12, "#FFFFFF", "none", 0, -28).replace('fill="', 'opacity="0.6" fill="'));
  parts.push(ell(198, 118, 10, 5, "#FFFFFF", "none", 0, -25).replace('fill="', 'opacity="0.45" fill="'));
  // Rosy cheeks
  parts.push(ell(110, 170, 14, 8, "#FF7F8E", "none", 0).replace('fill="', 'opacity="0.58" fill="'));
  parts.push(ell(210, 170, 14, 8, "#FF7F8E", "none", 0).replace('fill="', 'opacity="0.58" fill="'));
  // Bright glossy eyes with catchlights
  for (const ex of [134, 186]) {
    parts.push(ell(ex, 150, 9.5, 12.5, "#3A2A20", "none", 0));
    parts.push(circ(ex - 3, 146, 3.8, "#FFFFFF", "none", 0));
    parts.push(circ(ex + 3, 155, 1.8, "#FFFFFF", "none", 0).replace('fill="', 'opacity="0.85" fill="'));
  }
  // Happy open smile + pink tongue
  const smileD = "M 139 172 Q 160 181 181 172 Q 177 199 160 199 Q 143 199 139 172 Z";
  parts.push(pth(smileD, "#4A2724", "none", 0));
  parts.push(ell(160, 193, 11, 6.5, "#FF7F8E", "none", 0));
  parts.push(pth(smileD, "none", "#3E2522", 3));
  return svg(320, 320, `<defs>${defs}</defs>${parts.join("")}`);
}

export function mapGlowSvg() {
  const defs = radialGradient("glow", "50%", "50%", "50%", [
    [0, "#FFF6C4", 0.95],
    [0.35, "#FFD23F", 0.6],
    [0.7, "#FFB82E", 0.22],
    [1, "#FFB82E", 0],
  ]);
  return svg(256, 256, `<defs>${defs}</defs><rect width="256" height="256" fill="url(#glow)"/>`);
}

export function mapBoatSvg() {
  const parts = [];
  parts.push(ell(90, 146, 68, 12, "#BFF5FA", "none", 0).replace('fill="', 'opacity="0.65" fill="'));
  parts.push(pth("M 26 112 L 154 112 L 135 144 Q 90 154 45 144 Z", "#E87B62", T, 5));
  parts.push(pth("M 30 118 L 150 118", "none", "#FFF3DC", 5));
  parts.push(circ(66, 132, 5.5, "#FFE27A", T, 2.8) + circ(90, 134, 5.5, "#FFE27A", T, 2.8) + circ(114, 132, 5.5, "#FFE27A", T, 2.8));
  parts.push(rrect(86, 28, 8, 88, 4, "#8B5A2B", T, 3.5));
  parts.push(pth("M 98 34 Q 150 66 108 108 Z", "#FFFFFF", T, 4.5));
  parts.push(pth("M 80 44 Q 40 74 74 108 Z", "#FFD23F", T, 4));
  parts.push(pth("M 90 30 L 116 20 L 114 36 Z", "#FF6B6B", T, 3));
  return svg(180, 180, parts.join(""));
}

export function buildMapArtSpecs(islands) {
  const specs = [];
  islands.forEach((island, index) => {
    specs.push({ name: `${island.id}_locked`, w: 320, h: 240, svg: mapIslandSvg(island, index, true, 0) });
    for (let s = 0; s <= 5; s += 1) {
      specs.push({ name: `${island.id}_s${s}`, w: 320, h: 240, svg: mapIslandSvg(island, index, false, s) });
    }
  });
  specs.push({ name: "cloud", w: 320, h: 170, svg: mapCloudSvg() });
  specs.push({ name: "wave-strip", w: 512, h: 96, svg: mapWaveStripSvg() });
  specs.push({ name: "glow", w: 256, h: 256, svg: mapGlowSvg() });
  specs.push({ name: "sun-rays", w: 320, h: 320, svg: mapSunRaysSvg() });
  specs.push({ name: "sun-core", w: 320, h: 320, svg: mapSunCoreSvg() });
  specs.push({ name: "boat", w: 180, h: 180, svg: mapBoatSvg() });
  return specs;
}

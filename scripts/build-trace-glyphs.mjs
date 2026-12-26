// Authors the uppercase "trace font" used by Varázsszó letter tracing.
// Generates:
//   - public/assets/trace/<slug>_ghost.png       (soft guide glyph, 720px for 360 logical px)
//   - public/assets/trace/<slug>_s<i>.png        (one PNG per stroke, ink colour)
//   - src/data/traceGlyphs.ts                    (dense stroke polylines for tracing recognition)
// Every grapheme used in the 48 words gets its own glyph: single letters,
// accented vowels (A Á E É I Í O Ó Ö Ő U Ú Ü Ű) and digraphs traced as their
// component capitals side by side (CS, SZ, TY, GY, DZS).
import { mkdirSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { ALL_GRAPHEMES } from "../src/data/words.ts";
import { phonemeSlug } from "../src/logic/tokenizer.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "public/assets/trace");
const tsOut = join(root, "src/data/traceGlyphs.ts");
mkdirSync(outDir, { recursive: true });

const STAGE = 360;
const GW = 180; // base glyph box width
const GH = 280; // base glyph box height (top 62px reserved for accents)
const GAP = 22;
const INK = "#4A3728";
const GHOST = "#E5D4BE";
const BASE_STROKE = 30;

// ── geometry helpers (base glyph box coordinates) ───────────────────────────
const line = (x1, y1, x2, y2) => [[x1, y1], [x2, y2]];
const poly = (...pts) => pts;
const dot = (x, y) => [[x, y]];

function arc(cx, cy, rx, ry, a0, a1, steps = null) {
  const sweep = Math.abs(a1 - a0);
  const n = steps ?? Math.max(8, Math.ceil(sweep / 7));
  const pts = [];
  for (let i = 0; i <= n; i += 1) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return pts;
}

function ellipse(cx, cy, rx, ry) {
  // Counterclockwise from the top star (-90°): left (-180°), bottom (-270°), right (-360°), top (-450°).
  return arc(cx, cy, rx, ry, -90, -450, 52);
}

function bez(p0, c1, c2, p1, n = 10) {
  const pts = [];
  for (let i = 0; i <= n; i += 1) {
    const t = i / n;
    const u = 1 - t;
    pts.push([
      u * u * u * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p1[0],
      u * u * u * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p1[1],
    ]);
  }
  return pts;
}

function joinStrokes(...parts) {
  const out = [];
  for (const part of parts) {
    for (const pt of part) {
      const last = out[out.length - 1];
      if (!last || Math.hypot(last[0] - pt[0], last[1] - pt[1]) > 0.01) out.push(pt);
    }
  }
  return out;
}

// ── Uppercase letter shapes (child-friendly rounded capitals) ──────────────
const BOWL_P = joinStrokes(bez([42, 64], [114, 64], [140, 84], [140, 116]), bez([140, 116], [140, 150], [114, 170], [42, 170]));
const BOWL_B = joinStrokes(bez([40, 66], [116, 66], [134, 86], [134, 116]), bez([134, 116], [134, 148], [114, 168], [40, 168]));
const BOWL_B2 = joinStrokes(bez([40, 168], [118, 168], [148, 192], [148, 217]), bez([148, 217], [148, 244], [118, 268], [40, 268]));
const S_CURVE = joinStrokes(
  bez([140, 96], [132, 70], [108, 58], [88, 62]),
  bez([88, 62], [60, 66], [42, 92], [52, 122]),
  bez([52, 122], [60, 146], [92, 154], [112, 164]),
  bez([112, 164], [140, 178], [148, 208], [134, 234]),
  bez([134, 234], [118, 260], [84, 272], [60, 262]),
  bez([60, 262], [42, 254], [30, 238], [28, 218]),
);

const BASE_LETTERS = {
  A: [line(30, 268, 90, 64), line(90, 64, 150, 268), line(54, 196, 126, 196)],
  B: [line(40, 64, 40, 268), BOWL_B, BOWL_B2],
  C: [arc(90, 166, 61, 101, -44, -318)],
  D: [line(40, 64, 40, 268), joinStrokes(bez([40, 64], [108, 64], [146, 104], [146, 166]), bez([146, 166], [146, 228], [108, 268], [40, 268]))],
  E: [line(48, 64, 48, 268), line(48, 64, 144, 64), line(48, 166, 124, 166), line(48, 268, 144, 268)],
  F: [line(48, 64, 48, 268), line(48, 64, 144, 64), line(48, 166, 124, 166)],
  G: [arc(90, 166, 61, 101, -44, -360), line(151, 166, 98, 166)],
  H: [line(38, 64, 38, 268), line(142, 64, 142, 268), line(38, 166, 142, 166)],
  I: [line(90, 64, 90, 268)],
  K: [line(40, 64, 40, 268), line(142, 64, 58, 176), line(68, 164, 146, 268)],
  L: [line(48, 64, 48, 268), line(48, 268, 146, 268)],
  M: [poly([32, 268], [32, 64], [90, 162], [148, 64], [148, 268])],
  N: [poly([34, 268], [34, 64], [146, 268], [146, 64])],
  O: [ellipse(90, 166, 61, 101)],
  P: [line(42, 64, 42, 268), BOWL_P],
  R: [line(42, 64, 42, 268), BOWL_P, line(88, 170, 146, 268)],
  S: [S_CURVE],
  T: [line(26, 64, 154, 64), line(90, 64, 90, 268)],
  U: [joinStrokes(line(36, 64, 36, 188), arc(90, 188, 54, 80, 180, 0), line(144, 190, 144, 64))],
  V: [line(28, 64, 90, 268), line(90, 268, 152, 64)],
  Y: [line(32, 64, 90, 164), line(148, 64, 90, 164), line(90, 164, 90, 268)],
  Z: [line(30, 64, 150, 64), line(150, 64, 30, 268), line(30, 268, 150, 268)],
};

const ACCENTS = {
  // Slanted accents are traced from top to bottom (smaller y → larger y); double acute left then right.
  acute: [line(128, 6, 102, 42)],
  doubleAcute: [line(92, 6, 70, 42), line(126, 6, 104, 42)],
  // Round dots (ö, ü) are completed by tapping the dot itself.
  dots: [dot(64, 24), dot(116, 24)],
  // Dots and acute marks attach to the last base glyph (starter 'U'/'O' etc.).
};

const COMPOSE = {
  a: ["A"], á: ["A", "acute"], b: ["B"], c: ["C"], d: ["D"], e: ["E"], é: ["E", "acute"],
  f: ["F"], g: ["G"], h: ["H"], i: ["I"], í: ["I", "acute"], k: ["K"], l: ["L"], m: ["M"],
  n: ["N"], o: ["O"], ó: ["O", "acute"], ö: ["O", "dots"], ő: ["O", "doubleAcute"],
  p: ["P"], r: ["R"], s: ["S"], t: ["T"], u: ["U"], ú: ["U", "acute"], ü: ["U", "dots"], ű: ["U", "doubleAcute"],
  v: ["V"], z: ["Z"],
  cs: ["C", "S"], sz: ["S", "Z"], ty: ["T", "Y"], gy: ["G", "Y"], dzs: ["D", "Z", "S"], ly: ["L", "Y"], ny: ["N", "Y"], zs: ["Z", "S"],
};

// ── resampling (uniform ≤10px spacing along final coordinates) ─────────────
function resample(points, maxStep = 10) {
  if (points.length <= 1) return points.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
  const out = [[points[0][0], points[0][1]]];
  let carry = 0;
  for (let i = 1; i < points.length; i += 1) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const segLen = Math.hypot(x1 - x0, y1 - y0);
    if (segLen < 0.001) continue;
    let d = maxStep - carry;
    while (d <= segLen) {
      const t = d / segLen;
      out.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
      d += maxStep;
    }
    carry = segLen - (d - maxStep);
  }
  const last = points[points.length - 1];
  const prev = out[out.length - 1];
  if (Math.hypot(last[0] - prev[0], last[1] - prev[1]) > 1.2) out.push([last[0], last[1]]);
  return out.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
}

function buildGlyph(grapheme) {
  const tokens = COMPOSE[grapheme];
  if (!tokens) throw new Error(`No trace glyph definition for "${grapheme}"`);
  // Build glyph items: letters with any following accent modifier strokes.
  const items = [];
  for (const tok of tokens) {
    if (ACCENTS[tok]) {
      if (items.length === 0) throw new Error(`Accent without base letter in ${grapheme}`);
      items[items.length - 1].strokes.push(...ACCENTS[tok].map((s) => s.map((p) => [...p])));
    } else {
      if (!BASE_LETTERS[tok]) throw new Error(`Missing base letter ${tok} (for ${grapheme})`);
      items.push({ letter: tok, strokes: BASE_LETTERS[tok].map((s) => s.map((p) => [...p])) });
    }
  }
  const n = items.length;
  const totalW = n * GW + (n - 1) * GAP;
  const scale = Math.min(300 / totalW, 312 / GH);
  const boost = n === 1 ? 1.14 : n === 2 ? 1.3 : 1.62;
  const strokeWidth = Math.min(38, Math.max(22, Math.round(BASE_STROKE * scale * boost * 10) / 10));
  const xBase = (STAGE - totalW * scale) / 2;
  const yBase = (STAGE - GH * scale) / 2;

  const strokes = [];
  items.forEach((item, gi) => {
    const ox = (gi * (GW + GAP)) * scale + xBase;
    for (const stroke of item.strokes) {
      const mapped = stroke.map(([x, y]) => [ox + x * scale, yBase + y * scale]);
      strokes.push(resample(mapped, 10));
    }
  });
  return {
    grapheme,
    display: grapheme.toLocaleUpperCase("hu-HU"),
    strokes,
    strokeWidth,
  };
}

function strokeSvg(glyph, strokeIdx, color) {
  const sw = glyph.strokeWidth;
  const parts = [];
  if (strokeIdx === null) {
    glyph.strokes.forEach((pts, i) => parts.push(strokeMarkup(pts, sw, color, i)));
  } else {
    parts.push(strokeMarkup(glyph.strokes[strokeIdx], sw, color, strokeIdx));
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="720" viewBox="0 0 360 360">${parts.join("")}</svg>`;
}

function strokeMarkup(pts, sw, color, idx) {
  if (pts.length === 1) {
    return `<circle cx="${pts[0][0]}" cy="${pts[0][1]}" r="${(sw * 0.5).toFixed(1)}" fill="${color}"/>`;
  }
  const p = pts.map(([x, y]) => `${x},${y}`).join(" ");
  return `<polyline points="${p}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" data-s="${idx}"/>`;
}

const glyphs = {};
for (const grapheme of ALL_GRAPHEMES) {
  glyphs[grapheme] = buildGlyph(grapheme);
}

// Render PNGs
const jobs = [];
for (const grapheme of ALL_GRAPHEMES) {
  const glyph = glyphs[grapheme];
  const slug = phonemeSlug(grapheme);
  jobs.push({ svg: strokeSvg(glyph, null, GHOST), out: join(outDir, `${slug}_ghost.png`) });
  glyph.strokes.forEach((_, i) => {
    jobs.push({ svg: strokeSvg(glyph, i, INK), out: join(outDir, `${slug}_s${i}.png`) });
  });
}
let cursor = 0;
async function worker() {
  while (cursor < jobs.length) {
    const job = jobs[cursor];
    cursor += 1;
    await sharp(Buffer.from(job.svg)).png({ compressionLevel: 9 }).toFile(job.out);
  }
}
await Promise.all(Array.from({ length: 8 }, worker));

// Remove only stale trace PNGs after all expected files are written.
const expectedTrace = new Set(jobs.map((j) => j.out));
for (const name of readdirSync(outDir)) {
  const full = join(outDir, name);
  if (!expectedTrace.has(full)) unlinkSync(full);
}

// Write typed stroke dataset
const tsHeader = `// AUTO-GENERATED by scripts/build-trace-glyphs.mjs — do not edit by hand.
// Uppercase tracing glyphs for every Hungarian grapheme in the v1 curriculum.
// Coordinates are logical pixels inside a ${STAGE}×${STAGE} tracing stage (origin top-left).
export interface TraceGlyph {
  readonly grapheme: string;
  readonly display: string;
  readonly strokes: ReadonlyArray<ReadonlyArray<readonly [number, number]>>;
  readonly strokeWidth: number;
}

export const TRACE_STAGE = ${STAGE} as const;

export const TRACE_GLYPHS: Readonly<Record<string, TraceGlyph>> = ${JSON.stringify(glyphs, null, 2)};
`;
writeFileSync(tsOut, tsHeader);

const strokeCount = Object.values(glyphs).reduce((n, g) => n + g.strokes.length, 0);
console.log(`Trace glyphs: ${ALL_GRAPHEMES.length} graphemes, ${strokeCount} strokes, ${jobs.length} PNGs → public/assets/trace/ + src/data/traceGlyphs.ts`);

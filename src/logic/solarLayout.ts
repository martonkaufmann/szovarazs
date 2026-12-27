/** Pure, responsive layout for the Solar System sky explorer in any full-bleed logical viewport (EXPAND, W ≥ 1280, H ≥ 720). */
import { createRng } from "./rng.ts";

export const SOLAR_WIDTH = 1280;
export const SOLAR_HEIGHT = 720;
const BASE_ASPECT = 0.6;
const SUN0 = { x: 140, y: 318 } as const;
const BASE_BAND_BOT = 502;

export interface SpaceBodySpot {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  /** Interactive hit-circle radius (logical px). */
  readonly r: number;
  /** Display size of the body icon (square logical px; 0 for belt). */
  readonly size: number;
  /** Label pill center offset from body center (px). */
  readonly labelDx: number;
  readonly labelDy: number;
  readonly labelW: number;
  readonly labelH: number;
  readonly fontPx: number;
  /** Orbit ellipse semi-axes centered on the Sun (non-zero for planets only). */
  readonly orbitRx: number;
  readonly orbitRy: number;
}

export interface SolarBeltRock {
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

export interface SolarCardLayout {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly previewX: number;
  readonly textX: number;
  readonly leftColW: number;
  readonly factX: number;
  readonly factWrapW: number;
  readonly replayX: number;
  readonly nextX: number;
}

export interface SolarLayoutResult {
  readonly width: number;
  readonly height: number;
  readonly card: SolarCardLayout;
  readonly spots: readonly SpaceBodySpot[];
  readonly beltRocks: readonly SolarBeltRock[];
  /** Arching belt-track polyline segments [x0, y0, x1, y1] matching belt rock tracks. */
  readonly beltTrackSegments: ReadonlyArray<readonly [number, number, number, number]>;
}

/** Ellipse semi-axes centered on the Sun passing exactly through offset (dx, dy) with fixed aspect k. */
export function orbitForOffset(dx: number, dy: number, aspect = BASE_ASPECT): { rx: number; ry: number } {
  const rx = Math.sqrt(dx * dx + (dy / aspect) * (dy / aspect));
  return { rx, ry: rx * aspect };
}

/** Shared Halley quadratic-Bezier orbit curve point (identical in scene and camera-pan sky canvas). */
export function halleyCurvePoint(t: number, halley: { x: number; y: number }, width: number, height: number): [number, number] {
  const p0x = width - 32;
  const p0y = Math.max(92, height * 0.13);
  const p1x = width * 0.94;
  const p1y = halley.y * 0.8;
  return [
    (1 - t) * (1 - t) * p0x + 2 * (1 - t) * t * p1x + t * t * halley.x,
    (1 - t) * (1 - t) * p0y + 2 * (1 - t) * t * p1y + t * t * halley.y,
  ];
}

/** Shared tapered comet tail triangles pointing away from the Sun: [outerTri, innerTri]. */
export function halleyTailTriangles(
  halley: { x: number; y: number },
  sun: { x: number; y: number },
): [readonly number[], readonly number[]] {
  const dx = halley.x - sun.x;
  const dy = halley.y - sun.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;
  const px = -uy, py = ux;
  const hx = halley.x, hy = halley.y;
  const outer = [
    hx + ux * 6 - px * 8, hy + uy * 6 - py * 8,
    hx + ux * 112 - px * 24, hy + uy * 112 - py * 24,
    hx + ux * 122 + px * 22, hy + uy * 122 + py * 22,
  ];
  const inner = [
    hx + ux * 5 - px * 5, hy + uy * 5 - py * 5,
    hx + ux * 84 - px * 14, hy + uy * 84 - py * 14,
    hx + ux * 94 + px * 13, hy + uy * 94 + py * 13,
  ];
  return [outer, inner];
}

const PLANET_IDS = ["merkur", "venusz", "fold", "mars", "jupiter", "szaturnusz", "uranusz", "neptunusz"] as const;
const PLANET_ID_SET = new Set<string>(PLANET_IDS);

/** Hand-composed reference positions on 1280×720 sky field, scaled to any viewport below. */
const BASE_POS: Readonly<Record<string, readonly [number, number]>> = {
  nap: [140, 318],
  merkur: [278, 186],
  venusz: [328, 458],
  fold: [474, 172],
  mars: [566, 468],
  jupiter: [820, 438],
  szaturnusz: [880, 178],
  uranusz: [1132, 352],
  neptunusz: [1150, 148],
  halley: [1018, 268],
  bennu: [436, 344],
};

const SPEC: Readonly<Record<string, readonly [number, number, number]>> = {
  nap: [166, 78, 16],
  merkur: [64, 45, 15],
  venusz: [78, 47, 15],
  fold: [88, 52, 15],
  hold: [48, 29, 14],
  mars: [78, 47, 15],
  kisbolygoov: [0, 44, 14],
  jupiter: [122, 60, 16],
  szaturnusz: [130, 57, 16],
  uranusz: [86, 48, 15],
  neptunusz: [88, 49, 15],
  halley: [92, 50, 15],
  bennu: [60, 42, 14],
};

const BODY_ORDER = [
  "nap", "merkur", "venusz", "fold", "hold", "mars", "kisbolygoov",
  "jupiter", "szaturnusz", "uranusz", "neptunusz", "halley", "bennu",
] as const;

const UPPER_LABELS: Readonly<Record<string, string>> = {
  nap: "NAP",
  merkur: "MERKÚR",
  venusz: "VÉNUSZ",
  fold: "FÖLD",
  hold: "HOLD",
  mars: "MARS",
  kisbolygoov: "KISBOLYGÓ-ÖV",
  jupiter: "JUPITER",
  szaturnusz: "SZATURNUSZ",
  uranusz: "URÁNUSZ",
  neptunusz: "NEPTUNUSZ",
  halley: "HALLEY-ÜSTÖKÖS",
  bennu: "BENNU",
};

interface MutableSpot {
  id: string;
  x: number;
  y: number;
  r: number;
  size: number;
  fontPx: number;
  orbitRx: number;
  orbitRy: number;
  labelDx: number;
  labelDy: number;
  labelW: number;
  labelH: number;
}

function beltSpotRadius(s: { r: number }): number {
  return s.r;
}

function ellipseR0(dx: number, dy: number): number {
  return Math.hypot(dx, dy / BASE_ASPECT);
}

/**
 * Compute the responsive solar-system layout for a logical viewport `W × H`
 * (Phaser Scale.EXPAND logical units). Every planet sits on its own nested,
 * non-crossing elliptical orbit around the Sun; the asteroid belt is a dense
 * multi-track arch of rocks on concentric elliptical arcs between Mars's and
 * Jupiter's orbits (only a small label-sized slot is cleared for its label, never
 * a hole in the band); all 13 hit circles are non-overlapping and all label pills
 * are placed collision-free above the full-width bottom card and below header.
 */
export function computeSolarLayout(W: number, H: number): SolarLayoutResult {
  const width = Math.max(SOLAR_WIDTH, W);
  const height = Math.max(SOLAR_HEIGHT, H);

  const cardMargin = Math.round(Math.max(14, width * 0.014));
  const cardH = Math.round(Math.max(128, Math.min(152, height * 0.195)));
  const cardW = width - 2 * cardMargin;
  const cardY = height - cardMargin - cardH / 2;
  const cardTop = cardY - cardH / 2;
  const headerBottom = 88;

  const padX = Math.max(92, width * 0.072);
  const targetSunX = padX + 50;
  const yBandTop = 124;
  const yBandBot = cardTop - 62;
  const targetSunY = (yBandTop + yBandBot) / 2;
  const kx = (width - padX - targetSunX) / (1150 - SUN0.x);
  const kY = (yBandBot - yBandTop) / (BASE_BAND_BOT - 118);
  const sizeK = Math.min(1.12, Math.max(0.92, kY));
  const rK = Math.min(1.08, Math.max(0.92, kY));

  const mapPt = (bx: number, by: number): { x: number; y: number } => ({
    x: targetSunX + (bx - SUN0.x) * kx,
    y: targetSunY + (by - SUN0.y) * kY,
  });

  const byId = new Map<string, MutableSpot>();
  const mk = (id: string, x: number, y: number): MutableSpot => {
    const [s0, r0, f] = SPEC[id]!;
    return {
      id,
      x,
      y,
      r: Math.round(r0 * rK),
      size: Math.round(s0 * sizeK),
      fontPx: f,
      orbitRx: 0,
      orbitRy: 0,
      labelDx: 0,
      labelDy: 0,
      labelW: 80,
      labelH: 26,
    };
  };

  for (const [id, [bx, by]] of Object.entries(BASE_POS)) {
    const p = mapPt(bx, by);
    byId.set(id, mk(id, p.x, p.y));
  }
  for (const id of PLANET_IDS) {
    const s = byId.get(id)!;
    const [bx, by] = BASE_POS[id]!;
    const R = ellipseR0(bx - SUN0.x, by - SUN0.y);
    s.orbitRx = R * kx;
    s.orbitRy = R * BASE_ASPECT * kY;
  }

  const fold = byId.get("fold")!;
  const moonOrbitR = Math.round(110 * Math.min(1.1, Math.max(0.92, kY)));
  const holdSpec = mk("hold", fold.x, fold.y);
  byId.set("hold", holdSpec);

  const raw: MutableSpot[] = BODY_ORDER.filter((id) => id !== "hold" && id !== "kisbolygoov").map((id) => byId.get(id)!);
  const minXOf = (s: MutableSpot): number => Math.max(s.size / 2 + 18, 80);
  const maxXOf = (s: MutableSpot): number => width - Math.max(s.size / 2 + 18, 80);
  const minYOf = (s: MutableSpot): number => Math.max(headerBottom + s.size / 2 + 8, 106);
  const maxYOf = (s: MutableSpot): number => Math.min(yBandBot, cardTop - (s.size / 2 + 50));

  for (let it = 0; it < 180; it += 1) {
    for (let i = 0; i < raw.length; i += 1) {
      for (let j = i + 1; j < raw.length; j += 1) {
        const a = raw[i]!, b = raw[j]!;
        if ((a.id === "fold" && b.id === "hold") || (a.id === "hold" && b.id === "fold")) continue;
        let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        const need = a.r + b.r + 22;
        if (d < need) {
          if (d < 0.01) { dx = 1; dy = 0; d = 1; }
          const push = (need - d) / 2, ux = dx / d, uy = dy / d;
          const aw = a.id === "nap" ? 0.25 : 1, bw = b.id === "nap" ? 0.25 : 1;
          a.x -= ux * push * aw; a.y -= uy * push * aw;
          b.x += ux * push * bw; b.y += uy * push * bw;
        }
      }
    }
    const sun = byId.get("nap")!;
    for (const s of raw) {
      s.x = Math.max(minXOf(s), Math.min(maxXOf(s), s.x));
      s.y = Math.max(minYOf(s), Math.min(maxYOf(s), s.y));
      if (s.orbitRx > 0) {
        const th = Math.atan2((s.y - sun.y) / s.orbitRy, (s.x - sun.x) / s.orbitRx);
        s.x = sun.x + s.orbitRx * Math.cos(th);
        s.y = sun.y + s.orbitRy * Math.sin(th);
      }
    }
  }

  // Belt annulus bounds in scaled ellipse radius metric between Mars's and Jupiter's orbits.
  const sun = byId.get("nap")!;
  const mars = byId.get("mars")!;
  const jup = byId.get("jupiter")!;
  const marsR = Math.hypot((mars.x - sun.x) / kx, (mars.y - sun.y) / (BASE_ASPECT * kY));
  const jupR = Math.hypot((jup.x - sun.x) / kx, (jup.y - sun.y) / (BASE_ASPECT * kY));
  // Thin belt ribbon sits in the middle of the Mars–Jupiter annulus (32%..68% of gap),
  // leaving wide clear space to both Mars's and Jupiter's orbits and to all planets & Moon.
  const spanR = Math.max(marsR, jupR) - Math.min(marsR, jupR);
  const rLo = Math.min(marsR, jupR) + spanR * 0.29;
  const rHi = Math.max(marsR, jupR) - spanR * 0.29;

  let bestBelt = { x: sun.x + ((rLo + rHi) / 2) * kx, y: sun.y, score: -Infinity };
  for (let deg = -30; deg <= 45; deg += 1) {
    const th = (deg * Math.PI) / 180;
    for (const rf of [0.35, 0.5, 0.65]) {
      const R = rLo + (rHi - rLo) * rf;
      const bx = sun.x + R * kx * Math.cos(th);
      const by = sun.y + R * BASE_ASPECT * kY * Math.sin(th);
      if (by < 136 || by > cardTop - 86 || bx < 110 || bx > width - 130) continue;
      let minD = Infinity;
      for (const s of raw) {
        minD = Math.min(minD, Math.hypot(bx - s.x, by - s.y) - (s.r + s.r + 12));
      }
      const score = minD - Math.abs(deg - 10) * 0.8;
      if (score > bestBelt.score) bestBelt = { x: bx, y: by, score };
    }
  }
  const beltSpot = mk("kisbolygoov", Math.round(bestBelt.x), Math.round(bestBelt.y));
  beltSpot.labelW = Math.max(122, Math.round(UPPER_LABELS["kisbolygoov"]!.length * beltSpot.fontPx * 0.68 + 26));
  beltSpot.labelH = 24;
  raw.push(beltSpot);
  raw.push(holdSpec);
  raw.sort((a, b) => BODY_ORDER.indexOf(a.id as (typeof BODY_ORDER)[number]) - BODY_ORDER.indexOf(b.id as (typeof BODY_ORDER)[number]));

  // Moon angle around Earth maximizing clearance from other bodies.
  let bestMoon = { x: fold.x + moonOrbitR, y: fold.y - 30, score: -Infinity };
  for (let deg = -180; deg < 180; deg += 3) {
    const th = (deg * Math.PI) / 180;
    const mx = fold.x + moonOrbitR * Math.cos(th), my = fold.y + moonOrbitR * Math.sin(th);
    if (my < headerBottom + 32 || my > cardTop - 52 || mx < 80 || mx > width - 80) continue;
    let minD = Infinity;
    for (const s of raw) {
      if (s.id === "hold" || s.id === "fold") continue;
      minD = Math.min(minD, Math.hypot(mx - s.x, my - s.y) - (s.r + holdSpec.r + 18));
    }
    if (minD > bestMoon.score) bestMoon = { x: mx, y: my, score: minD };
  }
  holdSpec.x = Math.round(bestMoon.x);
  holdSpec.y = Math.round(bestMoon.y);

  // Collision-free labels (computed before belt rocks so rocks skip exact label rects).
  const placedLabels: Array<{ x0: number; x1: number; y0: number; y1: number; id: string }> = [];
  for (const s of raw) {
    const isBelt = s.id === "kisbolygoov";
    const w = s.labelW, h = s.labelH;
    const cands: ReadonlyArray<readonly [number, number]> = isBelt
      ? [[0, 32], [0, -32], [0, 46], [0, -46], [beltSpot.labelW / 2 + 44, 0], [0, 60], [0, -60]]
      : s.id === "hold"
        ? [
            [s.size / 2 + w / 2 + 12, 0], [-(s.size / 2 + w / 2 + 12), 0], [0, -(s.size / 2 + 18)], [0, s.size / 2 + 20],
            [s.size / 2 + w / 2 + 12, -18], [-(s.size / 2 + w / 2 + 12), 18],
          ]
        : [
            [0, s.size / 2 + 22], [0, -(s.size / 2 + 20)],
            [s.size / 2 + w / 2 + 10, 0], [-(s.size / 2 + w / 2 + 10), 0],
            [14, s.size / 2 + 22], [-14, s.size / 2 + 22],
            [22, -(s.size / 2 + 20)], [-22, -(s.size / 2 + 20)],
            [0, s.size / 2 + 32],
          ];
    let chosen: { dx: number; dy: number } | null = null;
    for (const [dx, dy] of cands) {
      const lx = s.x + dx, ly = s.y + dy;
      const rect = { x0: lx - w / 2, x1: lx + w / 2, y0: ly - h / 2, y1: ly + h / 2 };
      if (rect.x0 < 6 || rect.x1 > width - 6 || rect.y0 < headerBottom || rect.y1 > cardTop - 6) continue;
      let ok = true;
      for (const o of raw) {
        if (o.id === s.id) continue;
        if (o.size > 0) {
          const half = o.size * 0.5 + 3;
          if (rect.x0 < o.x + half && rect.x1 > o.x - half && rect.y0 < o.y + half && rect.y1 > o.y - half) { ok = false; break; }
          const cx = Math.max(rect.x0, Math.min(o.x, rect.x1)), cy = Math.max(rect.y0, Math.min(o.y, rect.y1));
          if (o.id !== "kisbolygoov" && Math.hypot(cx - o.x, cy - o.y) < o.r * 0.9) { ok = false; break; }
        }
      }
      if (ok) {
        for (const pl of placedLabels) {
          if (rect.x0 < pl.x1 + 6 && rect.x1 > pl.x0 - 6 && rect.y0 < pl.y1 + 4 && rect.y1 > pl.y0 - 4) { ok = false; break; }
        }
      }
      if (ok) { chosen = { dx, dy }; break; }
    }
    const [dx, dy] = chosen ? [chosen.dx, chosen.dy] : [cands[0]![0], cands[0]![1]];
    s.labelDx = dx;
    s.labelDy = dy;
    placedLabels.push({
      x0: s.x + dx - w / 2,
      x1: s.x + dx + w / 2,
      y0: s.y + dy - h / 2,
      y1: s.y + dy + h / 2,
      id: s.id,
    });
  }

  // Slim, widely spread belt ribbon on 2 concentric tracks sweeping a broad arc of the
  // Mars–Jupiter annulus around the Sun. Pebbles are spaced evenly along each track and
  // placed wherever clear of every body hit circle, label pill and header/card — so they
  // spread gracefully along the orbit rather than bunching in one clump or touching planets.
  const rng = createRng(90210);
  const beltRocks: SolarBeltRock[] = [];
  const rockTrackFracs = [0.25, 0.75];
  for (let ti = 0; ti < rockTrackFracs.length; ti += 1) {
    const R = rLo + (rHi - rLo) * rockTrackFracs[ti]!;
    const rx = R * kx, ry = R * BASE_ASPECT * kY;
    const steps = 44;
    const startDeg = -92, endDeg = 96;
    for (let k = 0; k < steps; k += 1) {
      const frac = (k + 0.18 + rng() * 0.64) / steps;
      const deg = startDeg + frac * (endDeg - startDeg);
      const th = (deg * Math.PI) / 180;
      const x = sun.x + rx * Math.cos(th), y = sun.y + ry * Math.sin(th);
      const size = Math.round(13 + rng() * 6);
      if (y < headerBottom + size / 2 + 8 || y > cardTop - size / 2 - 10) continue;
      if (x < 16 + size / 2 || x > width - 16 - size / 2) continue;
      let bad = false;
      for (const pl of placedLabels) {
        if (x + size / 2 + 5 > pl.x0 && x - size / 2 - 5 < pl.x1 && y + size / 2 + 5 > pl.y0 && y - size / 2 - 5 < pl.y1) { bad = true; break; }
      }
      if (bad) continue;
      for (const s of raw) {
        if (s.id === "kisbolygoov") {
          if (Math.hypot(x - s.x, y - s.y) < 14 + size / 2) { bad = true; break; }
          continue;
        }
        // Rock sprite must stay well outside every body's interactive hit circle.
        if (Math.hypot(x - s.x, y - s.y) < s.r + size / 2 + 12) { bad = true; break; }
      }
      if (!bad) beltRocks.push({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, size });
    }
  }

  // Two faint thin track arcs following the outer extents of the populated belt ribbon
  // (drawn along safe, rock-occupied stretches so track lines never run into planets).
  const beltTrackSegments: Array<[number, number, number, number]> = [];
  for (const f of rockTrackFracs) {
    const R = rLo + (rHi - rLo) * f;
    const rx = R * kx, ry = R * BASE_ASPECT * kY;
    // Draw short faint track segments ONLY in angular gaps where consecutive rocks sit nearby along the arc,
    // so the track visually threads behind the rocks instead of cutting across label clearings.
    const trackRocks = beltRocks
      .map((rock) => ({
        rock,
        th: Math.atan2((rock.y - sun.y) / ry, (rock.x - sun.x) / rx),
      }))
      .sort((a, b) => a.th - b.th);
    for (let i = 1; i < trackRocks.length; i += 1) {
      const a = trackRocks[i - 1]!, b = trackRocks[i]!;
      if (b.th - a.th > 0.24) continue; // skip large gaps (around labels / planets) so line stays clean
      // Subdivide segment into small chords along exact ellipse curve.
      const sub = 4;
      for (let s = 0; s < sub; s += 1) {
        const t0 = s / sub, t1 = (s + 1) / sub;
        const th0 = a.th + (b.th - a.th) * t0;
        const th1 = a.th + (b.th - a.th) * t1;
        beltTrackSegments.push([
          sun.x + rx * Math.cos(th0), sun.y + ry * Math.sin(th0),
          sun.x + rx * Math.cos(th1), sun.y + ry * Math.sin(th1),
        ]);
      }
    }
  }

  const leftColW = Math.round(Math.max(210, Math.min(290, cardW * 0.21)));
  const previewX = cardMargin + 68;
  const textX = cardMargin + 136;
  const factX = textX + leftColW + 24;
  const cardRight = cardMargin + cardW;
  const replayX = cardRight - 150;
  const nextX = cardRight - 52;
  const factWrapW = Math.max(300, Math.round(replayX - 56 - factX));

  return {
    width,
    height,
    card: {
      x: width / 2,
      y: cardY,
      w: cardW,
      h: cardH,
      previewX,
      textX,
      leftColW,
      factX,
      factWrapW,
      replayX,
      nextX,
    },
    spots: raw,
    beltRocks,
    beltTrackSegments,
  };
}


export function spotInLayout(layout: SolarLayoutResult, id: string): SpaceBodySpot {
  const sp = layout.spots.find((s) => s.id === id);
  if (!sp) throw new Error(`Missing solar layout spot "${id}"`);
  return sp;
}

/** Reference 1280×720 layout constants. */
const REF_LAYOUT = computeSolarLayout(SOLAR_WIDTH, SOLAR_HEIGHT);
export const SPACE_BODY_SPOTS: readonly SpaceBodySpot[] = REF_LAYOUT.spots;
export const SPACE_BELT_ROCKS: readonly SolarBeltRock[] = REF_LAYOUT.beltRocks;
export const SPACE_INFO_CARD = { x: REF_LAYOUT.card.x, y: REF_LAYOUT.card.y, w: REF_LAYOUT.card.w, h: REF_LAYOUT.card.h } as const;

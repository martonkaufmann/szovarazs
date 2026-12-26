/**
 * Pure tracing geometry and tolerance rules shared by the scene and unit tests.
 * Coordinates are in the 360×360 trace-stage data space.
 */

export type TracePoint = readonly [number, number];
export type TraceStroke = readonly TracePoint[];

/** How far ahead along the path (data px) a finger may catch up in one step. */
export const TRACE_FORWARD_ARC = 72;
/** Minimum straight-line finger travel from touch-down before ink may start. */
export const TRACE_MIN_DRAG_TRAVEL = 6;
/** Max endpoint gap (data px) for continuing into the next stroke without lifting. */
export const TRACE_CHAIN_MAX_GAP = 24;
/** Single-point accent dots: capped tap radius so the twin dots never overlap. */
export const TRACE_DOT_START_RADIUS = 25;
/** End-zone tip tolerance only: require ~95%+ of arc traced (small pixel tip allowance). */
export const TRACE_END_GRACE_FRACTION = 0.05;
export const TRACE_END_GRACE_MIN = 6;
export const TRACE_END_GRACE_MAX = 12;
/** Forward-progress epsilon (data px) below which motion counts as stationary. */
const TRACE_ADVANCE_EPSILON = 0.05;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Cumulative arc length (data px) at every sample point. */
export function cumulativeArc(pts: TraceStroke): number[] {
  const cum: number[] = [];
  for (let i = 0; i < pts.length; i += 1) {
    const p = pts[i]!;
    if (i === 0) cum.push(0);
    else {
      const prev = pts[i - 1]!;
      cum.push(cum[i - 1]! + Math.hypot(p[0] - prev[0], p[1] - prev[1]));
    }
  }
  return cum;
}

/** Point on the polyline at a fractional sample index. */
export function pointAtSample(pts: TraceStroke, progress: number): { x: number; y: number } {
  const n = pts.length;
  if (n === 0) return { x: 0, y: 0 };
  if (n === 1) return { x: pts[0]![0], y: pts[0]![1] };
  const s = clamp(progress, 0, n - 1);
  const i = Math.min(n - 2, Math.floor(s));
  const t = s - i;
  const a = pts[i]!;
  const b = pts[i + 1]!;
  return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t };
}

/** Arc length (data px) at a fractional sample index. */
export function sampleArc(cum: readonly number[], progress: number): number {
  if (cum.length === 0) return 0;
  if (cum.length === 1) return cum[0]!;
  const s = clamp(progress, 0, cum.length - 1);
  const i = Math.min(cum.length - 2, Math.floor(s));
  const t = s - i;
  return cum[i]! + (cum[i + 1]! - cum[i]!) * t;
}

/** Generous touch-down circle around a normal stroke's start star. */
export function traceStartRadius(strokeWidth: number): number {
  return Math.max(52, strokeWidth * 1.3);
}

/** Touch-down radius for a particular stroke (single-point dots get a capped zone). */
export function traceStartTouchRadius(strokeWidth: number, singlePoint: boolean): number {
  return singlePoint ? Math.min(traceStartRadius(strokeWidth), TRACE_DOT_START_RADIUS) : traceStartRadius(strokeWidth);
}

/** Half-width of the forgiving finger corridor around the highlighted stroke. */
export function traceCorridorRadius(strokeWidth: number): number {
  return Math.max(32, strokeWidth * 1.2);
}

/** Forgiving end zone that also has a floor for short accent strokes. */
export function traceFinishGrace(totalArc: number, _strokeWidth: number): number {
  return Math.min(TRACE_END_GRACE_MAX, Math.max(TRACE_END_GRACE_MIN, totalArc * TRACE_END_GRACE_FRACTION));
}

/** True once the finger has moved far enough from touch-down (or was already latched). */
export function hasMinDragTravel(
  downX: number,
  downY: number,
  x: number,
  y: number,
  alreadyMoved = false,
): boolean {
  if (alreadyMoved) return true;
  return Math.hypot(x - downX, y - downY) >= TRACE_MIN_DRAG_TRAVEL;
}

export interface TraceProjection {
  /** Distance from the finger to the projected stroke point. */
  dist: number;
  x: number;
  y: number;
  /** Fractional sample index along the stroke (never behind `fromProgress`). */
  sampleIndex: number;
  /** Arc length at the projected point. */
  arc: number;
}

/**
 * Project a finger point onto the forward part of the stroke, bounded by both:
 * - never behind `fromProgress` (no backward progress), and
 * - no further than `maxArcAhead` data px of path ahead of `fromProgress`
 *   (prevents skipping large sections / teleporting around loops).
 */
export function projectForwardOnStroke(
  pts: TraceStroke,
  cum: readonly number[],
  x: number,
  y: number,
  fromProgress: number,
  maxArcAhead: number,
): TraceProjection {
  const n = pts.length;
  const fromArc = sampleArc(cum, fromProgress);
  if (n === 0) return { dist: Number.POSITIVE_INFINITY, x: 0, y: 0, sampleIndex: fromProgress, arc: fromArc };
  if (n === 1) {
    const p = pts[0]!;
    return { dist: Math.hypot(x - p[0], y - p[1]), x: p[0], y: p[1], sampleIndex: 0, arc: 0 };
  }

  const start = pointAtSample(pts, fromProgress);
  let best: TraceProjection = {
    dist: Math.hypot(x - start.x, y - start.y),
    x: start.x,
    y: start.y,
    sampleIndex: fromProgress,
    arc: fromArc,
  };

  const fromSeg = Math.min(n - 2, Math.max(0, Math.floor(fromProgress)));
  const maxArc = fromArc + Math.max(0, maxArcAhead);
  for (let i = fromSeg; i <= n - 2; i += 1) {
    const segStart = cum[i] ?? 0;
    const segEnd = cum[i + 1] ?? segStart;
    if (segStart > maxArc + 1e-9) break;
    const segLen = segEnd - segStart;
    if (segLen <= 0) continue;
    const tMin = Math.max(0, (fromArc - segStart) / segLen);
    const tMax = Math.min(1, (maxArc - segStart) / segLen);
    if (tMax < tMin) continue;

    const a = pts[i]!;
    const b = pts[i + 1]!;
    const vx = b[0] - a[0];
    const vy = b[1] - a[1];
    const len2 = vx * vx + vy * vy;
    const tRaw = len2 > 0 ? ((x - a[0]) * vx + (y - a[1]) * vy) / len2 : 0;
    const t = clamp(tRaw, tMin, tMax);
    const px = a[0] + vx * t;
    const py = a[1] + vy * t;
    const dist = Math.hypot(x - px, y - py);
    if (dist < best.dist) {
      best = { dist, x: px, y: py, sampleIndex: i + t, arc: segStart + t * segLen };
    }
  }
  return best;
}

export interface TraceAdvance {
  sampleIndex: number;
  x: number;
  y: number;
  arc: number;
}

/**
 * Decide whether a finger position advances the given stroke. Returns null when
 * the finger is outside the corridor, stationary/backward, or beyond the
 * bounded forward lookahead. There is deliberately no per-substep `stepLen`
 * cap: finger progress and inked progress can never deadlock.
 */
export function computeTraceAdvance(
  pts: TraceStroke,
  cum: readonly number[],
  x: number,
  y: number,
  fromProgress: number,
  strokeWidth: number,
): TraceAdvance | null {
  const proj = projectForwardOnStroke(pts, cum, x, y, fromProgress, TRACE_FORWARD_ARC);
  if (proj.dist > traceCorridorRadius(strokeWidth)) return null;
  if (proj.arc - sampleArc(cum, fromProgress) <= TRACE_ADVANCE_EPSILON) return null;
  return { sampleIndex: proj.sampleIndex, x: proj.x, y: proj.y, arc: proj.arc };
}

/**
 * True when the finger (still down) can continue straight from the end of the
 * current stroke into the start of the next one — e.g. the two legs of A meet
 * at the apex, V at the bottom, and all three strokes of Z meet at corners.
 */
export function canChainStrokes(
  current: TraceStroke | undefined,
  next: TraceStroke | undefined,
  maxGap = TRACE_CHAIN_MAX_GAP,
): boolean {
  if (!current || !next || current.length === 0 || next.length === 0) return false;
  const end = current[current.length - 1]!;
  const start = next[0]!;
  return Math.hypot(end[0] - start[0], end[1] - start[1]) <= maxGap;
}

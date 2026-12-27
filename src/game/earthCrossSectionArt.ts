/**
 * Shared Canvas2D renderer for the Earth's cutaway cross-section illustration.
 * Used BOTH for the Phaser CanvasTexture in EarthLayersScene and for the camera-dive
 * panorama source so the landing frame is pixel-identical without duplication.
 *
 * Note: crust and upper mechanical zones are drawn thicker than true scale for visibility
 * (core boundaries follow near-real fractions of Earth's radius).
 */
import { EARTH_RING_FRACS, LAYER_HIGHLIGHT_SPAN } from "../logic/earthLayout.ts";
import { EARTH_LAYERS, type EarthLayerId } from "../data/earthLayers.ts";

export const CROSS_TEX_SIZE = 1024;
/** Disk outer radius as fraction of square texture size. */
export const CROSS_DISK_FRAC = 0.45;

function hexCss(n: number): string {
  return `#${n.toString(16).padStart(6, "0")}`;
}

const colorOf = (id: EarthLayerId): number => EARTH_LAYERS.find((l) => l.id === id)!.ringColor;

/** Draw cross-section centered at (cx, cy) with disk radius rPx onto any 2D canvas context. */
export function drawEarthCrossSection(ctx: CanvasRenderingContext2D, cx: number, cy: number, rPx: number): void {
  ctx.save();

  // Warm outer glow halo behind the planet slice.
  const halo = ctx.createRadialGradient(cx, cy, rPx * 0.95, cx, cy, rPx * 1.14);
  halo.addColorStop(0, "rgba(255, 170, 60, 0.34)");
  halo.addColorStop(0.6, "rgba(255, 120, 40, 0.14)");
  halo.addColorStop(1, "rgba(255, 110, 40, 0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, rPx * 1.14, 0, Math.PI * 2);
  ctx.fill();

  const f = EARTH_RING_FRACS;
  // Filled concentric disks from outermost to innermost form exact annular bands.
  const rings: Array<{ radiusFrac: number; color: number }> = [
    { radiusFrac: 1.0, color: colorOf("kereg") },
    { radiusFrac: f.crustInner, color: colorOf("litoszfera") },
    { radiusFrac: f.asthenoOuter, color: colorOf("asztenszfera") },
    { radiusFrac: f.mantleMainOuter, color: colorOf("kopeny") },
    { radiusFrac: f.outerCore, color: colorOf("kulsomag") },
    { radiusFrac: f.innerCore, color: colorOf("belsomag") },
  ];
  for (const ring of rings) {
    ctx.fillStyle = hexCss(ring.color);
    ctx.beginPath();
    ctx.arc(cx, cy, rPx * ring.radiusFrac, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ocean-blue water rim line on crust + green land tint inner edge so crust reads as surface.
  ctx.strokeStyle = "#3F9EE0";
  ctx.lineWidth = Math.max(2, rPx * 0.012);
  ctx.beginPath();
  ctx.arc(cx, cy, rPx * 0.992, -Math.PI * 0.95, -Math.PI * 0.12);
  ctx.stroke();
  ctx.strokeStyle = "#7AD67B";
  ctx.beginPath();
  ctx.arc(cx, cy, rPx * 0.992, -Math.PI * 0.12, Math.PI * 1.05);
  ctx.stroke();

  // Subtle mantle convection curved flow lines inside main mantle ring (decorative, non-text).
  ctx.strokeStyle = "rgba(255, 190, 110, 0.34)";
  ctx.lineWidth = Math.max(1.5, rPx * 0.012);
  ctx.lineCap = "round";
  for (let k = 0; k < 8; k += 1) {
    const a0 = (k / 8) * Math.PI * 2 + 0.2;
    const r1 = rPx * 0.61, r2 = rPx * 0.81;
    ctx.beginPath();
    for (let t = 0; t <= 12; t += 1) {
      const u = t / 12;
      const rr = r1 + (r2 - r1) * u;
      const ang = a0 + Math.sin(u * Math.PI) * 0.34;
      const x = cx + Math.cos(ang) * rr;
      const y = cy + Math.sin(ang) * rr;
      if (t === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Liquid outer core swirling lighter streaks.
  ctx.strokeStyle = "rgba(255, 236, 170, 0.45)";
  ctx.lineWidth = Math.max(1.5, rPx * 0.01);
  for (let k = 0; k < 6; k += 1) {
    const rMid = rPx * (0.28 + (k % 3) * 0.085);
    const a0 = (k / 6) * Math.PI * 2 + 0.4;
    ctx.beginPath();
    ctx.arc(cx, cy, rMid, a0, a0 + 0.7);
    ctx.stroke();
  }

  // Inner core hot highlight spot.
  const coreGlow = ctx.createRadialGradient(cx - rPx * 0.03, cy - rPx * 0.03, 0, cx, cy, rPx * f.innerCore);
  coreGlow.addColorStop(0, "rgba(255, 255, 240, 0.85)");
  coreGlow.addColorStop(1, "rgba(255, 255, 240, 0)");
  ctx.fillStyle = coreGlow;
  ctx.beginPath();
  ctx.arc(cx, cy, rPx * f.innerCore, 0, Math.PI * 2);
  ctx.fill();

  // Crisp Flaticon-like dark lineal outlines around every ring boundary.
  ctx.strokeStyle = "#3D2C20";
  ctx.lineWidth = Math.max(2.5, rPx * 0.016);
  for (const frac of [1.0, f.crustInner, f.asthenoOuter, f.mantleMainOuter, f.outerCore, f.innerCore]) {
    ctx.beginPath();
    ctx.arc(cx, cy, rPx * frac, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

/** Draw mini card preview badge (same rings + gold highlight on selected layer's band). */
export function drawMiniLayerBadge(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rPx: number,
  selectedId: EarthLayerId | null,
): void {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  drawEarthCrossSection(ctx, cx, cy, rPx * 0.94);
  if (!selectedId) return;
  const span = LAYER_HIGHLIGHT_SPAN[selectedId];
  const midR = rPx * (span[0] + span[1]) * 0.5;
  const bandW = Math.max(3, rPx * (span[1] - span[0]));
  ctx.strokeStyle = "rgba(255, 210, 63, 0.85)";
  ctx.lineWidth = bandW;
  ctx.beginPath();
  ctx.arc(cx, cy, midR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "#FFD23F";
  ctx.lineWidth = Math.max(2, rPx * 0.05);
  ctx.beginPath();
  ctx.arc(cx, cy, rPx * span[1], 0, Math.PI * 2);
  ctx.stroke();
  if (span[0] > 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, rPx * span[0], 0, Math.PI * 2);
    ctx.stroke();
  }
}


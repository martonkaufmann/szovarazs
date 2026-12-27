/** Pure responsive layout & ring hit-test geometry for the Earth's layers explorer (EXPAND logical W × H). */
import { EARTH_LAYERS, type EarthLayerId } from "../data/earthLayers.ts";

export const EARTH_WIDTH = 1280;
export const EARTH_HEIGHT = 720;

/**
 * Concentric ring boundary fractions of cross-section outer radius R.
 * Core boundaries are near real scale (inner core radius 1220/6371 ≈ 0.19; outer core radius ≈ 0.545).
 * Crust & upper mechanical zones are exaggerated in thickness for visual clarity (real crust is <1% of R).
 */
export const EARTH_RING_FRACS = {
  innerCore: 0.19,
  outerCore: 0.545,
  mantleMainOuter: 0.88,
  asthenoOuter: 0.93,
  crustInner: 0.975,
} as const;

/** Radial span [innerFrac, outerFrac] highlighted on the cross-section when a layer is selected. */
export const LAYER_HIGHLIGHT_SPAN: Readonly<Record<EarthLayerId, readonly [number, number]>> = {
  kereg: [EARTH_RING_FRACS.crustInner, 1],
  litoszfera: [EARTH_RING_FRACS.asthenoOuter, 1],
  asztenszfera: [EARTH_RING_FRACS.mantleMainOuter, EARTH_RING_FRACS.asthenoOuter],
  kopeny: [EARTH_RING_FRACS.outerCore, EARTH_RING_FRACS.mantleMainOuter],
  kulsomag: [EARTH_RING_FRACS.innerCore, EARTH_RING_FRACS.outerCore],
  belsomag: [0, EARTH_RING_FRACS.innerCore],
};

/** Map radius ratio r/R in [0,1] of a tap on the cross-section to a tappable layer id. */
export function layerAtRadiusRatio(ratio: number): EarthLayerId {
  if (ratio <= EARTH_RING_FRACS.innerCore) return "belsomag";
  if (ratio <= EARTH_RING_FRACS.outerCore) return "kulsomag";
  if (ratio <= EARTH_RING_FRACS.mantleMainOuter) return "kopeny";
  if (ratio <= EARTH_RING_FRACS.asthenoOuter) return "asztenszfera";
  if (ratio <= EARTH_RING_FRACS.crustInner) return "litoszfera";
  return "kereg";
}

export interface EarthLayerButtonLayout {
  readonly id: EarthLayerId;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly swatchX: number;
  readonly textX: number;
  readonly nameY: number;
  readonly depthY: number;
  readonly hotspotR: number;
}

export interface EarthLayoutResult {
  readonly width: number;
  readonly height: number;
  readonly headerBottom: number;
  readonly cardTop: number;
  readonly card: {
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
  };
  readonly globe: { readonly cx: number; readonly cy: number; readonly r: number };
  readonly buttons: readonly EarthLayerButtonLayout[];
}

/** Compute full-viewport responsive layout for Earth's layers explorer. */
export function computeEarthLayout(W: number, H: number): EarthLayoutResult {
  const width = Math.max(EARTH_WIDTH, W);
  const height = Math.max(EARTH_HEIGHT, H);
  const headerBottom = 88;

  const cardMargin = Math.round(Math.max(14, width * 0.014));
  const cardH = Math.round(Math.max(128, Math.min(152, height * 0.195)));
  const cardW = width - 2 * cardMargin;
  const cardY = height - cardMargin - cardH / 2;
  const cardTop = cardY - cardH / 2;

  // Right-side vertical stack of 6 layer selector rows (surface → center).
  const listW = Math.round(Math.min(560, Math.max(420, width * 0.42)));
  const listRight = width - 32;
  const listLeft = listRight - listW;
  const topY = 98;
  const botY = cardTop - 12;
  const totalH = botY - topY;
  const gap = Math.max(6, Math.min(10, totalH * 0.02));
  const bh = (totalH - gap * (EARTH_LAYERS.length - 1)) / EARTH_LAYERS.length;
  const hotspotR = Math.min(30, Math.floor(bh / 2) - 3);

  const buttons: EarthLayerButtonLayout[] = EARTH_LAYERS.map((layer, i) => {
    const y = topY + bh / 2 + i * (bh + gap);
    const x = (listLeft + listRight) / 2;
    return {
      id: layer.id,
      x,
      y,
      w: listW,
      h: bh,
      swatchX: listLeft + 34,
      textX: listLeft + 68,
      nameY: y - Math.round(bh * 0.19),
      depthY: y + Math.round(bh * 0.24),
      hotspotR,
    };
  });

  // Left-center cutaway Earth cross-section fills its area generously without touching list or card.
  const globeAreaLeft = 30;
  const globeAreaRight = listLeft - 26;
  const globeAreaW = globeAreaRight - globeAreaLeft;
  const availTop = headerBottom + 10;
  const availBot = cardTop - 10;
  const availH = availBot - availTop;
  const cx = Math.round(globeAreaLeft + globeAreaW * 0.5);
  const cy = Math.round(availTop + availH * 0.5);
  const r = Math.round(Math.min(availH * 0.49, globeAreaW * 0.46));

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
    headerBottom,
    cardTop,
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
    globe: { cx, cy, r },
    buttons,
  };
}

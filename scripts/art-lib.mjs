// Shared SVG drawing primitives & scene generators for Szóvarázs artwork.
// All art is original, authored as layered SVG in-repo, then rasterized by
// scripts/build-art.mjs (sharp). Style: warm flat storybook shapes, thick
// rounded dark-brown outlines, rosy cheeks, big friendly eyes.

export const OUT = "#4A3728";
export const SW = 8;
export const SKIN = "#F7C9A8";
export const SKIN_2 = "#F2BE97";
export const BLUSH = "#FF8A9B";

export const svg = (w, h, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

const strokeAttrs = (stroke, sw) =>
  stroke === "none" || sw === 0 ? `stroke="none"` : `stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"`;

export function circ(cx, cy, r, fill, stroke = OUT, sw = SW) {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${strokeAttrs(stroke, sw)}/>`;
}

export function ell(cx, cy, rx, ry, fill, stroke = OUT, sw = SW, rot = 0) {
  const t = rot ? ` transform="rotate(${rot} ${cx} ${cy})"` : "";
  return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" ${strokeAttrs(stroke, sw)}${t}/>`;
}

export function rrect(x, y, w, h, r, fill, stroke = OUT, sw = SW) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${strokeAttrs(stroke, sw)}/>`;
}

export function pth(d, fill, stroke = OUT, sw = SW, extra = "") {
  return `<path d="${d}" fill="${fill}" ${strokeAttrs(stroke, sw)} ${extra}/>`;
}

export function ln(x1, y1, x2, y2, stroke = OUT, sw = SW) {
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${strokeAttrs(stroke, sw)}/>`;
}

export function dot(cx, cy, r, fill, opacity = 1) {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="none" opacity="${opacity}"/>`;
}

export function ovalFill(cx, cy, rx, ry, fill, opacity = 1, rot = 0) {
  const t = rot ? ` transform="rotate(${rot} ${cx} ${cy})"` : "";
  return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="none" opacity="${opacity}"${t}/>`;
}

/** Mirror a snippet horizontally around x = 160 (for 320-wide canvases). */
export function flip(kids) {
  return `<g transform="translate(320 0) scale(-1 1)">${kids}</g>`;
}

/** Four-point sparkle star. */
export function star4(cx, cy, r, fill = "#FFE27A", stroke = OUT, sw = 4) {
  const k = r * 0.36;
  return pth(
    `M ${cx} ${cy - r} Q ${cx + k} ${cy - k} ${cx + r} ${cy} Q ${cx + k} ${cy + k} ${cx} ${cy + r} Q ${cx - k} ${cy + k} ${cx - r} ${cy} Q ${cx - k} ${cy - k} ${cx} ${cy - r} Z`,
    fill,
    stroke,
    sw,
  );
}

/** Five-point star. */
export function star5(cx, cy, r, fill = "#FFD23F", stroke = OUT, sw = SW, rot = 0) {
  const pts = [];
  for (let i = 0; i < 10; i += 1) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = ((-90 + i * 36 + rot) * Math.PI) / 180;
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(1)},${(cy + rad * Math.sin(a)).toFixed(1)}`);
  }
  return `<polygon points="${pts.join(" ")}" fill="${fill}" ${strokeAttrs(stroke, sw)}/>`;
}

/** Standard pair of cute eyes (whites + pupils + glints). */
export function eyes(cx, cy, gap, r = 15, pupil = "#3A2A20") {
  const rx = r;
  const ry = r * 1.12;
  const pr = r * 0.52;
  return [
    ell(cx - gap, cy, rx, ry, "#FFFFFF", OUT, 6),
    ell(cx + gap, cy, rx, ry, "#FFFFFF", OUT, 6),
    circ(cx - gap + 1, cy + 2, pr, pupil, "none", 0),
    circ(cx + gap + 1, cy + 2, pr, pupil, "none", 0),
    circ(cx - gap - r * 0.18, cy - r * 0.22, r * 0.19, "#FFFFFF", "none", 0),
    circ(cx + gap - r * 0.18, cy - r * 0.22, r * 0.19, "#FFFFFF", "none", 0),
  ].join("");
}

/** Eyes at arbitrary positions, e.g. frog bumps or snail stalks. */
export function eyesAt(points, r = 15, pupil = "#3A2A20") {
  return points
    .map(([x, y]) => {
      const pr = r * 0.52;
      return [
        ell(x, y, r, r * 1.12, "#FFFFFF", OUT, 6),
        circ(x + 1, y + 2, pr, pupil, "none", 0),
        circ(x - r * 0.18, y - r * 0.22, r * 0.19, "#FFFFFF", "none", 0),
      ].join("");
    })
    .join("");
}

export function bigEye(cx, cy, r, pupil = "#3A2A20") {
  return [
    circ(cx, cy, r, "#FFFFFF", OUT, 6),
    circ(cx + 1, cy + 2, r * 0.52, pupil, "none", 0),
    circ(cx - r * 0.22, cy - r * 0.25, r * 0.2, "#FFFFFF", "none", 0),
  ].join("");
}

export function closedHappyEyes(cx, cy, gap, w = 16) {
  return [
    pth(`M ${cx - gap - w} ${cy} Q ${cx - gap} ${cy - w * 0.9} ${cx - gap + w} ${cy}`, "none", OUT, 7),
    pth(`M ${cx + gap - w} ${cy} Q ${cx + gap} ${cy - w * 0.9} ${cx + gap + w} ${cy}`, "none", OUT, 7),
  ].join("");
}

export function smile(cx, cy, w = 20, depth = 12, stroke = OUT, sw = 7) {
  return pth(`M ${cx - w} ${cy} Q ${cx} ${cy + depth} ${cx + w} ${cy}`, "none", stroke, sw);
}

export function openSmile(cx, cy, w = 20, h = 20, tongue = true) {
  const d = `M ${cx - w} ${cy} Q ${cx} ${cy + h * 0.22} ${cx + w} ${cy} Q ${cx + w * 0.72} ${cy + h} ${cx} ${cy + h} Q ${cx - w * 0.72} ${cy + h} ${cx - w} ${cy} Z`;
  let out = pth(d, "#6B2D2D", OUT, 6);
  if (tongue) out += ovalFill(cx, cy + h * 0.8, w * 0.52, h * 0.26, "#FF8A9B");
  return out;
}

export function cheeks(cx, cy, gap, rx = 16, ry = 10, fill = BLUSH, opacity = 0.55) {
  return ovalFill(cx - gap, cy, rx, ry, fill, opacity) + ovalFill(cx + gap, cy, rx, ry, fill, opacity);
}

export function freckles(cx, cy, gap, r = 3, fill = "#C98A5B") {
  return [dot(cx - gap - 4, cy, r, fill), dot(cx - gap + 4, cy - 2, r, fill), dot(cx + gap - 4, cy - 2, r, fill), dot(cx + gap + 4, cy, r, fill)].join("");
}

/** Layer-bag helper: collects SVG snippets per layer and assembles full SVGs. */
export function bag() {
  const layers = {};
  return {
    add(layer, ...snippets) {
      layers[layer] = (layers[layer] ?? "") + snippets.join("");
      return this;
    },
    build(size = 320) {
      const out = {};
      for (const [name, content] of Object.entries(layers)) {
        if (content) out[name] = svg(size, size, content);
      }
      return out;
    },
  };
}

// ── Gradients / defs ────────────────────────────────────────────────────────

export function linearGradient(id, x1, y1, x2, y2, stops) {
  const s = stops.map(([off, color, op = 1]) => `<stop offset="${off}" stop-color="${color}" stop-opacity="${op}"/>`).join("");
  return `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${s}</linearGradient>`;
}

export function radialGradient(id, cx, cy, r, stops) {
  const s = stops.map(([off, color, op = 1]) => `<stop offset="${off}" stop-color="${color}" stop-opacity="${op}"/>`).join("");
  return `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${s}</radialGradient>`;
}

// ── Scenic backgrounds (1280 x 720) ─────────────────────────────────────────

const W = 1280;
const H = 720;

function hillPath(yBase, amp, phase = 0) {
  const pts = [];
  for (let x = -40; x <= W + 40; x += 80) {
    const y = yBase + Math.sin((x / W) * Math.PI * 2 + phase) * amp + Math.sin((x / 140) + phase * 2) * (amp * 0.3);
    pts.push(`${x.toFixed(0)},${y.toFixed(0)}`);
  }
  return `M -40 ${H + 20} L -40 ${pts[0].split(",")[1]} Q ${W * 0.25} ${yBase - amp} ${W * 0.5} ${yBase} T ${W + 40} ${yBase - amp * 0.2} L ${W + 40} ${H + 20} Z`;
}

/** Simple rounded background building blocks. */
function bgBase(p) {
  const defs = linearGradient("sky", 0, 0, 0, 1, [[0, p.skyTop], [0.62, p.skyBottom], [1, p.ground]]);
  const body = [];
  body.push(`<rect width="${W}" height="${H}" fill="url(#sky)"/>`);
  if (p.sun) body.push(circ(p.sun.x, p.sun.y, 70, p.sun.color, "none", 0), ovalFill(p.sun.x, p.sun.y, 120, 120, p.sun.color, 0.22));
  for (const c of p.clouds ?? []) body.push(cloud(c.x, c.y, c.s, p.cloudColor, p.cloudShade));
  return { defs, body };
}

function cloud(x, y, s, color, shade) {
  return `<g transform="translate(${x} ${y}) scale(${s})" fill="${color}">
    <ellipse cx="0" cy="0" rx="74" ry="30"/>
    <circle cx="-38" cy="-14" r="28"/><circle cx="-4" cy="-30" r="34"/><circle cx="36" cy="-18" r="27"/>
    <ellipse cx="0" cy="8" rx="60" ry="16" fill="${shade}" opacity="0.55"/>
  </g>`;
}

function hills(p, y = 360) {
  return [
    pth(`M 0 ${y + 70} Q 240 ${y - 50} 520 ${y + 30} T 1040 ${y + 10} T 1400 ${y + 40} L 1400 ${H} L 0 ${H} Z`, p.hillFar, "none", 0),
    pth(`M 0 ${y + 150} Q 300 ${y + 40} 640 ${y + 120} T 1300 ${y + 90} L 1300 ${H} L 0 ${H} Z`, p.hillMid, "none", 0),
    pth(`M 0 ${y + 230} Q 320 ${y + 150} 680 ${y + 210} T 1320 ${y + 190} L 1320 ${H} L 0 ${H} Z`, p.ground, "none", 0),
  ].join("");
}

function treeRound(x, y, s, trunk, leaf, leaf2) {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <rect x="-12" y="-70" width="24" height="96" rx="10" fill="${trunk}"/>
    <circle cx="0" cy="-108" r="56" fill="${leaf}"/>
    <circle cx="-42" cy="-84" r="36" fill="${leaf2 ?? leaf}"/>
    <circle cx="42" cy="-84" r="36" fill="${leaf2 ?? leaf}"/>
    <circle cx="-6" cy="-132" r="30" fill="${leaf2 ?? leaf}" opacity="0.75"/>
  </g>`;
}

function treePine(x, y, s, trunk, leaf) {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <rect x="-10" y="-44" width="20" height="64" rx="8" fill="${trunk}"/>
    <path d="M 0 -190 L 58 -72 L -58 -72 Z" fill="${leaf}"/>
    <path d="M 0 -142 L 72 -22 L -72 -22 Z" fill="${leaf}" opacity="0.92"/>
  </g>`;
}

function flower(x, y, s, petal, center = "#FFD23F") {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <line x1="0" y1="0" x2="0" y2="32" stroke="#5FA84A" stroke-width="6" stroke-linecap="round"/>
    <circle cx="0" cy="-4" r="12" fill="${petal}"/><circle cx="-12" cy="-4" r="9" fill="${petal}"/><circle cx="12" cy="-4" r="9" fill="${petal}"/>
    <circle cx="0" cy="-18" r="9" fill="${petal}"/><circle cx="0" cy="-6" r="6" fill="${center}"/>
  </g>`;
}

function grassTufts(points, color, w = 8) {
  return points
    .map(([x, y, s = 1]) => {
      const g = `<g transform="translate(${x} ${y}) scale(${s})"><path d="M 0 0 Q -10 -26 -18 -30" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/><path d="M 0 0 Q 0 -34 4 -40" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/><path d="M 0 0 Q 12 -24 20 -26" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/></g>`;
      return g;
    })
    .join("");
}

function butterfly(x, y, s, color) {
  return `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cx="-10" cy="-4" rx="12" ry="10" fill="${color}"/><ellipse cx="10" cy="-4" rx="12" ry="10" fill="${color}"/><ellipse cx="-8" cy="9" rx="8" ry="7" fill="${color}" opacity="0.8"/><ellipse cx="8" cy="9" rx="8" ry="7" fill="${color}" opacity="0.8"/><rect x="-2" y="-10" width="4" height="24" rx="2" fill="#4A3728"/></g>`;
}

const ISLAND_BG_BUILDERS = {
  // 1. Otthon — warm home garden
  otthon(a) {
    const p = a
      ? { skyTop: "#FFEFD2", skyBottom: "#FFF8E8", ground: "#BFE08A", hillFar: "#D8EBB0", hillMid: "#CBE39A", cloudColor: "#FFFFFF", cloudShade: "#FFE7BF", sun: { x: 1080, y: 120, color: "#FFD66B" } }
      : { skyTop: "#DCE4EE", skyBottom: "#E9EEF5", ground: "#D2DCE6", hillFar: "#C8D3DF", hillMid: "#D0DAE5", cloudColor: "#F1F5F9", cloudShade: "#D5DFEA" };
    const base = bgBase({ ...p, clouds: [{ x: 230, y: 110, s: 1.0 }, { x: 660, y: 80, s: 0.75 }, { x: 900, y: 170, s: 0.6 }] });
    const front = [];
    front.push(hills(p, 372));
    // cozy houses in the distance
    front.push(`<g opacity="0.95">
      <rect x="118" y="300" width="96" height="86" rx="10" fill="${a ? "#FFCBA4" : "#C3CFDC"}"/><path d="M 104 306 L 166 252 L 228 306 Z" fill="${a ? "#E9856E" : "#B2BFCE"}"/><rect x="148" y="334" width="34" height="52" rx="8" fill="${a ? "#B86A4B" : "#A9B6C5"}"/><rect x="126" y="322" width="20" height="20" rx="5" fill="${a ? "#FFF3C4" : "#D6DEE8"}"/>
      <rect x="1112" y="292" width="108" height="96" rx="10" fill="${a ? "#FFD9B8" : "#C6D1DD"}"/><path d="M 1096 300 L 1166 240 L 1236 300 Z" fill="${a ? "#D97762" : "#B4C1CF"}"/><rect x="1150" y="330" width="34" height="58" rx="8" fill="${a ? "#A96446" : "#A9B6C5"}"/><rect x="1124" y="314" width="20" height="20" rx="5" fill="${a ? "#FFF3C4" : "#D6DEE8"}"/>
    </g>`);
    // picket fence snippets at sides
    const fence = a ? "#FFF4DC" : "#D8E0E9";
    for (let x = 20; x < 120; x += 26) front.push(`<rect x="${x}" y="452" width="14" height="54" rx="6" fill="${fence}" opacity="0.9"/>`);
    for (let x = 1180; x < 1280; x += 26) front.push(`<rect x="${x}" y="452" width="14" height="54" rx="6" fill="${fence}" opacity="0.9"/>`);
    front.push(treeRound(64, 456, 0.82, a ? "#B77A4E" : "#B7C3D0", a ? "#8FCF68" : "#C5D0DC", a ? "#A8DE7C" : "#CED8E3"));
    front.push(treeRound(1222, 446, 0.72, a ? "#B77A4E" : "#B7C3D0", a ? "#8FCF68" : "#C5D0DC", a ? "#A8DE7C" : "#CED8E3"));
    front.push(grassTufts([[70, 600, 1.1], [1160, 590, 1], [300, 560, 0.8], [990, 566, 0.8], [520, 610, 0.9], [820, 618, 0.9]], a ? "#9ED36C" : "#C4D0DC"));
    front.push(flower(360, 610, 0.9, a ? "#FF9BB5" : "#C6D0DB"), flower(920, 620, 0.85, a ? "#FFD23F" : "#C6D0DB"), flower(118, 640, 0.8, a ? "#FF8674" : "#C6D0DB"), flower(1140, 640, 0.85, a ? "#B48CE8" : "#C6D0DB"));
    if (a) front.push(butterfly(1090, 500, 0.8, "#FFB3C7"), butterfly(190, 520, 0.65, "#FFE27A"));
    return { defs: base.defs + linearGradient("sky", 0, 0, 0, 1, [[0, p.skyTop], [0.55, p.skyBottom], [1, p.skyBottom]]), body: base.body.join("") + front.join("") };
  },

  // 2. Állatok — fresh forest meadow
  allatok(a) {
    const p = a
      ? { skyTop: "#E7F8D8", skyBottom: "#F5FCEB", ground: "#A9DA77", hillFar: "#C8E9A6", hillMid: "#B8DF8E", cloudColor: "#FFFFFF", cloudShade: "#DDF1C4", sun: { x: 170, y: 120, color: "#FFE27A" } }
      : { skyTop: "#DDE6EF", skyBottom: "#EBF0F6", ground: "#CFDCE0", hillFar: "#C7D3DD", hillMid: "#CFDAE3", cloudColor: "#F1F5F9", cloudShade: "#D4DEE8" };
    const base = bgBase({ ...p, clouds: [{ x: 440, y: 92, s: 0.85 }, { x: 1060, y: 108, s: 0.95 }] });
    const front = [];
    front.push(hills(p, 366));
    // treeline in distance
    const leaf = a ? "#7DC66A" : "#BFCBD7";
    const leaf2 = a ? "#96D67C" : "#C8D3DE";
    const trunk = a ? "#A9714A" : "#B5C1CD";
    for (const [x, s] of [[60, 0.9], [150, 0.7], [1120, 0.85], [1220, 1.0]]) front.push(treePine(x, 442, s * 1.05, trunk, a ? "#6AB55E" : leaf));
    front.push(treeRound(92, 474, 0.9, trunk, leaf, leaf2), treeRound(1190, 468, 0.86, trunk, leaf, leaf2));
    front.push(treeRound(1010, 418, 0.55, trunk, leaf, leaf2), treeRound(250, 420, 0.5, trunk, leaf, leaf2));
    // paw-print stepping stones on the ground
    const stone = a ? "#E6F2C8" : "#DDE5EC";
    for (const [x, y, s] of [[470, 560, 0.8], [640, 590, 0.95], [810, 566, 0.8], [980, 598, 0.85], [330, 600, 0.7], [1120, 610, 0.7]]) {
      front.push(`<g transform="translate(${x} ${y}) scale(${s})" opacity="0.85"><ellipse cx="0" cy="4" rx="26" ry="18" fill="${stone}"/><circle cx="-22" cy="-12" r="8" fill="${stone}"/><circle cx="-8" cy="-20" r="8" fill="${stone}"/><circle cx="8" cy="-20" r="8" fill="${stone}"/><circle cx="22" cy="-12" r="8" fill="${stone}"/></g>`);
    }
    front.push(grassTufts([[90, 620, 1], [1180, 610, 1], [560, 640, 0.8], [860, 644, 0.8]], a ? "#88C95E" : "#C1CED9"));
    front.push(flower(1010, 636, 0.85, a ? "#FFD23F" : "#C4CFDA"), flower(210, 648, 0.8, a ? "#FF9BB5" : "#C4CFDA"));
    front.push(`<ellipse cx="640" cy="664" rx="420" ry="40" fill="${a ? "#C8E89A" : "#D7E0E8"}" opacity="0.5"/>`);
    if (a) front.push(butterfly(760, 140, 0.7, "#FFB3C7"), butterfly(520, 510, 0.6, "#FFE27A"));
    return { defs: base.defs, body: base.body.join("") + front.join("") };
  },

  // 3. Finomságok — peach picnic hills
  finomsagok(a) {
    const p = a
      ? { skyTop: "#FFE6D8", skyBottom: "#FFF6EE", ground: "#C9E69A", hillFar: "#FFD3C2", hillMid: "#FFC1AE", cloudColor: "#FFFFFF", cloudShade: "#FFD9C8", sun: { x: 1080, y: 118, color: "#FFDF8C" } }
      : { skyTop: "#E3E6EF", skyBottom: "#EFF1F6", ground: "#D2DDE1", hillFar: "#CCD4E0", hillMid: "#D2DBE4", cloudColor: "#F4F6FA", cloudShade: "#D9E1EA" };
    const base = bgBase({ ...p, clouds: [{ x: 260, y: 106, s: 0.9 }, { x: 760, y: 86, s: 0.7 }] });
    const front = [];
    front.push(hills(p, 372));
    // gingham picnic blanket bottom corners
    const cloth = a ? "#FFD9DE" : "#D6DFE8";
    const cloth2 = a ? "#FFFFFF" : "#E4EAF1";
    front.push(`<g opacity="0.9"><path d="M 0 608 L 240 632 L 190 720 L 0 720 Z" fill="${cloth}"/><path d="M 1280 610 L 1040 632 L 1090 720 L 1280 720 Z" fill="${cloth}"/></g>`);
    for (let i = 0; i < 4; i += 1) {
      front.push(`<path d="M ${20 + i * 46} 630 L ${14 + i * 46} 720 L ${34 + i * 46} 720 L ${42 + i * 46} 630 Z" fill="${cloth2}" opacity="0.6"/>`);
      front.push(`<path d="M ${1260 - i * 46} 632 L ${1266 - i * 46} 720 L ${1246 - i * 46} 720 L ${1238 - i * 46} 632 Z" fill="${cloth2}" opacity="0.6"/>`);
    }
    // candy-like distant trees
    const trunk = a ? "#C98A5B" : "#B8C4D0";
    for (const [x, y, s, c] of [[70, 452, 0.8, a ? "#FFB3A7" : "#C6D0DB"], [1210, 448, 0.8, a ? "#FFDDA1" : "#C6D0DB"], [1230, 540, 0.45, a ? "#FFC1D8" : "#CDD6E0"]]) {
      front.push(`<g transform="translate(${x} ${y}) scale(${s})"><rect x="-10" y="-40" width="20" height="64" rx="8" fill="${trunk}"/><circle cx="0" cy="-72" r="48" fill="${c}"/><circle cx="-34" cy="-52" r="28" fill="${c}"/><circle cx="34" cy="-52" r="28" fill="${c}"/></g>`);
    }
    front.push(grassTufts([[320, 606, 0.8], [960, 610, 0.8], [420, 648, 0.7], [850, 652, 0.7]], a ? "#A6D676" : "#C2CFDA"));
    front.push(flower(560, 610, 0.8, a ? "#FFD23F" : "#C6D0DB"), flower(720, 606, 0.8, a ? "#FF9BB5" : "#C6D0DB"));
    if (a) front.push(butterfly(920, 240, 0.65, "#FFD9A0"), butterfly(360, 260, 0.55, "#FFB3C7"));
    return { defs: base.defs, body: base.body.join("") + front.join("") };
  },

  // 4. Természet — teal sky, lake, mountains, pines
  termeszet(a) {
    const p = a
      ? { skyTop: "#CFF3EE", skyBottom: "#EFFBF9", ground: "#9AD9B4", hillFar: "#A9DCE0", hillMid: "#8ECFC9", cloudColor: "#FFFFFF", cloudShade: "#D2F0EE", sun: { x: 180, y: 112, color: "#FFE27A" } }
      : { skyTop: "#D9E6EC", skyBottom: "#EAF0F4", ground: "#CFDDE0", hillFar: "#C5D3DD", hillMid: "#CBD8DF", cloudColor: "#F1F5F9", cloudShade: "#D5E0E8" };
    const base = bgBase({ ...p, clouds: [{ x: 520, y: 104, s: 0.85 }, { x: 980, y: 84, s: 0.75 }] });
    const front = [];
    front.push(hills(p, 356));
    // mountains
    const m1 = a ? "#9DC9D8" : "#C3CEDB";
    const m2 = a ? "#B7DCE6" : "#CDD7E2";
    front.push(`<path d="M 840 370 L 1010 170 L 1180 370 Z" fill="${m1}"/><path d="M 1000 182 L 1050 240 L 970 240 Z" fill="#FFFFFF" opacity="${a ? 0.9 : 0.5}"/>`);
    front.push(`<path d="M 690 374 L 820 232 L 950 374 Z" fill="${m2}"/><path d="M 812 242 L 850 288 L 786 288 Z" fill="#FFFFFF" opacity="${a ? 0.9 : 0.5}"/>`);
    // lake ribbon across the ground back
    front.push(`<path d="M 250 430 Q 520 400 820 428 Q 1000 444 1120 426 Q 900 470 600 462 Q 400 456 250 430 Z" fill="${a ? "#8FE0EA" : "#CBD9E3"}" opacity="0.95"/>`);
    front.push(`<path d="M 380 436 Q 560 420 760 438" fill="none" stroke="${a ? "#FFFFFF" : "#E2EAF1"}" stroke-width="7" stroke-linecap="round" opacity="0.7"/>`);
    const trunk = a ? "#A9714A" : "#B5C1CD";
    for (const [x, s] of [[58, 0.92], [122, 0.68], [1200, 0.95], [1148, 0.65], [1060, 0.5]]) front.push(treePine(x, 454, s, trunk, a ? "#5EB78F" : "#BFCDD8"));
    front.push(grassTufts([[80, 620, 1], [1200, 612, 1], [380, 636, 0.8], [840, 640, 0.8], [640, 648, 0.7]], a ? "#6FC79A" : "#BECDD8"));
    front.push(flower(270, 620, 0.85, a ? "#FFFFFF" : "#C6D0DB"), flower(1010, 632, 0.8, a ? "#FFD23F" : "#C6D0DB"));
    if (a) front.push(butterfly(640, 220, 0.55, "#FFFFFF"), butterfly(330, 520, 0.5, "#FFE27A"));
    return { defs: base.defs, body: base.body.join("") + front.join("") };
  },

  // 5. Játékok — bright blue playground sky
  jatekok(a) {
    const p = a
      ? { skyTop: "#DCEBFF", skyBottom: "#F1F7FF", ground: "#A8DC8D", hillFar: "#C4E4B2", hillMid: "#B5DDA0", cloudColor: "#FFFFFF", cloudShade: "#D6E6FB", sun: { x: 1100, y: 116, color: "#FFE27A" } }
      : { skyTop: "#DDE6F0", skyBottom: "#EBF1F7", ground: "#D1DDE2", hillFar: "#C8D4DF", hillMid: "#CFDAE4", cloudColor: "#F2F6FA", cloudShade: "#D5E0EB" };
    const base = bgBase({ ...p, clouds: [{ x: 300, y: 96, s: 0.9 }, { x: 830, y: 106, s: 0.8 }] });
    const front = [];
    front.push(hills(p, 370));
    // kite
    const kiteMain = a ? "#FF8674" : "#C5D0DC";
    const kiteAlt = a ? "#FFD23F" : "#D1D9E3";
    front.push(`<g transform="translate(160 190) rotate(-14)">
      <path d="M 0 -52 L 40 0 L 0 52 L -40 0 Z" fill="${kiteMain}"/>
      <path d="M 0 -52 L 40 0 L 0 0 Z" fill="${kiteAlt}"/><path d="M 0 0 L -40 0 L 0 52 Z" fill="${kiteAlt}"/>
      <path d="M 0 52 Q 14 88 -4 118 Q 8 140 -2 168" fill="none" stroke="${a ? "#FFFFFF" : "#DCE4EC"}" stroke-width="5" stroke-linecap="round"/>
      <path d="M -10 84 L 12 76 L 4 96 Z M -12 128 L 10 120 L 2 142 Z" fill="${kiteAlt}"/>
    </g>`);
    // colorful bunting between poles? tiny flags on the horizon sides
    const flagColors = a ? ["#FF8674", "#FFD23F", "#7BA8FF", "#8CCF62", "#F195CE"] : ["#C5D0DC", "#CDD7E2", "#BAC6D3", "#C8D2DD", "#BFCAD7"];
    for (let i = 0; i < 7; i += 1) {
      const x = 1010 + i * 34;
      const y = 270 + Math.sin(i * 1.2) * 8;
      front.push(`<path d="M ${x} ${y} L ${x + 26} ${y} L ${x + 13} ${y + 30} Z" fill="${flagColors[i % 5]}"/>`);
    }
    front.push(`<path d="M 990 236 Q 1110 280 1250 228" fill="none" stroke="${a ? "#B8A48A" : "#BECAD6"}" stroke-width="5" stroke-linecap="round"/>`);
    // soft hopscotch / blocks decor on ground edges (keep center calm)
    front.push(`<g opacity="0.85"><rect x="66" y="598" width="58" height="58" rx="12" fill="${a ? "#FFD23F" : "#CFD9E4"}"/><rect x="132" y="622" width="46" height="46" rx="10" fill="${a ? "#FF8674" : "#C8D3DE"}"/><rect x="1158" y="606" width="52" height="52" rx="12" fill="${a ? "#7BA8FF" : "#CFD9E4"}"/></g>`);
    front.push(grassTufts([[280, 620, 0.8], [980, 624, 0.8], [620, 644, 0.7]], a ? "#8ACB64" : "#C1CED9"));
    front.push(flower(420, 634, 0.8, a ? "#FF9BB5" : "#C5D0DB"), flower(880, 640, 0.8, a ? "#FFD23F" : "#C5D0DB"));
    return { defs: base.defs, body: base.body.join("") + front.join("") };
  },

  // 6. Ruhák — soft pink boutique meadow with bunting
  ruhak(a) {
    const p = a
      ? { skyTop: "#FBE4F2", skyBottom: "#FFF5FB", ground: "#B9E0AE", hillFar: "#F6D3E8", hillMid: "#EFC2DE", cloudColor: "#FFFFFF", cloudShade: "#F5D5EA", sun: { x: 1080, y: 118, color: "#FFE7A8" } }
      : { skyTop: "#E4E4EF", skyBottom: "#F0EFF6", ground: "#D4DEE2", hillFar: "#D0D0E0", hillMid: "#D5D4E2", cloudColor: "#F5F4FA", cloudShade: "#DDDBE9" };
    const base = bgBase({ ...p, clouds: [{ x: 380, y: 100, s: 0.85 }, { x: 780, y: 82, s: 0.65 }] });
    const front = [];
    front.push(hills(p, 372));
    // bunting garlands across the sky
    const flagColors = a ? ["#E87BB5", "#FFD23F", "#7BA8FF", "#8CCF62", "#FF8674"] : ["#C6CFDC", "#D0D7E2", "#BEC8D5", "#CCD4DF", "#C2CCD8"];
    front.push(`<path d="M 0 70 Q 250 130 520 66" fill="none" stroke="${a ? "#D9A7C4" : "#C3CCD8"}" stroke-width="4"/>`);
    for (let i = 0; i < 9; i += 1) {
      const x = 26 + i * 56;
      const y = 84 + Math.sin((i / 8) * Math.PI) * 34;
      front.push(`<path d="M ${x} ${y} L ${x + 30} ${y} L ${x + 15} ${y + 34} Z" fill="${flagColors[i % 5]}"/>`);
    }
    // cute dressmaker dummies / hanging frames at far edges
    const trunk = a ? "#C98A5B" : "#B8C4D0";
    front.push(treeRound(74, 456, 0.82, trunk, a ? "#F2A8CE" : "#C6D0DC", a ? "#F7C2DF" : "#CED8E3"));
    front.push(treeRound(1212, 450, 0.8, trunk, a ? "#F2A8CE" : "#C6D0DC", a ? "#F7C2DF" : "#CED8E3"));
    // bottom border lace-like scallops
    const scallop = a ? "#FFFFFF" : "#E2E8EF";
    for (let x = 24; x < 1280; x += 96) {
      front.push(`<circle cx="${x}" cy="712" r="40" fill="${scallop}" opacity="0.55"/>`);
    }
    front.push(grassTufts([[220, 626, 0.8], [1040, 620, 0.8], [520, 642, 0.7]], a ? "#8ACB64" : "#C1CED9"));
    front.push(flower(340, 630, 0.85, a ? "#F47CA8" : "#C6D0DB"), flower(940, 636, 0.85, a ? "#B48CE8" : "#C6D0DB"));
    if (a) front.push(butterfly(640, 200, 0.6, "#FFD9A0"));
    return { defs: base.defs, body: base.body.join("") + front.join("") };
  },

  // 7. Afrika — golden savanna with acacia trees
  afrika(a) {
    const p = a
      ? { skyTop: "#FFE2A8", skyBottom: "#FFF3D6", ground: "#D9C06A", hillFar: "#EBD58F", hillMid: "#DEC46F", cloudColor: "#FFF8E8", cloudShade: "#F6D9A6", sun: { x: 1080, y: 118, color: "#FFB74D" } }
      : { skyTop: "#E2E1E3", skyBottom: "#EFEDE8", ground: "#D5D0C8", hillFar: "#D2CECB", hillMid: "#D7D3CE", cloudColor: "#F5F4F2", cloudShade: "#DEDAD5" };
    const base = bgBase({ ...p, clouds: [{ x: 260, y: 96, s: 0.8 }, { x: 700, y: 70, s: 0.6 }] });
    const front = [];
    front.push(hills(p, 372));
    const trunk = a ? "#7B5636" : "#B4B0AC";
    const leaf = a ? "#8DAE4E" : "#C6C4C0";
    const leaf2 = a ? "#A7C15E" : "#D0CECA";
    // flat-topped acacias
    const acacia = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">
      <rect x="-10" y="-96" width="20" height="110" rx="9" fill="${trunk}"/>
      <path d="M -10 -70 L -62 -104 M 10 -74 L 60 -106" fill="none" stroke="${trunk}" stroke-width="12" stroke-linecap="round"/>
      <ellipse cx="0" cy="-122" rx="92" ry="34" fill="${leaf}"/>
      <ellipse cx="-58" cy="-108" rx="44" ry="24" fill="${leaf2}"/>
      <ellipse cx="58" cy="-108" rx="44" ry="24" fill="${leaf2}"/>
    </g>`;
    front.push(acacia(120, 510, 0.86), acacia(1150, 492, 0.82), acacia(980, 440, 0.42));
    // distant flat-topped hill
    front.push(`<path d="M 760 388 Q 900 300 1040 388 Z" fill="${a ? "#E7C77C" : "#D6D0C5"}" opacity="0.7"/>`);
    front.push(grassTufts([[90, 630, 0.9], [1190, 622, 0.9], [360, 600, 0.7], [620, 646, 0.8], [860, 640, 0.8]], a ? "#C6B355" : "#C6C2BB"));
    front.push(flower(300, 640, 0.75, a ? "#FFB74D" : "#CCC8C1"), flower(1040, 646, 0.75, a ? "#FF8A65" : "#CCC8C1"));
    if (a) front.push(butterfly(430, 220, 0.55, "#FFD54F"), butterfly(900, 250, 0.5, "#FFB74D"));
    return { defs: base.defs, body: base.body.join("") + front.join("") };
  },

  // 8. Dél-Amerika — lush Amazon rainforest and far blue peaks
  damerika(a) {
    const p = a
      ? { skyTop: "#CDEFE2", skyBottom: "#EEFBF5", ground: "#7FCB8E", hillFar: "#9DDCB4", hillMid: "#8CD3A4", cloudColor: "#FFFFFF", cloudShade: "#D3F0E2", sun: { x: 170, y: 112, color: "#FFE27A" } }
      : { skyTop: "#D9E5E6", skyBottom: "#EBF0F1", ground: "#CFDCD9", hillFar: "#C6D4D7", hillMid: "#CCD9DB", cloudColor: "#F1F6F6", cloudShade: "#D5E1E3" };
    const base = bgBase({ ...p, clouds: [{ x: 470, y: 92, s: 0.82 }, { x: 1040, y: 112, s: 0.72 }] });
    const front = [];
    front.push(hills(p, 356));
    // blue-green mountains with a thin waterfall
    const m1 = a ? "#8CC9CC" : "#C2CED7";
    const m2 = a ? "#A9DAD9" : "#CCD8DF";
    front.push(`<path d="M 780 372 L 960 158 L 1140 372 Z" fill="${m1}"/>`);
    front.push(`<path d="M 600 376 L 720 232 L 840 376 Z" fill="${m2}"/>`);
    front.push(`<path d="M 930 208 Q 938 292 924 368 L 950 368 Q 956 290 948 208 Z" fill="${a ? "#E7FAFF" : "#DCE6EC"}" opacity="0.9"/>`);
    // big jungle canopies along both sides
    const trunk = a ? "#8B5E3C" : "#B7C3CC";
    const leaf = a ? "#4FA968" : "#C1CFD8";
    const leaf2 = a ? "#6BBF7C" : "#CAD7DF";
    front.push(treeRound(78, 500, 1.0, trunk, leaf, leaf2), treeRound(1214, 492, 0.96, trunk, leaf, leaf2), treeRound(190, 430, 0.46, trunk, leaf, leaf2));
    // tropical broad leaves at the edges
    const bigLeaf = a ? "#3E9860" : "#BCCBD4";
    front.push(`<g opacity="0.9"><ellipse cx="46" cy="592" rx="58" ry="22" transform="rotate(-24 46 592)" fill="${bigLeaf}"/><ellipse cx="1228" cy="600" rx="58" ry="22" transform="rotate(24 1228 600)" fill="${bigLeaf}"/></g>`);
    front.push(grassTufts([[260, 620, 0.9], [1040, 618, 0.9], [480, 646, 0.75], [800, 646, 0.75]], a ? "#6CB878" : "#C1CED6"));
    front.push(flower(330, 640, 0.85, a ? "#FF8FB3" : "#C6D0DA"), flower(960, 642, 0.85, a ? "#FFD23F" : "#C6D0DA"));
    if (a) front.push(butterfly(640, 220, 0.6, "#FFD23F"), butterfly(260, 280, 0.5, "#FF9BB5"));
    return { defs: base.defs, body: base.body.join("") + front.join("") };
  },

  // 9. Ázsia — bamboo grove, misty peaks and soft blossom
  azsia(a) {
    const p = a
      ? { skyTop: "#FFE4EA", skyBottom: "#FFF5F7", ground: "#AFE0B0", hillFar: "#F3C7D5", hillMid: "#E8B7C9", cloudColor: "#FFFFFF", cloudShade: "#F7D8E2", sun: { x: 1080, y: 112, color: "#FFD9A0" } }
      : { skyTop: "#E4E2EA", skyBottom: "#F1EFF4", ground: "#D3DDE0", hillFar: "#D0D0DE", hillMid: "#D6D4E1", cloudColor: "#F5F4FA", cloudShade: "#DEDCE8" };
    const base = bgBase({ ...p, clouds: [{ x: 330, y: 90, s: 0.85 }, { x: 800, y: 78, s: 0.65 }] });
    const front = [];
    // rounded misty peaks
    front.push(`<path d="M 700 366 Q 840 150 980 366 Z" fill="${a ? "#B7D7D2" : "#C8D2DC"}"/>`);
    front.push(`<path d="M 880 368 Q 1030 190 1180 368 Z" fill="${a ? "#A5CCC8" : "#C1CDD8"}"/>`);
    front.push(hills(p, 372));
    // bamboo stalks on both sides
    const stalk = a ? "#7DB86A" : "#B9C7CF";
    const stalk2 = a ? "#94CA7C" : "#C5D1D8";
    const bamboo = (x, baseY, h, c) => {
      const parts = [`<rect x="${x - 6}" y="${baseY - h}" width="12" height="${h}" rx="6" fill="${c}"/>`];
      for (let yy = baseY - h + 34; yy < baseY; yy += 46) {
        parts.push(`<rect x="${x - 8}" y="${yy}" width="16" height="6" rx="3" fill="${a ? "#5E9B52" : "#A9B6C0"}" opacity="0.8"/>`);
      }
      parts.push(`<ellipse cx="${x - 26}" cy="${baseY - h + 20}" rx="26" ry="8" transform="rotate(-28 ${x - 26} ${baseY - h + 20})" fill="${stalk2}"/>`);
      parts.push(`<ellipse cx="${x + 26}" cy="${baseY - h + 48}" rx="26" ry="8" transform="rotate(26 ${x + 26} ${baseY - h + 48})" fill="${stalk2}"/>`);
      return `<g>${parts.join("")}</g>`;
    };
    front.push(bamboo(58, 560, 360, stalk), bamboo(104, 580, 300, stalk2), bamboo(1222, 556, 370, stalk), bamboo(1176, 578, 310, stalk2));
    // blossom tree accents
    const trunk = a ? "#B07A5A" : "#B9C4CD";
    front.push(treeRound(160, 452, 0.55, trunk, a ? "#F7B6CC" : "#CED5DE", a ? "#FAD3E0" : "#D6DCE4"));
    front.push(treeRound(1110, 440, 0.5, trunk, a ? "#F7B6CC" : "#CED5DE", a ? "#FAD3E0" : "#D6DCE4"));
    front.push(grassTufts([[260, 624, 0.85], [1000, 624, 0.85], [540, 644, 0.75], [760, 642, 0.75]], a ? "#82C184" : "#C1CED7"));
    front.push(flower(350, 640, 0.8, a ? "#F48FB1" : "#C5D0DB"), flower(920, 642, 0.8, a ? "#FFD23F" : "#C5D0DB"));
    if (a) front.push(butterfly(640, 190, 0.55, "#FFB3C7"), butterfly(430, 260, 0.5, "#FFFFFF"));
    return { defs: base.defs, body: base.body.join("") + front.join("") };
  },

  // 10. Ausztrália — warm outback, red rocks and eucalyptus
  ausztralia(a) {
    const p = a
      ? { skyTop: "#FFE3CF", skyBottom: "#FFF4E8", ground: "#E8B27B", hillFar: "#F0C6A0", hillMid: "#E9B68C", cloudColor: "#FFFFFF", cloudShade: "#FADBC6", sun: { x: 1080, y: 116, color: "#FFC56B" } }
      : { skyTop: "#E4E1E0", skyBottom: "#F1EDE9", ground: "#D8D0C7", hillFar: "#D5CFC9", hillMid: "#DAD3CC", cloudColor: "#F5F4F3", cloudShade: "#E0DAD5" };
    const base = bgBase({ ...p, clouds: [{ x: 380, y: 100, s: 0.82 }, { x: 820, y: 84, s: 0.62 }] });
    const front = [];
    front.push(hills(p, 370));
    // red rock / Uluru-style outcrop in the distance
    front.push(`<path d="M 820 392 Q 900 280 980 322 Q 1050 300 1130 392 Z" fill="${a ? "#E28A5D" : "#CFC5BF"}"/>`);
    front.push(`<path d="M 840 392 Q 910 312 980 338 Q 1030 326 1100 392 Z" fill="${a ? "#EE9E70" : "#D8CEC8"}" opacity="0.7"/>`);
    // eucalyptus trees with pale trunks and drooping blue-green canopies
    const trunk = a ? "#E8D7C4" : "#C9C3BD";
    const leaf = a ? "#7BB09C" : "#C5D0D3";
    const leaf2 = a ? "#93C2AE" : "#CED8DB";
    const eucalyptus = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">
      <path d="M -8 20 Q -4 -52 -14 -110 Q 0 -96 4 -60 Q 8 -96 22 -126 Q 12 -66 14 20 Z" fill="${trunk}"/>
      <ellipse cx="-34" cy="-120" rx="52" ry="26" transform="rotate(-18 -34 -120)" fill="${leaf}"/>
      <ellipse cx="40" cy="-138" rx="54" ry="26" transform="rotate(16 40 -138)" fill="${leaf2}"/>
      <ellipse cx="4" cy="-158" rx="44" ry="22" fill="${leaf}"/>
    </g>`;
    front.push(eucalyptus(110, 514, 0.86), eucalyptus(1170, 500, 0.82), eucalyptus(240, 432, 0.44));
    front.push(grassTufts([[250, 630, 0.85], [1000, 624, 0.85], [520, 648, 0.75], [780, 646, 0.75]], a ? "#C98F52" : "#C4C0B9"));
    front.push(flower(350, 642, 0.8, a ? "#FF8A65" : "#C9C4BE"), flower(930, 644, 0.8, a ? "#FFD23F" : "#C9C4BE"));
    if (a) front.push(butterfly(600, 210, 0.55, "#FFD23F"), butterfly(900, 220, 0.5, "#FFB3C7"));
    return { defs: base.defs, body: base.body.join("") + front.join("") };
  },
};

export function backgroundSvg(islandId, awake) {
  const scene = ISLAND_BG_BUILDERS[islandId](awake);
  return svg(W, H, `<defs>${scene.defs}</defs>${scene.body}`);
}

export function mapBackgroundSvg() {
  const defs =
    linearGradient("sea", 0, 0, 0, 1, [[0, "#BFEFF2"], [0.55, "#8FDDE8"], [1, "#63C4D8"]]) +
    linearGradient("shore", 0, 0, 0, 1, [[0, "#FFE8B8"], [1, "#FFD58C"]]);
  const body = [];
  body.push(`<rect width="${W}" height="${H}" fill="url(#sea)"/>`);
  // soft sun glow and clouds
  body.push(circ(1110, 112, 74, "#FFE27A", "none", 0), ovalFill(1110, 112, 130, 130, "#FFF6C4", 0.35));
  body.push(cloud(210, 90, 0.9, "#FFFFFF", "#D5F3F5"), cloud(680, 66, 0.65, "#FFFFFF", "#D5F3F5"));
  // wavy sea lines
  for (let i = 0; i < 8; i += 1) {
    const y = 250 + i * 58;
    body.push(`<path d="M ${40 + (i % 2) * 70} ${y} q 36 -16 72 0 t 72 0 t 72 0" fill="none" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round" opacity="0.4"/>`);
  }
  // winding dotted sail path between the 6 islands
  const pts = [[215, 425], [470, 268], [715, 430], [955, 262], [1080, 470], [540, 580]];
  for (let i = 0; i < pts.length - 1; i += 1) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[i + 1];
    const mx = (x1 + x2) / 2 + (y2 - y1) * 0.18;
    const my = (y1 + y2) / 2 - (x2 - x1) * 0.18;
    body.push(`<path d="M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}" fill="none" stroke="#FFFFFF" stroke-width="7" stroke-linecap="round" stroke-dasharray="2 22" opacity="0.85"/>`);
  }
  // sand shores bottom corners
  body.push(`<path d="M 0 640 Q 120 606 260 652 Q 380 692 540 720 L 0 720 Z" fill="url(#shore)"/>`);
  body.push(`<path d="M 1280 650 Q 1160 612 1020 660 Q 910 700 800 720 L 1280 720 Z" fill="url(#shore)"/>`);
  // tiny sailboat
  body.push(`<g transform="translate(1090 300)"><path d="M -34 16 L 34 16 L 22 42 L -22 42 Z" fill="#E9856E"/><rect x="-3" y="-46" width="6" height="62" rx="3" fill="#8B5A2B"/><path d="M 4 -44 Q 42 -18 8 10 Z" fill="#FFFFFF"/><path d="M -4 -32 Q -32 -12 -8 8 Z" fill="#FFD23F"/></g>`);
  // little starfish & shells on shore
  body.push(star5(112, 676, 20, "#FFB199", "none", 0, 12), star5(1180, 678, 18, "#FFD23F", "none", 0, -8));
  // seagulls
  body.push(`<path d="M 520 190 q 18 -16 36 0 q 18 -16 36 0" fill="none" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round"/><path d="M 880 150 q 14 -12 28 0 q 14 -12 28 0" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round"/>`);
  return svg(W, H, `<defs>${defs}</defs>${body.join("")}`);
}

/** Second islands-map page for the four continent animal islands. */
export function continentMapBackgroundSvg() {
  const defs =
    linearGradient("sea", 0, 0, 0, 1, [[0, "#C6F1EE"], [0.55, "#93DDE4"], [1, "#68C5D5"]]) +
    linearGradient("shore", 0, 0, 0, 1, [[0, "#FFE9BE"], [1, "#FFD38A"]]);
  const body = [];
  body.push(`<rect width="${W}" height="${H}" fill="url(#sea)"/>`);
  body.push(circ(170, 108, 68, "#FFE27A", "none", 0), ovalFill(170, 108, 122, 122, "#FFF6C4", 0.35));
  body.push(cloud(520, 88, 0.85, "#FFFFFF", "#D5F3F5"), cloud(980, 66, 0.68, "#FFFFFF", "#D5F3F5"));
  for (let i = 0; i < 8; i += 1) {
    const y = 250 + i * 58;
    body.push(`<path d="M ${40 + (i % 2) * 70} ${y} q 36 -16 72 0 t 72 0 t 72 0" fill="none" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round" opacity="0.4"/>`);
  }
  // Dotted route through the four continent islands (Afrika → Dél-Amerika → Ázsia → Ausztrália).
  const pts = [[245, 410], [510, 265], [770, 420], [1035, 275]];
  for (let i = 0; i < pts.length - 1; i += 1) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[i + 1];
    const mx = (x1 + x2) / 2 + (y2 - y1) * 0.18;
    const my = (y1 + y2) / 2 - (x2 - x1) * 0.18;
    body.push(`<path d="M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}" fill="none" stroke="#FFFFFF" stroke-width="7" stroke-linecap="round" stroke-dasharray="2 22" opacity="0.85"/>`);
  }
  body.push(`<path d="M 0 640 Q 120 606 260 652 Q 380 692 540 720 L 0 720 Z" fill="url(#shore)"/>`);
  body.push(`<path d="M 1280 650 Q 1160 612 1020 660 Q 910 700 800 720 L 1280 720 Z" fill="url(#shore)"/>`);
  body.push(`<g transform="translate(1160 470)"><path d="M -34 16 L 34 16 L 22 42 L -22 42 Z" fill="#E9856E"/><rect x="-3" y="-46" width="6" height="62" rx="3" fill="#8B5A2B"/><path d="M 4 -44 Q 42 -18 8 10 Z" fill="#FFFFFF"/><path d="M -4 -32 Q -32 -12 -8 8 Z" fill="#FFD23F"/></g>`);
  body.push(star5(112, 676, 20, "#FFB199", "none", 0, 12), star5(1180, 678, 18, "#FFD23F", "none", 0, -8));
  body.push(`<path d="M 420 190 q 18 -16 36 0 q 18 -16 36 0" fill="none" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round"/><path d="M 820 150 q 14 -12 28 0 q 14 -12 28 0" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round"/>`);
  return svg(W, H, `<defs>${defs}</defs>${body.join("")}`);
}

export function titleBackgroundSvg() {
  const defs = linearGradient("sky", 0, 0, 0, 1, [[0, "#FFF2DC"], [0.55, "#FFE3D0"], [1, "#FFD2C2"]]);
  const body = [];
  body.push(`<rect width="${W}" height="${H}" fill="url(#sky)"/>`);
  body.push(circ(640, 330, 250, "#FFF8E7", "none", 0), ovalFill(640, 330, 360, 360, "#FFF8E7", 0.55));
  // stars twinkling around the center
  for (const [x, y, r, c] of [[180, 150, 18, "#FFD23F"], [300, 360, 11, "#FFFFFF"], [1020, 170, 16, "#FFD23F"], [1110, 380, 12, "#FFFFFF"], [470, 130, 9, "#FFFFFF"], [850, 120, 12, "#FFE27A"], [150, 470, 13, "#FFFFFF"], [1150, 520, 10, "#FFE27A"], [980, 470, 8, "#FFFFFF"]]) {
    body.push(star4(x, y, r, c, "none", 0));
  }
  // rolling foreground hills
  body.push(`<path d="M 0 610 Q 240 520 520 590 T 1040 570 T 1320 600 L 1320 720 L 0 720 Z" fill="#FFC7A8"/>`);
  body.push(`<path d="M 0 654 Q 300 592 640 646 T 1320 640 L 1320 720 L 0 720 Z" fill="#F9B396"/>`);
  body.push(grassTufts([[120, 660, 1.2], [1160, 656, 1.2], [340, 678, 0.9], [950, 676, 0.9]], "#F29C80"));
  body.push(flower(200, 674, 0.95, "#FFE27A"), flower(1084, 672, 0.95, "#FF9BB5"), flower(410, 692, 0.8, "#FFFFFF"), flower(880, 692, 0.8, "#B48CE8"));
  return svg(W, H, `<defs>${defs}</defs>${body.join("")}`);
}

// ── Magic pod, mascot Szikra, patches, FX ───────────────────────────────────

/**
 * Shared original "die-cut glossy sticker" SVG filter set (sticker-style
 * makeover): white die-cut outline, soft drop shadow, vivid saturation and a
 * soft specular sheen. All IDs are file-local because every asset is its own SVG.
 */
export function stickerFilterDefs() {
  return `<defs>
    <filter id="stickerOutline" x="-22%" y="-22%" width="144%" height="150%" color-interpolation-filters="sRGB">
      <feMorphology in="SourceAlpha" operator="dilate" radius="6" result="dil"/>
      <feGaussianBlur in="dil" stdDeviation="0.9" result="dilSoft"/>
      <feFlood flood-color="#FFFFFF" result="white"/>
      <feComposite in="white" in2="dilSoft" operator="in" result="border"/>
      <feGaussianBlur in="dil" stdDeviation="4" result="shBlur"/>
      <feOffset in="shBlur" dx="0" dy="5" result="shOff"/>
      <feColorMatrix in="shOff" type="matrix" values="0 0 0 0 0.24  0 0 0 0 0.16  0 0 0 0 0.13  0 0 0 0.34 0" result="shadow"/>
      <feColorMatrix in="SourceGraphic" type="saturate" values="1.2" result="vivid"/>
      <feMerge>
        <feMergeNode in="shadow"/>
        <feMergeNode in="border"/>
        <feMergeNode in="vivid"/>
      </feMerge>
    </filter>
    <filter id="stickerShine" x="-12%" y="-12%" width="124%" height="128%" color-interpolation-filters="sRGB">
      <feGaussianBlur in="SourceAlpha" stdDeviation="2.4" result="blur"/>
      <feSpecularLighting in="blur" surfaceScale="5" specularConstant="1.05" specularExponent="22" lighting-color="#FFFFFF" result="spec">
        <fePointLight x="92" y="42" z="210"/>
      </feSpecularLighting>
      <feComposite in="spec" in2="SourceAlpha" operator="in" result="specClip"/>
      <feMerge>
        <feMergeNode in="SourceGraphic"/>
        <feMergeNode in="specClip"/>
      </feMerge>
    </filter>
    <filter id="stickerShadowOnly" x="-25%" y="-25%" width="150%" height="160%" color-interpolation-filters="sRGB">
      <feGaussianBlur in="SourceAlpha" stdDeviation="3" result="blur"/>
      <feOffset in="blur" dx="0" dy="4" result="off"/>
      <feColorMatrix in="off" type="matrix" values="0 0 0 0 0.24  0 0 0 0 0.16  0 0 0 0 0.13  0 0 0 0.34 0" result="shadow"/>
      <feMerge>
        <feMergeNode in="shadow"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>
    <linearGradient id="stickerGloss" x1="0.1" y1="0" x2="0.9" y2="1">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.34"/>
      <stop offset="0.4" stop-color="#FFFFFF" stop-opacity="0.05"/>
      <stop offset="0.62" stop-color="#FFFFFF" stop-opacity="0"/>
      <stop offset="1" stop-color="#2B1D16" stop-opacity="0.12"/>
    </linearGradient>
  </defs>`;
}

/** Wrap one rasterized object layer in the sticker treatment (body/extra get die-cut border). */
export function dressObjectLayerSvg(fullSvg, layer) {
  if (layer !== "body" && layer !== "extra") return fullSvg;
  const inner = fullSvg.replace(/^<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
  return svg(320, 320, `${stickerFilterDefs()}<g filter="url(#stickerOutline)"><g filter="url(#stickerShine)">${inner}</g></g>`);
}

export function podLayers() {
  const b = bag();
  const defs =
    radialGradient("podGlow", "0.5", "0.5", "0.5", [[0, "#FFE27A", 0.6], [0.65, "#C9B6FF", 0.25], [1, "#C9B6FF", 0]]) +
    linearGradient("podFill", 0, 0, 1, 1, [[0, "#A48CF0"], [0.5, "#8C7BE8"], [1, "#6FC7E8"]]);
  // b.body content must be wrapped in defs + groups; author writes SVG directly
  const content = `<defs>${defs}</defs>
    <circle cx="160" cy="166" r="142" fill="url(#podGlow)"/>
    ${pth("M 160 44 Q 232 80 242 172 Q 248 254 160 282 Q 72 254 78 172 Q 88 80 160 44 Z", "url(#podFill)")}
    ${pth("M 160 58 Q 214 92 222 166", "none", "#FFFFFF", 10, 'opacity="0.35"')}
    ${pth("M 102 208 Q 160 236 220 204", "none", "#5E4DB8", 10, 'opacity="0.45"')}
    ${pth("M 108 158 Q 128 126 160 122 Q 192 126 212 158", "none", "#FFE27A", 8, 'opacity="0.85"')}
    ${star4(160, 166, 34, "#FFE27A", OUT, 6)}
    ${star4(114, 130, 15, "#FFFFFF", "none", 0)}
    ${star4(214, 206, 13, "#FFE27A", "none", 0)}
    ${circ(204, 132, 9, "#FFE27A", "none", 0)}
    ${circ(116, 212, 8, "#9CE8F2", "none", 0)}
    ${pth("M 84 258 Q 52 276 46 246 Q 60 238 72 250 Q 78 232 96 238", "none", "#B98CF0", 10, 'opacity="0.9"')}
    ${pth("M 236 258 Q 270 278 276 246 Q 262 238 250 250 Q 244 232 226 238", "none", "#B98CF0", 10, 'opacity="0.9"')}
  `;
  // return raw content via special key handled by build-art (no extra svg wrapper)
  void b;
  return content;
}

export function patchSvg(color) {
  const defs = radialGradient("gp", "0.5", "0.5", "0.5", [[0, color, 0.55], [0.55, color, 0.28], [1, color, 0]]);
  return svg(256, 256, `<defs>${defs}</defs><circle cx="128" cy="128" r="124" fill="url(#gp)"/><circle cx="128" cy="128" r="76" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-dasharray="4 16" stroke-linecap="round" opacity="0.7"/>${star4(52, 70, 12, "#FFFFFF", "none", 0)}${star4(206, 92, 9, "#FFE27A", "none", 0)}${star4(198, 192, 11, "#FFFFFF", "none", 0)}`);
}

export function starFx() {
  return {
    "star4.svg": svg(64, 64, star4(32, 32, 28, "#FFE27A", OUT, 4)),
    "star5.svg": svg(64, 64, star5(32, 32, 28, "#FFD23F", OUT, 4)),
    "dot.svg": svg(48, 48, circ(24, 24, 18, "#FFFFFF", "none", 0)),
    "sparkle.svg": svg(48, 48, star4(24, 24, 22, "#FFFFFF", "none", 0)),
    "z.svg": svg(96, 96, `<text x="48" y="70" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="68" fill="#FFFFFF" stroke="#8FA6C4" stroke-width="4">Z</text>`),
  };
}

// ── Icons (160 x 160) ───────────────────────────────────────────────────────

function iconCircle(bg, ring = "#FFFFFF") {
  return circ(80, 80, 66, bg) + circ(80, 80, 54, ring, "none", 0);
}

/** Original glossy die-cut sticker badge treatment for every UI / island icon. */
function stickerIconSvg(body) {
  return svg(
    160,
    160,
    `${stickerFilterDefs()}
    <clipPath id="stickerBadgeClip"><circle cx="80" cy="80" r="54"/></clipPath>
    <circle cx="80" cy="81" r="75" fill="#FFFFFF" stroke="${OUT}" stroke-width="4" filter="url(#stickerShadowOnly)"/>
    ${body}
    <circle cx="80" cy="80" r="54" fill="url(#stickerGloss)" clip-path="url(#stickerBadgeClip)"/>
    <circle cx="80" cy="80" r="55.5" fill="none" stroke="#FFFFFF" stroke-width="3.5" opacity="0.9"/>
    <circle cx="62" cy="52" r="3.2" fill="#FFFFFF" opacity="0.9"/>
    <circle cx="108" cy="43" r="2.2" fill="#FFFFFF" opacity="0.7"/>
    <ellipse cx="57" cy="63" rx="12" ry="6" fill="#FFFFFF" opacity="0.45" transform="rotate(-38 57 63)"/>`,
  );
}

export function iconSvg(name) {
  let body = "";
  switch (name) {
    case "varazsszo": {
      body = iconCircle("#FF8C7A");
      // magic wand with star tip + sparkles
      body += pth("M 54 116 L 98 62", "none", OUT, 20) + pth("M 54 116 L 98 62", "none", "#C98A5B", 10);
      body += star5(104, 56, 30, "#FFE27A", OUT, 6);
      body += star4(48, 62, 12, "#FFFFFF", OUT, 4) + star4(118, 108, 11, "#FFF3A8", OUT, 4) + star4(72, 44, 9, "#FFFFFF", "none", 0);
      break;
    }
    case "island_game": {
      body = iconCircle("#FFB454");
      // two letter tiles + sparkles: one unified game that includes tracing and ordering
      body += rrect(74, 72, 60, 58, 12, "#63C4D8", OUT, 6);
      body += pth("M 90 116 L 90 86", "none", "#FFF7E8", 8);
      body += pth("M 90 94 Q 116 86 118 102 Q 118 117 90 112", "none", "#FFF7E8", 7);
      body += rrect(28, 58, 58, 58, 12, "#FFF7E8", OUT, 6);
      body += pth("M 43 106 L 57 70 L 71 106", "none", OUT, 8);
      body += pth("M 48 94 L 66 94", "none", OUT, 7);
      body += star4(124, 48, 13, "#FFE27A", OUT, 4);
      body += star4(44, 132, 10, "#FFFFFF", OUT, 4);
      break;
    }
    case "melyik": {
      body = iconCircle("#6FA4F2");
      // speaker + sound waves
      body += pth("M 42 68 L 60 68 L 82 48 L 82 112 L 60 92 L 42 92 Z", "#FFF7E8", OUT, 6);
      body += pth("M 94 64 Q 108 80 94 96", "none", "#FFF7E8", 8) + pth("M 106 52 Q 130 80 106 108", "none", "#FFF7E8", 8);
      body += star4(124, 46, 10, "#FFE27A", OUT, 4);
      break;
    }
    case "kincskereso": {
      body = iconCircle("#6CC48A");
      // magnifier with star inside
      body += ln(94, 96, 122, 124, OUT, 22) + ln(94, 96, 122, 124, "#C98A5B", 12);
      body += circ(74, 72, 34, "#E8FAFF", OUT, 8);
      body += star5(74, 72, 18, "#FFD23F", OUT, 4);
      body += star4(126, 48, 11, "#FFFFFF", OUT, 4);
      break;
    }
    case "album": {
      body = iconCircle("#B48CE8");
      // open storybook with star
      body += pth("M 36 54 Q 60 44 80 56 Q 100 44 124 54 L 124 110 Q 100 100 80 112 Q 60 100 36 110 Z", "#FFF7E8", OUT, 7);
      body += pth("M 80 56 L 80 112", "none", OUT, 6);
      body += star5(80, 82, 17, "#FFD23F", OUT, 4);
      body += pth("M 48 70 Q 60 66 70 72", "none", "#D9C7B8", 5) + pth("M 90 72 Q 100 66 112 70", "none", "#D9C7B8", 5);
      break;
    }
    case "speaker": {
      body = circ(80, 80, 62, "#FFF4D6") + circ(80, 80, 52, "#FFE27A", "none", 0);
      body += pth("M 56 68 L 70 68 L 90 50 L 90 110 L 70 92 L 56 92 Z", "#FF8C7A", OUT, 6);
      body += pth("M 100 64 Q 114 80 100 96", "none", OUT, 7) + pth("M 110 52 Q 134 80 110 108", "none", OUT, 7);
      break;
    }
    case "back_map": {
      body = iconCircle("#63C4D8");
      // little island with palm + curved back arrow? use curved arrow
      body += pth("M 104 52 Q 62 56 56 86 Q 52 108 78 112 L 84 94", "none", OUT, 22);
      body += pth("M 104 52 Q 62 56 56 86 Q 52 108 78 112 L 84 94", "none", "#FFF7E8", 11);
      body += pth("M 84 78 L 112 50 L 116 92 Z", "#FFF7E8", OUT, 6);
      break;
    }
    case "play_again": {
      body = iconCircle("#6CC48A");
      body += pth("M 66 50 L 114 80 L 66 110 Z", "#FFF7E8", OUT, 8);
      body += star4(118, 46, 11, "#FFE27A", OUT, 4);
      break;
    }
    case "home": {
      body = iconCircle("#63C4D8");
      body += pth("M 80 42 L 124 78 L 114 78 L 114 116 L 46 116 L 46 78 L 36 78 Z", "#FFF7E8", OUT, 7);
      body += rrect(70, 86, 20, 30, 6, "#FFD23F", OUT, 6);
      break;
    }
    case "adult": {
      body = circ(80, 80, 62, "#FFF4E4", OUT, 6) + circ(80, 80, 52, "#E8DED0", "none", 0);
      // sliders icon
      body += ln(52, 62, 108, 62, OUT, 8) + ln(52, 82, 108, 82, OUT, 8) + ln(52, 102, 108, 102, OUT, 8);
      body += circ(68, 62, 9, "#FF8C7A", OUT, 5) + circ(94, 82, 9, "#6FA4F2", OUT, 5) + circ(72, 102, 9, "#6CC48A", OUT, 5);
      break;
    }
    case "install": {
      body = iconCircle("#FFB454");
      body += pth("M 80 44 L 80 98", "none", OUT, 20) + pth("M 80 44 L 80 98", "none", "#FFF7E8", 10);
      body += pth("M 58 78 L 80 102 L 102 78", "none", OUT, 20) + pth("M 58 78 L 80 102 L 102 78", "none", "#FFF7E8", 10);
      body += rrect(46, 108, 68, 16, 8, "#FFF7E8", OUT, 6);
      break;
    }
    case "locked_island": {
      body = iconCircle("#CBD6E2");
      body += circ(64, 88, 24, "#F4F7FA", OUT, 7) + circ(96, 90, 22, "#F4F7FA", OUT, 7) + ell(80, 96, 28, 18, "#F4F7FA", OUT, 0);
      body += rrect(66, 88, 28, 24, 8, "#FFD23F", OUT, 5) + pth("M 72 88 Q 72 72 80 72 Q 88 72 88 88", "none", OUT, 6) + circ(80, 99, 4, OUT, "none", 0);
      break;
    }
    case "refresh": {
      body = iconCircle("#6FA4F2");
      body += pth("M 108 66 Q 92 46 68 52 Q 44 60 44 82", "none", OUT, 20);
      body += pth("M 108 66 Q 92 46 68 52 Q 44 60 44 82", "none", "#FFF7E8", 10);
      body += pth("M 88 42 L 112 64 L 86 74 Z", "#FFF7E8", OUT, 6);
      body += pth("M 52 96 Q 68 116 92 110 Q 116 102 116 80", "none", OUT, 20);
      body += pth("M 52 96 Q 68 116 92 110 Q 116 102 116 80", "none", "#FFF7E8", 10);
      body += pth("M 72 120 L 48 98 L 74 88 Z", "#FFF7E8", OUT, 6);
      break;
    }
    default: {
      body = iconCircle("#FFD23F") + star5(80, 80, 34, "#FFFFFF", OUT, 6);
    }
  }
  return stickerIconSvg(body);
}

export function islandIconSvg(icon) {
  const map = {
    house: { bg: "#FFB454", draw: pth("M 78 62 L 118 94 L 110 94 L 110 122 L 50 122 L 50 94 L 42 94 Z", "#FFF7E8", OUT, 7) + rrect(70, 96, 20, 26, 5, "#FF8C7A", OUT, 5) },
    paw: {
      bg: "#8CCF62",
      draw:
        ell(80, 98, 28, 24, "#FFF7E8", OUT, 7) +
        circ(50, 72, 13, "#FFF7E8", OUT, 6) + circ(68, 56, 13, "#FFF7E8", OUT, 6) + circ(92, 56, 13, "#FFF7E8", OUT, 6) + circ(110, 72, 13, "#FFF7E8", OUT, 6),
    },
    apple: {
      bg: "#FF8674",
      draw:
        pth("M 80 58 Q 58 46 48 66 Q 38 88 52 112 Q 64 128 80 124 Q 96 128 108 112 Q 122 88 112 66 Q 102 46 80 58 Z", "#FFF7E8", OUT, 7) +
        pth("M 80 58 Q 78 44 90 38", "none", OUT, 7) + pth("M 86 48 Q 100 34 114 44 Q 102 58 86 48 Z", "#8CCF62", OUT, 5),
    },
    tree: {
      bg: "#5FC8BC",
      draw:
        rrect(74, 86, 12, 36, 5, "#B77A4E", OUT, 5) +
        circ(80, 72, 32, "#FFF7E8", OUT, 7) + circ(56, 86, 20, "#FFF7E8", OUT, 6) + circ(104, 86, 20, "#FFF7E8", OUT, 6),
    },
    ball: {
      bg: "#7BA8FF",
      draw: circ(80, 80, 38, "#FFF7E8", OUT, 7) + pth("M 80 42 Q 62 80 80 118 Q 98 80 80 42 Z", "#FF8C7A", OUT, 5) + pth("M 46 64 Q 66 84 46 98 M 114 64 Q 94 84 114 98", "none", OUT, 5),
    },
    shirt: {
      bg: "#F195CE",
      draw:
        pth("M 58 56 L 72 44 Q 80 56 88 44 L 102 56 L 124 74 L 110 90 L 104 82 L 104 120 L 56 120 L 56 82 L 50 90 L 36 74 Z", "#FFF7E8", OUT, 7) +
        star5(80, 90, 14, "#FFD23F", OUT, 4),
    },
    lion: {
      bg: "#F2A93B",
      draw:
        circ(80, 82, 40, "#FFF7E8", OUT, 7) +
        circ(50, 56, 15, "#FFF7E8", OUT, 6) + circ(110, 56, 15, "#FFF7E8", OUT, 6) +
        circ(66, 78, 5, OUT, "none", 0) + circ(94, 78, 5, OUT, "none", 0) +
        ell(80, 98, 14, 10, "#FFD9A0", OUT, 4) + pth("M 80 98 L 80 106 M 70 108 Q 80 116 90 108", "none", OUT, 5),
    },
    parrot: {
      bg: "#46B886",
      draw:
        ell(80, 88, 30, 36, "#FFF7E8", OUT, 7) +
        ell(66, 88, 15, 24, "#FFD23F", OUT, 5) +
        circ(92, 64, 22, "#FFF7E8", OUT, 7) +
        pth("M 108 62 L 126 74 L 106 76 Z", "#FF8C7A", OUT, 5) +
        circ(96, 58, 4, OUT, "none", 0) +
        pth("M 74 120 Q 70 140 60 144 Q 82 144 90 120 Z", "#FFD23F", OUT, 5),
    },
    panda: {
      bg: "#E8758A",
      draw:
        circ(80, 84, 40, "#FFF7E8", OUT, 7) +
        circ(48, 54, 14, OUT, "none", 0) + circ(112, 54, 14, OUT, "none", 0) +
        ell(64, 80, 11, 14, OUT, "none", 0) + ell(96, 80, 11, 14, OUT, "none", 0) +
        circ(64, 80, 4, "#FFF7E8", "none", 0) + circ(96, 80, 4, "#FFF7E8", "none", 0) +
        ell(80, 100, 9, 7, OUT, "none", 0),
    },
    koala: {
      bg: "#E9884F",
      draw:
        circ(80, 86, 36, "#FFF7E8", OUT, 7) +
        circ(46, 58, 18, "#FFF7E8", OUT, 6) + circ(114, 58, 18, "#FFF7E8", OUT, 6) +
        circ(46, 58, 9, "#D9C7B8", "none", 0) + circ(114, 58, 9, "#D9C7B8", "none", 0) +
        circ(68, 82, 4, OUT, "none", 0) + circ(92, 82, 4, OUT, "none", 0) +
        ell(80, 96, 12, 15, OUT, "none", 0),
    },
  };
  const item = map[icon];
  return stickerIconSvg(circ(80, 80, 66, item.bg) + circ(80, 80, 54, "#FFFFFF", "none", 0) + item.draw);
}

export function appIconSvg(maskable = false) {
  const pad = maskable ? 0.78 : 0.9;
  const defs = radialGradient("bg", "0.5", "0.42", "0.75", [[0, "#FFE8B8"], [0.6, "#FFB48F"], [1, "#FF8C7A"]]) +
    radialGradient("appHalo", "0.5", "0.5", "0.55", [[0, "#FFFFFF", 0.72], [0.68, "#FFF7E8", 0.28], [1, "#FFF7E8", 0]]);
  const inner = `<defs>${defs}${stickerFilterDefs()}</defs>
    <rect width="512" height="512" fill="${maskable ? "#FF9E86" : "url(#bg)"}"/>
    ${maskable ? `<circle cx="256" cy="256" r="252" fill="url(#bg)"/>` : ""}
    <circle cx="256" cy="238" r="196" fill="url(#appHalo)"/>
    <circle cx="256" cy="238" r="150" fill="#FFF7E8" opacity="0.5"/>
    ${star4(120, 120, 30, "#FFFFFF", "none", 0)}
    ${star4(400, 132, 25, "#FFE27A", OUT, 4)}
    ${star4(104, 364, 20, "#FFE27A", OUT, 4)}
    ${star4(408, 360, 27, "#FFFFFF", "none", 0)}
    ${star5(256, 416, 16, "#FFE27A", OUT, 4)}
    <g transform="translate(256 250) scale(${pad}) translate(-160 -160)">
      <g filter="url(#stickerOutline)"><g filter="url(#stickerShine)">
        ${pth("M 160 44 Q 232 80 242 172 Q 248 254 160 282 Q 72 254 78 172 Q 88 80 160 44 Z", "#9A83EC")}
        ${pth("M 160 58 Q 214 92 222 166", "none", "#FFFFFF", 10, 'opacity="0.45"')}
        ${pth("M 108 158 Q 128 126 160 122 Q 192 126 212 158", "none", "#FFE27A", 8)}
        ${star4(160, 166, 36, "#FFE27A", OUT, 6)}
        <circle cx="204" cy="128" r="10" fill="#FFE27A"/><circle cx="114" cy="212" r="9" fill="#9CE8F2"/>
      </g></g>
    </g>
    <ellipse cx="188" cy="168" rx="118" ry="68" fill="#FFFFFF" opacity="0.2" transform="rotate(-28 188 168)"/>`;
  return svg(512, 512, inner);
}

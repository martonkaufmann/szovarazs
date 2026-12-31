/**
 * Earth's internal structure layers & mechanical zones — pure Hungarian data.
 *
 * Scientific numbers and findings cross-checked against current references (2024–2026):
 * - USGS "This Dynamic Earth / Interior of the Earth" & plate tectonics pages (crust oceanic ~5–10 km, continental ~30–40 km;
 *   mantle ~2,900 km & ~84% volume; outer core ~2,200 km thick; lithosphere ≥80 km avg; plates <1 to >15 cm/yr; earthquakes/volcanoes at plate boundaries).
 * - PREM / AK135 reference depths (CMB ~2,891 km, ICB ~5,150 km, inner core radius ~1,218–1,221 km; outer core starts ~2,900 km depth).
 * - Nature Geoscience (Feb 2025, Vidale et al., doi:10.1038/s41561-025-01642-2) & Nature (June 2024, doi:10.1038/s41586-024-07536-4) & GRL (Jan 2026, 2025GL119295):
 *   inner-core relative rotation oscillates over decades (super-rotation turned to slower-than-mantle rotation since ~2008–2010); variability arises from BOTH
 *   rotation and shallow inner-core viscous deformation (surface boundary changes).
 * - PEPI review Nov 2025 (S0031920125001542), Nature Reviews Earth & Environment Feb 2025 (s43017-024-00639-6), GRL 2025 (2025GL117576):
 *   inner core grows by freezing outer-core iron at ~1 mm/year; age model estimates around ~0.8–1.5 Ga (~1 billion years scale).
 * - Communications Earth & Environment 2024 (s43247-024-01450-3), JGR Solid Earth 2025 (2025JB031934), GRL 2025 (2024JB030419):
 *   outer core is liquid Fe-Ni (~4,000–5,500 °C range estimates) with ~10 wt% light elements; recent experiments highlight Si and H among light element candidates.
 * - Pressure at center ~3.6 million atm (~360 GPa); inner-core temperature comparable to Sun's surface (~5,200–6,000 K), stays solid due to immense pressure.
 * - Rychert et al. (JGR) thermal lithosphere–asthenosphere boundary ~1300 °C isotherm; PNAS 2023 (pnas.2221770120) water weakening & shear-wave attenuation in asthenosphere;
 *   asthenosphere is solid ductile rock (slow flow like glacier/resin), NOT a liquid magma ocean.
 * - Physics Today Dec 2024, Nature Geoscience Oct 2024 (s41561-024-01558-3), Scientific Reports Feb 2025 (s41598-025-88931-3):
 *   two continent-sized LLSVP provinces at the base of the mantle (above core) beneath Africa and the Pacific Ocean.
 */

export type EarthLayerId = "kereg" | "litoszfera" | "asztenszfera" | "kopeny" | "kulsomag" | "belsomag";

export interface EarthLayerDef {
  readonly id: EarthLayerId;
  readonly nameHu: string;
  readonly subtitleHu: string;
  /** Short visual depth/thickness badge for layer selector buttons (not spoken). */
  readonly depthBadge: string;
  /** Main UI color for badges/swatches. */
  readonly swatch: number;
  /** Cross-section ring fill color. */
  readonly ringColor: number;
  /** Three short, phoneme-checked Hungarian facts (numbers spoken cleanly by eSpeak). */
  readonly facts: readonly [string, string, string];
}

/** Surface → center order (also used for the 6 layer selector rows). */
export const EARTH_LAYERS: readonly EarthLayerDef[] = [
  {
    id: "kereg",
    nameHu: "Földkéreg",
    subtitleHu: "külső kőzethéj",
    depthBadge: "5–70 km vastag",
    swatch: 0x6bc46d,
    ringColor: 0x6bc46d,
    facts: [
      "A kéreg az óceánok alatt 5 és 10 km vastag, szárazföldön 30 és 40 km körül.",
      "A szárazföldben gránit van, az óceánok alatt bazalt — a könnyebb gránit magasabban úszik.",
      "A kéreg alsó határa a Moho-határ: itt a földrengéshullámok sebessége hirtelen megugrik.",
    ],
  },
  {
    id: "litoszfera",
    nameHu: "Litoszféra",
    subtitleHu: "merev külső héj",
    depthBadge: "0–200 km körül",
    swatch: 0xc98a5b,
    ringColor: 0xc98a5b,
    facts: [
      "A litoszféra a merev külső héj: a földkéreg és a köpeny legfelső, szilárd része együtt.",
      "A lemezek évente 1 és 15 centimétert mozdulnak — nagyjából olyan gyorsan, mint a körmünk nő.",
      "Ahol a lemezek ütköznek vagy egymás alá merülnek, ott szoktak földrengések és vulkánok lenni.",
    ],
  },
  {
    id: "asztenszfera",
    nameHu: "Aszténoszféra",
    subtitleHu: "lágy köpenyrész",
    depthBadge: "100 km mélytől",
    swatch: 0xe8873d,
    ringColor: 0xe8873d,
    facts: [
      "A litoszféra alatt helyezkedik el ez a lágyabb kőzetréteg, amelyen a lemezek elcsúszhatnak.",
      "Nem olvadt magma-tenger, hanem szilárd kőzet, amely nagyon lassan folyik, mint a gyanta.",
      "A benne lévő kis mennyiségű víz és az 1300 fok körüli hő teszi lágyabbá a kőzetet.",
    ],
  },
  {
    id: "kopeny",
    nameHu: "Köpeny",
    subtitleHu: "vastag szilárd kőzetréteg",
    depthBadge: "2900 km vastag",
    swatch: 0xf05e2e,
    ringColor: 0xf05e2e,
    facts: [
      "A köpeny körülbelül 2900 km vastag — a Föld térfogatának körülbelül 84 százaléka.",
      "Szilárd kőzet, mégis millió évek alatt lassan áramlik, mint a lassan csúszó gleccser.",
      "A köpeny alján két kontinensnyi rejtélyes kőzettömb van — egy Afrika, egy pedig a Csendes-óceán alatt.",
    ],
  },
  {
    id: "kulsomag",
    nameHu: "Külső mag",
    subtitleHu: "folyékony vas-nikkel",
    depthBadge: "2200 km vastag",
    swatch: 0xffb62e,
    ringColor: 0xffb62e,
    facts: [
      "A külső mag folyékony és körülbelül 2200 km vastag: a nyíróhullámok nem hatolnak át rajta.",
      "Folyékony vas-nikkel 4000 és 5500 fok között — könnyű elemekkel, hidrogénnel is.",
      "A folyékony fém kavarogása teremti a Föld mágneses terét, amely a napszél ellen véd.",
    ],
  },
  {
    id: "belsomag",
    nameHu: "Belső mag",
    subtitleHu: "szilárd vasgömb",
    depthBadge: "sugár 1220 km",
    swatch: 0xfff59d,
    ringColor: 0xfff59d,
    facts: [
      "Olyan forró, mint a Nap felszíne, mégis szilárd: a nyomás 3,6 millió légköri nyomásnak felel meg.",
      "Évente körülbelül 1 milliméterrel nő a külső magból fagyó vasból — nagyjából 1 milliárd éves lehet.",
      "A 2025-ös kutatások szerint forgása is változó, a felső rétege pedig enyhén deformálódhat.",
    ],
  },
];

export const EARTH_LAYER_BY_ID: Readonly<Record<string, EarthLayerDef>> = Object.fromEntries(
  EARTH_LAYERS.map((l) => [l.id, l]),
);

export const EARTH_LAYER_IDS: readonly EarthLayerId[] = EARTH_LAYERS.map((l) => l.id);

export const EARTH_INTRO_KEY = "earth:intro";
export const EARTH_INTRO_TEXT = "Üdv a Föld belsejében! Koppints egy rétegre, ha szeretnél többet megtudni róla!";
export const EARTH_INTRO_FILE = "hu/ui_earth_intro.mp3";

export function earthFactKey(id: string, n: 1 | 2 | 3): string {
  return `earth:${id}:fact${n}`;
}

export function earthFactFile(id: string, n: 1 | 2 | 3): string {
  return `hu/earth_${id}_fact${n}.mp3`;
}

/** Hungarian solar-system data for the sky explorer (Sun, 8 planets, Moon, belt & famous visitors). */

export type SpaceBodyKind = "star" | "planet" | "moon" | "belt" | "comet" | "asteroid";

export interface CelestialBodyDef {
  readonly id: string;
  readonly nameHu: string;
  readonly kind: SpaceBodyKind;
  /** Icon base name: texture key `spaceArt:<icon>` → public/assets/flaticon/space/<icon>.png. */
  readonly icon: string;
  readonly accent: string;
  /** Three short, self-contained Hungarian facts (no digits/symbols so TTS reads them cleanly). */
  readonly facts: readonly [string, string, string];
}

export const CELESTIAL_BODIES: readonly CelestialBodyDef[] = [
  {
    id: "nap",
    nameHu: "Nap",
    kind: "star",
    icon: "nap",
    accent: "#FFD23F",
    facts: [
      "A Nap egy hatalmas, izzó csillag, nem bolygó.",
      "Ő adja a fényt és a meleget, ami a Földön az élethez kell.",
      "Nyolc bolygó kering körülötte a Naprendszerben.",
    ],
  },
  {
    id: "merkur",
    nameHu: "Merkúr",
    kind: "planet",
    icon: "merkur",
    accent: "#B8B2A8",
    facts: [
      "A Merkúr van legközelebb a Naphoz, és a legkisebb bolygó.",
      "Nappal nagyon forró, éjszaka viszont fagyosan hideg rajta.",
      "Alig nyolcvannyolc nap alatt megkerüli a Napot — ő a leggyorsabb!",
    ],
  },
  {
    id: "venusz",
    nameHu: "Vénusz",
    kind: "planet",
    icon: "venusz",
    accent: "#F5C96B",
    facts: [
      "A Vénusz a legforróbb bolygó — még a Merkúrnál is melegebb!",
      "Vastag, sárga felhői teljesen eltakarják a felszínét.",
      "Egyetlen napja hosszabb, mint egy éve: lassabban forog, mint kering!",
    ],
  },
  {
    id: "fold",
    nameHu: "Föld",
    kind: "planet",
    icon: "fold",
    accent: "#4C9BE8",
    facts: [
      "A Föld a mi otthonunk, az egyetlen ismert bolygó, ahol élet van.",
      "A felszíne nagy részét kék óceánok borítják, ezért kékgolyó.",
      "Csak egy Holdja van, és pont megfelelő távolságra van a Naptól.",
    ],
  },
  {
    id: "mars",
    nameHu: "Mars",
    kind: "planet",
    icon: "mars",
    accent: "#E56B4E",
    facts: [
      "A Mars a vörös bolygó, mert rozsdás por fedi a talaját.",
      "A Naprendszer legmagasabb vulkánja, az Olympus mons itt van.",
      "Két kicsi, szabálytalan alakú hold kering körülötte.",
    ],
  },
  {
    id: "jupiter",
    nameHu: "Jupiter",
    kind: "planet",
    icon: "jupiter",
    accent: "#D9A066",
    facts: [
      "A Jupiter a Naprendszer legnagyobb bolygója, főleg gázokból áll.",
      "A Nagy Vörös Folt egy hatalmas vihar a felhőin, nagyobb a Földnél!",
      "Számtalan holdja kering körülötte, mintha mini naprendszer lenne.",
    ],
  },
  {
    id: "szaturnusz",
    nameHu: "Szaturnusz",
    kind: "planet",
    icon: "szaturnusz",
    accent: "#E8CF8C",
    facts: [
      "A Szaturnuszt csodálatos, fénylő gyűrűk díszítik.",
      "A gyűrűk milliárdnyi jégdarabkából és kis kőzetből állnak.",
      "Sűrűsége kisebb a víznél, így egy óriásmedencében nem süllyedne el.",
    ],
  },
  {
    id: "uranusz",
    nameHu: "Uránusz",
    kind: "planet",
    icon: "uranusz",
    accent: "#7AD9E6",
    facts: [
      "Az Uránusz világoskék színét a metángáz okozza.",
      "Oldalára dőlve forog, mintha egy golyó gurulna a Nap körül.",
      "Jégóriás bolygó, ahol olyan hideg van, mint mínusz kétszáz fok alatt.",
    ],
  },
  {
    id: "neptunusz",
    nameHu: "Neptunusz",
    kind: "planet",
    icon: "neptunusz",
    accent: "#4A6FE3",
    facts: [
      "A Neptunusz a legtávolabbi bolygó a Naptól, és gyönyörűen kék.",
      "A Naprendszer legerősebb szelei fújnak a felhői között.",
      "Egyetlen keringés a Nap körül neki százhatvanöt évbe telik.",
    ],
  },
  {
    id: "hold",
    nameHu: "Hold",
    kind: "moon",
    icon: "hold",
    accent: "#C8CED8",
    facts: [
      "A Hold a Föld egyetlen természetes holdja, mindig vele jár.",
      "Magától nem világít — a Nap fényét veri vissza felénk.",
      "A Hold vonzása okozza a tengerek apályát és dagályát a Földön.",
    ],
  },
  {
    id: "kisbolygoov",
    nameHu: "kisbolygó-öv",
    kind: "belt",
    icon: "asteroid",
    accent: "#B49B7B",
    facts: [
      "A kisbolygóöv a Mars és a Jupiter bolygópályája között van.",
      "Milliónyi kőzet és sziklatömb kering itt a Nap körül.",
      "Olyanok, mintha egy bolygó építőkövei maradtak volna hátra.",
    ],
  },
  {
    id: "halley",
    nameHu: "Halley-üstökös",
    kind: "comet",
    icon: "comet",
    accent: "#9CE8FF",
    facts: [
      "Az üstökös egy fénylő jéggolyó, aminek hosszú fényfarka van.",
      "A Halley-üstökös a világ leghíresebb üstököse.",
      "Nagyjából hetvenhat évente tér vissza — legközelebb kétezerhatvanegyben!",
    ],
  },
  {
    id: "bennu",
    nameHu: "Bennu",
    kind: "asteroid",
    icon: "asteroid",
    accent: "#9B8E82",
    facts: [
      "A Bennu egy kis, szénfekete kisbolygó, amely közel jár a Földhöz.",
      "Egy űrszonda megérintette a felszínét, és kőzetmintát gyűjtött.",
      "A hozott kőzetdarabokat ma már a Földön vizsgálják a kutatók.",
    ],
  },
];

export const CELESTIAL_BODY_BY_ID: Readonly<Record<string, CelestialBodyDef>> = Object.fromEntries(
  CELESTIAL_BODIES.map((b) => [b.id, b]),
);

/** Order of the 8 planets from the Sun (used by tests and docs). */
export const PLANET_IDS_IN_ORDER = [
  "merkur",
  "venusz",
  "fold",
  "mars",
  "jupiter",
  "szaturnusz",
  "uranusz",
  "neptunusz",
] as const;

/** Distinct space icon base names needed for warm first frame. */
export const SPACE_ICON_FILES: readonly string[] = [...new Set(CELESTIAL_BODIES.map((b) => b.icon))];

export const spaceFactKey = (bodyId: string, factNum: 1 | 2 | 3): string => `space:${bodyId}:fact${factNum}`;
export const spaceFactFile = (bodyId: string, factNum: 1 | 2 | 3): string => `hu/space_${bodyId}_fact${factNum}.mp3`;
export const SPACE_INTRO_KEY = "space:intro";
export const SPACE_INTRO_FILE = "hu/ui_space_intro.mp3";
export const SPACE_INTRO_TEXT = "Üdv a Naprendszerben! Koppints egy bolygóra, és hallj róla érdekességeket!";

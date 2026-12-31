/** Hungarian solar-system data for the sky explorer (Sun, 8 planets, Moon, belt & famous visitors). */

export type SpaceBodyKind = "star" | "planet" | "moon" | "belt" | "comet" | "asteroid";

export interface CelestialBodyDef {
  readonly id: string;
  readonly nameHu: string;
  readonly kind: SpaceBodyKind;
  /** Icon base name: texture key `spaceArt:<icon>` → public/assets/flaticon/space/<icon>.png. */
  readonly icon: string;
  readonly accent: string;
  /** Distance order from the Sun (1–8 for planets; undefined for non-planets). */
  readonly planetOrder?: number;
  /** Three short, self-contained Hungarian facts (spoken cleanly by TTS; planets state their ordinal). */
  readonly facts: readonly [string, string, string];
}

/** Hungarian ordinal words for planets 1–8 from the Sun (used in spoken facts and tests). */
export const PLANET_ORDINAL_HU = ["első", "második", "harmadik", "negyedik", "ötödik", "hatodik", "hetedik", "nyolcadik"] as const;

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
    planetOrder: 1,
    facts: [
      "A Merkúr a Naptól számítva az első bolygó, és a legkisebb is a nyolc közül.",
      "Nappal nagyon forró, éjszaka viszont fagyosan hideg van az első bolygón.",
      "Az első bolygó pályája a leggyorsabb: nyolcvannyolc nap alatt kerüli meg a Napot.",
    ],
  },
  {
    id: "venusz",
    nameHu: "Vénusz",
    kind: "planet",
    icon: "venusz",
    accent: "#F5C96B",
    planetOrder: 2,
    facts: [
      "A Vénusz a Naptól számítva a második bolygó, és mégis a legforróbb közülük.",
      "A második bolygó vastag, sárga felhői teljesen eltakarják a felszínét.",
      "A második bolygón egyetlen nap hosszabb, mint egy év — olyan lassan forog.",
    ],
  },
  {
    id: "fold",
    nameHu: "Föld",
    kind: "planet",
    icon: "fold",
    accent: "#4C9BE8",
    planetOrder: 3,
    facts: [
      "A Föld a Naptól számítva a harmadik bolygó — a mi otthonunk, ahol élet van.",
      "A harmadik bolygó felszínét nagyrészt kék óceánok borítják, ezért kék golyó.",
      "A harmadik bolygónak egyetlen holdja van, és pont jó távolságra van a Naptól.",
    ],
  },
  {
    id: "mars",
    nameHu: "Mars",
    kind: "planet",
    icon: "mars",
    accent: "#E56B4E",
    planetOrder: 4,
    facts: [
      "A Mars a Naptól számítva a negyedik bolygó — vörös színű, mert rozsdás por fedi.",
      "A negyedik bolygón található a Naprendszer legmagasabb vulkánja, az Olympus Mons.",
      "A negyedik bolygónak két kicsi, szabálytalan alakú holdja kering a bolygó körül.",
    ],
  },
  {
    id: "jupiter",
    nameHu: "Jupiter",
    kind: "planet",
    icon: "jupiter",
    accent: "#D9A066",
    planetOrder: 5,
    facts: [
      "A Jupiter a Naptól számítva az ötödik bolygó, és a legnagyobb az egész Naprendszerben.",
      "Az ötödik bolygó főleg gázokból áll — Nagy Vörös Foltja nagyobb is, mint a Föld!",
      "Az ötödik bolygónak sok-sok holdja kering, mintha mini naprendszer lenne körülötte.",
    ],
  },
  {
    id: "szaturnusz",
    nameHu: "Szaturnusz",
    kind: "planet",
    icon: "szaturnusz",
    accent: "#E8CF8C",
    planetOrder: 6,
    facts: [
      "A Szaturnusz a Naptól számítva a hatodik bolygó — fénylő gyűrűk díszítik.",
      "A hatodik bolygó gyűrűi milliárdnyi jégdarabkából és kis kőzetből állnak.",
      "A hatodik bolygó átlagos sűrűsége kisebb a víznél — egy óriásmedencében úszna.",
    ],
  },
  {
    id: "uranusz",
    nameHu: "Uránusz",
    kind: "planet",
    icon: "uranusz",
    accent: "#7AD9E6",
    planetOrder: 7,
    facts: [
      "Az Uránusz a Naptól számítva a hetedik bolygó — világoskék színét a metángáz okozza.",
      "A hetedik bolygó oldalára dőlve forog, mintha egy labda gurulna a Nap körül.",
      "A hetedik bolygó egy jégóriás, ahol mínusz kétszáz fok alatti hideg uralkodik.",
    ],
  },
  {
    id: "neptunusz",
    nameHu: "Neptunusz",
    kind: "planet",
    icon: "neptunusz",
    accent: "#4A6FE3",
    planetOrder: 8,
    facts: [
      "A Neptunusz a Naptól számítva a nyolcadik, legtávolabbi bolygó — és gyönyörűen kék.",
      "A nyolcadik bolygón fújják a Naprendszer legerősebb szeleit a felhők között.",
      "A nyolcadik bolygónak százhatvanöt évbe telik, mire egyszer megkerüli a Napot.",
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
export const SPACE_INTRO_TEXT = "Üdv a Naprendszerben! Ha szeretnél többet megtudni egy bolygóról, csak koppints rá!";

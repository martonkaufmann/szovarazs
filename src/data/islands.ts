export type IslandId =
  | "otthon"
  | "allatok"
  | "finomsagok"
  | "termeszet"
  | "jatekok"
  | "ruhak"
  | "afrika"
  | "damerika"
  | "azsia"
  | "ausztralia";

export type IslandIcon = "house" | "paw" | "apple" | "tree" | "ball" | "shirt" | "lion" | "parrot" | "panda" | "koala";

export interface SpotDef {
  readonly x: number;
  readonly y: number;
  /** Display scale of the 320x320 object sprite (1 = 320 logical px). */
  readonly scale: number;
}

export interface IslandDef {
  readonly id: IslandId;
  readonly index: number;
  readonly nameHu: string;
  readonly icon: IslandIcon;
  readonly color: string;
  readonly softColor: string;
  readonly skyColor: string;
  readonly mapPos: { readonly x: number; readonly y: number };
  /** 8 fixed natural spots for the 8 words of this island (back 4, front 4). */
  readonly spots: readonly SpotDef[];
}

const BASE_SPOTS: readonly SpotDef[] = [
  { x: 262, y: 408, scale: 0.4 },
  { x: 535, y: 392, scale: 0.42 },
  { x: 812, y: 408, scale: 0.4 },
  { x: 1075, y: 392, scale: 0.42 },
  { x: 140, y: 496, scale: 0.5 },
  { x: 420, y: 508, scale: 0.48 },
  { x: 700, y: 496, scale: 0.5 },
  { x: 990, y: 506, scale: 0.48 },
];

function spots(dy = 0, dx = 0): readonly SpotDef[] {
  return BASE_SPOTS.map((s) => ({ x: s.x + dx, y: s.y + dy, scale: s.scale }));
}

export const ISLANDS: readonly IslandDef[] = [
  {
    id: "otthon",
    index: 0,
    nameHu: "Otthon",
    icon: "house",
    color: "#FFB454",
    softColor: "#FFE7C2",
    skyColor: "#FFF4DE",
    mapPos: { x: 215, y: 425 },
    spots: spots(8, 0),
  },
  {
    id: "allatok",
    index: 1,
    nameHu: "Állatok",
    icon: "paw",
    color: "#8CCF62",
    softColor: "#DDF4C8",
    skyColor: "#EFFAE1",
    mapPos: { x: 470, y: 268 },
    spots: spots(4, 10),
  },
  {
    id: "finomsagok",
    index: 2,
    nameHu: "Finomságok",
    icon: "apple",
    color: "#FF8674",
    softColor: "#FFD9D1",
    skyColor: "#FFF0E8",
    mapPos: { x: 715, y: 430 },
    spots: spots(10, 0),
  },
  {
    id: "termeszet",
    index: 3,
    nameHu: "Természet",
    icon: "tree",
    color: "#5FC8BC",
    softColor: "#CDEFEA",
    skyColor: "#E8F8F5",
    mapPos: { x: 955, y: 262 },
    spots: spots(2, 10),
  },
  {
    id: "jatekok",
    index: 4,
    nameHu: "Játékok",
    icon: "ball",
    color: "#7BA8FF",
    softColor: "#D4E2FF",
    skyColor: "#EEF3FF",
    mapPos: { x: 1080, y: 470 },
    spots: spots(8, 0),
  },
  {
    id: "ruhak",
    index: 5,
    nameHu: "Ruhák",
    icon: "shirt",
    color: "#F195CE",
    softColor: "#FBD9EF",
    skyColor: "#FDF0F8",
    mapPos: { x: 540, y: 580 },
    spots: spots(2, 0),
  },
  {
    id: "afrika",
    index: 6,
    nameHu: "Afrika",
    icon: "lion",
    color: "#F2A93B",
    softColor: "#FCE8BC",
    skyColor: "#FFF4DC",
    mapPos: { x: 245, y: 410 },
    spots: spots(8, 0),
  },
  {
    id: "damerika",
    index: 7,
    nameHu: "Dél-Amerika",
    icon: "parrot",
    color: "#46B886",
    softColor: "#CCF1E1",
    skyColor: "#EAFBF3",
    mapPos: { x: 510, y: 265 },
    spots: spots(4, 10),
  },
  {
    id: "azsia",
    index: 8,
    nameHu: "Ázsia",
    icon: "panda",
    color: "#E8758A",
    softColor: "#FAD6DF",
    skyColor: "#FFF0F4",
    mapPos: { x: 770, y: 420 },
    spots: spots(10, 0),
  },
  {
    id: "ausztralia",
    index: 9,
    nameHu: "Ausztrália",
    icon: "koala",
    color: "#E9884F",
    softColor: "#FCE0CE",
    skyColor: "#FFF2EA",
    mapPos: { x: 1035, y: 275 },
    spots: spots(2, 10),
  },
];

export const ISLAND_BY_ID: Readonly<Record<IslandId, IslandDef>> = Object.fromEntries(
  ISLANDS.map((island) => [island.id, island]),
) as Record<IslandId, IslandDef>;

export function islandIndex(id: IslandId): number {
  return ISLAND_BY_ID[id].index;
}

/** Points needed on an island to complete it and unlock the next island. */
export const ISLAND_POINTS_NEEDED = 5;

/** Word count per island. */
export const WORDS_PER_ISLAND = 8;

/** Number of original curriculum islands (the continent animal islands follow). */
export const CORE_ISLAND_COUNT = 6;

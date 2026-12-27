import type Phaser from "phaser";
import { ISLANDS, ISLAND_BY_ID, type IslandId } from "../data/islands.ts";
import { ISLAND_WORDS } from "../data/words.ts";
import { islandPoints, isIslandUnlocked, type ProgressState } from "../logic/progress.ts";
import { gameState } from "./GameContext.ts";
import { loadImages, preloadInBackground, type ImageAssetRef } from "./assetLoader.ts";
import { SPACE_ICON_FILES } from "../data/solarSystem.ts";

const navTokens = new WeakMap<object, number>();

const imageRef = (key: string, rel: string): ImageAssetRef => ({ key, url: `./assets/${rel}` });

/** Assets needed by the map screen on its very first rendered frame. */
export function mapOverviewRefs(): ImageAssetRef[] {
  return [
    imageRef("bg:map", "bg/map.png"),
    ...(gameState.art?.mapSprites ?? []).map((s) => imageRef(`mapArt:${s.name}`, `sprites/map/${s.name}.png`)),
    ...ISLANDS.map((i) => imageRef(`island:${i.icon}`, `flaticon/islands/${i.icon}.png`)),
  ];
}

function islandHubRefs(islandId: IslandId): ImageAssetRef[] {
  const island = ISLAND_BY_ID[islandId];
  const words = ISLAND_WORDS[islandId];
  return [
    imageRef(`bg:${islandId}_awake`, `bg/${islandId}_awake.png`),
    imageRef(`bg:${islandId}_sleeping`, `bg/${islandId}_sleeping.png`),
    imageRef(`island:${island.icon}`, `flaticon/islands/${island.icon}.png`),
    ...words.map((w) => imageRef(`wordimg:${w.id}`, `flaticon/words/${w.id}.png`)),
    ...words.map((w) => imageRef(`patch:${w.id}`, `sprites/patches/${w.id}.png`)),
  ];
}

/** Backgrounds + word illustrations needed before IslandGame.create() draws. */
function islandGameRefs(islandId: IslandId): ImageAssetRef[] {
  return [
    imageRef(`bg:${islandId}_awake`, `bg/${islandId}_awake.png`),
    ...ISLAND_WORDS[islandId].map((w) => imageRef(`wordimg:${w.id}`, `flaticon/words/${w.id}.png`)),
  ];
}

/** First-frame textures for the Earth's layers explorer scene. */
export function earthLayersRefs(): ImageAssetRef[] {
  return [
    imageRef("bg:earth_layers", "bg/earth_layers.png"),
    imageRef("ui:earth_layers", "flaticon/ui/earth_layers.png"),
  ];
}

/** First-frame textures for the solar-system sky scene. */
export function solarSystemRefs(): ImageAssetRef[] {
  return [
    imageRef("bg:space", "bg/space.png"),
    ...SPACE_ICON_FILES.map((icon) => imageRef(`spaceArt:${icon}`, `flaticon/space/${icon}.png`)),
  ];
}

function criticalRefs(key: string, data: Record<string, unknown> = {}): ImageAssetRef[] {
  switch (key) {
    case "Map":
      return mapOverviewRefs();
    case "SolarSystem":
      return solarSystemRefs();
    case "EarthLayers":
      return earthLayersRefs();
    case "Island": {
      const id = (data.islandId as IslandId | undefined) ?? "otthon";
      return islandHubRefs(id);
    }
    case "IslandGame": {
      const id = (data.islandId as IslandId | undefined) ?? "otthon";
      return islandGameRefs(id);
    }
    case "StickerAlbum": {
      const page = (data.page as IslandId | undefined) ?? (data.islandId as IslandId | undefined) ?? "otthon";
      const island = ISLAND_BY_ID[page];
      return [
        imageRef(`bg:${page}_awake`, `bg/${page}_awake.png`),
        ...ISLANDS.map((i) => imageRef(`island:${i.icon}`, `flaticon/islands/${i.icon}.png`)),
        ...ISLAND_WORDS[island.id].map((w) => imageRef(`wordimg:${w.id}`, `flaticon/words/${w.id}.png`)),
      ];
    }
    default:
      return [];
  }
}

/** Background-prefetch playable islands' backgrounds, patches and word images (suggested island first). */
export function prefetchPlayableIslands(tm: Phaser.Textures.TextureManager, state: ProgressState): void {
  const playable = ISLANDS.filter((i) => isIslandUnlocked(state, i.id));
  playable.sort((a, b) => {
    const aPoints = islandPoints(state, a.id);
    const bPoints = islandPoints(state, b.id);
    const aSuggested = aPoints < 5 ? 0 : 1;
    const bSuggested = bPoints < 5 ? 0 : 1;
    if (aSuggested !== bSuggested) return aSuggested - bSuggested;
    return a.index - b.index;
  });
  const refs: ImageAssetRef[] = [];
  for (const island of playable) refs.push(...islandHubRefs(island.id));
  preloadInBackground(tm, refs, { concurrency: 4 });
}

function warmThenRun(fromScene: Phaser.Scene, key: string, run: () => void, data: Record<string, unknown> = {}): void {
  const tm = fromScene.textures;
  const refs = criticalRefs(key, data);
  if (refs.every((r) => tm.exists(r.key))) {
    run();
    return;
  }

  const token = (navTokens.get(fromScene) ?? 0) + 1;
  navTokens.set(fromScene, token);
  void loadImages(tm, refs).then(() => {
    const isCurrent = navTokens.get(fromScene) === token && fromScene.scene.isActive();
    if (isCurrent) run();
  });
}

/** Start another scene once its first-frame textures are warm (instant when cached). */
export function startSceneWarm(fromScene: Phaser.Scene, key: string, data?: Record<string, unknown>): void {
  warmThenRun(fromScene, key, () => fromScene.scene.start(key, data), data);
}

/** Restart the given scene without a blank gap while its textures load. */
export function restartSceneWarm(scene: Phaser.Scene, key: string, data: Record<string, unknown>): void {
  warmThenRun(scene, key, () => scene.scene.restart(data), data);
}

import type Phaser from "phaser";
import { ISLANDS, ISLAND_BY_ID, type IslandId } from "../data/islands.ts";
import { ISLAND_WORDS } from "../data/words.ts";
import { islandPoints, isIslandUnlocked, type ProgressState } from "../logic/progress.ts";
import { mapLushStage } from "../logic/mapLayout.ts";
import { gameState } from "./GameContext.ts";
import { loadImages, updateBackgroundPrefetch, type ImageAssetRef } from "./assetLoader.ts";
import { computePrefetchPlan } from "../logic/prefetchPlan.ts";
import { SPACE_ICON_FILES } from "../data/solarSystem.ts";

const navTokens = new WeakMap<object, number>();

const imageRef = (key: string, rel: string): ImageAssetRef => ({ key, url: `./assets/${rel}` });

/** Assets actually drawn on Map's very first painted frame (~18 small sprites, not all 95). */
export function mapOverviewRefs(state?: ProgressState): ImageAssetRef[] {
  const st = state ?? gameState.progress;
  const propNames = ["glow", "sun-rays", "sun-core", "boat", "wave-strip", "cloud"] as const;
  const refs: ImageAssetRef[] = [
    imageRef("bg:map", "bg/map.png"),
    ...propNames.map((n) => imageRef(`mapArt:${n}`, `sprites/map/${n}.png`)),
  ];
  for (const island of ISLANDS) {
    const unlocked = isIslandUnlocked(st, island.id);
    const points = islandPoints(st, island.id);
    const stage = unlocked ? mapLushStage(points) : 0;
    const name = unlocked ? `${island.id}_s${stage}` : `${island.id}_locked`;
    refs.push(imageRef(`mapArt:${name}`, `sprites/map/${name}.png`));
  }
  return refs;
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
      return mapOverviewRefs(gameState.progress);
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

/** Move an opened island's warm items to the very front of the shared background prefetch queue. */
export function promoteIslandPrefetch(tm: Phaser.Textures.TextureManager, islandId: IslandId): void {
  updateBackgroundPrefetch(tm, computePrefetchPlan(gameState.progress, { boostIslandId: islandId }).items);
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

/** Start another scene once its first-frame textures are warm (instant when cached).
 * Always pass an explicit data object: Phaser retains a scene's previous data when
 * `start(key)` is called with undefined, which would replay one-shot data such as
 * Map's `celebrateIslandId` on every later return from an explorer. */
export function startSceneWarm(
  fromScene: Phaser.Scene,
  key: string,
  data: Record<string, unknown> = {},
): void {
  warmThenRun(fromScene, key, () => fromScene.scene.start(key, data), data);
}

/** Restart the given scene without a blank gap while its textures load. */
export function restartSceneWarm(scene: Phaser.Scene, key: string, data: Record<string, unknown>): void {
  warmThenRun(scene, key, () => scene.scene.restart(data), data);
}

import Phaser from "phaser";
import { ISLANDS, ISLAND_BY_ID, type IslandId } from "../data/islands.ts";
import { ISLAND_WORDS } from "../data/words.ts";
import { islandPoints, isIslandUnlocked, type ProgressState } from "../logic/progress.ts";
import { gameState } from "./GameContext.ts";
import { loadImages, preloadInBackground, type ImageAssetRef } from "./assetLoader.ts";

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

function criticalRefs(key: string, data: Record<string, unknown> = {}): ImageAssetRef[] {
  switch (key) {
    case "Title":
      return [imageRef("bg:title", "bg/title.png")];
    case "Map":
      return mapOverviewRefs();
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

/** Background-prefetch map/island overview assets while the opening Title screen is on screen. */
export function prefetchMapAndIslandIcons(tm: Phaser.Textures.TextureManager): void {
  preloadInBackground(tm, mapOverviewRefs(), { concurrency: 3 });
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
  const isCurrent = (): boolean => navTokens.get(fromScene) === token && fromScene.scene.isActive();

  let indicator: Phaser.GameObjects.Container | null = null;
  let pulse: Phaser.Tweens.Tween | null = null;
  const showTimer = fromScene.time.delayedCall(250, () => {
    if (!isCurrent()) return;
    const c = fromScene.add.container(640, 650).setDepth(120);
    const bg = fromScene.add.graphics();
    bg.fillStyle(0x4a3728, 0.16);
    bg.fillCircle(3, 4, 44);
    bg.fillStyle(0xfffbf3, 0.96);
    bg.fillCircle(0, 0, 42);
    bg.lineStyle(4, 0xffd23f, 1);
    bg.strokeCircle(0, 0, 42);
    const bee = fromScene.add.image(0, 0, "mascot:bee").setDisplaySize(58, 58);
    c.add([bg, bee]);
    indicator = c;
    pulse = fromScene.tweens.add({ targets: c, scale: 1.1, duration: 420, yoyo: true, repeat: -1, ease: "Sine.InOut" });
  });

  void loadImages(tm, refs).then(() => {
    showTimer.remove(false);
    if (indicator?.active) indicator.destroy(true);
    indicator = null;
    pulse?.remove();
    pulse = null;
    if (isCurrent()) run();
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

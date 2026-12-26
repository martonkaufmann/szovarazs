import Phaser from "phaser";

export interface ImageAssetRef {
  key: string;
  url: string;
}

/** Queue images not yet in the texture cache into a scene's `preload()` queue. */
export function queueMissingImages(scene: Phaser.Scene, items: readonly ImageAssetRef[]): void {
  for (const item of items) {
    if (!scene.textures.exists(item.key)) scene.load.image(item.key, item.url);
  }
}

/**
 * Load images missing from the texture cache and run `done` once all settle
 * (synchronously when already cached). Uses plain Image elements so dynamic
 * loads after `create()` never collide with Phaser's scene loader queue.
 * Offline play still works because the Service Worker precaches every PNG.
 * Returns a cancel function that suppresses the callback.
 */
export function ensureImages(scene: Phaser.Scene, items: readonly ImageAssetRef[], done: () => void): () => void {
  const missing = items.filter((item) => !scene.textures.exists(item.key));
  if (missing.length === 0) {
    done();
    return () => {};
  }
  let remaining = missing.length;
  let cancelled = false;
  const finishOne = (): void => {
    remaining -= 1;
    if (remaining === 0 && !cancelled) done();
  };
  for (const item of missing) {
    const img = new Image();
    img.onload = () => {
      if (!cancelled && !scene.textures.exists(item.key)) {
        scene.textures.addImage(item.key, img);
      }
      finishOne();
    };
    img.onerror = () => finishOne();
    img.src = item.url;
  }
  return () => {
    cancelled = true;
  };
}

import type Phaser from "phaser";

export interface ImageAssetRef {
  key: string;
  url: string;
}

/** Shared registry of in-flight loads so prefetch and foreground loads never duplicate work. */
const inFlight = new Map<string, Promise<boolean>>();

/** Load one image into the global texture manager (deduped across concurrent callers). */
export function loadImageAsset(tm: Phaser.Textures.TextureManager, key: string, url: string): Promise<boolean> {
  if (tm.exists(key)) return Promise.resolve(true);
  const existing = inFlight.get(key);
  if (existing) return existing;
  const task = new Promise<boolean>((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        if (!tm.exists(key)) tm.addImage(key, img);
      } catch {
        /* texture manager unavailable */
      }
      resolve(tm.exists(key));
    };
    img.onerror = () => resolve(false);
    img.src = url;
  }).finally(() => {
    inFlight.delete(key);
  });
  inFlight.set(key, task);
  return task;
}

/** Resolve once all listed images have settled (each either added to cache or failed cleanly). */
export async function loadImages(tm: Phaser.Textures.TextureManager, items: readonly ImageAssetRef[]): Promise<void> {
  await Promise.all(items.map((item) => loadImageAsset(tm, item.key, item.url)));
}

/**
 * Fire-and-forget background prefetch with bounded concurrency, in priority order.
 * Shares in-flight requests with `ensureImages` / `loadImages`.
 */
export function preloadInBackground(
  tm: Phaser.Textures.TextureManager,
  items: readonly ImageAssetRef[],
  opts: { concurrency?: number } = {},
): void {
  const queue = items.filter((item) => !tm.exists(item.key));
  if (queue.length === 0) return;
  let cursor = 0;
  const count = Math.max(1, Math.min(opts.concurrency ?? 4, queue.length));
  const worker = async (): Promise<void> => {
    while (cursor < queue.length) {
      const item = queue[cursor]!;
      cursor += 1;
      await loadImageAsset(tm, item.key, item.url);
    }
  };
  void Promise.all(Array.from({ length: count }, () => worker()));
}

/**
 * Load any missing images and run `done` once settled (synchronously when already cached).
 * Offline play still works because the Service Worker precaches every PNG.
 * Returns a cancel function that suppresses the callback.
 */
export function ensureImages(scene: Phaser.Scene, items: readonly ImageAssetRef[], done: () => void): () => void {
  if (items.every((item) => scene.textures.exists(item.key))) {
    done();
    return () => {};
  }
  let cancelled = false;
  void loadImages(scene.textures, items).then(() => {
    if (!cancelled) done();
  });
  return () => {
    cancelled = true;
  };
}

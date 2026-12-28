import type Phaser from "phaser";
import type { PrefetchPlanItem } from "../logic/prefetchPlan.ts";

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


// ── Shared priority background prefetch scheduler ─────────────────────────────
// One bounded worker pool drains one priority-ordered queue (Tier 1 → Tier 2 → Tier 3).
// Foreground `loadImages` / `ensureImages` never queue behind this pool: they call
// `loadImageAsset` directly, sharing `inFlight` so an already-running background
// texture load is reused (zero duplicate requests) and queued items aren't fetched twice.

export const BACKGROUND_PREFETCH_CONCURRENCY = 3;

interface SchedulerStats {
  pending: number;
  running: number;
  pendingTier1: number;
}

let bgTm: Phaser.Textures.TextureManager | null = null;
let bgQueue: PrefetchPlanItem[] = [];
let bgRunning = 0;
let pumping = false;
const httpInFlight = new Map<string, Promise<void>>();
const warmedHttp = new Set<string>();
const statsListeners = new Set<(s: SchedulerStats) => void>();

function currentBgStats(): SchedulerStats {
  let pendingTier1 = 0;
  for (const t of bgQueue) if (t.tier === 1) pendingTier1 += 1;
  return { pending: bgQueue.length, running: bgRunning, pendingTier1 };
}

function notifyBgStats(): void {
  const s = currentBgStats();
  for (const fn of statsListeners) {
    try { fn(s); } catch { /* listener errors must never break scheduler */ }
  }
}

export function onBackgroundPrefetchStats(fn: (s: SchedulerStats) => void): () => void {
  statsListeners.add(fn);
  fn(currentBgStats());
  return () => {
    statsListeners.delete(fn);
  };
}

export function getBackgroundPrefetchStats(): SchedulerStats {
  return currentBgStats();
}

async function warmHttpCached(url: string): Promise<void> {
  if (warmedHttp.has(url)) return;
  const existing = httpInFlight.get(url);
  if (existing) return existing;
  const task = (async () => {
    try {
      const init: RequestInit & { priority?: string } = {
        credentials: "same-origin",
        cache: "force-cache",
        priority: "low",
      };
      const res = await fetch(url, init);
      if (res.ok) {
        await res.arrayBuffer();
        warmedHttp.add(url);
      }
    } catch {
      // Offline or aborted warm — leave out of warmedHttp so a later plan can retry.
    } finally {
      httpInFlight.delete(url);
    }
  })();
  httpInFlight.set(url, task);
  return task;
}

function isAlreadySatisfied(item: PrefetchPlanItem): boolean {
  if (item.kind === "texture") {
    return Boolean(bgTm && item.textureKey && bgTm.exists(item.textureKey));
  }
  return warmedHttp.has(item.url);
}

function pumpBackgroundQueue(): void {
  if (!pumping) return;
  while (bgRunning < BACKGROUND_PREFETCH_CONCURRENCY && bgQueue.length > 0) {
    const item = bgQueue.shift()!;
    if (isAlreadySatisfied(item)) continue;
    bgRunning += 1;
    notifyBgStats();
    const run = item.kind === "texture"
      ? loadImageAsset(bgTm!, item.textureKey!, item.url)
      : warmHttpCached(item.url);
    void Promise.resolve(run)
      .catch(() => undefined)
      .finally(() => {
        bgRunning -= 1;
        notifyBgStats();
        pumpBackgroundQueue();
      });
  }
  if (bgQueue.length === 0 && bgRunning === 0) notifyBgStats();
}

/**
 * Replace pending background plan with the newly prioritized plan (running items finish
 * via shared `inFlight` / `httpInFlight` so foreground callers can reuse them seamlessly).
 */
export function updateBackgroundPrefetch(
  tm: Phaser.Textures.TextureManager,
  items: readonly PrefetchPlanItem[],
): void {
  bgTm = tm;
  bgQueue = items.filter((it) => !isAlreadySatisfied(it));
  pumping = true;
  notifyBgStats();
  pumpBackgroundQueue();
}

/** Immediate one-shot foreground boost: start HTTP warming for specific URLs right away (bounded with inFlight dedup). */
export function warmHttpBatch(urls: readonly string[]): void {
  for (const u of urls) void warmHttpCached(u);
}

/** Test-only reset of module-level queue caches. */
export function _resetBackgroundPrefetchForTests(): void {
  pumping = false;
  bgQueue = [];
  bgRunning = 0;
  bgTm = null;
  httpInFlight.clear();
  warmedHttp.clear();
  statsListeners.clear();
}

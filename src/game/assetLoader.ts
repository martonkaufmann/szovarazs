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

/** Load all listed images and return the ones that failed (empty means complete success). */
export async function loadImagesDetailed(
  tm: Phaser.Textures.TextureManager,
  items: readonly ImageAssetRef[],
): Promise<ImageAssetRef[]> {
  const results = await Promise.all(items.map(async (item) => ({ item, ok: await loadImageAsset(tm, item.key, item.url) })));
  return results.filter((r) => !r.ok).map((r) => r.item);
}

/** Resolve once all listed images have settled (each either added to cache or failed cleanly). */
export async function loadImages(tm: Phaser.Textures.TextureManager, items: readonly ImageAssetRef[]): Promise<void> {
  await loadImagesDetailed(tm, items);
}

/**
 * Priority background prefetch with bounded concurrency, in priority order.
 * Shares the one scheduler/worker budget with the map's background plan and
 * reuses in-flight requests from `ensureImages` / `loadImages`.
 */
export function preloadInBackground(
  tm: Phaser.Textures.TextureManager,
  items: readonly ImageAssetRef[],
  opts: { concurrency?: number } = {},
): void {
  const fresh = items.filter((item) => !tm.exists(item.key) && !inFlight.has(item.key));
  if (fresh.length === 0) return;
  urgentLimit = Math.max(1, Math.min(opts.concurrency ?? BACKGROUND_PREFETCH_CONCURRENCY, BACKGROUND_PREFETCH_CONCURRENCY));
  for (const item of fresh) urgentQueue.push({ tm, item });
  pumping = true;
  notifyBgStats();
  pumpBackgroundQueue();
}

/**
 * Load any missing images and run `done` once all have loaded (synchronously when
 * already cached). On failure `onError` receives the failed refs; `done` is NOT
 * called, so callers never mount objects with missing textures.
 * Offline play still works because the Service Worker precaches every PNG.
 * Returns a cancel function that suppresses callbacks.
 */
export function ensureImages(
  scene: Phaser.Scene,
  items: readonly ImageAssetRef[],
  done: () => void,
  onError?: (failed: readonly ImageAssetRef[]) => void,
): () => void {
  if (items.every((item) => scene.textures.exists(item.key))) {
    done();
    return () => {};
  }
  let cancelled = false;
  void loadImagesDetailed(scene.textures, items).then((failed) => {
    if (cancelled) return;
    if (failed.length === 0) done();
    else onError?.(failed);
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

interface UrgentImage {
  tm: Phaser.Textures.TextureManager;
  item: ImageAssetRef;
}

let bgTm: Phaser.Textures.TextureManager | null = null;
let bgQueue: PrefetchPlanItem[] = [];
let urgentQueue: UrgentImage[] = [];
let urgentLimit = BACKGROUND_PREFETCH_CONCURRENCY;
let urgentRunning = 0;
let bgRunning = 0;
let pumping = false;
let schedulerGeneration = 0;
const httpInFlight = new Map<string, Promise<void>>();
const warmedHttp = new Set<string>();
const statsListeners = new Set<(s: SchedulerStats) => void>();
let lastStatsKey = "";

function currentBgStats(): SchedulerStats {
  let pendingTier1 = 0;
  for (const t of bgQueue) if (t.tier === 1) pendingTier1 += 1;
  return { pending: bgQueue.length + urgentQueue.length, running: bgRunning, pendingTier1 };
}

function notifyBgStats(): void {
  const s = currentBgStats();
  const key = `${s.pending}:${s.running}:${s.pendingTier1}`;
  if (key === lastStatsKey) return;
  lastStatsKey = key;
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
    const key = item.textureKey;
    return Boolean(key && ((bgTm && bgTm.exists(key)) || inFlight.has(key)));
  }
  return warmedHttp.has(item.url) || httpInFlight.has(item.url);
}

function pumpBackgroundQueue(): void {
  if (!pumping) return;
  while (bgRunning < BACKGROUND_PREFETCH_CONCURRENCY) {
    const generation = schedulerGeneration;
    const launch = (tm: Phaser.Textures.TextureManager, key: string, url: string, urgent: boolean): void => {
      bgRunning += 1;
      if (urgent) urgentRunning += 1;
      notifyBgStats();
      const run = loadImageAsset(tm, key, url);
      void Promise.resolve(run)
        .catch(() => false)
        .finally(() => {
          if (generation !== schedulerGeneration) return;
          bgRunning -= 1;
          if (urgent) urgentRunning -= 1;
          notifyBgStats();
          pumpBackgroundQueue();
        });
    };

    while (urgentQueue.length > 0 && urgentRunning < urgentLimit && bgRunning < BACKGROUND_PREFETCH_CONCURRENCY) {
      const next = urgentQueue.shift()!;
      if (next.tm.exists(next.item.key) || inFlight.has(next.item.key)) continue;
      launch(next.tm, next.item.key, next.item.url, true);
    }
    if (bgRunning >= BACKGROUND_PREFETCH_CONCURRENCY) break;

    if (bgQueue.length === 0) break;
    const item = bgQueue.shift()!;
    if (isAlreadySatisfied(item)) {
      // Satisfied while queued (e.g. foreground loaded it): keep looking without consuming a slot.
      continue;
    }
    if (item.kind === "texture" && item.textureKey && bgTm) {
      launch(bgTm, item.textureKey, item.url, false);
    } else {
      bgRunning += 1;
      notifyBgStats();
      const run = warmHttpCached(item.url);
      void Promise.resolve(run)
        .catch(() => undefined)
        .finally(() => {
          if (generation !== schedulerGeneration) return;
          bgRunning -= 1;
          notifyBgStats();
          pumpBackgroundQueue();
        });
    }
  }
  if (bgQueue.length === 0 && urgentQueue.length === 0 && bgRunning === 0) notifyBgStats();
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

/** Test-only reset of module-level queue caches. */
export function _resetBackgroundPrefetchForTests(): void {
  schedulerGeneration += 1;
  pumping = false;
  bgQueue = [];
  urgentQueue = [];
  urgentLimit = BACKGROUND_PREFETCH_CONCURRENCY;
  urgentRunning = 0;
  bgRunning = 0;
  bgTm = null;
  httpInFlight.clear();
  warmedHttp.clear();
  statsListeners.clear();
  lastStatsKey = "";
}

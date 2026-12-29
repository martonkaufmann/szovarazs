/// <reference lib="webworker" />
// Fast, non-blocking-install Service Worker for Szóvarázs (vite-plugin-pwa injectManifest).
//
// Why custom instead of Workbox's default `precacheAndRoute` install:
// Workbox's `PrecacheController.install()` caches manifest entries one-by-one in a
// sequential `for … await` loop. With ~918 files (~19 MB of MP3s + PNGs) and ~250 ms
// round-trip latency that took ~4 minutes on first install, keeping the SW in
// `installing`/`waiting` so reloads never got served from cache.
//
// This worker instead:
// 1. Precaches ONLY a small shell (~105 small files: HTML, JS, manifests, UI/mascot/FX
//    and map sprites) using an 8-way parallel fetch pool → install finishes in seconds.
//    First install calls `skipWaiting()`; activate calls `clients.claim()` so reloads
//    are served from cache immediately.
// 2. Caches all other media (island images, trace PNGs, voice MP3s, music) on demand and
//    via the app's priority-ordered warm queue into a persistent `MEDIA_CACHE` that is
//    NOT deleted on updates, tagged per build/revision so edited files revalidate cleanly.

declare let self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: ReadonlyArray<string | { url: string; revision?: string | null }>;
};

const RAW_MANIFEST = self.__WB_MANIFEST;

interface ManifestItem {
  relUrl: string;
  cleanUrl: string;
  shell: boolean;
  tag: string;
}

const SHELL_PREFIX = "szovarazs-shell-";
const MEDIA_CACHE = "szovarazs-media-v1";
const SHELL_POOL_SIZE = 8;

function fnv1a(str: string): string {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

function isShellRelUrl(rel: string): boolean {
  return (
    rel === "index.html" ||
    rel.endsWith(".js") ||
    rel.endsWith(".css") ||
    rel.endsWith(".json") ||
    rel === "manifest.webmanifest" ||
    rel.includes("flaticon/ui/") ||
    rel.includes("flaticon/mascot/") ||
    rel.includes("flaticon/icons/") ||
    rel.includes("sprites/fx/") ||
    rel.includes("sprites/map/") ||
    rel.endsWith("bg/map.png")
  );
}

const scopeUrl: string = self.registration.scope;
const scopePath: string = new URL(scopeUrl).pathname.replace(/\/$/, "");

const normalized = RAW_MANIFEST.map((raw) => {
  if (typeof raw === "string") return { url: raw, revision: null as string | null };
  return { url: raw.url, revision: raw.revision ?? null };
});

const BUILD_ID = "b" + fnv1a(normalized.map((e) => `${e.url}:${e.revision ?? ""}`).sort().join("|"));
const SHELL_CACHE = `${SHELL_PREFIX}${BUILD_ID}`;

const entries: ManifestItem[] = normalized.map((e) => {
  const absUrl = new URL(e.url, scopeUrl).href;
  const u = new URL(absUrl);
  return {
    relUrl: e.url,
    cleanUrl: u.origin + u.pathname,
    shell: isShellRelUrl(e.url),
    tag: e.revision ?? BUILD_ID,
  };
});

const byCleanUrl = new Map<string, ManifestItem>(entries.map((e) => [e.cleanUrl, e]));
const shellEntries = entries.filter((e) => e.shell);
const indexHtmlCleanUrl = (entries.find((e) => e.relUrl === "index.html") ?? entries[0]!).cleanUrl;

let shellCachePromise: Promise<Cache> | null = null;
let mediaCachePromise: Promise<Cache> | null = null;
function openShellCache(): Promise<Cache> {
  if (!shellCachePromise) shellCachePromise = caches.open(SHELL_CACHE);
  return shellCachePromise;
}
function openMediaCache(): Promise<Cache> {
  if (!mediaCachePromise) mediaCachePromise = caches.open(MEDIA_CACHE);
  return mediaCachePromise;
}

function toTaggedResponse(res: Response, tag: string): Response {
  const headers = new Headers(res.headers);
  headers.set("X-SW-Tag", tag);
  headers.delete("content-encoding");
  headers.delete("content-length");
  // Stream the body directly instead of buffering whole MP3/PNG files in RAM.
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

async function fetchWithRetry(req: Request): Promise<Response> {
  try {
    return await fetch(req);
  } catch {
    await new Promise((r) => setTimeout(r, 250));
    return fetch(req);
  }
}

self.addEventListener("install", (event: ExtendableEvent) => {
  event.waitUntil(
    (async () => {
      const cache = await openShellCache();
      let cursor = 0;
      const worker = async (): Promise<void> => {
        while (cursor < shellEntries.length) {
          const item = shellEntries[cursor]!;
          cursor += 1;
          const key = new Request(item.cleanUrl, { credentials: "same-origin" });
          const res = await fetchWithRetry(key);
          if (!res.ok || res.status !== 200) throw new Error(`SW shell fetch failed (${res.status}): ${item.relUrl}`);
          await cache.put(key, toTaggedResponse(res, item.tag));
        }
      };
      const count = Math.max(1, Math.min(SHELL_POOL_SIZE, shellEntries.length));
      await Promise.all(Array.from({ length: count }, () => worker()));

      // Only skip waiting on FIRST install so updates never swap MP3/HTML mid-play under an open tab;
      // updates activate on natural close/reopen or via Adult Corner "Frissítés" (SKIP_WAITING message).
      if (!self.registration.active) await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event: ExtendableEvent) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((k) => (k.startsWith(SHELL_PREFIX) && k !== SHELL_CACHE) || k.startsWith("workbox-precache"))
          .map((k) => caches.delete(k)),
      );
      // Drop media entries that no longer belong to the current build's manifest.
      const media = await openMediaCache();
      const stale = (await media.keys()).filter((request) => !byCleanUrl.has(request.url));
      await Promise.all(stale.map((request) => media.delete(request)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event: ExtendableMessageEvent) => {
  const data = event.data as { type?: string } | null;
  if (data?.type === "SKIP_WAITING") {
    event.waitUntil(self.skipWaiting());
  }
});

async function handleNavigation(): Promise<Response> {
  const cache = await openShellCache();
  const key = new Request(indexHtmlCleanUrl);
  const cached = await cache.match(key);
  if (cached) return cached;
  try {
    const fresh = await fetchWithRetry(new Request(scopeUrl, { credentials: "same-origin" }));
    const item = byCleanUrl.get(indexHtmlCleanUrl);
    if (fresh.ok) await cache.put(key, toTaggedResponse(fresh.clone(), item?.tag ?? BUILD_ID));
    return fresh;
  } catch {
    return new Response("Offline", { status: 503, statusText: "Offline" });
  }
}

async function handleAsset(cleanUrl: string, info: ManifestItem | undefined): Promise<Response> {
  const tag = info?.tag ?? BUILD_ID;
  const primary = info?.shell ? await openShellCache() : await openMediaCache();
  const secondary = info?.shell ? await openMediaCache() : await openShellCache();
  const key = new Request(cleanUrl);

  const cached = (await primary.match(key)) ?? (await secondary.match(key));
  if (cached && cached.headers.get("X-SW-Tag") === tag) {
    return cached; // Fast path: instant cache-first with matching build/revision tag.
  }

  try {
    // Conditional revalidation (ETag → tiny 304 when unchanged on server, fresh 200 when edited).
    const netInit: RequestInit = { credentials: "same-origin", cache: cached ? "no-cache" : "default" };
    const fresh = await fetch(new Request(cleanUrl, netInit));
    if (fresh.ok && fresh.status === 200 && !fresh.headers.has("content-range")) {
      const tagged = toTaggedResponse(fresh, tag);
      await primary.put(key, tagged.clone());
      return tagged;
    }
    return cached ?? fresh;
  } catch {
    if (cached) return cached; // Offline fallback to whatever version is cached.
    return new Response("Offline asset unavailable", { status: 503, statusText: "Offline" });
  }
}

self.addEventListener("fetch", (event: FetchEvent) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.headers.has("range")) return;

  if (req.mode === "navigate") {
    event.respondWith(handleNavigation());
    return;
  }

  const cleanUrl = url.origin + url.pathname;
  if (!cleanUrl.startsWith(`${url.origin}${scopePath}/assets/`)) return;
  const info = byCleanUrl.get(cleanUrl);
  event.respondWith(handleAsset(cleanUrl, info));
});

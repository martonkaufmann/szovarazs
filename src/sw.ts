/// <reference lib="webworker" />
// Custom Service Worker for Szóvarázs (built via vite-plugin-pwa injectManifest).
// Precaches every built JS/CSS/HTML asset, font, sprite, and voice/SFX/music
// clip so the installed PWA plays 100% offline. New versions WAIT until the
// next fresh launch or an explicit Adult-Corner "Frissítés" (skipWaiting).
import { cleanupOutdatedCaches, precacheAndRoute } from "workbox-precaching";

declare let self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Parameters<typeof precacheAndRoute>[0];
};

cleanupOutdatedCaches();
// Match navigations even when launched with query parameters (e.g. ?source=pwa
// or test flags) so the cached index.html always answers offline.
precacheAndRoute(self.__WB_MANIFEST, { ignoreURLParametersMatching: [/.*/] });

self.addEventListener("message", (event: ExtendableMessageEvent) => {
  const data = event.data as { type?: string } | null;
  if (data?.type === "SKIP_WAITING") {
    void self.skipWaiting();
  }
});

self.addEventListener("activate", (event: ExtendableEvent) => {
  event.waitUntil(self.clients.claim());
});

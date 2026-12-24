import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

// Tailscale (MagicDNS) + local hostnames for local device testing on the LAN/VPN.
// IP addresses are always accepted by Vite; DNS hostnames must be allowlisted.
const ALLOWED_HOSTS = [
  "bazzite.tailcf4b3a.ts.net",
  ".tailcf4b3a.ts.net",
  "bazzite",
  "bazzite.local",
  "localhost",
  "127.0.0.1",
];

// Pure static PWA. Relative base + relative manifest start_url/scope means the
// same dist/ works at https://<user>.github.io/szovarazs/ or any custom domain.
export default defineConfig({
  base: "./",
  server: {
    host: "0.0.0.0",
    allowedHosts: ALLOWED_HOSTS,
  },
  preview: {
    host: "0.0.0.0",
    allowedHosts: ALLOWED_HOSTS,
  },
  build: {
    target: "es2022",
    sourcemap: false,
    chunkSizeWarningLimit: 2400,
  },
  plugins: [
    VitePWA({
      strategies: "injectManifest",
      // Manifest icons live under public/assets/flaticon/icons/ and are already
      // precached by globPatterns; injecting them again without a revision would
      // throw Workbox's add-to-cache-list-conflicting-entries at SW startup.
      includeManifestIcons: false,
      srcDir: "src",
      filename: "sw.ts",
      injectRegister: false,
      registerType: "prompt",
      manifest: {
        name: "Szóvarázs",
        short_name: "Szóvarázs",
        description: "Játékos magyar olvasásgyakorlás 5–7 éveseknek. A szavak életre keltenek egy varázsvilágot!",
        lang: "hu",
        dir: "ltr",
        start_url: "./",
        scope: "./",
        id: "./",
        display: "fullscreen",
        display_override: ["fullscreen", "standalone"],
        orientation: "landscape",
        background_color: "#FFF4DE",
        theme_color: "#FFB454",
        categories: ["education", "games", "kids"],
        icons: [
          { src: "./assets/flaticon/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "./assets/flaticon/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "./assets/flaticon/icons/icon-192-maskable.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
          { src: "./assets/flaticon/icons/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      injectManifest: {
        rollupFormat: "iife",
        globPatterns: ["**/*.{js,css,html,woff2,png,mp3,json,svg}"],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
      },
      devOptions: { enabled: false },
    }),
  ],
});

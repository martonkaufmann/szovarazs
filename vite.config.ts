import path from "node:path";
import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";


/**
 * Inlines all built CSS into index.html <style> tags, converts boot icon and favicon
 * URLs into inline data URIs, and injects high-priority font preloads matching the
 * exact hashed woff2 URLs referenced by the inlined CSS. Eliminates FOUC (unstyled
 * flash) and external CSS/icon requests on the initial loading screen.
 */
function inlineShellPlugin(): Plugin {
  let rootDir = process.cwd();
  const iconDataUri = (fileName: string): string =>
    `data:image/png;base64,${readFileSync(path.join(rootDir, "public/assets/flaticon/icons", fileName)).toString("base64")}`;

  return {
    name: "szovarazs-inline-shell",
    enforce: "post",
    configResolved(config) {
      rootDir = config.root;
    },
    generateBundle(_options, bundle) {
      const htmlAsset = Object.values(bundle).find(
        (item): item is Extract<typeof item, { type: "asset" }> => item.type === "asset" && item.fileName.endsWith(".html"),
      );
      if (!htmlAsset) return;

      let html = String(htmlAsset.source);

      // Inline external stylesheet <link> tags; rewrite relative url(...) paths so
      // they resolve relative to index.html (document base) rather than assets/.
      html = html.replace(/<link\b[^>]*rel="stylesheet"[^>]*>/g, (tag) => {
        const hrefMatch = tag.match(/href="([^"]+)"/);
        if (!hrefMatch) return tag;
        const cleanHref = hrefMatch[1]!.replace(/^\.?\//, "");
        const cssAsset = Object.values(bundle).find(
          (item) => item.type === "asset" && item.fileName === cleanHref,
        );
        if (!cssAsset || cssAsset.type !== "asset") return tag;
        const cssDir = path.posix.dirname(cssAsset.fileName);
        const css = String(cssAsset.source).replace(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/g, (m, _q: string, url: string) => {
          if (/^(data:|https?:|\/|#)/i.test(url)) return m;
          const resolved = path.posix.normalize(path.posix.join(cssDir, url));
          return `url("./${resolved}")`;
        });
        return `<style>\n${css.replace(/<\/style/gi, "<\\/style")}\n</style>`;
      });

      // Inline initial boot icon <img> and favicon/apple-touch <link> images.
      html = html.replace(/(src=")\.\/assets\/flaticon\/icons\/([^"]+)(")/g, (_m, pre: string, file: string, post: string) => `${pre}${iconDataUri(file)}${post}`);
      html = html.replace(/(href=")\.\/assets\/flaticon\/icons\/([^"]+)(")/g, (_m, pre: string, file: string, post: string) => `${pre}${iconDataUri(file)}${post}`);

      // Font <link rel="preload"> matching exact emitted hashed woff2 URLs.
      const woff2Files = Object.values(bundle)
        .filter((item) => item.type === "asset" && item.fileName.startsWith("assets/baloo2-") && item.fileName.endsWith(".woff2"))
        .map((item) => item.fileName)
        .sort();
      const preloads = woff2Files
        .map((file) => `<link rel="preload" href="./${file}" as="font" type="font/woff2" crossorigin>`)
        .join("\n    ");
      html = html.replace(/<meta charset="UTF-8"\s*\/?>/i, (m) => `${m}\n    ${preloads}`);

      // Keep the emitted .css asset in bundle so Workbox's precache manifest entry
      // still points to a real file on disk; HTML no longer requests it via <link>.
      htmlAsset.source = html;
    },
  };
}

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
    inlineShellPlugin(),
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

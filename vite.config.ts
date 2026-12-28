import path from "node:path";
import { readFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";


/**
 * Inlines all built CSS into index.html <style> tags and converts boot icon and
 * favicon URLs into inline data URIs. Eliminates FOUC (unstyled flash) and external
 * CSS/icon requests on the initial loading screen. Fonts are system fonts (no woff2).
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

      // Keep the emitted .css asset in bundle so the SW manifest entry still points
      // to a real file on disk; HTML no longer requests it via <link>.
      // Add modulepreload for the entry JS bundle in <head> so the browser discovers and
      // downloads it immediately during HTML parse (instead of late body script discovery).
      const entryChunk = Object.values(bundle).find(
        (item): item is Extract<typeof item, { type: "chunk" }> => item.type === "chunk" && item.isEntry,
      );
      if (entryChunk) {
        const pre = `<link rel="modulepreload" crossorigin href="./${entryChunk.fileName}">`;
        html = html.includes(pre) ? html : html.replace(/<head>/i, `<head>
    ${pre}`);
      }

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
export default defineConfig(({ command }) => ({
  base: "./",
  // In dev serve Phaser's prebuilt minified ESM directly (1.5 MB vs 23.8 MB unminified+sourcemap),
  // cutting phone/LAN/VPN dev reload transfer by ~94% for the engine. Prod build unchanged.
  ...(command === "serve"
    ? {
        resolve: {
          alias: [
            { find: /^phaser$/, replacement: path.resolve(process.cwd(), "node_modules/phaser/dist/phaser.esm.min.js") },
          ],
        },
        optimizeDeps: { exclude: ["phaser"] },
      }
    : {}),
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
    // Serve Phaser's prebuilt minified ESM directly in dev (bypassing Vite's transform/sourcemap
    // middleware which otherwise appends ~7 MB inline source map to 1.5 MB of code).
    ...(command === "serve"
      ? [{
          name: "szovarazs-dev-min-phaser",
          configureServer(server: { middlewares: { use: (fn: (req: { url?: string }, res: { statusCode: number; setHeader: (k: string, v: string) => void; end: (b: Uint8Array) => void }, next: () => void) => void) => void } }) {
            const fileBuf = readFileSync(path.resolve(process.cwd(), "node_modules/phaser/dist/phaser.esm.min.js"));
            server.middlewares.use((req, res, next) => {
              const p = (req.url ?? "").split("?")[0];
              if (p === "/node_modules/phaser/dist/phaser.esm.min.js") {
                res.statusCode = 200;
                res.setHeader("Content-Type", "application/javascript; charset=utf-8");
                res.setHeader("Cache-Control", "no-cache");
                res.end(fileBuf);
                return;
              }
              next();
            });
          },
        }]
      : []),
    inlineShellPlugin(),
    VitePWA({
      strategies: "injectManifest",
      // Manifest icons live under public/assets/flaticon/icons/ and are already in
      // the SW manifest via globPatterns; avoid injecting duplicate entries.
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
        globPatterns: ["**/*.{js,css,html,png,mp3,json,svg}"],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
      },
      devOptions: { enabled: false },
    }),
  ],
}));

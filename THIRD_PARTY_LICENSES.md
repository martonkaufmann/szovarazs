# Third-party notices for Szóvarázs

Szóvarázs is a personal educational game. Its **original source code, layered SVG artwork, procedural sound effects and music loops** were created specifically for this project and live in this repository (`src/`, `art/`, `scripts/`).

Bundled third-party components that ship in the built PWA (`dist/`):

- **Phaser 4.3.0** — MIT License — © Phaser Studio Inc. — https://phaser.io
- **Workbox 7.4.1** (`workbox-precaching`, `workbox-core`, `workbox-build`) — MIT License — © Google LLC — https://developer.chrome.com/docs/workbox
- **Baloo 2** font (weights 600/700/800, Latin + Latin-Extended subsets, self-hosted `.woff2`) — **SIL Open Font License 1.1** — © The Baloo 2 Project Authors (Ek Type). The full license text is distributed in:
  - `public/licenses/OFL-Baloo-2.txt` (shipped in the PWA at `./licenses/OFL-Baloo-2.txt`)
  - `src/assets/fonts/OFL-Baloo-2.txt`

Development-only tools (not part of the distributed game):

- Vite, TypeScript, Vitest, Playwright, sharp, fontkit, `@fontsource/baloo-2`, `vite-plugin-pwa`, `@types/node` — each under its own open-source license (MIT / Apache-2.0 / BSD as declared by their packages).

All artwork, character designs (including Szikra the firefly), word lists, Hungarian script lines, sound effects and music loops are original to this project. No third-party stock illustrations, sample packs or commercial recordings are included. Human voice recordings made through the built-in studio belong to the person who records them.

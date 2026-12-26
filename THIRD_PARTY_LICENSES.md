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

## Flaticon graphics (local evaluation — NOT committed to git, license required before public deploy)

Word illustrations (80, including the 32 continent animal world), visible UI button icons, map/island icons (10 islands), the mascot bee Szikra (`347297`, Magnific, "Special Lineal color") and the PWA/favicon app icon are sourced from **Flaticon** (https://www.flaticon.com). Only selection **metadata** (numeric IDs, source page URLs, 512px CDN URLs, author names and license URL) is committed, in `art/flaticon-selection.json`.

- Source PNGs are fetched by `scripts/prepare-flaticon.mjs` into gitignored `.flaticon-cache/` and `public/assets/flaticon/` (neither directory is committed to git).
- Individual authors are recorded per item in `art/flaticon-selection.json` (e.g. Stickers, Magnific, Adorableninana, Meiliastudio, imaginationlol and others).
- License terms: https://media.flaticon.com/license/license.pdf — free Flaticon usage requires visible attribution (`designed by {Author} from Flaticon`) and forbids standalone file redistribution; premium/purchased licenses lift attribution requirements.

**Current status:** local graphic evaluation only, pending the maintainer's purchase of a Flaticon license. **Do not push this branch to GitHub or deploy the built PWA publicly before the license is purchased** (pushing `main` triggers `.github/workflows/deploy.yml`, which downloads these PNGs into `dist/` and publishes them on GitHub Pages).

Island backgrounds, ground patches, tracing glyphs, word lists, Hungarian script lines, sound effects and music loops are original to this project; Szikra the mascot is the Flaticon bee listed above. Human voice recordings made through the built-in studio belong to the person who records them.

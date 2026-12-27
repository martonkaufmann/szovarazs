# AGENTS.md — Szóvarázs guide for coding agents

## Project & owner context

**Szóvarázs** is an offline-first Hungarian reading PWA (Phaser `4.3.0`, Vite `8`, TypeScript ESM, Workbox `injectManifest` service worker) for children aged 5–7 who know their letters. It has 11 islands × 8 words (88 words, in order: Otthon, Állatok, Finomságok, Természet, Játékok, Ruhák, Iskola, Afrika, Dél-Amerika, Ázsia, Ausztrália), tracing, letter-ordering, word-to-picture matching, a sticker/word Album, an adult-gated parent corner, and two unlocked science explorers: **Solar System sky explorer** and **Earth's layers explorer**.

- Repo: `git@github.com:martonkaufmann/szovarazs.git` (`origin`), branch `main`.
- Live: `https://martonkaufmann.github.io/szovarazs/` (GitHub Pages via `.github/workflows/deploy.yml`).
- Deep architecture, feature rules, scientific sources and parent guide live in **`README.md`** (English technical guide + Hungarian parent guide). Read the relevant README section before changing a subsystem, and update both README sections when behavior or counts change.
- **Definition of done for feature/fix work** (established with this owner): local typecheck + unit tests + full Playwright suite green on production-checked builds → commit → push to `origin main` → GitHub Actions `build`, `e2e`, `deploy` green → live Pages verified serving the new bundle and new assets → reply with live site, commit and Actions run URLs.

## Code map & architecture conventions

| Path | Role |
| --- | --- |
| `src/main.ts` | Phaser game config & scene list registration. Default scale `Phaser.Scale.FIT` `1280×720`, parent `#game-root`, `fullscreenTarget: "app"`. `VITE_E2E === "1"` selects `Phaser.CANVAS` renderer and `smoothStep: false` for CI timing; prod uses `Phaser.AUTO` (WebGL). |
| `src/game/GameContext.ts` | Singleton `gameState`: save state (v2 schema, v1→v2 migration `mama`→`anya`, corrupt backup + write-before-delete), hotspot registry, `sceneContext` (`activeScene` comes from this), `sceneSnapshot` (`setSnapshot` replaces, `patchSnapshot` merges), `audio` (`AudioEngine`), `installTestHook()` exposing `window.__szovarazs` only in E2E/DEV. |
| `src/game/sceneNav.ts` | `criticalRefs`, `solarSystemRefs`, `earthLayersRefs`, `startSceneWarm` / `restartSceneWarm` (warm textures before scene switch so screens never flash blank), prefetch helpers. |
| `src/game/assetLoader.ts` | `loadImages` / `loadImageAsset` / `preloadInBackground` share a single `inFlight` promise map keyed by texture key; results land straight in `TextureManager` (not scene `LoaderPlugin`, so scene shutdown cannot orphan loads). |
| `src/game/scenes/` | `BootScene` (mascot + 9 UI icons + 5 FX sprites = 15 images; warms map overview then starts `Map`), `MapScene`, `IslandScene`, `IslandGameScene` (unified tracing/matching/ordering gameplay), `StickerAlbumScene`, `SolarSystemScene`, `EarthLayersScene`. |
| `src/game/ui.ts` | Shared UI: `addIconButton` (`pulse` opt, interactive circle `0.46*size`, hotspot `0.48*size`, fires on `GAMEOBJECT_POINTER_DOWN`), `addCard` / `drawCard` (exported — redraw card graphics in place without recreating container), `hotspot`, `txt`, `setPageBackdrop`. |
| `src/logic/`, `src/data/` | Pure, Phaser-free TypeScript modules (unit-tested directly in Node with Vitest). Never import Phaser into pure layout/math modules (use `import type Phaser` only if types are unavoidable, or none). |
| `src/game/scenes/BootScene.ts` + `index.html` | Inline boot shell (inlined CSS, data-URI icons, zero web-font requests). Boot splash `#boot-loader` removed only after Map has rendered 2 rAFs. |

**TypeScript rules (strict `tsconfig.json`):** `noUncheckedIndexedAccess: true` (array/record indexing yields `T | undefined` — guard or assert with reason), `verbatimModuleSyntax: true` (use `import type` for type-only imports), `allowImportingTsExtensions: true` (relative imports include `.ts`, e.g. `./rng.ts`).

**Scale-mode convention (important when touching scenes):**
- `Map`, `SolarSystem`, `EarthLayers` use full-viewport `Phaser.Scale.EXPAND` (`this.scale.scaleMode = Phaser.Scale.EXPAND`, `displaySize.setAspectMode(Phaser.Scale.NONE)`, `setGameSize(1280, 720)`, `cameras.main.setSize(scale.width, scale.height)`). In EXPAND, logical `scale.width ≥ 1280` and `scale.height ≥ 720` (e.g. `1280×800` on 16:10, `1706×720` on 21:9, `1280×960` on 4:3) with square logical pixels filling 100% of the screen.
- Every EXPAND scene **must** restore `FIT` on `SHUTDOWN` (`restoreFixedViewport()` in Map/SolarSystem/EarthLayers), unregister `Phaser.Scale.Events.RESIZE` listener on `SHUTDOWN`, and handle `RESIZE` via a `layout*()` method that repositions existing GameObjects rather than recreating containers.
- Other scenes (`Island`, `IslandGame`, `StickerAlbum`) assume centered `1280×720` `FIT`.

**Hotspots & snapshots (test contract):**
- Register clickable regions with `hotspot(this, { id, x, y, r, meta })` and keep them in sync inside `layout*()` (`hotspot` re-registering an existing id overwrites its entry cleanly). Action buttons that only make sense after a selection should register their hotspots only when enabled and `gameState.removeHotspot(id)` when hidden.
- Call `syncSnapshot()` (`gameState.setSnapshot(...)`) **at the end of `create()` and after layout/selection changes** — `activeScene` updates early in `create()`, so forgetting this leaves `getState().scene` holding the previous scene's fields.

## Hard product & UX requirements (owner's explicit decisions)

1. **Instant map-first boot, system fonts, never blank.**
   - Boots straight into `Map` (no Title/wake screen). Inline shell shows text immediately; use the single system font stack (`system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`) everywhere — zero `@font-face`, zero web-font links or visibility gating (`tests/systemFonts.test.ts`, `initialLoad.spec.ts` enforce this).
   - Screens never flash blank. Warm target textures (`startSceneWarm` or explicit `await loadImages(...)`) **before** leaving the current screen; held/slow downloads must leave the current screen live and interactive until textures are ready.
   - Browser Back/Forward never changes screens or URL (`navigationLock`). Keep URL query untouched on navigation.

2. **Ambient audio always yields to the child.**
   - All ambient greetings (`ui:map_greeting`, `album` greeting, `space:intro`, `earth:intro`) use a `setTimeout`/`time.delayedCall` timer cancelled on first scene `pointerdown` and play with `{ interrupt: false }`. User-triggered voices use `{ interrupt: true }` (`AudioEngine.playVoice` voice tokens prevent stale async loads from cutting off newer speech).
   - Never block boot or navigation on `AudioContext.resume()` (it may never resolve or throw on iOS/restricted contexts — covered by `resilience.spec.ts`).
   - Map plays ocean ambience `setMusic("map", { volumeScale: 0.65 })`; sky and Earth-interior explorers pause music (`setMusic(null)`) so spoken facts stay clear; returning to `Map` restarts it in Map `create()`.

3. **Map HUD exact placements & motion (owner-requested, do not revert):**
   - **Telescope** (`icon: "telescope"`, hotspot `solar-system-button`): anchored at **`mapHudLayout.sky` = `{ x: Math.round(width / 2), y: height - 68 }` (bottom-center)**, scatter exclusion `[hud.sky, 148]`.
   - **Album book** (`icon: "album"`, hotspot `album`, shows unlocked stickers/words): **`pulse: false`** — owner explicitly asked to remove its pulsing. Keep it still.
   - **Earth's layers icon** (`icon: "earth_layers"`, hotspot `earth-layers-button`): `mapHudLayout.layers` = `{ x: width - 320, y: height - 68 }` (open ocean bottom-right-left of mascot, ≥296px clear of island scatter on all tested viewports; `islands.ts` `mapPos` derives from `mapReferencePosition`, so scatter changes stay consistent with `islands.ts` automatically).

4. **Full-bleed responsive explorers & clean geometry.**
   - Sky and Earth explorers fill all available viewport space (`EXPAND`, no FIT letterbox bars) and relayout live on resize (non-overlap and clearance assertions run at multiple aspect ratios in unit tests: `1280×720`, `1280×800`, `1706×720`, `1280×960`, etc.).
   - Card containers that are tweened by `revealUi` must **not** be destroyed/recreated on resize — redraw card graphics in place with `this.cardHandle.g.clear(); drawCard(this.cardHandle.g, w, h, opts)`. Destroying a container mid-tween leaves the new container stuck at alpha ≈ 0 (bug we hit and fixed).
   - Avoid floating-point `-0` in pure math helpers (`return value === 0 ? 0 : value`) because Vitest `toBe(0)` uses `Object.is`.

5. **Solar system specifics:**
   - Pure layout: `computeSolarLayout(W, H)` in `src/logic/solarLayout.ts` — 13 bodies (`CELESTIAL_BODIES` in `src/data/solarSystem.ts`: Nap + 8 planets + Hold, kisbolygó-öv, Halley-üstökös, Bennu). Nested homothetic non-crossing orbit ellipses (`orbitRx`, `orbitRy`), all hit circles ≥20px spare gap beyond `r1+r2`, and collision-free label pill rects (drawn pill size must equal reserved `labelW`/`labelH`).
   - **Belt (`kisbolygó-öv`):** slim (`≤30%` of Mars–Jupiter radial gap; ~42% slice at center), **widely spread along the orbit arc** (not bunched in one clump, not a straight vertical line) on 2 concentric tracks in the Mars–Jupiter annulus. Every pebble stays well outside **every non-belt body hit circle** (`s.r + size/2 + 12`) and outside label rects so it never looks on a collision path with Moon or planets. Unit tests lock radial thinness, hit-circle clearance, vertical/angular spread and presence of rocks in every vertical third — run them after any belt tweak and **inspect screenshots visually** for arch curvature.
   - **Spoken planet ordinals:** every planet's spoken facts state its distance order from the Sun using `PLANET_ORDINAL_HU` (`első`…`nyolcadik`), backed by `planetOrder` and card subtitle `N. bolygó a Naptól` (`selectedOrder` in snapshot). Keep ordinals in regenerated text.

6. **First-person camera transitions (no abrupt scene switches for explorers):**
   - Sky: `panUpToSky` / `panDownToMap` (`src/game/skyTransition.ts` + `src/logic/skyPanMath.ts`) — upward pinhole pitch `α: 0 → +2·halfFov` (56°).
   - Earth: `diveDownToEarthLayers` / `riseUpToMap` (`src/game/earthDiveTransition.ts` + `src/logic/earthDiveMath.ts`) — downward pitch `α: 0 → −2·halfFov` (islands rise off top, Earth interior rises from below; `earthDive` snapshot field is `"down" | "up" | null`).
   - Shared pattern: warm textures via `loadImages` first (map stays live), snapshot outgoing Map once via `game.renderer.snapshot`, build pure target sky/interior canvas **without** HUD card/labels, render with **inverse full-bleed scanline bands** (`BAND_PX = 3`) onto a Phaser `CanvasTexture` `Image` at depth `10000` inside the outgoing scene (works in WebGL and Canvas 2D, ~60fps, no DOM overlay z-index/letterbox issues). Glow envelope `sin(π·p)` is 0 at both endpoints. Landing frame is pixel-aligned with target scene (sky reuses `computeSolarLayout`; Earth shares `drawEarthCrossSection` in `src/game/earthCrossSectionArt.ts` for both scene `CanvasTexture` and pan canvas); switch scene with `{ revealUi: true }` and fade HUD in over `420ms`.
   - Cleanup runs on scene `shutdown` (removes overlay image + canvas texture, resets `activePan`/`activeDive`, restores input) and keep overlay visible until scene `SHUTDOWN` so Phaser's queued scene switch never exposes an unpainted frame. Downward return checks viewport size against cached Map frame; if resized while inside explorer, falls back to direct `scene.start("Map")` cleanly.

7. **Spoken Hungarian & scientific accuracy:**
   - Write child-friendly, natural Hungarian facts; numbers spoken cleanly. Verify with `espeak-ng -v hu -x -q "<text>"` (prints exact phonemes). Known eSpeak Hungarian traps we verified:
     - Digit ranges with `-` or `–` read **"mínusz"** → write `"5 és 10 km"` / `"4000 és 5500 fok között"`.
     - `°C` reads `"fok cé"` and `°C-on` reads `"fok cé-on"` → write **`fok`** (`Celsius-fok` also mispronounces `s` as `sh` — avoid).
     - Avoid `GPa` (`gp'A` letter-salad) → use `légköri nyomás`; avoid `kb.` if reading text for kids (it spells `ka-bé` — `körülbelül` is clean); avoid `%` with suffix (`84%-a` drops suffix) → `84 százaléka`.
     - Hungarian sandhi `az` before vowel-initial numbers is not automatic → write `az 1300` explicitly. Decimal `3,6` reads `három egész hat-tized` cleanly. For planet facts keep digits out (`solarSystem.test.ts` enforces no `[\d°%]` for space facts); Earth-layer facts allow verified digits and reject hyphen digit ranges.
   - Keep scientific facts **up to date** (search current literature via `websearch`, prefer USGS/Nature/GRL/JGR/PNAS/reviews from 2024–2026, state model uncertainty honestly with `"körülbelül"` / `"lehet"` / `"szerint"` rather than false precision). Cite sources in `README.md` and module header comments (`src/data/earthLayers.ts` documents all Earth's layers sources). Never revive debunked claims like "inner core always spins faster than Earth" or "asthenosphere is a magma ocean".

## Assets, voice & provenance rules

- **Commit built PNGs/MP3s directly; keep repo dependency/script list clean.** `sharp`, asset generation scripts, `scripts/` and `art/` directories were intentionally removed earlier. Do **not** add `sharp` to repo `package.json` or recreate `scripts/` or `art/` in the repo. Generate assets in one-off scripts under `/tmp` (and temporary voice scripts in `node_modules/.cache`), committing only outputs (`package.json` and `package-lock.json` should show empty `git diff` for asset work).
- **One-off `sharp`:** if `sharp` is not installed, install it in an isolated temp folder (e.g. `/tmp/opencode/<task>/`) and run Node scripts with `cwd` inside that folder so `import sharp from "sharp"` resolves by normal package resolution.
- **Flaticon workflow (project holds a purchased license):**
  - `webfetch` of `flaticon.com` pages and search pages is blocked by Cloudflare. Instead find IDs/slugs via `websearch` (`site:flaticon.com "..."`) and download 512px PNGs directly from `https://cdn-icons-png.flaticon.com/512/<Math.floor(id/1000)>/<id>.png` with header `User-Agent: Mozilla/5.0` (works reliably).
  - Always make a contact sheet with `sharp` in `/tmp` and view it (`read` image) to verify style family cohesion (our space family is `Universe` lineal-color `12665xx`; button icons live in `public/assets/flaticon/ui/`).
  - Add provenance rows to `CREDITS.md` with verified ID, slug URL and verified author/pack only — write `See source page` when author is not explicitly verified (never invent author names). `mascot.test.ts` checks existing mascot provenance (`347297`, `Magnific`) — keep existing rows intact.
- **Original backgrounds** (`bg/space.png`, `bg/earth_layers.png`) are committed 1280×720 PNGs and checked by `tests/assetIntegrity.test.ts` (≥4000 B, valid PNG). New UI icons must be added to `BootScene` `UI_ICONS` and to the icon list in `tests/assetIntegrity.test.ts`.
- **Voice pipeline (eSpeak placeholders, 369 clips at time of writing):**
  - `src/data/clipScript.ts` `ALL_CLIPS` is the single source of truth (`PHONEME_CLIPS` 38 + `WORD_CLIPS` 264 + `UI_CLIP_DEFS` 8 + `SPACE_CLIPS` 40 + `EARTH_CLIPS` 19 = **369**). `tests/assetIntegrity.test.ts` checks every `ALL_CLIPS` entry against `public/assets/audio/manifest.json` and committed MP3s. When adding clips, update hardcoded totals in `tests/curriculum.test.ts` and `tests/solarSystem.test.ts`.
  - Synthesis parameters matching all existing phrase clips: `espeak-ng -v hu -s 136 -p 62 -w out.wav "<text>"`, then `ffmpeg` filter `silenceremove` both ends (`-45dB`) + `loudnorm=I=-18:TP=-2:LRA=11` + 6–8ms fades, encoded `libmp3lame -b:a 64k -ar 44100 -ac 1` (exact ffmpeg `-af` string: `"silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.02,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03,areverse,loudnorm=I=-18:TP=-2:LRA=11,afade=t=in:st=0:d=0.006,areverse,afade=t=in:st=0:d=0.008,areverse"`; measure `durationSec` via `ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1` and write `manifest.clips[key] = { file, source: "placeholder", category, text, durationSec }` ordered by `ALL_CLIPS` as `{ version: 1, clips: ordered }`).
  - Keep existing valid clips' files and manifest entries **untouched** when adding new ones; when changing text of existing clips, re-synthesize only those changed keys and update their `text`/`durationSec` in `manifest.json`. Keep `source: "human"` recordings never overwritten.
  - Runtime voice must go through `AudioEngine.playVoice(key, { interrupt })` (reads `manifest.json`), which handles suspended contexts, request tokens and offline precached URLs.

## Testing & verification playbook

Commands (`package.json` is source of truth):

```bash
npm run typecheck    # tsc --noEmit
npm test             # vitest run (119 unit tests across 19 files at time of writing)
npm run build        # tsc --noEmit && vite build (production PWA, no test hooks)
npm run build:e2e    # VITE_E2E=1 production build with __szovarazs test hook and Phaser.CANVAS
./node_modules/.bin/playwright test   # 42 E2E tests, 1 worker, retries 0, port 4173
```

**Local execution traps (all learned from real failures here):**
- Run Playwright via **`./node_modules/.bin/playwright test`**, not `npx playwright test` (`npx` sets `CI=true`, enabling retries and different workers).
- `playwright.config.ts` starts `vite preview` on **port 4173** with `reuseExistingServer: false`. Never run two builds or Playwright runs in parallel against the same checkout, and make sure port 4173 is free first. Run the full verification chain **sequentially in one script** in a background shell (`timeout: 600000`), and never chain `set -euo pipefail` with `grep -v` (returns exit 1 on zero matches — use Python for assertions).
- **Leave the user's dev server alone:** `npm run dev` runs on `http://localhost:5173/` for the owner. Do not kill it; verify it returns HTTP 200 at the end of your verification script. (If `node_modules` ever needs reinstalling, `npm ci` preserves `package-lock.json`.)
- **Production build gate:** after `npm run build`, run a Python check that (a) every `url:` referenced in `dist/sw.js` exists in `dist/` and compute exact total bytes (`MiB` and `MB`) for README, (b) `dist/assets/index-*.js` contains zero `__szovarazs*` occurrences other than `__szovarazsReady`, and (c) fill README's exact counts (unit tests, E2E tests, `ALL_CLIPS` total, Boot image count/KiB, precache count/size, JS MB/gzip KB — use Python `gzip.compress` for exact gzip bytes). After full E2E run on the E2E build, run a final clean `npm run build` so `dist/` is production-clean.
- **Visual verification is mandatory:** automated tests pass for ugly layouts. Save screenshots via `snap(page, ...)` (written to `artifacts/screenshots/*.png`) or Playwright `page.screenshot` to `/tmp`, and **view them with the `read` tool** — check at 1280×720, 16:10 (`1440×900` or `1280×800` logical), ultrawide (`2560×1080`) and 4:3 (`1024×768`). Past owner feedback came purely from looking: crammed letterboxed sky, straight-line belt, thick belt near Moon, bunched asteroids, text under buttons. Never `read` a screenshot file in parallel with the shell command that creates it (parallel tool calls race — write/capture first, read next turn).
- **Testing camera pan transitions:** assert motion via `getState().scene.skyTilt` / `earthDive` and `activeScene` using `expect.poll`, capture mid-pan screenshots, then `waitScene` and assert pan field returns `null` and music/state settle. In held-image tests, register `context.route` before `page.goto` (background `preloadInBackground` shares the same `inFlight` promise, so it holds too), assert map stays active with pan field `null` after ~700ms, release gate, then `expect.poll` for pan start and `waitScene`. Never write `waitForFunction(() => !document.getElementById(...))` before an element is created — it resolves immediately and races.

## Git, worktrees, push & CI/CD release steps

1. **Stage deliberately.** `.gitignore` ignores `node_modules` (no trailing slash, matching both directories and symlinks). If using a temporary git worktree, **never** place a `node_modules` symlink inside it before `git add -A` — `.gitignore` previously only had `node_modules/`, which let a `120000` symlink be committed, breaking checkout on runners. Even with updated `.gitignore`, prefer explicit `git add <paths>` and verify `git status --short` before committing and `git ls-files | grep node_modules` is empty after. Clean up worktrees by unlinking any symlinks inside first, then `git worktree remove`.
2. **Push via SSH:** `git push origin main` (`git@github.com:martonkaufmann/szovarazs.git` configured — pushes over SSH without OAuth `workflow`-scope errors). Leave `.github/workflows/deploy.yml` untouched (the local `gh` OAuth token lacks `workflow` scope; editing workflows via HTTPS token would fail).
   - Wi-Fi uplink can be slow: run `git push` in background (`background: true`, `timeout: 590000`) and **never kill or poll** it — the harness notifies on completion. Also avoid long chains that mix a push with an immediate dependent CI lookup in the same step if push could time out.
3. **Watch GitHub Actions in background without polling:**
   - Find run ID for exact pushed SHA via `gh run list --branch main --event push --limit 10 --json databaseId,headSha --jq ...` (retry loop up to ~60s for GitHub to register the run).
   - Start `gh run watch <run-id> --exit-status --compact` as its **own** background task (`timeout: 590000`) so push time never eats its budget. Do not sleep, poll logs or check status while waiting — end your turn and resume on the completion notification.
   - If a bad push triggers a broken CI run and you push a fix, cancel the obsolete run (`gh run cancel <id>`) so it cannot interfere and doesn't waste CI minutes.
   - Confirm final run JSON shows `conclusion: "success"` for `build`, `e2e` and `deploy` jobs.
4. **Verify live GitHub Pages:**
   - Fetch `https://martonkaufmann.github.io/szovarazs/?cb=<timestamp>` in a retry loop (Pages CDN propagation takes seconds to ~30s) until `assets/index-*.js` matches your local clean `npm run build` `dist/index.html` hash.
   - Send `HEAD` requests (HTTP 200 + sane `Content-Length`) for the new bundle and every new/changed static asset (backgrounds, icons, sample new MP3s) and check live `assets/audio/manifest.json` clip count if audio changed.
   - Then report concise results with links: live site, commit (`https://github.com/martonkaufmann/szovarazs/commit/<full-sha>`), Actions run URL and repo URL.

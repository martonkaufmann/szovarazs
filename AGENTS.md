# AGENTS.md — Szóvarázs coding-agent guide

Agent operating rules, owner UX decisions, non-obvious traps and release workflow. For subsystem architecture, commands, exact test/size counts, curriculum rules and scientific citations, read **`DEVELOPMENT.md`** — do not duplicate those specifications here.

## Documentation map (owner's explicit boundary — keep clean)

- **`README.md` — general information about the game only, written entirely in Hungarian (zero English text).** The owner explicitly requires no English text anywhere in `README.md` — including headings, descriptions, credits and documentation links (filenames and URLs stay as-is, labels Hungarian; proper brand names like Chrome/Android/Flaticon are fine). Do **not** put build/test commands, project structure, architecture details, test counts, bundle sizes or developer setup instructions into `README.md`.
- **`DEVELOPMENT.md` — all development & maintainer documentation.** Architecture/gameplay rules, pinned versions, commands, project structure, HUD anchor details, curriculum gates, audio choreography, voice/Flaticon pipelines, explorer specs, scientific citations, PWA/scale modes, **exact test counts and bundle/precache sizes**, CI/deploy notes. Keep this the single source of truth for counts and sizes and update them there after changes.
- **`AGENTS.md` — agent rules & workflows** (this file). Reference `DEVELOPMENT.md` sections by name instead of copying long specs into this file.
- **`CREDITS.md` — per-icon Flaticon IDs, authors and URLs.** Keep existing rows intact (`mascot.test.ts` checks mascot provenance `347297`, `Magnific`); add verified rows only.

## Project context & definition of done

**Szóvarázs** is an offline-first Hungarian reading PWA (Phaser `4.3.0`, Vite `8`, TypeScript ESM, Workbox `injectManifest`) for children aged 5–7 who know their letters: 11 islands × 8 words (88 words: Otthon, Állatok, Finomságok, Természet, Játékok, Ruhák, Iskola, Afrika, Dél-Amerika, Ázsia, Ausztrália), tracing / letter ordering / picture matching, sticker Album, adult-gated parent corner, and two unlocked science explorers (**Solar System** and **Earth's layers**).

- Repo: `git@github.com:martonkaufmann/szovarazs.git` (`origin`), branch `main`. Live: `https://martonkaufmann.github.io/szovarazs/`.
- **Definition of done for feature/fix work:** local typecheck + unit tests + full Playwright suite green on production-checked builds → commit → push to `origin main` → GitHub Actions `build`, `e2e`, `deploy` all green → live Pages verified serving the new bundle and new assets → reply with live site, commit and Actions run URLs.
- **Read before editing a subsystem:** the matching `DEVELOPMENT.md` section (gameplay/audio rules, explorer specs, PWA/scale modes) plus its pure module and unit test file.

## Code & architecture quick map (full details in `DEVELOPMENT.md`)

- `src/main.ts` — Phaser config & scene list. `VITE_E2E === "1"` uses `Phaser.CANVAS` and `smoothStep: false`; prod uses `Phaser.AUTO`.
- `src/game/GameContext.ts` — `gameState` singleton: v2 save/migration, hotspot registry, `sceneContext` (`activeScene`), `sceneSnapshot`, `audio`, `installTestHook()` (`window.__szovarazs` only in E2E/DEV).
- `src/game/assetLoader.ts` — `loadImages`/`ensureImages` (foreground, never queued) and `updateBackgroundPrefetch` (priority background pool) share `inFlight` and write textures to `TextureManager` (not scene `LoaderPlugin`); `"http"` items warm HTTP/SW cache via `fetch`. `src/logic/prefetchPlan.ts` — pure `computePrefetchPlan`. `src/game/sceneNav.ts` — `startSceneWarm`, `promoteIslandPrefetch` and target ref lists. Details in `DEVELOPMENT.md` → "Performance, priority prefetch & dev-server speed".
- `src/game/scenes/` — `BootScene`, `MapScene`, `IslandScene` (non-barren hub), `IslandGameScene` (unified gameplay), `StickerAlbumScene`, `SolarSystemScene`, `EarthLayersScene`. `src/game/ui.ts` — `addIconButton` (`pulse` opt, fires on `GAMEOBJECT_POINTER_DOWN`), `addCard`/`drawCard`, `hotspot`, `txt`, `setPageBackdrop`.
- Pure logic/data in `src/logic/` and `src/data/` must stay **Phaser-free** so Vitest runs them directly in Node.
- **Strict TypeScript:** `noUncheckedIndexedAccess` (indexing gives `T | undefined`), `verbatimModuleSyntax` (`import type` for types), imports include `.ts` extension.

**Scale-mode contract:** `Map`, `SolarSystem`, `EarthLayers` use `Phaser.Scale.EXPAND` (`displaySize` aspect `NONE`, `setGameSize(1280, 720)`) filling 100% of viewport; each **must** unregister its `Scale.Events.RESIZE` handler and restore `FIT` (`scaleMode`, aspect `FIT`, `setGameSize(1280, 720)`) on `SHUTDOWN`. `Island`, `IslandGame`, `StickerAlbum` assume centered `1280×720` `FIT`.

**Hotspots & snapshot test contract:** keep `hotspot(...)` entries in sync in `layout*()` and `gameState.removeHotspot(id)` when a contextual button hides. Call `syncSnapshot()` (`gameState.setSnapshot`) at the end of `create()` and after layout/selection changes — `activeScene` changes early in `create()`, so omitting initial snapshot sync leaves `getState().scene` holding stale fields from the previous scene.

## Owner UX & product decisions (do not revert)

1. **Instant map-first boot, system fonts, never blank.** Boots straight into `Map` (no Title screen); single system font stack, zero web fonts or visibility gating. Warm target textures **before** switching scenes so held downloads never blank or freeze the current screen. Browser Back/Forward never changes screen or URL.
2. **Ambient audio yields to the child.** Ambient greetings (`ui:map_greeting`, album greeting, `space:intro`, `earth:intro`) cancel their pending timer on first scene `pointerdown` and play `{ interrupt: false }`; user taps use `{ interrupt: true }`. Never block boot/navigation on `AudioContext.resume()`. Map plays `music:map` (`volumeScale: 0.65`); explorers pause music and Map restarts it on `create()`.
3. **HUD placement & consistency (exact rules; values in `DEVELOPMENT.md` "HUD anchors & cross-screen consistency"):**
   - **Telescope** is **bottom-center** (`mapHudLayout.sky` = `Math.round(width/2)`, `height − 68`).
   - **Album book** has **`pulse: false`** everywhere (`MapScene` and `IslandScene` — owner explicitly removed its pulsing).
   - **Book & bee consistency:** `MapScene` and `IslandScene` share `mapHudLayout.album` / `mapHudLayout.mascot` and `HUD_BOOK_ICON_SIZE` — **book bottom-left, bee bottom-right** (locked by `tests/e2e/hudConsistency.spec.ts`).
   - **Earth's layers icon** sits at `mapHudLayout.layers` (`width − 320`, `height − 68`, open ocean clear of islands).
   - `islands.ts` `mapPos` derives from `mapReferencePosition` (`mapScatterPositions`), so scatter changes stay consistent automatically — still run `tests/mapLayout.test.ts` for clearances.
4. **Full-bleed responsive explorers & safe relayout.** Sky and Earth explorers fill 100% of viewport and relayout on `RESIZE` without overlapping hit circles or labels. **Redraw tweened card graphics in place (`drawCard`) — never destroy/recreate a card container that is a target of an active `revealUi` tween** (recreated container gets stuck at alpha ≈ 0). Return `0` instead of `-0` in pure math helpers (Vitest `toBe(0)` uses `Object.is`).
5. **Solar system:** `computeSolarLayout(W, H)` gives nested non-crossing ellipses and collision-free label rects (drawn pill size = `labelW`/`labelH`). **Belt:** slim (`≤30%` radial thickness), widely spread along the orbit arc (not bunched, not straight) on 2 tracks between Mars & Jupiter orbits, with every pebble outside every non-belt **hit circle** and label rect. **Planet ordinals:** every spoken planet fact includes its `PLANET_ORDINAL_HU` word and card shows `N. bolygó a Naptól`.
6. **First-person camera transitions** (`skyTransition.ts`, `earthDiveTransition.ts` — full spec in `DEVELOPMENT.md`): warm textures on live map → snapshot Map → render pure target sky/interior (no HUD card/labels) via inverse full-bleed scanlines on a scene `CanvasTexture` at depth `10000` with `sin(π·p)` seam glow envelope → land pixel-aligned on target scene with `{ revealUi: true }` HUD fade-in. Keep overlay until scene `shutdown` cleanup (never remove overlay synchronously on `scene.start`, which can leave an unpainted frame between queued scene switches); `riseUpToMap` falls back to direct `scene.start("Map")` when viewport changed during visit.
7. **Spoken Hungarian & up-to-date science:** child-friendly natural Hungarian; **phoneme-verify every line with `espeak-ng -v hu -x`** using the eSpeak rules in `DEVELOPMENT.md` → "Voice & audio assets" (never digit-hyphen ranges → `és`, `fok` not `°C`, avoid `GPa`/`Celsius-fok`/`kb.`, explicit `az` before vowel digits). Facts must reflect current verified science (2024–2026 literature where relevant, cited in `DEVELOPMENT.md` and module headers), state model uncertainty honestly (`"körülbelül"`/`"lehet"`/`"szerint"`), and never revive debunked claims ("inner core always spins faster", "asthenosphere is a magma ocean").

## Performance requirement (standing rule for ALL work)

Performance is a first-class requirement in **every** feature, fix, asset or content change — especially for children loading or reloading on phones over LAN, Wi-Fi or Tailscale, and on the dev server (`localhost:5173`). Never regress load/reload time, time-to-interactive-map, memory footprint or offline reliability to add a feature.

- **Keep the critical boot path tiny:** first screen only (Map first-frame textures + Boot sprites + small shell). Never add all-stage sprites, trace PNG sets, full-island word/patch sets or MP3 libraries to `criticalRefs` / Boot-blocking loads. New Map HUD icons belong in shell-sized UI icons; large explorer art warms in Tier 3.
- **Warm in the owner's priority tiers** (`src/logic/prefetchPlan.ts` → "Performance, priority prefetch & dev-server speed" in `DEVELOPMENT.md`): Tier 1 active unfinished (1–4 pt) islands most recently played first → Tier 2 other unlocked islands (0-pt first, then 5-pt) → Tier 3 everything else. Background work goes through the shared bounded scheduler (`updateBackgroundPrefetch`, low priority, deferred until after first paint), **never** competing `preloadInBackground` loops or unbounded parallel downloads.
- **Choose cache target deliberately:** scene textures needed immediately → `TextureManager` (`"texture"`, bounded keys); trace glyph PNGs, MP3 voice/SFX and off-screen island sprites → HTTP/Service Worker cache (`"http"` `fetch`). **Never** decode warm MP3s into `AudioEngine` `AudioBuffer`s in bulk (PCM RAM blows up) or push hundreds of trace PNGs into `TextureManager` (defeats its rolling window).
- **Service Worker:** keep `src/sw.ts` install fast (parallel compact-shell precache, `skipWaiting()` only on first install, `clients.claim()` on activate, persistent `szovarazs-media-v1` media cache preserved across updates with revision/build tags). Never reintroduce Workbox sequential `precacheAndRoute` of ~900 files or wipe media cache on every SW update.
- **Dev server (`localhost:5173`):** keep the dev-only minified Phaser serving path in `vite.config.ts` intact (never let Vite inline multi-MB source maps for Phaser in dev). Verify reload times on LAN (30ms / 20Mbps) and Tailscale-like (80ms / 10Mbps) profiles with cache disabled when touching boot/loading/asset code; record measured numbers in `DEVELOPMENT.md`.

## Assets & voice guardrails

- **Commit PNGs and MP3s directly.** Keep `sharp`, asset scripts, `scripts/` and `art/` out of the repo (`package.json` and `package-lock.json` diffs stay empty). Run generation scripts one-off in `/tmp` or `node_modules/.cache`; if using `sharp`, install/run it in an isolated `/tmp` folder and resolve it by normal package import from that `cwd`. Full Flaticon download/URL/provenance pipeline is in `DEVELOPMENT.md` → "Flaticon & art asset pipeline" (Flaticon HTML blocks `webfetch`; use `websearch` for IDs/slugs and direct `cdn-icons-png.flaticon.com/512/<floor(id/1000)>/<id>.png` with `User-Agent: Mozilla/5.0`; view a `/tmp` contact sheet to check family style; never invent author names).
- New UI icons go in `public/assets/flaticon/ui/`, `BootScene` `UI_ICONS` and `tests/assetIntegrity.test.ts` icon list; new backgrounds must pass `assetIntegrity.test.ts` size/format checks.
- **Voice:** `ALL_CLIPS` (`src/data/clipScript.ts`) is the single clip inventory; `AudioEngine.playVoice(key, { interrupt })` is the only runtime playback path. Exact eSpeak/ffmpeg flags, `manifest.json` format and rules for keeping existing/`"human"` clips untouched are in `DEVELOPMENT.md` → "Voice & audio assets". Update clip count assertions in `tests/curriculum.test.ts` and `tests/solarSystem.test.ts` if `ALL_CLIPS` length changes.

## Testing & local verification playbook

Run from `package.json` scripts; exact current test/size counts live in `DEVELOPMENT.md` (keep updated there):

```bash
npm run typecheck    # tsc --noEmit
npm test             # Vitest unit + committed-asset integrity tests
npm run build        # typecheck + clean production PWA build → dist/
npm run build:e2e    # VITE_E2E=1 build with __szovarazs test hook and Phaser.CANVAS
./node_modules/.bin/playwright test
```

**Local traps learned from real failures here:**
- Use **`./node_modules/.bin/playwright test`**, never `npx playwright test` (`npx` sets `CI=true`, enabling retries/different workers).
- Playwright `webServer` uses **port 4173** (`reuseExistingServer: false`). Run builds and E2E **sequentially in one script**, never in parallel shells sharing `dist/` or port 4173. Run the full chain in one background shell (`timeout: 600000`). Under `set -euo pipefail`, avoid `grep -v` filters returning zero lines (use Python assertions).
- **Leave the owner's dev server on `http://localhost:5173/` running** — never kill it; assert HTTP 200 at the end of your verification script.
- **Production build gate:** after `npm run build`, run Python checks that every `url:` in `dist/sw.js` exists in `dist/`, `dist/assets/index-*.js` has zero `__szovarazs*` strings other than `__szovarazsReady`, and `package.json`/`package-lock.json` have no unintended diff. Fill exact measured counts/sizes (unit count, E2E count, `ALL_CLIPS` count, Boot image count/KiB, precache entries + MiB/MB, JS MB/gzip KB via Python `gzip.compress`) **into `DEVELOPMENT.md`** (not `README.md`). After running E2E against an E2E build, finish with a clean `npm run build`.
- **Visual review is mandatory:** tests pass for ugly layouts. Capture screenshots (`snap(page, ...)` in E2E saves to `artifacts/screenshots/`) and **view them with `read`** at 1280×720, 16:10 (`1440×900`), ultrawide (`2560×1080`) and 4:3 (`1024×768`). Never call `read` on a screenshot in the same parallel batch as the shell command creating it — write/capture first, read on the next turn.
- **Testing pan transitions and held images:** register `context.route` before `page.goto` (shared `inFlight` map means background prefetch holds the same promise), tap button, assert `activeScene === "Map"` and pan field stays `null` after ~700ms, release gate, then `expect.poll` for pan field `"up"`/`"down"`, `waitScene`, and poll pan field back to `null`. Never write `waitForFunction(() => !element)` before the element is created (resolves immediately and races).

## Git, worktrees, push & CI/CD workflow

1. **Stage deliberately.** `.gitignore` contains `node_modules` (no slash — ignores both dirs and symlinks). In temporary worktrees avoid putting a `node_modules` symlink in the tree; use explicit `git add <paths>` and check `git status --short` plus `git ls-files | grep node_modules` (must be empty) before committing. Remove any symlinks in worktrees before `git worktree remove`. Delete temporary branches after fast-forwarding into `main`.
2. **Push over SSH** (`git push origin main`) — avoids OAuth `workflow`-scope errors. Leave `.github/workflows/deploy.yml` untouched (local `gh` token lacks `workflow` scope). Wi-Fi uplink can be slow: run `git push` in background (`background: true`, `timeout: 590000`) and never kill or poll it; end your turn and resume on completion notification.
3. **Watch CI in background without polling:**
   - Look up `databaseId` for exact pushed SHA via `gh run list --branch main --event push --limit 10 --json databaseId,headSha` (retry up to ~60s for GitHub to register run).
   - Run `gh run watch <run-id> --exit-status --compact` as its **own** background task (`timeout: 590000`). Do not sleep, poll logs or check status — end your turn and resume on notification.
   - Cancel superseded broken runs with `gh run cancel <id>`. Verify final run JSON reports `conclusion: "success"` for `build`, `e2e` and `deploy`.
4. **Verify live Pages:** poll `https://martonkaufmann.github.io/szovarazs/?cb=<ts>` until `assets/index-*.js` matches clean local `dist/index.html` (Pages CDN takes seconds to ~30s). Send `HEAD` checks (HTTP 200 + sane `Content-Length`) for bundle and all new/changed assets, and check live `assets/audio/manifest.json` clip count when audio changed. Report concise results with live, commit (`https://github.com/martonkaufmann/szovarazs/commit/<sha>`), Actions run and repo URLs.

# Szóvarázs

> Játékos magyar olvasásgyakorlás 5–7 éveseknek, akik már ismerik a betűket — és most fedezik fel, hogy a hangokból összeálló szó életre kelt egy valódi dolgot.

Live PWA: **https://martonkaufmann.github.io/szovarazs/** — pure offline-capable PWA built with **Phaser 4.3.0 + Vite 8.4.4 + TypeScript 7.1.2**, no native wrapper, no ads, no tracking, no accounts.

---

## 🇭🇺 Szülőknek — gyors útmutató

### Mi ez a játék?
A **Szóvarázs** egy nyugodt, mesés olvasójáték 5–7 éves gyerekeknek. A gyerek már ismeri a betűket, de még nem érzi át, hogy a betűk összekapcsolása értelmes szót ad. Itt minden szó igazi varázslat: a gyerek **ujjával átrajzolja a nagybetűket** egy-egy izgalmas mini-küldetésként — minden betű csak akkor szólal meg, amikor teljesen kész, és a kisbetűs szó alul lépésről lépésre épül össze. Ha minden betű kész, a betűk szótagokká bújnak, a szó kimondja magát, és a szó által jelölt dolog **megjelenik az utolsó betű felett, életre kel** (a kutya ugat és csóválja a farkát, az alma megpirosodik, az eső elered).

### Hogyan telepítsd Androidra?
1. Nyisd meg a telefonon vagy tableten **Chrome** böngészőben: `https://martonkaufmann.github.io/szovarazs/`
2. Várd meg, míg betölt (ekkor töltődik le offline a teljes játék, kb. 7 MB).
3. Nyomd meg a Chrome menüjét (⋮), és válaszd a **„Alkalmazás telepítése”** vagy **„Hozzáadás a főképernyőhöz”** pontot. (A felnőtteknek szóló sarokban is találsz „Telepítés a főképernyőre” gombot, ha a böngésző felkínálja.)
4. Utána a főképernyőn megjelenő **Szóvarázs** ikonról indul a játék. Innentől **internet nélkül is működik** (repülőgép-módban is).

> Tartsd a telefont/tabletet **fekvő helyzetben**. Ha keskeny álló képernyőn nyitod meg, egy aranyos forgó telefon ikon kéri, hogy fordítsd oldalra.

### Hogyan játsszák a gyerekek?
A gyerekjáték felülete **teljesen ikonos és hangos** — semmit nem kell elolvasniuk a használathoz. Az első képernyőn Szikra, a kis szentjánosbogár alszik: egy koppintás ébreszti fel, és onnantól minden hang a helyén van.

Hat sziget van a térképen, mindegyiken 8 egyszerű, konkrét magyar szó:

| Sziget | Szavak |
|---|---|
| **1. Otthon** | mama, apa, baba, cica, hal, kefe, fog, nap |
| **2. Állatok** | ló, lúd, béka, róka, mókus, sas, teve, páva |
| **3. Finomságok** | alma, körte, málna, sütő, víz, cukor, tök, gőz |
| **4. Természet** | csiga, szőlő, csokor, széna, eső, szél, hó, cserép |
| **5. Játékok** | labda, kutya, gyűrű, hinta, csúszka, bábu, dob, duda |
| **6. Ruhák** | dzseki, sapka, sál, kalap, kesztyű, ruha, cipő, zokni |

Három játékidő van minden szigeten:

- **Varázsszó** — a képernyő közepén egy nagy **nagybetű** (pl. **B**, **CS**, **Ő**) jelenik meg, egyszerre egy vonallal. A gyerek az ujjával **átrajzolja a betűt** a képen: a kijelölt vonal világít, egy csillag jelzi a kezdőpontot, egy kis csillag pedig körbevezet a helyes úton (ha bizonytalan, pörög a bemutató). A betűvonalak követése **szigorú**: minden vonalat a rajta pulzáló **kezdőcsillagnál** kell elkezdeni, és a kijelölt vonalat a mutatott **irányban, előrefelé** kell végigkövetni. A kis csillag az ujjadat a betű vonalára vetítve követi, és a tinta csak így, elölről hátrafelé halad a vonalon. **Puszta koppintás nem rajzol semmit**, és ha a gyerek máshonnan indít, visszafelé húz, vagy eltér a vonaltól, nem történik semmi. Kézfelemelés után a kis csillag az elért ponton vár, és onnan lehet folytatni (a kezdőcsillagnál újrakezdeni nem lehet). Amíg csak részben kész, **még nincs hang** — amikor a betű teljesen kész (a vége felé egy ujjnyi ráhagyással is elfogadja), **akkor szólal meg a betű tiszta hangja**, és a kisbetűs változata beugrik a lenti szósávba. Minden betű után a következő következik; ha mind kész, a szótagok összebújnak, a szó kimondja magát, és az élő dolog a nagy utolsó betű **fölé** pukkan be. A kis tűzvirág (Szikra) végig egy helyben marad, nem repked. Ha a gyerek 6 mp-ig tétovázik, a vonal erősebben világít és a bemutató újraindul (hang nélkül). Semmiért nem jár büntetés, nincs időmérő, nincs életvesztés.
  Ha egy sziget **mind a 8 szava** életre kelt, a kör végi zöld **▶** gomb nem indít újabb kört, hanem visszavezet a (most már teljesen eleven) szigethez. Ott kedved szerint nézegetheted, megkoppinthatod az élőlényeket, vagy választhatsz újabb játékot ismétlésként.
- **Melyik szó?** — a hangszóró kimond egy szót, a gyerek a két (később három-négy) **írott szó** közül választ. Ha rosszat választ, az a szó rövid időre **képpé változik**, és kimondja a saját nevét (pl. „Körte!”) — így a tévedés is tanít, és lehet újra próbálni.
- **Kincskereső** — felül egy **írott szókártya** áll, a gyerek megkeresi a hozzá tartozó élőlényt a képen. A kártyán lévő hangszóró gomb megsúghatja a szót (12 mp tétovázás után magától is). Ha másik képre koppint, az megmutatja és kimondja a saját nevét.

Minden szó, amit életre keltettek, ott marad a szigeten, és **bármikor újra megkoppintható** — ilyenkor kimondja a nevét. A **varázsalbum** minden szigethez egy oldalt tartogat: a megtalált szavak élő matricákká válnak. Egy szigeten 8 szóból 5 életre keltése nyitja a következő szigetet.

### Felnőtteknek: beállítások és hangfelvétel
- A jobb felső sarokban lévő csúszkás ikon mögött (a térképen, a címlapon, a szigeten és az albumon) egy **3 másodperces nyomva tartás** védi a felnőtt sarkot. Itt állítható a beszéd, a hanghatások és a zene hangereje külön-külön, itt lehet minden szigetet feloldani, itt látszik szavanként, melyik szó megy már magabiztosan (🟢), melyik bizonytalan (🟡), és itt lehet a haladást megerősítéssel törölni. Minden adat a készüléken marad, a játék nem használ internetet és nem gyűjt semmit.
- **Saját hang felvétele (opcionális, de nagyon ajánlott):** a jelenlegi hangok egyelőre robotos, ideiglenes placeholderek (eSpeak). A gépen, a projekt mappájában a `npm run record` paranccsal megnyíló **Hangstúdióban** kb. 45–60 perc alatt felmondható a saját (szülői/óvodapedagógusi) magyar hangra mind a 199 rövid hanganyag: 35 tiszta betűhang (nem betűnevek!), 48 nyújtott szó, 48 természetes szó, 48 rövid mondat és 20 bátorító mondat. A felület magyarul vezet, minden hangnál ott van a pontos kiejtési útmutató, egy koppintással újravehető, és a kész felvételek azonnal a játékba kerülnek. A részletes lépések lentebb az angol részben.

### Jó tudni
- **Haladás mentése:** a böngésző tárolója őrzi a készüléken (a telepített PWA-nál a Chrome nem törli magától). A Chrome „webhelyadatok törlése” vagy az alkalmazás törlése a haladást is törli.
- **Több gyerek egy tableten?** Egyelőre egy közös haladás van készülékenként; a felnőtt sarokban bármikor újrakezdhető.
- **Tablet és telefon:** a játék 16:9-es főterületen fut, a széleket a sziget színei tőlük ki, így 4:3-as tableten és 19.5:9-es telefonon is szépen néz ki. Android 16+-on a nagy kijelzős eszközök nem feltétlenül forgatják el a képernyőt; a játék ettől még működik.
- **Miről szól a nyelvi felépítés?** A 48 szó gondosan adagolt betűkészlettel halad: először a rövid magánhangzók és egyszerű mássalhangzók (`mama`, `apa`, `hal`), aztán a hosszú magánhangzók (`ló`, `béka`, `páva`), majd az ajakkerekítéses hangok (`körte`, `sütő`, `gőz`), végül a magyar kétjegyű betűk (`csiga`, `szőlő`, `kutya`, `gyűrű`, `dzseki`) — mindig egyben, egy csempén. A `ny`, `ly`, `dz` betűkapcsolatok egy következő bővítésben jönnek.

---

## English — developer & maintainer documentation

### What is this?
Szóvarázs is a pure client-side **Progressive Web App** that teaches Hungarian children (5–7, already fluent in letter recognition) to blend letters into meaningful spoken words. Decoding is the cause of meaning: no picture is revealed until the child **traces each letter** of the word. Each letter appears BIG in uppercase on a large tracing stage with a pulsing start star and a silent gliding demo; the child traces the current stroke with a finger under strict start/direction rules, strokes turn to ink one by one, and **only when the whole letter is traced** (with a forgiving end zone) is its pure phoneme played and its lowercase form placed into the word strip below. After all letters, the letters hug into syllables (marimba notes), the stretched blend (`word_slow`) + crisp word (`word_normal`) play, and the living object pops in above the final letter + short reinforcing Hungarian phrase. There is no placeholder pod icon; Szikra the firefly stays still in Varázsszó. Three activities, six themed islands (48 curated words), a living sticker album, adaptive review, a 3-second-hold adult corner, and a complete guided voice-recording studio are included. No backend, no analytics, no accounts, no network at runtime.
When all 8 words of an island are alive, the celebration panel's **▶** button returns to the awakened island hub instead of starting another round (review activities stay available from the hub, and their round panels' ▶ also returns to the island hub).

### Verified pinned versions (installed 2026-12-23)
| Package | Version | Role |
|---|---|---|
| `phaser` | **4.3.0** | Game engine (only runtime dependency; Phaser 4 APIs only, Canvas fallback safe) |
| `vite` | **8.4.4** | Build/dev server (Rolldown/Oxc) |
| `typescript` | **7.1.2** | Native `tsc -b` strict typecheck |
| `vite-plugin-pwa` | **2.0.0** | Manifest + `injectManifest` Service Worker build |
| `workbox-build` / `workbox-core` / `workbox-precaching` / `workbox-window` | **7.4.1** | Precaching runtime & peers |
| `sharp` | **0.35.6** | SVG→PNG rasterization for sprites & PWA icons |
| `vitest` | **5.1.2** | Unit tests |
| `@playwright/test` | **1.66.1** | E2E, offline & recorder tests |
| `@fontsource/baloo-2` | **5.3.1** | Self-hosted Baloo 2 woff2 source |
| `fontkit` | **3.1.1** | Verifies `ő`/`ű` and all Hungarian glyphs in tests |
| `@types/node` | **26.6.12** | Node typings for config/scripts/tests |

Local environment used for the build & verification: Bazzite (immutable Fedora Silverblue), Node **v26.13.0**, npm **11.20.0**, `ffmpeg 9.1` (`libmp3lame`/`libopus`), `espeak-ng 1.52.0` (placeholders only), Playwright-cached Chrome 159. No JDK/Android SDK/Capacitor is needed or used.

### Commands
```bash
npm install          # install pinned dependencies
npm run dev          # Vite dev server (http://localhost:5173)
npm run typecheck    # tsc -b (TS 7 strict)
npm test             # Vitest unit tests (curriculum, progress, distractors, fonts)
npm run verify:assets# integrity check of committed sprites/audio/icons/fonts
npm run build        # typecheck + verify:assets + production PWA build → dist/
npm run preview      # serve dist/ on http://localhost:4173
npm run e2e          # build + full Playwright E2E suite (10 tests, ~1.7 min)
npm run assets       # regenerate fonts, art, PWA icons, SFX, music & placeholder audio
npm run record       # start the local Hungarian voice-recording studio (localhost:5179)
npm run audio:report # human vs placeholder voice clip coverage
```
> Playwright uses the already-validated cached Chrome (`/var/home/user/.cache/ms-playwright/chromium-1255/...`). Override with `SZ_CHROME=/path/to/chrome` if needed. No system packages or root are required.

### Project structure
```
art/svg/                   authored layered SVG sources (objects, mascot, pod, backgrounds, icons, patches, app icon)
art/art-source.json        layer metadata: order, pivots, motion/extra animation hints
scripts/
  art-lib.mjs              SVG primitives, backgrounds, map, icons, mascot, pod
  author-art.mjs           48 bespoke object recipes → art/svg/objects/<id>/*
  build-art.mjs            sharp → public/assets/sprites/** + art-manifest.json
  build-icons.mjs          PWA icons (any + maskable) from app-icon.svg
  build-font.mjs           copies Baloo 2 woff2 subsets (latin + latin-ext) → src/assets/fonts + fonts.css + license
  generate-sfx.mjs         procedural UI + 48 word signature sounds → public/assets/audio/sfx/*.mp3
  generate-music.mjs       6 gentle island loops → public/assets/audio/music/*.mp3
  generate-placeholders.mjs espeak-ng + ffmpeg placeholders for every non-human clip (never overwrites human takes)
  audio-report.mjs         coverage report (--check fails on missing files)
  verify-assets.mjs        fast build-time integrity check (used by CI, needs no ffmpeg/espeak)
  recorder-server.mjs      local-only voice studio server (API + ffmpeg normalization + manifest provenance)
  recorder/                Hungarian studio UI (HTML/CSS/JS)
  art-contact-sheet.mjs    dev helper → artifacts/contact-sheet-*.png
  build-trace-glyphs.mjs   authors 35 uppercase tracing glyphs (93 strokes) → public/assets/trace/*.png + src/data/traceGlyphs.ts
src/
  data/                    islands.ts, words.ts (48 words + explicit syllable splits), clipScript.ts (199 clips), traceGlyphs.ts (auto-generated stroke polylines)
  logic/                   tokenizer.ts, progress.ts, distractors.ts, rng.ts
  audio/AudioEngine.ts     Web Audio buses, speech-ducking, phoneme playback/cancellation, marimba, music loops
  game/                    GameContext, timing, ui, fx, actors (LayeredActor, ObjectActor, Mascot, MagicPod), scenes/*
  pwa/                     registerSW.ts (non-interrupting updates), installPrompt.ts
  ui/adultCorner.ts        native <dialog> hold gate, adult panel, confirm dialog
  sw.ts                    Workbox injectManifest Service Worker (precache everything offline)
  main.ts                  boot: manifests, fonts, Phaser config, modal input pause, PWA init
public/                    committed generated assets: icons, sprites, bg, trace glyphs, audio (placeholders), art/audio manifests
tests/                     Vitest unit tests + tests/e2e Playwright specs + helpers
.github/workflows/deploy.yml  CI: npm ci → npm test → npm run build → GitHub Pages deploy
```

### Curriculum & linguistic gates
- `src/logic/tokenizer.ts` longest-match splits `dzs`, `cs`, `sz`, `ty`, `gy`, `ny`, `ly`, `dz` as single tiles before single letters.
- `src/data/words.ts` stores each word's **explicit syllable split** (e.g. `kutya → ["ku","tya"]`); flattening tokenized syllables must equal the word's tokens (checked at import and in `tests/curriculum.test.ts`).
- Automated gates per pack: ≤5 tiles, 1–2 syllables, no intra-syllable consonant clusters, only approved cross-syllable consonant pairs (`lm/rt/ln` in Finomságok; `bd/nt/szk` in Játékok; `pk/szty/kn` in Ruhák), vowels/digraphs introduced strictly in order, and 8 words × 6 islands = 48.
- Digraph coverage: **`cs, sz, ty, gy, dzs`**; `ny, ly, dz` are intentionally deferred to post-v1 expansion packs (schema supports them).
- Distractor logic (`src/logic/distractors.ts`): early rounds use strongly different words (different first grapheme, different vowel skeleton, different length); later rounds prefer sound-similar contrasts — strict minimal pairs plus same-vowel-skeleton pairs (`mama/baba`, `hal/nap`), shared onset (`csiga/csokor`, `széna/szél`), and rhymes (`béka/róka`, `víz/gőz`, `kutya/duda`). 2 choices → 3 after 2 clean recognitions → 4 after 5 (bounded by the met pool).
- `Melyik szó?`/`Kincskereső` draw **only from already-met words on the current island**; recognition unlocks at ≥2 met words, treasure hunt at ≥3 met words. The 5th summoned word on an island unlocks the next island and triggers a one-shot map celebration.

### Audio choreography
1. **Letter tracing (stroke by stroke)**: the current grapheme is drawn as its uppercase trace glyph (`TRACE_GLYPHS`): accented vowels (`Á É Í Ó Ö Ő Ú Ü Ű`) include their accents as extra strokes, and digraphs (`CS`, `SZ`, `TY`, `GY`, `DZS`) are traced as their component capitals side by side. Glyph data stays in a 360×360 coordinate space but is displayed on a large 430×430 stage (with pointer input mapped back into data space). Strokes are guided in order (current stroke pulses, start star + small silent guiding star demo, no letter audio) and tracing is **strictly directed**: every stroke must begin on its pulsing start star (after a finger lift, at the frontier star where progress paused) and follow the highlighted stroke **forward only**. The small star tracks the finger's projection onto the stroke polyline; ink grows strictly as a forward prefix. A stroke completes when the finger reaches the **end zone** — within a finger-width tolerance of the end, capped at 25% for very short strokes — so children don't have to hit the final pixel. Stationary taps, touching/dragging from anywhere else on the stroke, backward motion, off-path motion, and cross-corner leaps add nothing — progress requires corridor proximity (25–38 logical data px), forward direction agreement (dot product with the path), and a plausible step-length advance. Only single-point Ö/Ü accent dots are completed by touch. Completed strokes turn to solid ink via per-stroke PNG overlays; a soft UI tick marks each stroke.
2. **Sound only on letter completion**: when the last stroke of a letter is reached, `playPhonemeFull(grapheme)` plays the pure phoneme once (never a letter name) and the lowercase letter pops into its slot in the word strip. Idle hints (~6 s hesitation only — the pod button was removed) intensify the silent stroke demo; they never play the sound early. The drawn letter is hidden while locked and the next uppercase glyph fades in. Szikra the firefly stays fixed in place (no flying/bobbing) and hints are silent.
3. **Syllable merge**: once every letter is in the strip, grapheme groups hug together with a staggered synthesized pentatonic marimba note per syllable (no spoken syllable clips).
4. **Completion**: the last letter stays visible while `word_slow` plays (stretched connected blend) → `word_normal` as the living object pops in **above the final letter** (`sfx:ui_hatch` + word signature SFX) → `phrase`. There is no magic-pod placeholder icon; the summon is saved as soon as the object is revealed so leaving mid-round never loses progress.
- Music ducks automatically to ~14% whenever a voice/phoneme plays and fades back afterwards; separate Voice/SFX/Music gains live in the Adult Corner. Music/SFX are procedural and license-free. Placeholders use `espeak-ng` (`[[…]]` phoneme input) + `ffmpeg` (`loudnorm` for speech; peak-safe filter for phonemes) and are always labelled `source:"placeholder"` in `public/assets/audio/manifest.json`.

### Human voice recording workflow (`npm run record`)
1. Run `npm run record` on the PC → opens `http://localhost:5179` in your browser (default browser via `xdg-open`; works in Firefox Flatpak or Chrome). Grant microphone permission when asked.
2. The Hungarian studio lists all **199 clips** grouped by “Játék hangjai” and the 6 islands (new phonemes first, then each word's *lassan* → *szó* → *mondat*; “Csak a hiányzó hangok” on by default).
3. For each line: read the big text following the hint, press **Space** (or ● Felvétel) to record, Space again to stop (auto-stops at a safe max duration), listen automatically, press **N / Következő** to continue or **Space** to retake. Keyboard: `Space` record/stop, `P` replay, `N` next, `R` record.
4. On save the local server writes the raw take to `voice-takes/` (gitignored), trims silence + normalizes loudness with `ffmpeg` (`libmp3lame` 96 kbps mono, 44.1 kHz; phonemes use a peak-safe `dynaudnorm`/`alimiter` chain instead of `loudnorm`), writes `public/assets/audio/hu/<file>.mp3`, and updates `public/assets/audio/manifest.json` (`source: "human"`, `durationSec`, `recordedAt`).
5. Rebuild & deploy: commit the updated MP3s + manifest, push to `main` → GitHub Actions republishes. Installed PWAs download the new version quietly and activate it on next fresh launch (never mid-word) or when a grown-up presses **Frissítés most** in the Adult Corner. An interrupted recorder session keeps all previously saved takes.
6. `npm run audio:report` shows coverage (`x/199 human`, per category, complete words); `npm run verify:assets` enforces minimum clip sizes. Placeholders remain fully playable until replaced. Recent human MP3s should be committed (do not commit `voice-takes/` raws).

### PWA & offline behaviour
- `vite.config.ts`: `base: "./"`; manifest: `display: "fullscreen"` (`display_override: ["fullscreen","standalone"]`), `orientation: "landscape"`, relative `start_url`/`scope`/`id`, `lang: "hu"`, separate `any` + `maskable` 192/512 icons.
- `src/sw.ts`: `precacheAndRoute(self.__WB_MANIFEST, { ignoreURLParametersMatching: [/.*/] })` + `cleanupOutdatedCaches()` + `clients.claim()`; precaches every built JS/CSS/HTML, woff2 font, sprite, background, icon, tracing glyph/stroke PNG, JSON manifest and MP3 (795 entries, ~8.1 MB total; Phaser JS bundle ~1.65 MB / 443 KB gzip). SW disabled in `vite dev`; test offline against a production build (`npm run preview`).
- Manual registration (`./sw.js`, `scope: "./"`, `updateViaCache: "none"` → bypasses GitHub Pages' default 10-minute HTTP caching). New SW versions **wait** until next fresh launch or explicit adult-triggered `SKIP_WAITING` + reload — never mid-game.
- Storage: `localStorage` (key `szovarazs.progress.v1`, schemaVersion 1) + `navigator.storage.persist()` requested inside the first tap on the Title screen.
- `beforeinstallprompt` is captured silently; install UI appears **only** inside the Adult Corner.
- Responsive: `Phaser.Scale.FIT` 1280×720 inside a full-viewport container; the page backdrop blends to the active scene's sky/ground gradient (no black bars). Narrow portrait screens (`aspect-ratio ≤ 3/4`) get an animated non-text “turn your phone” overlay. Hotspots are computed in logical coordinates so tests & touch work at any canvas size.
- PWA install flow uses the classic `beforeinstallprompt` event (Chrome/Edge/Samsung). The experimental `navigator.install` API is deliberately not used.

### Testing
- **Unit (Vitest, 34 tests)**: tokenizer edge cases; all 48 words' explicit syllables & grapheme progression gates; cross-syllable cluster allowlists; audio clip inventory; font glyph coverage (`ő/ű` etc.) via fontkit; **uppercase tracing glyph dataset** (35 graphemes, uppercase display incl. accents/digraphs, stroke points inside the 360×360 stage with dense ≤10 px sampling, ghost + per-stroke PNGs present); progress schema/normalization/corrupt-storage recovery/settings clamping/reset; unlock & activity gating; adaptive review weights; Varázsszó round order; distractor stage progression; min-pair/sound-similar contrast inclusion; Kincskereső hunt object builder.
- **E2E (Playwright, 14 tests, real pointer/touch coordinates on canvas)**: title wake + audio unlock; **resilience when `AudioContext.resume()` hangs or audio construction throws (Title still reaches the Map)**; **real touch-pointer flow: Title gear → hold gate → Adult Corner → Bezárás → wake**; locked island & sleeping activity nudges; Varázsszó full round on the **larger 430×430 uppercase tracing stage** (strict real pointer stroke tracing for M/A/P/B; a stationary tap and a drag started mid-stroke both leave coverage at 0 with no ink/sound; a backward drag from the frontier does not advance; dragging forward part-way from the start star puts the small star on the letter under the fingertip and inks only the followed path; partial trace triggers **no** letter sound; finishing a letter 3 samples short of the end still completes via the end-zone rule, plays its phoneme once in order, fills its lowercase slot and unlocks the next letter; no pod placeholder/hotspot; idle hint is the only hint, is silent, and leaves Szikra in the same position; the living object appears above the last letter after all letters, then phrase, round panel, next round, back mid-round, tappable island objects, album, map); **fully awakened island: 7→8 met, ▶ on the Varázsszó round panel returns to the island hub (no loop), and Melyik szó? completed on a full island also returns to the hub on ▶**; Melyik szó? wrong-bloom self-correction, prompt replay, correct recording, full round; Kincskereső manual hint, wrong-object naming (no penalty), clean-streak answer, automatic spoken hint, completion; 5th-word unlock + map celebration + second island playable + persistence; Adult Corner 3s hold cancellation, sliders, unlock-all, progress grid, cancel/confirm reset, scene refresh; PWA manifest contract, SW control, ≥650 precache entries, offline reload + offline full round; portrait overlay + tablet/phone landscape letterboxing with working hotspots; recorder studio with fake microphone + ffmpeg + manifest/coverage updates, restoring placeholders afterwards.
- Run `npm run e2e` (builds first). Screenshots & contact sheets are saved under `artifacts/` (gitignored).

### GitHub Pages deployment
- Public repository: **`martonkaufmann/szovarazs`**; Pages source = **GitHub Actions** (`build_type: workflow`, enabled via `gh api`).
- `.github/workflows/deploy.yml`: push to `main` or manual `workflow_dispatch` → Node 26 → `npm ci` → `npm test` → `npm run build` → `configure-pages@v6` → `upload-pages-artifact@v5` (`dist`) → `deploy-pages@v5`.
- URL: **https://martonkaufmann.github.io/szovarazs/** — relative `base`/manifest URLs mean the same `dist/` also works at a custom domain root later. `.nojekyll` is included.
- After the first deploy, install from Android Chrome, open once online, then airplane-mode is fully supported.

### Adult Corner implementation notes
Built with native `<dialog>` elements (focus trapping, top layer, inert background, Esc/back gesture). Confirm reset `<form method="dialog">` puts `autofocus` on the safe **Mégse** (cancel) button; `returnValue` is read and reset in the `close` handler. While any adult dialog is open, Phaser scene input plugins are disabled — Phaser's mouse manager otherwise interprets DOM clicks as canvas clicks and could activate the Map underneath. `dialog:modal { overscroll-behavior: contain }` and `::backdrop` containment keep scroll chaining inside the panel.

### Known limits / deferred
- Voice clips are **placeholder eSpeak audio** until the human recording pass is made (`npm run record`).
- `ny, ly, dz` digraphs, custom family-name packs, multiple child profiles, cloud sync and native wrappers are intentionally out of scope for v1 (the data schema supports future packs/profiles).
- Public repo & Pages site are visible to anyone with the URL; the app holds no personal data and makes no runtime network calls after the first load.

### Credits & licenses
Original code, SVG art, Hungarian script and procedural sounds created for Szóvarázs. Third-party notices: see [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md) (Phaser MIT, Workbox MIT, Baloo 2 SIL OFL 1.1 — full text in `public/licenses/OFL-Baloo-2.txt`).

# Szóvarázs

> Játékos magyar olvasásgyakorlás 5–7 éveseknek, akik már ismerik a betűket — és most fedezik fel, hogy a hangokból összeálló szó életre kelt egy valódi dolgot.

Live PWA: **https://martonkaufmann.github.io/szovarazs/** — pure offline-capable PWA built with **Phaser 4.3.0 + Vite 8.4.4 + TypeScript 7.1.2**, no native wrapper, no ads, no tracking, no accounts.

---

## 🇭🇺 Szülőknek — gyors útmutató

### Mi ez a játék?
A **Szóvarázs** egy nyugodt, mesés olvasójáték 5–7 éves gyerekeknek, színes, letisztult **Flaticon illusztrációkkal** (átlátszó háttér, saját keret és fényeffekt nélkül). A gyerek már ismeri a betűket, de még nem érzi át, hogy a betűk összekapcsolása értelmes szót ad. Itt minden szó igazi varázslat: a gyerek **ujjával átrajzolja a nagybetűket** egy-egy izgalmas mini-küldetésként — minden betű csak akkor szólal meg, amikor teljesen kész, és a nagybetűs szó alul lépésről lépésre épül össze. Ha minden betű kész, a betűk szótagokká bújnak, a szó kimondja magát, és a szó által jelölt dolog **közvetlenül az utolsó betű fölé/helyére jelenik meg a rajzkártya közepén** (a kifakuló utolsó betűt átfedve), és életre kel.

### Hogyan telepítsd Androidra?
1. Nyisd meg a telefonon vagy tableten **Chrome** böngészőben: `https://martonkaufmann.github.io/szovarazs/`
2. Várd meg, míg betölt (ekkor töltődik le offline a teljes játék, kb. 12 MB).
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

Minden szigeten **egyetlen nagy játékgomb** van a képernyő alján (a közepén). Ez a **Szigetjáték**, amely három mini-játékot kever **szavanként**:

- **Betűátrajzolás** — a képernyő közepén egy nagy **nagybetű** (pl. **B**, **CS**, **Ő**) jelenik meg, egyszerre egy vonallal. A gyerek az ujjával **átrajzolja a betűt**: a kijelölt vonal világít, egy csillag jelzi a kezdőpontot, egy kis csillag pedig körbevezet a helyes úton. A vonalak követése **szigorú**: minden vonalat a pulzáló **kezdőcsillagnál** kell elkezdeni, és a mutatott **irányban, előrefelé** kell végigkövetni. Puszta koppintás nem rajzol semmit; máshonnan indítás, visszafelé húzás vagy eltérés esetén nem történik semmi. Kézfelemelés után a kis csillag az elért ponton vár, és onnan lehet folytatni. Amíg részben kész, **nincs hang** — amikor a betű teljesen kész (a vége felé egy ujjnyi ráhagyással is elfogadja), megszólal a **betű tiszta hangja**, és a nagybetűs változata beugrik a lenti szósávba. Ha minden betű kész, a szótagok összebújnak, a szó kimondja magát, és az élő dolog a rajzkártya közepén, közvetlenül az utolsó nagy betű **helyére/fölé** pukkan be (a betű lágyan kifakul alatta). A kép csak a szó befejezésekor jelenik meg. Ha a gyerek 6 mp-ig tétovázik, a vonal erősebben világít és a bemutató újraindul (hang nélkül).
- **Betűsorba rendezés** — felül a szó **színes Flaticon képe** látszik (mozdulatlanul, felirat nélkül), alatta a felső mezőben összekevert **nagybetűs magyar betűkártyák** (a `cs`, `sz`, `ty`, `gy`, `dzs` egy-egy kártya, az ékezetes magánhangzók egyben), a legalsó mezőben pedig a helyük. **Csak húzással** lehet mozgatni: koppintás nem tesz semmit. Balról jobbra kell a következő helyre tenni a következő betűt: a jó kártya beugrik (minden lerakott betű egységes sötétbarna `#3D2C20` keretet kap, függetlenül a képtől), és megszólal a **tiszta hangja**; a rossz kártya lágy hangjelzéssel megrázkódik és visszaáll a felső mezőbe. Ha a felső mezőbe ejtik, csendesen visszacsúszik. A felső kártyák csak elengedés után csúsznak helyre. A kép megérintése kimondja a szót (ez súgásnak számít), 6 mp tétovázás után pedig szellem-húzás és világító keret mutatja a következő kártyát és helyét (hang nélkül). A kirakott helyek szótagokká bújnak, szól a nyújtott és a természetes szó, az élő kép megelevenedik, majd jön a mondat és a hangutánzó hang. A súgás és a tévedés sem vesz el pontot: a kész szó mindig 1 pontot ér és életre kelti a szót.
- **Szó-kép párosítás** — felül egy nagy **nagybetűs szó** látszik (pl. **MAMA**, **CSÚSZKA**), alatta pedig **három képkártya** felirat nélkül. A gyerek kiválasztja azt a képet, amelyik a szóhoz tartozik. A három kártya a sziget szavaiból kerül ki, és mindig véletlenszerű sorrendben jelenik meg. A szó eleinte néma: a szóra vagy a mellette lévő hangszóró ikonra koppintva meghallgathatja a kiejtését, ami súgásnak számít, de nem vesz el pontot. Rossz képre koppintva csak lágy hangjelzés és rövid megrázkódás jelzi a tévedést, a kép nem hangzik fel, és a gyerek nyugodtan próbálkozhat tovább. 6 mp tétovázás után csendben világító keret mutatja a helyes képet, a szó kártyája pedig finoman pulzál. Ha a gyerek a jó képet választja, a kép megelevenedik, szól a nyújtott és a természetes szó, majd jön a mondat és a hangutánzó hang — a kész feladat itt is 1 pontot ér és életre kelti a szót.

A sziget a három mini-játék között **véletlenszerűen** választ, szavanként. A pontszerzéshez minden szigeten egy **5 lapos kevert zsák** dönt (2/2/1 eloszlás: az egyik játékból 1, a másik kettőből 2 lap), így az 5 pont megszerzése előtt mindhárom játék biztosan sorra kerül. A sziget teljesítése utáni gyakorló körökben a három játék minden feladatnál egyenlő eséllyel következik. Minden kész szófeladat **1 szigetpontot** ad, és **életre kelti a szót** (élőlény a szigeten, matrica az albumon). Először a még nem életre keltett szavak következnek a sziget sorrendjében, utána az ismétlő szavak súlyozva. Körönként legfeljebb 3 feladat van; **5 pontnál a sziget teljesül**, arany ünneplés jelenik meg, és feloldódik a következő sziget. Utána a főgomb 3 feladatos gyakorló köröket indít (a pontszám 5/5 marad), így a még nem életre keltett szavak is begyűjthetők. A sziget fejlécében az 5 pont és a 8 életre keltett szó külön látszik. A kis tűzvirág (Szikra) egy helyben marad; nincs büntetés, időmérő vagy életvesztés. A régi *Melyik szó?* és *Kincskereső* különálló játékok kikerültek a játékból; a szó-kép párosítás most a Szigetjáték egyik mini-játékaként működik.

Minden szó, amit életre keltettek, ott marad a szigeten, és **bármikor újra megkoppintható** — ilyenkor kimondja a nevét. A **varázsalbum** minden szigethez egy oldalt tartogat: a megtalált szavak élő matricákká válnak. Minden sziget 5 pont megszerzésével teljesül és nyitja a következő szigetet; a még nem életre keltett szavak később is elérhetők maradnak.

### Felnőtteknek: beállítások és hangfelvétel
- A jobb felső sarokban lévő lakat ikon mögött (a térképen, a címlapon, a szigeten és az albumon) egy **3 másodperces nyomva tartás** védi a felnőtt sarkot. Itt állítható a beszéd, a hanghatások és a zene hangereje külön-külön, itt lehet minden szigetet feloldani, itt látszik szigetenként az **5 pont** és az **életre keltett szavak** száma (szavanként csak az, hogy életre kelt-e már), és itt lehet a haladást megerősítéssel törölni. Minden adat a készüléken marad, a játék nem használ internetet és nem gyűjt semmit.
- **Saját hang felvétele (opcionális, de nagyon ajánlott):** a jelenlegi hangok egyelőre robotos, ideiglenes placeholderek (eSpeak). A gépen, a projekt mappájában a `npm run record` paranccsal megnyíló **Hangstúdióban** kb. 45–60 perc alatt felmondható a saját (szülői/óvodapedagógusi) magyar hangra mind a 199 rövid hanganyag: 35 tiszta betűhang (nem betűnevek!), 48 nyújtott szó, 48 természetes szó, 48 rövid mondat és 20 bátorító mondat. A felület magyarul vezet, minden hangnál ott van a pontos kiejtési útmutató, egy koppintással újravehető, és a kész felvételek azonnal a játékba kerülnek. A részletes lépések lentebb az angol részben.

### Jó tudni
- **Haladás mentése:** a böngésző tárolója őrzi a készüléken (a telepített PWA-nál a Chrome nem törli magától). A Chrome „webhelyadatok törlése” vagy az alkalmazás törlése a haladást is törli.
- **Több gyerek egy tableten?** Egyelőre egy közös haladás van készülékenként; a felnőtt sarokban bármikor újrakezdhető.
- **Tablet és telefon:** a játék 16:9-es főterületen fut, a széleket a sziget színei tőlük ki, így 4:3-as tableten és 19.5:9-es telefonon is szépen néz ki. Android 16+-on a nagy kijelzős eszközök nem feltétlenül forgatják el a képernyőt; a játék ettől még működik.
- **Csak a játékon belüli gombokkal lehet navigálni:** az Android vissza gombja/gesztusa és a böngésző vissza/előre gombjai nem váltanak képernyőt és nem visznek ki az alkalmazásból — a játék a pillanatnyi képernyőn és címen marad. Installált, főképernyős PWA-ban ez a legtisztább élmény (a Chrome böngészőjében a vissza nyíl nem elrejthető, de nem is csinál semmit). Két Chrome-korlát: ha egy frissen megnyitott, még soha nem érintett példányban az első koppintás előtt nyomják meg az Android vissza gombját, a böngésző bezárhatja az érintetlen alkalmazást (az első koppintás, pl. Szikra felébresztése után ez megszűnik); és ha egy felnőtt párbeszédablak nyitva van, két egymás utáni, köztes koppintás nélküli Android vissza gombnyomás a natív ablakot bezárhatja — a játékképernyő és a cím ettől még nem változik. A Home gomb, a böngészőlap bezárása és a címsávba írás természetesen továbbra is működik.
- **Miről szól a nyelvi felépítés?** A 48 szó gondosan adagolt betűkészlettel halad: először a rövid magánhangzók és egyszerű mássalhangzók (`mama`, `apa`, `hal`), aztán a hosszú magánhangzók (`ló`, `béka`, `páva`), majd az ajakkerekítéses hangok (`körte`, `sütő`, `gőz`), végül a magyar kétjegyű betűk (`csiga`, `szőlő`, `kutya`, `gyűrű`, `dzseki`) — mindig egyben, egy csempén. A `ny`, `ly`, `dz` betűkapcsolatok egy következő bővítésben jönnek.

---

## English — developer & maintainer documentation

### What is this?
Szóvarázs is a pure client-side **Progressive Web App** that teaches Hungarian children (5–7, already fluent in letter recognition) to blend letters into meaningful spoken words. Word illustrations (all 48), visible UI button icons, island/map icons and the PWA/favicon app icon are **clean Flaticon PNG graphics** (512×512 transparent PNGs used directly, no custom sticker borders, gloss or text badges). Szikra the firefly and island backgrounds remain original project artwork. See **Licensing & Flaticon assets** below before pushing or deploying.
Each island has **one unified game** with three mini-games chosen randomly per word challenge: **letter tracing**, **letter ordering** and **word-to-picture matching**. In tracing mode each grapheme appears BIG in uppercase on a 430×430 stage with a pulsing start star and silent stroke demo; strict start-at-star, forward-only tracing turns strokes into ink, and **only when the whole letter is traced** (with a forgiving end zone) does its pure phoneme play while its uppercase form enters the word strip. On word completion the syllables hug in the strip below, and the word's Flaticon object **pops in centred over the last traced letter inside the trace card** (`(640, 404)`), fading the last letter out underneath it. In ordering mode the word's static object illustration (`wordimg:<id>`) is shown from the start above a top tray of scrambled uppercase Hungarian grapheme tiles (digraphs like CS, SZ, GY, TY, DZS as single tiles) and a bottom row of slots; placed letters always get the same dark warm brown `#3D2C20` outline (no per-word/image colour tint); tiles are **drag-only**, placed left to right, a correct tile locks with its pure phoneme, and a wrong tile wiggles back to the tray with only a soft SFX. In matching mode a large uppercase word card with a speaker icon sits above three unlabeled picture cards drawn from the island's 8 words (target + 2 shuffled distractors, so 3 choices exist even on a fresh island); the word stays silent until tapped/heard as a hint, a wrong picture wiggles with soft `ui_oops` only and can be retried, ~6s idle shows a silent ring around the correct card, and a correct pick dims the other pictures, cheers the chosen one, and plays `word_slow` → `word_normal` → `phrase` + signature SFX. The first match challenge per island plays the existing `ui:intro_kincskereso` instruction clip. All child-facing letter and word labels throughout the game (trace word strip, ordering tiles/slots/hint ghost, matching word card, floating word badges, Sticker Album labels) render in uppercase (`src/logic/textDisplay.ts`), while internal grapheme values, audio keys and tile matching stay canonical lowercase. Each completed word challenge awakens the word (`recordSummon`) and earns **1 island point**; 5 points complete the island and unlock the next one. A persisted shuffled 5-card mode bag (2/2/1 split, all three modes present) guarantees all three mini-games appear on the path to 5 points; legacy saved two-mode v2 bags are replaced by a valid three-mode bag without losing points or awakened words. After 5 points the single game button runs 3-challenge practice rounds with uniform random modes (points stay 5/5). Six themed islands (48 curated words), a living sticker album, a 3-second-hold adult corner with reset/install/audio controls, and a complete guided voice-recording studio are included. No backend, no analytics, no accounts, no network at runtime; no detailed timing statistics are collected.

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
npm test             # Vitest unit tests (curriculum, progress, unified game, trace, fonts)
npm run assets:flaticon # fetch Flaticon PNGs to gitignored .flaticon-cache/ + prepare public/assets/flaticon/
npm run verify:assets# integrity check of sprites/audio/icons/fonts + prepared Flaticon assets
npm run build        # typecheck + assets:flaticon + verify:assets + production PWA build → dist/
npm run preview      # serve dist/ on http://localhost:4173
npm run e2e          # build + full Playwright E2E suite (14 tests, ~5 min)
npm run assets       # regenerate fonts, art, PWA icons, SFX, music & placeholder audio
npm run record       # start the local Hungarian voice-recording studio (localhost:5179)
npm run audio:report # human vs placeholder voice clip coverage
```
> Playwright uses the already-validated cached Chrome (`/var/home/user/.cache/ms-playwright/chromium-1255/...`). Override with `SZ_CHROME=/path/to/chrome` if needed. No system packages or root are required.

### Project structure
```
art/svg/                   authored layered SVG sources (objects, mascot, pod, backgrounds, icons, patches, app icon)
art/art-source.json        layer metadata: order, pivots, motion/extra animation hints
art/flaticon-selection.json  committed Flaticon metadata only (IDs, page/CDN URLs, authors, license URL — NO PNG binaries)
scripts/prepare-flaticon.mjs downloads/caches Flaticon 512px PNGs and generates gitignored public/assets/flaticon/
scripts/
  art-lib.mjs              SVG primitives, sticker filter/gloss treatment, backgrounds, map, icons, mascot, pod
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
  art-lib.mjs / author-art.mjs / build-art.mjs  original sticker-style SVG artwork (white die-cut borders, gloss, shadows, sparkles) → art/svg + sprites
  build-icons.mjs          rasterizes sticker app-icon SVG masters → PWA/favicon PNGs
src/
  data/                    islands.ts, words.ts (48 words + explicit syllable splits), clipScript.ts (199 clips), traceGlyphs.ts (auto-generated stroke polylines)
  logic/                   tokenizer.ts, progress.ts, unifiedGame.ts, rng.ts
  audio/AudioEngine.ts     Web Audio buses, speech-ducking, phoneme playback/cancellation, marimba, music loops
  game/                    GameContext, timing, ui, fx, actors (LayeredActor, ObjectActor, Mascot, MagicPod), scenes (Title, Map, Island, IslandGame, StickerAlbum, Boot)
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
- Unified round planning (`src/logic/unifiedGame.ts`): up to 3 challenges per round, capped to the island's remaining points when below 5; unmatched words first in curriculum order then met review weighted by hints/recency/summon count. Modes come from each island's persisted shuffled 5-card mode bag (2/2/1 split covering all 3 modes) until 5 points, then uniform random practice modes. `makeMatchChoices` returns the target plus two distinct same-island distractors, shuffled. `makeScrambledTiles` guarantees the ordering tray never starts already solved by grapheme values (duplicate tiles have unique IDs).

### Audio choreography
1. **Letter tracing (stroke by stroke)**: the current grapheme is drawn as its uppercase trace glyph (`TRACE_GLYPHS`): accented vowels (`Á É Í Ó Ö Ő Ú Ü Ű`) include their accents as extra strokes, and digraphs (`CS`, `SZ`, `TY`, `GY`, `DZS`) are traced as their component capitals side by side. Glyph data stays in a 360×360 coordinate space but is displayed on a large 430×430 stage (with pointer input mapped back into data space). Strokes are guided in order (current stroke pulses, start star + small silent guiding star demo, no letter audio) and tracing is **strictly directed**: every stroke must begin on its pulsing start star (after a finger lift, at the frontier star where progress paused) and follow the highlighted stroke **forward only**. The small star tracks the finger's projection onto the stroke polyline; ink grows strictly as a forward prefix. A stroke completes when the finger reaches the **end zone** — within a finger-width tolerance of the end, capped at 25% for very short strokes — so children don't have to hit the final pixel. Stationary taps, touching/dragging from anywhere else on the stroke, backward motion, off-path motion, and cross-corner leaps add nothing — progress requires corridor proximity (25–38 logical data px), forward direction agreement (dot product with the path), and a plausible step-length advance. Only single-point Ö/Ü accent dots are completed by touch. Completed strokes turn to solid ink via per-stroke PNG overlays; a soft UI tick marks each stroke.
2. **Sound only on letter completion**: when the last stroke of a letter is reached, `playPhonemeFull(grapheme)` plays the pure phoneme once (never a letter name) and the uppercase letter pops into its slot in the word strip. Idle hints (~6 s hesitation only — the pod button was removed) intensify the silent stroke demo; they never play the sound early. The drawn letter is hidden while locked and the next uppercase glyph fades in. Szikra the firefly stays fixed in place (no flying/bobbing) and hints are silent.
3. **Syllable merge**: once every letter is in the strip, grapheme groups hug together with a staggered synthesized pentatonic marimba note per syllable (no spoken syllable clips).
4. **Letter-ordering mini-game**: static word-object illustration (`wordimg:<id>`) shown above the top scrambled-tile tray and bottom slot field. Drag-only (tap does nothing); only the next left-to-right slot is active; dropping anywhere on the bottom field attempts the next grapheme: correct → locks into the slot and plays its pure phoneme (placement input waits for that phoneme), wrong → soft `ui_oops` SFX, wiggle, return to tray, no phoneme/penalty; drops back outside the bottom field return quietly. Tiles never shift mid-drag and smoothly re-center after release. Tapping the picture plays `word_normal` and counts as a hint; ~6s idle shows pulsing correct-tile/active-slot rings + silent ghost-drag demo. Ending a word hugs slots into syllables with marimba notes, plays `word_slow`, then `word_normal` while the already-visible sticker cheers, then `phrase` + signature SFX.
5. **Word-to-picture matching mini-game**: static uppercase word card (`upperWord`) with a speaker icon above three unlabeled static picture cards (`wordimg:<id>`) from the same island, shuffled left/middle/right with no text labels. The word is silent initially; tapping the card/speaker plays `word_normal` and counts as a hint. A wrong picture wiggles with `ui_oops` (0.42) and returns to idle, no voice/phoneme and no progress change. ~6s idle shows a silent pulsing island/gold ring around the correct picture + word-card pulse (counts as a hint). A correct pick immediately calls `completeChallenge`, dims the other two cards, cheers the chosen one, and plays `word_slow` → `word_normal` + `ui_hatch`/stars → `phrase` + signature SFX, then the standard next-arrow/auto-advance. First match per island plays the existing `ui:intro_kincskereso` clip; total clip count stays 199.
6. **Points & completion**: completing a challenge in any of the three mini-games immediately calls `completeChallenge`: awakens the word (met/summoned/hinted/lastPracticedAt) and, below 5 points, awards one island point, saved together to `localStorage` before the reveal audio finishes. 5 points ends the round with the gold island-unlock celebration; later practice rounds show the normal round panel and return to the island hub via ▶. The old magic pod is gone and Szikra stays stationary in the game.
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
- `src/sw.ts`: `precacheAndRoute(self.__WB_MANIFEST, { ignoreURLParametersMatching: [/.*/] })` + `cleanupOutdatedCaches()` + `clients.claim()`; precaches every built JS/CSS/HTML, woff2 font, sprite, background, icon, tracing glyph/stroke PNG, JSON manifest and MP3 (862 entries, ~11.3 MiB / 11.8 MB total; Phaser JS bundle ~1.69 MB / 453 KB gzip). SW disabled in `vite dev`; test offline against a production build (`npm run preview`).
- Manual registration (`./sw.js`, `scope: "./"`, `updateViaCache: "none"` → bypasses GitHub Pages' default 10-minute HTTP caching). New SW versions **wait** until next fresh launch or explicit adult-triggered `SKIP_WAITING` + reload — never mid-game.
- Storage: `localStorage` (key `szovarazs.progress.v2`, schemaVersion 2; old `.v1` progress is removed/ignored on load so this version starts fresh) + `navigator.storage.persist()` requested inside the first tap on the Title screen.
- `beforeinstallprompt` is captured silently; install UI appears **only** inside the Adult Corner.
- Responsive: `Phaser.Scale.FIT` 1280×720 inside a full-viewport container; the page backdrop blends to the active scene's sky/ground gradient (no black bars). Narrow portrait screens (`aspect-ratio ≤ 3/4`) get an animated non-text “turn your phone” overlay. Hotspots are computed in logical coordinates so tests & touch work at any canvas size.
- PWA install flow uses the classic `beforeinstallprompt` event (Chrome/Edge/Samsung). The experimental `navigator.install` API is deliberately not used.
- **No browser-history navigation** (`src/pwa/navigationLock.ts`, installed at module load in `src/main.ts` before `boot()` awaits anything): browser Back/Forward buttons, Android system back button/gesture, keyboard/mouse history shortcuts and touch overscroll (`overscroll-behavior: none`, `touch-action: none`) never change Phaser scenes or leave the app URL — only in-app buttons navigate. On first load (or reload when state is missing) it seeds a 5-entry same-URL guard buffer (`replaceState` + 4 pushes: 4 `below` markers and 1 `top` marker). `popstate` and bfcache `pageshow` (`persisted`) on a `below` entry call `history.forward()` until `top` (no-op there, so no loop). Crucially it never calls `pushState` during `popstate`: Chrome's history-manipulation intervention re-marks entries as skippable when a back/forward traversal is followed by script history writes without a fresh user gesture, which would let a second Back leave the app; `history.forward()` adds no entries, never re-marks skippability, keeps `history.length` constant, and startup is idempotent across reloads (existing `history.state.szGuard === 1` is reused). Chrome's unavoidable anti-back-trapping limits: on Android a fresh, never-touched launch can still be closed by system Back before the first tap/activation (fixed by that first tap); two consecutive Android hardware/system back presses with zero taps in between may close an open native `<dialog>` (the game screen and URL never change); OS Home, tab close, URL entry and the browser's long-press Back history menu always remain available.

### Testing
- **Unit (Vitest, 45 tests)**: tokenizer edge cases; uppercase display helpers (digraphs, accents, whole words); all 48 words' explicit syllables & grapheme progression gates; cross-syllable cluster allowlists; audio clip inventory; font glyph coverage (`ő/ű` etc.) via fontkit; uppercase tracing glyph dataset (35 graphemes, accents/digraphs, stroke points inside 360×360, ghost + per-stroke PNGs); v2 progress normalization/points/mode bags (2/2/1 split covering all 3 modes, legacy 2-mode bag migration preserving points/words)/unlock/reset/storage recovery (legacy v1 discarded); unified-game round planning (unmet-first distinct words, points cap 3, persisted 5-card bags covering all 3 modes, 5→uniform random practice) and scrambled tile guarantees; word-to-picture choice builder guarantees (target + 2 distinct same-island distractors, 3 shuffled positions, fresh-island support); browser navigation lock (5-entry guard buffer, repeated/multi-step Back bouncing without pushState/history growth, reload idempotency, persisted-pageshow handling, dispose and history-API failure resilience).
- **E2E (Playwright, 16 tests, real pointer/touch coordinates on canvas)**: title wake/audio navigation; resilience when `AudioContext.resume()` hangs/throws and real touch gate flow; **tracing challenge strict start/direction, stop-short end-zone completion, per-letter phonemes only on completion, mixed round point/awakening, reveal centred over last traced letter inside card (letter faded out), round panel, next round, back mid-round, island objects, album, map**; **letter-ordering drag-only rules** (tap does nothing, wrong tile bounces with soft SFX/no phoneme, quiet outside drop, idle silent hint, icon word hint counts as hint without losing point, phoneme per locked tile, word reveal/object cheer, next word/hint replay); **word-to-picture match** (uppercase word + 3 unlabeled same-island cards, one-time spoken instruction, tap word/speaker hint without losing point, wrong picture wiggle/oops retry, silent idle ring hint, reveal audio/hotspot, replay on completed picture, point + awakening persisted, next match challenge and switch to ordering); **5th point milestone via match gold panel → ▶ hub, practice rounds stay 5/5 and awaken remaining words through all 3 modes, ▶ hub**; 5th point unlock + map one-shot celebration + new island playable + v2 persistence; **browser Back/Forward/rapid-back lock, reload history stability, in-app button navigation, adult dialog back non-dismissal with topmost Esc stacking and `cancel` veto, overscroll/touch-action CSS**; Adult Corner 3s hold gate, sliders, unlock-all, points/words grid, cancel/confirm reset, scene refresh; PWA manifest/SW/precache ≥650/offline full challenge; portrait overlay + tablet/phone landscape; recorder studio with fake microphone + ffmpeg + manifest/coverage updates (199 clips unchanged).
- Run `npm run e2e` (builds first). Screenshots & contact sheets are saved under `artifacts/` (gitignored).

### Licensing & Flaticon assets (READ BEFORE PUSHING)
- `art/flaticon-selection.json` is the only committed Flaticon artefact (text metadata + URLs). Downloaded 512×512 PNGs live in **gitignored** `.flaticon-cache/` and `public/assets/flaticon/`, built automatically by `npm run assets:flaticon` (part of `npm run build`). Builds work offline once `.flaticon-cache/` is populated.
- `vite.config.ts` sets `includeManifestIcons: false` because the manifest icons under `./assets/flaticon/icons/` are already matched by `globPatterns` — without this, Workbox would receive each icon twice (unrevisioned + revisioned) and fail with `add-to-cache-list-conflicting-entries` at service-worker startup.
- **Do NOT push these commits to `main` or deploy publicly until the Flaticon license has been purchased.** Pushing `main` runs `.github/workflows/deploy.yml`, which downloads the Flaticon PNGs during `npm run build` and publishes them on GitHub Pages. Free Flaticon terms also require visible attribution (`designed by {Author} from Flaticon`). See `art/flaticon-selection.json` for per-item author/source URLs and `THIRD_PARTY_LICENSES.md`.

### GitHub Pages deployment
- Public repository: **`martonkaufmann/szovarazs`**; Pages source = **GitHub Actions** (`build_type: workflow`, enabled via `gh api`).
- `.github/workflows/deploy.yml`: push to `main` or manual `workflow_dispatch` → Node 26 → `npm ci` → `npm test` → `npm run build` → `configure-pages@v6` → `upload-pages-artifact@v5` (`dist`) → `deploy-pages@v5`.
- URL: **https://martonkaufmann.github.io/szovarazs/** — relative `base`/manifest URLs mean the same `dist/` also works at a custom domain root later. `.nojekyll` is included.
- After the first deploy, install from Android Chrome, open once online, then airplane-mode is fully supported.

### Adult Corner implementation notes
Built with native `<dialog>` elements (focus trapping, top layer, inert background). Back/close requests (`cancel` event) are vetoed so only on-screen buttons dismiss dialogs; desktop `Esc` is handled explicitly in capture phase for the topmost dialog (`confirm` → `adult` → `gate`), matching the real modal stacking order even though DOM order is gate, confirm, adult. Chrome's N+2 anti-back-trapping rule can still close a native dialog on a second consecutive no-tap Android system back press; the underlying Phaser screen and URL never change. Confirm reset `<form method="dialog">` puts `autofocus` on the safe **Mégse** (cancel) button; `returnValue` is read and reset in the `close` handler. While any adult dialog is open, Phaser scene input plugins are disabled — Phaser's mouse manager otherwise interprets DOM clicks as canvas clicks and could activate the Map underneath. `dialog:modal { overscroll-behavior: contain }` and `::backdrop` containment keep scroll chaining inside the panel.

### Known limits / deferred
- Voice clips are **placeholder eSpeak audio** until the human recording pass is made (`npm run record`).
- `ny, ly, dz` digraphs, custom family-name packs, multiple child profiles, cloud sync and native wrappers are intentionally out of scope for v1 (the data schema supports future packs/profiles).
- Public repo & Pages site are visible to anyone with the URL; the app holds no personal data and makes no runtime network calls after the first load.

### Credits & licenses
Original code, Szikra/background SVG art, Hungarian script and procedural sounds created for Szóvarázs. Third-party notices: see [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md) (Phaser MIT, Workbox MIT, Baloo 2 SIL OFL 1.1 — full text in `public/licenses/OFL-Baloo-2.txt`, plus Flaticon graphics terms for the gitignored local word/UI/island/app-icon PNGs). Per-item Flaticon authors and source links are listed in `art/flaticon-selection.json`.

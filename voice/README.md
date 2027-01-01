# voice/ — OmniVoice clip pipeline

In-repo tooling to (re)generate Szóvarázs voice clips with
[OmniVoice](https://github.com/k2-fsa/OmniVoice) zero-shot voice cloning from the
owner-provided reference recording. The game itself only ever loads the
committed MP3s + `public/assets/audio/manifest.json` — nothing here runs at
build time or in the browser.

**Everything stays inside this folder. Nothing is installed globally.**

| Path | Committed? | Purpose |
| --- | --- | --- |
| `sample.mp3` | yes | owner-provided 7.0 s Hungarian reference recording |
| `sample_ref.txt` | yes | exact transcript: `Tudja Ön, hogy mi kell ahhoz, hogy ebből ez legyen?` |
| `voice.pt` | yes | OmniVoice `VoiceClonePrompt` (reference audio codes + text); reused across sessions |
| `setup.sh`, `requirements.txt` | yes | project-local Python 3.12 venv: torch 2.8.0 cu128 (RTX 5050 / sm_120) + omnivoice 0.2.1 |
| `make_prompt.py`, `generate.py`, `common.py` | yes | prompt creation, batch clip generation/apply, shared ffmpeg post-processing chain |
| `.venv/`, `.python/`, `.cache/`, `out/` | **no** (gitignored) | virtualenv, uv-managed Python, wheel + Hugging Face model caches, staged MP3s |

Total local footprint of the ignored folders is roughly 15–20 GB (CUDA torch
wheels + uv wheel cache, ~7 GB venv, ~0.1 GB managed Python, ~3 GB OmniVoice +
audio-tokenizer weights). Delete them any time to reclaim the space; the uv cache
(`voice/.cache/uv`) is only needed for reinstalling, and `./voice/setup.sh`
rebuilds the environment and re-downloads the weights into `voice/.cache/huggingface`.

## Provenance & license

- Reference audio + transcript were supplied by the repository owner, who is
  responsible for having the rights/consent to clone the voice. OmniVoice's
  disclaimer forbids unauthorized voice cloning.
- OmniVoice **code** is Apache-2.0. The **pretrained weights are CC-BY-NC**
  (non-commercial) due to training-data constraints — the generated audio is
  only suitable for this free, non-commercial game. Revisit the pipeline if
  the game ever becomes commercial.

## Setup (once)

```bash
./voice/setup.sh        # ~5–15 min on first run (downloads everything into voice/)
```

`setup.sh` exports `UV_CACHE_DIR`, `UV_PYTHON_INSTALL_DIR`, `UV_PYTHON_PREFERENCE=only-managed`,
`HF_HOME` and `TORCH_HOME` into `voice/` before calling `uv`. `common.setup_local_env()`
(called at import time by both Python scripts) forces `HF_HOME`, `TORCH_HOME`,
`TRITON_CACHE_DIR` and `TMPDIR` into `voice/.cache/` and sets `HF_HUB_OFFLINE=1`
as soon as the OmniVoice weights exist in `voice/.cache/huggingface` — so after
the first `make_prompt.py` run, **generation needs no network at all** and never
writes to `~/.cache`, `~/.local` or `/tmp`. (Offline mode also avoids HF kernel
lookups that can stall for minutes or return HTTP 429 on a slow uplink.)
`ffmpeg`/`ffprobe` (already available on this machine) are only *used*, never
installed.

## 1. Create / refresh `voice.pt`

```bash
./voice/.venv/bin/python voice/make_prompt.py
```

- Converts `sample.mp3` to mono 24 kHz WAV (drops cover art), encodes the
  reference once with `model.create_voice_clone_prompt(ref_audio=…, ref_text=sample_ref.txt)`
  and saves `voice.pt`. Requires `sample_ref.txt` (no Whisper download needed).
- Writes `voice/out/prompt_test.mp3` (`Szia! Gyere, olvassunk!`) so you can hear
  the cloned voice right away.
- Re-run after changing `sample.mp3` or `sample_ref.txt`.

## 2. Generate clips (staged, public/ untouched)

```bash
# explicit keys
./voice/.venv/bin/python voice/generate.py --keys space:intro earth:kopeny:fact3

# or every clip still marked source:"placeholder" (optionally by category)
./voice/.venv/bin/python voice/generate.py --pending --category phrase
```

- Text comes from `public/assets/audio/manifest.json` (`text`), which a unit
  test keeps identical to `ALL_CLIPS` in `src/data/clipScript.ts` — edit text
  there first, run `npm test`, then generate.
- Output is staged at `voice/out/<manifest file>` (e.g. `voice/out/hu/ui_space_intro.mp3`)
  through `common.AUDIO_FILTER`: −55 dB lead trim → −70 dB tail trim (keeps
  100 ms) → `loudnorm I=-18:TP=-2:LRA=11` → **300 ms padded tail silence** →
  8 ms fade-in + 50 ms end fade → mono 44.1 kHz 64 kbps MP3. The loudness
  target matches the other clips (voice bus / music ducking calibration), but
  the trim is much gentler than the eSpeak −45 dB / 30 ms-tail chain: neural
  speech decays naturally through the final phoneme, and the old trim cut
  ~200 ms of that decay. Owner listening rounds 1–4 kept reporting endings as
  clipped/too soon, so the tail now matches the human reference recording
  (`sample.mp3`: ~120 ms decay −30→−45 dB, ~580 ms from the last >−30 dB frame
  to the end): measured **420–520 ms after the last >−45 dB frame**, of which
  **320–380 ms is digital silence** (reference: 459 ms). Do not shorten it.
  Existing staged files are skipped; pass `--force` to redo them.
- **Spoken-form overrides — `SPOKEN_OVERRIDES` in `generate.py`:** only the
  TTS input is normalized; `manifest.json` `text` stays the exact displayed
  text (sync-checked against `ALL_CLIPS`). Kinds of overrides:
  - **Numbers:** OmniVoice skips or mangles bare digits in Hungarian (`3,6
    millió`, `2200 km` sounded almost missing to the owner), so numeric clips
    are synthesized from spelled-out Hungarian words (`3,6` → `három egész hat
    tized`, `2200` → `kétezer-kétszáz`). Any remaining digit in the TTS input
    without an override prints a `WARN` during generation — add an override
    and listen closely. `2025-ös` was verified by listening/ASR and reads
    correctly as-is.
  - **Phonetic spelling for ambiguous suffixes:** Hungarian `koppints`
    (koppint + imperative -s) is pronounced [koppincs], but OmniVoice read the
    written form as „koppintsz”. The spoken overrides in `space:intro` and
    `earth:intro` therefore write **`koppincs`** (ASR hears „koppints/koppintj”,
    not „koppintsz”). Use this trick for other ambiguous Hungarian endings.
  - **Pause punctuation:** em-dashes, colons and some commas made OmniVoice
    insert ~1 s pauses or chop the tail into word groups (`earth:kopeny:fact3`
    „van — egy…”, `space:merkur:fact3` „leggyorsabb: nyolcvannyolc…”,
    `space:intro` comma before „csak koppincs rá!”), so those are replaced by
    commas or removed in the spoken override. After generating, check internal
    gaps with `silencedetect=noise=-32dB:d=0.10` for micro-breaks and
    `-38dB:d=0.28` for long pauses (sentence-boundary pauses are fine; they
    must not land mid-phrase — confirm with Whisper word timestamps).
- **Speed — `DEFAULT_SPEED` / `SPEED_OVERRIDES` in `generate.py`:** OmniVoice
  at 1.0 and 1.15 spoke too slowly for the owner, so the default is **1.3**
  (`--speed` overrides it, >1 faster). Per-clip overrides: `earth:belsomag:fact1`
  1.35, `earth:kopeny:fact3` 1.35, `earth:kulsomag:fact1` 1.4,
  `ui:locked_island` 1.4, `ui:island_all_done` 1.4, `space:intro` 1.45 (at
  1.3 it was still too slow and word-by-word; see seeds — `space:intro` was
  audited at several speeds/wording variants before the final pick).
  `--apply` refuses clips over their exact ceiling.
- **Seeded takes — `SEED_OVERRIDES` in `generate.py`:** takes are stochastic
  (`position_temperature`), so the same text/speed gives different readings.
  For clips where one take was chosen after auditioning, the chosen
  `torch.manual_seed` is recorded and reproduces the take byte-identically on
  this machine: `space:intro` seed 303 at speed 1.45 (smooth whole-sentence
  flow, 6.46 s, no comma before „csak koppincs rá!”), `earth:intro` seed 88
  (correct „koppincs”, no mid-phrase pause), `ui:island_all_done` seed 55
  (final „Ügyes vagy!” rises to ~200 Hz from a ~133 Hz body = praising tone).
  To audition, generate 6–8 candidates with different seeds, measure durations,
  fine pauses (`silencedetect=-32dB:0.10`), F0 (`librosa.pyin`, last phrase vs
  body) and run Whisper ASR, pick one, then record its seed here.
- **Word clips (`word:<id>:slow|normal|phrase`):** `word_normal` (the bare word)
  and `word_*:phrase` use the default 1.3 speed. `word_slow` is generated from
  the word text at the same speed and then **pitch-preserving time-stretched**
  with `atempo=0.71` (~1.4×, `WORD_SLOW_STRETCH` in `generate.py` +
  `audio_filter(stretch)` in `common.py`): OmniVoice's own `speed<1` did not
  reliably slow an isolated word (the duration estimator is noisy for one-word
  input and a "slow" take could come out shorter than the normal one).
  `word_seed_for()` seeds each word's `normal` and `slow` clips identically
  (crc32 of the word id → stable across runs), so both use the very same raw
  take and the slow clip is always ~1.4× the normal performance.
- **Phonemes (`ph:*`):** stay eSpeak placeholders — OmniVoice cannot produce
  isolated pure phonemes reliably (single letters are read as letter names or
  with a trailing vowel), and these clips teach the pure sounds.
- Tuning knobs: `--speed` (default 1.3; per-clip/reproducible takes use the
  dicts above), `--num-step 32` (32 default, 16 faster), `--language hu`
  (default; pass `--language ''` for language-agnostic), `--device cpu` fallback.
- Every generated line prints its duration vs. the previous clip and its exact
  `maxDurationMs` ceiling; `⚠ OVER … CEILING` flags clips that need a faster
  speed or shorter text.

## 3. Listen, then apply

The **owner listening gate is mandatory**: listen to the staged files in
`voice/out/` (and compare with the current MP3s) before applying. There is no
automated quality gate — `espeak-ng -x` phoneme checks do not apply to neural
TTS output.

```bash
./voice/.venv/bin/python voice/generate.py --apply --keys space:intro earth:kopeny:fact3
# or apply everything currently staged in voice/out/
./voice/.venv/bin/python voice/generate.py --apply --staged-all
```

`--apply` overwrites the MP3s at their existing `public/assets/audio/...`
paths (so filenames, precache and Service Worker revalidation need no code
changes) and updates each manifest entry: `source: "omnivoice"` and the freshly
measured `durationSec`. Manifest order, `text`, `category` and extra fields are
kept intact.

## 2027 curriculum refresh notes

- All generation runs inside the project folder: `common.setup_local_env()` pins
  `HF_HOME`/`TORCH_HOME`/`TRITON_CACHE_DIR`/`TMPDIR` under `voice/.cache/` and sets
  `HF_HUB_OFFLINE=1`; no external app or tool outside the repo (e.g. VoiceStudio)
  is used. Owner listening approval is still mandatory before `--apply`.
- 12 renamed/replaced words (`banan`, `vonat`, `gitar`, `kabat`, `flamingo`,
  `lajhar`, `teknos`, `kolibri`, `keselyu`, `pelikan`, `bagoly`, `strucc`)
  replace 36 old word clips 1-for-1; all 36 are now `"omnivoice"` (total stays
  332 omnivoice + 38 placeholder = 370 clips). `ph:dzs` / `ph_dzs.mp3` was replaced
  by `ph:j` / `ph_j.mp3` (eSpeak input `[[j]][[j]][[j]][[j]]`, 0.347 s pure glide,
  manifest `text: "j"`).
- `SPOKEN_OVERRIDES` / `SEED_OVERRIDES` in `generate.py` record the approved takes:
  - Final `.` in phrase overrides (manifest keeps `!`) gives natural 150–500 ms
    endings instead of abrupt 43–55 ms stops.
  - `strucc`: phonetic `struc` (single `c` = correct `[ts]`), seeds 37 (word/phrase).
  - `flamingó`: single-`m` word seed 67; phrase `flamingó! Rózsa szín a flamingó.`
    seed 23 (`Rózsa szín` keeps both sibilants audible and avoids “flámingó”).
  - `banán`: phrase seed 67 (strong final `n`; seed 11 swallowed the `n`).
  - `kolibri`: phrase seed 47 (first-word F0 ~167 Hz vs ~457 Hz artifact on seed 71).
  - Other phrase seeds: `keselyu` 53, `kabat` 11, `gitar` 23, `vonat` 23,
    `lajhar` 23, `teknos` 53, `pelikan` 11, `bagoly` 61; word seeds `vonat` 41,
    `bagoly` 41.
  - `kabat` and `gitar` word normal/slow clips are not bare-word syntheses
    (OmniVoice stretched the long vowels): they are cut from the first word of
    their approved phrase takes (cut at 0.72 s and 0.70 s inside silence), then
    encoded with `encode_mp3` (normal) and `stretch=0.71` (slow).
- Three new SFX (`public/assets/audio/sfx/{pluck,bite,chug}.mp3`) were synthesized
  locally with numpy + ffmpeg for `gitár`, `banán` and `vonat`; `ALL_SFX_IDS`
  lists 61 stems equal to the SFX files on disk while the 48 core SFX stay unique.

## After applying

- `npm test` (manifest text/duration/source checks), `npm run build`, full E2E
  chain, then update per-source clip counts and measured sizes in
  `DEVELOPMENT.md` (→ "Voice & audio assets") per the normal release workflow.
- `source: "omnivoice"` clips are **never overwritten by eSpeak re-synthesis**;
  regenerate them only through this pipeline.

#!/usr/bin/env python3
"""Generate Szóvarázs voice clips with OmniVoice and the cloned voice.pt.

Two-step workflow (owner listening gate between the steps):
  1. Generate into the staging folder voice/out/ (same relative path as the
     asset, e.g. voice/out/hu/ui_space_intro.mp3). Nothing in public/ changes.
       python voice/generate.py --keys space:intro earth:kopeny:fact3
       python voice/generate.py --pending --category phrase
  2. After the owner approves the staged MP3s, apply them: overwrite the files
     at their existing public/assets/audio/ paths, set source "omnivoice" and
     refresh durationSec in public/assets/audio/manifest.json.
       python voice/generate.py --apply --keys space:intro earth:kopeny:fact3
       python voice/generate.py --apply --staged-all

Everything stays project-local (voice/.cache via common.setup_local_env) and
runs offline once make_prompt.py has cached the weights.
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
import tempfile
import zlib
from pathlib import Path

from common import (
    AUDIO_DIR, CACHE_DIR, MANIFEST, MODEL_ID, OUT_DIR, PROMPT_PATH, ROOT,
    encode_mp3, probe_duration, setup_local_env,
)

setup_local_env()

# Spoken-form overrides for TTS input only. manifest.json "text" stays the exact
# displayed text (sync-checked against ALL_CLIPS in src/data/clipScript.ts),
# but OmniVoice skips or mangles bare digits in Hungarian — the owner heard
# "3,6 millió" and "2200 km" as almost missing. Numeric clips are therefore
# spoken from spelled-out Hungarian words here. When adding an override, check
# the Hungarian number reading (3,6 -> "három egész hat tized"; 2200 ->
# "kétezer-kétszáz") and keep everything else word-for-word identical.
SPOKEN_OVERRIDES = {
    # "koppints" (koppint + imperative -s) is pronounced [koppincs] in Hungarian. Spelling it
    # "koppints" let OmniVoice say "koppintsz"; the phonetic spelling "koppincs" fixes the [tʃ] sound.
    # No comma after "bolygóról": with the comma OmniVoice chopped the tail into word groups.
    "space:intro": "Üdv a Naprendszerben! Ha szeretnél többet megtudni egy bolygóról csak koppincs rá!",
    "earth:intro": "Üdv a Föld belsejében! Koppincs egy rétegre, ha szeretnél többet megtudni róla!",
    "earth:belsomag:fact1": "Olyan forró, mint a Nap felszíne, mégis szilárd: a nyomás három egész hat tized millió légköri nyomásnak felel meg.",
    "earth:kulsomag:fact1": "A külső mag folyékony és körülbelül kétezer-kétszáz kilométer vastag: a nyíróhullámok nem hatolnak át rajta.",
    # The em-dash made OmniVoice insert a full 1 s pause mid-sentence ("van — egy Afrika"); a comma keeps it flowing.
    "earth:kopeny:fact3": "A köpeny alján két kontinensnyi rejtélyes kőzettömb van, egy Afrika, egy pedig a Csendes-óceán alatt.",
    # The colon produced a 0.9 s pause after "leggyorsabb"; a comma keeps the fact flowing at a child-friendly pace.
    "space:merkur:fact3": "Az első bolygó pályája a leggyorsabb, nyolcvannyolc nap alatt kerüli meg a Napot.",
    # Remaining space facts: em-dash -> comma (OmniVoice inserts ~1 s pauses at em-dashes).
    "space:venusz:fact3": "A második bolygón egyetlen nap hosszabb, mint egy év, olyan lassan forog.",
    "space:fold:fact1": "A Föld a Naptól számítva a harmadik bolygó, a mi otthonunk, ahol élet van.",
    "space:mars:fact1": "A Mars a Naptól számítva a negyedik bolygó, vörös színű, mert rozsdás por fedi.",
    "space:jupiter:fact2": "Az ötödik bolygó főleg gázokból áll, Nagy Vörös Foltja nagyobb is, mint a Föld!",
    "space:szaturnusz:fact1": "A Szaturnusz a Naptól számítva a hatodik bolygó, fénylő gyűrűk díszítik.",
    "space:szaturnusz:fact3": "A hatodik bolygó átlagos sűrűsége kisebb a víznél, egy óriásmedencében úszna.",
    "space:uranusz:fact1": "Az Uránusz a Naptól számítva a hetedik bolygó, világoskék színét a metángáz okozza.",
    "space:neptunusz:fact1": "A Neptunusz a Naptól számítva a nyolcadik, legtávolabbi bolygó, és gyönyörűen kék.",
    "space:hold:fact2": "Magától nem világít, a Nap fényét veri vissza felénk.",
    "space:halley:fact3": "Nagyjából hetvenhat évente tér vissza, legközelebb kétezerhatvanegyben!",
    # Remaining Earth facts: digits spelled out in Hungarian + em-dash/colon -> comma.
    "earth:kereg:fact1": "A kéreg az óceánok alatt öt és tíz kilométer vastag, szárazföldön harminc és negyven kilométer körül.",
    "earth:kereg:fact2": "A szárazföldben gránit van, az óceánok alatt bazalt, a könnyebb gránit magasabban úszik.",
    "earth:kereg:fact3": "A kéreg alsó határa a Moho-határ, itt a földrengéshullámok sebessége hirtelen megugrik.",
    "earth:litoszfera:fact1": "A litoszféra a merev külső héj, a földkéreg és a köpeny legfelső, szilárd része együtt.",
    "earth:litoszfera:fact2": "A lemezek évente egy és tizenöt centimétert mozdulnak, nagyjából olyan gyorsan, mint a körmünk nő.",
    "earth:asztenszfera:fact3": "A benne lévő kis mennyiségű víz és az ezerháromszáz fok körüli hő teszi lágyabbá a kőzetet.",
    "earth:kopeny:fact1": "A köpeny körülbelül kétezer-kilencszáz kilométer vastag, a Föld térfogatának körülbelül nyolcvannégy százaléka.",
    "earth:kulsomag:fact2": "Folyékony vas-nikkel négyezer és ötezer-ötszáz fok között, könnyű elemekkel, hidrogénnel is.",
    "earth:belsomag:fact2": "Évente körülbelül egy milliméterrel nő a külső magból fagyó vasból, nagyjából egy milliárd éves lehet.",
    # Renamed word "strucc" (2027 curriculum): OmniVoice read "strucc" as "struk/struck"
    # (English bias on "cc"). Single-c "struc" is read with the correct Hungarian [ts] sound
    # (audited with whisper-large-v3-turbo: "Struc!"). Manifest text keeps the correct "strucc".
    "word:strucc:normal": "struc",
    "word:strucc:slow": "struc",
    "word:strucc:phrase": "Struc! Fut a struc.",
    # Renamed word "flamingó": OmniVoice pronounced the first vowel long ("flámingó")
    # and "rózsaszín" collapsed to "rózaszín". Spaced "Rózsa szín" makes both sibilants
    # audible; the owner-approved short-a phrase take uses lowercase "flamingó!" at
    # seed 23 (audited with whisper-large-v3-turbo: "Flamingó, rózsaszín a flamingó.",
    # vowel formants 497/1232 first and 732/1295 last, smooth 370 ms ending). The
    # owner-approved isolated word is seed 67 (single-m "flamingó"). Manifest text
    # keeps the correct spelling.
    "word:flamingo:phrase": "flamingó! Rózsa szín a flamingó.",
    # 2027 renamed words — phrase endings use a gentle final period in the TTS input
    # (manifest/display text keeps the "!"): a final "!" made OmniVoice stop abruptly
    # (20->45 dB decay only 43-55 ms, sounding clipped to the owner); a period gives a
    # natural ~150-400 ms decay while the words and tone stay identical.
    "word:keselyu:phrase": "Keselyű! Magasan száll a keselyű.",
    "word:kabat:phrase": "Kabát! Meleg a kabát.",
    "word:gitar:phrase": "Gitár! Szól a gitár.",
    "word:banan:phrase": "Banán! Sárga a banán.",
    "word:vonat:phrase": "Vonat! Dübörög a vonat.",
    "word:lajhar:phrase": "Lajhár! Lassú a lajhár.",
    "word:teknos:phrase": "Teknős! Úszik a teknős.",
    "word:kolibri:phrase": "Kolibri! Kicsi a kolibri.",
    "word:pelikan:phrase": "Pelikán! Repül a pelikán.",
    "word:bagoly:phrase": "Bagoly! Csücsül a bagoly.",
}

# Speaking speed. OmniVoice at 1.0 speaks noticeably slower than the eSpeak
# placeholders; the owner heard the pilot as "a bit too slow" at 1.0 and still
# "a bit slow" at 1.15, so the default for OmniVoice clips is 1.3 (landing at or
# just under the old eSpeak clip lengths). Per-clip overrides push the longest
# lines a little further; recorded here so regenerating a clip reproduces the
# approved take settings.
DEFAULT_SPEED = 1.3
SPEED_OVERRIDES = {
    "earth:belsomag:fact1": 1.35,
    "earth:kopeny:fact3": 1.35,
    "earth:kulsomag:fact1": 1.4,
    "space:intro": 1.45,
    "ui:locked_island": 1.4,
    "ui:island_all_done": 1.4,
}

# Chosen take seeds (torch.manual_seed before generation) for clips where one
# specific stochastic take was approved by the owner after listening — e.g.
# praising higher pitch on the final phrase, or smooth phrasing without stray
# pauses or over-articulated word starts. Recorded here so regenerating a clip
# with the same speed/text reproduces the approved take.
SEED_OVERRIDES: dict[str, int] = {
    "space:intro": 303,  # smooth whole-sentence flow, no word-group choppiness (auditioned at speed 1.45)
    "earth:intro": 88,   # "koppincs" heard correctly, no mid-phrase pause
    "ui:intro_kincskereso": 23,  # 2027 wording "találd meg a hozzá tartozó képet!" - compact take, no long internal pauses
    "ui:island_all_done": 55,  # "Ügyes vagy!" rises to ~200 Hz vs ~133 Hz body, pause before it
    # 2027 renamed curriculum words (auditioned seeds; normal/slow share the same seed per word
    # so the slow clip is always the stretched version of the exact normal take).
    # Note: word:kabat:{normal,slow} and word:gitar:{normal,slow} are NOT synthesized from
    # bare words (OmniVoice stretched their long vowels). They are cut from the first word
    # of their approved phrase clips instead (see DEVELOPMENT.md). word:flamingo:normal/slow
    # uses the owner-approved bare-word seed 67 (single-m "flamingó").
    "word:flamingo:normal": 67,
    "word:flamingo:slow": 67,
    "word:vonat:normal": 41,
    "word:vonat:slow": 41,
    "word:bagoly:normal": 41,
    "word:bagoly:slow": 41,
    "word:strucc:normal": 37,
    "word:strucc:slow": 37,
    "word:keselyu:phrase": 53,
    "word:kabat:phrase": 11,
    "word:gitar:phrase": 23,
    "word:strucc:phrase": 13,
    "word:banan:phrase": 67,
    "word:vonat:phrase": 23,
    "word:flamingo:phrase": 23,
    "word:lajhar:phrase": 23,
    "word:teknos:phrase": 53,
    "word:kolibri:phrase": 47,
    "word:pelikan:phrase": 11,
    "word:bagoly:phrase": 61,
}

# Word clips: `word_slow` is a deliberately stretched, connected reading (~1.4x
# the normal clip's speech). OmniVoice `speed<1` does not slow an isolated word
# reliably, so the slow take is generated like a normal word and pitch-preserving
# time-stretched with atempo=0.71 (~1.41x) in the ffmpeg chain.
WORD_SLOW_STRETCH = 0.71


def stretch_for(key: str) -> float | None:
    if key.startswith("word:") and key.endswith(":slow"):
        return WORD_SLOW_STRETCH
    return None


def word_seed_for(key: str) -> int | None:
    """Deterministic seed shared by a word's `normal` and `slow` clips.

    With the same seed, word text, speed and settings, the raw take is identical
    for `word:<id>:normal` and `word:<id>:slow`; the slow clip is then just
    atempo-stretched, so it is always ~1.4x the normal performance (no random
    take can make "slow" shorter than "normal").
    """
    if key.startswith("word:") and (key.endswith(":normal") or key.endswith(":slow")):
        wid = key.split(":")[1]
        return 100000 + (zlib.crc32(wid.encode("utf-8")) % 90000)
    return None

# Upper duration ceilings per category (mirrors ClipDef.maxDurationMs in
# src/data/clipScript.ts; explorer fact/intro clips override the phrase default).
CATEGORY_MAX_SEC = {"phoneme": 1.5, "word_slow": 3.5, "word_normal": 2.0, "ui": 6.0, "phrase": 12.0}


def max_seconds_for(key: str, category: str) -> float:
    """Exact ClipDef.maxDurationMs ceiling in seconds (mirrors clipScript.ts)."""
    if key == "space:intro":
        return 9.0
    if key == "earth:intro":
        return 9.0
    if key.startswith("space:"):
        return 9.0
    if key.startswith("earth:"):
        return 12.0
    if category == "phrase" and key.startswith("word:"):
        return 5.0
    return CATEGORY_MAX_SEC.get(category, 12.0)


def load_manifest() -> dict:
    return json.loads(MANIFEST.read_text(encoding="utf-8"))


def save_manifest(data: dict) -> None:
    MANIFEST.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def load_model(device: str):
    import torch
    from omnivoice import OmniVoice

    if device == "auto":
        device = "cuda:0" if torch.cuda.is_available() else "cpu"
    dtype = torch.float16 if device.startswith("cuda") else torch.float32
    print(f"Loading {MODEL_ID} on {device} ({dtype})...", flush=True)
    return OmniVoice.from_pretrained(MODEL_ID, device_map=device, dtype=dtype)


def select_keys(clips: dict, keys: list[str] | None, categories: list[str] | None, pending: bool) -> list[str]:
    if keys:
        unknown = [k for k in keys if k not in clips]
        if unknown:
            sys.exit(f"Unknown clip key(s): {', '.join(unknown)}")
        return list(keys)
    if pending:
        cat = set(categories or [])
        chosen = [k for k, v in clips.items() if v.get("source") == "placeholder" and (not cat or v.get("category") in cat)]
        if not chosen:
            sys.exit("No pending placeholder clips match.")
        return chosen
    sys.exit("Pass --keys KEY [KEY ...] or --pending (optionally with --category).")


def cmd_generate(args: argparse.Namespace, manifest: dict) -> None:
    clips = manifest["clips"]
    keys = select_keys(clips, args.keys, args.category, args.pending)

    import numpy as np
    import soundfile as sf
    import torch
    from omnivoice import VoiceClonePrompt

    if not PROMPT_PATH.exists():
        sys.exit(f"Missing {PROMPT_PATH} — run: python voice/make_prompt.py")
    if args.seed is not None:
        torch.manual_seed(args.seed)

    model = load_model(args.device)
    prompt = VoiceClonePrompt.load(str(PROMPT_PATH))

    for key in keys:
        entry = clips[key]
        staged = OUT_DIR / entry["file"]
        if staged.exists() and not args.force:
            print(f"SKIP  {key} (already staged at {staged.relative_to(ROOT)}; use --force to redo)")
            continue
        text = entry["text"]
        speak_text = SPOKEN_OVERRIDES.get(key, text)
        speed = SPEED_OVERRIDES.get(key, args.speed)
        stretch = stretch_for(key)
        seed = SEED_OVERRIDES.get(key)
        auto_seed = seed is None
        if auto_seed:
            seed = word_seed_for(key)
        if re.search(r"\d", speak_text):
            print(f"WARN  {key}: digits in TTS input without a SPOKEN_OVERRIDES entry — OmniVoice may skip/misread them; listen carefully.", flush=True)
        if speak_text != text:
            print(f"      spoken override: {speak_text}", flush=True)
        tags = (f" [speed={speed}]" if speed != 1.0 else "") + (f" [seed={seed}]" if seed is not None and not auto_seed else "")
        print(f"GEN   {key}{tags}: {text}", flush=True)
        if seed is not None:
            torch.manual_seed(seed)
        kwargs = dict(text=speak_text, voice_clone_prompt=prompt, num_step=args.num_step, speed=speed)
        if args.language:
            kwargs["language"] = args.language
        audio = model.generate(**kwargs)
        wav_data = np.asarray(audio[0], dtype=np.float32)
        with tempfile.TemporaryDirectory(dir=CACHE_DIR, prefix="gen-") as tmp:
            wav = Path(tmp) / "gen.wav"
            sf.write(str(wav), wav_data, 24000)
            encode_mp3(wav, staged, stretch=stretch)
        dur = probe_duration(staged)
        old = entry.get("durationSec")
        limit = max_seconds_for(key, entry["category"])
        flag = f"  ⚠ OVER {limit:.0f}s CEILING" if dur > limit else ""
        print(f"      -> {staged.relative_to(ROOT)}  {dur:.2f}s (was {old}s; ceiling {limit:.0f}s){flag}", flush=True)

    print(f"\nStaged {len(keys)} clip(s) in {OUT_DIR.relative_to(ROOT)}/ — listen before applying.")


def cmd_apply(args: argparse.Namespace, manifest: dict) -> None:
    clips = manifest["clips"]
    if args.keys:
        keys = select_keys(clips, args.keys, None, False)
    elif args.staged_all:
        keys = [k for k, v in clips.items() if (OUT_DIR / v["file"]).exists()]
        if not keys:
            sys.exit("No staged MP3s found in voice/out/.")
    else:
        sys.exit("Pass --keys KEY [KEY ...] or --staged-all with --apply.")

    missing = [k for k in keys if not (OUT_DIR / clips[k]["file"]).exists()]
    if missing:
        sys.exit(f"Not staged yet: {', '.join(missing)} — generate them first.")

    over = []
    for key in keys:
        entry = clips[key]
        staged = OUT_DIR / entry["file"]
        dur = probe_duration(staged)
        limit = max_seconds_for(key, entry["category"])
        if dur > limit:
            over.append(f"{key}: {dur:.2f}s > {limit:.0f}s")
        dest = AUDIO_DIR / entry["file"]
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(staged, dest)
        old_source, old_dur = entry.get("source"), entry.get("durationSec")
        entry["source"] = "omnivoice"
        entry["durationSec"] = round(dur, 2)
        print(f"APPLY {key}: {old_source}/{old_dur}s -> omnivoice/{entry['durationSec']}s  ({entry['file']})")

    if over:
        sys.exit("Refusing to apply: duration ceiling exceeded — " + "; ".join(over))
    save_manifest(manifest)
    print(f"\nUpdated {MANIFEST.relative_to(ROOT)} ({len(keys)} clip(s)).")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("keys", nargs="*", help="clip keys, e.g. space:intro earth:kopeny:fact3")
    parser.add_argument("--keys", nargs="+", dest="keys_opt", help="same as positional keys")
    parser.add_argument("--pending", action="store_true", help="select every clip whose manifest source is still placeholder")
    parser.add_argument("--category", action="append", help="limit --pending to category (repeatable: phrase, ui, ...)")
    parser.add_argument("--apply", action="store_true", help="copy staged MP3s into public/assets/audio and update manifest.json")
    parser.add_argument("--staged-all", action="store_true", help="with --apply: apply every staged MP3 in voice/out/")
    parser.add_argument("--force", action="store_true", help="regenerate even if a staged MP3 already exists")
    parser.add_argument("--speed", type=float, default=DEFAULT_SPEED, help=f"default speaking speed factor (default {DEFAULT_SPEED}; >1 faster; per-clip overrides win)")
    parser.add_argument("--num-step", type=int, default=32, help="diffusion steps (16 for faster inference)")
    parser.add_argument("--language", default="hu", help="OmniVoice language code (default hu; '' = language-agnostic)")
    parser.add_argument("--seed", type=int, default=None, help="torch manual seed for reproducible takes")
    parser.add_argument("--device", default="auto", help="auto | cuda:0 | cpu")
    args = parser.parse_args()
    args.keys = (args.keys_opt or []) + (args.keys or [])

    manifest = load_manifest()
    if args.apply:
        cmd_apply(args, manifest)
    else:
        cmd_generate(args, manifest)


if __name__ == "__main__":
    main()

"""Shared helpers for the voice/ OmniVoice pipeline.

Kept project-local: every cache, weight and temp file lives under voice/.cache/
(gitignored). Imported by make_prompt.py and generate.py.
"""
from __future__ import annotations

import os
import subprocess
from pathlib import Path

VOICE_DIR = Path(__file__).resolve().parent
ROOT = VOICE_DIR.parent
AUDIO_DIR = ROOT / "public" / "assets" / "audio"
MANIFEST = AUDIO_DIR / "manifest.json"
OUT_DIR = VOICE_DIR / "out"
CACHE_DIR = VOICE_DIR / ".cache"
PROMPT_PATH = VOICE_DIR / "voice.pt"
SAMPLE_PATH = VOICE_DIR / "sample.mp3"
REF_TXT_PATH = VOICE_DIR / "sample_ref.txt"
MODEL_ID = "k2-fsa/OmniVoice"


def setup_local_env() -> None:
    """Force all caches/temp dirs into voice/.cache and go offline once cached.

    Must run before importing torch / omnivoice / transformers. Never writes to
    ~/.cache, ~/.local or /tmp.
    """
    tmp = CACHE_DIR / "tmp"
    tmp.mkdir(parents=True, exist_ok=True)
    os.environ["HF_HOME"] = str(CACHE_DIR / "huggingface")
    os.environ["TORCH_HOME"] = str(CACHE_DIR / "torch")
    os.environ["TRITON_CACHE_DIR"] = str(CACHE_DIR / "triton")
    os.environ["TMPDIR"] = str(tmp)
    # Once make_prompt.py has downloaded the weights, never touch the network
    # again: HF metadata revalidation / kernel lookups can stall for minutes
    # (or return HTTP 429) on a slow uplink.
    if (CACHE_DIR / "huggingface" / "hub" / "models--k2-fsa--OmniVoice").is_dir():
        os.environ.setdefault("HF_HUB_OFFLINE", "1")


# Post-processing chain for OmniVoice clips (WAV 24 kHz -> committed-format MP3:
# mono 44.1 kHz 64 kbps). It shares the eSpeak chain's loudness target
# (loudnorm I=-18:TP=-2:LRA=11, so music ducking / voice bus stay calibrated) but
# NOT its -45 dB trim: neural speech decays naturally through the last phoneme,
# and trimming at -45 dB with a 30 ms tail cut ~200 ms of that decay — the owner
# heard most endings as clipped ("the second half of the last letter").
# Owner feedback round 4: endings still felt ~50-100 ms short, so the tail now
# matches the human reference recording (voice/sample.mp3: ~180 ms decay to
# -55 dB and ~580 ms from the last >-30 dB frame to the end):
#   gentle -55 dB lead trim, -70 dB tail trim (only the fade to digital silence),
#   loudness, 300 ms padded tail silence, 8 ms fade-in, 50 ms end fade (in the
#   trailing silence, never over audible speech).
# Measured result on a 1.3x take: 680 ms after last >-30 dB, 440 ms after -45 dB,
# 350 ms digital-silence tail.
def audio_filter(stretch: float | None = None) -> str:
    """The OmniVoice post-processing chain; `stretch` adds pitch-preserving atempo.

    `word:*:slow` clips pass stretch=WORD_SLOW_STRETCH (0.71 -> ~1.4x longer):
    OmniVoice's `speed<1` does not reliably slow a single isolated word (the
    duration estimator is noisy for one-word inputs and the take can come out
    faster than the normal clip), so the slow clip is a time-stretched take.
    """
    mid = f"atempo={stretch}," if stretch else ""
    return (
        "silenceremove=start_periods=1:start_threshold=-55dB:start_silence=0.02,"
        "areverse,"
        "silenceremove=start_periods=1:start_threshold=-70dB:start_silence=0.10,"
        "areverse,"
        f"{mid}"
        "loudnorm=I=-18:TP=-2:LRA=11,"
        "apad=pad_dur=0.30,"
        "afade=t=in:st=0:d=0.008,"
        "areverse,afade=t=in:st=0:d=0.05,areverse"
    )


AUDIO_FILTER = audio_filter()


def encode_mp3(wav: Path, mp3: Path, stretch: float | None = None) -> None:
    """WAV -> committed-format MP3 (mono, 44.1 kHz, 64 kbps, loudness-normalized)."""
    mp3.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            "ffmpeg", "-y", "-loglevel", "error", "-i", str(wav),
            "-af", audio_filter(stretch),
            "-codec:a", "libmp3lame", "-b:a", "64k", "-ar", "44100", "-ac", "1",
            "-map_metadata", "-1", str(mp3),
        ],
        check=True,
    )


def probe_duration(path: Path) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", str(path)],
        check=True, capture_output=True, text=True,
    ).stdout.strip()
    return float(out)

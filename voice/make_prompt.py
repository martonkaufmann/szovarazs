#!/usr/bin/env python3
"""Create voice/voice.pt — the reusable OmniVoice VoiceClonePrompt.

Inputs (both committed, owner-provided):
  voice/sample.mp3      reference recording (7.0 s Hungarian sentence)
  voice/sample_ref.txt  exact transcript of the reference recording

Output:
  voice/voice.pt              OmniVoice prompt (reference audio codes + text);
                              loaded by generate.py so later sessions skip audio encoding
  voice/out/prompt_test.mp3   one generated test line to hear the clone

Re-run after changing sample.mp3 or sample_ref.txt. Everything stays in
voice/.cache (weights, temp files; gitignored) and runs offline once cached.
"""
from __future__ import annotations

import subprocess
import sys
import tempfile
from pathlib import Path

from common import CACHE_DIR, MODEL_ID, OUT_DIR, PROMPT_PATH, REF_TXT_PATH, ROOT, SAMPLE_PATH, encode_mp3, setup_local_env

setup_local_env()

# One short line to audition the cloned voice right after creating the prompt.
TEST_TEXT = "Szia! Gyere, olvassunk!"


def main() -> None:
    if not SAMPLE_PATH.exists():
        sys.exit(f"Missing reference audio: {SAMPLE_PATH}")
    if not REF_TXT_PATH.exists() or not REF_TXT_PATH.read_text(encoding="utf-8").strip():
        sys.exit(f"Missing transcript: {REF_TXT_PATH} (write the exact Hungarian text spoken in sample.mp3)")
    ref_text = " ".join(REF_TXT_PATH.read_text(encoding="utf-8").split())

    import numpy as np
    import soundfile as sf
    import torch
    from omnivoice import OmniVoice

    device = "cuda:0" if torch.cuda.is_available() else "cpu"
    dtype = torch.float16 if device.startswith("cuda") else torch.float32

    # Mono 24 kHz WAV without cover art / metadata (sample.mp3 carries an embedded PNG).
    ref_wav = CACHE_DIR / "sample_ref.wav"
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", str(SAMPLE_PATH), "-vn", "-ac", "1", "-ar", "24000", "-map_metadata", "-1", str(ref_wav)],
        check=True,
    )

    print(f"Loading {MODEL_ID} on {device} ({dtype})...", flush=True)
    model = OmniVoice.from_pretrained(MODEL_ID, device_map=device, dtype=dtype)

    print(f"Encoding reference: {SAMPLE_PATH.name} + {REF_TXT_PATH.name}", flush=True)
    prompt = model.create_voice_clone_prompt(ref_audio=str(ref_wav), ref_text=ref_text)
    prompt.save(str(PROMPT_PATH))
    print(f"Saved {PROMPT_PATH.relative_to(ROOT)} ({PROMPT_PATH.stat().st_size} bytes)")

    print(f"Audition line: {TEST_TEXT}", flush=True)
    audio = model.generate(text=TEST_TEXT, language="hu", voice_clone_prompt=prompt, num_step=32, speed=1.0)
    test_mp3 = OUT_DIR / "prompt_test.mp3"
    with tempfile.TemporaryDirectory(dir=CACHE_DIR, prefix="prompt-") as tmp:
        wav = Path(tmp) / "test.wav"
        sf.write(str(wav), np.asarray(audio[0], dtype=np.float32), 24000)
        encode_mp3(wav, test_mp3)
    print(f"Wrote {test_mp3.relative_to(ROOT)} — listen to audition the cloned voice.")


if __name__ == "__main__":
    main()

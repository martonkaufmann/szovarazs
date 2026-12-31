#!/usr/bin/env bash
# Project-local OmniVoice environment for Szóvarázs.
# Installs NOTHING globally and downloads nothing outside this folder:
#   voice/.venv     Python 3.12 virtualenv (torch cu128 + omnivoice)
#   voice/.python   uv-managed interpreter, only if it had to be downloaded
#   voice/.cache    uv wheel cache + Hugging Face / torch model caches
# Re-running is a no-op once everything is installed.
set -euo pipefail

VOICE_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$VOICE_DIR"

export UV_CACHE_DIR="$VOICE_DIR/.cache/uv"
export UV_PYTHON_INSTALL_DIR="$VOICE_DIR/.python"
export UV_PYTHON_PREFERENCE=only-managed
export HF_HOME="$VOICE_DIR/.cache/huggingface"
export TORCH_HOME="$VOICE_DIR/.cache/torch"

mkdir -p "$UV_CACHE_DIR" "$HF_HOME" "$TORCH_HOME"

if [[ ! -x "$VOICE_DIR/.venv/bin/python" ]]; then
  uv venv --python 3.12 "$VOICE_DIR/.venv"
fi

PY="$VOICE_DIR/.venv/bin/python"

# torch 2.8.0 cu128 wheels: required for RTX 5050 (Blackwell, sm_120).
# cu128 index is primary so torch/torchaudio always come from it; PyPI is only
# the fallback for their pure-Python dependencies.
uv pip install --python "$PY" \
  --index-url https://download.pytorch.org/whl/cu128 \
  --extra-index-url https://pypi.org/simple \
  "torch==2.8.0" "torchaudio==2.8.0"

uv pip install --python "$PY" -r "$VOICE_DIR/requirements.txt"

"$PY" - <<'EOF'
import torch
print("torch:", torch.__version__, "| cuda available:", torch.cuda.is_available())
if torch.cuda.is_available():
    print("device:", torch.cuda.get_device_name(0), "| capability:", torch.cuda.get_device_capability(0))
EOF

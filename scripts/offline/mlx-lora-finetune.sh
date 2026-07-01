#!/usr/bin/env bash
#
# mlx-lora-finetune.sh — Offline Local-Model Export Edition
#
# Thin wrapper around `mlx_lm.lora` (MLX-LM's LoRA fine-tune CLI) with
# defaults sized for an 8-14B base model on a 48GB unified-memory Mac.
#
# This script does NOT run anywhere except your own machine — it needs
# MLX (Apple Silicon only) and real GPU/unified-memory capacity that isn't
# available in the Replit sandbox this task was built in. It has not been
# executed end-to-end; verify `mlx_lm.lora --help` still matches these
# flags before relying on it (MLX-LM's CLI changes fairly often).
#
# Usage:
#   ./mlx-lora-finetune.sh --model <hf-repo-or-local-path> --data <dir> [--iters N]
#
#   --data must be a directory containing train.jsonl and valid.jsonl in
#   the MLX-LM chat format (see docs/offline-edition/FINE_TUNING.md for how
#   to build these from export-offline-training-data.ts output).
#
# Requires: pip install mlx-lm

set -euo pipefail

MODEL=""
DATA=""
ITERS=600
BATCH_SIZE=4
LEARNING_RATE=1e-5
OUT_DIR=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --model) MODEL="$2"; shift 2 ;;
    --data) DATA="$2"; shift 2 ;;
    --iters) ITERS="$2"; shift 2 ;;
    --batch-size) BATCH_SIZE="$2"; shift 2 ;;
    --learning-rate) LEARNING_RATE="$2"; shift 2 ;;
    --out) OUT_DIR="$2"; shift 2 ;;
    -h|--help)
      echo "Usage: $0 --model <hf-repo-or-local-path> --data <dir> [--iters N] [--batch-size N] [--learning-rate F] [--out DIR]"
      exit 0
      ;;
    *)
      echo "Unknown argument: $1" >&2
      exit 1
      ;;
  esac
done

if [[ -z "$MODEL" || -z "$DATA" ]]; then
  echo "Error: --model and --data are required. See --help." >&2
  exit 1
fi

if [[ ! -f "$DATA/train.jsonl" ]]; then
  echo "Error: $DATA/train.jsonl not found. See docs/offline-edition/FINE_TUNING.md for the expected format." >&2
  exit 1
fi

if [[ -z "$OUT_DIR" ]]; then
  OUT_DIR="$DATA/adapters"
fi

echo "[mlx-lora-finetune] model=$MODEL data=$DATA iters=$ITERS batch_size=$BATCH_SIZE lr=$LEARNING_RATE out=$OUT_DIR"

python3 -m mlx_lm.lora \
  --model "$MODEL" \
  --train \
  --data "$DATA" \
  --iters "$ITERS" \
  --batch-size "$BATCH_SIZE" \
  --learning-rate "$LEARNING_RATE" \
  --adapter-path "$OUT_DIR"

echo "[mlx-lora-finetune] done. Adapter written to $OUT_DIR"
echo "[mlx-lora-finetune] serve it with:"
echo "  mlx_lm.server --model \"$MODEL\" --adapter-path \"$OUT_DIR\" --port 8080"

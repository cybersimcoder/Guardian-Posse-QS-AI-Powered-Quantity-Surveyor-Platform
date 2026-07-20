#!/usr/bin/env bash
# Wait for Ollama to be ready before starting SpiderClaw
set -euo pipefail
TIMEOUT=120
INTERVAL=3
elapsed=0
echo "[wait-for-ollama] waiting for Ollama at http://localhost:11434 …"
until curl -sf http://localhost:11434/api/tags > /dev/null 2>&1; do
  if [ "$elapsed" -ge "$TIMEOUT" ]; then
    echo "[wait-for-ollama] timeout after ${TIMEOUT}s — Ollama not ready"
    exit 1
  fi
  sleep "$INTERVAL"
  elapsed=$((elapsed + INTERVAL))
done
echo "[wait-for-ollama] Ollama ready (${elapsed}s)"

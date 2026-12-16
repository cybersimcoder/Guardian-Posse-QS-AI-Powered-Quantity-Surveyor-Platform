#!/usr/bin/env bash
# Guardian Posse Jacob (LSOA) — Local Dependency & Default Model Setup
# Checks and installs local Ollama + pulls a default local model (qwen2.5:7b)
# so a fresh signed Desktop install has a ready local model out of the box.
# Safe to re-run (idempotent). Never sends user data to the cloud.
set -euo pipefail

MODEL="${LSOA_MODEL:-qwen2.5:7b}"
OLLAMA_URL="${OLLAMA_BASE_URL:-http://127.0.0.1:11434}"
CONFIG_DIR="${HOME}/.lsoa"
CONFIG_FILE="${CONFIG_DIR}/config.env"
DRY_RUN=0

while [ "$#" -gt 0 ]; do
  case "$1" in
    --model)
      MODEL="${2:?--model requires a value}"
      shift 2
      ;;
    --dry-run)
      DRY_RUN=1
      shift
      ;;
    -h|--help)
      echo "Usage: $(basename "$0") [--model <ollama-model>] [--dry-run]"
      echo "Default model: ${MODEL}"
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      exit 2
      ;;
  esac
done

echo "============================================================"
echo "  Guardian Posse Jacob — Local Dependency & Model Setup"
echo "============================================================"
echo "Target endpoint : ${OLLAMA_URL}"
echo "Default model   : ${MODEL}"
echo ""

find_ollama() {
  for candidate in \
    "$(command -v ollama 2>/dev/null || true)" \
    "/opt/homebrew/bin/ollama" \
    "/usr/local/bin/ollama" \
    "/Applications/Ollama.app/Contents/Resources/ollama"; do
    if [ -n "$candidate" ] && [ -x "$candidate" ]; then
      printf '%s\n' "$candidate"
      return 0
    fi
  done
  return 1
}

OLLAMA_BIN="$(find_ollama || true)"

if [ -z "$OLLAMA_BIN" ]; then
  echo "[1/4] Ollama not found on this machine."
  if [ "$DRY_RUN" = "1" ]; then
    echo "      (dry-run) Would install Ollama via Homebrew or official macOS/Linux installer."
  elif [ "$(uname -s)" = "Darwin" ]; then
    if command -v brew >/dev/null 2>&1; then
      echo "      Installing Ollama via Homebrew..."
      brew install --cask ollama || brew install ollama
      OLLAMA_BIN="$(find_ollama || true)"
    else
      echo "      Homebrew is not installed. Opening https://ollama.com/download/mac ..."
      open "https://ollama.com/download/mac" >/dev/null 2>&1 || true
      echo "      Install Ollama.app, then re-run this script to pull ${MODEL}."
      exit 1
    fi
  else
    echo "      On Linux, install Ollama from https://ollama.com/download/linux and re-run this script."
    exit 1
  fi
else
  echo "[1/4] Ollama found: ${OLLAMA_BIN}"
fi

if [ "$DRY_RUN" = "1" ]; then
  echo "[2/4] (dry-run) Would verify ${OLLAMA_URL}/api/tags and start Ollama if needed."
  echo "[3/4] (dry-run) Would pull default model ${MODEL} if not already installed."
  echo "[4/4] (dry-run) Would ensure ${CONFIG_FILE} has OLLAMA_BASE_URL and LSOA_MODEL."
  exit 0
fi

echo "[2/4] Checking local Ollama service at ${OLLAMA_URL} ..."
if ! curl -fsS --max-time 3 "${OLLAMA_URL}/api/tags" >/dev/null 2>&1; then
  echo "      Starting Ollama..."
  if [ "$(uname -s)" = "Darwin" ] && [ -d "/Applications/Ollama.app" ]; then
    open -a Ollama >/dev/null 2>&1 || true
  else
    nohup "$OLLAMA_BIN" serve >/tmp/jacob-ollama-serve.log 2>&1 &
  fi
  READY=0
  for _ in $(seq 1 30); do
    if curl -fsS --max-time 2 "${OLLAMA_URL}/api/tags" >/dev/null 2>&1; then
      READY=1
      break
    fi
    sleep 1
  done
  if [ "$READY" != "1" ]; then
    echo "ERROR: Ollama did not respond at ${OLLAMA_URL}/api/tags within 30 seconds." >&2
    exit 1
  fi
fi
echo "      Ollama is running and reachable on loopback."

echo "[3/4] Checking installed local models..."
if "$OLLAMA_BIN" list 2>/dev/null | awk '{print $1}' | grep -Fxq "$MODEL"; then
  echo "      Model ${MODEL} is already installed."
else
  echo "      Downloading default local model ${MODEL} (this may take a few minutes)..."
  "$OLLAMA_BIN" pull "$MODEL"
fi

echo "[4/4] Ensuring ${CONFIG_FILE} references ${MODEL}..."
mkdir -p "$CONFIG_DIR"
chmod 700 "$CONFIG_DIR"
if [ ! -f "$CONFIG_FILE" ]; then
  cat > "$CONFIG_FILE" <<EOF
# Guardian Posse LSOA local configuration
OLLAMA_BASE_URL=${OLLAMA_URL}
LSOA_MODEL=${MODEL}
GP_HUB_URL=
GP_HUB_ENABLED=false
EOF
  chmod 600 "$CONFIG_FILE"
else
  if ! grep -q '^OLLAMA_BASE_URL=' "$CONFIG_FILE"; then
    printf '\nOLLAMA_BASE_URL=%s\n' "$OLLAMA_URL" >> "$CONFIG_FILE"
  fi
  if ! grep -q '^LSOA_MODEL=' "$CONFIG_FILE"; then
    printf 'LSOA_MODEL=%s\n' "$MODEL" >> "$CONFIG_FILE"
  fi
fi

echo ""
echo "============================================================"
echo "  DONE — Ollama + ${MODEL} are ready!"
echo "  Return to Jacob Desktop and click 'Recheck local model',"
echo "  then click 'Review and approve model'."
echo "============================================================"

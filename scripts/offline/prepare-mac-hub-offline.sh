#!/usr/bin/env bash
# Connected preparation ON THE TARGET MAC, not a relocatable/signed offline release.
# Installs missing prerequisites, stages exact workspace/tray packages and model.
# Never changes Hub configuration, applies schemas, starts a Hub or enrolls Pis.
set -euo pipefail
export PATH="${PATH:-}:/usr/bin:/bin:/usr/sbin:/sbin"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
MODEL=llama3.2:3b
while [ "$#" -gt 0 ]; do
  case "$1" in
    --model) [ "$#" -ge 2 ] && [ -n "$2" ] || { echo "ERROR: --model requires a tag" >&2; exit 1; }; MODEL="$2"; shift 2 ;;
    -h|--help) echo "Usage: bash scripts/offline/prepare-mac-hub-offline.sh [--model exact-tag]"; exit 0 ;;
    *) echo "ERROR: unknown option $1" >&2; exit 1 ;;
  esac
done
[[ "$MODEL" =~ ^[A-Za-z0-9][A-Za-z0-9._:/-]*$ ]] && [ "${#MODEL}" -le 200 ] || {
  echo "ERROR: --model requires a valid model name/tag, not a command option." >&2
  exit 1
}
[ "$(uname -s)" = Darwin ] || { echo "ERROR: preparation must run on the target Mac." >&2; exit 1; }
[ "$(id -u)" != 0 ] || { echo "ERROR: run as the installation operator, not root." >&2; exit 1; }
source "$ROOT/scripts/offline/lib/mac-prerequisites.sh"
for required in pnpm-lock.yaml pnpm-workspace.yaml package.json scripts/offline/macos-app/package-lock.json; do
  [ -f "$ROOT/$required" ] || { echo "ERROR: incomplete source checkout: $required" >&2; exit 1; }
done
echo "[1/6] Install/select Homebrew, scoped Node and pinned pnpm."
gp_mac_bootstrap_toolchain 0
echo "[2/6] Install/verify Apple build tools; native prompts may need approval."
gp_mac_ensure_build_tools 0
echo "[3/6] Install missing local database/model runtimes (no database creation or upgrade)."
if ! command -v psql >/dev/null 2>&1; then
  brew install postgresql@15
  export PATH="$(brew --prefix postgresql@15)/bin:$PATH"
  brew services start postgresql@15
fi
for ((attempt=0; attempt<20; attempt++)); do
  if pg_isready >/dev/null 2>&1; then break; fi
  sleep 1
done
pg_isready >/dev/null 2>&1 || {
  echo "ERROR: Existing PostgreSQL is not ready. Preserve its configuration; start its approved service before offline preparation." >&2
  exit 1
}
if ! command -v ollama >/dev/null 2>&1; then brew install ollama; fi
echo "[4/6] Cache exact frozen workspace packages without dependency scripts."
cd "$ROOT"
pnpm fetch --frozen-lockfile --ignore-scripts
npm cache add pnpm@10.26.1
echo "[5/6] Stage desktop tray packages and the exact Electron distribution."
npm --prefix "$ROOT/scripts/offline/macos-app" ci --ignore-scripts --no-audit --no-fund
node "$ROOT/scripts/offline/macos-app/node_modules/electron/install.js"
echo "[6/6] Cache exact local model; start only Ollama if its loopback service is absent."
if ! curl --fail --silent --max-time 5 http://127.0.0.1:11434/api/version >/dev/null; then
  brew services start ollama
  ready=0
  for ((attempt=0; attempt<30; attempt++)); do
    if curl --fail --silent --max-time 5 http://127.0.0.1:11434/api/version >/dev/null; then ready=1; break; fi
    sleep 1
  done
  [ "$ready" = 1 ] || { echo "ERROR: local Ollama did not become available." >&2; exit 1; }
fi
if ollama show "$MODEL" >/dev/null 2>&1; then
  echo "Selected model is already local; preserving its existing bytes."
else
  ollama pull "$MODEL"
fi
ollama show "$MODEL" >/dev/null 2>&1 || { echo "ERROR: selected model is not available locally after preparation." >&2; exit 1; }
echo "Preparation completed on this Mac. Keep this checkout and caches."
echo "No Hub was installed, database migrated, Pi enrolled or production acceptance granted."
echo "Before disconnecting, ensure the approved local PostgreSQL service is running."
echo "Then: bash scripts/offline/install.sh --full-hub --strict-offline --model \"$MODEL\""

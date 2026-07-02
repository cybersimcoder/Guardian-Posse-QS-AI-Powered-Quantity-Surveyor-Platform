#!/usr/bin/env bash
# Launch the Offline Local-Model Export Edition (api-server + Guardian QS).
#
# Requires scripts/offline/install.sh to have been run at least once. Safe to
# run repeatedly — this only starts services, it doesn't reinstall anything.
#
# Usage:
#   bash scripts/offline/start.sh
#
# macOS users can also just double-click scripts/offline/start.command,
# which calls this script.

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE="$REPO_ROOT/.env.offline"
cd "$REPO_ROOT"

if [ ! -f "$ENV_FILE" ]; then
  echo "ERROR: $ENV_FILE not found." >&2
  echo "Run 'bash scripts/offline/install.sh' first — this sets up Postgres," >&2
  echo "Ollama, the database, and this env file for you." >&2
  exit 1
fi

echo "Loading environment from $ENV_FILE"
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

OS="$(uname -s)"

start_background_service() {
  local name="$1"
  local check_cmd="$2"
  local start_cmd="$3"
  if eval "$check_cmd" >/dev/null 2>&1; then
    echo "  -> $name already running"
    return
  fi
  echo "  -> starting $name"
  if [ "$OS" = Darwin ] && command -v brew >/dev/null 2>&1; then
    eval "$start_cmd" >/dev/null 2>&1 || true
  else
    eval "$start_cmd" >/dev/null 2>&1 &
    disown || true
  fi
  for _ in $(seq 1 15); do
    if eval "$check_cmd" >/dev/null 2>&1; then break; fi
    sleep 1
  done
}

echo "Checking background services..."
start_background_service "PostgreSQL" "pg_isready" \
  "brew services start postgresql@15 || brew services start postgresql || sudo service postgresql start || sudo systemctl start postgresql"
start_background_service "Ollama" "curl -sf http://localhost:11434/api/version" \
  "brew services start ollama || nohup ollama serve"

cleanup() {
  echo
  echo "Shutting down..."
  jobs -p | xargs -r kill 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo
echo "Starting api-server on http://localhost:${PORT:-8080} ..."
pnpm --filter @workspace/api-server run dev &
API_PID=$!

echo "Starting Guardian QS on http://localhost:5000 (opens automatically) ..."
PORT=5000 pnpm --filter @workspace/guardian-qs run dev &
WEB_PID=$!

sleep 3
if command -v open >/dev/null 2>&1; then
  open "http://localhost:5000" >/dev/null 2>&1 || true
elif command -v xdg-open >/dev/null 2>&1; then
  xdg-open "http://localhost:5000" >/dev/null 2>&1 || true
fi

echo
echo "Offline edition is running. Press Ctrl+C to stop."
wait "$API_PID" "$WEB_PID"

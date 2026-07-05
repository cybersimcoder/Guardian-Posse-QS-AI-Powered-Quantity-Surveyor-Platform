#!/usr/bin/env bash
# Launch the Offline Local-Model Export Edition (api-server + Guardian QS).
#
# Requires scripts/offline/install.sh to have been run at least once. Safe to
# run repeatedly — this only starts services, it doesn't reinstall anything.
#
# Usage:
#   bash scripts/offline/start.sh [--no-open]
#
#   --no-open             Skip the automatic browser launch.  The Electron
#                         wrapper (scripts/offline/macos-app/) passes this so
#                         it can open the browser itself after polling for
#                         server readiness.  Can also be set via the env var
#                         OFFLINE_NO_BROWSER=1.
#
# macOS users can also just double-click scripts/offline/start.command,
# which calls this script.

set -euo pipefail

# Parse flags
NO_OPEN="${OFFLINE_NO_BROWSER:-0}"
for arg in "$@"; do
  case "$arg" in
    --no-open) NO_OPEN=1 ;;
  esac
done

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

echo "Checking background services..."

# Derive the Homebrew service name from the major version reported by psql.
# Prints e.g. "postgresql@15", "postgresql@14", "postgresql@16".
# Falls back to "postgresql@15" when the version cannot be parsed.
_pg_brew_svc() {
  local maj
  # Use "|| true" so the pipeline always exits 0 under set -euo pipefail.
  # If psql is absent or grep finds nothing, maj is empty and we fall back.
  maj=$(psql --version 2>/dev/null | grep -oE '[0-9]+' | head -1 || true)
  if [ -n "$maj" ] && [ "$maj" -ge 10 ] 2>/dev/null; then
    echo "postgresql@${maj}"
  else
    echo "postgresql@15"
  fi
}

# PostgreSQL — start synchronously so 'sudo' can prompt if needed before we
# continue.  (Running sudo in a backgrounded subshell with stderr redirected
# silently fails to authenticate on a fresh Linux install.)
if pg_isready >/dev/null 2>&1; then
  echo "  -> PostgreSQL already running"
else
  echo "  -> starting PostgreSQL"
  if [ "$OS" = Darwin ] && command -v brew >/dev/null 2>&1; then
    PG_SVC="$(_pg_brew_svc)"
    brew services start "$PG_SVC" >/dev/null 2>&1 \
      || brew services start postgresql >/dev/null 2>&1 \
      || true
  else
    sudo service postgresql start >/dev/null 2>&1 \
      || sudo systemctl start postgresql >/dev/null 2>&1 \
      || true
  fi
  for _ in $(seq 1 15); do
    if pg_isready >/dev/null 2>&1; then break; fi
    sleep 1
  done
fi

# Ollama — long-running daemon; start in background when not already up.
if curl -sf http://localhost:11434/api/version >/dev/null 2>&1; then
  echo "  -> Ollama already running"
else
  echo "  -> starting Ollama"
  if [ "$OS" = Darwin ] && command -v brew >/dev/null 2>&1; then
    brew services start ollama >/dev/null 2>&1 || true
  elif command -v systemctl >/dev/null 2>&1; then
    sudo systemctl start ollama >/dev/null 2>&1 \
      || (nohup ollama serve >/tmp/ollama-offline-edition.log 2>&1 &) || true
  else
    (nohup ollama serve >/tmp/ollama-offline-edition.log 2>&1 &) || true
  fi
  for _ in $(seq 1 15); do
    if curl -sf http://localhost:11434/api/version >/dev/null 2>&1; then break; fi
    sleep 1
  done
fi

cleanup() {
  echo
  echo "Shutting down..."
  # 'xargs -r' is GNU-only and absent on macOS BSD xargs; use an explicit
  # check instead so the trap works on both platforms.
  local pids
  pids=$(jobs -p 2>/dev/null) && [ -n "$pids" ] && kill $pids 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo
echo "Starting api-server on http://localhost:${PORT:-8080} ..."
pnpm --filter @workspace/api-server run dev &
API_PID=$!

# Port 5000 is reserved by macOS AirPlay Receiver on macOS 12+, causing a
# silent connection failure if the user hasn't disabled that feature.  Use
# 5173 (Vite's own default) which is safe on macOS and Linux.
GUARDIAN_PORT=5173
echo "Starting Guardian QS on http://localhost:${GUARDIAN_PORT} (opens automatically) ..."
PORT=$GUARDIAN_PORT pnpm --filter @workspace/guardian-qs run dev &
WEB_PID=$!

if [ "$NO_OPEN" != "1" ]; then
  sleep 3
  if command -v open >/dev/null 2>&1; then
    open "http://localhost:${GUARDIAN_PORT}" >/dev/null 2>&1 || true
  elif command -v xdg-open >/dev/null 2>&1; then
    xdg-open "http://localhost:${GUARDIAN_PORT}" >/dev/null 2>&1 || true
  fi
fi

echo
echo "Offline edition is running. Press Ctrl+C to stop."
wait "$API_PID" "$WEB_PID"

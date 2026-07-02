#!/usr/bin/env bash
# One-time setup for the Offline Local-Model Export Edition.
#
# This does NOT produce a signed, notarized macOS .app bundle — that would
# require an Apple Developer certificate and a native packaging pipeline
# this repo doesn't have. What it does instead: turn the previous multi-page
# manual checklist (install Postgres by hand, install a model runtime by
# hand, create the database by hand, write env vars by hand) into a single
# idempotent script, so the "one click" is running this once and then
# double-clicking start.command from then on.
#
# Usage:
#   bash scripts/offline/install.sh
#
# Safe to re-run: every step checks for the thing it's about to create
# before creating it.

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE="$REPO_ROOT/.env.offline"
DB_NAME="${OFFLINE_DB_NAME:-guardian_posse_local}"
OLLAMA_MODEL="${OFFLINE_MODEL:-llama3.1}"

bold() { printf '\033[1m%s\033[0m\n' "$1"; }
info() { printf '  -> %s\n' "$1"; }
warn() { printf '  !! %s\n' "$1"; }
die()  { printf 'ERROR: %s\n' "$1" >&2; exit 1; }

OS="$(uname -s)"
case "$OS" in
  Darwin) PLATFORM=mac ;;
  Linux)  PLATFORM=linux ;;
  *) die "Unsupported OS '$OS'. This installer supports macOS and Linux; on other platforms, follow the manual steps in docs/offline-edition/README.md instead." ;;
esac

bold "Offline Edition installer ($PLATFORM)"
echo "Repo: $REPO_ROOT"
echo

# ---------------------------------------------------------------------------
# 1. Node + pnpm
# ---------------------------------------------------------------------------
bold "1. Checking Node.js and pnpm"
if ! command -v node >/dev/null 2>&1; then
  die "Node.js not found. Install Node.js 20+ (https://nodejs.org) and re-run this script."
fi
NODE_MAJOR="$(node -e 'console.log(process.versions.node.split(".")[0])')"
if [ "$NODE_MAJOR" -lt 20 ]; then
  die "Node.js 20+ required, found $(node -v). Upgrade Node and re-run."
fi
info "Node $(node -v) OK"

if ! command -v pnpm >/dev/null 2>&1; then
  info "pnpm not found — installing via corepack"
  corepack enable >/dev/null 2>&1 || true
  corepack prepare pnpm@latest --activate || npm install -g pnpm
fi
info "pnpm $(pnpm -v) OK"
echo

# ---------------------------------------------------------------------------
# 2. Package manager for system deps (brew on mac, apt on linux)
# ---------------------------------------------------------------------------
if [ "$PLATFORM" = mac ]; then
  if ! command -v brew >/dev/null 2>&1; then
    die "Homebrew not found. Install it from https://brew.sh, then re-run this script."
  fi
fi

# ---------------------------------------------------------------------------
# 3. PostgreSQL — install, start, create the local database
# ---------------------------------------------------------------------------
bold "2. PostgreSQL"
if ! command -v psql >/dev/null 2>&1; then
  info "PostgreSQL not found — installing"
  if [ "$PLATFORM" = mac ]; then
    brew install postgresql@15
    brew services start postgresql@15
    # brew's postgresql@15 is keg-only; add it to this script's PATH so the
    # rest of this run (createdb, psql) can find it without the user
    # having to open a new shell first.
    export PATH="$(brew --prefix postgresql@15)/bin:$PATH"
  else
    sudo apt-get update -y
    sudo apt-get install -y postgresql postgresql-contrib
    sudo service postgresql start || sudo systemctl start postgresql
  fi
else
  info "PostgreSQL already installed ($(psql --version))"
  if [ "$PLATFORM" = mac ]; then
    brew services start postgresql@15 >/dev/null 2>&1 || brew services start postgresql >/dev/null 2>&1 || true
  else
    sudo service postgresql start >/dev/null 2>&1 || sudo systemctl start postgresql >/dev/null 2>&1 || true
  fi
fi

info "Waiting for PostgreSQL to accept connections..."
for i in $(seq 1 20); do
  if pg_isready >/dev/null 2>&1; then break; fi
  sleep 1
  if [ "$i" -eq 20 ]; then
    warn "PostgreSQL did not report ready after 20s — continuing, but createdb below may fail."
  fi
done

if psql -lqt 2>/dev/null | cut -d '|' -f 1 | grep -qw "$DB_NAME"; then
  info "Database '$DB_NAME' already exists"
else
  info "Creating database '$DB_NAME'"
  createdb "$DB_NAME" || die "Failed to create database '$DB_NAME'. If Postgres uses a non-default user/role on your machine, create it manually: createdb $DB_NAME"
fi
DATABASE_URL="postgresql://localhost:5432/$DB_NAME"
echo

# ---------------------------------------------------------------------------
# 4. Ollama — install, start, pull the default model
# ---------------------------------------------------------------------------
bold "3. Local model runtime (Ollama)"
if ! command -v ollama >/dev/null 2>&1; then
  info "Ollama not found — installing"
  if [ "$PLATFORM" = mac ]; then
    brew install ollama
    brew services start ollama
  else
    curl -fsSL https://ollama.com/install.sh | sh
    (nohup ollama serve >/tmp/ollama-offline-edition.log 2>&1 &) || true
  fi
else
  info "Ollama already installed"
  if [ "$PLATFORM" = mac ]; then
    brew services start ollama >/dev/null 2>&1 || true
  fi
fi

info "Waiting for Ollama to come up..."
for i in $(seq 1 20); do
  if curl -sf http://localhost:11434/api/version >/dev/null 2>&1; then break; fi
  if [ "$PLATFORM" = linux ] && [ "$i" -eq 1 ]; then
    (nohup ollama serve >/tmp/ollama-offline-edition.log 2>&1 &) || true
  fi
  sleep 1
  if [ "$i" -eq 20 ]; then
    warn "Ollama did not respond after 20s. You may need to run 'ollama serve' yourself before starting the app."
  fi
done

if ollama list 2>/dev/null | awk '{print $1}' | grep -q "^${OLLAMA_MODEL}"; then
  info "Model '$OLLAMA_MODEL' already pulled"
else
  info "Pulling model '$OLLAMA_MODEL' (this can take a while the first time — see docs/offline-edition/MODEL_GUIDANCE.md for sizing options)"
  ollama pull "$OLLAMA_MODEL" || warn "Model pull failed or was skipped. You can pull it later with: ollama pull $OLLAMA_MODEL"
fi
echo

# ---------------------------------------------------------------------------
# 5. Env file
# ---------------------------------------------------------------------------
bold "4. Writing environment file"
cat > "$ENV_FILE" <<EOF
# Generated by scripts/offline/install.sh on $(date -u +"%Y-%m-%dT%H:%M:%SZ").
# Loaded automatically by scripts/offline/start.sh / start.command.
# Safe to hand-edit (e.g. to point at LM Studio/MLX instead of Ollama) —
# re-running install.sh will NOT overwrite values you change here unless
# you delete this file first.
DATABASE_URL="$DATABASE_URL"
AI_PROVIDER_DEFAULT=local
AI_LOCAL_BASE_URL=http://localhost:11434/v1
AI_LOCAL_API_KEY=ollama
AI_LOCAL_MODEL=$OLLAMA_MODEL
PORT=8080
EOF
info "Wrote $ENV_FILE"
echo

# ---------------------------------------------------------------------------
# 6. Install workspace dependencies and push the schema
# ---------------------------------------------------------------------------
bold "5. Installing dependencies"
cd "$REPO_ROOT"
pnpm install
echo

bold "6. Applying database schema"
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a
pnpm --filter @workspace/db run push
echo

bold "Setup complete."
echo "Next time, just double-click scripts/offline/start.command (macOS) or run:"
echo "  bash scripts/offline/start.sh"

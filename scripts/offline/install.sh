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
#   bash scripts/offline/install.sh [--db-url <postgresql://...>] [--port <number>]
#                                   [--update-url | --repair]
#   On a fresh macOS checkout, the normal command installs the full Mac Hub:
#     bash scripts/offline/install.sh
#   Retained state in this checkout blocks the default Mac command.
#   Explicit generic maintenance options retain their existing dispatch.
#   bash scripts/offline/install.sh --full-hub [Mac Hub installer options]
#     Explicit full-Mac entry point; delegates to install-mac-hub.sh
#     with --full-platforms. Requires a reviewed complete source checkout.
#     Do not use this to reinstall or restart an occupied working Hub.
#
#   --db-url      Override the auto-derived DATABASE_URL (e.g. custom port,
#                 Unix socket, or remote host).  If omitted and .env.offline
#                 already contains a customised DATABASE_URL, the existing
#                 value is preserved and a note is printed.
#   --port        Set the HTTP port the app listens on (default: 18800).  If
#                 omitted and .env.offline already contains a PORT value that
#                 differs from 8080, the existing value is preserved and a note
#                 is printed.
#   --update-url  Re-detect the PostgreSQL socket / address and update only
#   --repair      DATABASE_URL in .env.offline, then exit.  Nothing else is
#                 installed or changed.  Use after a PostgreSQL major-version
#                 upgrade moves the socket to a new path (e.g. 16-main → 17-main).
#
# Safe to re-run: every step checks for the thing it's about to create
# before creating it.

set -euo pipefail
export PATH="${PATH:-}:/usr/bin:/bin:/usr/sbin:/sbin"
_SCRIPT_DIR_INIT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
[ -f "$_SCRIPT_DIR_INIT/lib/ensure-node22-path.sh" ] && source "$_SCRIPT_DIR_INIT/lib/ensure-node22-path.sh"

# FULL_HUB_DISPATCH_BEGIN
# Fresh Mac defaults to the full Hub. Preserve existing generic repair behavior.
_REQUEST_FULL_HUB=0
_GENERIC_INSTALL_OPTION=0
_FULL_HUB_ARGS=(--full-platforms)
for _install_arg in "$@"; do
  case "$_install_arg" in
    --full-hub|--full-platforms) _REQUEST_FULL_HUB=1 ;;
    --db-url|--db-url=*|--update-url|--repair|--skip-start|-h|--help)
      _GENERIC_INSTALL_OPTION=1
      _FULL_HUB_ARGS+=("$_install_arg") ;;
    *) _FULL_HUB_ARGS+=("$_install_arg") ;;
  esac
done
_entry_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
if [ "$_REQUEST_FULL_HUB" = 0 ] && [ "$_GENERIC_INSTALL_OPTION" = 0 ] &&
   [ "$(uname -s)" = Darwin ]; then
  _fresh_mac_source=1
  for _retained_state in .env.offline hub-info.env .guardian-posse .nucleus .spiderclaw; do
    if [ -e "$_entry_root/$_retained_state" ] || [ -L "$_entry_root/$_retained_state" ]; then
      _fresh_mac_source=0
    fi
  done
  if [ "$_fresh_mac_source" = 1 ]; then
    _REQUEST_FULL_HUB=1
  else
    echo "ERROR: Retained Mac Hub state detected in this checkout. Plain install.sh will not fall back to generic installation or replace a running Hub." >&2
    echo "Follow docs/offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md for the approved --full-hub migration, exact source pin and backup/restore requirements." >&2
    echo "A new clone does not retarget an existing Hub service or gateway. Explicit --repair/--update-url remain separate maintenance paths." >&2
    exit 1
  fi
fi
if [ "$_REQUEST_FULL_HUB" = 1 ]; then
  _full_hub_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
  _full_hub_installer="$_full_hub_dir/install-mac-hub.sh"
  [ -f "$_full_hub_installer" ] || {
    echo "ERROR: scripts/offline/install-mac-hub.sh is missing. Obtain the reviewed complete source checkout; do not use a standalone downloaded script." >&2
    exit 1
  }
  echo "Full Mac Hub: delegating to scripts/offline/install-mac-hub.sh --full-platforms."
  exec bash "$_full_hub_installer" "${_FULL_HUB_ARGS[@]}"
fi
# FULL_HUB_DISPATCH_END

# ---------------------------------------------------------------------------
# Argument parsing
# ---------------------------------------------------------------------------
DB_URL_OVERRIDE=""
PORT_OVERRIDE=""
UPDATE_URL_ONLY=0
WITH_ISABELLE=0
STRICT_OFFLINE="${GP_STRICT_OFFLINE:-0}"
SKIP_START=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --db-url)
      [[ $# -ge 2 ]] || { echo "ERROR: --db-url requires a value" >&2; exit 1; }
      DB_URL_OVERRIDE="$2"; shift 2 ;;
    --db-url=*)
      DB_URL_OVERRIDE="${1#*=}"; shift ;;
    --port)
      [[ $# -ge 2 ]] || { echo "ERROR: --port requires a value" >&2; exit 1; }
      PORT_OVERRIDE="$2"; shift 2 ;;
    --port=*)
      PORT_OVERRIDE="${1#*=}"; shift ;;
    --update-url|--repair)
      UPDATE_URL_ONLY=1; shift ;;
    --with-isabelle)
      WITH_ISABELLE=1; shift ;;
    --strict-offline)
      STRICT_OFFLINE=1; shift ;;
    --skip-start)
      SKIP_START=1; shift ;;
    -h|--help)
      sed -n '2,/^$/p' "${BASH_SOURCE[0]}" | sed 's/^# \?//'
      exit 0 ;;
    *)
      echo "ERROR: unknown option '$1'" >&2; exit 1 ;;
  esac
done

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE="$REPO_ROOT/.env.offline"
_INSTALL_API_PORT="$PORT_OVERRIDE"
if [ "$UPDATE_URL_ONLY" != 1 ]; then
  source "$REPO_ROOT/scripts/offline/lib/hub-port-config.sh"
  if [ -z "$_INSTALL_API_PORT" ]; then
    if _INSTALL_API_PORT="$(gp_hub_config_value "$ENV_FILE" PORT)"; then :; else
      _port_rc=$?
      [ "$_port_rc" = 1 ] || { echo "ERROR: unsupported literal PORT configuration" >&2; exit 1; }
    fi
  fi
  if [ -z "$_INSTALL_API_PORT" ]; then
    _INSTALL_API_PORT="$(bash "$REPO_ROOT/scripts/offline/check-hub-port-collisions.sh" \
      --env-file "$ENV_FILE" --local-config-only --select-api-port)" ||
      { echo "ERROR: no verified available API port; install stopped" >&2; exit 1; }
  fi
  bash "$REPO_ROOT/scripts/offline/check-hub-port-collisions.sh" \
    --env-file "$ENV_FILE" --local-config-only --api-port "$_INSTALL_API_PORT" ||
    { echo "ERROR: occupied Hub listeners remain untouched; install stopped" >&2; exit 1; }
fi
_INSTALL_API_PORT="${_INSTALL_API_PORT:-18800}"
DB_NAME="${OFFLINE_DB_NAME:-guardian_posse_local}"
OLLAMA_MODEL="${OFFLINE_MODEL:-llama3.1}"

bold() { printf '\033[1m%s\033[0m\n' "$1"; }
info() { printf '  -> %s\n' "$1"; }
warn() { printf '  !! %s\n' "$1"; }
die()  { printf 'ERROR: %s\n' "$1" >&2; printf 'Need help? Email kojie@guardianposse.com\n' >&2; exit 1; }
offline_missing() {
  die "Strict offline mode: $1 is missing. Provision the verified prerequisite from approved air-gapped media, then re-run."
}

OS="$(uname -s)"
case "$OS" in
  Darwin) PLATFORM=mac ;;
  Linux)  PLATFORM=linux ;;
  *) die "Unsupported OS '$OS'. This installer supports macOS and Linux; on other platforms, follow the manual steps in docs/offline-edition/README.md instead." ;;
esac

printf '\033[1;36m'
cat << 'BANNER'

  ╔══════════════════════════════════════════════════════════╗
  ║                                                          ║
  ║   GUARDIAN POSSE — Sovereign Pi Platform                 ║
  ║   AI Governer · CRTA Attestation · Offline-First        ║
  ║                                                          ║
  ╚══════════════════════════════════════════════════════════╝

BANNER
printf '\033[0m'
bold "Offline Edition installer ($PLATFORM)"
echo "Repo: $REPO_ROOT"
echo

# A second checkout must not apply schema/env changes underneath a running Mac
# Hub. Reuse startup's literal port resolution before any installation mutation.
if [ "$PLATFORM" = mac ] && [ "$UPDATE_URL_ONLY" != 1 ]; then
  PREFLIGHT_ARGS=(--env-file "$ENV_FILE")
  [ -z "$PORT_OVERRIDE" ] || PREFLIGHT_ARGS+=(--api-port "$PORT_OVERRIDE")
  if ! bash "$REPO_ROOT/scripts/offline/check-hub-port-collisions.sh" "${PREFLIGHT_ARGS[@]}"; then
    die "Existing or unknown Hub listeners block installation before database/configuration changes. Preserve the owning Hub and nginx; do not stop unidentified services."
  fi
fi

# ---------------------------------------------------------------------------
# 1. Node + pnpm
# ---------------------------------------------------------------------------
bold "1. Checking Node.js and pnpm"
if [ "$(uname -s)" = Darwin ]; then
  source "$REPO_ROOT/scripts/offline/lib/mac-prerequisites.sh"
  gp_mac_bootstrap_toolchain "$STRICT_OFFLINE" "$UPDATE_URL_ONLY" || die "Mac prerequisite provisioning did not complete."
  [ "$UPDATE_URL_ONLY" = 1 ] || gp_mac_ensure_build_tools "$STRICT_OFFLINE" ||
    die "Apple build prerequisites did not complete."
fi
if ! command -v node >/dev/null 2>&1; then
  die "Node.js not found. Install Node.js 20+ (https://nodejs.org) and re-run this script."
fi
NODE_MAJOR="$(node -e 'console.log(process.versions.node.split(".")[0])')"
if [ "$NODE_MAJOR" -lt 20 ]; then
  die "Node.js 20+ required, found $(node -v). Upgrade Node and re-run."
fi
info "Node $(node -v) OK"

if ! command -v pnpm >/dev/null 2>&1; then
  [ "$STRICT_OFFLINE" != 1 ] || offline_missing "pnpm (automatic corepack/npm installation is disabled)"
  info "pnpm not found — installing via corepack"
  corepack enable >/dev/null 2>&1 || true
  corepack prepare pnpm@10.26.1 --activate || npm install -g pnpm@10.26.1
fi
PNPM_VERSION="$(pnpm -v)"
if [ "$PLATFORM" = mac ] && [ "$PNPM_VERSION" != "10.26.1" ]; then
  die "Mac installation requires pnpm 10.26.1; found $PNPM_VERSION. Select the qualified manager before retrying. No database, configuration or service changes have been made."
fi
info "pnpm $PNPM_VERSION OK"
echo

# ---------------------------------------------------------------------------
# 2. Package manager for system deps (brew on mac, apt on linux)
# ---------------------------------------------------------------------------
if [ "$PLATFORM" = mac ]; then
  # Probe for Homebrew at its known fixed locations WITHOUT relying on PATH.
  # This is intentional: the failure mode we are guarding against is exactly
  # "brew is installed but its bin dir is not in the login-shell PATH", so we
  # cannot use `command -v brew` (which also fails in that scenario) to find it.
  _BREW_BIN=""
  for _candidate in /opt/homebrew/bin /usr/local/bin; do
    if [ -x "${_candidate}/brew" ]; then
      _BREW_BIN="$_candidate"
      break
    fi
  done

  if [ -z "$_BREW_BIN" ]; then
    die "Homebrew not found. Install it from https://brew.sh, then re-run this script."
  fi

  # Warn when the resolved Homebrew bin dir is absent from PATH, and add it
  # immediately so that brew/psql/createdb calls later in this script work even
  # if the user hasn't fixed their ~/.zprofile yet.
  case ":${PATH}:" in
    *":${_BREW_BIN}:"*) ;;
    *)
      warn "Homebrew's bin directory ($_BREW_BIN) is not in your PATH."
      warn "brew services calls will silently fail when start.command is launched"
      warn "from Finder or a fresh Terminal.app login shell."
      warn "Fix: add the following line to your ~/.zprofile, then open a new terminal:"
      warn "  eval \"\$(${_BREW_BIN}/brew shellenv)\""
      echo
      # Prepend now so the rest of this installer run can call brew/psql/etc.
      export PATH="${_BREW_BIN}:${PATH}"
      ;;
  esac
fi

# ---------------------------------------------------------------------------
# 3. PostgreSQL — install, start, create the local database
# ---------------------------------------------------------------------------

# Derive the Homebrew service name from the major version reported by psql.
# Prints e.g. "postgresql@15", "postgresql@14", "postgresql@16".
# Falls back to "postgresql@15" when the version cannot be parsed so that a
# fresh install (psql not yet on PATH) still uses the intended default.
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

# Detect the PostgreSQL socket directory on Linux when the default path
# (/var/run/postgresql) is not in use.  Returns empty string when the
# default works fine (macOS always returns empty — brew uses TCP).
#
# Detection order:
#   1. Honour PGHOST if the caller already set it.
#   2. Default socket dir — direct .s.PGSQL.* files in /var/run/postgresql.
#   3. pg_lsclusters (Debian/Ubuntu) — finds the port of the online cluster,
#      then resolves the ACTUAL directory containing the socket file:
#        a. version-specific sub-dir under /var/run/postgresql/ (e.g. 16-main/)
#        b. /tmp (used by Arch, Alpine, and some custom configurations)
#   4. Generic /tmp scan (when pg_lsclusters is absent).
_pg_socket_host() {
  [ "$PLATFORM" != linux ] && return 0

  # 1. Honour explicit PGHOST.
  if [ -n "${PGHOST:-}" ]; then
    printf '%s' "$PGHOST"
    return 0
  fi

  # 2. Default socket directory (most Debian/Ubuntu/RHEL installs).
  if ls /var/run/postgresql/.s.PGSQL.* 2>/dev/null | grep -q .; then
    return 0   # empty → callers use pg defaults
  fi

  # 3. pg_lsclusters path (Debian/Ubuntu).
  if command -v pg_lsclusters >/dev/null 2>&1; then
    local port
    port=$(pg_lsclusters --no-header 2>/dev/null \
           | awk '$4=="online"{print $3; exit}')
    if [ -n "$port" ]; then
      # a. Version-specific sub-directories, e.g. /var/run/postgresql/16-main/
      #    Return the ACTUAL directory that contains the socket file.
      local subdir_sock
      subdir_sock=$(ls /var/run/postgresql/*/.s.PGSQL."$port" 2>/dev/null \
                    | head -1 || true)
      if [ -n "$subdir_sock" ]; then
        printf '%s' "$(dirname "$subdir_sock")"
        return 0
      fi
      # b. /tmp (Arch, Alpine, custom builds).
      if [ -S "/tmp/.s.PGSQL.$port" ]; then
        printf '/tmp'
        return 0
      fi
    fi
  fi

  # 4. Generic /tmp scan (when pg_lsclusters is absent).
  local tmp_sock
  tmp_sock=$(ls /tmp/.s.PGSQL.* 2>/dev/null | head -1 || true)
  if [ -n "$tmp_sock" ]; then
    printf '/tmp'
    return 0
  fi

  # Could not detect a socket — return empty.  Callers use pg defaults and
  # will fail loudly if the socket is truly absent, which is correct.
  return 0
}

# Run pg_isready with -h <socket_dir> when the default socket is absent.
_pg_isready() {
  local sock
  sock="$(_pg_socket_host)"
  if [ -n "$sock" ]; then
    pg_isready -h "$sock" "$@" >/dev/null 2>&1
  else
    pg_isready "$@" >/dev/null 2>&1
  fi
}

# Run psql or createdb as the current user with -h <socket_dir> when needed.
# Usage: _pg_run psql [args...]  or  _pg_run createdb [args...]
_pg_run() {
  local cmd="$1"; shift
  local sock
  sock="$(_pg_socket_host)"
  if [ -n "$sock" ]; then
    "$cmd" -h "$sock" "$@"
  else
    "$cmd" "$@"
  fi
}

# Run psql or createdb as the 'postgres' system user.  Shell functions cannot
# be passed to sudo directly, so we propagate the socket directory via PGHOST
# (pg clients honour PGHOST just like -h) instead of using _pg_run.
_sudo_pg_run() {
  local cmd="$1"; shift
  local sock
  sock="$(_pg_socket_host)"
  if [ -n "$sock" ]; then
    sudo -u postgres env PGHOST="$sock" "$cmd" "$@"
  else
    sudo -u postgres "$cmd" "$@"
  fi
}

# Print a peer-authentication diagnostic and the exact manual command to run.
# Called only after both _pg_run and _sudo_pg_run have failed for createdb,
# so the user gets a copy-pasteable fix instead of a bare "failed" message.
_peer_auth_hint() {
  local dbname="$1"
  local sock
  sock="$(_pg_socket_host)"
  local h_flag=""
  [ -n "$sock" ] && h_flag="-h $sock "
  warn "Both direct and 'sudo -u postgres' createdb attempts failed."
  warn "This usually means PostgreSQL is using peer authentication: the server"
  warn "only allows the 'postgres' Unix user to connect via the local socket,"
  warn "and sudo either prompted for a password or is not permitted here."
  printf '  !!\n'
  warn "Run the following command manually, then re-run this installer:"
  printf '  !!\n'
  warn "  sudo -u postgres createdb ${h_flag}${dbname}"
  printf '  !!\n'
  warn "Or, from a postgres superuser shell (psql -U postgres):"
  warn "  CREATE DATABASE ${dbname};"
  if [ -n "$sock" ]; then
    printf '  !!\n'
    warn "(Detected socket directory: $sock)"
  fi
  printf '  !!\n'
  warn "Still stuck? Email kojie@guardianposse.com with the output above."
}

bold "2. PostgreSQL"
if ! command -v psql >/dev/null 2>&1; then
  [ "$STRICT_OFFLINE" != 1 ] || offline_missing "PostgreSQL (package-manager installation is disabled)"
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
  if _pg_isready; then
    info "PostgreSQL is already running — skipping service start"
  elif [ "$PLATFORM" = mac ]; then
    PG_SVC="$(_pg_brew_svc)"
    info "Starting brew service: $PG_SVC"
    brew services start "$PG_SVC" >/dev/null 2>&1 \
      || brew services start postgresql >/dev/null 2>&1 \
      || true
  else
    sudo service postgresql start >/dev/null 2>&1 || sudo systemctl start postgresql >/dev/null 2>&1 || true
  fi
fi

info "Waiting for PostgreSQL to accept connections..."
_pg_wait_rc=2
for i in $(seq 1 20); do
  if _pg_isready; then
    _pg_wait_rc=0
    break
  else
    _pg_wait_rc=$?
  fi
  sleep 1
done
if [ "$_pg_wait_rc" -ne 0 ]; then
  _wait_sock="$(_pg_socket_host)"
  warn "PostgreSQL did not report ready after 20s — continuing, but createdb below may fail."
  if [ -n "$_wait_sock" ]; then
    warn "(Detected socket directory: $_wait_sock)"
  fi
  if [ "$_pg_wait_rc" -eq 1 ]; then
    warn "pg_isready returned 'rejecting connections' — the service appears to be running"
    warn "but is refusing this connection. This is often a peer-authentication constraint"
    warn "(pg_hba.conf). The createdb step below tries 'sudo -u postgres' as a fallback"
    warn "and may still succeed."
  fi
fi

# On a fresh Linux install Postgres uses peer auth, so psql/createdb run as
# the current Unix user may fail. Try the current user first (macOS /
# pre-configured Linux), then fall back to 'sudo -u postgres' (stock Linux
# fresh install). _pg_run passes -h for non-default sockets; _sudo_pg_run
# propagates the socket path via PGHOST (shell functions can't be sudo'd).
_list_dbs_out=""
if ! _list_dbs_out="$(_pg_run psql -lqt 2>/dev/null)"; then
  if ! _list_dbs_out="$(_sudo_pg_run psql -lqt 2>/dev/null)"; then
    _list_sock="$(_pg_socket_host)"
    warn "Could not list databases — both direct and 'sudo -u postgres' psql attempts failed."
    warn "This usually means PostgreSQL is using peer authentication: the server"
    warn "only allows the 'postgres' Unix user to connect via the local socket."
    if [ -n "$_list_sock" ]; then
      warn "(Detected socket directory: $_list_sock)"
    fi
    warn "Continuing — will attempt to create '$DB_NAME' below, but that may also fail."
  fi
fi
if echo "$_list_dbs_out" | cut -d '|' -f 1 | grep -qw "$DB_NAME"; then
  info "Database '$DB_NAME' already exists"
else
  info "Creating database '$DB_NAME'"
  if ! _pg_run createdb "$DB_NAME" 2>/dev/null && \
     ! _sudo_pg_run createdb "$DB_NAME" 2>/dev/null; then
    _peer_auth_hint "$DB_NAME"
    die "Failed to create database '$DB_NAME'."
  fi
fi
# Derive DATABASE_URL that matches how the connection actually succeeded.
#
# _pg_socket_host returns non-empty only when the socket lives in a
# non-default directory (e.g. /var/run/postgresql/16-main or /tmp).
# On macOS it always returns empty — brew Postgres uses TCP.
#
# Decision tree:
#   1. Non-empty socket dir  → socket URL (host= query param)
#   2. Empty + Linux + TCP unreachable → socket URL with default dir
#      (/var/run/postgresql — the libpq default; omit host= so libpq
#       picks the right socket automatically)
#   3. Everything else (macOS, or TCP confirmed reachable) → TCP URL
_derived_sock="$(_pg_socket_host)"
if [ -n "$_derived_sock" ]; then
  # Non-default socket directory — encode it explicitly.
  DATABASE_URL="postgresql:///$DB_NAME?host=$_derived_sock"
elif [ "$PLATFORM" = linux ] && \
     ! pg_isready -h localhost -p 5432 -q 2>/dev/null; then
  # Default socket dir in use and TCP listener is not reachable.
  # Encode the libpq default socket directory explicitly so the URL is
  # self-contained and portable across Postgres minor-version upgrades.
  DATABASE_URL="postgresql:///$DB_NAME?host=/var/run/postgresql"
else
  DATABASE_URL="postgresql://localhost:5432/$DB_NAME"
fi
echo

# ---------------------------------------------------------------------------
# 4. Ollama — install, start, pull the default model
#    Skip entirely when running in --update-url / --repair mode.
# ---------------------------------------------------------------------------
if [ "$UPDATE_URL_ONLY" = 1 ]; then
  bold "3. Local model runtime (Ollama)"
  info "Skipped (--update-url mode — only DATABASE_URL is being updated)"
  echo
else
bold "3. Local model runtime (Ollama)"
if ! command -v ollama >/dev/null 2>&1; then
  [ "$STRICT_OFFLINE" != 1 ] || offline_missing "Ollama (network installer is disabled)"
  info "Ollama not found — installing"
  if [ "$PLATFORM" = mac ]; then
    brew install ollama
    brew services start ollama
  else
    # The official Linux installer creates (and starts) an ollama systemd
    # service when systemd is present.  Do NOT also run 'nohup ollama serve'
    # here — that would start a second instance on the same port (11434) and
    # cause both to crash.  We start the service via systemd below instead.
    curl -fsSL https://ollama.com/install.sh | sh
    if command -v systemctl >/dev/null 2>&1; then
      sudo systemctl enable ollama >/dev/null 2>&1 || true
      sudo systemctl start  ollama >/dev/null 2>&1 || true
    else
      # Non-systemd Linux (e.g. older Debian, WSL1, container): fall back to
      # a background nohup process.
      (nohup ollama serve >/tmp/ollama-offline-edition.log 2>&1 &) || true
    fi
  fi
else
  info "Ollama already installed"
  if [ "$PLATFORM" = mac ]; then
    brew services start ollama >/dev/null 2>&1 || true
  else
    # Try systemd first; only fall back to nohup if systemd is not available
    # or does not know about the service.
    if command -v systemctl >/dev/null 2>&1; then
      sudo systemctl start ollama >/dev/null 2>&1 || true
    else
      (nohup ollama serve >/tmp/ollama-offline-edition.log 2>&1 &) || true
    fi
  fi
fi

info "Waiting for Ollama to come up..."
for i in $(seq 1 20); do
  if curl -sf http://localhost:11434/api/version >/dev/null 2>&1; then break; fi
  # On non-systemd Linux (WSL1, container) try a nohup fallback once, but
  # only if systemd has not already claimed the port.
  if [ "$PLATFORM" = linux ] && [ "$i" -eq 3 ] && ! command -v systemctl >/dev/null 2>&1; then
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
  [ "$STRICT_OFFLINE" != 1 ] || offline_missing "Ollama model '$OLLAMA_MODEL' (ollama pull is disabled)"
  info "Pulling model '$OLLAMA_MODEL' (this can take a while the first time — see docs/offline-edition/MODEL_GUIDANCE.md for sizing options)"
  ollama pull "$OLLAMA_MODEL" || warn "Model pull failed or was skipped. You can pull it later with: ollama pull $OLLAMA_MODEL"
fi
echo
fi  # end: if [ "$UPDATE_URL_ONLY" = 1 ] ... else ... fi  (Ollama section)

# ---------------------------------------------------------------------------
# 5. Env file — idempotent: create once, then merge managed keys only.
#    USER-ADDED keys (SESSION_SECRET, custom AI_LOCAL_* overrides, etc.)
#    are NEVER removed or replaced.
# ---------------------------------------------------------------------------
bold "4. Env file"

# set_env_var KEY VALUE
#   If KEY already exists in the file, update its value.
#   If KEY is absent, append it.  All other lines are untouched.
#
# !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
# SYNC NOTICE — keep this function identical to the copy in:
#   scripts/offline/test-install-env.sh  (inside apply_env_update)
#
# The test file replicates set_env_var verbatim so it can exercise the
# env-file logic without running the full installer.  If you change this
# function you MUST update the copy in that file in the same commit.
#
# A post-merge CI check (scripts/post-merge.sh) will fail the build if the
# two copies diverge.  The replicated region is delimited by:
#   SYNC-MARKER-BEGIN: env-set-fn
#   SYNC-MARKER-END:   env-set-fn
# !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
# SYNC-MARKER-BEGIN: env-set-fn (replicated in test-install-env.sh — keep identical)
set_env_var() {
  local key="$1" val="$2"
  # Fail fast with a clear message when the file is not writable so the caller
  # never sees a silent no-op followed by a misleading "updated" message.
  if [ ! -w "$ENV_FILE" ]; then
    printf 'ERROR: .env.offline is not writable (%s).\n' "$ENV_FILE" >&2
    printf 'Clear the read-only attribute and re-run:\n' >&2
    printf '  chmod u+w "%s"\n' "$ENV_FILE" >&2
    exit 1
  fi
  if grep -q "^${key}=" "$ENV_FILE" 2>/dev/null; then
    # Escape characters that sed treats as special in the *replacement* field:
    #   \  -> \\   (must come first to avoid double-escaping)
    #   &  -> \&   (& expands to the matched text if left bare)
    # This ensures values like URLs with & or encoded %xx strings survive.
    local _esc_val
    _esc_val="$(printf '%s\n' "$val" | sed 's/\\/\\\\/g; s/&/\\&/g')"
    # In-place replacement; the .bak file is always removed on success or
    # failure so re-runs never leave stale backup files lying around.
    sed -i.bak "s|^${key}=.*|${key}=${_esc_val}|" "$ENV_FILE" && rm -f "${ENV_FILE}.bak"
  else
    printf '%s=%s\n' "$key" "$val" >> "$ENV_FILE"
  fi
}
# SYNC-MARKER-END: env-set-fn

# If --db-url was passed, prefer it over the auto-derived value.
_effective_db_url="${DB_URL_OVERRIDE:-$DATABASE_URL}"

if [ ! -f "$ENV_FILE" ]; then
  # First run: write the full skeleton including the SESSION_SECRET reminder.
  umask 077
  cat > "$ENV_FILE" <<ENVEOF
# Created by scripts/offline/install.sh on $(date -u +"%Y-%m-%dT%H:%M:%SZ").
# Loaded automatically by scripts/offline/start.sh / start.command.
# Hand-edit to customise (e.g. point AI_LOCAL_BASE_URL at LM Studio or MLX).
# Re-running install.sh will UPDATE AI_PROVIDER_DEFAULT but will NOT remove
# SESSION_SECRET or any key you have added.
# DATABASE_URL is only updated when it still matches the auto-derived default;
# if you have customised it, re-run with --db-url to change it explicitly.
# PORT is only updated when it still equals 8080 (the default); if you have
# changed it, re-run with --port to change it explicitly.
DATABASE_URL="$_effective_db_url"
AI_PROVIDER_DEFAULT=local
AI_LOCAL_BASE_URL=http://localhost:11434/v1
AI_LOCAL_API_KEY=ollama
AI_LOCAL_MODEL=$OLLAMA_MODEL
PORT=${_INSTALL_API_PORT}
#
# ── Hub security keys (auto-generated — do NOT share these) ──────────────────
GP_AUTH_MODE=local
VITE_GP_AUTH_MODE=local
# SESSION_SECRET signs all platform login tokens. KOJIE_API_KEY authenticates
# Pi node check-ins. Both are generated randomly for this specific deployment
# so your customer's keys are independent from every other installation.
SESSION_SECRET=$(openssl rand -hex 32 2>/dev/null || python3 -c "import secrets; print(secrets.token_hex(32))" 2>/dev/null || echo "REPLACE_WITH_$(date +%s)_$(hostname)")
KOJIE_API_KEY=$(openssl rand -hex 32 2>/dev/null || python3 -c "import secrets; print(secrets.token_hex(32))" 2>/dev/null || echo "REPLACE_WITH_$(date +%s)_$(hostname)_KEY")
#
# ── Deployment identity ───────────────────────────────────────────────────────
# Shown on the Hub login page. Set to your customer's organization name.
DEPLOYMENT_NAME="Guardian Posse Hub"
#
# ── Guardian QS frontend auth (Clerk) — optional for cloud-connected mode ─────
# Leave blank for offline / air-gapped deployments (platform accounts work
# without Clerk). Set to enable cloud SSO, MFA, and Clerk-managed identity.
VITE_CLERK_PUBLISHABLE_KEY=
#
# ── gpcybersecurity.com relay credentials ─────────────────────────────────────
# Leave blank for local-only mode. Contact kojie@guardianposse.com or visit
# gpcybersecurity.com to obtain credentials for your node. Once set, restart
# with: bash scripts/offline/start.sh
# Verify connection at: http://localhost:8080/relay/status
CROSS_PLATFORM_SSO_SECRET=
GP_RELAY_ID=
GP_RELAY_JWT_SECRET=
RELAY_OPERATOR_KEY=
#
# ── Google Workspace credentials ──────────────────────────────────────────────
# Required for Gmail Intelligence Notebook sync and Google Workspace Automations.
# Leave blank to skip — all other features continue to work without these.
#
# Gmail / Google Workspace IMAP (for email sync + Gmail Triage automation):
#   1. Enable 2-Step Verification: myaccount.google.com → Security
#   2. Create an App Password: Security → App Passwords → Mail → Other device
#   3. Copy the 16-char code and paste below — do NOT use your main password.
#   You can also set these from the browser: Settings → Credentials & Secrets
GMAIL_EMAIL=
GMAIL_APP_PASSWORD=
GMAIL_LABEL=Notebook
#
# Google Sheets / Calendar automation (optional — for Sheets Pipeline + Calendar Brief):
#   Create a Service Account at console.cloud.google.com/iam-admin/serviceaccounts
#   Share your Sheet/Calendar with the service account email, then paste the JSON:
GOOGLE_SHEETS_CREDENTIALS=
GOOGLE_CALENDAR_CREDENTIALS=
#
# Email delivery (optional — for sending automation replies):
#   Obtain at resend.com/api-keys
RESEND_API_KEY=
ENVEOF
  info "Created $ENV_FILE"
else
  # Subsequent runs: update only the managed keys; preserve everything else.

  # !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
  # SYNC-MARKER-BEGIN: db-port-update (replicated in test-install-env.sh — keep identical)
  # DATABASE_URL: only overwrite when (a) the user passed --db-url, or
  # (b) the stored value still matches the auto-derived default (i.e. has
  # never been customised).  A user who changed the port, socket path, or
  # host keeps their value untouched.
  _stored_db_url="$(grep '^DATABASE_URL=' "$ENV_FILE" 2>/dev/null | head -1 \
    | sed 's/^DATABASE_URL=//' | tr -d '"' || true)"
  if [ -n "$DB_URL_OVERRIDE" ]; then
    set_env_var "DATABASE_URL" "\"$DB_URL_OVERRIDE\""
    info "DATABASE_URL updated to '$DB_URL_OVERRIDE' (--db-url flag)"
  elif [ "$UPDATE_URL_ONLY" = 1 ]; then
    # --update-url / --repair: always write the freshly detected value,
    # even if the stored URL was previously customised.  This is exactly
    # what the flag is for (e.g. after a PG major-version upgrade).
    set_env_var "DATABASE_URL" "\"$DATABASE_URL\""
    info "DATABASE_URL updated to '$DATABASE_URL' (--update-url)"
  elif [ -z "$_stored_db_url" ] || [ "$_stored_db_url" = "$DATABASE_URL" ]; then
    set_env_var "DATABASE_URL" "\"$DATABASE_URL\""
  else
    info "DATABASE_URL already customised ('$_stored_db_url') — keeping your value"
    info "  (auto-derived default would be '$DATABASE_URL')"
    info "  To update to the auto-detected value, re-run: bash scripts/offline/install.sh --update-url"
    info "  To set a specific URL, re-run: bash scripts/offline/install.sh --db-url <url>"
  fi

  set_env_var "AI_PROVIDER_DEFAULT" "local"
  # PORT: keep if already customised (same guard as DATABASE_URL).
  _stored_port="$(grep '^PORT=' "$ENV_FILE" 2>/dev/null | head -1 \
    | sed 's/^PORT=//' | tr -d '"' || true)"
  if [ -n "$PORT_OVERRIDE" ]; then
    set_env_var "PORT" "$PORT_OVERRIDE"
    info "PORT updated to '$PORT_OVERRIDE' (--port flag)"
  elif [ -z "$_stored_port" ]; then
    set_env_var "PORT" "$_INSTALL_API_PORT"
  else
    info "PORT already customised ('$_stored_port') — keeping your value"
    info "  (default would be '8080')"
    info "  To override, re-run: bash scripts/offline/install.sh --port <number>"
  fi
  # Nucleus Codec field server configuration (idempotent — safe to re-run)
  set_env_var "SPIDERCLAW_STATE_DIR"  "$REPO_ROOT/.nucleus/state"
  if ! grep -q '^SPIDERCLAW_KEYS_DIR=' "$ENV_FILE" 2>/dev/null; then
    set_env_var "SPIDERCLAW_KEYS_DIR" "$REPO_ROOT/.nucleus/spiderclaw-keys"
  fi
  set_env_var "NUCLEUS_ENCODER_URL"   "http://localhost:7340"
  set_env_var "NUCLEUS_DECODER_URL"   "http://localhost:7341"
  set_env_var "NUCLEUS_CODEBOOK_PATH" "$REPO_ROOT/.nucleus/codebook.json"
  # SYNC-MARKER-END: db-port-update
  # !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
  # AI_LOCAL_* keys are intentionally NOT updated here so that a user who
  # has switched to LM Studio / MLX keeps their custom endpoint.
  info "Updated managed keys in existing $ENV_FILE (user keys preserved)"
fi
chmod 600 "$ENV_FILE"
info "Created/updated $ENV_FILE (owner-only); start.sh loads it before launching pnpm services."
echo

# Early exit for --update-url / --repair mode: all other steps are irrelevant.
if [ "$UPDATE_URL_ONLY" = 1 ]; then
  bold "DATABASE_URL updated successfully."
  echo "The stored URL in $ENV_FILE now points to:"
  echo "  $DATABASE_URL"
  echo
  echo "Start (or restart) the app with:"
  echo "  bash scripts/offline/start.sh"
  exit 0
fi

# ---------------------------------------------------------------------------
# 5b. Governed NC2 runtime record — local state and fingerprints only.
# ---------------------------------------------------------------------------
bash "$REPO_ROOT/scripts/offline/provision-governed-nucleus-runtime.sh"
echo

# ---------------------------------------------------------------------------
# 6. Install workspace dependencies and push the schema
# ---------------------------------------------------------------------------
bold "5. Installing dependencies"
cd "$REPO_ROOT"
if [ "$STRICT_OFFLINE" = 1 ]; then
  [ -d "$REPO_ROOT/node_modules" ] || offline_missing "verified workspace dependency bundle (node_modules)"
  info "Strict offline mode: using preflighted local node_modules; skipping pnpm install and approve-builds"
else
  pnpm install
  # Approve native build scripts (esbuild, sharp, protobufjs, etc.) that pnpm
  # blocks by default. The root package.json onlyBuiltDependencies list covers
  # the known set; this catches any extras added in future without re-prompting.
  if pnpm approve-builds --yes 2>/dev/null; then
    info "Native build scripts approved"
  else
    warn "pnpm approve-builds not available (pnpm < 10) — skipping"
  fi
fi

# The native Mac field nodes have separate Keychain identities. The public
# enrollment requests still require an operator; installation never claims
# that key creation is enrollment or live telemetry acceptance.
node "$REPO_ROOT/scripts/offline/provision-nucleus-chain-key.cjs" "$ENV_FILE"
if [ "$PLATFORM" = mac ]; then
  node "$REPO_ROOT/scripts/offline/provision-nucleus-credentials.mjs"
fi
# Build and pin the deterministic v2 GCQ codebook (16 centroids → 4-bit codewords)
# unless an existing codebook artifact and valid 64-char approved digest are already pinned.
_EXISTING_CB_PATH="$(grep -E '^NUCLEUS_CODEBOOK_PATH=' "$ENV_FILE" 2>/dev/null | head -n1 | cut -d= -f2- | tr -d '"' || true)"
_EXISTING_CB_DIGEST="$(grep -E '^NUCLEUS_CODEBOOK_APPROVED_DIGEST=' "$ENV_FILE" 2>/dev/null | head -n1 | cut -d= -f2- | tr -d '"' || true)"
if [ -n "$_EXISTING_CB_PATH" ] && [ -f "$_EXISTING_CB_PATH" ] && [[ "$_EXISTING_CB_DIGEST" =~ ^[a-f0-9]{64}$ ]]; then
  info "Preserving existing pinned Nucleus codebook ($_EXISTING_CB_PATH)"
elif [ -f "$REPO_ROOT/scripts/offline/build-codebook.sh" ]; then
  info "Building and pinning deterministic v2 Nucleus GCQ codebook (4-bit codewords)..."
  bash "$REPO_ROOT/scripts/offline/build-codebook.sh" --pin-env --env-file "$ENV_FILE"
fi
echo

bold "6. Applying database schema"
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a
pnpm --filter @workspace/db run push
echo

# ---------------------------------------------------------------------------
# 7. Isabelle formal verification — --with-isabelle requires a pre-staged,
#    platform-appropriate Isabelle2024 and the four-session strict kernel gate.
#    Do not invoke the legacy download harness with unqualified default hashes.
# ---------------------------------------------------------------------------
bold "7. Isabelle formal verification"
if [ "$WITH_ISABELLE" = 1 ]; then
  if ! command -v "${ISABELLE_BIN:-isabelle}" >/dev/null 2>&1; then
    warn "Required Isabelle2024 is unavailable. Pre-stage a verified toolchain for this target and set ISABELLE_BIN to its executable."
    warn "No automatic download or source-only substitution is permitted for --with-isabelle."
    exit 1
  fi
  info "Running required Isabelle2024 kernel checks: LegalVerify, VeriGate, GP_RTOS and PCM."
  COREPACK_ENABLE_NETWORK=0 npm_config_offline=true \
    pnpm --filter @workspace/scripts run proofs:kernel &&
    COREPACK_ENABLE_NETWORK=0 npm_config_offline=true \
    pnpm --filter @workspace/scripts run proofs:smt || {
    warn "Required verification failed; installation is not accepted."
    exit 1
  }
  info "Kernel gate passed for the modeled properties; hardware enforcement and release acceptance remain separate."
else
  info "Running lightweight source-audit + SMT check (pass --with-isabelle for full Isabelle)"
  # Never enter the legacy toolchain downloader for a lightweight source check.
  if pnpm --filter @workspace/scripts run proofs:check --include-rtos-pcm --source-audit-only &&
     pnpm --filter @workspace/scripts run proofs:smt; then
    info "Source audit and arithmetic SMT checks completed; this is not a full Isabelle proof or a signed CRTA certificate."
  else
    warn "Lightweight proof check failed; installation readiness remains unverified."
  fi
fi
echo

# ---------------------------------------------------------------------------
# 8. USB update watcher — auto-arm air-gapped (HUB_URL absent / empty) installs
# ---------------------------------------------------------------------------
bold "8. USB update watcher"

# The watcher scripts (usb-update-watcher.sh, sync-pending-acks.sh, etc.) resolve
# their env file as ${SCRIPT_DIR}/.env.offline (i.e. scripts/offline/.env.offline).
# install.sh writes the canonical file at REPO_ROOT/.env.offline.  Create a
# symlink so both paths always refer to the same file — the watcher then reads
# RELAY_OPERATOR_KEY, USB_MOUNT_ROOTS, HUB_URL, etc. without any extra copy step.
_OFFLINE_SCRIPTS_DIR="$(dirname "${BASH_SOURCE[0]}")"
_WATCHER_ENV="${_OFFLINE_SCRIPTS_DIR}/.env.offline"
if [ -L "$_WATCHER_ENV" ]; then
  info "scripts/offline/.env.offline symlink already exists"
elif [ -f "$_WATCHER_ENV" ]; then
  info "scripts/offline/.env.offline exists as a regular file — keeping it"
else
  # Relative symlink so the path stays valid after the repo is moved.
  ln -s "../../.env.offline" "$_WATCHER_ENV"
  info "Created symlink: scripts/offline/.env.offline → ../../.env.offline"
fi

_hub_url="$(grep '^HUB_URL=' "$ENV_FILE" 2>/dev/null | head -1 \
  | sed 's/^HUB_URL=//' | tr -d '"' || true)"
if [ -z "$_hub_url" ]; then
  info "HUB_URL not set — air-gapped deployment detected"

  # Write USB_MOUNT_ROOTS to the env file so the watcher can scan the right
  # directories without relying solely on pi-tier-config.sh (which is only
  # sourced in tier-specific flows).  Value is colon-separated per IFS=':'
  # in usb-update-watcher.sh.
  if [ "$PLATFORM" = mac ]; then
    set_env_var "USB_MOUNT_ROOTS" "/Volumes"
  else
    set_env_var "USB_MOUNT_ROOTS" "/media:/mnt"
  fi

  info "Installing USB update watcher..."
  if bash "${_OFFLINE_SCRIPTS_DIR}/install-usb-watcher.sh"; then
    info "USB update watcher installed successfully"
  else
    warn "USB watcher install reported an issue."
    warn "It requires a separate administrator-approved installation: sudo bash scripts/offline/install-usb-watcher.sh"
  fi
else
  info "HUB_URL is set — connected deployment; skipping USB watcher"
fi
echo

bold "8.5. Seeding regulation corpus"
if command -v pnpm >/dev/null 2>&1; then
  SEED_SCRIPT="${REPO_ROOT}/scripts/offline/seed-regulations.ts"
  if [ -f "$SEED_SCRIPT" ]; then
    info "Seeding DOE/NRC/CMMC/MARSSIM regulation corpus to local database..."
    cd "$REPO_ROOT"
    pnpm --filter @workspace/scripts exec tsx "$SEED_SCRIPT" && info "Regulation corpus seeded" || warn "Corpus seed failed — run manually: pnpm --filter @workspace/scripts exec tsx scripts/offline/seed-regulations.ts"
  fi
fi
echo

bold "8.6. Registering this node"
if [ -f "${REPO_ROOT}/scripts/offline/first-boot-register.sh" ]; then
  bash "${REPO_ROOT}/scripts/offline/first-boot-register.sh" 2>/dev/null || warn "Node registration failed — will retry on next start"
fi
echo

# ---------------------------------------------------------------------------
# 8.7. LSOA — Local Sovereign Operator Agent configuration
#      Writes LSOA env vars to .env.offline and creates the ~/.lsoa directory
#      structure so the Desktop Agent works out of the box in offline mode.
#      Session registration happens from the hub dashboard (localhost:PORT/lsoa-dashboard)
#      once the app is running.
# ---------------------------------------------------------------------------
bold "8.7. Configuring LSOA Desktop Agent"

_lsoa_port="$(grep '^PORT=' "$ENV_FILE" 2>/dev/null | head -1 | sed 's/^PORT=//' | tr -d '"' || echo "8080")"
_lsoa_model="$(grep '^AI_LOCAL_MODEL=' "$ENV_FILE" 2>/dev/null | head -1 | sed 's/^AI_LOCAL_MODEL=//' | tr -d '"' || echo "llama3.1")"

# Write LSOA env vars (idempotent — set_env_var adds if absent, updates if stale)
set_env_var "LSOA_VERSION"        "1.0.0"
set_env_var "LSOA_DIR"            "$HOME/.lsoa"
set_env_var "LSOA_OFFLINE_MODE"   "true"
set_env_var "GP_HUB_URL"          "http://localhost:${_lsoa_port}"
set_env_var "LSOA_LOCAL_AI_URL"   "http://localhost:11434"
set_env_var "LSOA_LOCAL_AI_MODEL" "${_lsoa_model}"
set_env_var "LSOA_EVIDENCE_SEAL"  "sha256+crta"
set_env_var "LSOA_CMMC_MAPPING"   "true"
info "LSOA env vars written to $ENV_FILE"

# Create LSOA directory structure (~/.lsoa/{sessions,evidence,logs,keys,bin})
mkdir -p "$HOME/.lsoa"/{sessions,evidence,logs,keys,bin}
info "LSOA home created at $HOME/.lsoa"

# Write a minimal config.env so the Desktop Agent binary can start without
# any manual editing — users can customise it after their first run.
_lsoa_cfg="$HOME/.lsoa/config.env"
if [ -f "$_lsoa_cfg" ]; then
  info "LSOA config already exists at $_lsoa_cfg — keeping existing config"
else
  cat > "$_lsoa_cfg" <<LSOAEOF
# Guardian Posse LSOA — Offline Edition Configuration
# Generated: $(date -u '+%Y-%m-%d %H:%M:%S UTC')
# Docs: https://guardianposse.com/lsoa
#
# Session registration: open http://localhost:${_lsoa_port}/lsoa-dashboard
# once the Hub is running, then click "Start Monitoring" to create a session.

LSOA_VERSION=1.0.0
LSOA_OFFLINE_MODE=true
GP_HUB_URL=http://localhost:${_lsoa_port}
LSOA_LOCAL_AI_URL=http://localhost:11434
LSOA_LOCAL_AI_MODEL=${_lsoa_model}
LSOA_EVIDENCE_DIR=$HOME/.lsoa/evidence
LSOA_LOG_DIR=$HOME/.lsoa/logs
LSOA_SESSION_DIR=$HOME/.lsoa/sessions
LSOA_EVIDENCE_SEAL=sha256+crta
LSOA_CMMC_MAPPING=true
LSOA_LOG_LEVEL=info
LSOAEOF
  info "LSOA config written to $_lsoa_cfg"
fi
echo

# ---------------------------------------------------------------------------
# 8.8. Installation receipt — configuration is complete, runtime is not.
# start.sh replaces this NOT_READY receipt only after bounded live checks pass.
# ---------------------------------------------------------------------------
bold "8.8. Writing installation readiness receipt"
_receipt_path="${GP_INSTALLATION_RECEIPT_PATH:-$REPO_ROOT/.guardian-posse/installation-readiness.json}"
_receipt_dir="$(dirname "$_receipt_path")"
mkdir -p "$_receipt_dir"
chmod 700 "$_receipt_dir"
_receipt_config="$(mktemp "${TMPDIR:-/tmp}/gp-offline-install-receipt.XXXXXX.json")"
_release_version="$(git -C "$REPO_ROOT" describe --tags --always 2>/dev/null || echo "source-tree")"
_bundle_digest="$(node -e 'const fs=require("fs"),c=require("crypto");const p=process.argv[1];process.stdout.write(c.createHash("sha256").update(fs.readFileSync(p)).digest("hex"))' "$REPO_ROOT/pnpm-lock.yaml")"
if [ "$PLATFORM" = "mac" ]; then
  _target_arch="darwin/$(uname -m)"
else
  _target_arch="linux/$(uname -m)"
fi
_pg_ready=false
_pg_isready && _pg_ready=true
_ollama_ready=false
curl -sf http://localhost:11434/api/version >/dev/null 2>&1 && _ollama_ready=true
_model_ready=false
ollama list 2>/dev/null | awk '{print $1}' | grep -q "^${OLLAMA_MODEL}" && _model_ready=true
_gov_ready=false
[ -f "$REPO_ROOT/.nucleus/state/governed-compression-manifest.json" ] && _gov_ready=true
cat > "$_receipt_config" <<EOF
{
  "installer":"offline-install-${PLATFORM}",
  "releaseVersion":"${_release_version}",
  "bundleDigest":"sha256:${_bundle_digest}",
  "targetArchitecture":"${_target_arch}",
  "componentVersions":{
    "node":"$(node -v)",
    "pnpm":"$(pnpm -v)",
    "postgresql":"$(psql --version 2>/dev/null | head -1)",
    "ollama":"$(ollama --version 2>/dev/null | head -1)",
    "model":"${OLLAMA_MODEL}",
    "desktopAgent":"1.0.0"
  },
  "dependencies":[
    {"name":"node","required":true,"present":true,"version":"$(node -v)"},
    {"name":"pnpm","required":true,"present":true,"version":"$(pnpm -v)"},
    {"name":"postgresql","required":true,"present":${_pg_ready},"version":"$(psql --version 2>/dev/null | head -1)"},
    {"name":"ollama","required":true,"present":${_ollama_ready},"version":"$(ollama --version 2>/dev/null | head -1)"}
  ],
  "readiness":{
    "api":{"required":true,"ready":false,"detail":"Configured but not launched; start.sh performs the live API check."},
    "postgresql":{"required":true,"ready":${_pg_ready},"detail":"Local PostgreSQL readiness probe."},
    "nucleusEncoder":{"required":true,"ready":false,"detail":"Configured but not launched."},
    "nucleusDecoder":{"required":true,"ready":false,"detail":"Configured but not launched."},
    "ollama":{"required":true,"ready":${_ollama_ready},"detail":"Ollama local version endpoint."},
    "model":{"required":true,"ready":${_model_ready},"detail":"Configured model ${OLLAMA_MODEL} is present locally."},
    "govRnd":{"required":true,"ready":${_gov_ready},"detail":"Governed local runtime manifest exists."},
    "auditStorage":{"required":true,"ready":false,"detail":"Database schema is applied, but runtime audit readiness has not been probed."},
    "webSurfaces":{"required":true,"ready":false,"detail":"Web surfaces are installed but not launched."}
  }
}
EOF
if ! node "$REPO_ROOT/scripts/offline/installation-receipt.mjs" write \
  --config "$_receipt_config" --output "$_receipt_path" >/dev/null; then
  rm -f "$_receipt_config"
  echo "ERROR: installation receipt could not be written." >&2
  exit 21
fi
rm -f "$_receipt_config"
info "NOT_READY receipt written to $_receipt_path; start.sh upgrades it only after live checks."
echo

bold "Setup complete."
echo
echo "Optional: run the full Isabelle formal verification at any time:"
echo "  bash scripts/spiderclaw-pi/install-isabelle-harness.sh"
echo "  pnpm --filter @workspace/scripts run proofs:check --include-rtos-pcm --source-audit-only  # source audit, not full Isabelle"
echo "  pnpm --filter @workspace/scripts run proofs:smt    # arithmetic SMT only"
echo "  Full installation harness requires separately provisioned Bash 4+."
echo
echo "Questions or issues? Email: kojie@guardianposse.com"
echo

# ---------------------------------------------------------------------------
# 9. Auto-launch — start services and open the dashboard automatically.
#
#    On a Pi (or any Linux) with a desktop display, also arm the kiosk
#    autostart service so the dashboard opens on every future boot without
#    any extra commands.
# ---------------------------------------------------------------------------
bold "9. Launching your dashboard..."

# Pi Desktop shortcuts are installed before --skip-start or service handoff.
# A desktop session need not be active; no desktop is fabricated on Lite images.
if [ "$PLATFORM" = linux ] && grep -aqi 'Raspberry Pi' /proc/device-tree/model 2>/dev/null; then
  python3 "$REPO_ROOT/scripts/offline/install-pi-desktop-launcher.py" install-auto \
    --role pi1 --url "${GP_DESKTOP_APP_URL:-}" --hub-env-file "$ENV_FILE" \
    --evidence-dir "${GP_DESKTOP_EVIDENCE_DIR:-$HOME/.local/state/guardian-posse/pi-desktop-outcomes}"
fi

if [ "$SKIP_START" = 1 ]; then
  info "Skipping service start (--skip-start)."
  exit 0
fi

# Detect a live desktop display (Raspberry Pi OS GUI, X11, Wayland).
_HAS_DISPLAY=0
if [ "$PLATFORM" = linux ] && \
   { [ -n "${DISPLAY:-}" ] || [ -n "${WAYLAND_DISPLAY:-}" ]; }; then
  _HAS_DISPLAY=1
fi

if [ "$_HAS_DISPLAY" = 1 ]; then
  info "Desktop display detected — installing kiosk autostart..."
  if bash "${REPO_ROOT}/scripts/offline/install-autostart.sh" --kiosk 2>/dev/null; then
    info "Kiosk autostart installed — dashboard will open automatically on every future boot"
  else
    warn "Kiosk autostart setup reported an issue. You can set it up later:"
    warn "  bash scripts/offline/install-autostart.sh --kiosk"
  fi
  echo
fi

echo "Starting all services and opening the dashboard — no further steps needed."
echo

# Replace this process with start.sh so the user sees the running output
# directly and Ctrl-C stops everything cleanly.  start.sh will open the
# browser/Chromium automatically once the API server is ready.
exec bash "${REPO_ROOT}/scripts/offline/start.sh"

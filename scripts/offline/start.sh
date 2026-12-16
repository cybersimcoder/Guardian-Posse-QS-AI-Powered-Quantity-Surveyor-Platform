#!/usr/bin/env bash
# Launch the Offline Local-Model Export Edition (API + all configured frontends).
#
# Requires scripts/offline/install.sh to have been run at least once. Safe to
# run repeatedly — this only starts services, it doesn't reinstall anything.
#
# Usage:
#   bash scripts/offline/start.sh [--no-open] [--keep-running-not-ready] [--prebuilt-only]
#
#   --no-open             Skip the automatic browser launch.  The Electron
#                         wrapper (scripts/offline/macos-app/) passes this so
#                         it can open the browser itself after polling for
#                         server readiness.  Can also be set via the env var
#                         OFFLINE_NO_BROWSER=1.
#   --keep-running-not-ready
#                         LaunchAgent-only: keep started services available
#                         for diagnosis while the receipt remains NOT_READY.
#                         Manual/acceptance invocations still exit 20.
#   --prebuilt-only       Opt-in source profile: refuse build tools/missing
#                         outputs; never compile or use Vite/tsx at startup.
#
# macOS users can also just double-click scripts/offline/start.command,
# which calls this script.

set -euo pipefail

# Parse flags
NO_OPEN="${OFFLINE_NO_BROWSER:-0}"
KEEP_RUNNING_NOT_READY=0
PREBUILT_ONLY=0
for arg in "$@"; do
  case "$arg" in
    --no-open) NO_OPEN=1 ;;
    --keep-running-not-ready) KEEP_RUNNING_NOT_READY=1 ;;
    --prebuilt-only) PREBUILT_ONLY=1 ;;
    -h|--help)
      sed -n '7,22p' "${BASH_SOURCE[0]}" | sed 's/^# *//'
      exit 0 ;;
    *)
      echo "ERROR: unsupported start.sh argument '$arg'." >&2
      echo "Use --no-open, --keep-running-not-ready or --prebuilt-only; select ports with PORT/NUCLEUS_ENCODER_PORT/NUCLEUS_DECODER_PORT/GUARDIAN_PORT." >&2
      exit 2 ;;
  esac
done

readonly PREBUILT_ONLY
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
[ -f "$REPO_ROOT/scripts/offline/lib/ensure-node22-path.sh" ] && source "$REPO_ROOT/scripts/offline/lib/ensure-node22-path.sh"
# Interrupted migration is not a fresh installation. Block even supervised
# diagnostic startup before loading secrets or provisioning any identity.
if [ -L "$REPO_ROOT/.mac-hub-migration" ] ||
   [ -e "$REPO_ROOT/.mac-hub-migration/NOT_READY" ] ||
   [ -L "$REPO_ROOT/.mac-hub-migration/NOT_READY" ]; then
  echo "ERROR: Mac Hub state migration is NOT_READY; startup is blocked." >&2
  echo "Resume the exact migration command. Do not remove the marker or recreate keys." >&2
  exit 22
fi
_CALLER_PORT="${PORT:-}"
_CALLER_NUCLEUS_ENCODER_PORT="${NUCLEUS_ENCODER_PORT:-}"
_CALLER_NUCLEUS_DECODER_PORT="${NUCLEUS_DECODER_PORT:-}"
_CALLER_GUARDIAN_PORT="${GUARDIAN_PORT:-}"
# OFFLINE_ENV_FILE can be set by tests to point at a synthetic env file
# without touching the real workspace root.  Normal users never set this.
ENV_FILE="${OFFLINE_ENV_FILE:-$REPO_ROOT/.env.offline}"
cd "$REPO_ROOT"

if [ "$PREBUILT_ONLY" = 1 ]; then
  node "$REPO_ROOT/scripts/offline/hub-prebuilt-preflight.mjs" --root "$REPO_ROOT" || exit 20
fi

if [ ! -f "$ENV_FILE" ]; then
  echo "ERROR: $ENV_FILE not found." >&2
  echo "Run the approved Mac Hub installer first — this sets up Postgres," >&2
  echo "Ollama, the database, and this env file for you." >&2
  exit 1
fi

# Refuse every selected listener collision before sourcing/ exporting local
# credentials, provisioning artifacts, starting dependencies, building UI
# bundles, or launching any Hub service. The guard reads only selected port
# keys from the local env file and never adopts or stops a listener.
if ! bash "$REPO_ROOT/scripts/offline/check-hub-port-collisions.sh" \
  --env-file "$ENV_FILE"; then
  echo "ERROR: Hub listener preflight failed; no Hub startup mutations were made." >&2
  exit 1
fi

# Startup and operator stop/uninstall share one selected-root lifecycle lock.
# Acquire after listener preflight, before loading credentials or starting work.
_HUB_LIFECYCLE="$REPO_ROOT/scripts/offline/hub-lifecycle.mjs"
_HUB_START_TOKEN="$(node "$_HUB_LIFECYCLE" begin-start --root "$REPO_ROOT" --pid "$$")" || exit 24
cleanup() {
  local previous=$? cleanup_failed=0
  trap - EXIT INT TERM
  echo
  echo "Shutting down owned Hub children..."
  node "$_HUB_LIFECYCLE" cleanup-children --root "$REPO_ROOT" --pid "$$" || cleanup_failed=1
  if [ -n "$_HUB_START_TOKEN" ]; then
    node "$_HUB_LIFECYCLE" end-start --root "$REPO_ROOT" --pid "$$" --token "$_HUB_START_TOKEN" || cleanup_failed=1
  fi
  if [ "$cleanup_failed" = 1 ]; then
    echo "ERROR: Hub cleanup was incomplete; inspect lifecycle status before restarting." >&2
    [ "$previous" -ne 0 ] || previous=25
  fi
  return "$previous"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

echo "Loading environment from $ENV_FILE"
# Unset DATABASE_URL before sourcing so the validation below reflects only
# what the env file provides — not whatever the caller's shell exported.
unset DATABASE_URL
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a
[ -z "$_CALLER_PORT" ] || PORT="$_CALLER_PORT"
[ -z "$_CALLER_NUCLEUS_ENCODER_PORT" ] || NUCLEUS_ENCODER_PORT="$_CALLER_NUCLEUS_ENCODER_PORT"
[ -z "$_CALLER_NUCLEUS_DECODER_PORT" ] || NUCLEUS_DECODER_PORT="$_CALLER_NUCLEUS_DECODER_PORT"
[ -z "$_CALLER_GUARDIAN_PORT" ] || GUARDIAN_PORT="$_CALLER_GUARDIAN_PORT"
NUCLEUS_ENCODER_PORT="${NUCLEUS_ENCODER_PORT:-7340}"
NUCLEUS_DECODER_PORT="${NUCLEUS_DECODER_PORT:-7341}"
GUARDIAN_PORT="${GUARDIAN_PORT:-5173}"
# Fail an incomplete full-platform delivery before starting any owned service.
# Core-only remains an explicit non-baseline profile, not a cloud fallback.
if [[ "${CORE_ONLY:-0}" != "1" ]]; then
  source "$REPO_ROOT/scripts/offline/lib/hub-platform-sources.sh"
  gp_hub_require_platform_sources "$REPO_ROOT" || exit 20
fi
# The API deep-health probe must follow the UI port this supervisor launches,
# not its legacy independent default or an inherited probe-only override.
export GQS_PORT="$GUARDIAN_PORT"
# Native Hub identity is local regardless of optional Clerk key configuration.
# Do not write, generate or rotate credentials during startup.
export GP_AUTH_MODE="local"
if [ "$PREBUILT_ONLY" = 1 ]; then
  export NODE_ENV=production
fi
export GP_LOCAL_OPERATOR_ACCESS="${GP_LOCAL_OPERATOR_ACCESS:-loopback}"
case "$GP_AUTH_MODE:$GP_LOCAL_OPERATOR_ACCESS" in
  local:loopback|local:disabled) ;;
  *) echo "ERROR: Invalid Hub authentication/access configuration." >&2; exit 2 ;;
esac
export VITE_GP_AUTH_MODE="$GP_AUTH_MODE"
export VITE_GP_LOCAL_OPERATOR_ACCESS="$GP_LOCAL_OPERATOR_ACCESS"
# Keep retained cloud settings out of every offline frontend build. Stored keys
# remain untouched and cloud workflows retain their own configuration.
export VITE_CLERK_PUBLISHABLE_KEY=""
if [ -z "${SESSION_SECRET:-}" ]; then
  echo "ERROR: local session signing is not configured; no applications will be declared ready." >&2
  echo "Reconcile authentication configuration with the approved Mac installer; do not reset existing accounts or keys." >&2
  exit 23
fi

# Create/refresh the local NC2 governance manifest only after the port gate.
# This fingerprints local artifacts; it does not run a simulator or apply an
# optional codebook to lossless NC2-LZ77.
bash "$REPO_ROOT/scripts/offline/provision-governed-nucleus-runtime.sh"

LOG_STREAM="$REPO_ROOT/scripts/offline/log-stream.mjs"
LOG_DIR="${GP_LOG_DIR:-$REPO_ROOT/.nucleus/logs}"
mkdir -p "$LOG_DIR"
export GP_LOG_DIR="$LOG_DIR"
export GP_LOG_STREAM_HELPER="$LOG_STREAM"

start_logged() {
  local name="$1"
  shift
  node "$LOG_STREAM" "$LOG_DIR/$name.log" -- "$@" &
}

# Validate that DATABASE_URL was set by the env file.  A missing or empty
# value means the file is corrupt / partially written and the server will
# fail immediately with a cryptic Postgres connection error.
if [ -z "${DATABASE_URL:-}" ]; then
  echo "ERROR: DATABASE_URL is not set in $ENV_FILE." >&2
  echo "The file may be missing this key or was only partially written." >&2
  echo "Re-run 'bash scripts/offline/install.sh' to regenerate it." >&2
  exit 1
fi

OS="$(uname -s)"
if [ "$OS" = Darwin ]; then
  # Create missing per-role identities in the logged-in user's Keychain.
  # Existing identities are verified, never rotated by startup.
  node "$REPO_ROOT/scripts/offline/provision-nucleus-credentials.mjs"
fi

# ---------------------------------------------------------------------------
# Parse DATABASE_URL so we can run a targeted pg_isready check after Postgres
# has been started.  We do the parsing here (before the service-start block)
# so the variables are available throughout the rest of the script.
#
# Supported forms (all produced by install.sh):
#   postgresql://localhost:5432/mydb
#   postgresql://user:pass@host:5433/mydb
#   postgresql://localhost/mydb          (port defaults to 5432)
#   postgresql:///mydb                   (Unix-socket path, no TCP check)
# ---------------------------------------------------------------------------
_db_url="${DATABASE_URL:-}"
if [ -z "$_db_url" ]; then
  echo "ERROR: DATABASE_URL is not set in $ENV_FILE." >&2
  echo "Run 'bash scripts/offline/install.sh' to recreate the env file." >&2
  exit 1
fi

# Strip the scheme (postgresql:// or postgres://).
_db_authority="${_db_url#*://}"
# Drop any path component (/dbname).
_db_authority="${_db_authority%%/*}"
# Drop any userinfo (user:pass@).
_db_authority="${_db_authority##*@}"

# Split host and port on the last ':'.  If there is no ':', port defaults to 5432.
if [[ "$_db_authority" == *:* ]]; then
  _db_host="${_db_authority%:*}"
  _db_port="${_db_authority##*:}"
else
  _db_host="$_db_authority"
  _db_port="5432"
fi

# For socket-style URLs (e.g. postgresql:///dbname?host=/tmp), _db_host is
# empty and the socket directory is encoded in the ?host= query parameter.
# Extract it here so the pg_isready pre-flight can probe the right socket.
_db_sock_host=""
if [ -z "$_db_host" ]; then
  _qs="${_db_url##*\?}"
  if [ "$_qs" != "$_db_url" ]; then
    _db_sock_host=$(printf '%s\n' "$_qs" | tr '&' '\n' \
                    | grep '^host=' | head -1 | sed 's/^host=//' || true)
  fi
fi

echo "Checking background services..."

# On macOS, warn early if Homebrew's bin directory is not in PATH.
# We probe the known fixed locations WITHOUT relying on PATH — the failure
# mode we are guarding against is exactly "brew installed but bin dir absent
# from the login shell's PATH", which also causes `command -v brew` to fail.
# We also export the resolved bin dir so that the `brew services start` calls
# below work correctly in this session even before the user fixes ~/.zprofile.
if [ "$OS" = Darwin ]; then
  _BREW_BIN=""
  for _candidate in /opt/homebrew/bin /usr/local/bin; do
    if [ -x "${_candidate}/brew" ]; then
      _BREW_BIN="$_candidate"
      break
    fi
  done

  if [ -n "$_BREW_BIN" ]; then
    case ":${PATH}:" in
      *":${_BREW_BIN}:"*) ;;
      *)
        echo "  !! WARNING: Homebrew's bin directory ($_BREW_BIN) is not in your PATH." >&2
        echo "  !! Postgres and Ollama may not start correctly from a Finder double-click." >&2
        echo "  !! Add the following line to your ~/.zprofile, then open a new terminal:" >&2
        echo "  !!   eval \"\$(${_BREW_BIN}/brew shellenv)\"" >&2
        echo >&2
        # Prepend now so the brew service-start calls below work in this session.
        export PATH="${_BREW_BIN}:${PATH}"
        ;;
    esac
  fi
fi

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
  # macOS uses TCP by default via brew; no socket detection needed.
  [ "$OS" != Linux ] && return 0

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

# Wrapper: run pg_isready with -h <socket_dir> when needed.
_pg_isready() {
  local sock
  sock="$(_pg_socket_host)"
  if [ -n "$sock" ]; then
    pg_isready -h "$sock" "$@" >/dev/null 2>&1
  else
    pg_isready "$@" >/dev/null 2>&1
  fi
}

# PostgreSQL — start synchronously so 'sudo' can prompt if needed before we
# continue.  (Running sudo in a backgrounded subshell with stderr redirected
# silently fails to authenticate on a fresh Linux install.)
if _pg_isready; then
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
    if _pg_isready; then break; fi
    sleep 1
  done
fi

# ---------------------------------------------------------------------------
# Pre-flight: verify the DATABASE_URL the app will use is actually reachable.
#
# This runs after the Postgres auto-start attempt above so that the common
# case (local Postgres was stopped) still auto-recovers.  The check targets
# the exact host:port from DATABASE_URL rather than the bare local default,
# so a customised URL pointing at an unreachable remote host or non-standard
# port is caught here rather than producing silent 500 errors at runtime.
# ---------------------------------------------------------------------------
if [ -z "$_db_host" ]; then
  if [ -n "$_db_sock_host" ]; then
    # Socket-style URL with explicit path: postgresql:///dbname?host=/tmp
    # Probe the named socket directory directly.
    echo "  -> Verifying database connection (Unix socket: $_db_sock_host)..."
    if ! pg_isready -h "$_db_sock_host" -q 2>/dev/null; then
      # Before emitting the generic error, check whether the socket path
      # stored in DATABASE_URL is stale — i.e. PostgreSQL upgraded to a new
      # major version and the cluster socket moved to a different directory
      # (e.g. /var/run/postgresql/16-main → /var/run/postgresql/17-main).
      # _pg_socket_host() returns the currently live socket, so if it finds
      # one that differs from what the env file says, we can give a precise,
      # actionable message instead of a generic "cannot reach" error.
      _current_sock="$(_pg_socket_host)"
      if [ -n "$_current_sock" ] && [ "$_current_sock" != "$_db_sock_host" ]; then
        echo >&2
        echo "ERROR: The PostgreSQL socket path stored in DATABASE_URL is stale." >&2
        echo >&2
        echo "  Stored path (from $ENV_FILE):" >&2
        echo "    $_db_sock_host" >&2
        echo "  Current live socket path:" >&2
        echo "    $_current_sock" >&2
        echo >&2
        echo "This typically happens after a PostgreSQL major-version upgrade" >&2
        echo "(e.g. pg 16 → pg 17) which moves the cluster socket to a new" >&2
        echo "version-specific directory." >&2
        echo >&2
        echo "Fix — update DATABASE_URL to the current socket path:" >&2
        echo "  bash scripts/offline/install.sh --update-url" >&2
        echo >&2
        echo "Then restart the app:" >&2
        echo "  bash scripts/offline/start.sh" >&2
        exit 1
      fi
      echo >&2
      echo "ERROR: Cannot reach PostgreSQL via Unix socket at $_db_sock_host." >&2
      echo >&2
      echo "DATABASE_URL in $ENV_FILE is:" >&2
      echo "  $_db_url" >&2
      echo >&2
      echo "Possible fixes:" >&2
      echo "  1. Start PostgreSQL and re-run this script." >&2
      echo "  2. To reset to the local default, re-run: bash scripts/offline/install.sh" >&2
      exit 1
    fi
  else
    # Socket-only URL with no explicit path (e.g. postgresql:///dbname) —
    # pg_isready with no flags probes the default Unix socket, which is correct.
    echo "  -> Verifying database connection (Unix socket)..."
    if ! pg_isready -q 2>/dev/null; then
      echo >&2
      echo "ERROR: Cannot reach PostgreSQL via Unix socket." >&2
      echo >&2
      echo "DATABASE_URL in $ENV_FILE is:" >&2
      echo "  $_db_url" >&2
      echo >&2
      echo "Possible fixes:" >&2
      echo "  1. Start PostgreSQL and re-run this script." >&2
      echo "  2. To reset to the local default, re-run: bash scripts/offline/install.sh" >&2
      exit 1
    fi
  fi
else
  echo "  -> Verifying database connection (${_db_host}:${_db_port})..."
  if ! pg_isready -h "$_db_host" -p "$_db_port" -q 2>/dev/null; then
    echo >&2
    echo "ERROR: Cannot reach the database at ${_db_host}:${_db_port}." >&2
    echo >&2
    echo "DATABASE_URL in $ENV_FILE is:" >&2
    echo "  $_db_url" >&2
    echo >&2
    echo "Possible fixes:" >&2
    echo "  1. Start PostgreSQL and re-run this script." >&2
    echo "  2. If you customised DATABASE_URL, make sure that host/port is running." >&2
    echo "  3. To reset to the local default, re-run: bash scripts/offline/install.sh" >&2
    exit 1
  fi
fi
echo "  -> Database is reachable"

# Ollama — long-running daemon; start in background when not already up.
if curl -sf http://localhost:11434/api/version >/dev/null 2>&1; then
  echo "  -> Ollama already running"
else
  # Guard: if ollama is not on PATH, fail immediately with an actionable message.
  # The Homebrew PATH augmentation block above already ran, so this covers both
  # "ollama was never installed" and "Homebrew bin dir is absent from PATH".
  if ! command -v ollama >/dev/null 2>&1; then
    _brew_hint="/opt/homebrew/bin"
    for _cand in /opt/homebrew/bin /usr/local/bin; do
      if [ -x "${_cand}/brew" ]; then _brew_hint="$_cand"; break; fi
    done
    echo >&2
    echo "ERROR: 'ollama' was not found on your PATH." >&2
    echo >&2
    echo "Ollama is required by the offline edition. Install it with Homebrew:" >&2
    echo >&2
    echo "  brew install ollama" >&2
    echo >&2
    echo "Then make Homebrew available in all shells by adding this line to ~/.zprofile" >&2
    echo "and opening a new terminal:" >&2
    echo >&2
    echo "  eval \"\$(${_brew_hint}/brew shellenv)\"" >&2
    echo >&2
    echo "After that, re-run this script." >&2
    exit 1
  fi

  echo "  -> starting Ollama"
  if [ "$OS" = Darwin ] && command -v brew >/dev/null 2>&1; then
    brew services start ollama >/dev/null 2>&1 || true
  elif command -v systemctl >/dev/null 2>&1; then
    sudo systemctl start ollama >/dev/null 2>&1 \
      || start_logged ollama-offline env ollama serve || true
  else
    start_logged ollama-offline env ollama serve || true
  fi
  for _ in $(seq 1 15); do
    if curl -sf http://localhost:11434/api/version >/dev/null 2>&1; then break; fi
    sleep 1
  done
  # Verify Ollama actually came up; exit with an actionable message if it didn't.
  if ! curl -sf http://localhost:11434/api/version >/dev/null 2>&1; then
    echo >&2
    echo "ERROR: Ollama was found on PATH but did not respond within 15 seconds." >&2
    echo >&2
    echo "Try starting it manually in a separate terminal:" >&2
    echo >&2
    echo "  ollama serve" >&2
    echo >&2
    echo "Then re-run this script. If the problem persists, check for port conflicts" >&2
    echo "on port 11434 or inspect the log at $LOG_DIR/ollama-offline.log" >&2
    exit 1
  fi
fi

echo
# A copied source tree may not contain ignored build output. Do not claim API
# readiness against an unrelated process while this required import is missing.
if [ ! -f "$REPO_ROOT/lib/nucleus-sdk/dist/index.js" ]; then
  if [ "$PREBUILT_ONLY" = 1 ]; then
    echo "ERROR: prebuilt Nucleus SDK required; no build attempted." >&2
    exit 20
  fi
  echo "Building required Nucleus SDK before API startup..."
  pnpm --filter @guardian-posse/nucleus-sdk run build
  [ -f "$REPO_ROOT/lib/nucleus-sdk/dist/index.js" ] || {
    echo "ERROR: Nucleus SDK build output is missing; API cannot start." >&2
    exit 1
  }
fi
echo "Starting api-server on http://localhost:${PORT:-8080} ..."
if [ "$PREBUILT_ONLY" = 1 ]; then
  export SOVEREIGN_RUNTIME_ENTRYPOINT="$REPO_ROOT/artifacts/api-server/dist/index.mjs"
fi
if [ "${GP_API_COMPONENT_CONTROL:-0}" = "1" ]; then
  _api_control_args=(--root "$REPO_ROOT" --port "${PORT:-8080}")
  if [ -n "${SOVEREIGN_RUNTIME_ENTRYPOINT:-}" ]; then
    _api_control_args+=(--entry "$SOVEREIGN_RUNTIME_ENTRYPOINT")
  else
    _api_control_args+=(--pnpm "$(command -v pnpm)")
  fi
  start_logged api-server env SPIDERCLAW_LOCAL_COMMANDS=1 GP_HUB_PRODUCT_ROOT="$REPO_ROOT" \
    node "$REPO_ROOT/scripts/offline/api-component-supervisor.mjs" "${_api_control_args[@]}"
elif [ -n "${SOVEREIGN_RUNTIME_ENTRYPOINT:-}" ]; then
  start_logged api-server env SPIDERCLAW_LOCAL_COMMANDS=1 GP_HUB_PRODUCT_ROOT="$REPO_ROOT" node "$SOVEREIGN_RUNTIME_ENTRYPOINT"
else
  start_logged api-server env SPIDERCLAW_LOCAL_COMMANDS=1 GP_HUB_PRODUCT_ROOT="$REPO_ROOT" pnpm --filter @workspace/api-server run dev
fi
API_PID=$!

# Wait for API server to be ready before starting Nucleus field servers.
# Field servers register themselves to the API on startup — the API must
# be accepting connections first or the first heartbeat is silently dropped.
echo "  -> Waiting for API server (up to 20 s)..."
for _ in $(seq 1 20); do
  if curl -sf "http://localhost:${PORT:-8080}/health" >/dev/null 2>&1; then
    echo "  -> API server ready"
    break
  fi
  sleep 1
done

# ── Nucleus Codec field servers ───────────────────────────────────────────────
# Encoder (:7340) and Decoder (:7341) are separate processes that share the
# same GCQ codebook (pre-built by build-codebook.sh) and register CRTA
# receipts with the API server.
_DEFAULT_NUCLEUS_CODEBOOK="$REPO_ROOT/.nucleus/codebook.json"
_NUCLEUS_CODEBOOK="${NUCLEUS_CODEBOOK_PATH:-$_DEFAULT_NUCLEUS_CODEBOOK}"
if [ ! -f "$_NUCLEUS_CODEBOOK" ]; then
  if [ "$_NUCLEUS_CODEBOOK" != "$_DEFAULT_NUCLEUS_CODEBOOK" ] ||
     [ -n "${NUCLEUS_CODEBOOK_APPROVED_DIGEST:-}" ]; then
    echo "ERROR: configured Nucleus codebook is missing: $_NUCLEUS_CODEBOOK" >&2
    exit 1
  fi
  # A new Hub has no approved GCQ codebook. Do not pass a nonexistent path to
  # nucleus-field; its default field mode can start without claiming approval.
  _NUCLEUS_CODEBOOK=""
fi
# The SDK appends /api/nucleus/field/* itself. A trailing /api here would
# address /api/api/nucleus/field/* and reject otherwise valid signed events.
_API_BASE="http://localhost:${PORT:-8080}"
# The encoder forwards to the actual local decoder port by default. Preserve
# an explicitly approved endpoint; never infer receiver admission from config.
_NUCLEUS_DECODER_ENDPOINT="${DECODER_ENDPOINT_URL:-http://127.0.0.1:${NUCLEUS_DECODER_PORT}/decode}"

# The two field processes must never share an identity or sequence state.
# Only the macOS installation path provisions Keychain credentials here;
# without operator enrollment, a created key is not an attested node.
_nucleus_role_env() {
  local role="$1" dir="${NUCLEUS_CREDENTIALS_DIR:-$REPO_ROOT/.nucleus/credentials}/$1"
  if [ "$OS" != Darwin ]; then return 0; fi
  export NUCLEUS_NODE_ID="hub-${role}"
  export NUCLEUS_NODE_LABEL="Guardian Hub ${role}"
  export NUCLEUS_CREDENTIAL_BACKEND=keychain
  export NUCLEUS_ALLOW_FILE_KEY_FALLBACK=false
  export NUCLEUS_ED25519_PRIVATE_KEY_FILE="$dir/private-key.blob"
  export NUCLEUS_CREDENTIAL_STATE_FILE="$dir/credential-state.json"
  export NUCLEUS_OFFLINE_QUEUE_FILE="$dir/offline-queue.enc"
  export NUCLEUS_OFFLINE_QUEUE_KEY_FILE="$dir/offline-queue.key"
  export NUCLEUS_CREDENTIAL_ID
  NUCLEUS_CREDENTIAL_ID="$(node -e 'const s=require(process.argv[1]);if(!s.credentialId)process.exit(1);process.stdout.write(s.credentialId)' "$dir/credential-state.json")"
}

# Retained recovery tools pin _nucleus_role_env's credential setup bytes.
_nucleus_mirror_env() {
  if [ "$OS" = Darwin ] && [ -n "${NUCLEUS_TELEMETRY_MIRROR_ROOT:-}" ]; then
    export NUCLEUS_TELEMETRY_MIRROR_CONFIG="${NUCLEUS_TELEMETRY_MIRROR_ROOT%/}/$1/mirror-config.json"
  fi
}

if [ -f "$_NUCLEUS_CODEBOOK" ]; then
  echo "Starting Nucleus Encoder on http://localhost:${NUCLEUS_ENCODER_PORT} (codebook path configured; runtime load unverified) ..."
else
  echo "Starting Nucleus Encoder on http://localhost:${NUCLEUS_ENCODER_PORT} ..."
  echo "  !! TIP: run 'bash scripts/offline/build-codebook.sh' to generate an optimised codebook"
fi

(
  _nucleus_role_env encoder
  _nucleus_mirror_env encoder
  _nucleus_command=(pnpm --filter @guardian-posse/nucleus-sdk run dev)
  if [ "$PREBUILT_ONLY" = 1 ]; then
    _nucleus_command=(node "$REPO_ROOT/lib/nucleus-sdk/dist/bin/nucleus-field.js")
  fi
  exec node "$LOG_STREAM" "$LOG_DIR/nucleus-encoder.log" -- env \
    PORT="$NUCLEUS_ENCODER_PORT" NUCLEUS_MODE=encoder \
    NUCLEUS_API_URL="$_API_BASE" NUCLEUS_CODEBOOK_PATH="$_NUCLEUS_CODEBOOK" \
    DECODER_ENDPOINT_URL="$_NUCLEUS_DECODER_ENDPOINT" \
    "${_nucleus_command[@]}"
) &
ENCODER_PID=$!

echo "Starting Nucleus Decoder on http://localhost:${NUCLEUS_DECODER_PORT} ..."
(
  _nucleus_role_env decoder
  _nucleus_mirror_env decoder
  _nucleus_command=(pnpm --filter @guardian-posse/nucleus-sdk run dev)
  if [ "$PREBUILT_ONLY" = 1 ]; then
    _nucleus_command=(node "$REPO_ROOT/lib/nucleus-sdk/dist/bin/nucleus-field.js")
  fi
  exec node "$LOG_STREAM" "$LOG_DIR/nucleus-decoder.log" -- env \
    PORT="$NUCLEUS_DECODER_PORT" NUCLEUS_MODE=decoder \
    NUCLEUS_API_URL="$_API_BASE" NUCLEUS_CODEBOOK_PATH="$_NUCLEUS_CODEBOOK" \
    "${_nucleus_command[@]}"
) &
DECODER_PID=$!

# Wait for both field servers (up to 15 s each)
for _fport in "$NUCLEUS_ENCODER_PORT" "$NUCLEUS_DECODER_PORT"; do
  for _ in $(seq 1 15); do
    if curl -sf "http://localhost:${_fport}/health" >/dev/null 2>&1; then break; fi
    sleep 1
  done
done
echo "  -> Nucleus field startup attempted; the readiness receipt below determines health."

# ── Guardian QS frontend ──────────────────────────────────────────────────────
# Port 5000 is reserved by macOS AirPlay Receiver on macOS 12+, causing a
# silent connection failure if the user hasn't disabled that feature.  Use
# 5173 (Vite's own default) which is safe on macOS and Linux.
GUARDIAN_DIST="$REPO_ROOT/artifacts/guardian-qs/dist/public/index.html"
GUARDIAN_BASE_MARKER="$REPO_ROOT/artifacts/guardian-qs/dist/public/.hub-base-path"
_guardian_source_fingerprint() {
  find "$REPO_ROOT/artifacts/guardian-qs/src" \
    "$REPO_ROOT/lib/api-client-react/src" \
    "$REPO_ROOT/artifacts/guardian-qs/package.json" \
    "$REPO_ROOT/artifacts/guardian-qs/vite.config.ts" \
    -type f -exec shasum -a 256 {} + |
    LC_ALL=C sort | shasum -a 256 | awk '{print $1}'
}
GUARDIAN_BUILD_MARKER="/|auth:${GP_AUTH_MODE}|operator:${GP_LOCAL_OPERATOR_ACCESS}|source:$(_guardian_source_fingerprint)"

# Build the production bundle if it doesn't exist yet.  The build only needs
# to run once after install (or after a code update via the GP update checker).
# It is skipped on subsequent starts so the hub comes up in ~1 second instead
# of waiting 30–60 s for Vite to JIT-compile everything.
if [ ! -f "$GUARDIAN_DIST" ] || [ "$(cat "$GUARDIAN_BASE_MARKER" 2>/dev/null)" != "$GUARDIAN_BUILD_MARKER" ]; then
  if [ "$PREBUILT_ONLY" = 1 ]; then
    echo "ERROR: Guardian QS prebuilt source/auth marker is missing or stale; no build attempted." >&2
    exit 20
  fi
  echo "Building Guardian QS (first run — this takes ~30 s)..."
  BASE_PATH="/" \
  VITE_CLERK_PUBLISHABLE_KEY="${VITE_CLERK_PUBLISHABLE_KEY:-}" \
    pnpm --filter @workspace/guardian-qs run build
   GUARDIAN_BUILD_MARKER="/|auth:${GP_AUTH_MODE}|operator:${GP_LOCAL_OPERATOR_ACCESS}|source:$(_guardian_source_fingerprint)"
  printf '%s\n' "$GUARDIAN_BUILD_MARKER" > "$GUARDIAN_BASE_MARKER"
  echo "  -> Guardian QS build complete"
fi

echo "Starting Guardian QS on http://localhost:${GUARDIAN_PORT} (opens automatically) ..."
# Use `vite preview` (serves the pre-built static files) instead of `vite dev`
# so the hub runs a production bundle — faster startup, no JIT overhead, and
# no Vite development-server artefacts in the browser console.
if [ "$PREBUILT_ONLY" = 1 ]; then
  start_logged guardian-qs node "$REPO_ROOT/scripts/offline/hub-built-web.mjs" \
    --root "$REPO_ROOT/artifacts/guardian-qs/dist/public" --base / \
    --port "$GUARDIAN_PORT" --api-port "${PORT:-8080}"
else
  start_logged guardian-qs env HUB_API_PORT="${PORT:-8080}" PORT="$GUARDIAN_PORT" \
    pnpm --filter @workspace/guardian-qs run serve --host 127.0.0.1 --strictPort
fi
WEB_PID=$!

# ── Sibling artifacts (hub mode — all apps on their own ports) ────────────────
# Each artifact is built once (cached after first run) and served via
# `vite preview`.  Port assignments must match artifacts/guardian-qs/src/lib/hubUrl.ts
# so that cross-app links in GlobalNav resolve correctly on the offline hub.
#
#  PORT   ARTIFACT                  BROWSER PATH
#  5174   forward-plan-engine       /forward-plan-engine/
#  5176   guardianposse-grid             /guardianposse-grid/
#  5177   guardian-crm              /guardian-crm/
#  5178   verified-legal-ai         /verified-legal-ai/
#  5179   ai-governance-evidence    /ai-governance-evidence/
#  5180   kojie-tools               /kojie-tools/
#  5181   kojie-talent-scout        /talent-scout/
#  5182   sovereign-wl-composer     /sovereign-wl-composer/
#  5183   lsoa-desktop-agent        /lsoa-desktop-agent/
#  5184   autospec                  /autospec/
#
# Set CORE_ONLY=1 to skip these (e.g. on a resource-constrained Pi):
#   CORE_ONLY=1 bash scripts/offline/start.sh

SIBLING_PIDS=()
_SIBLING_COUNT=0

if [[ "${CORE_ONLY:-0}" != "1" ]]; then
  # Each entry: "pkg-name:port:base-path"
  SIBLING_CONFIG=(
    "forward-plan-engine:5174:/forward-plan-engine/"
    "guardianposse-grid:5176:/guardianposse-grid/"
    "guardian-crm:5177:/guardian-crm/"
    "verified-legal-ai:5178:/verified-legal-ai/"
    "ai-governance-evidence:5179:/ai-governance-evidence/"
    "kojie-tools:5180:/kojie-tools/"
    "kojie-talent-scout:5181:/talent-scout/"
    "sovereign-wl-composer:5182:/sovereign-wl-composer/"
    "lsoa-desktop-agent:5183:/lsoa-desktop-agent/"
    "autospec:5184:/autospec/"
  )

  # A cached Vite dist must not hide updated local Pi Fleet code after a Hub
  # package update. Hash the build inputs, not only the base path/port.
  _app_source_fingerprint() {
    local grid_root="$REPO_ROOT/artifacts/$1"
    local source_paths=("$grid_root/src" "$grid_root/index.html" "$grid_root/vite.config.ts" "$grid_root/package.json" "$REPO_ROOT/lib/api-client-react/src")
    [ ! -d "$grid_root/public" ] || source_paths+=("$grid_root/public")
    find "${source_paths[@]}" \
      -type f -exec shasum -a 256 {} + |
      LC_ALL=C sort | shasum -a 256 | awk '{print $1}'
  }

  for _entry in "${SIBLING_CONFIG[@]}"; do
    _app="${_entry%%:*}"
    _rest="${_entry#*:}"
    _port="${_rest%%:*}"
    _base="${_rest#*:}"
    _pkg="@workspace/${_app}"
    _dist="${REPO_ROOT}/artifacts/${_app}/dist/public/index.html"
    _base_marker="${REPO_ROOT}/artifacts/${_app}/dist/public/.hub-base-path"
    _auth_config_fingerprint="$(printf '%s\n' "${VITE_CLERK_PUBLISHABLE_KEY:-}" "${VITE_CLERK_PROXY_URL:-}" | shasum -a 256 | awk '{print $1}')"
    _build_marker="${_base}|auth:${GP_AUTH_MODE}|operator:${GP_LOCAL_OPERATOR_ACCESS}|config:${_auth_config_fingerprint}|guardian-gui:${GUARDIAN_PORT}:/|source:$(_app_source_fingerprint "$_app")"
    if [ "$_app" = "guardianposse-grid" ]; then
      _build_marker="${_base}|local-platform-auth|operator:${GP_LOCAL_OPERATOR_ACCESS}|api-port:${PORT:-8080}|source:$(_app_source_fingerprint "$_app")"
    fi

    if [ ! -f "$_dist" ] || [ "$(cat "$_base_marker" 2>/dev/null)" != "$_build_marker" ]; then
      if [ "$PREBUILT_ONLY" = 1 ]; then
        echo "ERROR: prebuilt ${_app} source/auth marker is missing or stale; no build attempted." >&2
        exit 20
      fi
      echo "Building ${_app} for hub (first run — this may take ~30 s)..."
      if [ "$_app" = "guardianposse-grid" ]; then
        BASE_PATH="${_base}" \
        PORT="${_port}" \
        VITE_LOCAL_HUB_API_PORT="${PORT:-8080}" \
        VITE_GP_AUTH_MODE="$GP_AUTH_MODE" \
        VITE_GP_LOCAL_OPERATOR_ACCESS="$GP_LOCAL_OPERATOR_ACCESS" \
        VITE_CLERK_PUBLISHABLE_KEY="" \
          pnpm --filter "${_pkg}" run build
      else
        BASE_PATH="${_base}" \
        PORT="${_port}" \
        VITE_GP_GUARDIAN_PORT="${GUARDIAN_PORT}" \
        VITE_GP_GUARDIAN_BASE_PATH="/" \
        VITE_GP_AUTH_MODE="$GP_AUTH_MODE" \
        VITE_CLERK_PUBLISHABLE_KEY="${VITE_CLERK_PUBLISHABLE_KEY:-}" \
          pnpm --filter "${_pkg}" run build
      fi
      # Export generators can update tracked inputs during a build. Record the
      # resulting fingerprint to avoid rebuilding unchanged sources on every boot.
      if [ "$_app" = "guardianposse-grid" ]; then
        _build_marker="${_base}|local-platform-auth|operator:${GP_LOCAL_OPERATOR_ACCESS}|api-port:${PORT:-8080}|source:$(_app_source_fingerprint "$_app")"
      else
        _build_marker="${_base}|auth:${GP_AUTH_MODE}|operator:${GP_LOCAL_OPERATOR_ACCESS}|config:${_auth_config_fingerprint}|guardian-gui:${GUARDIAN_PORT}:/|source:$(_app_source_fingerprint "$_app")"
      fi
      printf '%s\n' "$_build_marker" > "$_base_marker"
      echo "  -> ${_app} build complete"
    fi

    if [ "$_app" = "guardianposse-grid" ]; then
      if ! bash "$REPO_ROOT/scripts/offline/publish-hub-lan-config.sh" "$REPO_ROOT" "${PORT:-8080}"; then
        echo "  !! guardianposse-grid LAN enrollment URL unavailable; verify hub-info.env and the active API port"
      fi
    fi

    echo "Starting ${_app} on http://localhost:${_port}${_base} ..."
    # Vite loads this config again for `preview`; a build-time BASE_PATH alone
    # does not carry over to the serving process.
    if [ "$PREBUILT_ONLY" = 1 ]; then
      start_logged "${_app}" node "$REPO_ROOT/scripts/offline/hub-built-web.mjs" \
        --root "$REPO_ROOT/artifacts/${_app}/dist/public" --base "$_base" \
        --port "$_port" --api-port "${PORT:-8080}"
    else
      start_logged "${_app}" env HUB_API_PORT="${PORT:-8080}" BASE_PATH="${_base}" PORT="${_port}" \
        pnpm --filter "${_pkg}" run serve --host 127.0.0.1 --strictPort
    fi
    SIBLING_PIDS+=($!)
    _SIBLING_COUNT=$((_SIBLING_COUNT + 1))
  done
else
  echo "(CORE_ONLY=1: sibling applications are not started; Apps links remain local and will be unavailable unless separately running)"
fi

# ── Common installation readiness gate + receipt ──────────────────────────────
# Exit codes are stable for offline acceptance automation:
#   0  receipt READY and services continue running
#   20 one or more required readiness checks failed
#   21 receipt could not be written or verified
_poll_url() {
  local url="$1" attempts="${2:-30}"
  local attempt
  for attempt in $(seq 1 "$attempts"); do
    curl -sf --connect-timeout 2 --max-time 3 "$url" >/dev/null 2>&1 && return 0
    sleep 1
  done
  return 1
}

echo "Running bounded installation readiness gate..."
_api_ready=false
_encoder_ready=false
_decoder_ready=false
_ollama_ready=false
_model_ready=false
_gov_ready=false
_audit_ready=false
_web_ready=false
_web_api_ready=false
_postgres_ready=false

_pg_isready && _postgres_ready=true
_poll_url "http://localhost:${PORT:-8080}/health" 30 && _api_ready=true
_poll_url "http://localhost:${NUCLEUS_ENCODER_PORT}/health" 20 && _encoder_ready=true
_poll_url "http://localhost:${NUCLEUS_DECODER_PORT}/health" 20 && _decoder_ready=true
_poll_url "http://localhost:11434/api/version" 20 && _ollama_ready=true
_ready_model="${AI_LOCAL_MODEL:-${OFFLINE_MODEL:-llama3.2:3b}}"
if ollama list 2>/dev/null |
  awk -v model="$_ready_model" 'NR > 1 && ($1 == model || $1 == model ":latest") { found=1 } END { exit !found }'; then
  _model_ready=true
fi
# This availability probe does not prove Pi installation, standalone SpiderClaw activation, or defense-case enforcement.
if curl -sf --connect-timeout 2 --max-time 3 \
  "http://localhost:${PORT:-8080}/api/spiderclaw/field/status" 2>/dev/null |
  node "$REPO_ROOT/scripts/offline/check-spiderclaw-field-status.mjs" --ready; then
  _gov_ready=true
fi
if curl -sf --connect-timeout 2 --max-time 3 \
  "http://localhost:${PORT:-8080}/api/log-agg/install-readiness" 2>/dev/null |
  node -e 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{try{const r=JSON.parse(s);process.exit(r.ok&&r.checks?.eventStore&&r.checks?.writeOnceArchive?0:1)}catch{process.exit(1)}})'; then
  _audit_ready=true
fi

_poll_url "http://localhost:${GUARDIAN_PORT}" 30 && _web_ready=true
if [ "$_web_ready" = true ]; then
  # A page can load while Vite proxies /api to the wrong local service.
  # Require a Hub-specific response through the same origin the browser uses.
  for _ in $(seq 1 10); do
    if curl -sf --connect-timeout 2 --max-time 3 \
      "http://localhost:${GUARDIAN_PORT}/api/spiderclaw/field/status" 2>/dev/null |
      node "$REPO_ROOT/scripts/offline/check-spiderclaw-field-status.mjs" --shape; then
      _web_api_ready=true
      break
    fi
    sleep 1
  done
fi
if [[ "${CORE_ONLY:-0}" != "1" ]] && [ "$_web_ready" = true ]; then
  for _entry in "${SIBLING_CONFIG[@]}"; do
    _rest="${_entry#*:}"
    _port="${_rest%%:*}"
    _base="${_rest#*:}"
    if ! _poll_url "http://localhost:${_port}${_base}" 20; then
      _web_ready=false
      break
    fi
  done
fi

_receipt_path="${GP_INSTALLATION_RECEIPT_PATH:-$REPO_ROOT/.guardian-posse/installation-readiness.json}"
_receipt_config="$(mktemp "${TMPDIR:-/tmp}/gp-offline-start-receipt.XXXXXX.json")"
_release_version="$(git -C "$REPO_ROOT" describe --tags --always 2>/dev/null || echo "source-tree")"
_bundle_digest="$(node -e 'const fs=require("fs"),c=require("crypto");process.stdout.write(c.createHash("sha256").update(fs.readFileSync(process.argv[1])).digest("hex"))' "$REPO_ROOT/pnpm-lock.yaml")"
_platform_name="$(printf '%s' "$OS" | tr '[:upper:]' '[:lower:]')"
_pnpm_required=true
_pnpm_present=true
_pnpm_version="not-used-prebuilt-profile"
if [ "$PREBUILT_ONLY" = 1 ]; then
  _pnpm_required=false
  _pnpm_present=false
  if command -v pnpm >/dev/null 2>&1; then _pnpm_present=true; fi
else
  _pnpm_version="$(pnpm -v)"
fi
cat > "$_receipt_config" <<EOF
{
  "installer":"offline-runtime-${_platform_name}",
  "runId":"${SOVEREIGN_RUN_ID:-unmanaged}",
  "runtimeReleaseId":"${SOVEREIGN_RELEASE_ID:-unmanaged}",
  "releaseVersion":"${_release_version}",
  "bundleDigest":"sha256:${_bundle_digest}",
  "targetArchitecture":"${_platform_name}/$(uname -m)",
  "componentVersions":{
    "api":"${_release_version}",
    "node":"$(node -v)",
    "pnpm":"${_pnpm_version}",
    "postgresql":"$(psql --version 2>/dev/null | head -1)",
    "nucleus":"$(node -e 'try{process.stdout.write(require(process.argv[1]).version)}catch{process.stdout.write("unknown")}' "$REPO_ROOT/lib/nucleus-sdk/package.json")",
    "ollama":"$(ollama --version 2>/dev/null | head -1)",
    "model":"${_ready_model}"
  },
  "dependencies":[
    {"name":"node","required":true,"present":true,"version":"$(node -v)"},
    {"name":"pnpm","required":${_pnpm_required},"present":${_pnpm_present},"version":"${_pnpm_version}"},
    {"name":"postgresql","required":true,"present":${_postgres_ready},"version":"$(psql --version 2>/dev/null | head -1)"},
    {"name":"ollama","required":true,"present":${_ollama_ready},"version":"$(ollama --version 2>/dev/null | head -1)"}
  ],
  "readiness":{
    "api":{"required":true,"ready":${_api_ready},"detail":"API health endpoint.","endpoint":"http://localhost:${PORT:-8080}/health"},
    "postgresql":{"required":true,"ready":${_postgres_ready},"detail":"Configured PostgreSQL transport accepted connections."},
    "nucleusEncoder":{"required":true,"ready":${_encoder_ready},"detail":"Nucleus encoder health endpoint.","endpoint":"http://localhost:${NUCLEUS_ENCODER_PORT}/health"},
    "nucleusDecoder":{"required":true,"ready":${_decoder_ready},"detail":"Nucleus decoder health endpoint.","endpoint":"http://localhost:${NUCLEUS_DECODER_PORT}/health"},
    "ollama":{"required":true,"ready":${_ollama_ready},"detail":"Ollama version endpoint.","endpoint":"http://localhost:11434/api/version"},
    "model":{"required":true,"ready":${_model_ready},"detail":"Configured local model is listed by Ollama."},
    "govRnd":{"required":true,"ready":${_gov_ready},"detail":"SpiderClaw field-status route returned JSON; this does not prove Pi installation, standalone SpiderClaw activation, or defense-case enforcement."},
    "auditStorage":{"required":true,"ready":${_audit_ready},"detail":"Governance event store and write-once archive are initialized."},
    "webSurfaces":{"required":true,"ready":${_web_ready},"detail":"Guardian QS and all required local web surfaces responded."},
    "guardianApiProxy":{"required":true,"ready":${_web_api_ready},"detail":"Guardian QS same-origin API proxy returned a Hub field-status JSON response; this does not prove standalone SpiderClaw activation or enforcement."}
  }
}
EOF
if ! node "$REPO_ROOT/scripts/offline/installation-receipt.mjs" write \
  --config "$_receipt_config" --output "$_receipt_path" >/dev/null; then
  rm -f "$_receipt_config"
  echo "ERROR: installation receipt could not be written: $_receipt_path" >&2
  exit 21
fi
rm -f "$_receipt_config"

set +e
node "$REPO_ROOT/scripts/offline/verify-installation-receipt.mjs" verify \
  --file "$_receipt_path" --expected-architecture "${_platform_name}/$(uname -m)" >/dev/null
_receipt_verify_rc=$?
set -e
if [ "$_receipt_verify_rc" -eq 1 ]; then
  echo "ERROR: installation receipt verification failed: $_receipt_path" >&2
  exit 21
fi

_installation_not_ready=0
if [ "$_api_ready" != true ] || [ "$_postgres_ready" != true ] ||
   [ "$_encoder_ready" != true ] || [ "$_decoder_ready" != true ] ||
   [ "$_ollama_ready" != true ] || [ "$_model_ready" != true ] ||
   [ "$_gov_ready" != true ] || [ "$_audit_ready" != true ] ||
    [ "$_web_ready" != true ] || [ "$_web_api_ready" != true ]; then
  _installation_not_ready=1
  echo "ERROR: installation is NOT_READY; see $_receipt_path" >&2
  node -e 'const r=require(process.argv[1]);for(const [name,c] of Object.entries(r.readiness||{}))if(c.required&&!c.ready)console.error("  FAILED:",name,c.detail||"");for(const d of r.dependencies||[])if(d.required&&!d.present)console.error("  MISSING:",d.name)' "$_receipt_path"
  if [ "$KEEP_RUNNING_NOT_READY" != "1" ]; then
    exit 20
  fi
  echo "  -> NOT_READY receipt retained; keeping services running for diagnosis (supervised mode)"
else
  echo "  -> READY receipt verified: $_receipt_path"
fi
if [ "$NO_OPEN" != "1" ]; then
  if command -v open >/dev/null 2>&1; then
    if [ -f "$HOME/.guardian-posse/hub-owner/owner-pin.json" ]; then
      node "$REPO_ROOT/scripts/offline/mac-owner-access.mjs" open \
        --api-url "http://localhost:${PORT}/api" \
        --ui-url "http://localhost:${GUARDIAN_PORT}/" ||
        echo "  -> Owner unlock NOT_READY. Reopen with the enrolled Mac user; no guest downgrade or account reset."
    else
      open "http://localhost:${GUARDIAN_PORT}" >/dev/null 2>&1 || true
    fi
  elif command -v xdg-open >/dev/null 2>&1; then
    xdg-open "http://localhost:${GUARDIAN_PORT}" >/dev/null 2>&1 || true
  fi
fi

# ── GP White Label Update Checker (FAM-WUP) ──────────────────────────────────
# Runs silently in the background. Polls the hub every 15 min (configurable via
# UPDATE_CHECK_INTERVAL env var). Set AUTO_UPDATE=false in .env.offline to
# disable automatic applies (manual confirm path — not yet implemented).
_WUP_SCRIPT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/update-checker.sh"
if [[ "$_installation_not_ready" != "1" && -f "$_WUP_SCRIPT" && "${DISABLE_AUTO_UPDATE:-0}" != "1" && "${SOVEREIGN_RUNTIME_LANE:-0}" != "1" ]]; then
  echo "Starting GP Update Checker (polls hub every ${UPDATE_CHECK_INTERVAL:-900}s)..."
  bash "$_WUP_SCRIPT" >/dev/null &
  UPDATE_CHECKER_PID=$!
  echo "  -> Update checker running (PID $UPDATE_CHECKER_PID)"
else
  UPDATE_CHECKER_PID=""
fi

_TOTAL_SERVICES=$((5 + _SIBLING_COUNT))
echo
echo "Offline edition is running (${_TOTAL_SERVICES} services). Press Ctrl+C to stop."
echo "  API server:             http://localhost:${PORT:-8080}"
echo "  Nucleus Encoder:        http://localhost:${NUCLEUS_ENCODER_PORT}  (POST /encode, GET /health)"
echo "  Nucleus Decoder:        http://localhost:${NUCLEUS_DECODER_PORT}  (POST /decode, GET /health)"
echo "  Guardian QS:            http://localhost:${GUARDIAN_PORT}"
_receipt_composer_mode="composer-unavailable"
if [[ "${CORE_ONLY:-0}" != "1" ]]; then
  _receipt_composer_mode="composer-started"
fi
node "$REPO_ROOT/scripts/offline/receipt-gui-links.mjs" "$GUARDIAN_PORT" "/" "$_receipt_composer_mode"
if [[ "${CORE_ONLY:-0}" != "1" ]]; then
  echo "  Forward Plan Engine:    http://localhost:5174/forward-plan-engine/"
  echo "  PCM^RTOS Grid:          http://localhost:5176/guardianposse-grid/"
  echo "  Guardian CRM:           http://localhost:5177/guardian-crm/"
  echo "  Verified Legal AI:      http://localhost:5178/verified-legal-ai/"
  echo "  AI Governance Evidence: http://localhost:5179/ai-governance-evidence/"
  echo "  Kojie Nuclear Tools:    http://localhost:5180/kojie-tools/"
  echo "  Kojie Talent Scout:     http://localhost:5181/talent-scout/"
  echo "  Sovereign WL Composer:  http://localhost:5182/sovereign-wl-composer/"
  echo "  LSOA Product Page:      http://localhost:5183/lsoa-desktop-agent/"
  echo "  AutoSpec:               http://localhost:5184/autospec/"
fi
echo "  Update Checker:         background (see $LOG_DIR/update-checker.log)"
# Consolidated checks are observations, not permission to take a running Hub down.
# Keep one private, immutable report per startup; NOT_READY remains explicit.
if [ -f "$REPO_ROOT/scripts/offline/hub-workflow.mjs" ]; then
  _WF_DIR="$REPO_ROOT/.nucleus/qualification"
  _WF_REPORT="$_WF_DIR/startup-$(date +%Y%m%dT%H%M%S)-$$.json"
  if mkdir -p -m 700 "$_WF_DIR"; then
    _WF_STATUS=0
    node "$REPO_ROOT/scripts/offline/hub-workflow.mjs" verify \
      --root "$REPO_ROOT" --profile mac-hub \
      --api-url "http://127.0.0.1:${PORT:-8080}/api" --json \
      --report "$_WF_REPORT" >/dev/null || _WF_STATUS=$?
    if [ "$_WF_STATUS" -eq 0 ]; then
      echo "  Consolidated operational checks completed; production acceptance is separate."
    else
      echo "  Consolidated verification: NOT_READY (exit $_WF_STATUS). Existing services remain running."
    fi
    if [ -f "$_WF_REPORT" ]; then
      echo "  Verification report: $_WF_REPORT"
    else
      echo "  Report unavailable; review the fixed diagnostic code above. No readiness is inferred."
    fi
  else
    echo "  Consolidated verification: NOT_READY; private report directory unavailable."
  fi
fi

_SERVICE_PIDS=("$API_PID" "$ENCODER_PID" "$DECODER_PID" "$WEB_PID")
if [[ "$_SIBLING_COUNT" -gt 0 ]]; then
  _SERVICE_PIDS+=("${SIBLING_PIDS[@]}")
fi
if [[ -n "${UPDATE_CHECKER_PID:-}" ]]; then
  _SERVICE_PIDS+=("$UPDATE_CHECKER_PID")
fi
node "$_HUB_LIFECYCLE" end-start --root "$REPO_ROOT" --pid "$$" --token "$_HUB_START_TOKEN"
_HUB_START_TOKEN=""
wait "${_SERVICE_PIDS[@]}"

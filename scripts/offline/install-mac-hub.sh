#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════════
#  Guardian Posse™ Mac Hub Installer
#  FAM-PCT · FAM-ARC · Nucleus PCM · SpiderClaw Pi Mesh
#
#  Configures a macOS machine as the Pi mesh hub — the edge device that up to
#  16 Raspberry Pi nodes register with, ship telemetry to, and receive ARCS
#  certifications from.
#
#  Optimised for Apple Silicon (M-series) with 16 GB+ unified memory.
#  Re-runs preserve the model and provider in .env.offline. A first install uses
#  Ollama's published llama3.2:3b tag; pass --model <tag> to select another tag.
#
#  Usage:
#    bash scripts/offline/install-mac-hub.sh
#    bash scripts/offline/install-mac-hub.sh [OPTIONS]
#
#  Options:
#    --port <n>          Explicit API port; fresh installs auto-select 18800–18831
#    --full-platforms    Serve every Hub web platform; overrides CORE_ONLY=1
#    --model <tag>       Exact Ollama model tag (default: llama3.2:3b)
#    --model large       Shorthand → llama3.1:70b  (requires 48 GB+ VRAM)
#    --hub-ip <ip>       Override the auto-detected local IP that Pi nodes
#                        should use to reach this hub (useful on multi-NIC Macs)
#    --network-interface <name>  Advertise the DHCP address on this interface
#    --network-subnet <cidr>     Advertise the local address in this subnet
#    --advertise-host <name>     Stable LAN hostname Pis should use (mDNS/DNS)
#    --skip-model        Skip model pull (if already pulled outside this script)
#    --strict-offline    Require local prerequisites and install dependencies
#                        from the local pnpm store without network access
#    --with-isabelle     Require pre-staged Isabelle2024 kernel + SMT verification;
#                        failure stops acceptance; never downloads the toolchain
#    --update-url        Re-detect DATABASE_URL and update .env.offline, then exit
#    --repair            Alias for --update-url
#    --remove-autostart  Remove the hub launchd service and exit
#    --tray-autostart    Opt in to Electron login startup (default: manual)
#    --migrate-from <root>  Safely migrate live state from an old full checkout
#    --backup-restore-confirmed
#                        Required migration operator attestation: an approved,
#                        consistent external PostgreSQL backup was restored
#                        in isolation (the installer does not verify or copy it)
#    --expected-source-commit <sha>
#                        Exact Git commit required at the fresh destination;
#                        old source HEAD is separately recorded and verified
#    --production-baseline
#                        Require a clean exact source pin before host changes;
#                        require all Hub platforms (overrides CORE_ONLY=1);
#                        collect read-only baseline evidence (not mission authority)
#    --all-in-one        Production baseline plus supervised AC sleep assertions
#                        and required read-only Mac security observations.
#                        Pis are optional; this does not authorize scans/changes.
#
#  What this script does (safe to re-run — every step is idempotent):
#    1.  macOS + automatic Homebrew provisioning (online only)
#    2.  Select/provision Node.js 22+ and user-scoped pnpm 10.26.1
#    3.  PostgreSQL via Homebrew
#    4.  Ollama via Homebrew — model sized for Apple Silicon unified memory
#    5.  .env.offline — hub additions: HOST=0.0.0.0, NODE_ROLE=hub, Nucleus URLs
#    6.  pnpm install + database schema push
#    7.  Hub LaunchAgent (com.guardianposse.hub) — starts after user sign-in
#    8.  Local network IP detection → hub-info.env + Pi connection commands
#
#  After install: double-click scripts/offline/start.command, or
#                   bash scripts/offline/start.sh
# ═══════════════════════════════════════════════════════════════════════════════

set -euo pipefail
export PATH="${PATH:-}:/usr/bin:/bin:/usr/sbin:/sbin"
_SCRIPT_DIR_INIT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
[ -f "$_SCRIPT_DIR_INIT/lib/ensure-node22-path.sh" ] && source "$_SCRIPT_DIR_INIT/lib/ensure-node22-path.sh"

# ── Argument parsing ──────────────────────────────────────────────────────────
PORT_OVERRIDE=""
MODEL_OVERRIDE=""
HUB_IP_OVERRIDE=""
NETWORK_INTERFACE=""
NETWORK_SUBNET=""
ADVERTISE_HOST=""
SKIP_MODEL=0
WITH_ISABELLE=0
UPDATE_URL_ONLY=0
REMOVE_AUTOSTART=0
MIGRATE_FROM=""
BACKUP_RESTORE_CONFIRMED=0
EXPECTED_SOURCE_COMMIT=""
PRODUCTION_BASELINE=0
ALL_IN_ONE=0
MIGRATION_APPLIED=0
STRICT_OFFLINE="${GP_STRICT_OFFLINE:-0}"
FULL_PLATFORMS=0
TRAY_AUTOSTART=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --port)       [[ $# -ge 2 && -n "${2:-}" ]] || { echo "ERROR: --port requires a non-empty value" >&2; exit 1; }
                  PORT_OVERRIDE="$2"; shift 2 ;;
    --port=*)     PORT_OVERRIDE="${1#*=}"; [[ -n "$PORT_OVERRIDE" ]] || { echo "ERROR: --port requires a non-empty value" >&2; exit 1; }; shift ;;
    --model)      [[ $# -ge 2 && -n "${2:-}" ]] || { echo "ERROR: --model requires a non-empty value" >&2; exit 1; }
                  MODEL_OVERRIDE="$2"; shift 2 ;;
    --model=*)    MODEL_OVERRIDE="${1#*=}"; [[ -n "$MODEL_OVERRIDE" ]] || { echo "ERROR: --model requires a non-empty value" >&2; exit 1; }; shift ;;
    --hub-ip)     [[ $# -ge 2 ]] || { echo "ERROR: --hub-ip requires a value" >&2; exit 1; }
                  HUB_IP_OVERRIDE="$2"; shift 2 ;;
    --hub-ip=*)   HUB_IP_OVERRIDE="${1#*=}"; shift ;;
    --network-interface) [[ $# -ge 2 ]] || { echo "ERROR: --network-interface requires a value" >&2; exit 1; }
                  NETWORK_INTERFACE="$2"; shift 2 ;;
    --network-interface=*) NETWORK_INTERFACE="${1#*=}"; shift ;;
    --network-subnet) [[ $# -ge 2 ]] || { echo "ERROR: --network-subnet requires a value" >&2; exit 1; }
                  NETWORK_SUBNET="$2"; shift 2 ;;
    --network-subnet=*) NETWORK_SUBNET="${1#*=}"; shift ;;
    --advertise-host) [[ $# -ge 2 ]] || { echo "ERROR: --advertise-host requires a value" >&2; exit 1; }
                  ADVERTISE_HOST="$2"; shift 2 ;;
    --advertise-host=*) ADVERTISE_HOST="${1#*=}"; shift ;;
    --skip-model)        SKIP_MODEL=1; shift ;;
    --strict-offline)    STRICT_OFFLINE=1; shift ;;
    --full-platforms)    FULL_PLATFORMS=1; shift ;;
    --with-isabelle)     WITH_ISABELLE=1; shift ;;
    --update-url|--repair) UPDATE_URL_ONLY=1; shift ;;
    --remove-autostart)  REMOVE_AUTOSTART=1; shift ;;
    --tray-autostart)    TRAY_AUTOSTART=1; shift ;;
    --migrate-from) [[ $# -ge 2 && -n "${2:-}" ]] || { echo "ERROR: --migrate-from requires a source checkout path" >&2; exit 1; }
                       MIGRATE_FROM="$2"; shift 2 ;;
    --migrate-from=*) MIGRATE_FROM="${1#*=}"; [[ -n "$MIGRATE_FROM" ]] || { echo "ERROR: --migrate-from requires a source checkout path" >&2; exit 1; }; shift ;;
    --backup-restore-confirmed) BACKUP_RESTORE_CONFIRMED=1; shift ;;
    --production-baseline) PRODUCTION_BASELINE=1; shift ;;
    --all-in-one) ALL_IN_ONE=1; PRODUCTION_BASELINE=1; shift ;;
    --expected-source-commit) [[ $# -ge 2 && -n "${2:-}" ]] || { echo "ERROR: --expected-source-commit requires an exact Git commit" >&2; exit 1; }
                              EXPECTED_SOURCE_COMMIT="$2"; shift 2 ;;
    --expected-source-commit=*) EXPECTED_SOURCE_COMMIT="${1#*=}"; [[ -n "$EXPECTED_SOURCE_COMMIT" ]] || { echo "ERROR: --expected-source-commit requires an exact Git commit" >&2; exit 1; }; shift ;;
    -h|--help)
      sed -n '2,/^[^#]/p' "${BASH_SOURCE[0]}" | sed 's/^# \?//'
      exit 0 ;;
    *)
      echo "ERROR: unknown option '$1'" >&2
      echo "Run with --help to see available options." >&2
      exit 1 ;;
  esac
done

if [ -n "$MIGRATE_FROM" ]; then
  [ "$BACKUP_RESTORE_CONFIRMED" = 1 ] ||
    { echo "ERROR: --migrate-from requires --backup-restore-confirmed (operator attestation; not independent proof)." >&2; exit 1; }
  [[ "$EXPECTED_SOURCE_COMMIT" =~ ^([0-9A-Fa-f]{40}|[0-9A-Fa-f]{64})$ ]] ||
    { echo "ERROR: --migrate-from requires --expected-source-commit with the exact 40-64 digit Git commit." >&2; exit 1; }
  [ "$UPDATE_URL_ONLY" = 0 ] && [ "$REMOVE_AUTOSTART" = 0 ] ||
    { echo "ERROR: --migrate-from cannot be combined with --update-url/--repair or --remove-autostart." >&2; exit 1; }
else
  [ "$BACKUP_RESTORE_CONFIRMED" = 0 ] ||
    { echo "ERROR: --backup-restore-confirmed requires --migrate-from." >&2; exit 1; }
fi
if [ "$PRODUCTION_BASELINE" = 1 ]; then
  [ -n "$EXPECTED_SOURCE_COMMIT" ] && [ "$UPDATE_URL_ONLY" = 0 ] && [ "$REMOVE_AUTOSTART" = 0 ] ||
    { echo "ERROR: --production-baseline requires --expected-source-commit and cannot repair/remove services." >&2; exit 1; }
  FULL_PLATFORMS=1
  # The critical production profile must never silently select source-only proof.
  WITH_ISABELLE=1
fi

if [ "$STRICT_OFFLINE" = 1 ]; then
  # Homebrew service commands are retained for native host integration, but
  # Homebrew must not auto-update/report analytics, and Corepack must not
  # download a missing pnpm release behind a shim.
  export HOMEBREW_NO_AUTO_UPDATE=1
  export HOMEBREW_NO_ANALYTICS=1
  export COREPACK_ENABLE_NETWORK=0
fi

# ── Paths ─────────────────────────────────────────────────────────────────────
REPO_ROOT="$(cd -P "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd -P)"
for _required_source_file in package.json scripts/offline/start.sh scripts/offline/hub-lifecycle.mjs scripts/offline/lifecycle/control.mjs scripts/offline/lifecycle/processes.mjs scripts/offline/lifecycle/listeners.mjs scripts/offline/workflow/config.mjs scripts/offline/stop.sh scripts/offline/uninstall.sh scripts/offline/check-full-hub-links.mjs scripts/offline/lib/mac-prerequisites.sh scripts/offline/lib/hub-platform-sources.sh lib/nucleus-sdk/package.json; do
  [ -f "$REPO_ROOT/$_required_source_file" ] || {
    echo "ERROR: incomplete Mac Hub source checkout; required file missing: $_required_source_file. A downloaded installer alone is not an installation package." >&2
    exit 1
  }
done
if [ -n "$EXPECTED_SOURCE_COMMIT" ]; then
  _source_pin_result="$(bash "$REPO_ROOT/scripts/offline/verify-mac-hub-source-pin.sh" "$REPO_ROOT" "$EXPECTED_SOURCE_COMMIT")" ||
    { echo "ERROR: source provenance failed before host changes." >&2; exit 1; }
  EXPECTED_SOURCE_COMMIT="${_source_pin_result#SOURCE_PIN_VERIFIED }"
  echo "$_source_pin_result"
fi
source "$REPO_ROOT/scripts/offline/lib/hub-platform-sources.sh"
SOURCE_CANDIDATE_BUILD=0
if [ -e "$REPO_ROOT/source-manifest.json" ] || [ -L "$REPO_ROOT/source-manifest.json" ]; then
  [ -f "$REPO_ROOT/scripts/offline/production-repository/verify-source.mjs" ] || {
    echo "ERROR: source candidate is missing its inventory verifier; no installation performed." >&2
    exit 1
  }
  if ! command -v node >/dev/null 2>&1; then
    [ "$(uname -s)" = Darwin ] || {
      echo "ERROR: source verification requires Node; no Hub installation performed." >&2
      exit 1
    }
    gp_hub_require_platform_sources "$REPO_ROOT" || exit 1
    echo "Provisioning the verification runtime before inventory checks; no Hub keys/schema/services will be created."
    source "$REPO_ROOT/scripts/offline/lib/mac-prerequisites.sh"
    gp_mac_bootstrap_toolchain "$STRICT_OFFLINE" "$UPDATE_URL_ONLY" || exit 1
  fi
  node "$REPO_ROOT/scripts/offline/production-repository/verify-source.mjs" "$REPO_ROOT" || {
    echo "ERROR: source candidate inventory failed; no installation performed." >&2
    exit 1
  }
  SOURCE_CANDIDATE_BUILD=1
  echo "Reviewed source candidate: source compilation only, not signed release-media or native acceptance."
fi
export NPM_CONFIG_IGNORE_PNPMFILE=true
if [ "$FULL_PLATFORMS" = 1 ]; then
  gp_hub_require_platform_sources "$REPO_ROOT" || exit 1
fi
if [ -n "$MIGRATE_FROM" ]; then
  command -v perl >/dev/null 2>&1 ||
    { echo "ERROR: Perl is required for safe Mac Hub state migration." >&2; exit 1; }
  perl "$REPO_ROOT/scripts/offline/migrate-mac-hub-state.pl" \
    --source "$MIGRATE_FROM" --destination "$REPO_ROOT" \
    --expected-source-commit "$EXPECTED_SOURCE_COMMIT" \
    --apply --backup-restore-confirmed ||
    { echo "ERROR: live-state migration did not complete. If the private migration NOT_READY marker exists, startup is blocked until the exact migration command successfully resumes; do not remove the marker." >&2; exit 1; }
  MIGRATION_APPLIED=1
  # Rebase only the reviewed root-relative path variables in the caller's
  # environment. External custody paths and all secret values are untouched.
  for _migration_path_key in \
    NUCLEUS_CODEBOOK_PATH SPIDERCLAW_STATE_DIR SPIDERCLAW_KEYS_DIR \
    NUCLEUS_CREDENTIALS_DIR GOVERNED_NUCLEUS_STATE_DIR \
    GOVERNED_NUCLEUS_ANCHOR_DIR GP_LOG_DIR GP_INSTALLATION_RECEIPT_PATH; do
    _migration_path_value="${!_migration_path_key:-}"
    case "$_migration_path_value" in
      "$MIGRATE_FROM"/*)
        export "$_migration_path_key=${REPO_ROOT}${_migration_path_value#"$MIGRATE_FROM"}"
        ;;
    esac
  done
fi
source "$REPO_ROOT/scripts/offline/lib/network-address.sh"
source "$REPO_ROOT/scripts/offline/lib/mac-hub-autostart-path.sh"
source "$REPO_ROOT/scripts/offline/lib/hub-port-config.sh"
ENV_FILE="$REPO_ROOT/.env.offline"
HUB_INFO_FILE="$REPO_ROOT/hub-info.env"
DB_NAME="${OFFLINE_DB_NAME:-guardian_posse_local}"

# Read dotenv data as data, never source/eval an operator-controlled .env file.
_read_env_value() {
  local key="$1" value
  [ -f "$ENV_FILE" ] || return 0
  value="$(grep -m1 "^${key}=" "$ENV_FILE" 2>/dev/null | sed "s/^${key}=//" || true)"
  case "$value" in
    \"*\") value="${value#\"}"; value="${value%\"}" ;;
    \'*\') value="${value#\'}"; value="${value%\'}" ;;
  esac
  printf '%s' "$value"
}

STORED_HUB_PROFILE="$(_read_env_value GP_HUB_PROFILE)"
if [ "$STORED_HUB_PROFILE" = "all-in-one" ]; then
  ALL_IN_ONE=1
  PRODUCTION_BASELINE=1
  FULL_PLATFORMS=1
  gp_hub_require_platform_sources "$REPO_ROOT" || exit 1
  [ -n "$EXPECTED_SOURCE_COMMIT" ] && [ "$UPDATE_URL_ONLY" = 0 ] && [ "$REMOVE_AUTOSTART" = 0 ] ||
    { echo "ERROR: existing all-in-one profile requires an exact source pin for installation; use the dedicated service-policy tools for changes." >&2; exit 1; }
fi
if [ "$ALL_IN_ONE" = 1 ]; then
  [ -z "$STORED_HUB_PROFILE" ] || [ "$STORED_HUB_PROFILE" = "all-in-one" ] ||
    { echo "ERROR: preserve and review the existing Hub profile before changing it." >&2; exit 1; }
  _intelligence_mode="$(_read_env_value GP_HUB_INTELLIGENCE_MODE)"
  case "$_intelligence_mode" in
    ""|offline|opportunistic) : ;;
    *) echo "ERROR: unsupported Hub intelligence mode; preserve and review .env.offline." >&2; exit 1 ;;
  esac
  _stored_node_role="$(_read_env_value NODE_ROLE)"
  [ -z "$_stored_node_role" ] || [ "$_stored_node_role" = "hub" ] ||
    { echo "ERROR: all-in-one cannot replace another node role." >&2; exit 1; }
fi

STORED_AI_PROVIDER="$(_read_env_value AI_PROVIDER_DEFAULT)"
STORED_AI_LOCAL_BASE_URL="$(_read_env_value AI_LOCAL_BASE_URL)"
STORED_AI_LOCAL_MODEL="$(_read_env_value AI_LOCAL_MODEL)"
STORED_OFFLINE_MODEL="$(_read_env_value OFFLINE_MODEL)"
STORED_NUCLEUS_CREDENTIALS_DIR="$(_read_env_value NUCLEUS_CREDENTIALS_DIR)"
MODEL_ENV_BACKFILL=0
if [ -n "$MODEL_OVERRIDE" ]; then
  if [ "$MODEL_OVERRIDE" = "large" ]; then
    OLLAMA_MODEL="llama3.1:70b"
  else
    OLLAMA_MODEL="$MODEL_OVERRIDE"
  fi
elif [ -n "$STORED_AI_LOCAL_MODEL" ] &&
     { [ -z "$STORED_AI_PROVIDER" ] || [ "$STORED_AI_PROVIDER" = "local" ]; } &&
     { [ -z "$STORED_AI_LOCAL_BASE_URL" ] || [ "$STORED_AI_LOCAL_BASE_URL" = "http://localhost:11434/v1" ]; }; then
  # The existing local Ollama model is authoritative on an ordinary re-run.
  OLLAMA_MODEL="$STORED_AI_LOCAL_MODEL"
elif [ -n "$STORED_OFFLINE_MODEL" ] &&
     { [ -z "$STORED_AI_PROVIDER" ] || [ "$STORED_AI_PROVIDER" = "local" ]; } &&
     { [ -z "$STORED_AI_LOCAL_BASE_URL" ] || [ "$STORED_AI_LOCAL_BASE_URL" = "http://localhost:11434/v1" ]; }; then
  OLLAMA_MODEL="$STORED_OFFLINE_MODEL"
  if [ -z "$STORED_AI_LOCAL_MODEL" ]; then MODEL_ENV_BACKFILL=1; fi
elif [ -n "${OFFLINE_MODEL:-}" ]; then
  OLLAMA_MODEL="$OFFLINE_MODEL"
  if [ -z "$STORED_AI_LOCAL_MODEL" ] &&
     { [ -z "$STORED_AI_PROVIDER" ] || [ "$STORED_AI_PROVIDER" = "local" ]; } &&
     { [ -z "$STORED_AI_LOCAL_BASE_URL" ] || [ "$STORED_AI_LOCAL_BASE_URL" = "http://localhost:11434/v1" ]; }; then
    MODEL_ENV_BACKFILL=1
  fi
elif [ -z "$STORED_AI_LOCAL_MODEL" ] && [ ! -f "$ENV_FILE" ]; then
  # One known published default only; avoid memory-based tags that may not exist.
  OLLAMA_MODEL="llama3.2:3b"
  MODEL_ENV_BACKFILL=1
elif [ -z "$STORED_AI_LOCAL_MODEL" ] &&
     { [ -z "$STORED_AI_PROVIDER" ] || [ "$STORED_AI_PROVIDER" = "local" ]; } &&
     { [ -z "$STORED_AI_LOCAL_BASE_URL" ] || [ "$STORED_AI_LOCAL_BASE_URL" = "http://localhost:11434/v1" ]; }; then
  OLLAMA_MODEL="llama3.2:3b"
  MODEL_ENV_BACKFILL=1
else
  # A different provider/model source remains untouched. Ollama is still kept
  # independently ready for the Hub's local runtime capability.
  OLLAMA_MODEL="llama3.2:3b"
fi

if [ -n "$OLLAMA_MODEL" ] && [[ ! "$OLLAMA_MODEL" =~ ^[A-Za-z0-9._/:+-]+$ ]]; then
  echo "ERROR: invalid Ollama model tag '$OLLAMA_MODEL'; use --model with an exact tag." >&2
  exit 1
fi

# ── Helpers ───────────────────────────────────────────────────────────────────
RED='\033[0;31m'; GRN='\033[0;32m'; YEL='\033[1;33m'
CYN='\033[0;36m'; BLD='\033[1m'; RST='\033[0m'

step()  { echo -e "\n${CYN}${BLD}▶  $*${RST}"; }
ok()    { echo -e "${GRN}  ✓  $*${RST}"; }
info()  { echo -e "     $*"; }
warn()  { echo -e "${YEL}  ⚠  $*${RST}"; }
die()   { echo -e "${RED}  ✗  $*${RST}" >&2; echo "Questions? Email kojie@guardianposse.com" >&2; exit 1; }
sep()   { echo -e "${BLD}────────────────────────────────────────────────────────────${RST}"; }

_ollama_model_installed() {
  local model="${1:-$OLLAMA_MODEL}"
  command -v ollama >/dev/null 2>&1 &&
    ollama list 2>/dev/null |
      awk -v model="$model" 'NR > 1 && ($1 == model || $1 == model ":latest") { found=1 }
        END { exit !found }'
}

# ── macOS guard ────────────────────────────────────────────────────────────────
[ "$(uname -s)" = Darwin ] || die "This script is macOS only. For Linux, use scripts/offline/install.sh instead."
if [ "$ALL_IN_ONE" = 1 ]; then
  for _native_tool in /usr/bin/caffeinate /usr/bin/fdesetup \
    /usr/libexec/ApplicationFirewall/socketfilterfw /usr/bin/csrutil \
    /usr/sbin/spctl /usr/bin/pmset /bin/launchctl /bin/ps; do
    [ -x "$_native_tool" ] || die "All-in-one native prerequisite missing before host setup: $_native_tool"
  done
fi

# The Hub launchd agent runs as the invoking user's GUI service account. Keep
# its document custody under that user's private Application Support tree; the
# Pi relay is a separate node and must not provision this path.
REAL_USER="${SUDO_USER:-$(whoami)}"
REAL_UID=$(id -u "$REAL_USER")
REAL_HOME=$(eval echo "~${REAL_USER}")
if [ -e "${REAL_HOME}/Library/LaunchAgents/.gp-hub-power-update.lock" ]; then
  echo "ERROR: a Hub power maintenance lock exists; preserve it and review the running maintenance operation." >&2
  exit 1
fi
HUB_SERVICE_GROUP="$(id -gn "$REAL_USER")"
LOCAL_HUB_DIR="${REAL_HOME}/Library/Application Support/Guardian Posse/hub-documents"
LOCAL_HUB_ID="${GP_LOCAL_HUB_ID:-$(hostname -s 2>/dev/null || hostname)-hub}"

[[ "$LOCAL_HUB_ID" =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ ]] ||
  die "GP_LOCAL_HUB_ID contains unsupported characters"

provision_hub_document_store() {
  step "Provisioning private Hub document store"
  case "$LOCAL_HUB_DIR" in
    /*) ;;
    *) die "Hub document root must be absolute: $LOCAL_HUB_DIR" ;;
  esac
  if [ -L "$LOCAL_HUB_DIR" ]; then
    die "Hub document root must not be a symlink: $LOCAL_HUB_DIR"
  fi
  if [ -e "$LOCAL_HUB_DIR" ] && [ ! -d "$LOCAL_HUB_DIR" ]; then
    die "Hub document root is not a directory: $LOCAL_HUB_DIR"
  fi
  mkdir -p "$LOCAL_HUB_DIR"
  if [ "$(id -u)" -eq 0 ]; then
    chown "$REAL_USER:$HUB_SERVICE_GROUP" "$LOCAL_HUB_DIR"
  elif [ "$(stat -f '%Su' "$LOCAL_HUB_DIR" 2>/dev/null)" != "$REAL_USER" ]; then
    die "Hub document root is not owned by the current Hub service user: $LOCAL_HUB_DIR"
  fi
  chmod 0700 "$LOCAL_HUB_DIR"
  ok "Private Hub document store provisioned → $LOCAL_HUB_DIR"
}

assert_hub_document_store() {
  [ -d "$LOCAL_HUB_DIR" ] ||
    die "Hub document root is missing: $LOCAL_HUB_DIR"
  [ ! -L "$LOCAL_HUB_DIR" ] ||
    die "Hub document root must not be a symlink: $LOCAL_HUB_DIR"
  _hub_root_real="$(cd "$LOCAL_HUB_DIR" 2>/dev/null && pwd -P)" ||
    die "Hub document root cannot be resolved: $LOCAL_HUB_DIR"
  [ "$_hub_root_real" = "$LOCAL_HUB_DIR" ] ||
    die "Hub document root resolves outside its configured path: $LOCAL_HUB_DIR"
  [ "$(stat -f '%Su:%Sg' "$LOCAL_HUB_DIR" 2>/dev/null)" = \
    "$REAL_USER:$HUB_SERVICE_GROUP" ] ||
    die "Hub document root has unexpected owner: $LOCAL_HUB_DIR"
  [ "$(stat -f '%Lp' "$LOCAL_HUB_DIR" 2>/dev/null)" = "700" ] ||
    die "Hub document root must be mode 0700: $LOCAL_HUB_DIR"
  ok "Hub document root ownership and mode verified"
}

sep
echo -e "${BLD}  Guardian Posse™ — Mac Hub Installer${RST}"
if [ "$ALL_IN_ONE" = 1 ]; then
  echo "  Role   : All-in-one Mac Hub (Pi capacity optional)"
else
  echo "  Role   : Pi Mesh Hub (edge device — Pi nodes connect to this Mac)"
fi
echo   "  Model  : $OLLAMA_MODEL"
echo   "  Repo   : $REPO_ROOT"
sep
echo

# ── Remove autostart (--remove-autostart) ─────────────────────────────────────
if [ "$REMOVE_AUTOSTART" = 1 ]; then
  _RU="${SUDO_USER:-$(whoami)}"
  _RUID=$(id -u "$_RU")
  _RHOME=$(eval echo "~${_RU}")
  PLIST_FILE="${_RHOME}/Library/LaunchAgents/com.guardianposse.hub.plist"
  if [ -f "$PLIST_FILE" ]; then
    launchctl bootout "gui/${_RUID}" "$PLIST_FILE" 2>/dev/null || true
    rm -f "$PLIST_FILE"
    ok "Hub launchd service removed."
  else
    info "No hub launchd plist found at $PLIST_FILE — nothing to remove."
  fi
  TRAY_PLIST_FILE="${_RHOME}/Library/LaunchAgents/com.guardianposse.tray.plist"
  if [ -f "$TRAY_PLIST_FILE" ]; then
    launchctl bootout "gui/${_RUID}" "$TRAY_PLIST_FILE" 2>/dev/null || true
    rm -f "$TRAY_PLIST_FILE"
    ok "Tray app launchd service removed."
  else
    info "No tray plist found at $TRAY_PLIST_FILE — nothing to remove."
  fi
  exit 0
fi

# --update-url does not register launchd services. All normal installs must
# reject protected roots before Homebrew, env, database, or plist changes.
if [ "$UPDATE_URL_ONLY" != 1 ]; then
  gp_mac_hub_autostart_path_guard "$REPO_ROOT" "$REAL_HOME" || exit 1

  # Do not mutate dependencies, .env.offline, documents, or launchd when any
  # selected Hub listener is already occupied. Read only the port keys from the
  # local config; never source or print credentials. Installation never adopts
  # or stops an existing listener.
  _PORT_GUARD_ARGS=(--env-file "$ENV_FILE" --local-config-only)
  if [ "$FULL_PLATFORMS" = 1 ]; then _PORT_GUARD_ARGS+=(--full-platforms); fi
  _SELECTED_API_PORT="$PORT_OVERRIDE"
  if [ -z "$_SELECTED_API_PORT" ]; then
    if _SELECTED_API_PORT="$(gp_hub_config_value "$ENV_FILE" PORT)"; then :; else
      _config_rc=$?
      [ "$_config_rc" = 1 ] || die "Unsupported literal API port configuration."
    fi
  fi
  if [ -z "$_SELECTED_API_PORT" ]; then
    _SELECTED_API_PORT="$(bash "$REPO_ROOT/scripts/offline/check-hub-port-collisions.sh" \
      "${_PORT_GUARD_ARGS[@]}" --select-api-port)" ||
      die "Cannot safely select a dedicated API port; no install changes were made."
    info "Fresh Hub API port selected: $_SELECTED_API_PORT (nginx/8080 remains untouched)."
  fi
  _PORT_GUARD_ARGS+=(--api-port "$_SELECTED_API_PORT")
  if ! bash "$REPO_ROOT/scripts/offline/check-hub-port-collisions.sh" \
    "${_PORT_GUARD_ARGS[@]}"; then
    die "Hub port preflight failed. Stop only the verified owning Hub unit, then retry."
  fi
fi

# ── 1. Homebrew ───────────────────────────────────────────────────────────────
step "1. Homebrew"
source "$REPO_ROOT/scripts/offline/lib/mac-prerequisites.sh"
gp_mac_bootstrap_toolchain "$STRICT_OFFLINE" "$UPDATE_URL_ONLY" || die "Mac prerequisite provisioning did not complete; no Hub configuration was changed."
if [ "$UPDATE_URL_ONLY" != 1 ]; then
  gp_mac_ensure_build_tools "$STRICT_OFFLINE" || die "Apple build prerequisites did not complete."
fi

# ── 2. Node + pnpm ────────────────────────────────────────────────────────────
step "2. Node.js and pnpm"
NODE_MAJOR="$(node -e 'console.log(process.versions.node.split(".")[0])')"
[ "$NODE_MAJOR" -ge 22 ] || die "Node.js 22+ required (found $(node -v)); scoped provisioning failed."
ok "Node $(node -v)"
# Set early, including for version queries: command arguments alone are too late
# to suppress workspace hook loading. Keep the selected pair in launchd's PATH.
export NPM_CONFIG_IGNORE_PNPMFILE=true
export npm_config_ignore_pnpmfile=true
export COREPACK_ENABLE_NETWORK=0
PNPM_VERSION="$(pnpm --version)" || die "Selected pnpm could not report its version."
[ "$PNPM_VERSION" = "10.26.1" ] ||
  die "pnpm 10.26.1 required (found $PNPM_VERSION); scoped provisioning failed."
ok "pnpm $PNPM_VERSION"

# ── PostgreSQL helpers (macOS TCP path) ───────────────────────────────────────
_pg_brew_svc() {
  local maj
  maj=$(psql --version 2>/dev/null | grep -oE '[0-9]+' | head -1 || true)
  if [ -n "$maj" ] && [ "$maj" -ge 10 ] 2>/dev/null; then
    echo "postgresql@${maj}"
  else
    echo "postgresql@15"
  fi
}

_pg_isready() { pg_isready >/dev/null 2>&1; }

# SYNC-MARKER-BEGIN: strict-offline-preflight
# Read-only preflight: strict mode proves all required local inputs are
# available before creating the database, env file, document store, or launchd
# state. A scratch workspace containing the repo's package manifests exercises
# the frozen lockfile against the local pnpm store without touching the repo.
strict_offline_preflight() {
  [ "$STRICT_OFFLINE" = 1 ] || return 0
  step "Strict offline preflight"

  # Never let libpq environment or a preserved .env URL silently turn the
  # strict-mode database checks/schema push into remote network operations.
  [ -z "${PGSERVICE:-}" ] ||
    die "Strict offline mode does not accept PGSERVICE; use a direct loopback DATABASE_URL."
  case "${PGHOSTADDR:-}" in
    ""|127.0.0.1|::1) ;;
    *) die "Strict offline mode requires PGHOSTADDR to be a loopback address." ;;
  esac
  case "${PGHOST:-}" in
    ""|localhost|127.0.0.1|::1|/*) ;;
    *) die "Strict offline mode requires PGHOST to be a loopback address or local socket path." ;;
  esac
  local _strict_db_url _strict_db_authority _strict_db_host _strict_db_query_host
  _strict_db_url="$(grep '^DATABASE_URL=' "$ENV_FILE" 2>/dev/null | head -1 |
    sed 's/^DATABASE_URL=//' | tr -d '"' || true)"
  if [ -n "$_strict_db_url" ]; then
    _strict_db_authority="${_strict_db_url#*://}"
    _strict_db_authority="${_strict_db_authority%%/*}"
    _strict_db_authority="${_strict_db_authority%%\?*}"
    _strict_db_authority="${_strict_db_authority##*@}"
    if [[ "$_strict_db_authority" == \[* ]]; then
      _strict_db_host="${_strict_db_authority%%]*}"
      _strict_db_host="${_strict_db_host#\[}"
    else
      _strict_db_host="${_strict_db_authority%%:*}"
    fi
    case "$_strict_db_host" in
      ""|localhost|127.0.0.1|::1) ;;
      *) die "Strict offline mode requires DATABASE_URL to target local PostgreSQL; remote database URLs are not allowed." ;;
    esac
    _strict_db_query_host="$(printf '%s\n' "${_strict_db_url#*\?}" | tr '&' '\n' |
      sed -n 's/^host=//p' | head -1)"
    case "$_strict_db_query_host" in
      ""|localhost|127.0.0.1|::1|/*) ;;
      *) die "Strict offline mode requires the DATABASE_URL host query parameter to be local." ;;
    esac
  fi

  command -v psql >/dev/null 2>&1 ||
    die "Strict offline mode requires the local PostgreSQL client (psql); install it from approved local media."
  command -v pg_isready >/dev/null 2>&1 ||
    die "Strict offline mode requires pg_isready to verify local PostgreSQL."
  command -v createdb >/dev/null 2>&1 ||
    die "Strict offline mode requires createdb for the local Hub database."
  if [ -n "$_strict_db_url" ]; then
    pg_isready -d "$_strict_db_url" >/dev/null 2>&1 ||
      die "Strict offline mode requires the PostgreSQL server in DATABASE_URL to be running locally."
    if [ "$_strict_db_url" = "postgresql://localhost:5432/$DB_NAME" ]; then
      psql -lqt >/dev/null 2>&1 ||
        die "Strict offline mode cannot query the local PostgreSQL server."
      if psql -lqt 2>/dev/null | cut -d'|' -f1 | grep -qw "$DB_NAME"; then
        psql "$_strict_db_url" -c 'SELECT 1' >/dev/null 2>&1 ||
          die "Strict offline mode cannot connect to the configured local Hub database."
      fi
    else
      psql "$_strict_db_url" -c 'SELECT 1' >/dev/null 2>&1 ||
        die "Strict offline mode cannot connect to the configured local DATABASE_URL."
    fi
  else
    _pg_isready ||
      die "Strict offline mode requires PostgreSQL to be running locally before installation; start the existing service and re-run."
    psql -lqt >/dev/null 2>&1 ||
      die "Strict offline mode cannot query the local PostgreSQL server."
  fi

  if [ "$UPDATE_URL_ONLY" != 1 ]; then
    command -v ollama >/dev/null 2>&1 ||
      die "Strict offline mode requires an existing local Ollama installation; no Homebrew install will be attempted."
    curl -fsS http://127.0.0.1:11434/api/version >/dev/null 2>&1 ||
      die "Strict offline mode requires the local Ollama service to be running before installation."
    _ollama_model_installed "$OLLAMA_MODEL" ||
      die "Strict offline mode requires model '$OLLAMA_MODEL' to be present locally; no model pull will be attempted."

    [ -f "$REPO_ROOT/pnpm-lock.yaml" ] &&
      [ -f "$REPO_ROOT/pnpm-workspace.yaml" ] &&
      [ -f "$REPO_ROOT/package.json" ] ||
      die "Strict offline mode requires package.json, pnpm-lock.yaml, and pnpm-workspace.yaml."
    [ -f "$REPO_ROOT/scripts/offline/macos-app/node_modules/.bin/electron" ] ||
      die "Strict offline mode requires the Electron tray dependencies to be installed locally; npm provisioning is disabled."
    local _probe_dir
    _probe_dir="$(mktemp -d "${TMPDIR:-/tmp}/gp-mac-hub-offline-probe.XXXXXX")" ||
      die "Could not create a temporary directory for the strict offline dependency check."
    local _probe_root="$_probe_dir/workspace"
    mkdir -p "$_probe_root"
    cp "$REPO_ROOT/pnpm-lock.yaml" "$REPO_ROOT/pnpm-workspace.yaml" \
      "$REPO_ROOT/package.json" "$_probe_root/"
    [ ! -f "$REPO_ROOT/.npmrc" ] || cp "$REPO_ROOT/.npmrc" "$_probe_root/"
    while IFS= read -r _manifest; do
      local _relative="${_manifest#"$REPO_ROOT"/}"
      mkdir -p "$_probe_root/$(dirname "$_relative")"
      cp "$_manifest" "$_probe_root/$_relative"
    done < <(find "$REPO_ROOT" -type d \( -name node_modules -o -name .git \) -prune \
      -o -type f -name package.json -print)
    if ! (cd "$_probe_root" &&
      pnpm install --offline --frozen-lockfile --ignore-scripts); then
      rm -rf "$_probe_dir"
      die "Strict offline dependency preflight failed: required packages are not available in the local pnpm store or the lockfile is inconsistent."
    fi
    rm -rf "$_probe_dir"
  fi
  ok "Strict offline prerequisites are available locally"
}
# SYNC-MARKER-END: strict-offline-preflight

# ── 3. PostgreSQL ─────────────────────────────────────────────────────────────
strict_offline_preflight
step "3. PostgreSQL"
if ! command -v psql >/dev/null 2>&1; then
  [ "$STRICT_OFFLINE" != 1 ] ||
    die "Strict offline mode will not install PostgreSQL; provision it locally and re-run."
  info "Installing postgresql@15 via Homebrew..."
  brew install postgresql@15
  brew services start postgresql@15
  export PATH="$(brew --prefix postgresql@15)/bin:$PATH"
else
  ok "PostgreSQL already installed ($(psql --version))"
  if _pg_isready; then
    info "Already running — skipping service start"
  else
    PG_SVC="$(_pg_brew_svc)"
    info "Starting brew service: $PG_SVC"
    brew services start "$PG_SVC" >/dev/null 2>&1 \
      || brew services start postgresql >/dev/null 2>&1 \
      || true
  fi
fi

info "Waiting for PostgreSQL..."
for i in $(seq 1 20); do
  if _pg_isready; then break; fi
  sleep 1
  [ "$i" -lt 20 ] || warn "PostgreSQL did not respond after 20s — createdb may fail."
done

if psql -lqt 2>/dev/null | cut -d'|' -f1 | grep -qw "$DB_NAME"; then
  ok "Database '$DB_NAME' already exists"
else
  info "Creating database '$DB_NAME'..."
  createdb "$DB_NAME" || die "Failed to create '$DB_NAME'. Try: createdb $DB_NAME"
fi

DATABASE_URL="postgresql://localhost:5432/$DB_NAME"

# ── 4. Ollama (macOS / Apple Silicon) ─────────────────────────────────────────
step "4. Ollama — local AI (Apple Silicon)"

if [ "$UPDATE_URL_ONLY" = 1 ]; then
  info "Skipped (--update-url mode)"
else
  MEM_BYTES="$(sysctl -n hw.memsize 2>/dev/null || echo 0)"
  MEM_GB="$(( MEM_BYTES / 1073741824 ))"
  CHIP="$(sysctl -n machdep.cpu.brand_string 2>/dev/null || uname -p)"

  info "Chip   : $CHIP"
  info "Memory : ${MEM_GB} GB unified"
  info "Model  : $OLLAMA_MODEL"
  echo

  if ! command -v ollama >/dev/null 2>&1; then
    [ "$STRICT_OFFLINE" != 1 ] ||
      die "Strict offline mode will not install Ollama; provision it locally and re-run."
    info "Installing Ollama via Homebrew..."
    brew install ollama
    brew services start ollama
  else
    ok "Ollama already installed"
    brew services start ollama >/dev/null 2>&1 || true
  fi

  info "Waiting for Ollama..."
  for i in $(seq 1 30); do
    if curl -sf http://localhost:11434/api/version >/dev/null 2>&1; then break; fi
    sleep 1
    [ "$i" -lt 30 ] || warn "Ollama did not respond after 30s."
  done

  if _ollama_model_installed "$OLLAMA_MODEL"; then
    ok "Model '$OLLAMA_MODEL' already pulled"
  elif [ "$SKIP_MODEL" = 1 ]; then
    die "--skip-model requested, but exact model '$OLLAMA_MODEL' is unavailable locally; install it with 'ollama pull $OLLAMA_MODEL' or select an installed tag."
  else
    [ "$STRICT_OFFLINE" != 1 ] ||
      die "Strict offline mode will not pull model '$OLLAMA_MODEL'; make it available locally and re-run."
    info "Pulling exact model tag $OLLAMA_MODEL — this may take a few minutes on first run..."
    if [ "$OLLAMA_MODEL" = "llama3.1:70b" ]; then
      warn "llama3.1:70b is ~42 GB — ensure you have 48 GB+ unified memory and ~50 GB disk."
      warn "Press Ctrl-C within 5 seconds to abort and choose a smaller model with --model."
      sleep 5
    fi
    ollama pull "$OLLAMA_MODEL" ||
      die "Ollama could not pull exact model tag '$OLLAMA_MODEL'; verify the published tag and network access, then re-run with --model <available-tag>."
    _ollama_model_installed "$OLLAMA_MODEL" ||
      die "Ollama pull completed but exact model '$OLLAMA_MODEL' is not listed; no fallback model will be selected."
  fi
fi

# ── 5. Env file ────────────────────────────────────────────────────────────────
step "5. Env file (.env.offline)"
provision_hub_document_store

# Preserve an existing Hub identity across re-runs; otherwise derive a stable,
# path-safe identity from the Mac hostname.
if [ -f "$ENV_FILE" ]; then
  _stored_local_hub_id="$(grep '^GP_LOCAL_HUB_ID=' "$ENV_FILE" 2>/dev/null |
    head -1 | sed 's/^GP_LOCAL_HUB_ID=//' | tr -d '"' || true)"
  [ -z "$_stored_local_hub_id" ] || LOCAL_HUB_ID="$_stored_local_hub_id"
fi
[[ "$LOCAL_HUB_ID" =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ ]] ||
  die "Stored GP_LOCAL_HUB_ID contains unsupported characters"

# Idempotent set_env_var — kept byte-for-byte identical to the env-set-fn region
# in scripts/offline/install.sh.  A post-merge CI check (scripts/post-merge.sh)
# compares these two regions and will fail the build if they diverge.
# Edit BOTH files together; the replicated region is delimited by:
#   SYNC-MARKER-BEGIN: hub-env-set-fn
#   SYNC-MARKER-END:   hub-env-set-fn
# SYNC-MARKER-BEGIN: hub-env-set-fn (mirror of env-set-fn in install.sh; replicated in test-install-mac-hub-env.sh — keep identical)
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
    local _esc_val
    _esc_val="$(printf '%s\n' "$val" | sed 's/\\/\\\\/g; s/&/\\&/g')"
    sed -i.bak "s|^${key}=.*|${key}=${_esc_val}|" "$ENV_FILE" && rm -f "${ENV_FILE}.bak"
  else
    printf '%s=%s\n' "$key" "$val" >> "$ENV_FILE"
  fi
}
# SYNC-MARKER-END: hub-env-set-fn

STORED_HUB_PORT=""
if STORED_HUB_PORT="$(gp_hub_config_value "$ENV_FILE" PORT)"; then
  :
else
  _port_config_status=$?
  [ "$_port_config_status" = 1 ] ||
    die "The reserved Hub port configuration is not a supported literal; edit only numeric PORT settings and retry."
fi
HUB_PORT="${PORT_OVERRIDE:-${STORED_HUB_PORT:-${_SELECTED_API_PORT:-18800}}}"

if [ ! -f "$ENV_FILE" ]; then
  cat > "$ENV_FILE" <<ENVEOF
# Created by scripts/offline/install-mac-hub.sh on $(date -u +"%Y-%m-%dT%H:%M:%SZ").
# Loaded automatically by scripts/offline/start.sh / start.command.
# Re-running install-mac-hub.sh is idempotent — user-added keys are preserved.
#
# ── Core ────────────────────────────────────────────────────────────────────
DATABASE_URL="${DATABASE_URL}"
AI_PROVIDER_DEFAULT=local
AI_LOCAL_BASE_URL=http://localhost:11434/v1
AI_LOCAL_API_KEY=ollama
AI_LOCAL_MODEL=${OLLAMA_MODEL}
PORT=${HUB_PORT}
# Hub role — binds to 0.0.0.0 so Pi nodes can reach this Mac over the LAN.
HOST=0.0.0.0
NODE_ROLE=hub
PI_HUB_MODE=1
# Stable node ID used by certify-pi-node.sh when uploading ARCMN-CR certs to
# this Hub.  Must match the node_id row in wup_node_states (enrolled in step 6c).
# The certifier reads KOJIE_NODE_ID from this file rather than using its
# date-based fallback, so the enrolled ID and the upload ID are always identical.
KOJIE_NODE_ID=$(hostname 2>/dev/null || echo 'hub')-hub
GP_LOCAL_HUB_DIR="${LOCAL_HUB_DIR}"
GP_LOCAL_HUB_ID=${LOCAL_HUB_ID}
#
# ── Nucleus codec field servers ───────────────────────────────────────────────
NUCLEUS_ENCODER_URL=http://localhost:7340
NUCLEUS_DECODER_URL=http://localhost:7341
NPM_CONFIG_IGNORE_PNPMFILE=true
npm_config_ignore_pnpmfile=true
COREPACK_ENABLE_NETWORK=0
NUCLEUS_CODEBOOK_PATH=${REPO_ROOT}/.nucleus/codebook.json
SPIDERCLAW_STATE_DIR=${REPO_ROOT}/.nucleus/state
SPIDERCLAW_KEYS_DIR=${REPO_ROOT}/.nucleus/spiderclaw-keys
NUCLEUS_HUB=1
#
# ── Session security ──────────────────────────────────────────────────────────
# A unique local signing secret is provisioned below; existing keys are preserved.
#
# ── ARCS Pi cert signing key ───────────────────────────────────────────────────
# NODE_ARC_SECRET is a PER-NODE, least-privileged key used ONLY for Pi cert
# HMAC signing (ARCMN-CR trust chain).  Each Pi receives its own unique secret
# at enrollment time — this prevents cross-node impersonation.  It is stored in
# wup_node_states.arc_hmac_secret (Hub DB) and written here to .env.offline.
# It is distinct from SESSION_SECRET so a Pi cannot mint platform/admin JWT tokens.
NODE_ARC_SECRET=$(openssl rand -hex 32 2>/dev/null \
  || python3 -c "import secrets; print(secrets.token_hex(32))" 2>/dev/null \
  || die "A cryptographically secure random generator is required for Hub enrollment.")
#
# ── Clerk (Guardian QS browser UI) ───────────────────────────────────────────
# Login-free access is local to this Hub computer, never a cloud/SSO identity.
GP_AUTH_MODE=local
GP_LOCAL_OPERATOR_ACCESS=loopback
VITE_GP_AUTH_MODE=local
VITE_GP_LOCAL_OPERATOR_ACCESS=loopback
VITE_CLERK_PUBLISHABLE_KEY=
#
# ── Guardian Posse relay ──────────────────────────────────────────────────────
# Leave blank for LAN-only mode.  Contact kojie@guardianposse.com for credentials.
CROSS_PLATFORM_SSO_SECRET=
GP_RELAY_ID=
GP_RELAY_JWT_SECRET=
RELAY_OPERATOR_KEY=
#
# ── Email (optional) ──────────────────────────────────────────────────────────
GMAIL_EMAIL=
GMAIL_APP_PASSWORD=
GMAIL_LABEL=Notebook
GOOGLE_SHEETS_CREDENTIALS=
GOOGLE_CALENDAR_CREDENTIALS=
RESEND_API_KEY=
ENVEOF
  ok "Created $ENV_FILE"
else
  # Idempotent update — preserve user keys
  _stored_db="$(grep '^DATABASE_URL=' "$ENV_FILE" 2>/dev/null | head -1 | sed 's/^DATABASE_URL=//' | tr -d '"' || true)"
  if [ -n "$PORT_OVERRIDE" ]; then
    set_env_var "PORT" "$HUB_PORT"
    ok "PORT updated → $HUB_PORT"
  fi
  # SYNC-MARKER-BEGIN: hub-db-url-force (forced-overwrite condition used by --update-url; replicated in test-mac-hub-env.sh — keep identical)
  if [ "$UPDATE_URL_ONLY" = 1 ] || [ -z "$_stored_db" ] || [ "$_stored_db" = "$DATABASE_URL" ]; then
    set_env_var "DATABASE_URL" "\"$DATABASE_URL\""
    ok "DATABASE_URL updated"
  else
    info "DATABASE_URL already customised — keeping your value"
  fi
  # SYNC-MARKER-END: hub-db-url-force
  # Idempotent backfill: ensure NODE_ARC_SECRET and KOJIE_NODE_ID exist.
  # DB enrollment is handled unconditionally in step 6c (after schema push).
  if ! grep -q '^NODE_ARC_SECRET=' "$ENV_FILE" 2>/dev/null; then
    _new_arc_secret=$(openssl rand -hex 32 2>/dev/null \
      || python3 -c "import secrets; print(secrets.token_hex(32))" 2>/dev/null \
      || die "A cryptographically secure random generator is required for Hub enrollment.")
    set_env_var "NODE_ARC_SECRET" "${_new_arc_secret}"
    ok "NODE_ARC_SECRET generated and saved to $ENV_FILE"
  fi
  # KOJIE_NODE_ID: stable node ID that ties the installed Hub's .env.offline to
  # the wup_node_states row created in step 6c.  certify-pi-node.sh reads this
  # key and uses it instead of the date-based fallback, so the enrolled ID and
  # the cert-upload ID are always identical.
  if ! grep -q '^KOJIE_NODE_ID=' "$ENV_FILE" 2>/dev/null; then
    _hub_node_id_backfill="$(hostname 2>/dev/null || echo 'hub')-hub"
    set_env_var "KOJIE_NODE_ID" "${_hub_node_id_backfill}"
    ok "KOJIE_NODE_ID set to ${_hub_node_id_backfill}"
  fi

  # Always ensure hub-specific keys are present
  # SYNC-MARKER-BEGIN: hub-keys-update (source: install-mac-hub.sh — keep identical)
  set_env_var "HOST"                "0.0.0.0"
  set_env_var "NODE_ROLE"           "hub"
  set_env_var "PI_HUB_MODE"        "1"
  set_env_var "NUCLEUS_HUB"        "1"
  if ! grep -q '^AI_PROVIDER_DEFAULT=' "$ENV_FILE" 2>/dev/null; then
    set_env_var "AI_PROVIDER_DEFAULT" "local"
  fi
  if [ -n "$MODEL_OVERRIDE" ] || [ "$MODEL_ENV_BACKFILL" = 1 ]; then
    set_env_var "AI_LOCAL_MODEL" "$OLLAMA_MODEL"
  fi
  # Existing field destinations are operator configuration, not defaults to
  # overwrite during a full-Hub refresh. Backfill only an absent setting.
  if ! grep -q '^NUCLEUS_ENCODER_URL=.' "$ENV_FILE"; then
    set_env_var "NUCLEUS_ENCODER_URL" "http://localhost:${NUCLEUS_ENCODER_PORT:-7340}"
  fi
  if ! grep -q '^NUCLEUS_DECODER_URL=.' "$ENV_FILE"; then
    set_env_var "NUCLEUS_DECODER_URL" "http://localhost:${NUCLEUS_DECODER_PORT:-7341}"
  fi
  set_env_var "NPM_CONFIG_IGNORE_PNPMFILE" "true"
  set_env_var "npm_config_ignore_pnpmfile" "true"
  set_env_var "COREPACK_ENABLE_NETWORK" "0"
  if [ "$MIGRATION_APPLIED" != 1 ] || ! grep -q '^NUCLEUS_CODEBOOK_PATH=' "$ENV_FILE" 2>/dev/null; then
    set_env_var "NUCLEUS_CODEBOOK_PATH" "${REPO_ROOT}/.nucleus/codebook.json"
  fi
  if [ "$MIGRATION_APPLIED" != 1 ] || ! grep -q '^SPIDERCLAW_STATE_DIR=' "$ENV_FILE" 2>/dev/null; then
    set_env_var "SPIDERCLAW_STATE_DIR" "${REPO_ROOT}/.nucleus/state"
  fi
  if ! grep -q '^SPIDERCLAW_KEYS_DIR=' "$ENV_FILE" 2>/dev/null; then
    set_env_var "SPIDERCLAW_KEYS_DIR" "${REPO_ROOT}/.nucleus/spiderclaw-keys"
  fi
  set_env_var "GP_LOCAL_HUB_DIR" "\"${LOCAL_HUB_DIR}\""
  set_env_var "GP_LOCAL_HUB_ID"  "${LOCAL_HUB_ID}"
  # SYNC-MARKER-END: hub-keys-update
  ok "Updated managed keys in existing $ENV_FILE"
fi
if [ "$FULL_PLATFORMS" = 1 ]; then
  set_env_var "CORE_ONLY" "0"
fi
chmod 600 "$ENV_FILE"
ok "Local Hub configuration is owner-only at $ENV_FILE; start.sh loads it for pnpm services"

# Early exit for --update-url mode
if [ "$UPDATE_URL_ONLY" = 1 ]; then
  echo
  ok "DATABASE_URL updated → $DATABASE_URL"
  echo "   Restart the hub: bash scripts/offline/start.sh"
  exit 0
fi

# ── 6. Dependencies + schema ──────────────────────────────────────────────────
step "6. Installing workspace dependencies"
cd "$REPO_ROOT"
if [ "$STRICT_OFFLINE" = 1 ]; then
  # --offline prevents registry fetches; --ignore-scripts also prevents
  # dependency lifecycle hooks from making their own outbound requests.
  # Native binaries must be staged and accepted as part of release media.
  pnpm install --offline --frozen-lockfile --ignore-scripts --config.ignore-pnpmfile=true
else
  pnpm install --frozen-lockfile --ignore-scripts --config.ignore-pnpmfile=true
fi
# Do not blanket-approve dependency hooks. Delivered platform binaries must
# already be usable; a missing binary stops before credentials/schema/activation.
pnpm --config.ignore-pnpmfile=true --filter @workspace/api-server exec esbuild --version ||
  die "Qualified native esbuild binary is unavailable. Preserve this attempt; do not enable all dependency hooks."
if [ "$SOURCE_CANDIDATE_BUILD" = 1 ]; then
  pnpm run build:sovereign-source ||
    die "Reviewed source compilation failed; refusing credential/schema/activation steps."
else
  pnpm run build:sovereign-release ||
    die "Qualified SDK/API/frontend build or integrity gate failed; refusing credential/schema/activation steps."
fi
# api-server imports the SDK package's dist/index.js at boot. pnpm install
# links workspace packages but does not build their TypeScript output.
# Both guarded builds compile the SDK/frontends/API after the regression gate.
# Only release builds regenerate/check the compiled-media inventory; a verified
# source checkout does not contain that media and cannot claim release acceptance.
node "$REPO_ROOT/scripts/offline/provision-nucleus-chain-key.cjs" "$ENV_FILE" ||
  die "Nucleus Hub chain key is not safely provisioned; refusing activation."
[ -f "$REPO_ROOT/lib/nucleus-sdk/dist/index.js" ] ||
  die "Nucleus SDK build output is missing; Hub API cannot start."
if ! node "$REPO_ROOT/scripts/offline/configure-local-hub-auth.cjs" "$ENV_FILE"; then
  die "Local authentication provisioning failed. Configuration and account custody require review."
fi
if [ "$(id -un)" = "$REAL_USER" ]; then
  NUCLEUS_CREDENTIALS_DIR="${STORED_NUCLEUS_CREDENTIALS_DIR:-${NUCLEUS_CREDENTIALS_DIR:-}}" \
    node "$REPO_ROOT/scripts/offline/provision-nucleus-credentials.mjs"
  NUCLEUS_CREDENTIALS_DIR="${STORED_NUCLEUS_CREDENTIALS_DIR:-${NUCLEUS_CREDENTIALS_DIR:-}}" \
    node "$REPO_ROOT/scripts/offline/check-mac-nucleus-identities.mjs" ||
    die "Nucleus Keychain identities could not be verified; refusing Hub activation."
else
  # A root-owned Keychain entry would be unusable by the user's launch agent.
  sudo -u "$REAL_USER" env HOME="$REAL_HOME" PATH="$PATH" \
    NUCLEUS_CREDENTIALS_DIR="${STORED_NUCLEUS_CREDENTIALS_DIR:-${NUCLEUS_CREDENTIALS_DIR:-}}" \
    node "$REPO_ROOT/scripts/offline/provision-nucleus-credentials.mjs"
  sudo -u "$REAL_USER" env HOME="$REAL_HOME" PATH="$PATH" \
    NUCLEUS_CREDENTIALS_DIR="${STORED_NUCLEUS_CREDENTIALS_DIR:-${NUCLEUS_CREDENTIALS_DIR:-}}" \
    node "$REPO_ROOT/scripts/offline/check-mac-nucleus-identities.mjs" ||
    die "Nucleus Keychain identities could not be verified; refusing Hub activation."
fi

# Build and pin the deterministic v2 GCQ codebook (16 centroids → 4-bit codewords)
# unless a migrated/existing codebook artifact and 64-char approved digest are already pinned.
_EXISTING_CB_PATH="$(grep -E '^NUCLEUS_CODEBOOK_PATH=' "$ENV_FILE" 2>/dev/null | head -n1 | cut -d= -f2- | tr -d '"' || true)"
_EXISTING_CB_DIGEST="$(grep -E '^NUCLEUS_CODEBOOK_APPROVED_DIGEST=' "$ENV_FILE" 2>/dev/null | head -n1 | cut -d= -f2- | tr -d '"' || true)"
if [ -n "$_EXISTING_CB_PATH" ] && [ -f "$_EXISTING_CB_PATH" ] && [[ "$_EXISTING_CB_DIGEST" =~ ^[a-f0-9]{64}$ ]]; then
  info "Preserving existing pinned Nucleus codebook ($_EXISTING_CB_PATH)"
elif [ -f "$REPO_ROOT/scripts/offline/build-codebook.sh" ]; then
  info "Building and pinning deterministic v2 Nucleus GCQ codebook (4-bit codewords)..."
  if [ "$(id -un)" = "$REAL_USER" ]; then
    bash "$REPO_ROOT/scripts/offline/build-codebook.sh" --pin-env --env-file "$ENV_FILE" ||
      die "Nucleus GCQ codebook build/pin failed."
  else
    sudo -u "$REAL_USER" env HOME="$REAL_HOME" PATH="$PATH" \
      bash "$REPO_ROOT/scripts/offline/build-codebook.sh" --pin-env --env-file "$ENV_FILE" ||
      die "Nucleus GCQ codebook build/pin failed."
  fi
fi

step "6b. Applying database schema"
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a
pnpm --filter @workspace/db run push
ok "Schema up to date"

# ── 6c. Prepare Hub node enrollment ───────────────────────────────────────────
# The API initializes wup_node_states during its own startup, not during the
# schema push above. Call this function only after launchd starts the API and
# the fleet table exists; otherwise a fresh installation silently misses it.
#
# Uses a COALESCE upsert — identical to what POST /api/arc/enroll does — so
# the exact .env.offline value is always the one the Hub verifies certs against.
enroll_hub_fleet_secret() {
step "6c. Registering Hub NODE_ARC_SECRET in fleet DB (ARCMN-CR enrollment)"

_arc_secret_6c="$(grep '^NODE_ARC_SECRET=' "$ENV_FILE" 2>/dev/null | head -1 \
                   | sed 's/^NODE_ARC_SECRET=//' | tr -d '"' || true)"
_db_url_6c="$(grep '^DATABASE_URL=' "$ENV_FILE" 2>/dev/null | head -1 \
               | sed 's/^DATABASE_URL=//' | tr -d '"' || true)"
# Use the KOJIE_NODE_ID just written to .env.offline — the certifier reads the
# same key, so the DB row node_id and the cert-upload node field always match.
_hub_node_id_6c="$(grep '^KOJIE_NODE_ID=' "$ENV_FILE" 2>/dev/null | head -1 \
                    | sed 's/^KOJIE_NODE_ID=//' | tr -d '"' || true)"
if [[ -z "$_hub_node_id_6c" ]]; then
  _hub_node_id_6c="$(hostname 2>/dev/null || echo 'hub')-hub"
fi
if [ "$STRICT_OFFLINE" = 1 ]; then
  [[ "$_arc_secret_6c" =~ ^[0-9a-f]{64}$ ]] ||
    die "Strict offline Hub enrollment requires a valid 32-byte NODE_ARC_SECRET."
  [[ "$_hub_node_id_6c" =~ ^[A-Za-z0-9._:-]{2,128}$ ]] ||
    die "Strict offline Hub enrollment requires a safe KOJIE_NODE_ID."
fi

if [[ -z "$_arc_secret_6c" ]]; then
  [ "$STRICT_OFFLINE" != 1 ] || die "Hub fleet enrollment failed: NODE_ARC_SECRET missing."
  warn "NODE_ARC_SECRET not found in $ENV_FILE — skipping DB enrollment"
  info "Re-run install-mac-hub.sh to generate and register the secret"
elif [[ -z "$_db_url_6c" ]]; then
  [ "$STRICT_OFFLINE" != 1 ] || die "Hub fleet enrollment failed: DATABASE_URL missing."
  warn "DATABASE_URL not set — cannot register NODE_ARC_SECRET in DB"
  info "Set DATABASE_URL in $ENV_FILE and re-run install-mac-hub.sh"
elif command -v psql >/dev/null 2>&1; then
  if psql -X -v ON_ERROR_STOP=1 -v node_id="$_hub_node_id_6c" \
    -v arc_secret="$_arc_secret_6c" -d "$_db_url_6c" >/dev/null 2>&1 <<'SQL'
    INSERT INTO wup_node_states
      (node_id, arc_hmac_secret, last_check_at, wl_id, current_version)
    VALUES (:'node_id', :'arc_secret', NOW(), 'hub', 'hub')
    ON CONFLICT (node_id) DO UPDATE SET
      arc_hmac_secret = EXCLUDED.arc_hmac_secret,
      last_check_at   = EXCLUDED.last_check_at
SQL
  then
    ok "Hub node '${_hub_node_id_6c}' enrolled — NODE_ARC_SECRET matches fleet DB"
    ok "Pi cert uploads signed with NODE_ARC_SECRET will be verified by this Hub"
  else
    [ "$STRICT_OFFLINE" != 1 ] ||
      die "Hub fleet enrollment failed: local PostgreSQL rejected NODE_ARC_SECRET registration."
    warn "psql enrollment failed — is Postgres running and DATABASE_URL correct?"
    info "Fix DATABASE_URL and re-run install-mac-hub.sh to complete enrollment"
    info "Without enrollment, POST /api/arc/node-cert will reject cert uploads (401)"
  fi
else
  [ "$STRICT_OFFLINE" != 1 ] || die "Hub fleet enrollment failed: psql unavailable."
  warn "psql not found — install PostgreSQL client tools to enable automatic enrollment"
  info "After psql is available, re-run install-mac-hub.sh to complete enrollment"
fi
}

# ── 7. Hub launchd plist (com.guardianposse.hub) ──────────────────────────────
if [ "$ALL_IN_ONE" = 1 ]; then
  [ -x /usr/bin/caffeinate ] ||
    { echo "ERROR: native caffeinate is required for all-in-one supervision." >&2; exit 1; }
  if ! grep -q '^GP_HUB_PROFILE=' "$ENV_FILE"; then
    printf '\nGP_HUB_PROFILE=all-in-one\n' >> "$ENV_FILE"
  fi
  _intelligence_mode="$(_read_env_value GP_HUB_INTELLIGENCE_MODE)"
  case "$_intelligence_mode" in
    "") printf 'GP_HUB_INTELLIGENCE_MODE=opportunistic\n' >> "$ENV_FILE" ;;
    offline|opportunistic) : ;;
    *) echo "ERROR: unsupported Hub intelligence mode; preserve and review .env.offline." >&2; exit 1 ;;
  esac
fi
source "$REPO_ROOT/scripts/offline/lib/mac-hub-power-profile.sh"
_hub_power_arguments="$(mac_hub_power_arguments "$ALL_IN_ONE")" ||
  { echo "ERROR: Hub power profile generation failed." >&2; exit 1; }
step "7. Hub autostart (launchd)"

# REAL_USER/REAL_UID/REAL_HOME were resolved before env provisioning so the
# document store and launchd agent always use the same Hub service account.
PLIST_DIR="${REAL_HOME}/Library/LaunchAgents"
PLIST_FILE="$PLIST_DIR/com.guardianposse.hub.plist"
LABEL="com.guardianposse.hub"
START_SH="$REPO_ROOT/scripts/offline/start.sh"
LOG_STREAM="$REPO_ROOT/scripts/offline/log-stream.mjs"
LOG_DIR="${REAL_HOME}/Library/Logs/Guardian Posse"
NODE_EXECUTABLE="$(command -v node)"

# Resolve Homebrew bin for the plist PATH
BREW_BIN="/opt/homebrew/bin"
[ -x "/usr/local/bin/brew" ] && BREW_BIN="/usr/local/bin"
# Preserve the selected, working Node and pnpm toolchain in the login service.
# A versioned Homebrew Node and a user-owned Corepack shim may not be in
# BREW_BIN; falling back to Homebrew's default can select incompatible versions.
NODE_BIN_DIR="$(dirname "$(command -v node)")"
PNPM_BIN_DIR="$(dirname "$(command -v pnpm)")"
SERVICE_PATH="${NODE_BIN_DIR}:${PNPM_BIN_DIR}:${BREW_BIN}:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"

mkdir -p "$PLIST_DIR"

# Bootout before rewriting so changes take effect on re-runs
# (launchctl bootout is the modern replacement for launchctl unload)
launchctl bootout "gui/${REAL_UID}" "$PLIST_FILE" 2>/dev/null || true

cat > "$PLIST_FILE" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
  "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${LABEL}</string>

  <key>ProgramArguments</key>
  <array>
    <string>${NODE_EXECUTABLE}</string>
    <string>${LOG_STREAM}</string>
    <string>${LOG_DIR}/launchd-hub.log</string>
    <string>--</string>
${_hub_power_arguments}
    <string>/bin/bash</string>
    <string>${START_SH}</string>
    <string>--no-open</string>
    <string>--keep-running-not-ready</string>
  </array>

  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>

  <!-- Ensure Homebrew, node, pnpm are on the PATH inside the service -->
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key>
    <string>${SERVICE_PATH}</string>
    <key>HOME</key>
    <string>${HOME}</string>
    <key>GP_LOG_DIR</key>
    <string>${LOG_DIR}</string>
  </dict>

  <key>WorkingDirectory</key>
  <string>${REPO_ROOT}</string>

  <key>StandardOutPath</key>
  <string>/dev/null</string>
  <key>StandardErrorPath</key>
  <string>/dev/null</string>
</dict>
</plist>
PLIST

# bootstrap gui/<uid> targets the user's GUI session — no root/LaunchDaemons confusion
launchctl enable "gui/${REAL_UID}/${LABEL}"
launchctl bootstrap "gui/${REAL_UID}" "$PLIST_FILE"
ok "Hub launchd service installed → $LABEL (user=${REAL_USER}  uid=${REAL_UID})"
info "Logs: ${LOG_DIR}/launchd-hub.log (bounded, with one rotated backup)"

# ── 7b. Tray app launchd plist (com.guardianposse.tray) ───────────────────────
step "7b. Electron startup policy"
MACOS_APP_DIR="$REPO_ROOT/scripts/offline/macos-app"
if [ "$TRAY_AUTOSTART" = 1 ]; then

MACOS_APP_DIR="$REPO_ROOT/scripts/offline/macos-app"
TRAY_PLIST_DIR="$PLIST_DIR"
TRAY_PLIST_FILE="$TRAY_PLIST_DIR/com.guardianposse.tray.plist"
TRAY_LABEL="com.guardianposse.tray"
ELECTRON_BIN="$MACOS_APP_DIR/node_modules/.bin/electron"

# Bootout before rewriting so changes take effect on re-runs
launchctl bootout "gui/${REAL_UID}" "$TRAY_PLIST_FILE" 2>/dev/null || true

cat > "$TRAY_PLIST_FILE" <<TRAY_PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"
  "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${TRAY_LABEL}</string>

  <key>ProgramArguments</key>
  <array>
    <string>${NODE_EXECUTABLE}</string>
    <string>${LOG_STREAM}</string>
    <string>${LOG_DIR}/launchd-tray.log</string>
    <string>--</string>
    <string>${ELECTRON_BIN}</string>
    <string>${MACOS_APP_DIR}</string>
  </array>

  <key>RunAtLoad</key>
  <true/>

  <!-- Restart the tray app if it exits unexpectedly (e.g. crash) -->
  <key>KeepAlive</key>
  <dict>
    <key>SuccessfulExit</key>
    <false/>
  </dict>

  <!-- Delay startup so the hub API is listening before the tray app connects -->
  <key>ThrottleInterval</key>
  <integer>10</integer>

  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key>
    <string>${SERVICE_PATH}</string>
    <key>HOME</key>
    <string>${REAL_HOME}</string>
  </dict>

  <key>WorkingDirectory</key>
  <string>${MACOS_APP_DIR}</string>

  <key>StandardOutPath</key>
  <string>/dev/null</string>
  <key>StandardErrorPath</key>
  <string>/dev/null</string>
</dict>
</plist>
TRAY_PLIST

ok "Tray app launchd service installed → $TRAY_LABEL (will auto-start on boot)"
info "Tray logs: ${LOG_DIR}/launchd-tray.log (bounded, with one rotated backup)"
else
  # Only future login policy changes. Do not kill an existing Electron instance
  # that might still own children from an older installation.
  if [ "$(id -u)" = "$REAL_UID" ]; then
    HOME="$REAL_HOME" "$NODE_EXECUTABLE" "$REPO_ROOT/scripts/offline/configure-mac-hub-startup.cjs" --apply ||
      die "Manual Electron startup policy could not be safely applied."
  else
    sudo -u "$REAL_USER" env HOME="$REAL_HOME" PATH="$SERVICE_PATH" \
      "$NODE_EXECUTABLE" "$REPO_ROOT/scripts/offline/configure-mac-hub-startup.cjs" --apply ||
      die "Manual Electron startup policy could not be safely applied."
  fi
  ok "Hub remains automatic; Electron is manual. Existing Electron is left running."
fi

# ── 8. Formal verification (optional) ─────────────────────────────────────────
HARNESS="$REPO_ROOT/scripts/spiderclaw-pi/install-isabelle-harness.sh"
if [ "$WITH_ISABELLE" = 1 ] && [ ! -f "$HARNESS" ]; then
  warn "Required Isabelle evaluation entrypoint is missing; installation is not accepted."
  exit 1
elif [ -f "$HARNESS" ]; then
  step "8. Formal verification (Isabelle)"
  if [ "$WITH_ISABELLE" = 1 ]; then
    info "Running required pre-staged Isabelle2024 kernel and SMT checks (no provisioning)."
    GP_STRICT_OFFLINE="$STRICT_OFFLINE" GP_SOURCE_ROOT="$REPO_ROOT" bash "$HARNESS" --offline || {
      warn "Required Isabelle verification failed; installation is not accepted."
      exit 1
    }
  else
    info "Running lightweight source-audit + SMT check..."
    GP_STRICT_OFFLINE="$STRICT_OFFLINE" GP_SOURCE_ROOT="$REPO_ROOT" bash "$HARNESS" --skip-proofs --offline || warn "Lightweight evaluation failed; proof readiness remains unverified."
  fi
fi

# ── 8b. macOS Application Firewall — open hub service ports ───────────────────
# Without this step the Application Firewall blocks all inbound LAN connections
# to the hub services even though they are bound to 0.0.0.0, producing the
# symptom "service appears up locally but Pi nodes / LAN clients can't reach it".
step "8b. macOS Firewall — opening hub ports for LAN access"

FIREWALL_CMD="/usr/libexec/ApplicationFirewall/socketfilterfw"
FW_STATE="$($FIREWALL_CMD --getglobalstate 2>/dev/null || true)"
if echo "$FW_STATE" | grep -qi "enabled"; then
  info "Application Firewall is active — adding exceptions for hub processes"

  # Resolve binaries that run the hub services
  _FW_NODE="$(command -v node 2>/dev/null || true)"
  [[ -z "$_FW_NODE" ]] && _FW_NODE="$(ls /opt/homebrew/bin/node /usr/local/bin/node 2>/dev/null | head -1 || true)"

  _FW_PNPM="$(command -v pnpm 2>/dev/null || true)"
  _FW_OLLAMA="$(command -v ollama 2>/dev/null || true)"

  _fw_add() {
    local bin="$1" name="$2"
    [[ -z "$bin" || ! -x "$bin" ]] && { warn "  $name binary not found — skipping"; return; }
    $FIREWALL_CMD --add "$bin"       >/dev/null 2>&1 && \
    $FIREWALL_CMD --unblockapp "$bin" >/dev/null 2>&1 && \
    ok  "  Firewall exception: $name  ($bin)" || \
    warn "  Could not set exception for $name — run installer with sudo, or run:"$'\n'"      sudo bash scripts/offline/verify-hub-ports.sh --fix"
  }

  _fw_add "$_FW_NODE"   "Node.js  (API server + Nucleus encoder/decoder)"
  _fw_add "$_FW_PNPM"   "pnpm     (Guardian QS dev server)"
  _fw_add "$_FW_OLLAMA" "Ollama   (local AI)"

  # Disable stealth mode so Pi nodes can ping the hub
  $FIREWALL_CMD --setstealthmode off >/dev/null 2>&1 && \
    ok "  Stealth mode disabled (Pi nodes can reach hub)" || true

else
  ok "Application Firewall is inactive — no exceptions needed"
fi

info "Run  bash scripts/offline/verify-hub-ports.sh  to confirm all ports are LAN-reachable"

# ── 9. Detect local IP + write hub-info.env ────────────────────────────────────
step "9. Network detection — Pi connection info"

export GP_ADVERTISE_IP="$HUB_IP_OVERRIDE"
export GP_NETWORK_INTERFACE="$NETWORK_INTERFACE"
export GP_NETWORK_SUBNET="$NETWORK_SUBNET"
export GP_ADVERTISE_HOST="$ADVERTISE_HOST"
HUB_IP="$(gp_network_select_ipv4)" || die "No usable DHCP/LAN address found. Use --hub-ip, --network-interface, or --network-subnet."
HUB_ADVERTISE_HOST="$(gp_network_advertised_host)"
HUB_URL="http://${HUB_ADVERTISE_HOST}:${HUB_PORT}"
if [ -n "$HUB_IP_OVERRIDE" ] && ! gp_network_has_local_ipv4 "$HUB_IP"; then
  warn "Advertised Hub IP $HUB_IP is not active on any local IPv4 interface. A saved Mac network profile is not proof that the wired link is up."
  info "Check the wired service and peer route with scripts/offline/check-mac-hub-wired.sh before giving this URL to Pis."
fi

# Write hub-info.env — copy this file to each Pi or paste the commands below
cat > "$HUB_INFO_FILE" <<HUBENV
# Guardian Posse™ — Hub Connection Info
# Generated: $(date -u +"%Y-%m-%dT%H:%M:%SZ")
# Hub machine: $(hostname)
#
# Source this file on each Pi before running the Pi installer, or pass
# HUB_URL directly as shown in the commands below.
#
HUB_URL=${HUB_URL}
HUB_IP=${HUB_IP}
HUB_PORT=${HUB_PORT}
HUB_HOSTNAME=${HUB_ADVERTISE_HOST}
HUB_NETWORK_MODE=dhcp
HUB_NETWORK_INTERFACE=${NETWORK_INTERFACE}
HUB_NETWORK_SUBNET=${NETWORK_SUBNET}
HUBENV
ok "hub-info.env written → $HUB_INFO_FILE"

# Publish the LAN API address into the grid's static bundle immediately. The
# launchd-managed start.sh may have started before hub-info.env existed; it
# also runs this same helper after the grid build completes.
if ! bash "$REPO_ROOT/scripts/offline/publish-hub-lan-config.sh" "$REPO_ROOT" "$HUB_PORT"; then
  info "Pi Fleet LAN URL will remain unavailable until valid Hub network info is written"
fi

assert_hub_document_store

# ── Common installation readiness gate + receipt ──────────────────────────────
# launchd only confirms that it accepted the plist.  Do not treat that as a
# running Hub: every required local domain below must answer a bounded live
# probe before this installer may describe the Mac Hub as ready.
step "10. Installation readiness gate"
DASHBOARD_URL="http://${HUB_ADVERTISE_HOST}:5173"
API_HEALTH="http://localhost:${HUB_PORT}/health"
RECEIPT_PATH="${GP_INSTALLATION_RECEIPT_PATH:-$REPO_ROOT/.guardian-posse/installation-readiness.json}"
RECEIPT_CONFIG=""
EXPECTED_ARCHITECTURE="darwin/$(uname -m)"
READY_MODEL="$OLLAMA_MODEL"

_poll_url() {
  local url="$1" attempts="${2:-30}" attempt
  for attempt in $(seq 1 "$attempts"); do
    curl -sf --connect-timeout 2 --max-time 3 "$url" >/dev/null 2>&1 && return 0
    sleep 1
  done
  return 1
}

_poll_postgresql() {
  local attempt
  for attempt in $(seq 1 20); do
    pg_isready >/dev/null 2>&1 && return 0
    sleep 1
  done
  return 1
}

_poll_model() {
  local attempt
  for attempt in $(seq 1 20); do
    _ollama_model_installed "$READY_MODEL" && return 0
    sleep 1
  done
  return 1
}

_poll_gov_rnd() {
  # This availability probe does not prove Pi installation, standalone SpiderClaw activation, or defense-case enforcement.
  local attempt
  for attempt in $(seq 1 20); do
    if curl -sf --connect-timeout 2 --max-time 3 \
      "http://localhost:${HUB_PORT}/api/spiderclaw/field/status" |
      node "$REPO_ROOT/scripts/offline/check-spiderclaw-field-status.mjs" --ready; then
      return 0
    fi
    sleep 1
  done
  return 1
}

_poll_spiderclaw_journal() {
  local attempt
  for attempt in $(seq 1 20); do
    if curl -sf --connect-timeout 2 --max-time 3 \
      "http://localhost:${HUB_PORT}/api/spiderclaw/governance/journal/verify" |
      node -e 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{try{const r=JSON.parse(s);process.exit(r.valid===true?0:1)}catch{process.exit(1)}})'; then
      return 0
    fi
    sleep 1
  done
  return 1
}

_poll_audit_storage() {
  local attempt
  for attempt in $(seq 1 20); do
    if curl -sf --connect-timeout 2 --max-time 3 \
      "http://localhost:${HUB_PORT}/api/log-agg/install-readiness" |
      node -e 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>{try{const r=JSON.parse(s);process.exit(r.ok&&r.checks?.eventStore&&r.checks?.writeOnceArchive?0:1)}catch{process.exit(1)}})'; then
      return 0
    fi
    sleep 1
  done
  return 1
}

info "Polling all required Hub domains (bounded retries)..."
_api_ready=false; _postgres_ready=false; _encoder_ready=false; _decoder_ready=false
_ollama_ready=false; _model_ready=false; _gov_ready=false; _spiderclaw_journal_ready=false
_audit_ready=false; _web_ready=true
_poll_url "$API_HEALTH" 45 && _api_ready=true
_poll_postgresql && _postgres_ready=true
if [ "$_api_ready" = true ] && [ "$_postgres_ready" = true ] && command -v psql >/dev/null 2>&1; then
  _fleet_table_ready=false
  for _ in $(seq 1 30); do
    if psql -X -v ON_ERROR_STOP=1 -d "$DATABASE_URL" \
      -c 'SELECT 1 FROM wup_node_states LIMIT 0' >/dev/null 2>&1; then
      _fleet_table_ready=true
      break
    fi
    sleep 1
  done
  if [ "$_fleet_table_ready" = true ]; then
    enroll_hub_fleet_secret
  else
    [ "$STRICT_OFFLINE" != 1 ] || die "Hub fleet table unavailable after API startup; enrollment refused."
    warn "Hub fleet table unavailable after API startup; Hub node not enrolled"
  fi
else
  [ "$STRICT_OFFLINE" != 1 ] || die "Hub API/Postgres/psql unavailable; fleet enrollment refused."
  warn "Hub API/Postgres/psql unavailable; Hub node not enrolled"
fi
_poll_url "http://localhost:7340/health" 30 && _encoder_ready=true
_poll_url "http://localhost:7341/health" 30 && _decoder_ready=true
_poll_url "http://localhost:11434/api/version" 30 && _ollama_ready=true
_poll_model && _model_ready=true
_poll_gov_rnd && _gov_ready=true
_poll_spiderclaw_journal && _spiderclaw_journal_ready=true
_poll_audit_storage && _audit_ready=true

# start.sh serves every Hub web artifact unless CORE_ONLY is explicitly set.
# The Mac Hub launchd plist does not set CORE_ONLY, so each surface is required.
WEB_SURFACES=(
  "http://localhost:5173"
  "http://localhost:5174/forward-plan-engine/"
  "http://localhost:5176/guardianposse-grid/"
  "http://localhost:5177/guardian-crm/"
  "http://localhost:5178/verified-legal-ai/"
  "http://localhost:5179/ai-governance-evidence/"
  "http://localhost:5180/kojie-tools/"
  "http://localhost:5181/talent-scout/"
  "http://localhost:5182/sovereign-wl-composer/"
  "http://localhost:5183/lsoa-desktop-agent/"
  "http://localhost:5184/autospec/"
)
if [ -f "$REPO_ROOT/scripts/jacob/packaging-inputs.cjs" ]; then
  # Complete unified source was checked before host operations above.
  WEB_SURFACES=("http://localhost:${GUARDIAN_PORT:-5173}/jacob")
fi
for _web_surface in "${WEB_SURFACES[@]}"; do
  if ! _poll_url "$_web_surface" 30; then
    _web_ready=false
  fi
done

# Write through the common receipt contract, rather than inferring readiness
# from launchd or from the dashboard alone.  Node constructs JSON so model tags,
# versions, and source-tree release names cannot corrupt the receipt config.
_native_security_ready=false
_native_security_report=""
if [ "$ALL_IN_ONE" = 1 ]; then
  mkdir -p "$REPO_ROOT/.guardian-posse"
  _native_security_report="$REPO_ROOT/.guardian-posse/native-security.$(date -u +%Y%m%dT%H%M%SZ).json"
  _security_rc=0
  node "$REPO_ROOT/scripts/offline/collect-mac-hub-security.mjs" \
    --service-uid "$REAL_UID" --output "$_native_security_report" >/dev/null || _security_rc=$?
  case "$_security_rc" in
    0) _native_security_ready=true ;;
    20) warn "Native security/power baseline has failed or unknown checks; no corrective changes were made." ;;
    *) echo "ERROR: native security observations could not be retained." >&2; exit 21 ;;
  esac
  info "Native security observations: $_native_security_report"
fi
export ALL_IN_ONE _native_security_ready
RECEIPT_CONFIG="$(mktemp "${TMPDIR:-/tmp}/gp-mac-hub-receipt.XXXXXX.json")"
_release_version="$(git -C "$REPO_ROOT" describe --tags --always 2>/dev/null || echo "source-tree")"
_bundle_digest="$(shasum -a 256 "$REPO_ROOT/pnpm-lock.yaml" 2>/dev/null | awk '{print $1}' || echo "unavailable")"
export _api_ready _postgres_ready _encoder_ready _decoder_ready _ollama_ready _model_ready
export _gov_ready _spiderclaw_journal_ready _audit_ready _web_ready _release_version _bundle_digest EXPECTED_ARCHITECTURE
export READY_MODEL HUB_PORT REPO_ROOT
export EXPECTED_SOURCE_COMMIT
if ! node - "$RECEIPT_CONFIG" <<'NODE'
const fs = require("fs");
const cp = require("child_process");
const env = process.env;
const yes = (name) => env[name] === "true";
const version = (command) => {
  try { return cp.execSync(command, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); }
  catch { return "unavailable"; }
};
const nucleusVersion = (() => {
  try { return JSON.parse(fs.readFileSync(`${env.REPO_ROOT}/lib/nucleus-sdk/package.json`, "utf8")).version; }
  catch { return "unavailable"; }
})();
const config = {
  installer: "mac-hub-installer",
  releaseVersion: env._release_version,
  bundleDigest: `sha256:${env._bundle_digest}`,
  targetArchitecture: env.EXPECTED_ARCHITECTURE,
  componentVersions: {
    deploymentProfile: env.ALL_IN_ONE === "1" ? "all-in-one" : "standard-hub",
    piDependency: "OPTIONAL: local Hub services do not require Pi presence",
    nativeSecurity: env.ALL_IN_ONE === "1"
      ? yes("_native_security_ready") ? "OBSERVED_PASS: not containment or mission acceptance" : "NOT_READY: failed or unknown native security/power observations"
      : "NOT_MEASURED: all-in-one profile not selected",
    sourceCommit: env.EXPECTED_SOURCE_COMMIT || "UNPINNED",
    api: env._release_version, node: version("node -v"), pnpm: version("pnpm -v"),
    postgresql: version("psql --version"), nucleus: nucleusVersion,
    ollama: version("ollama --version"), model: env.READY_MODEL,
    spiderclawRuntime: yes("_gov_ready") ? "integrated-mac-hub-api" : "NOT_READY: integrated SpiderClaw identity/status prerequisites are incomplete",
    spiderclawGovernanceJournal: yes("_spiderclaw_journal_ready") ? "VERIFIED_HASH_LINKED_LOCAL_ONLY" : "NOT_READY: local governance journal did not verify",
    spiderclawSeparateDaemon: "NOT_INSTALLED: Mac Hub uses its integrated API; no colliding standalone daemon was started",
    spiderclawGovernedAction: "NOT_READY: no operator-authorized signed action was executed by installation",
    spiderclawReceiptBridge: "NOT_READY: no owner-bound receipt relay was configured or acknowledged",
    spiderclawEffectiveEnforcement: "NOT_MEASURED",
    spiderclawLocalRuntimeAvailability: yes("_gov_ready") && yes("_spiderclaw_journal_ready")
      ? "AVAILABLE: integrated API identity prerequisites and local hash-linked journal verified"
      : "NOT_READY: integrated API identity prerequisites or local hash-linked journal did not verify",
    spiderclawGovernedInstallationAcceptance: "NOT_READY: no signed operator-authorized action or owner-bound receipt relay acknowledgement was verified",
  },
  dependencies: [
    { name: "node", required: true, present: version("command -v node") !== "unavailable" },
    { name: "pnpm", required: true, present: version("command -v pnpm") !== "unavailable" },
    { name: "postgresql", required: true, present: version("command -v psql") !== "unavailable" },
    { name: "ollama", required: true, present: version("command -v ollama") !== "unavailable" },
  ],
  readiness: {
    ...(env.ALL_IN_ONE === "1" ? {
      nativeSecurity: { required: true, ready: yes("_native_security_ready"),
        detail: "Native FileVault, firewall, stealth, SIP, Gatekeeper, AC power and Hub-owned caffeinate assertions; not effective containment." },
    } : {}),
    api: { required: true, ready: yes("_api_ready"), detail: "API health endpoint.", endpoint: `http://localhost:${env.HUB_PORT}/health` },
    postgresql: { required: true, ready: yes("_postgres_ready"), detail: "PostgreSQL accepted a live readiness probe." },
    nucleusEncoder: { required: true, ready: yes("_encoder_ready"), detail: "Nucleus encoder health endpoint.", endpoint: "http://localhost:7340/health" },
    nucleusDecoder: { required: true, ready: yes("_decoder_ready"), detail: "Nucleus decoder health endpoint.", endpoint: "http://localhost:7341/health" },
    ollama: { required: true, ready: yes("_ollama_ready"), detail: "Ollama version endpoint.", endpoint: "http://localhost:11434/api/version" },
    model: { required: true, ready: yes("_model_ready"), detail: "Configured local model is listed by Ollama." },
    govRnd: { required: true, ready: false, detail: "Governed installation acceptance is NOT_READY: no signed operator-authorized action was executed and no owner-bound receipt relay acknowledgement was verified. Local runtime availability is reported separately." },
    auditStorage: { required: true, ready: yes("_audit_ready"), detail: "Governance event store and write-once archive are initialized." },
    webSurfaces: { required: true, ready: yes("_web_ready"), detail: "Guardian QS and every required Hub web surface responded." },
  },
};
fs.writeFileSync(process.argv[2], `${JSON.stringify(config)}\n`, { mode: 0o600 });
NODE
then
  rm -f "$RECEIPT_CONFIG"
  echo "ERROR: installation receipt configuration could not be created." >&2
  exit 21
fi
if ! node "$REPO_ROOT/scripts/offline/installation-receipt.mjs" write \
  --config "$RECEIPT_CONFIG" --output "$RECEIPT_PATH" >/dev/null; then
  rm -f "$RECEIPT_CONFIG"
  echo "ERROR: installation receipt could not be written: $RECEIPT_PATH" >&2
  exit 21
fi
rm -f "$RECEIPT_CONFIG"

if [ "$PRODUCTION_BASELINE" = 1 ]; then
  _baseline_report="${RECEIPT_PATH}.baseline.$(date -u +%Y%m%dT%H%M%SZ).json"
  _baseline_rc=0
  node "$REPO_ROOT/scripts/offline/verify-mac-hub-baseline.mjs" \
    --root "$REPO_ROOT" --expected-source-commit "$EXPECTED_SOURCE_COMMIT" \
    --receipt "$RECEIPT_PATH" --output "$_baseline_report" >/dev/null || _baseline_rc=$?
  [ "$_baseline_rc" -eq 20 ] ||
    { echo "ERROR: production baseline could not be collected; installation remains NOT_READY." >&2; exit 21; }
  info "Read-only baseline: $_baseline_report (NOT_READY; not mission approval)."
fi

set +e
node "$REPO_ROOT/scripts/offline/verify-installation-receipt.mjs" verify \
  --file "$RECEIPT_PATH" --expected-architecture "$EXPECTED_ARCHITECTURE" >/dev/null
_receipt_verify_rc=$?
set -e
if [ "$_receipt_verify_rc" -eq 1 ]; then
  echo "ERROR: installation receipt verification failed: $RECEIPT_PATH" >&2
  exit 21
fi
if [ "$_receipt_verify_rc" -ne 0 ]; then
  echo "ERROR: installation is NOT_READY; see $RECEIPT_PATH" >&2
  exit 20
fi
ok "All required Hub domains passed — receipt verified."
info "Opening Guardian QS dashboard..."
open "$DASHBOARD_URL" 2>/dev/null || true

# Optional local fleet observation. Never turns a Hub readiness receipt into
# Pi readiness; physically connected Pis may not be enrolled with this Hub.
step "Local signed Pi fleet visibility"
GP_PI_FLEET_DB_URL="$_db_url_6c" bash "$REPO_ROOT/scripts/offline/pi-fleet-local-report.sh"

# ── 11. Menu-bar tray app (Electron) ──────────────────────────────────────────
step "11. Menu-bar tray app"

MACOS_APP_DIR="$REPO_ROOT/scripts/offline/macos-app"
ELECTRON_BIN="$MACOS_APP_DIR/node_modules/.bin/electron"

if [ ! -f "$ELECTRON_BIN" ]; then
  if [ "$STRICT_OFFLINE" = 1 ]; then
    die "Strict offline mode will not install Electron dependencies; install them from approved local media and re-run."
  else
    info "Installing Electron app dependencies (first run)..."
    npm install --prefix "$MACOS_APP_DIR" --prefer-offline \
      || warn "npm install for tray app failed — run manually: cd $MACOS_APP_DIR && npm install"
  fi
fi

if [ -f "$ELECTRON_BIN" ] && [ "$TRAY_AUTOSTART" = 1 ]; then
  # Re-bootstrap now that the executable exists. launchd owns process startup
  # and stdout handling; do not launch a second unbounded nohup copy here.
  launchctl bootout "gui/${REAL_UID}" "$TRAY_PLIST_FILE" 2>/dev/null || true
  launchctl enable "gui/${REAL_UID}/${TRAY_LABEL}" ||
    die "Could not enable the explicitly requested Electron login service."
  if launchctl bootstrap "gui/${REAL_UID}" "$TRAY_PLIST_FILE"; then
    ok "Menu-bar tray LaunchAgent started — Guardian Posse icon will appear shortly"
    info "Tray logs: ${LOG_DIR}/launchd-tray.log (bounded, with one rotated backup)"
  else
    warn "Could not bootstrap the tray LaunchAgent; inspect launchd status and retry."
  fi
elif [ "$TRAY_AUTOSTART" = 0 ]; then
  ok "Electron is manual; launch it only when needed."
  info "Open with the existing working toolchain: cd \"$MACOS_APP_DIR\" && npm start"
else
  warn "Electron binary not found — tray app not launched."
  warn "Install manually: cd $MACOS_APP_DIR && npm install && npm start"
fi

# ── Done ──────────────────────────────────────────────────────────────────────
if [ -f "$REPO_ROOT/scripts/offline/post-install-check.sh" ]; then
  HUB_PORT="$HUB_PORT" bash "$REPO_ROOT/scripts/offline/post-install-check.sh" "$ENV_FILE" || true
fi
sep
echo
echo -e "${BLD}${GRN}  ✓  Mac Hub ready.${RST}"
echo
echo -e "${BLD}  Dashboard (Guardian QS):${RST}"
echo -e "  ${CYN}${DASHBOARD_URL}${RST}  ← opens in your browser now"
echo
echo -e "${BLD}  API + services:${RST}"
echo -e "  Hub API:     ${CYN}${HUB_URL}${RST}"
echo -e "  API health:  ${HUB_URL}/api/health"
echo -e "  Logs:        ${LOG_DIR}/launchd-hub.log (+ one bounded rotated backup)"
echo -e "  Model:       ${OLLAMA_MODEL} (Ollama · Apple Silicon)"
echo
echo -e "${BLD}  Tip — to reopen the dashboard any time:${RST}"
echo -e "  ${CYN}open ${DASHBOARD_URL}${RST}"
echo
echo -e "${BLD}  Menu-bar tray app:${RST}"
echo -e "  The Guardian Posse icon is already in your menu bar."
echo -e "  Tray logs: ${LOG_DIR}/launchd-tray.log (+ one bounded rotated backup)"
echo -e "  To relaunch manually: ${CYN}cd scripts/offline/macos-app && npm start${RST}"
echo
echo -e "${BLD}  Pi Node Connection Commands${RST}"
echo -e "  Copy and run on each Raspberry Pi (replace NODE_ID as needed):"
echo
echo -e "  ${BLD}Pi Field Node (direct sensor / data source):${RST}"
echo -e "  ${CYN}bash scripts/pi-telemetry/install-field-agent.sh \\${RST}"
echo -e "  ${CYN}    --hub-url=${HUB_URL} \\${RST}"
echo -e "  ${CYN}    --node-id=pi-field-1${RST}"
echo
echo -e "  ${BLD}Pi Relay Node (mesh bridge — forwards to hub):${RST}"
echo -e "  ${CYN}bash scripts/pi-telemetry/install-relay-agent.sh \\${RST}"
echo -e "  ${CYN}    --hub-url=${HUB_URL}${RST}"
echo
echo -e "  ${BLD}ARCS Certification (on each Pi, after install):${RST}"
echo -e "  ${CYN}HUB_URL=${HUB_URL} bash scripts/arc/certify-pi-node.sh${RST}"
echo
echo -e "  ${BLD}Separate SpiderClaw Pi installation:${RST}"
echo -e "  Build and verify an ARM64 Pi bundle, transfer it and its checksum/manifest"
echo -e "  to the intended Pi, then run the Pi installer there (never on this Mac):"
echo -e "  ${CYN}sudo bash install.sh --bundle=<local-archive> --bundle-sha256=<local-sha256> --bundle-manifest=<local-manifest>${RST}"
echo -e "  Hub SpiderClaw field status checks Hub-local prerequisites only; Pi activation"
echo -e "  requires separate on-device verification and operator acceptance."
echo
echo -e "${BLD}  Apple Silicon MLX fine-tuning (M5 Max — optional):${RST}"
echo -e "  ${CYN}bash scripts/offline/mlx-lora-finetune.sh${RST}"
echo -e "  (Uses Metal GPU acceleration — generates domain-specific LoRA adapters)"
echo
echo -e "${BLD}  To remove hub autostart:${RST}"
echo -e "  bash scripts/offline/install-mac-hub.sh --remove-autostart"
echo
sep
echo -e "  hub-info.env → ${HUB_INFO_FILE}"
echo -e "  Copy to each Pi: scp ${HUB_INFO_FILE} pi@<PI_IP>:~/hub-info.env"
sep
echo

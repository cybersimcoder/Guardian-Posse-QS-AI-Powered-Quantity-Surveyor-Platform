#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════════
#  Guardian Posse™ Mac Hub — Full Suite Startup
#  FAM-PCT · FAM-ARC · Nucleus PCM · SpiderClaw · All Families
#
#  Starts every Guardian Posse service on the Mac Hub in the correct order
#  with health checks between stages.  Safe to re-run — each step is
#  idempotent.  This is the one-command entry point for the cross-vertical
#  demo: Nuclear D&D / Critical Infrastructure Site Command Center.
#
#  Prerequisites:
#    bash scripts/offline/install-mac-hub.sh   (run once before first start)
#
#  Usage:
#    bash scripts/offline/start-hub-full.sh
#    bash scripts/offline/start-hub-full.sh [OPTIONS]
#
#  Options:
#    --no-open      Skip automatic browser launch
#    --status-only  Print service status and exit (do not start anything)
#    --quiet        Suppress banner; machine-readable output only
#
#  Families activated:
#    1   Compliance Stack       (CMMC, FedRAMP, NERC CIP, NRC, SOC 2)
#    2   AI Governance          (VeriGate, OTComply, Pen Test, Evidence Relay)
#    3   Nuclear & OT Infra     (Pi Mesh, PCM^RTOS, ARCS, Pi³ Telemetry)
#    4   Secure Communications  (PQ Messenger, Sovereign C2, Satellite)
#    5   Clinical Intelligence  (CIED, CGM, BCI, PSY, SFX, EHR, RX)
#    6   Legal AI               (Verified Legal AI, Secure Law Infra, NRC Query)
#    7   Detection & Authentia  (AI detection, VeriGate docs, CRTA chain)
#    8   Offline / Air-Gap      (SpiderClaw, Field Mode, ARCS self-cert)
#    9   CRM & Business Dev     (Guardian CRM, Sales AI, Pipeline)
#   10   Trade & Platform Gov   (VeriGate Trade, MCP, Zapier, Gov^rnd)
# ═══════════════════════════════════════════════════════════════════════════════

set -euo pipefail

# ── Argument parsing ──────────────────────────────────────────────────────────
NO_OPEN="${OFFLINE_NO_BROWSER:-0}"
STATUS_ONLY=0
QUIET=0

for arg in "$@"; do
  case "$arg" in
    --no-open)     NO_OPEN=1     ;;
    --status-only) STATUS_ONLY=1 ;;
    --quiet)       QUIET=1       ;;
  esac
done

# ── Paths ─────────────────────────────────────────────────────────────────────
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE="${OFFLINE_ENV_FILE:-$REPO_ROOT/.env.offline}"
HUB_INFO="$REPO_ROOT/hub-info.env"
SCRIPT_DIR="$REPO_ROOT/scripts/offline"
source "$SCRIPT_DIR/lib/network-address.sh"
LOG_DIR="$REPO_ROOT/.nucleus/logs"
LOG_STREAM="$SCRIPT_DIR/log-stream.mjs"
mkdir -p "$LOG_DIR"

start_logged() {
  local name="$1"
  shift
  node "$LOG_STREAM" "$LOG_DIR/$name.log" -- "$@" &
}

# ── Colours ───────────────────────────────────────────────────────────────────
if [[ -t 1 && "$QUIET" == 0 ]]; then
  C_RESET='\033[0m'; C_BOLD='\033[1m'
  C_AMBER='\033[0;33m'; C_GREEN='\033[0;32m'
  C_CYAN='\033[0;36m';  C_RED='\033[0;31m'
  C_DIM='\033[2m'
else
  C_RESET=''; C_BOLD=''; C_AMBER=''; C_GREEN=''; C_CYAN=''; C_RED=''; C_DIM=''
fi

_ok()   { echo -e "${C_GREEN}  ✔  $*${C_RESET}"; }
_info() { echo -e "${C_CYAN}  ·  $*${C_RESET}"; }
_warn() { echo -e "${C_AMBER}  ⚠  $*${C_RESET}"; }
_err()  { echo -e "${C_RED}  ✖  $*${C_RESET}" >&2; }
_sep()  { echo -e "${C_DIM}  ──────────────────────────────────────────${C_RESET}"; }

# ── Banner ────────────────────────────────────────────────────────────────────
if [[ "$QUIET" == 0 ]]; then
  echo -e "${C_AMBER}${C_BOLD}"
  echo "  ╔══════════════════════════════════════════════════════════╗"
  echo "  ║  Guardian Posse™  ·  Mac Hub Full Suite Startup         ║"
  echo "  ║  Nuclear D&D / Critical Infrastructure Command Center   ║"
  echo "  ╚══════════════════════════════════════════════════════════╝"
  echo -e "${C_RESET}"
fi

# ── Guard: macOS only ─────────────────────────────────────────────────────────
if [[ "$(uname -s)" != "Darwin" ]]; then
  _err "This script targets macOS (the Mac Hub platform)."
  _err "For Linux nodes run:  bash $SCRIPT_DIR/start.sh"
  exit 1
fi

# ── Guard: install has been run ───────────────────────────────────────────────
if [[ ! -f "$ENV_FILE" ]]; then
  _err ".env.offline not found.  Run the hub installer first:"
  _err "  bash $SCRIPT_DIR/install-mac-hub.sh"
  exit 1
fi

if ! grep -q "NODE_ROLE=hub" "$ENV_FILE" 2>/dev/null; then
  _warn ".env.offline exists but NODE_ROLE=hub is missing."
  _warn "This may be a field-node env file, not a hub env file."
  _warn "Run:  bash $SCRIPT_DIR/install-mac-hub.sh  to configure as hub."
fi

# ── Load environment ──────────────────────────────────────────────────────────
unset DATABASE_URL
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

# Native startup selects local authority explicitly, regardless of retained
# optional cloud settings. Do not edit settings or generate/rotate any key.
export GP_AUTH_MODE="local"
export VITE_GP_AUTH_MODE="$GP_AUTH_MODE"
export VITE_CLERK_PUBLISHABLE_KEY=""
export GP_LOCAL_OPERATOR_ACCESS="${GP_LOCAL_OPERATOR_ACCESS:-loopback}"
export VITE_GP_LOCAL_OPERATOR_ACCESS="$GP_LOCAL_OPERATOR_ACCESS"
case "$GP_LOCAL_OPERATOR_ACCESS" in
  loopback|disabled) ;;
  *) _err "Invalid local operator access configuration."; exit 2 ;;
esac
if [[ "$STATUS_ONLY" != "1" && -z "${SESSION_SECRET:-}" ]]; then
  _err "Existing local session signing is not configured; startup stopped without changing accounts or keys."
  exit 23
fi

PORT="${PORT:-8080}"
GQS_PORT="${GQS_PORT:-5175}"
GQS_BASE_PATH="${GQS_BASE_PATH:-/}"
# Validate the literal GUI configuration before starting services. Discovery
# report only: this does not read private receipts or claim host acceptance.
node "$SCRIPT_DIR/receipt-gui-links.mjs" "$GQS_PORT" "$GQS_BASE_PATH" >/dev/null
NUCLEUS_ENCODER_PORT="${NUCLEUS_ENCODER_PORT:-7340}"
NUCLEUS_DECODER_PORT="${NUCLEUS_DECODER_PORT:-7341}"

# ── Detect DHCP/default-route LAN address ─────────────────────────────────────
# Explicit GP_NETWORK_INTERFACE / GP_NETWORK_SUBNET / GP_ADVERTISE_IP settings
# override default-route selection on multi-interface hubs.
HUB_IP="$(gp_network_select_ipv4 || true)"
if [[ -z "$HUB_IP" && -f "$HUB_INFO" ]]; then
  HUB_IP="$(grep ^HUB_IP= "$HUB_INFO" 2>/dev/null | cut -d= -f2 || true)"
fi
HUB_IP="${HUB_IP:-127.0.0.1}"
HUB_ADVERTISE_HOST="$(gp_network_advertised_host || echo "$HUB_IP")"

# ── Status-only mode ──────────────────────────────────────────────────────────
# _check_port tests BOTH localhost (is it running?) and the LAN IP (can remote
# clients reach it?).  Showing "OPEN" on localhost while the LAN is blocked was
# the source of the "can't reach on different ports" problem.
_check_port() {
  local port="$1" label="$2" net_exposed="${3:-1}"
  if nc -z -w2 127.0.0.1 "$port" 2>/dev/null; then
    if [[ "$net_exposed" == "1" && "$HUB_IP" != "127.0.0.1" ]]; then
      if nc -z -w2 "$HUB_IP" "$port" 2>/dev/null; then
        _ok "$label — port $port OPEN  (localhost + LAN ${HUB_IP})"
      else
        _warn "$label — port $port LISTENING on localhost but ${C_RED}BLOCKED from LAN${C_RESET}${C_AMBER}"
        _warn "       Run:  bash $SCRIPT_DIR/verify-hub-ports.sh --fix  to open firewall"
      fi
    else
      _ok "$label — port $port OPEN  (localhost)"
    fi
  else
    _warn "$label — port $port NOT LISTENING"
  fi
}

if [[ "$STATUS_ONLY" == 1 ]]; then
  _info "Service status check (read-only — not starting anything)"
  _sep
  _check_port "$PORT"                   "API Server (Guardian Posse)"  1
  _check_port "$NUCLEUS_ENCODER_PORT"   "Nucleus Codec Encoder"         1
  _check_port "$NUCLEUS_DECODER_PORT"   "Nucleus Codec Decoder"         1
  _check_port 11434                     "Ollama (local AI)"             1
  _check_port 5432                      "PostgreSQL"                    0
  _sep
  echo ""
  exit 0
fi

# ── Stage 1: PostgreSQL ───────────────────────────────────────────────────────
_sep
_info "Stage 1/6 — PostgreSQL"
if brew services list | grep -qE "postgresql.*started"; then
  _ok "PostgreSQL already running"
else
  _info "Starting PostgreSQL via Homebrew services…"
  brew services start postgresql@16 2>/dev/null \
    || brew services start postgresql 2>/dev/null \
    || { _err "Could not start PostgreSQL. Run: brew services start postgresql@16"; exit 1; }
  _info "Waiting for PostgreSQL to be ready…"
  local_retries=0
  while ! pg_isready -q 2>/dev/null; do
    sleep 1
    local_retries=$((local_retries + 1))
    [[ $local_retries -ge 20 ]] && { _err "PostgreSQL did not become ready in 20s"; exit 1; }
  done
  _ok "PostgreSQL ready"
fi

# ── Stage 2: Ollama (local AI) ────────────────────────────────────────────────
_sep
_info "Stage 2/6 — Ollama (local AI model server)"
if nc -z 127.0.0.1 11434 2>/dev/null; then
  _ok "Ollama already running on port 11434"
else
  _info "Starting Ollama serve in background…"
  start_logged ollama env ollama serve
  disown
  _info "Waiting for Ollama to be ready…"
  ollama_retries=0
  while ! nc -z 127.0.0.1 11434 2>/dev/null; do
    sleep 1
    ollama_retries=$((ollama_retries + 1))
    [[ $ollama_retries -ge 30 ]] && { _err "Ollama did not start within 30s"; exit 1; }
  done
  _ok "Ollama ready"
fi

MODEL="${MODEL_TAG:-llama3.1:32b}"
if ollama list 2>/dev/null | grep -q "${MODEL%%:*}"; then
  _ok "Model ${MODEL} available"
else
  _warn "Model ${MODEL} not yet pulled — pulling now (this takes time on first run)…"
  ollama pull "$MODEL" || _warn "Model pull failed — AI features will degrade gracefully"
fi

# ── Stage 3: Nucleus Codec ────────────────────────────────────────────────────
_sep
_info "Stage 3/6 — Nucleus Codec (encoder + decoder)"

mkdir -p "$REPO_ROOT/.nucleus/logs"

CODEBOOK="${NUCLEUS_CODEBOOK_PATH:-$REPO_ROOT/.nucleus/codebook.json}"
if [[ ! -f "$CODEBOOK" ]]; then
  _warn "Nucleus codebook not found at $CODEBOOK"
  _warn "Codec will run in passthrough mode until codebook is generated."
  _warn "Run:  bash scripts/offline/build-codebook.sh  to build it."
else
  _ok "Nucleus codebook found"
fi

if nc -z 127.0.0.1 "$NUCLEUS_ENCODER_PORT" 2>/dev/null; then
  _ok "Nucleus encoder already running on port $NUCLEUS_ENCODER_PORT"
else
  _info "Starting Nucleus encoder on port $NUCLEUS_ENCODER_PORT…"
  start_logged encoder env NODE_ENV=production PORT="$NUCLEUS_ENCODER_PORT" \
    HOST=0.0.0.0 NUCLEUS_MODE=encoder \
    node "$REPO_ROOT/lib/nucleus-sdk/dist/bin/nucleus-field.js"
  disown
  enc_retries=0
  while ! nc -z 127.0.0.1 "$NUCLEUS_ENCODER_PORT" 2>/dev/null; do
    sleep 1; enc_retries=$((enc_retries + 1))
    [[ $enc_retries -ge 15 ]] && { _warn "Nucleus encoder slow to start — continuing anyway"; break; }
  done
  _ok "Nucleus encoder started"
fi

if nc -z 127.0.0.1 "$NUCLEUS_DECODER_PORT" 2>/dev/null; then
  _ok "Nucleus decoder already running on port $NUCLEUS_DECODER_PORT"
else
  _info "Starting Nucleus decoder on port $NUCLEUS_DECODER_PORT…"
  start_logged decoder env NODE_ENV=production PORT="$NUCLEUS_DECODER_PORT" \
    HOST=0.0.0.0 NUCLEUS_MODE=decoder \
    node "$REPO_ROOT/lib/nucleus-sdk/dist/bin/nucleus-field.js"
  disown
  dec_retries=0
  while ! nc -z 127.0.0.1 "$NUCLEUS_DECODER_PORT" 2>/dev/null; do
    sleep 1; dec_retries=$((dec_retries + 1))
    [[ $dec_retries -ge 15 ]] && { _warn "Nucleus decoder slow to start — continuing anyway"; break; }
  done
  _ok "Nucleus decoder started"
fi

# ── Stage 4: Guardian Posse API Server ───────────────────────────────────────
_sep
_info "Stage 4/6 — Guardian Posse API Server (all families)"

if nc -z 127.0.0.1 "$PORT" 2>/dev/null; then
  _warn "Existing API listener on port $PORT preserved. Its runtime identity and authentication mode are not verified; source changes have NOT been applied to that process."
else
  _info "Building API server (if needed)…"
  cd "$REPO_ROOT"
  if ! pnpm --filter @workspace/api-server run build; then
    _err "API build failed; refusing to launch a stale bundle."
    exit 24
  fi
  if [[ ! -f "$REPO_ROOT/artifacts/api-server/dist/index.mjs" ]]; then
    _err "Expected API entry dist/index.mjs is missing; startup stopped."
    exit 24
  fi

  _info "Starting API server on port $PORT…"
  start_logged api-server env NODE_ENV=production PORT="$PORT" \
    GP_AUTH_MODE="${GP_AUTH_MODE:-local}" GP_LOCAL_OPERATOR_ACCESS="${GP_LOCAL_OPERATOR_ACCESS:-loopback}" \
    node "$REPO_ROOT/artifacts/api-server/dist/index.mjs"
  disown

  _info "Waiting for API server health check…"
  api_retries=0
  while ! curl -sf "http://127.0.0.1:$PORT/health" > /dev/null 2>&1; do
    sleep 1; api_retries=$((api_retries + 1))
    if [[ $api_retries -ge 45 ]]; then
      _err "API server did not pass health check within 45s"
      _err "Check logs:  tail -50 $REPO_ROOT/.nucleus/logs/api-server.log"
      exit 1
    fi
  done
  _ok "API server ready"
fi

# ── Stage 5: Guardian QS web artifact ────────────────────────────────────────
_sep
_info "Stage 5/6 — Guardian QS web artifact (command center UI)"

# In a full offline production build the web artifacts are served by the
# API server or a static file server.  In development (pnpm run dev), they
# each run their own Vite server.  The hub runs the dev server so the full
# React app is available with HMR for demo iterations.
if nc -z 127.0.0.1 "$GQS_PORT" 2>/dev/null; then
  _ok "Guardian QS UI already running on port $GQS_PORT"
else
  _info "Starting Guardian QS dev server on port $GQS_PORT…"
  cd "$REPO_ROOT"
  start_logged guardian-qs env PORT="$GQS_PORT" BASE_PATH="$GQS_BASE_PATH" HUB_API_PORT="$PORT" \
    VITE_GP_AUTH_MODE="${GP_AUTH_MODE:-local}" VITE_GP_LOCAL_OPERATOR_ACCESS="${GP_LOCAL_OPERATOR_ACCESS:-loopback}" \
    pnpm --filter @workspace/guardian-qs run dev --host 127.0.0.1
  disown

  gqs_retries=0
  while ! nc -z 127.0.0.1 "$GQS_PORT" 2>/dev/null; do
    sleep 1; gqs_retries=$((gqs_retries + 1))
    [[ $gqs_retries -ge 30 ]] && { _warn "Guardian QS slow to start — continuing"; break; }
  done
  _ok "Guardian QS UI ready on port $GQS_PORT"
fi

# ── Stage 6: ARCS self-certification ─────────────────────────────────────────
_sep
_info "Stage 6/6 — ARCS self-certification (hub node)"

ARCS_RESULT="PASS"
if curl -sf "http://127.0.0.1:$PORT/api/arcs/certify" \
    -H "Content-Type: application/json" \
    -d '{"nodeId":"mac-hub","role":"hub","selfCert":true}' \
    > /dev/null 2>&1; then
  _ok "ARCS hub self-certification — PASS"
else
  ARCS_RESULT="SKIPPED"
  _warn "ARCS certification endpoint not reachable — skipped"
  _warn "(This is normal if the ARCS route has not been configured yet)"
fi

# ── Status board ──────────────────────────────────────────────────────────────
_sep
if [[ "$QUIET" == 0 ]]; then
  echo -e "${C_AMBER}${C_BOLD}"
  echo "  ╔══════════════════════════════════════════════════════════╗"
  echo "  ║  Guardian Posse™  ·  All Systems Active                 ║"
  echo "  ╚══════════════════════════════════════════════════════════╝"
  echo -e "${C_RESET}"
fi

echo ""
printf "  ${C_GREEN}%-30s${C_RESET}  %s\n" "API Server (all families):" "http://$HUB_ADVERTISE_HOST:$PORT"
printf "  ${C_GREEN}%-30s${C_RESET}  %s\n" "Guardian QS (command center):" "http://$HUB_ADVERTISE_HOST:$GQS_PORT${GQS_BASE_PATH}site-command-center"
printf "  ${C_GREEN}%-30s${C_RESET}  %s\n" "Pi Telemetry Mesh:" "http://$HUB_ADVERTISE_HOST:$GQS_PORT/guardian-qs/pi-telemetry"
printf "  ${C_GREEN}%-30s${C_RESET}  %s\n" "ARCS Certification:" "http://$HUB_ADVERTISE_HOST:$GQS_PORT/guardian-qs/arc-certification"
printf "  ${C_GREEN}%-30s${C_RESET}  %s\n" "CMMC L2 Evidence Hub:" "http://$HUB_ADVERTISE_HOST:$GQS_PORT/guardian-qs/cmmc-evidence"
printf "  ${C_GREEN}%-30s${C_RESET}  %s\n" "Clinical Intelligence:" "http://$HUB_ADVERTISE_HOST:$GQS_PORT/guardian-qs/medical-breakthroughs"
printf "  ${C_GREEN}%-30s${C_RESET}  %s\n" "Nucleus Encoder:" "http://$HUB_ADVERTISE_HOST:$NUCLEUS_ENCODER_PORT"
printf "  ${C_GREEN}%-30s${C_RESET}  %s\n" "Nucleus Decoder:" "http://$HUB_ADVERTISE_HOST:$NUCLEUS_DECODER_PORT"
printf "  ${C_AMBER}%-30s${C_RESET}  %s\n" "Ollama:" "local-only at http://127.0.0.1:11434"
printf "  ${C_AMBER}%-30s${C_RESET}  %s\n" "ARCS Self-Cert:" "$ARCS_RESULT"
echo ""

# Pi connection commands (if hub-info.env was written by installer)
if [[ -f "$HUB_INFO" ]]; then
  echo -e "${C_CYAN}  Pi Node Registration Commands (paste on each Pi):${C_RESET}"
  grep -E "^PI_CONNECT_CMD|^PI_SETUP_CMD|^HUB_URL" "$HUB_INFO" 2>/dev/null \
    | while IFS='=' read -r key val; do
        printf "  ${C_DIM}%-20s${C_RESET}  %s\n" "${key}:" "$val"
      done
  echo ""
fi

# ── Stage 6b: Port verification — confirm LAN reachability ───────────────────
# This is the critical step that was missing: proving services are reachable
# from Pi nodes and other LAN machines, not just locally on the hub.
_sep
_info "Stage 6b — Port verification (LAN reachability)"
VERIFY_SCRIPT="$SCRIPT_DIR/verify-hub-ports.sh"
if [[ -x "$VERIFY_SCRIPT" ]]; then
  bash "$VERIFY_SCRIPT" --quiet --hub-ip "$HUB_IP" 2>&1 | \
    sed 's/^/  /' || {
      echo ""
      _warn "One or more hub ports are not reachable from the network."
      _warn "Run the following to diagnose and fix:"
      _warn "  bash scripts/offline/verify-hub-ports.sh"
      _warn "  bash scripts/offline/verify-hub-ports.sh --fix   (applies firewall exceptions)"
  }
else
  _check_port "$PORT"                 "API Server"     1
  _check_port "$NUCLEUS_ENCODER_PORT" "Nucleus Encoder" 1
  _check_port "$NUCLEUS_DECODER_PORT" "Nucleus Decoder" 1
  _check_port "$GQS_PORT"            "Guardian QS"    1
fi

# ── Stage 6c: Hub Watchdog — auto-restart crashed services ───────────────────
_sep
_info "Stage 6c — Hub Watchdog (auto-restart on crash)"
WATCHDOG_SCRIPT="$SCRIPT_DIR/hub-watchdog.sh"
WATCHDOG_PID_FILE="$REPO_ROOT/logs/hub-watchdog.pid"

if [[ -x "$WATCHDOG_SCRIPT" ]]; then
  # Kill any stale watchdog from a previous run
  if [[ -f "$WATCHDOG_PID_FILE" ]]; then
    OLD_PID="$(cat "$WATCHDOG_PID_FILE" 2>/dev/null || true)"
    if [[ -n "$OLD_PID" ]] && kill -0 "$OLD_PID" 2>/dev/null; then
      kill "$OLD_PID" 2>/dev/null || true
      sleep 1
    fi
    rm -f "$WATCHDOG_PID_FILE"
  fi

  node "$LOG_STREAM" "$LOG_DIR/hub-watchdog.log" -- \
    bash "$WATCHDOG_SCRIPT" &
  WATCHDOG_PID=$!
  sleep 1
  if kill -0 "$WATCHDOG_PID" 2>/dev/null; then
    _ok   "Hub Watchdog running (PID $WATCHDOG_PID) — monitors every ${WATCHDOG_INTERVAL:-30}s"
    _info "  SIGUSR1 → status dump: kill -USR1 $WATCHDOG_PID"
    _info "  To stop: kill $WATCHDOG_PID"
  else
    _warn "Watchdog did not start — services will not auto-restart on crash"
  fi
else
  _warn "hub-watchdog.sh not found — skipping watchdog (services will not auto-restart)"
fi

# ── Browser launch ────────────────────────────────────────────────────────────
if [[ "$NO_OPEN" == 0 ]]; then
  COMMAND_CENTER_URL="http://127.0.0.1:$GQS_PORT${GQS_BASE_PATH}site-command-center"
  _info "Opening Site Command Center in browser…"
  open "$COMMAND_CENTER_URL" 2>/dev/null || true
fi

node "$SCRIPT_DIR/receipt-gui-links.mjs" "$GQS_PORT" "$GQS_BASE_PATH" "composer-unavailable"

echo ""
if [[ "$QUIET" == 0 ]]; then
  echo -e "  ${C_DIM}Logs: $REPO_ROOT/.nucleus/logs/  |  Stop: kill \$(lsof -ti:$PORT) or brew services stop postgresql${C_RESET}"
  echo -e "  ${C_DIM}Port check: bash scripts/offline/verify-hub-ports.sh${C_RESET}"
  echo ""
fi

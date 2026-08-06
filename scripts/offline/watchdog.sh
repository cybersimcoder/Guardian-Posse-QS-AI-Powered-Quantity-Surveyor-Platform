#!/usr/bin/env bash
# =============================================================================
#  watchdog.sh — Guardian Posse service health watchdog
#
#  Monitors the three core GP processes and restarts any that have died:
#    1. API server     (localhost:PORT/health)
#    2. Nucleus Encoder  (localhost:7340/health)
#    3. Nucleus Decoder  (localhost:7341/health)
#
#  Runs as a systemd unit (installed by install-autostart.sh --watchdog).
#  Can also be run manually: bash scripts/offline/watchdog.sh
#
#  Env vars (all optional — read from .env.offline):
#    PORT                  API server port (default 8080)
#    WATCHDOG_INTERVAL     Seconds between health checks (default 30)
#    WATCHDOG_MAX_RESTARTS Max restarts per service before giving up (default 5)
# =============================================================================

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE="${REPO_ROOT}/.env.offline"
START_SH="${REPO_ROOT}/scripts/offline/start.sh"
LOG_FILE="/tmp/gp-watchdog.log"

# Load env
if [ -f "$ENV_FILE" ]; then
  set -a
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  set +a
fi

API_PORT="${PORT:-8080}"
INTERVAL="${WATCHDOG_INTERVAL:-30}"
MAX_RESTARTS="${WATCHDOG_MAX_RESTARTS:-5}"

declare -A RESTART_COUNT
RESTART_COUNT["api"]=0
RESTART_COUNT["encoder"]=0
RESTART_COUNT["decoder"]=0

log() { printf '[%s] watchdog: %s\n' "$(date -u +"%H:%M:%S")" "$1" | tee -a "$LOG_FILE"; }

check() {
  local name="$1" url="$2"
  curl -sf --max-time 5 "$url" >/dev/null 2>&1
}

restart_all() {
  log "Restarting all GP services..."
  # Kill any running instances
  pkill -f "start.sh" 2>/dev/null || true
  pkill -f "api-server" 2>/dev/null || true
  pkill -f "neurpac-sdk" 2>/dev/null || true
  sleep 3
  # Re-launch
  nohup bash "$START_SH" >>"$LOG_FILE" 2>&1 &
  log "Services restarted (PID $!)"
}

log "Guardian Posse watchdog started (interval=${INTERVAL}s, max_restarts=${MAX_RESTARTS})"
log "Monitoring: API :${API_PORT} | Encoder :7340 | Decoder :7341"

while true; do
  sleep "$INTERVAL"

  api_ok=0; enc_ok=0; dec_ok=0
  check "api"     "http://localhost:${API_PORT}/health" && api_ok=1
  check "encoder" "http://localhost:7340/health"        && enc_ok=1
  check "decoder" "http://localhost:7341/health"        && dec_ok=1

  if [ "$api_ok" = 1 ] && [ "$enc_ok" = 1 ] && [ "$dec_ok" = 1 ]; then
    # All healthy — reset restart counts
    RESTART_COUNT["api"]=0
    RESTART_COUNT["encoder"]=0
    RESTART_COUNT["decoder"]=0
    continue
  fi

  # Something is down
  failed=()
  [ "$api_ok" = 0 ]  && { failed+=("api-server:${API_PORT}");  RESTART_COUNT["api"]=$(( RESTART_COUNT["api"] + 1 )); }
  [ "$enc_ok" = 0 ]  && { failed+=("nucleus-encoder:7340");    RESTART_COUNT["encoder"]=$(( RESTART_COUNT["encoder"] + 1 )); }
  [ "$dec_ok" = 0 ]  && { failed+=("nucleus-decoder:7341");    RESTART_COUNT["decoder"]=$(( RESTART_COUNT["decoder"] + 1 )); }

  log "UNHEALTHY: ${failed[*]}"

  # Check if any service has exceeded max restarts
  give_up=0
  for svc in api encoder decoder; do
    if [ "${RESTART_COUNT[$svc]}" -ge "$MAX_RESTARTS" ]; then
      log "ERROR: $svc has exceeded MAX_RESTARTS ($MAX_RESTARTS). Manual intervention required."
      log "  Check logs: journalctl --user -u guardianposse-offline -f"
      give_up=1
    fi
  done

  if [ "$give_up" = 1 ]; then
    log "Watchdog pausing restart attempts for 5 minutes..."
    sleep 300
    # Reset counts and try again
    RESTART_COUNT["api"]=0; RESTART_COUNT["encoder"]=0; RESTART_COUNT["decoder"]=0
    continue
  fi

  log "Attempting restart (attempt api=${RESTART_COUNT[api]} enc=${RESTART_COUNT[encoder]} dec=${RESTART_COUNT[decoder]})..."
  restart_all
  log "Waiting 20s for services to come up..."
  sleep 20
done

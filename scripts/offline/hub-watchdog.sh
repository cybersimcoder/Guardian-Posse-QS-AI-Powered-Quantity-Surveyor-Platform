#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════════
#  Guardian Posse™ — Hub Watchdog Daemon  (Mac / Linux)
#
#  Monitors every hub service and auto-restarts any that crash.
#  Run by start-hub-full.sh in the background after all services are up.
#
#  Features:
#    • Poll interval:  30 s (configurable via WATCHDOG_INTERVAL)
#    • Back-off:       waits 5 s before first restart, then 15 s on repeat crash
#    • Crash log:      logs/hub-watchdog.log  (auto-rotated at 5 MB)
#    • PID file:       logs/hub-watchdog.pid
#    • SIGUSR1:        print live status to log
#    • SIGTERM/INT:    clean shutdown
#
#  Do NOT call directly for a normal demo — start-hub-full.sh launches this.
#  To check watchdog status:
#    kill -USR1 $(cat logs/hub-watchdog.pid)
#  To stop watchdog without stopping services:
#    kill $(cat logs/hub-watchdog.pid)
# ═══════════════════════════════════════════════════════════════════════════════

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

# ── Configuration ─────────────────────────────────────────────────────────────
LOG_DIR="$REPO_ROOT/logs"
LOG_FILE="$LOG_DIR/hub-watchdog.log"
PID_FILE="$LOG_DIR/hub-watchdog.pid"
LOG_MAX_BYTES=5242880   # 5 MB

WATCHDOG_INTERVAL="${WATCHDOG_INTERVAL:-30}"  # seconds between health polls

# Load env overrides
ENV_FILE="$REPO_ROOT/.env.offline"
[[ -f "$ENV_FILE" ]] && source "$ENV_FILE" 2>/dev/null || true

API_PORT="${PORT:-8080}"
ENC_PORT="${NUCLEUS_ENCODER_PORT:-7340}"
DEC_PORT="${NUCLEUS_DECODER_PORT:-7341}"
GQS_PORT="${GQS_PORT:-5175}"
OLLAMA_PORT="11434"

mkdir -p "$LOG_DIR"
echo $$ > "$PID_FILE"

# ── Logging ───────────────────────────────────────────────────────────────────
_log() {
  local level="$1"; shift
  local ts; ts="$(date '+%Y-%m-%dT%H:%M:%S')"
  printf "[%s] [%-7s] %s\n" "$ts" "$level" "$*" >> "$LOG_FILE"
  # Console output for the session that started the watchdog
  printf "[WATCHDOG] [%s] %s\n" "$level" "$*" >&2
}
log_info()  { _log "INFO"    "$@"; }
log_warn()  { _log "WARN"    "$@"; }
log_error() { _log "ERROR"   "$@"; }
log_ok()    { _log "OK"      "$@"; }
log_start() { _log "START"   "$@"; }

rotate_log() {
  if [[ -f "$LOG_FILE" ]] && [[ $(stat -f%z "$LOG_FILE" 2>/dev/null || stat -c%s "$LOG_FILE" 2>/dev/null || echo 0) -ge $LOG_MAX_BYTES ]]; then
    mv "$LOG_FILE" "${LOG_FILE}.1"
    log_info "Log rotated (previous: ${LOG_FILE}.1)"
  fi
}

# ── TCP port probe ─────────────────────────────────────────────────────────────
port_open() { nc -z -w2 127.0.0.1 "$1" 2>/dev/null; }

# ── Service restart commands ──────────────────────────────────────────────────
# Mirror the exact launch commands in start-hub-full.sh so the watchdog
# restarts services in the same environment they were originally started in.
NUCLEUS_JS="$REPO_ROOT/artifacts/api-server/dist/nucleus-field-server.js"
API_SERVER_ENTRY="$REPO_ROOT/artifacts/api-server/dist/index.js"

_restart_api() {
  log_start "Restarting API server on :$API_PORT"
  if [[ ! -f "$API_SERVER_ENTRY" ]]; then
    log_error "API server binary not found at $API_SERVER_ENTRY — cannot restart"
    return 1
  fi
  PORT="$API_PORT" HOST=0.0.0.0 node "$API_SERVER_ENTRY" \
    >> "$LOG_DIR/api-server.log" 2>&1 &
  _SVC_PIDS[api]=$!
  log_ok "API server restarted (PID ${_SVC_PIDS[api]})"
}

_restart_nucleus_encoder() {
  log_start "Restarting Nucleus encoder on :$ENC_PORT"
  if [[ ! -f "$NUCLEUS_JS" ]]; then
    log_warn "nucleus-field-server.js not built — skipping encoder restart"
    return 0
  fi
  HOST=0.0.0.0 PORT="$ENC_PORT" NUCLEUS_MODE=encoder node "$NUCLEUS_JS" \
    >> "$LOG_DIR/nucleus-encoder.log" 2>&1 &
  _SVC_PIDS[encoder]=$!
  log_ok "Nucleus encoder restarted (PID ${_SVC_PIDS[encoder]})"
}

_restart_nucleus_decoder() {
  log_start "Restarting Nucleus decoder on :$DEC_PORT"
  if [[ ! -f "$NUCLEUS_JS" ]]; then
    log_warn "nucleus-field-server.js not built — skipping decoder restart"
    return 0
  fi
  HOST=0.0.0.0 PORT="$DEC_PORT" NUCLEUS_MODE=decoder node "$NUCLEUS_JS" \
    >> "$LOG_DIR/nucleus-decoder.log" 2>&1 &
  _SVC_PIDS[decoder]=$!
  log_ok "Nucleus decoder restarted (PID ${_SVC_PIDS[decoder]})"
}

# ── Crash counter (reset if service survives > 120 s) ────────────────────────
declare -A _CRASH_COUNT=([api]=0 [encoder]=0 [decoder]=0)
declare -A _LAST_CRASH_TS=([api]=0 [encoder]=0 [decoder]=0)
declare -A _SVC_PIDS=([api]=0 [encoder]=0 [decoder]=0)

_check_and_restart() {
  local svc="$1" port="$2"
  if ! port_open "$port"; then
    local now; now=$(date +%s)
    local last="${_LAST_CRASH_TS[$svc]}"
    local count="${_CRASH_COUNT[$svc]}"

    # Reset crash count if service was healthy for >120 s
    if [[ $((now - last)) -gt 120 ]]; then
      _CRASH_COUNT[$svc]=0; count=0
    fi

    _CRASH_COUNT[$svc]=$((count + 1))
    _LAST_CRASH_TS[$svc]=$now

    if [[ ${_CRASH_COUNT[$svc]} -le 5 ]]; then
      log_warn "$svc is DOWN on :$port — crash #${_CRASH_COUNT[$svc]} — waiting 5 s then restarting"
      sleep 5
      case "$svc" in
        api)     _restart_api ;;
        encoder) _restart_nucleus_encoder ;;
        decoder) _restart_nucleus_decoder ;;
      esac
      sleep 3
      if port_open "$port"; then
        log_ok "$svc recovered on :$port"
      else
        local backoff=$((15 * _CRASH_COUNT[$svc]))
        log_error "$svc failed to come up — next retry in ${backoff}s"
      fi
    else
      log_error "$svc has crashed ${_CRASH_COUNT[$svc]} times — manual intervention required"
      log_error "  Check: tail -50 $LOG_DIR/${svc}.log"
    fi
  fi
}

# ── Signal handlers ──────────────────────────────────────────────────────────
_print_status() {
  log_info "=== Live status ==="
  for svc in api encoder decoder; do
    local port
    case "$svc" in api) port=$API_PORT;; encoder) port=$ENC_PORT;; decoder) port=$DEC_PORT;; esac
    if port_open "$port"; then log_ok "  $svc :$port UP"
    else log_warn "  $svc :$port DOWN (crashes=${_CRASH_COUNT[$svc]})"; fi
  done
  port_open "$GQS_PORT"   && log_ok "  guardian-qs :$GQS_PORT UP"   || log_warn "  guardian-qs :$GQS_PORT DOWN (not restarted)"
  port_open "$OLLAMA_PORT" && log_ok "  ollama :$OLLAMA_PORT UP"     || log_warn "  ollama :$OLLAMA_PORT DOWN (not restarted)"
  log_info "=== end status ==="
}

trap '_print_status' USR1
trap 'log_info "Watchdog stopping (SIGTERM)"; rm -f "$PID_FILE"; exit 0' TERM INT

# ── Main loop ─────────────────────────────────────────────────────────────────
log_info "Guardian Posse Hub Watchdog started (PID $$, interval ${WATCHDOG_INTERVAL}s)"
log_info "  API :$API_PORT  Encoder :$ENC_PORT  Decoder :$DEC_PORT  GQS :$GQS_PORT  Ollama :$OLLAMA_PORT"
log_info "  SIGUSR1 → status dump   SIGTERM → clean stop"

TICK=0
while true; do
  sleep "$WATCHDOG_INTERVAL" &
  wait $!

  TICK=$((TICK + 1))
  rotate_log

  _check_and_restart api     "$API_PORT"
  _check_and_restart encoder "$ENC_PORT"
  _check_and_restart decoder "$DEC_PORT"

  # Ollama and Guardian QS: alert only (not our processes to restart)
  if ! port_open "$GQS_PORT";   then log_warn "Guardian QS UI is DOWN on :$GQS_PORT (not auto-restarted)"; fi
  if ! port_open "$OLLAMA_PORT"; then log_warn "Ollama is DOWN on :$OLLAMA_PORT (not auto-restarted)"; fi

  # Every 10 ticks (~5 min) write a status summary
  if [[ $((TICK % 10)) -eq 0 ]]; then _print_status; fi
done

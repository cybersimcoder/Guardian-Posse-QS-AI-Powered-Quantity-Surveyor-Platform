#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════════
#  Guardian Posse™ — Pi Offline Queue Daemon
#
#  When the hub is unreachable, Pi nodes queue API calls locally (JSONL) and
#  replay them automatically when connectivity is restored.  This means a
#  mission that starts offline can still record evidence, telemetry, and events
#  that will be durably delivered once the hub comes back.
#
#  Operation:
#    • Enqueue:  echo '{"path":"/api/...","method":"POST","body":{...}}' | \
#                  bash pi-offline-queue.sh --enqueue
#    • Daemon:   bash pi-offline-queue.sh --daemon   (started by start-hub-full.sh)
#    • Drain:    bash pi-offline-queue.sh --drain    (one-shot: flush queue now)
#    • Status:   bash pi-offline-queue.sh --status
#    • Help:     bash pi-offline-queue.sh --help
#
#  Queue location:  $HOME/.gp-offline-queue/queue.jsonl
#  Max queue size:  500 items (oldest dropped on overflow)
#  Retry interval:  15 s (daemon mode)
#  Hub URL:         read from $HOME/hub-info.env or --hub-url
# ═══════════════════════════════════════════════════════════════════════════════

set -euo pipefail

QUEUE_DIR="${HOME}/.gp-offline-queue"
QUEUE_FILE="$QUEUE_DIR/queue.jsonl"
LOCK_FILE="$QUEUE_DIR/.lock"
PID_FILE="$QUEUE_DIR/daemon.pid"
LOG_FILE="$QUEUE_DIR/queue.log"
MAX_QUEUE=500
RETRY_INTERVAL="${RETRY_INTERVAL:-15}"

GRN='\033[0;32m'; YEL='\033[0;33m'; RED='\033[0;31m'; RST='\033[0m'

# ── Resolve hub URL ───────────────────────────────────────────────────────────
HUB_URL=""
for f in "$HOME/hub-info.env" "/boot/hub-info.env"; do
  [[ -f "$f" ]] && source "$f" 2>/dev/null && break
done

MODE="--help"
[[ $# -gt 0 ]] && MODE="$1"

mkdir -p "$QUEUE_DIR"

# ── Lock (prevents concurrent drain + daemon race) ────────────────────────────
_lock()   { exec 200>"$LOCK_FILE"; flock -x 200; }
_unlock() { flock -u 200; }

# ── Helpers ───────────────────────────────────────────────────────────────────
log() { printf "[%s] %s\n" "$(date '+%Y-%m-%dT%H:%M:%S')" "$*" >> "$LOG_FILE"; }
hub_reachable() {
  local ip port
  ip="$(echo "${HUB_URL:-}" | sed 's|http[s]*://||' | cut -d: -f1)"
  port="$(echo "${HUB_URL:-}" | sed 's|.*:||' | sed 's|/.*||')"
  [[ -z "$ip" ]] && return 1
  nc -z -w3 "$ip" "${port:-8080}" 2>/dev/null
}

# ── --enqueue: read JSONL record from stdin, append to queue ──────────────────
_enqueue() {
  local record; record="$(cat)"
  [[ -z "$record" ]] && { echo "No record on stdin" >&2; exit 1; }

  # Enforce max queue size
  if [[ -f "$QUEUE_FILE" ]]; then
    local count; count="$(wc -l < "$QUEUE_FILE")"
    if [[ $count -ge $MAX_QUEUE ]]; then
      # Drop oldest item (first line)
      tail -n +2 "$QUEUE_FILE" > "${QUEUE_FILE}.tmp" && mv "${QUEUE_FILE}.tmp" "$QUEUE_FILE"
      log "WARN Queue full (${MAX_QUEUE}) — oldest item dropped"
    fi
  fi

  # Add timestamp wrapper
  local ts; ts="$(date -u '+%Y-%m-%dT%H:%M:%SZ')"
  echo "{\"queued_at\":\"$ts\",\"record\":$record}" >> "$QUEUE_FILE"
  log "ENQUEUE $(wc -l < "$QUEUE_FILE") items in queue"
}

# ── --drain: replay all queued items to the hub ───────────────────────────────
_drain() {
  [[ ! -f "$QUEUE_FILE" ]] && { echo "Queue is empty"; return 0; }
  local count; count="$(wc -l < "$QUEUE_FILE")"
  [[ $count -eq 0 ]] && { echo "Queue is empty"; return 0; }

  if ! hub_reachable; then
    log "DRAIN Hub not reachable — aborting drain"
    echo -e "${YEL}Hub not reachable — queue will retry when hub is back${RST}"
    return 1
  fi

  log "DRAIN Starting drain of $count items to $HUB_URL"
  echo "Draining $count items to $HUB_URL …"

  local ok=0 fail=0
  while IFS= read -r line || [[ -n "$line" ]]; do
    [[ -z "$line" ]] && continue
    local path method body
    path="$(echo "$line" | grep -o '"path":"[^"]*"' | head -1 | cut -d'"' -f4)"
    method="$(echo "$line" | grep -o '"method":"[^"]*"' | head -1 | cut -d'"' -f4)"
    body="$(echo "$line" | grep -o '"body":{[^}]*}' | head -1 | sed 's/"body"://' || echo '{}')"
    method="${method:-POST}"
    [[ -z "$path" ]] && continue

    local http_status
    http_status="$(curl -sf -o /dev/null -w "%{http_code}" \
      -X "$method" \
      -H "Content-Type: application/json" \
      -H "X-Offline-Queue: 1" \
      -d "$body" \
      --max-time 10 \
      "${HUB_URL}${path}" 2>/dev/null || echo "000")"

    if [[ "$http_status" =~ ^2 ]]; then
      ok=$((ok+1))
      log "DRAIN OK [$http_status] $method $path"
    else
      fail=$((fail+1))
      log "DRAIN FAIL [$http_status] $method $path — re-queuing"
      # Re-queue failed items back onto a temp file
      echo "$line" >> "${QUEUE_FILE}.retry"
    fi
  done < "$QUEUE_FILE"

  # Replace queue with only failed items
  if [[ -f "${QUEUE_FILE}.retry" ]]; then
    mv "${QUEUE_FILE}.retry" "$QUEUE_FILE"
    log "DRAIN Done: $ok delivered, $fail re-queued"
    echo -e "${YEL}Drain complete: $ok delivered · $fail re-queued${RST}"
  else
    rm -f "$QUEUE_FILE"
    log "DRAIN Done: $ok delivered, queue empty"
    echo -e "${GRN}Drain complete: $ok delivered · queue empty${RST}"
  fi
}

# ── --status ──────────────────────────────────────────────────────────────────
_status() {
  echo ""
  echo "  Offline Queue Status"
  echo "  ────────────────────────────────────"
  if [[ -f "$QUEUE_FILE" ]]; then
    echo "  Items queued : $(wc -l < "$QUEUE_FILE")"
  else
    echo "  Items queued : 0 (queue file does not exist)"
  fi
  echo "  Hub URL      : ${HUB_URL:-not set}"
  echo "  Hub reachable: $(hub_reachable && echo YES || echo NO)"
  if [[ -f "$PID_FILE" ]]; then
    local pid; pid="$(cat "$PID_FILE")"
    if kill -0 "$pid" 2>/dev/null; then echo "  Daemon PID   : $pid (running)"
    else echo "  Daemon PID   : $pid (stale — daemon stopped)"; fi
  else
    echo "  Daemon       : not running"
  fi
  echo ""
}

# ── --daemon ──────────────────────────────────────────────────────────────────
_daemon() {
  echo $$ > "$PID_FILE"
  log "DAEMON started (PID $$, interval ${RETRY_INTERVAL}s)"

  trap 'log "DAEMON stopped (SIGTERM)"; rm -f "$PID_FILE"; exit 0' TERM INT

  while true; do
    sleep "$RETRY_INTERVAL" &
    wait $!

    if [[ ! -f "$QUEUE_FILE" ]]; then continue; fi
    local count; count="$(wc -l < "$QUEUE_FILE" 2>/dev/null || echo 0)"
    [[ $count -eq 0 ]] && continue

    if hub_reachable; then
      log "DAEMON Hub reachable — draining $count items"
      _lock
      _drain 2>/dev/null || true
      _unlock
    else
      log "DAEMON Hub unreachable — $count items waiting"
    fi
  done
}

# ── Dispatch ──────────────────────────────────────────────────────────────────
case "$MODE" in
  --enqueue) _lock; _enqueue; _unlock ;;
  --drain)   _lock; _drain;   _unlock ;;
  --daemon)  _daemon ;;
  --status)  _status ;;
  --help|-h)
    sed -n '4,25p' "${BASH_SOURCE[0]}" | sed 's/^#  *//'
    exit 0 ;;
  *) echo "Unknown mode: $MODE" >&2; exit 1 ;;
esac

#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════════
#  Guardian Posse™ — Pi Pre-flight Check
#
#  Run this on any Pi node before starting a mission-critical operation.
#  Validates the full chain: network → hub reachability → all service ports →
#  hub deep-health API → Pi local resources.
#
#  Exit codes:
#    0 — ALL CLEAR: every service is reachable and healthy
#    1 — DEGRADED:  hub is reachable but optional services are down
#    2 — ABORT:     hub is unreachable or critical services are offline
#
#  Usage:
#    bash scripts/offline/pi-preflight-check.sh [OPTIONS]
#
#  Options:
#    --hub-url URL        Override hub URL (falls back to hub-info.env)
#    --timeout SEC        TCP probe timeout in seconds (default: 3)
#    --quiet              Suppress banner; print only WARN/ERROR lines
#    --json               Output results as JSON (for programmatic consumers)
#    --no-latency         Skip ping latency check
# ═══════════════════════════════════════════════════════════════════════════════

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

# ── Colours ───────────────────────────────────────────────────────────────────
GRN='\033[0;32m'; YEL='\033[0;33m'; RED='\033[0;31m'; CYN='\033[0;36m'
BLD='\033[1m'; RST='\033[0m'

# ── Defaults ──────────────────────────────────────────────────────────────────
HUB_URL=""
TIMEOUT=3
QUIET=0
JSON_OUT=0
CHECK_LATENCY=1

# JSON_OUT implies QUIET — only JSON goes to stdout when machine output is requested

# ── Argument parsing ──────────────────────────────────────────────────────────
while [[ $# -gt 0 ]]; do
  case "$1" in
    --hub-url)      HUB_URL="$2"; shift 2 ;;
    --timeout)      TIMEOUT="$2"; shift 2 ;;
    --quiet)        QUIET=1; shift ;;
    --json)         JSON_OUT=1; shift ;;
    --no-latency)   CHECK_LATENCY=0; shift ;;
    --help|-h)
      sed -n '4,20p' "${BASH_SOURCE[0]}" | sed 's/^#  *//'
      exit 0 ;;
    *) echo "Unknown option: $1" >&2; exit 1 ;;
  esac
done

# --json implies quiet — suppress coloured terminal output so stdout is pure JSON
[[ $JSON_OUT -eq 1 ]] && QUIET=1

# ── Banner ────────────────────────────────────────────────────────────────────
[[ $QUIET -eq 0 ]] && echo -e "\n${BLD}${CYN}  ╔═════════════════════════════════════════════════╗
  ║  Guardian Posse™  ·  Pi Pre-flight Check        ║
  ║  Mission-start gate — verifies full hub chain   ║
  ╚═════════════════════════════════════════════════╝${RST}\n"

# ── Helpers ───────────────────────────────────────────────────────────────────
PASS=0; WARN=0; FAIL=0
RESULTS=()

ok()   { local msg="$1"; PASS=$((PASS+1));
         RESULTS+=("{\"check\":\"$(echo "$msg"|tr -d '"')\",\"status\":\"ok\"}");
         [[ $QUIET -eq 0 ]] && echo -e "  ${GRN}✓ PASS${RST}  $msg" || true; }
warn() { local msg="$1"; WARN=$((WARN+1));
         RESULTS+=("{\"check\":\"$(echo "$msg"|tr -d '"')\",\"status\":\"warn\"}");
         [[ $QUIET -eq 0 ]] && echo -e "  ${YEL}⚠ WARN${RST}  $msg" || true; }
fail() { local msg="$1"; FAIL=$((FAIL+1));
         RESULTS+=("{\"check\":\"$(echo "$msg"|tr -d '"')\",\"status\":\"fail\"}");
         [[ $QUIET -eq 0 ]] && echo -e "  ${RED}✗ FAIL${RST}  $msg" || true; }

tcp_reachable() {
  local host="$1" port="$2"
  nc -z -w"$TIMEOUT" "$host" "$port" 2>/dev/null
}

# ── Resolve hub URL ───────────────────────────────────────────────────────────
if [[ -z "$HUB_URL" ]]; then
  for f in "$HOME/hub-info.env" "/boot/hub-info.env" "$REPO_ROOT/hub-info.env"; do
    [[ -f "$f" ]] && source "$f" 2>/dev/null && break
  done
fi
if [[ -z "${HUB_URL:-}" ]]; then
  fail "hub-info.env not found and --hub-url not given — cannot determine hub address"
  echo -e "\n  ${RED}${BLD}ABORT — hub URL unknown${RST}\n"
  exit 2
fi

HUB_IP="$(echo "$HUB_URL" | sed 's|http[s]*://||' | cut -d: -f1)"
HUB_PORT="$(echo "$HUB_URL" | sed 's|.*:||' | sed 's|/.*||')"
[[ -z "$HUB_PORT" ]] && HUB_PORT=8080
ENC_PORT="${NUCLEUS_ENCODER_PORT:-7340}"
DEC_PORT="${NUCLEUS_DECODER_PORT:-7341}"
GQS_PORT="${GQS_PORT:-5175}"

[[ $QUIET -eq 0 ]] && echo -e "  Hub: ${CYN}$HUB_URL${RST}  (IP: $HUB_IP)\n"

# ═════════════════════════════════════════════════════════════════════════════
# CHECK 1 — Network connectivity (ping)
# ═════════════════════════════════════════════════════════════════════════════
if [[ $CHECK_LATENCY -eq 1 ]]; then
  [[ $QUIET -eq 0 ]] && echo -e "  ${BLD}1. Network latency${RST}"
  LATENCY="$(ping -c3 -W2 "$HUB_IP" 2>/dev/null | awk -F'/' '/avg/{print $5}' || echo "")"
  if [[ -n "$LATENCY" ]]; then
    LAT_INT="${LATENCY%.*}"
    if [[ "$LAT_INT" -lt 5 ]]; then ok "  Ping ${LATENCY} ms — excellent"
    elif [[ "$LAT_INT" -lt 50 ]]; then ok "  Ping ${LATENCY} ms — good"
    elif [[ "$LAT_INT" -lt 150 ]]; then warn "  Ping ${LATENCY} ms — marginal (codec performance may suffer)"
    else warn "  Ping ${LATENCY} ms — HIGH latency — mission performance may be impacted"; fi
  else
    warn "  Ping not available — latency unknown (ICMP may be blocked)"
  fi
fi

# ═════════════════════════════════════════════════════════════════════════════
# CHECK 2 — Hub API reachability (TCP)
# ═════════════════════════════════════════════════════════════════════════════
[[ $QUIET -eq 0 ]] && echo -e "\n  ${BLD}2. Hub service port reachability${RST}"

declare -a SVC_PORTS=(
  "$HUB_PORT:API Server (all GP families)"
  "$GQS_PORT:Guardian QS UI"
  "$ENC_PORT:Nucleus Encoder"
  "$DEC_PORT:Nucleus Decoder"
  "11434:Ollama (local AI)"
)

CRITICAL_FAIL=0
for _sdef in "${SVC_PORTS[@]}"; do
  _sp="${_sdef%%:*}"
  _sl="${_sdef#*:}"
  if tcp_reachable "$HUB_IP" "$_sp"; then
    ok "  :$_sp  $_sl"
  else
    case "$_sp" in
      "$HUB_PORT"|"$ENC_PORT"|"$DEC_PORT")
        fail "  :$_sp  $_sl — CRITICAL: mission-critical service is offline"
        CRITICAL_FAIL=1 ;;
      *)
        warn "  :$_sp  $_sl — degraded: optional service offline" ;;
    esac
  fi
done

# ═════════════════════════════════════════════════════════════════════════════
# CHECK 3 — Hub deep-health API (/api/hub/health)
# ═════════════════════════════════════════════════════════════════════════════
[[ $QUIET -eq 0 ]] && echo -e "\n  ${BLD}3. Hub deep-health API${RST}"

HEALTH_URL="$HUB_URL/api/hub/health"
HEALTH_JSON="$(curl -sf --max-time "$((TIMEOUT+1))" "$HEALTH_URL" 2>/dev/null || echo "")"

if [[ -z "$HEALTH_JSON" ]]; then
  warn "  /api/hub/health not reachable (hub may be on an older build)"
else
  HUB_STATUS="$(echo "$HEALTH_JSON" | grep -o '"status":"[^"]*"' | head -1 | cut -d'"' -f4 || echo "unknown")"
  case "$HUB_STATUS" in
    ok)       ok  "  Hub reports status=ok — all services healthy" ;;
    degraded) warn "  Hub reports status=degraded — some services down, check /api/hub/health" ;;
    error)    fail "  Hub reports status=error — critical services offline"; CRITICAL_FAIL=1 ;;
    *)        warn "  Hub health status unknown: '$HUB_STATUS'" ;;
  esac

  # Check individual service statuses from the response
  for svc in postgres ollama nucleus_encoder nucleus_decoder; do
    SVC_STATUS="$(echo "$HEALTH_JSON" | grep -o "\"$svc\":{\"status\":\"[^\"]*\"" | cut -d'"' -f6 || echo "")"
    [[ -z "$SVC_STATUS" ]] && continue
    case "$SVC_STATUS" in
      ok)    ok   "  Hub→${svc}: ok" ;;
      error) [[ "$svc" == "ollama" ]] && \
               warn "  Hub→${svc}: error (optional)" || \
               fail "  Hub→${svc}: error" ;;
    esac
  done
fi

# ═════════════════════════════════════════════════════════════════════════════
# CHECK 4 — hub-info.env freshness
# ═════════════════════════════════════════════════════════════════════════════
[[ $QUIET -eq 0 ]] && echo -e "\n  ${BLD}4. hub-info.env freshness${RST}"

HUB_INFO_FILE=""
for f in "$HOME/hub-info.env" "/boot/hub-info.env" "$REPO_ROOT/hub-info.env"; do
  [[ -f "$f" ]] && HUB_INFO_FILE="$f" && break
done

if [[ -z "$HUB_INFO_FILE" ]]; then
  warn "  hub-info.env not found — using --hub-url only"
else
  AGE_S=$(( $(date +%s) - $(stat -f%m "$HUB_INFO_FILE" 2>/dev/null || stat -c%Y "$HUB_INFO_FILE" 2>/dev/null || echo 0) ))
  AGE_H=$((AGE_S / 3600))
  if [[ $AGE_H -lt 24 ]]; then ok "  hub-info.env is ${AGE_H}h old — fresh"
  elif [[ $AGE_H -lt 168 ]]; then warn "  hub-info.env is ${AGE_H}h old — consider refreshing from hub"
  else warn "  hub-info.env is ${AGE_H}h old — stale; run install-field-agent.sh to re-provision"; fi
fi

# ═════════════════════════════════════════════════════════════════════════════
# CHECK 5 — Pi local resources
# ═════════════════════════════════════════════════════════════════════════════
[[ $QUIET -eq 0 ]] && echo -e "\n  ${BLD}5. Pi local resources${RST}"

# Disk space (require > 1 GB free on /)
DISK_FREE_KB="$(df -k / 2>/dev/null | awk 'NR==2{print $4}' || echo 0)"
DISK_FREE_GB=$((DISK_FREE_KB / 1048576))
if [[ $DISK_FREE_GB -ge 5 ]]; then ok "  Disk: ${DISK_FREE_GB}GB free"
elif [[ $DISK_FREE_GB -ge 1 ]]; then warn "  Disk: ${DISK_FREE_GB}GB free — low; clean /tmp and logs"
else fail "  Disk: ${DISK_FREE_GB}GB free — CRITICAL: < 1 GB will break logging and offline queue"; fi

# Memory (require > 256 MB free)
MEM_FREE_KB="$(awk '/MemAvailable/{print $2}' /proc/meminfo 2>/dev/null || echo 0)"
MEM_FREE_MB=$((MEM_FREE_KB / 1024))
if [[ $MEM_FREE_MB -ge 512 ]]; then ok "  Memory: ${MEM_FREE_MB}MB available"
elif [[ $MEM_FREE_MB -ge 256 ]]; then warn "  Memory: ${MEM_FREE_MB}MB available — low"
else fail "  Memory: ${MEM_FREE_MB}MB available — CRITICAL: risk of OOM during mission"; fi

# Required tools
for tool in node curl nc; do
  if command -v "$tool" >/dev/null 2>&1; then ok "  Tool: $tool available"
  else fail "  Tool: $tool NOT FOUND — required for hub connectivity"; fi
done

# ═════════════════════════════════════════════════════════════════════════════
# CHECK 6 — Pi offline queue status (if present)
# ═════════════════════════════════════════════════════════════════════════════
QUEUE_FILE="${HOME}/.gp-offline-queue/queue.jsonl"
if [[ -f "$QUEUE_FILE" ]]; then
  Q_LEN="$(wc -l < "$QUEUE_FILE" 2>/dev/null || echo 0)"
  if [[ $Q_LEN -eq 0 ]]; then ok "  Offline queue: empty — all work synced"
  elif [[ $Q_LEN -le 50 ]]; then warn "  Offline queue: ${Q_LEN} items pending sync to hub"
  else warn "  Offline queue: ${Q_LEN} items pending — consider running pi-offline-queue.sh --drain"; fi
else
  ok "  Offline queue: not present (clean)"
fi

# ═════════════════════════════════════════════════════════════════════════════
# JSON output (for programmatic consumers)
# ═════════════════════════════════════════════════════════════════════════════
if [[ $JSON_OUT -eq 1 ]]; then
  STATUS_STR="ok"
  [[ $WARN -gt 0 ]] && STATUS_STR="degraded"
  [[ $FAIL -gt 0 ]] && STATUS_STR="fail"
  echo "{"
  echo "  \"status\": \"$STATUS_STR\","
  echo "  \"pass\": $PASS, \"warn\": $WARN, \"fail\": $FAIL,"
  printf '  "checks": [%s]\n' "$(IFS=','; echo "${RESULTS[*]}")"
  echo "}"
fi

# ═════════════════════════════════════════════════════════════════════════════
# Summary + exit
# ═════════════════════════════════════════════════════════════════════════════
echo ""
echo -e "  ────────────────────────────────────────────"
echo -e "  ${BLD}Preflight results:  ✓ $PASS passed · ⚠ $WARN warnings · ✗ $FAIL failed${RST}"

if [[ $CRITICAL_FAIL -eq 1 ]] || [[ $FAIL -gt 0 ]]; then
  echo -e "\n  ${RED}${BLD}ABORT — critical pre-flight failure. Do not proceed with mission.${RST}"
  echo -e "  Remediation:"
  echo -e "    Hub down?  bash scripts/offline/start-hub-full.sh  (Mac)"
  echo -e "               powershell -File scripts\\offline\\start-windows-hub.ps1  (Windows)"
  echo -e "    Firewall?  sudo bash scripts/offline/verify-hub-ports.sh --fix  (Mac)"
  echo -e "               powershell -File scripts\\offline\\verify-hub-ports.ps1 -Fix  (Windows)"
  echo ""
  exit 2
elif [[ $WARN -gt 0 ]]; then
  echo -e "\n  ${YEL}${BLD}DEGRADED — optional services offline. Proceed with caution.${RST}\n"
  exit 1
else
  echo -e "\n  ${GRN}${BLD}ALL CLEAR — mission is GO.${RST}\n"
  exit 0
fi

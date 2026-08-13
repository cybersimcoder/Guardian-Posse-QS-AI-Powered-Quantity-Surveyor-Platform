#!/usr/bin/env bash
# GP-#2104 GHNDIAG-CR — Self-Diagnostic Integrity Daemon
# Runs continuously (via systemd), checks service health every 60 seconds,
# auto-heals failed services, reports posture to local dashboard API.
# Error codes (ERR-xxx) map to the GP Home Network knowledge base.
#
# Regulatory: NIST SI-4/7, AU-2, CP-10; CMMC SI.L2-3.14.x
#
# Usage:
#   sudo bash self-diagnostic.sh            # run as daemon
#   sudo bash self-diagnostic.sh --once     # single health check
#   sudo bash self-diagnostic.sh --report   # print last report
set -euo pipefail

GP_HOME_DIR="/opt/gp-home"
GP_RECEIPT_DIR="${GP_HOME_DIR}/receipts"
HEALTH_FILE="${GP_HOME_DIR}/health.json"
DIAG_LOG="/var/log/gp-home-diagnostic.log"
SESSION_SECRET=$(cat "${GP_HOME_DIR}/.session-secret" 2>/dev/null || echo "dev-secret")
DASHBOARD_PORT="${DASHBOARD_PORT:-3000}"

RED='\033[0;31m'; GREEN='\033[0;32m'; AMBER='\033[0;33m'; CYAN='\033[0;36m'; NC='\033[0m'
log()  { echo -e "${CYAN}[GHNDIAG]${NC} $*" | tee -a "${DIAG_LOG}"; }
ok()   { echo -e "${GREEN}[GHNDIAG ✓]${NC} $*" | tee -a "${DIAG_LOG}"; }
warn() { echo -e "${AMBER}[GHNDIAG !]${NC} $*" | tee -a "${DIAG_LOG}"; }

# ── Single health check ───────────────────────────────────────────────────────
run_health_check() {
  local TIMESTAMP
  TIMESTAMP=$(date -u +%Y-%m-%dT%H:%M:%SZ)
  local ERRORS=()
  local WARNINGS=()
  local STATUS="green"

  # Disk space
  local DISK_PCT
  DISK_PCT=$(df / | awk 'NR==2{print $5}' | tr -d '%')
  if [[ ${DISK_PCT} -gt 90 ]]; then
    ERRORS+=("ERR-DISK-001: Disk usage ${DISK_PCT}% — critical (>90%)")
    STATUS="red"
  elif [[ ${DISK_PCT} -gt 75 ]]; then
    WARNINGS+=("WARN-DISK-001: Disk usage ${DISK_PCT}% — warning (>75%)")
    [[ "${STATUS}" != "red" ]] && STATUS="amber"
  fi

  # CPU temperature (Raspberry Pi)
  local CPU_TEMP=0
  if [[ -f /sys/class/thermal/thermal_zone0/temp ]]; then
    CPU_TEMP=$(awk '{printf "%.1f", $1/1000}' /sys/class/thermal/thermal_zone0/temp)
    CPU_TEMP_INT=${CPU_TEMP%.*}
    if [[ ${CPU_TEMP_INT} -gt 80 ]]; then
      ERRORS+=("ERR-TEMP-001: CPU temp ${CPU_TEMP}°C — critical (>80°C)")
      STATUS="red"
    elif [[ ${CPU_TEMP_INT} -gt 70 ]]; then
      WARNINGS+=("WARN-TEMP-001: CPU temp ${CPU_TEMP}°C — warning (>70°C)")
      [[ "${STATUS}" != "red" ]] && STATUS="amber"
    fi
  fi

  # Memory
  local MEM_FREE_KB
  MEM_FREE_KB=$(awk '/MemAvailable/{print $2}' /proc/meminfo 2>/dev/null || echo 999999)
  local MEM_TOTAL_KB
  MEM_TOTAL_KB=$(awk '/MemTotal/{print $2}' /proc/meminfo 2>/dev/null || echo 1)
  local MEM_PCT=$(( (MEM_TOTAL_KB - MEM_FREE_KB) * 100 / MEM_TOTAL_KB ))
  if [[ ${MEM_PCT} -gt 90 ]]; then
    ERRORS+=("ERR-MEM-001: Memory usage ${MEM_PCT}% — critical")
    STATUS="red"
  fi

  # OpenVPN service
  if ! systemctl is-active --quiet openvpn-server@gp-home 2>/dev/null; then
    WARNINGS+=("WARN-VPN-001: OpenVPN server not running — attempting restart")
    systemctl start openvpn-server@gp-home 2>/dev/null && \
      ok "Auto-healed: openvpn-server@gp-home restarted" || \
      ERRORS+=("ERR-VPN-001: OpenVPN server restart failed — check /var/log/openvpn.log")
    [[ "${STATUS}" != "red" ]] && STATUS="amber"
  fi

  # Dashboard service
  if ! curl -fsS "http://localhost:${DASHBOARD_PORT}/api/ping" >/dev/null 2>&1; then
    WARNINGS+=("WARN-DASH-001: Dashboard not responding — attempting restart")
    systemctl start gp-home-dashboard 2>/dev/null && \
      ok "Auto-healed: gp-home-dashboard restarted" || \
      ERRORS+=("ERR-DASH-001: Dashboard restart failed")
    [[ "${STATUS}" != "red" ]] && STATUS="amber"
  fi

  # Internet connectivity
  local INTERNET="true"
  if ! ping -c1 -W3 1.1.1.1 &>/dev/null; then
    INTERNET="false"
    WARNINGS+=("WARN-NET-001: No internet — VPN remote connections unavailable")
    [[ "${STATUS}" != "red" ]] && STATUS="amber"
  fi

  # Tamper check (if manifest exists)
  local MANIFEST="${GP_HOME_DIR}/.gp-integrity-manifest.sha256"
  local TAMPER="false"
  if [[ -f "${MANIFEST}" ]]; then
    if ! sha256sum -c "${MANIFEST}" --quiet 2>/dev/null; then
      TAMPER="true"
      ERRORS+=("ERR-INTEGRITY-001: File tamper detected — manifest mismatch")
      STATUS="red"
    fi
  fi

  # Build JSON health report
  local ERROR_JSON WARN_JSON
  ERROR_JSON=$(printf '"%s",' "${ERRORS[@]+"${ERRORS[@]}"}" | sed 's/,$//')
  WARN_JSON=$(printf '"%s",' "${WARNINGS[@]+"${WARNINGS[@]}"}" | sed 's/,$//')

  local UPTIME_SECS
  UPTIME_SECS=$(awk '{print int($1)}' /proc/uptime 2>/dev/null || echo 0)

  cat > "${HEALTH_FILE}" <<EOF
{
  "status": "${STATUS}",
  "checkedAt": "${TIMESTAMP}",
  "disk": { "usedPct": ${DISK_PCT} },
  "cpuTempC": ${CPU_TEMP:-0},
  "memUsedPct": ${MEM_PCT},
  "internet": ${INTERNET},
  "tamperDetected": ${TAMPER},
  "uptimeSeconds": ${UPTIME_SECS},
  "errors": [${ERROR_JSON}],
  "warnings": [${WARN_JSON}]
}
EOF

  # Log summary
  if [[ "${STATUS}" == "green" ]]; then
    ok "Health: GREEN — disk ${DISK_PCT}% | temp ${CPU_TEMP}°C | mem ${MEM_PCT}% | internet ${INTERNET}"
  elif [[ "${STATUS}" == "amber" ]]; then
    warn "Health: AMBER — ${#WARNINGS[@]} warning(s)"
    for W in "${WARNINGS[@]+"${WARNINGS[@]}"}"; do warn "  ${W}"; done
  else
    warn "Health: RED — ${#ERRORS[@]} error(s)"
    for E in "${ERRORS[@]+"${ERRORS[@]}"}"; do warn "  ${E}"; done
  fi

  # GHNDIAG-CR receipt (on every check)
  local CRTA_PAYLOAD="{\"op\":\"GHNDIAG-CR\",\"status\":\"${STATUS}\",\"checkedAt\":\"${TIMESTAMP}\"}"
  local CRTA_TAG
  CRTA_TAG=$(echo -n "${CRTA_PAYLOAD}" | openssl dgst -sha256 -hmac "${SESSION_SECRET}" | awk '{print $2}' | head -c 32)
  echo "{\"receipt\":\"GHNDIAG-CR\",\"gp\":\"GP-#2104\",\"status\":\"${STATUS}\",\"checkedAt\":\"${TIMESTAMP}\",\"crtaTag\":\"${CRTA_TAG}\"}" \
    > "${GP_RECEIPT_DIR}/GHNDIAG-CR.json"
}

# ── Main ──────────────────────────────────────────────────────────────────────
mkdir -p "${GP_HOME_DIR}" "${GP_RECEIPT_DIR}"

case "${1:-}" in
  --once)
    run_health_check
    cat "${HEALTH_FILE}"
    ;;
  --report)
    [[ -f "${HEALTH_FILE}" ]] && cat "${HEALTH_FILE}" || echo '{"status":"no-report"}'
    ;;
  *)
    log "Self-diagnostic daemon started (interval: 60s)"
    while true; do
      run_health_check
      sleep 60
    done
    ;;
esac

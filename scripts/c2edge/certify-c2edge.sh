#!/usr/bin/env bash
# ============================================================
# C2EA-CR — C2 Edge ARCS Self-Certification (GP-#2020)
# FAM-C2E: C2 Edge Sovereignty Suite
#
# Runs on the Mac Mini (C2 Edge tier) to certify itself into
# the ARCS chain as a Tier-1 Edge node between Hub and Pi fleet.
#
# Usage:
#   bash certify-c2edge.sh [--hub-url URL] [--skip-upload] [--output-dir DIR]
# ============================================================
set -euo pipefail

VERSION="1.0.0"
GP_NUMBER="GP-#2020"
RECEIPT_ID="C2EA-CR"
FAMILY="FAM-C2E"
THRESHOLD=70

sha256_stream() {
  if command -v shasum >/dev/null 2>&1; then
    shasum -a 256 | awk '{print $1}'
  elif command -v sha256sum >/dev/null 2>&1; then
    sha256sum | awk '{print $1}'
  else
    openssl dgst -sha256 | awk '{print $NF}'
  fi
}

HUB_URL="${GP_HUB_URL:-http://macbook.local:3000}"
API_KEY="${GP_API_KEY:-}"
OUTPUT_DIR="${GP_ARC_ROOT:-/tmp/gp-c2edge/arcs}"
SKIP_UPLOAD=false
NODE_ID="${GP_EDGE_NODE_ID:-$(hostname -s)}"
LOG_FILE="/tmp/gp-c2edge/certify-c2edge.log"

RED='\033[0;31m'; YELLOW='\033[1;33m'; GREEN='\033[0;32m'; BLUE='\033[0;34m'; NC='\033[0m'
PASS_COUNT=0; WARN_COUNT=0; FAIL_COUNT=0; ASSURANCE_SCORE=0
EVIDENCE=()

pass()  { echo -e "${GREEN}[PASS]${NC}  $1"; ((PASS_COUNT++));  EVIDENCE+=("\"PASS:$1\""); }
warn()  { echo -e "${YELLOW}[WARN]${NC}  $1"; ((WARN_COUNT++));  EVIDENCE+=("\"WARN:$1\""); }
fail()  { echo -e "${RED}[FAIL]${NC}  $1"; ((FAIL_COUNT++));  EVIDENCE+=("\"FAIL:$1\""); }
info()  { echo -e "${BLUE}[INFO]${NC}  $1"; }

parse_args() {
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --hub-url)    HUB_URL="$2"; shift 2 ;;
      --output-dir) OUTPUT_DIR="$2"; shift 2 ;;
      --skip-upload) SKIP_UPLOAD=true; shift ;;
      *) echo "Unknown option: $1"; exit 1 ;;
    esac
  done
}

# ── Phase 1: Hardware Inventory ──────────────────────────────────────────────
phase_hardware() {
  info "Phase 1: Hardware inventory"

  # Must be macOS
  if [[ "$(uname -s)" == "Darwin" ]]; then
    CHIP=$(sysctl -n machdep.cpu.brand_string 2>/dev/null || echo "unknown")
    pass "macOS detected: $(sw_vers -productVersion) — $CHIP"
  else
    fail "C2 Edge certifier requires macOS (Mac Mini)"
    return
  fi

  # Memory check — C2 Edge needs at least 8 GB for inference relay
  MEM_GB=$(sysctl -n hw.memsize 2>/dev/null | awk '{printf "%.0f", $1/1073741824}')
  if [[ "${MEM_GB:-0}" -ge 8 ]]; then
    pass "Memory: ${MEM_GB} GB (inference relay capable)"
  elif [[ "${MEM_GB:-0}" -ge 4 ]]; then
    warn "Memory: ${MEM_GB} GB (minimum; 8 GB recommended for C2EI inference)"
  else
    fail "Memory: ${MEM_GB} GB (insufficient for C2 Edge role)"
  fi

  # Disk check — Edge log buffer needs at least 10 GB free
  FREE_GB=$(df -g / 2>/dev/null | awk 'NR==2{print $4}')
  if [[ "${FREE_GB:-0}" -ge 20 ]]; then
    pass "Disk free: ${FREE_GB} GB (log buffer: adequate)"
  elif [[ "${FREE_GB:-0}" -ge 10 ]]; then
    warn "Disk free: ${FREE_GB} GB (log buffer: marginal; recommend 20 GB+)"
  else
    fail "Disk free: ${FREE_GB} GB (insufficient for edge log buffer)"
  fi
}

# ── Phase 2: Required Services ──────────────────────────────────────────────
phase_services() {
  info "Phase 2: Service availability"

  # Ollama — required for C2EI inference relay
  if command -v ollama &>/dev/null && curl -s --max-time 3 http://localhost:11434/api/tags &>/dev/null; then
    MODEL_COUNT=$(curl -s http://localhost:11434/api/tags 2>/dev/null | python3 -c "import json,sys; d=json.load(sys.stdin); print(len(d.get('models',[])))" 2>/dev/null || echo "0")
    pass "Ollama running — ${MODEL_COUNT} model(s) available (C2EI inference relay ready)"
  elif command -v ollama &>/dev/null; then
    warn "Ollama installed but not running — start with: ollama serve"
  else
    warn "Ollama not installed — C2EI inference relay unavailable (install: brew install ollama)"
  fi

  # PostgreSQL — required for edge log buffer persistence
  if pg_isready -q 2>/dev/null || brew services list 2>/dev/null | grep -q "postgresql.*started"; then
    pass "PostgreSQL running (edge log buffer storage ready)"
  else
    warn "PostgreSQL not running — edge log buffer will use file fallback"
  fi

  # GP api-server — required for C2EL log relay and C2EV VeriGate anchor
  if curl -s --max-time 3 http://localhost:3000/api/health &>/dev/null; then
    pass "GP api-server running on :3000 (log relay endpoint available)"
  else
    warn "GP api-server not running locally — start with: bash scripts/offline/start.sh"
  fi

  # c2edge-daemon — the long-running Edge service
  if pgrep -f "c2edge-daemon" &>/dev/null; then
    pass "c2edge-daemon running (Hub absence monitoring active)"
  else
    warn "c2edge-daemon not running — start with: bash scripts/c2edge/c2edge-daemon.sh &"
  fi
}

# ── Phase 3: Hub Reachability ────────────────────────────────────────────────
phase_hub_reachability() {
  info "Phase 3: Hub reachability"

  if [[ -z "$HUB_URL" ]]; then
    warn "GP_HUB_URL not set — Hub reachability check skipped"
    return
  fi

  HEALTH_RESP=$(curl -s --max-time 5 "${HUB_URL}/api/health" 2>/dev/null || echo "")
  if [[ -n "$HEALTH_RESP" ]]; then
    pass "Hub reachable at ${HUB_URL} (C2EH Hub absence protocol can arm/disarm)"
  else
    warn "Hub not reachable at ${HUB_URL} — Hub absence protocol will trigger on start"
  fi

  # Check if Hub recognizes this Edge node
  if [[ -n "$API_KEY" ]]; then
    REG_RESP=$(curl -s --max-time 5 \
      -H "Authorization: Bearer ${API_KEY}" \
      "${HUB_URL}/api/c2edge/status" 2>/dev/null | \
      python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('edgeNodes',[{}])[0].get('nodeId','none'))" 2>/dev/null || echo "none")
    if [[ "$REG_RESP" == "$NODE_ID" ]]; then
      pass "Edge node registered with Hub (nodeId: $NODE_ID)"
    else
      warn "Edge node not yet registered — run install-c2edge.sh to register"
    fi
  fi
}

# ── Phase 4: Pi Fleet Connectivity ──────────────────────────────────────────
phase_pi_fleet() {
  info "Phase 4: Pi fleet connectivity"

  if [[ -z "${GP_PI_NODES:-}" ]]; then
    warn "GP_PI_NODES not set — Pi fleet connectivity check skipped"
    warn "Set GP_PI_NODES=192.168.1.x,192.168.1.y in .env.offline"
    return
  fi

  REACHABLE=0; UNREACHABLE=0
  IFS=',' read -ra PI_LIST <<< "$GP_PI_NODES"
  for PI_IP in "${PI_LIST[@]}"; do
    PI_IP="${PI_IP// /}"
    if ping -c 1 -W 1000 "$PI_IP" &>/dev/null; then
      ((REACHABLE++))
    else
      ((UNREACHABLE++))
      warn "Pi unreachable: $PI_IP"
    fi
  done

  TOTAL=$(( REACHABLE + UNREACHABLE ))
  if [[ "$TOTAL" -eq 0 ]]; then
    warn "No Pi nodes configured"
  elif [[ "$UNREACHABLE" -eq 0 ]]; then
    pass "All ${REACHABLE} Pi node(s) reachable from C2 Edge"
  else
    warn "${REACHABLE}/${TOTAL} Pi nodes reachable — C2EF fleet health broker will flag gaps"
  fi
}

# ── Phase 5: Network Sovereignty Check ──────────────────────────────────────
phase_network() {
  info "Phase 5: Network sovereignty"

  # Check if WireGuard is available (C2EN Edge Network Governance)
  if command -v wg &>/dev/null; then
    WG_IFACES=$(wg show interfaces 2>/dev/null | wc -w | tr -d ' ')
    if [[ "${WG_IFACES:-0}" -gt 0 ]]; then
      pass "WireGuard active — ${WG_IFACES} interface(s) (C2EN network governance ready)"
    else
      warn "WireGuard installed but no active tunnels — configure for C2EN mesh governance"
    fi
  else
    warn "WireGuard not installed — install: brew install wireguard-tools"
  fi

  # Check if network interface is stable (not just WiFi)
  if networksetup -listallhardwareports 2>/dev/null | grep -q "Ethernet"; then
    ETHERNET_STATUS=$(networksetup -getinfo Ethernet 2>/dev/null | grep "^IP address:" | awk '{print $3}')
    if [[ -n "$ETHERNET_STATUS" ]]; then
      pass "Ethernet connected: ${ETHERNET_STATUS} (stable C2 Edge connectivity)"
    else
      warn "Ethernet port present but not connected — wired connection recommended for C2 Edge"
    fi
  else
    warn "No Ethernet detected — wired connection strongly recommended for C2 Edge reliability"
  fi
}

# ── Phase 6: Assurance Scoring & Receipt Generation ─────────────────────────
compute_score_and_generate_receipt() {
  TOTAL_CHECKS=$(( PASS_COUNT + WARN_COUNT + FAIL_COUNT ))
  if [[ "$TOTAL_CHECKS" -gt 0 ]]; then
    ASSURANCE_SCORE=$(( (PASS_COUNT * 100) / TOTAL_CHECKS ))
  fi

  if [[ "$FAIL_COUNT" -gt 0 ]]; then
    CERT_STATUS="FAILED"
  elif [[ "$ASSURANCE_SCORE" -ge "$THRESHOLD" ]]; then
    [[ "$WARN_COUNT" -eq 0 ]] && CERT_STATUS="CERTIFIED" || CERT_STATUS="CERTIFIED_WITH_WARNINGS"
  else
    CERT_STATUS="FAILED"
  fi

  TIMESTAMP=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
  SEAL=$(printf '%s\n' "${NODE_ID}:${TIMESTAMP}:${ASSURANCE_SCORE}:${CERT_STATUS}" | sha256_stream)

  mkdir -p "$OUTPUT_DIR"
  RECEIPT_FILE="${OUTPUT_DIR}/c2ea-receipt-${NODE_ID}.json"

  EVIDENCE_JSON=$(printf '%s,' "${EVIDENCE[@]}")
  EVIDENCE_JSON="[${EVIDENCE_JSON%,}]"

  cat > "$RECEIPT_FILE" <<JSON
{
  "receiptId": "${RECEIPT_ID}",
  "gp": "${GP_NUMBER}",
  "family": "${FAMILY}",
  "version": "${VERSION}",
  "node": "$(hostname)",
  "nodeId": "${NODE_ID}",
  "role": "C2_EDGE",
  "tier": 1,
  "status": "${CERT_STATUS}",
  "assuranceScore": ${ASSURANCE_SCORE},
  "threshold": ${THRESHOLD},
  "passCount": ${PASS_COUNT},
  "warnCount": ${WARN_COUNT},
  "failCount": ${FAIL_COUNT},
  "hubUrl": "${HUB_URL}",
  "timestamp": "${TIMESTAMP}",
  "evidence": ${EVIDENCE_JSON},
  "arcamSeal": "${SEAL}"
}
JSON

  echo ""
  info "Receipt written: ${RECEIPT_FILE}"
  echo -e "${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
  echo -e "  C2EA-CR ${RECEIPT_ID}  ·  ${CERT_STATUS}"
  echo -e "  Assurance Score: ${ASSURANCE_SCORE}/100  (threshold: ${THRESHOLD})"
  echo -e "  PASS: ${PASS_COUNT}  WARN: ${WARN_COUNT}  FAIL: ${FAIL_COUNT}"
  echo -e "  Seal: ${SEAL:0:16}…"
  echo -e "${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
}

# ── Phase 7: Hub Upload ──────────────────────────────────────────────────────
upload_receipt() {
  [[ "$SKIP_UPLOAD" == true ]] && { info "Upload skipped (--skip-upload)"; return; }
  [[ -z "$API_KEY" ]] && { warn "GP_API_KEY not set — skipping Hub upload"; return; }
  [[ -z "$HUB_URL" ]] && { warn "GP_HUB_URL not set — skipping Hub upload"; return; }

  info "Uploading receipt to Hub..."
  RECEIPT_JSON=$(cat "$RECEIPT_FILE")
  UPLOAD_RESP=$(curl -s --max-time 10 \
    -X POST \
    -H "Authorization: Bearer ${API_KEY}" \
    -H "Content-Type: application/json" \
    -d "{\"receipt\": ${RECEIPT_JSON}}" \
    "${HUB_URL}/api/c2edge/arcs-receipt" 2>/dev/null || echo '{"error":"unreachable"}')

  if echo "$UPLOAD_RESP" | python3 -c "import json,sys; d=json.load(sys.stdin); exit(0 if d.get('ok') else 1)" 2>/dev/null; then
    pass "Receipt uploaded to Hub"
  else
    warn "Receipt upload failed — Hub may be offline (receipt saved locally)"
  fi
}

main() {
  parse_args "$@"
  mkdir -p "$(dirname "$LOG_FILE")"

  echo ""
  echo -e "${BLUE}╔══════════════════════════════════════════════════════╗${NC}"
  echo -e "${BLUE}║  C2EA-CR — C2 Edge ARCS Self-Certification          ║${NC}"
  echo -e "${BLUE}║  ${GP_NUMBER} · FAM-C2E · Mac Mini C2 Edge Tier    ║${NC}"
  echo -e "${BLUE}╚══════════════════════════════════════════════════════╝${NC}"
  echo ""

  phase_hardware
  echo ""
  phase_services
  echo ""
  phase_hub_reachability
  echo ""
  phase_pi_fleet
  echo ""
  phase_network
  echo ""
  compute_score_and_generate_receipt
  upload_receipt

  [[ "$CERT_STATUS" == "FAILED" ]] && exit 1 || exit 0
}

main "$@"

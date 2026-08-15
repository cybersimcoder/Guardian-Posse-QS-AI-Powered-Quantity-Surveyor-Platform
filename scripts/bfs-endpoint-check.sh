#!/usr/bin/env bash
# bfs-endpoint-check.sh
#
# Live endpoint regression check — run before any BFS (Business-Focused Showcase) demo.
#
# Usage:
#   bash scripts/bfs-endpoint-check.sh [BASE_URL]
#
# Examples:
#   bash scripts/bfs-endpoint-check.sh                          # uses $GP_API_BASE or default dev URL
#   bash scripts/bfs-endpoint-check.sh https://api.example.com
#
# Each check line: METHOD path expected_status [json_key=expected_value]
# Exit 0 = all green · Exit 1 = one or more failures

set -euo pipefail

BASE_URL="${1:-${GP_API_BASE:-http://localhost:5000}}"
TIMEOUT=10   # seconds per request
RETRIES=2    # retry on transient failures before marking FAIL
PASS=0
FAIL=0
WARN=0

# ── Colours ──────────────────────────────────────────────────────────────────
GREEN="\033[0;32m"; RED="\033[0;31m"; YELLOW="\033[0;33m"; RESET="\033[0m"
ok()   { echo -e "${GREEN}  ✅ PASS${RESET}  $*"; PASS=$((PASS+1)); }
fail() { echo -e "${RED}  ❌ FAIL${RESET}  $*"; FAIL=$((FAIL+1)); }
warn() { echo -e "${YELLOW}  ⚠️  WARN${RESET}  $*"; WARN=$((WARN+1)); }

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "  GP BFS ENDPOINT REGRESSION CHECK"
echo "  Base URL : $BASE_URL"
echo "  Timeout  : ${TIMEOUT}s / Retries: $RETRIES"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# ── Helper: HTTP GET with retry ───────────────────────────────────────────────
check_get() {
  local label="$1"
  local path="$2"
  local expected_status="${3:-200}"
  local json_key="${4:-}"
  local json_val="${5:-}"

  local attempt=0
  local status body
  while [ $attempt -le $RETRIES ]; do
    status=$(curl -s -o /tmp/_bfs_body -w "%{http_code}" \
      --max-time "$TIMEOUT" \
      -H "Accept: application/json" \
      "${BASE_URL}${path}" 2>/dev/null || echo "000")
    body=$(cat /tmp/_bfs_body 2>/dev/null || echo "")
    if [ "$status" != "000" ]; then break; fi
    attempt=$((attempt+1))
    sleep 1
  done

  if [ "$status" = "000" ]; then
    fail "$label → connection refused / timeout (${path})"
    return
  fi

  if [ "$status" != "$expected_status" ]; then
    fail "$label → HTTP $status (expected $expected_status) [${path}]"
    return
  fi

  if [ -n "$json_key" ]; then
    local actual
    actual=$(echo "$body" | python3 -c \
      "import sys,json; d=json.load(sys.stdin); print(d.get('$json_key','__missing__'))" 2>/dev/null || echo "__err__")
    if [ "$actual" != "$json_val" ]; then
      fail "$label → $json_key=\"$actual\" (expected \"$json_val\") [${path}]"
      return
    fi
  fi

  ok "$label [HTTP $status] ${path}"
}

# ── Helper: POST check ────────────────────────────────────────────────────────
check_post() {
  local label="$1"
  local path="$2"
  local body_json="${3:-{}}"
  local expected_status="${4:-200}"

  local attempt=0
  local status
  while [ $attempt -le $RETRIES ]; do
    status=$(curl -s -o /tmp/_bfs_body -w "%{http_code}" \
      --max-time "$TIMEOUT" \
      -X POST \
      -H "Content-Type: application/json" \
      -d "$body_json" \
      "${BASE_URL}${path}" 2>/dev/null || echo "000")
    if [ "$status" != "000" ]; then break; fi
    attempt=$((attempt+1))
    sleep 1
  done

  if [ "$status" = "000" ]; then
    fail "$label → connection refused / timeout (${path})"
    return
  fi
  if [ "$status" != "$expected_status" ]; then
    fail "$label → HTTP $status (expected $expected_status) [${path}]"
    return
  fi
  ok "$label [HTTP $status] ${path}"
}

# ═══════════════════════════════════════════════════════════════════
#  TIER 1 — Infrastructure (must pass for any BFS demo)
# ═══════════════════════════════════════════════════════════════════
echo "── TIER 1: Infrastructure ─────────────────────────────────"
check_get  "Health check"              "/api/healthz"               200 "status" "ok"
check_get  "Health (alias)"           "/api-server/api/healthz"    200 "status" "ok"

# ═══════════════════════════════════════════════════════════════════
#  TIER 2 — Legal AI (BFS demo critical path)
# ═══════════════════════════════════════════════════════════════════
echo ""
echo "── TIER 2: Legal AI ───────────────────────────────────────"
check_get  "Legal verify spec"        "/api/legal-verify/spec"     200
check_get  "Verifier hashes"          "/legal-verify/verifier-hashes" 200

# ═══════════════════════════════════════════════════════════════════
#  TIER 3 — Compliance & Evidence (BFS demo critical path)
# ═══════════════════════════════════════════════════════════════════
echo ""
echo "── TIER 3: Compliance & Evidence ─────────────────────────"
check_get  "CMMC evidence status"     "/api/cmmc-evidence/status"  200
check_get  "SGG posture"              "/api/sgg/posture"            200
check_get  "LAP spec"                 "/api/lap/spec"               200

# ═══════════════════════════════════════════════════════════════════
#  TIER 4 — CRM & Pipeline (BFS sales demo)
# ═══════════════════════════════════════════════════════════════════
echo ""
echo "── TIER 4: CRM & Pipeline ─────────────────────────────────"
check_get  "CRM contacts"             "/api/crm/contacts"           200
check_get  "CRM deals"                "/api/crm/deals"              200
check_get  "Leads list"               "/api/leads"                  200

# ═══════════════════════════════════════════════════════════════════
#  TIER 5 — AI Task Scheduler (Pi fleet demo)
# ═══════════════════════════════════════════════════════════════════
echo ""
echo "── TIER 5: AI Task Scheduler ─────────────────────────────"
check_get  "ATS spec"                 "/api/ats/spec"               200
check_get  "ATS task types"           "/api/ats/task-types"         200
check_get  "ATS load report"          "/api/ats/load"               200

# ═══════════════════════════════════════════════════════════════════
#  TIER 6 — Pi Infrastructure
# ═══════════════════════════════════════════════════════════════════
echo ""
echo "── TIER 6: Pi Infrastructure ─────────────────────────────"
check_get  "LCH status"               "/api/lch/status"             200
check_get  "SXC channels"             "/api/sxc/channels"           200
check_get  "LNA sessions"             "/api/lna/sessions"           200

# ═══════════════════════════════════════════════════════════════════
#  Summary
# ═══════════════════════════════════════════════════════════════════
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo -e "  ${GREEN}PASS: $PASS${RESET}   ${RED}FAIL: $FAIL${RESET}   ${YELLOW}WARN: $WARN${RESET}"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

if [ "$FAIL" -gt 0 ]; then
  echo -e "${RED}❌ BFS ENDPOINT CHECK FAILED — do not proceed to demo${RESET}"
  exit 1
else
  echo -e "${GREEN}✅ ALL ENDPOINTS GREEN — safe to demo${RESET}"
  exit 0
fi

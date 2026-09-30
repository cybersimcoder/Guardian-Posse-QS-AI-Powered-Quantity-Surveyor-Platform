#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  SpiderClaw™ Pi Smoke Test
#  Guardian Posse · FAM-SW GP-#560–#563
#
#  Run this ON the Pi after install.sh (or firstboot-setup.sh) completes.
#  Validates every install phase, all background services, key material,
#  the AI inference path, egress guard posture, and the field-status API.
#
#  Usage:
#    sudo bash smoke-test.sh [--no-inference] [--no-egress] [--json]
#
#  Options:
#    --no-inference   Skip the Ollama inference call (faster, no model load needed)
#    --no-egress      Skip the egress-block check
#    --json           Write machine-readable result to /tmp/sc-smoke-<ts>.json
#    --api-only       Expect API-only bundle (skip nginx / web app checks)
#    --quiet          Suppress per-check output; show summary only
#
#  Exit codes:
#    0 — all checks pass
#    1 — one or more checks failed (details above exit)
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

# ── Defaults ──────────────────────────────────────────────────────────────────
INSTALL_DIR="/opt/spiderclaw"
KEYS_DIR="/etc/spiderclaw/keys"
STATUS_FILE="/boot/firmware/spiderclaw-status.txt"
API_PORT="${PORT:-8080}"
API_BASE="http://localhost:${API_PORT}"

RUN_INFERENCE=1
RUN_EGRESS=1
JSON_OUTPUT=0
API_ONLY=0
QUIET=0

for arg in "$@"; do
  case "$arg" in
    --no-inference) RUN_INFERENCE=0 ;;
    --no-egress)    RUN_EGRESS=0    ;;
    --json)         JSON_OUTPUT=1   ;;
    --api-only)     API_ONLY=1      ;;
    --quiet)        QUIET=1         ;;
  esac
done

# ── Colours ───────────────────────────────────────────────────────────────────
RED='\033[0;31m'; GREEN='\033[0;32m'; AMBER='\033[0;33m'
CYAN='\033[0;36m'; BOLD='\033[1m'; RESET='\033[0m'

# ── Tracking ──────────────────────────────────────────────────────────────────
PASS=0; FAIL=0; SKIP=0
RESULTS=()   # "PASS|FAIL|SKIP <check-id> <detail>"

# ── Helpers ───────────────────────────────────────────────────────────────────
ts() { date '+%Y-%m-%d %H:%M:%S'; }

section() {
  [ "$QUIET" -eq 0 ] && echo -e "\n${CYAN}${BOLD}── $* ──${RESET}"
}

check_pass() {
  local id="$1"; local detail="${2:-}"
  PASS=$((PASS+1))
  RESULTS+=("PASS|${id}|${detail}")
  [ "$QUIET" -eq 0 ] && echo -e "  ${GREEN}✓${RESET} ${id}${detail:+  — ${detail}}"
}

check_fail() {
  local id="$1"; local detail="${2:-}"
  FAIL=$((FAIL+1))
  RESULTS+=("FAIL|${id}|${detail}")
  echo -e "  ${RED}✗ FAIL${RESET} ${id}${detail:+  — ${detail}}"
}

check_skip() {
  local id="$1"; local detail="${2:-}"
  SKIP=$((SKIP+1))
  RESULTS+=("SKIP|${id}|${detail}")
  [ "$QUIET" -eq 0 ] && echo -e "  ${AMBER}·${RESET} ${id}  [SKIP]${detail:+  — ${detail}}"
}

# ── Header ────────────────────────────────────────────────────────────────────
echo ""
echo -e "${BOLD}═══════════════════════════════════════════════════════${RESET}"
echo -e "${CYAN}${BOLD}  SpiderClaw™ Pi Smoke Test${RESET}"
echo -e "  Node   : $(hostname)"
echo -e "  Arch   : $(uname -m)"
echo -e "  Kernel : $(uname -r)"
echo -e "  Time   : $(ts)"
echo -e "${BOLD}═══════════════════════════════════════════════════════${RESET}"

# ─────────────────────────────────────────────────────────────────────────────
# SECTION 1 — Phase 1 receipts (Site Lace)
# ─────────────────────────────────────────────────────────────────────────────
section "PHASE 1 · Site Lace receipts"

if [ -f "${KEYS_DIR}/scsl-receipt.json" ]; then
  ARCH_IN_RECEIPT=$(grep -o '"arch":"[^"]*"' "${KEYS_DIR}/scsl-receipt.json" | cut -d'"' -f4 || echo "")
  if [ "$(uname -m)" = "$ARCH_IN_RECEIPT" ]; then
    check_pass "SCSL-CR arch matches running kernel" "$ARCH_IN_RECEIPT"
  else
    check_fail "SCSL-CR arch mismatch" "receipt=$ARCH_IN_RECEIPT running=$(uname -m)"
  fi

  MODEL_IN_RECEIPT=$(grep -o '"selectedModel":"[^"]*"' "${KEYS_DIR}/scsl-receipt.json" | cut -d'"' -f4 || echo "")
  if [ -n "$MODEL_IN_RECEIPT" ]; then
    check_pass "SCSL-CR model recorded" "$MODEL_IN_RECEIPT"
  else
    check_fail "SCSL-CR missing selectedModel field"
  fi
else
  check_fail "SCSL-CR receipt missing" "${KEYS_DIR}/scsl-receipt.json not found"
fi

# Status file (written by firstboot or manual install)
if [ -f "$STATUS_FILE" ]; then
  STATUS_VAL=$(grep '^STATUS=' "$STATUS_FILE" | cut -d= -f2 || echo "")
  if [ "$STATUS_VAL" = "READY" ]; then
    check_pass "STATUS=READY in spiderclaw-status.txt"
  else
    check_fail "STATUS file not READY" "STATUS=${STATUS_VAL}"
  fi
else
  check_skip "spiderclaw-status.txt" "not present (expected only with firstboot-setup.sh flow)"
fi

# ─────────────────────────────────────────────────────────────────────────────
# SECTION 1b — Verified bundle installation evidence
# ─────────────────────────────────────────────────────────────────────────────
section "VERIFIED BUNDLE · Installation evidence"

MANIFEST_EVIDENCE="${KEYS_DIR}/bundle-manifest.json"
INSTALL_RECEIPT="${KEYS_DIR}/install-verification-receipt.json"
if [ -f "$MANIFEST_EVIDENCE" ] && node -e '
const m=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));
if (m.schema !== "spiderclaw.bundle-manifest.v1" || m.architectureTarget !== "linux/arm64" ||
    !/^[a-f0-9]{64}$/i.test(m.bundle?.sha256 || "") || !Array.isArray(m.artifacts)) process.exit(1);
' "$MANIFEST_EVIDENCE" 2>/dev/null; then
  check_pass "Bundle manifest evidence valid" "ARM64 manifest retained"
else
  check_fail "Bundle manifest evidence missing or invalid"
fi
if [ -f "$INSTALL_RECEIPT" ] && node -e '
const r=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));
if (r.schema !== "spiderclaw.install-verification.v1" || !r.databaseAccessible ||
    !r.logAggregationReady || !r.apiHealth || !r.fieldStatus ||
    !/^[a-f0-9]{64}$/i.test(r.bundleSha256 || "")) process.exit(1);
' "$INSTALL_RECEIPT" 2>/dev/null; then
  check_pass "Local installation verification receipt valid" "not independent certification"
else
  check_fail "Installation verification receipt missing or invalid"
fi

# ─────────────────────────────────────────────────────────────────────────────
# SECTION 2 — Phase 2 dependencies (services running)
# ─────────────────────────────────────────────────────────────────────────────
section "PHASE 2 · Dependencies"

# Node.js
if command -v node > /dev/null 2>&1; then
  NODE_MAJ=$(node -e 'console.log(process.versions.node.split(".")[0])')
  if [ "$NODE_MAJ" -ge 20 ]; then
    check_pass "Node.js ≥ 20" "$(node --version)"
  else
    check_fail "Node.js < 20" "$(node --version)"
  fi
else
  check_fail "Node.js not found"
fi

# PostgreSQL service
if systemctl is-active --quiet postgresql 2>/dev/null || \
   pg_isready -q 2>/dev/null; then
  check_pass "PostgreSQL service active"
else
  check_fail "PostgreSQL not responding" "pg_isready failed"
fi

# Ollama service
if curl -sf http://localhost:11434/api/version > /dev/null 2>&1; then
  OLLAMA_VER=$(curl -sf http://localhost:11434/api/version 2>/dev/null | grep -o '"version":"[^"]*"' | cut -d'"' -f4 || echo "unknown")
  check_pass "Ollama service responding" "v${OLLAMA_VER}"
else
  check_fail "Ollama not responding" "http://localhost:11434/api/version"
fi

# nginx (only if not api-only)
if [ "$API_ONLY" -eq 0 ]; then
  if systemctl is-active --quiet nginx 2>/dev/null; then
    check_pass "nginx service active"
  else
    check_fail "nginx not running"
  fi
else
  check_skip "nginx" "--api-only mode"
fi

# SpiderClaw systemd service
if systemctl is-active --quiet spiderclaw 2>/dev/null; then
  check_pass "spiderclaw systemd unit active"
else
  check_fail "spiderclaw service not active" "journalctl -u spiderclaw -n 20"
fi

# ─────────────────────────────────────────────────────────────────────────────
# SECTION 3 — Phase 3: Ollama model loaded
# ─────────────────────────────────────────────────────────────────────────────
section "PHASE 3 · Offline model"

EXPECTED_MODEL=$(grep '"selectedModel"' "${KEYS_DIR}/scsl-receipt.json" 2>/dev/null | cut -d'"' -f4 || echo "")
if [ -z "$EXPECTED_MODEL" ]; then
  # Fall back to reading the .env
  EXPECTED_MODEL=$(grep '^AI_LOCAL_MODEL=' "${INSTALL_DIR}/.env" 2>/dev/null | cut -d= -f2 || echo "")
fi

if [ -n "$EXPECTED_MODEL" ]; then
  if ollama list 2>/dev/null | awk '{print $1}' | grep -q "^${EXPECTED_MODEL}"; then
    check_pass "Ollama model present" "$EXPECTED_MODEL"
  else
    check_fail "Ollama model not found" "expected ${EXPECTED_MODEL} — run: ollama pull ${EXPECTED_MODEL}"
  fi
else
  check_skip "Ollama model check" "could not determine expected model name"
fi

# ─────────────────────────────────────────────────────────────────────────────
# SECTION 4 — Phase 4: SCGN key material
# ─────────────────────────────────────────────────────────────────────────────
section "PHASE 4 · Key material (SCGN-CR)"

_require_key() {
  local path="$1"; local label="$2"; local mode="${3:-}"
  if [ -f "$path" ]; then
    if [ -n "$mode" ]; then
      ACTUAL_MODE=$(stat -c '%a' "$path" 2>/dev/null || stat -f '%Lp' "$path" 2>/dev/null || echo "")
      if [ "$ACTUAL_MODE" = "$mode" ]; then
        check_pass "${label}" "mode ${mode}"
      else
        check_fail "${label} wrong permissions" "expected ${mode}, got ${ACTUAL_MODE}"
      fi
    else
      check_pass "${label}" "$path"
    fi
  else
    check_fail "${label} missing" "$path"
  fi
}

_require_key "${KEYS_DIR}/spiderclaw.key.pem" "Private key (PKCS8)" "600"
_require_key "${KEYS_DIR}/spiderclaw.pub.pem" "Public key (SPKI)"
_require_key "${KEYS_DIR}/genesis.json"       "SCGN genesis bundle"
_require_key "${KEYS_DIR}/.env.keys"          "Key env fragment"     "600"
_require_key "${KEYS_DIR}/governance.key.hex" "CRTA governance key"  "600"

# Validate genesis JSON is valid
if [ -f "${KEYS_DIR}/genesis.json" ]; then
  if node -e "JSON.parse(require('fs').readFileSync('${KEYS_DIR}/genesis.json','utf8'))" 2>/dev/null; then
    GENESIS_NODE=$(grep '"node"' "${KEYS_DIR}/genesis.json" | cut -d'"' -f4 || echo "")
    if [ "$GENESIS_NODE" = "$(hostname)" ]; then
      check_pass "Genesis node matches hostname" "$(hostname)"
    else
      check_fail "Genesis node mismatch" "genesis=${GENESIS_NODE} running=$(hostname)"
    fi
  else
    check_fail "genesis.json is not valid JSON"
  fi
fi

# ─────────────────────────────────────────────────────────────────────────────
# SECTION 5 — Phase 5: Environment / .env integrity
# ─────────────────────────────────────────────────────────────────────────────
section "PHASE 5 · .env integrity"

ENV_FILE="${INSTALL_DIR}/.env"
if [ -f "$ENV_FILE" ]; then
  check_pass ".env present" "$ENV_FILE"

  _check_env_key() {
    local key="$1"; local expected="${2:-}"
    local val
    val=$(grep "^${key}=" "$ENV_FILE" | cut -d= -f2- || echo "")
    if [ -z "$val" ]; then
      check_fail ".env missing ${key}"
    elif [ -n "$expected" ] && [ "$val" != "$expected" ]; then
      check_fail ".env ${key} wrong value" "expected=${expected} got=${val}"
    else
      check_pass ".env ${key}" "${expected:-$val}"
    fi
  }

  _check_env_secret_key() {
    local key="$1"
    # Report only presence; the JSON report also retains check details.
    if grep -qE "^${key}=.+" "$ENV_FILE"; then
      check_pass ".env ${key}" "present (value redacted)"
    else
      check_fail ".env missing ${key}"
    fi
  }

  _check_env_key "AI_PROVIDER_DEFAULT" "local"
  _check_env_key "ENCLAVE_OFFLINE"     "1"
  _check_env_key "NODE_ENV"            "production"
  _check_env_secret_key "DATABASE_URL"

  # Permissions
  ENV_MODE=$(stat -c '%a' "$ENV_FILE" 2>/dev/null || stat -f '%Lp' "$ENV_FILE" 2>/dev/null || echo "")
  if [ "$ENV_MODE" = "600" ]; then
    check_pass ".env permissions" "600"
  else
    check_fail ".env permissions insecure" "expected 600, got ${ENV_MODE}"
  fi
else
  check_fail ".env missing" "$ENV_FILE"
fi

# ─────────────────────────────────────────────────────────────────────────────
# SECTION 6 — Phase 6: Web apps (nginx)
# ─────────────────────────────────────────────────────────────────────────────
section "PHASE 6 · Web apps (nginx)"

if [ "$API_ONLY" -eq 1 ]; then
  check_skip "nginx web app checks" "--api-only mode"
else
  _check_http() {
    local label="$1"; local url="$2"; local expect_code="${3:-200}"
    local code
    code=$(curl -so /dev/null -w '%{http_code}' --connect-timeout 5 "$url" 2>/dev/null || echo "000")
    if [ "$code" = "$expect_code" ]; then
      check_pass "${label}" "HTTP ${code}"
    else
      check_fail "${label}" "expected HTTP ${expect_code}, got ${code} — ${url}"
    fi
  }

  _check_http "Guardian Posse QS (port 80)" "http://localhost/"
  _check_http "PCM^RTOS (port 80)" "http://localhost/guardianposse-grid/"
  _check_http "Nuclear Tools (port 80)" "http://localhost/nuclear/"
  _check_http "Verified Legal AI (port 80)" "http://localhost/verified-legal-ai/"

  # nginx config valid
  if nginx -t 2>/dev/null; then
    check_pass "nginx config syntax valid"
  else
    check_fail "nginx config invalid" "run: nginx -t"
  fi
fi

# ─────────────────────────────────────────────────────────────────────────────
# SECTION 7 — Phase 7: SpiderClaw API health
# ─────────────────────────────────────────────────────────────────────────────
section "PHASE 7 · SpiderClaw API"

# Basic health endpoint
HEALTH_CODE=$(curl -so /dev/null -w '%{http_code}' --connect-timeout 10 \
  "${API_BASE}/health" 2>/dev/null || echo "000")
if [ "$HEALTH_CODE" = "200" ]; then
  check_pass "/health" "HTTP 200"
else
  check_fail "/health failed" "HTTP ${HEALTH_CODE} — is spiderclaw service running?"
fi

# Field status endpoint
FIELD_STATUS_RESP=$(curl -sf --connect-timeout 10 \
  "${API_BASE}/api/spiderclaw/field/status" 2>/dev/null || echo "")

if echo "$FIELD_STATUS_RESP" | node -e 'let d=process.stdin.resume();let t="";d.on("data",c=>t+=c);d.on("end",()=>{try{JSON.parse(t);process.exit(0)}catch{process.exit(1)}})' 2>/dev/null; then
  check_pass "/api/spiderclaw/field/status returns JSON"

  # Verify key fields
  for field in model keyStatus bootPhase; do
    if echo "$FIELD_STATUS_RESP" | grep -q "\"${field}\""; then
      check_pass "  field status.${field} present"
    else
      check_fail "  field status.${field} missing from response"
    fi
  done
else
  check_fail "/api/spiderclaw/field/status" "no valid JSON response"
fi

# ─────────────────────────────────────────────────────────────────────────────
# SECTION 8 — AI inference smoke test
# ─────────────────────────────────────────────────────────────────────────────
section "PHASE 8 · AI inference"

if [ "$RUN_INFERENCE" -eq 0 ]; then
  check_skip "Ollama inference" "--no-inference flag"
else
  INFER_MODEL=$(grep "^AI_LOCAL_MODEL=" "${INSTALL_DIR}/.env" 2>/dev/null | cut -d= -f2 || echo "")
  [ -z "$INFER_MODEL" ] && INFER_MODEL="${EXPECTED_MODEL:-llama3.2:3b}"

  INFER_PAYLOAD=$(printf '{"model":"%s","prompt":"Reply with one word: PASS","stream":false,"options":{"num_predict":4}}' "$INFER_MODEL")

  INFER_RESP=$(curl -sf --connect-timeout 5 --max-time 120 \
    -H 'Content-Type: application/json' \
    -d "$INFER_PAYLOAD" \
    http://localhost:11434/api/generate 2>/dev/null || echo "")

  if [ -n "$INFER_RESP" ]; then
    INFER_TEXT=$(echo "$INFER_RESP" | node -e \
      'let t="";process.stdin.on("data",d=>t+=d);process.stdin.on("end",()=>{try{console.log(JSON.parse(t).response||"")}catch{console.log("")}})' \
      2>/dev/null || echo "")
    check_pass "Ollama inference returned response" "${INFER_MODEL} → \"${INFER_TEXT:0:40}\""
  else
    check_fail "Ollama inference timed out or failed" "model=${INFER_MODEL}"
  fi
fi

# ─────────────────────────────────────────────────────────────────────────────
# SECTION 9 — ENCLAVE_OFFLINE egress guard
# ─────────────────────────────────────────────────────────────────────────────
section "PHASE 9 · Egress guard (ENCLAVE_OFFLINE)"

if [ "$RUN_EGRESS" -eq 0 ]; then
  check_skip "Egress guard" "--no-egress flag"
else
  # Verify env var is set in the service
  ENV_OFFLINE=$(grep '^ENCLAVE_OFFLINE=' "${INSTALL_DIR}/.env" 2>/dev/null | cut -d= -f2 || echo "")
  if [ "$ENV_OFFLINE" = "1" ]; then
    check_pass "ENCLAVE_OFFLINE=1 in .env"
  else
    check_fail "ENCLAVE_OFFLINE not set to 1 in .env" "got: '${ENV_OFFLINE}'"
  fi

  # Check the egress guard endpoint confirms default-deny
  EGRESS_RESP=$(curl -sf --connect-timeout 10 \
    "${API_BASE}/api/enclave/posture" 2>/dev/null || echo "")
  if echo "$EGRESS_RESP" | grep -q '"egressPosture"'; then
    POSTURE=$(echo "$EGRESS_RESP" | node -e \
      'let t="";process.stdin.on("data",d=>t+=d);process.stdin.on("end",()=>{try{console.log(JSON.parse(t).egressPosture||"")}catch{console.log("")}})' \
      2>/dev/null || echo "")
    if [ "$POSTURE" = "default-deny" ]; then
      check_pass "Enclave posture: default-deny confirmed"
    else
      check_fail "Enclave posture unexpected" "egressPosture=${POSTURE}"
    fi
  else
    check_skip "Enclave posture endpoint" "/api/enclave/posture not available (skipping)"
  fi
fi

# ─────────────────────────────────────────────────────────────────────────────
# SECTION 10 — PostgreSQL reachability (direct)
# ─────────────────────────────────────────────────────────────────────────────
section "PHASE 10 · Database"

DB_URL=$(grep '^DATABASE_URL=' "${INSTALL_DIR}/.env" 2>/dev/null | cut -d= -f2- || echo "")
if [ -n "$DB_URL" ]; then
  # Extract host/port from URL
  DB_HOST=$(echo "$DB_URL" | sed 's|postgresql://[^@]*@||' | cut -d/ -f1 | cut -d: -f1)
  DB_PORT=$(echo "$DB_URL" | sed 's|postgresql://[^@]*@||' | cut -d/ -f1 | grep -o ':[0-9]*' | tr -d ':' || echo "5432")
  [ -z "$DB_PORT" ] && DB_PORT=5432

  if pg_isready -h "${DB_HOST:-127.0.0.1}" -p "${DB_PORT}" -q 2>/dev/null; then
    check_pass "PostgreSQL reachable" "connection accepted"
  else
    check_fail "PostgreSQL not reachable" "connection refused or timed out"
  fi
else
  check_fail "DATABASE_URL not set in .env"
fi

# ─────────────────────────────────────────────────────────────────────────────
# SECTION 10b — Governance logging readiness (non-destructive)
# ─────────────────────────────────────────────────────────────────────────────
section "PHASE 10b · Governance logging"

LOG_AGG_READINESS="$(curl -fsS --connect-timeout 5 \
  "${API_BASE}/api/log-agg/install-readiness" 2>/dev/null || echo "")"
if echo "$LOG_AGG_READINESS" | node -e '
let raw="";process.stdin.on("data",c=>raw+=c);process.stdin.on("end",()=>{try{
  const body=JSON.parse(raw);
  process.exit(body.ok && body.checks?.eventStore && body.checks?.writeOnceArchive ? 0 : 1);
}catch{process.exit(1)}})' 2>/dev/null; then
  check_pass "Governance logging initialized and API-ready" "metadata-only readiness probe"
else
  check_fail "Governance logging readiness" "event store or write-once archive is unavailable"
fi

# ─────────────────────────────────────────────────────────────────────────────
# SECTION 11 — Source audit (lightweight formal proof check)
# ─────────────────────────────────────────────────────────────────────────────
section "PHASE 11 · Source audit"

HARNESS=$(find /opt/spiderclaw -name "install-isabelle-harness.sh" 2>/dev/null | head -1 || echo "")
if [ -n "$HARNESS" ]; then
  SOURCE_AUDIT_OUT=$(bash "$HARNESS" --skip-proofs 2>&1 || echo "FAILED")
  if echo "$SOURCE_AUDIT_OUT" | grep -q "PASSED"; then
    check_pass "Isabelle source audit passed" "--skip-proofs mode"
  else
    check_fail "Isabelle source audit failed" "re-run: bash $HARNESS --skip-proofs"
  fi
else
  check_skip "Isabelle source audit" "harness not found in ${INSTALL_DIR}"
fi

# ─────────────────────────────────────────────────────────────────────────────
# SECTION 12 — Service recovery (auto-start check)
# ─────────────────────────────────────────────────────────────────────────────
section "PHASE 12 · Service auto-start config"

if systemctl is-enabled --quiet spiderclaw 2>/dev/null; then
  check_pass "spiderclaw unit enabled (survives reboot)"
else
  check_fail "spiderclaw unit NOT enabled" "run: systemctl enable spiderclaw"
fi

if [ "$API_ONLY" -eq 0 ] && systemctl is-enabled --quiet nginx 2>/dev/null; then
  check_pass "nginx unit enabled (survives reboot)"
elif [ "$API_ONLY" -eq 1 ]; then
  check_skip "nginx auto-start" "--api-only mode"
else
  check_fail "nginx unit NOT enabled" "run: systemctl enable nginx"
fi

if systemctl is-enabled --quiet ollama 2>/dev/null; then
  check_pass "ollama unit enabled (survives reboot)"
else
  check_fail "ollama unit NOT enabled" "run: systemctl enable ollama"
fi

# ─────────────────────────────────────────────────────────────────────────────
# SUMMARY
# ─────────────────────────────────────────────────────────────────────────────
echo ""
echo -e "${BOLD}═══════════════════════════════════════════════════════${RESET}"
echo -e "${BOLD}  Smoke Test Summary — $(hostname)${RESET}"
echo -e "${BOLD}═══════════════════════════════════════════════════════${RESET}"
echo -e "  ${GREEN}PASS${RESET}  ${PASS}"
echo -e "  ${RED}FAIL${RESET}  ${FAIL}"
echo -e "  ${AMBER}SKIP${RESET}  ${SKIP}"
echo ""

if [ "$FAIL" -gt 0 ]; then
  echo -e "${RED}${BOLD}  FAILED CHECKS:${RESET}"
  for r in "${RESULTS[@]}"; do
    if [[ "$r" == FAIL* ]]; then
      ID=$(echo "$r" | cut -d'|' -f2)
      DETAIL=$(echo "$r" | cut -d'|' -f3)
      echo -e "    ${RED}✗${RESET} ${ID}${DETAIL:+  — ${DETAIL}}"
    fi
  done
  echo ""
fi

# ── JSON output ───────────────────────────────────────────────────────────────
if [ "$JSON_OUTPUT" -eq 1 ]; then
  TS_ISO=$(date -u +%Y-%m-%dT%H:%M:%SZ)
  JSON_FILE="/tmp/sc-smoke-${TS_ISO//:/-}.json"

  node - <<NODEEOF > "$JSON_FILE"
const results = $(printf '%s\n' "${RESULTS[@]}" | node -e '
  const lines = [];
  process.stdin.on("data", d => lines.push(...d.toString().split("\n").filter(Boolean)));
  process.stdin.on("end", () => {
    const arr = lines.map(l => {
      const [status, id, detail] = l.split("|");
      return { status, id, detail: detail || "" };
    });
    console.log(JSON.stringify(arr));
  });
');
const out = {
  smokeTest: "SpiderClaw Pi Smoke Test",
  node: $(node -e "console.log(JSON.stringify(require('os').hostname()))"),
  arch: "$(uname -m)",
  kernel: "$(uname -r)",
  timestamp: "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  pass: ${PASS},
  fail: ${FAIL},
  skip: ${SKIP},
  result: ${FAIL} === 0 ? "PASS" : "FAIL",
  checks: results,
};
console.log(JSON.stringify(out, null, 2));
NODEEOF

  echo -e "  JSON report: ${JSON_FILE}"
  echo ""
fi

# ── Final exit ────────────────────────────────────────────────────────────────
if [ "$FAIL" -eq 0 ]; then
  echo -e "${GREEN}${BOLD}  SMOKE TEST PASSED${RESET} — local checks passed; not production release approval"
  echo ""
  IP=$(hostname -I | awk '{print $1}' 2>/dev/null || echo "?.?.?.?")
  echo "  Field status : ${API_BASE}/api/spiderclaw/field/status"
  if [ "$API_ONLY" -eq 0 ]; then
    echo "  Guardian QS  : http://${IP}/"
    echo "  PCM^RTOS     : http://${IP}/guardianposse-grid/"
    echo "  Nuclear Tools: http://${IP}/nuclear/"
  fi
  echo ""
  exit 0
else
  echo -e "${RED}${BOLD}  SMOKE TEST FAILED${RESET} — ${FAIL} check(s) need attention"
  echo ""
  exit 1
fi

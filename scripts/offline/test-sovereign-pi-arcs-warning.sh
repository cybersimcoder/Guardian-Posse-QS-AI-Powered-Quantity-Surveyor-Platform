#!/usr/bin/env bash
# ============================================================================
#  Smoke test: SovereignPi ARCS heartbeat warning fires when hub unreachable
#
#  Every SovereignPi install script (fpe-harvest-pi, gp-hub-pi, mint-pi,
#  pentest-pi-elite, pcm-signal-pi, postquantum-pi, cmmc-pi) runs TWO
#  reachability checks:
#    1. An EARLY check immediately after the banner (before apt/node setup)
#       so the operator is warned before any packages are installed.
#    2. An ARCS-block check before attempting ARCS certification.
#
#  Both checks: when the probe returns non-200 HTTP status, the script must:
#    1. Print "⚠  WARNING: GP_BASE unreachable" (early check) or
#       "⚠  Hub unreachable (HTTP: <code>) — ARCS certification skipped" (ARCS)
#    2. Exit 0 (the Pi install continues; both checks are advisory, not blocking)
#
#  Tests covered:
#    T1  Unreachable host (curl returns HTTP 000) → ARCS warning printed, exit 0
#    T2  --skip-arcs flag → skip-arcs advisory printed, curl never called,
#        exit 0
#    T3  Hub returns HTTP 503 (non-200, reachable but down) → ARCS warning printed
#    T4  Unreachable host → early warning fires before the install sentinel,
#        install continues, and warning names GP_BASE
#
#  No real network calls are made; curl is fully stubbed in a mock-bin dir.
#
#  Usage:
#    bash scripts/offline/test-sovereign-pi-arcs-warning.sh
#    Exit code: 0 = all pass, non-zero = one or more failures.
# ============================================================================
set -euo pipefail

PASS=0; FAIL=0

pass() { printf '  OK  %s\n' "$1"; PASS=$((PASS+1)); }
fail() { printf ' FAIL %s\n' "$1"; FAIL=$((FAIL+1)); }

assert_contains() {
  local text="$1" pattern="$2" label="$3"
  if printf '%s\n' "$text" | grep -qF -- "$pattern"; then
    pass "$label"
  else
    fail "$label"
    printf '       expected  : %s\n' "$pattern" >&2
    printf '       actual output:\n' >&2
    printf '%s\n' "$text" | sed 's/^/         /' >&2
  fi
}

assert_not_contains() {
  local text="$1" pattern="$2" label="$3"
  if printf '%s\n' "$text" | grep -qF -- "$pattern"; then
    fail "$label"
    printf '       unexpected: %s\n' "$pattern" >&2
    printf '       actual output:\n' >&2
    printf '%s\n' "$text" | sed 's/^/         /' >&2
  else
    pass "$label"
  fi
}

# ── ARCS block fixture ────────────────────────────────────────────────────────
# Verbatim copy of the ARCS heartbeat block shared by all SovereignPi scripts
# (kojie-hub.ts — search "SovereignPi Hardware Series").
# The target count is derived dynamically in the trailing reconciliation step
# below — no hard-coded number is required here.
# Any edit to the source must be reflected here to keep the test honest.
FIXTURE_BODY='#!/usr/bin/env bash
set -euo pipefail
GP_BASE="${GP_BASE:-http://192.0.2.1:9}"
echo "  -> ARCS(tm) self-certification (FAM-ARC GP-#1493-#1502)..."
_SKIP_ARCS=0; for _arg in "$@"; do [ "$_arg" = "--skip-arcs" ] && _SKIP_ARCS=1; done
if [ "$_SKIP_ARCS" -eq 1 ]; then
  echo "  WARNING  --skip-arcs set --- skipping ARCS certification"
  echo "     Run manually: curl -fsSL \"${GP_BASE}/api-server/api/arc/certify-script\" | bash -s -- --hub-url \"${GP_BASE}/api-server\""
else
  _ARCS_HB=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 "${GP_BASE}/api-server/api/pi-telemetry/heartbeat" 2>/dev/null || echo "000")
  if [ "$_ARCS_HB" = "200" ]; then
    GP_ARC_TMP=$(mktemp /tmp/arcs-XXXXXX.sh)
    if curl -fsSL --max-time 15 "${GP_BASE}/api-server/api/arc/certify-script" -o "$GP_ARC_TMP" 2>/dev/null && [ -s "$GP_ARC_TMP" ]; then
      chmod +x "$GP_ARC_TMP"
      bash "$GP_ARC_TMP" --hub-url "${GP_BASE}/api-server" --node-domain "fpe-harvest-pi" --threshold 75 2>&1 | tail -6 || true
      rm -f "$GP_ARC_TMP"
      echo "  OK ARCS receipt issued (ARCSD-CR GP-#1502)"
    else
      rm -f "$GP_ARC_TMP" 2>/dev/null || true
      echo "  WARNING  ARCS script download failed --- re-run installer or bypass with: bash <script> --skip-arcs"
    fi
  else
    echo "  WARNING  Hub unreachable (HTTP: $_ARCS_HB) --- ARCS certification skipped"
    echo "     Fix GP_BASE and re-run, or bypass with: bash <script> --skip-arcs"
    echo "     Manual: curl -fsSL \"${GP_BASE}/api-server/api/arc/certify-script\" | bash -s -- --hub-url \"${GP_BASE}/api-server\""
  fi
fi
'

# ── Full-script fixture (early check + sentinel + ARCS block) ─────────────────
# Represents the structure shared by all 7 SovereignPi scripts after the early
# reachability guard was added (kojie-hub.ts — SovereignPi Hardware Series).
# The sentinel "INSTALLING_PACKAGES" marks where apt/node setup would begin;
# T4 verifies that the early warning appears BEFORE the sentinel in the output.
FIXTURE_FULL_BODY='#!/usr/bin/env bash
set -euo pipefail
GP_BASE="${GP_BASE:-http://192.0.2.1:9}"
# Early GP_BASE reachability check (before apt/node setup)
_GP_PRE_CHECK=$(curl -s -o /dev/null -w "%{http_code}" --max-time 8 "${GP_BASE}/api-server/api/pi-telemetry/heartbeat" 2>/dev/null || echo "000")
if [ "$_GP_PRE_CHECK" != "200" ]; then
  echo "  WARNING  GP_BASE unreachable (HTTP: $_GP_PRE_CHECK) -- verify GP_BASE before install"
  echo "     GP_BASE = ${GP_BASE}"
  echo "     ARCS certification will be skipped if GP_BASE remains unreachable."
fi
echo "INSTALLING_PACKAGES"
'

# The real scripts use unicode ⚠ and — characters; check both the plain and
# the encoded variant by testing the unique substrings that cannot appear in
# the success path.
HUB_UNREACHABLE_MARKER="Hub unreachable"
ARCS_SKIPPED_MARKER="ARCS certification skipped"
SKIP_ARCS_MARKER="--skip-arcs set"
RECEIPT_MARKER="ARCS receipt issued"

# ── Build work area ───────────────────────────────────────────────────────────
WORK_DIR="$(mktemp -d)"
trap 'rm -rf "$WORK_DIR"' EXIT

MOCK_BIN="$WORK_DIR/mock-bin"
FIXTURE_FILE="$WORK_DIR/arcs-block.sh"
mkdir -p "$MOCK_BIN"
printf '%s\n' "$FIXTURE_BODY" > "$FIXTURE_FILE"
chmod +x "$FIXTURE_FILE"

# ── T1: hub unreachable (curl returns HTTP 000) ───────────────────────────────
printf '\n--- T1: hub unreachable (HTTP 000) -> warning fires, exit 0 ---\n'

# Stub: curl heartbeat probe returns "000"; all other curl calls exit 6 so
# any accidental certify-script download also fails cleanly.
cat > "$MOCK_BIN/curl" <<'CURL_EOF'
#!/usr/bin/env bash
# Detect the -w "%{http_code}" heartbeat probe by looking for the format arg
for arg in "$@"; do
  case "$arg" in
    *http_code*) printf '000'; exit 0 ;;
  esac
done
# certify-script download or any other curl invocation: fail
exit 6
CURL_EOF
chmod +x "$MOCK_BIN/curl"

T1_EXIT=0
T1_OUTPUT=$(PATH="$MOCK_BIN:$PATH" GP_BASE="http://192.0.2.1:9" \
  bash "$FIXTURE_FILE" 2>&1) || T1_EXIT=$?

assert_contains     "$T1_OUTPUT" "$HUB_UNREACHABLE_MARKER" "T1: Hub unreachable warning printed"
assert_contains     "$T1_OUTPUT" "$ARCS_SKIPPED_MARKER"    "T1: 'ARCS certification skipped' suffix present"
assert_not_contains "$T1_OUTPUT" "$RECEIPT_MARKER"         "T1: no false-positive receipt line"

if [ "$T1_EXIT" -eq 0 ]; then
  pass "T1: script exits 0 (install continues)"
else
  fail "T1: script exited $T1_EXIT (expected 0)"
fi

# ── T2: --skip-arcs bypasses the probe entirely ───────────────────────────────
printf '\n--- T2: --skip-arcs flag -> advisory printed, curl never invoked ---\n'

# Stub: curl should NEVER be called; exit non-zero with a visible error if it is
cat > "$MOCK_BIN/curl" <<'CURL_EOF'
#!/usr/bin/env bash
printf 'UNEXPECTED_CURL_CALLED\n' >&2
exit 7
CURL_EOF
chmod +x "$MOCK_BIN/curl"

T2_EXIT=0
T2_OUTPUT=$(PATH="$MOCK_BIN:$PATH" GP_BASE="http://192.0.2.1:9" \
  bash "$FIXTURE_FILE" --skip-arcs 2>&1) || T2_EXIT=$?

assert_contains     "$T2_OUTPUT" "$SKIP_ARCS_MARKER"        "T2: --skip-arcs advisory printed"
assert_not_contains "$T2_OUTPUT" "$HUB_UNREACHABLE_MARKER"  "T2: no unreachable warning with --skip-arcs"
assert_not_contains "$T2_OUTPUT" "UNEXPECTED_CURL_CALLED"   "T2: curl never called when --skip-arcs"

if [ "$T2_EXIT" -eq 0 ]; then
  pass "T2: script exits 0 with --skip-arcs"
else
  fail "T2: script exited $T2_EXIT (expected 0)"
fi

# ── T3: hub returns HTTP 503 (reachable but down) ────────────────────────────
printf '\n--- T3: hub returns HTTP 503 -> warning fires, exit 0 ---\n'

cat > "$MOCK_BIN/curl" <<'CURL_EOF'
#!/usr/bin/env bash
for arg in "$@"; do
  case "$arg" in
    *http_code*) printf '503'; exit 0 ;;
  esac
done
exit 6
CURL_EOF
chmod +x "$MOCK_BIN/curl"

T3_EXIT=0
T3_OUTPUT=$(PATH="$MOCK_BIN:$PATH" GP_BASE="http://192.0.2.1:9" \
  bash "$FIXTURE_FILE" 2>&1) || T3_EXIT=$?

assert_contains     "$T3_OUTPUT" "$HUB_UNREACHABLE_MARKER" "T3: Hub unreachable warning printed (503)"
assert_contains     "$T3_OUTPUT" "$ARCS_SKIPPED_MARKER"    "T3: 'ARCS certification skipped' on 503"
assert_not_contains "$T3_OUTPUT" "$RECEIPT_MARKER"         "T3: no false-positive receipt on 503"

if [ "$T3_EXIT" -eq 0 ]; then
  pass "T3: script exits 0 on 503 (install continues)"
else
  fail "T3: script exited $T3_EXIT (expected 0)"
fi

# ── T4: early GP_BASE check fires before package install sentinel ─────────────
printf '\n--- T4: early GP_BASE check warns before install, exit 0 ---\n'

FIXTURE_FULL_FILE="$WORK_DIR/early-check.sh"
printf '%s\n' "$FIXTURE_FULL_BODY" > "$FIXTURE_FULL_FILE"
chmod +x "$FIXTURE_FULL_FILE"

# Stub: curl heartbeat probe returns "000" so the early check triggers warning
cat > "$MOCK_BIN/curl" <<'CURL_EOF'
#!/usr/bin/env bash
for arg in "$@"; do
  case "$arg" in
    *http_code*) printf '000'; exit 0 ;;
  esac
done
exit 6
CURL_EOF
chmod +x "$MOCK_BIN/curl"

T4_EXIT=0
T4_OUTPUT=$(PATH="$MOCK_BIN:$PATH" GP_BASE="http://192.0.2.1:9" \
  bash "$FIXTURE_FULL_FILE" 2>&1) || T4_EXIT=$?

# The early warning must appear in the output
EARLY_WARNING_MARKER="GP_BASE unreachable"
assert_contains "$T4_OUTPUT" "$EARLY_WARNING_MARKER"     "T4: early GP_BASE warning printed"
assert_contains "$T4_OUTPUT" "GP_BASE ="                 "T4: current GP_BASE value echoed"
assert_contains "$T4_OUTPUT" "INSTALLING_PACKAGES"       "T4: install sentinel reached (install not aborted)"

# The early warning must appear BEFORE the install sentinel (ordering check)
T4_WARN_LINE=$(printf '%s\n' "$T4_OUTPUT" | grep -n "$EARLY_WARNING_MARKER" | head -1 | cut -d: -f1)
T4_INST_LINE=$(printf '%s\n' "$T4_OUTPUT" | grep -n "INSTALLING_PACKAGES"   | head -1 | cut -d: -f1)
if [ -n "$T4_WARN_LINE" ] && [ -n "$T4_INST_LINE" ] && [ "$T4_WARN_LINE" -lt "$T4_INST_LINE" ]; then
  pass "T4: early warning precedes install sentinel (line $T4_WARN_LINE < $T4_INST_LINE)"
else
  fail "T4: early warning did not precede install sentinel (warn=$T4_WARN_LINE inst=$T4_INST_LINE)"
fi

if [ "$T4_EXIT" -eq 0 ]; then
  pass "T4: script exits 0 (install continues despite unreachable hub)"
else
  fail "T4: script exited $T4_EXIT (expected 0)"
fi

# ── Source reconciliation: fixture markers vs. live SovereignPi count ─────────
# Count SovereignPi targets dynamically from the TypeScript source and verify
# each of the three fixture marker strings appears at least that many times.
# This ensures a new SovereignPi target cannot ship without the fixture being
# re-exercised against a source that still carries all three markers.
TS_SOURCE="artifacts/api-server/src/routes/kojie-hub.ts"
printf '\n--- Source reconciliation (fixture markers vs. SovereignPi target count) ---\n'

if [ ! -f "$TS_SOURCE" ]; then
  printf '  WW  %s not found — skipping source reconciliation\n' "$TS_SOURCE"
else
  # Extract SovereignPi targets using the same awk pattern as the source-drift
  # companion test (test-sovereign-pi-arcs-source-drift.sh).
  SOURCE_TARGETS_W=()
  while IFS= read -r _name; do
    [[ -n "$_name" ]] && SOURCE_TARGETS_W+=("$_name")
  done < <(awk '
    /SovereignPi Hardware Series/ { in_section=1; next }
    in_section && /const meshPort/ { exit }
    in_section && /} else if \(target === "/ {
      s = $0
      sub(/.*target === "/, "", s)
      sub(/".*/, "", s)
      print s
    }
  ' "$TS_SOURCE")

  NUM_SOVEREIGN="${#SOURCE_TARGETS_W[@]}"

  if [ "$NUM_SOVEREIGN" -eq 0 ]; then
    fail "Source reconciliation: could not extract any SovereignPi targets from $TS_SOURCE"
  else
    printf '  SovereignPi targets found in source: %d\n' "$NUM_SOVEREIGN"
    for _t in "${SOURCE_TARGETS_W[@]}"; do printf '    %s\n' "$_t"; done

    for _marker in "$HUB_UNREACHABLE_MARKER" "$ARCS_SKIPPED_MARKER" "$SKIP_ARCS_MARKER"; do
      _cnt="$(grep -cF -- "$_marker" "$TS_SOURCE" || true)"
      if [ "$_cnt" -ge "$NUM_SOVEREIGN" ]; then
        pass "Source: '${_marker}' appears ${_cnt}x in source (≥${NUM_SOVEREIGN} required, one per SovereignPi target)"
      else
        fail "Source: '${_marker}' appears only ${_cnt}x in source (need ≥${NUM_SOVEREIGN}, one per SovereignPi target)"
      fi
    done
  fi
fi

# ── Summary ───────────────────────────────────────────────────────────────────
echo
printf 'Results: %d passed, %d failed\n' "$PASS" "$FAIL"
[ "$FAIL" -eq 0 ]

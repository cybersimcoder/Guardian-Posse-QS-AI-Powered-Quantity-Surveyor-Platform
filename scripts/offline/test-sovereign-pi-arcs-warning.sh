#!/usr/bin/env bash
# ============================================================================
#  Smoke test: SovereignPi ARCS heartbeat warning fires when hub unreachable
#
#  Every SovereignPi install script (fpe-harvest-pi, gp-hub-pi, mint-pi,
#  pentest-pi-elite, pcm-signal-pi, postquantum-pi, cmmc-pi) runs a curl
#  heartbeat probe before attempting ARCS certification.  When the probe
#  returns a non-200 HTTP status the block must:
#    1. Print "⚠  Hub unreachable (HTTP: <code>) — ARCS certification skipped"
#    2. Exit 0 (the Pi install continues; ARCS is advisory, not blocking)
#
#  Tests covered:
#    T1  Unreachable host (curl returns HTTP 000) → warning printed, exit 0
#    T2  --skip-arcs flag → skip-arcs advisory printed, curl never called,
#        exit 0
#    T3  Hub returns HTTP 503 (non-200, reachable but down) → warning printed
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
# Verbatim copy of the ARCS heartbeat block shared by all 7 SovereignPi
# scripts (kojie-hub.ts — search "SovereignPi Hardware Series").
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

# ── Summary ───────────────────────────────────────────────────────────────────
echo
printf 'Results: %d passed, %d failed\n' "$PASS" "$FAIL"
[ "$FAIL" -eq 0 ]

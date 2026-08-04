#!/usr/bin/env bash
# =============================================================================
#  Test suite: USB bundle tamper-rejection for usb-update-watcher.sh
#
#  Verifies that verify_manifest() rejects a tampered or unauthorized bundle
#  BEFORE any extraction is attempted.  Eight rejection paths are exercised:
#
#    T1 – tampered tarball          → HASH MISMATCH (SHA-256 of bundle fails)
#    T2 – edited WUPRL-CR           → RECEIPT FAIL: WUPRL-CR mismatch
#    T3 – wrong RELAY_OPERATOR_KEY  → chain rejected at WUPRL-CR
#    T4 – watcher --once e2e        → binary exits non-zero, no extraction
#    T5 – audit-log JSON            → verify_failed event written to gp-update-audit.log
#    T6 – daemon rejection-cooldown → bad releaseId NOT retried within one poll
#    T7 – daemon cooldown expiry    → releaseId IS retried after cooldown expires
#    T8 – daemon USB re-insertion   → releaseId IS retried after USB removed+reinserted
#
#  The verify_manifest function body below is an authoritative copy of the
#  same function in usb-update-watcher.sh.
#  !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
#  SYNC NOTICE — the `verify_manifest` body (SYNC-MARKER-BEGIN/END) below MUST
#  stay identical to the copy in scripts/offline/usb-update-watcher.sh.
#  A post-merge CI check will flag divergence.
#  !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
#
#  Usage:
#    bash scripts/offline/test-usb-tamper-rejection.sh
#    Exit code: 0 = all pass, non-zero = one or more failures.
# =============================================================================

set -euo pipefail

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
PASS=0
FAIL=0
_TMPDIR="$(mktemp -d)"
trap 'rm -rf "$_TMPDIR"' EXIT

pass() { printf '  OK  %s\n' "$1"; PASS=$((PASS+1)); }
fail() { printf ' FAIL %s\n' "$1"; FAIL=$((FAIL+1)); }

assert_log_contains() {
  local log_file="$1" pattern="$2" label="$3"
  if grep -qF "$pattern" "$log_file" 2>/dev/null; then
    pass "$label"
  else
    fail "$label"
    printf '       expected  : %s\n' "$pattern" >&2
    printf '       log dump  :\n' >&2
    sed 's/^/         /' "$log_file" >&2
  fi
}

assert_exit_nonzero() {
  local rc="$1" label="$2"
  if [[ "$rc" -ne 0 ]]; then
    pass "$label"
  else
    fail "$label"
    printf '       expected non-zero exit, got 0\n' >&2
  fi
}

# ---------------------------------------------------------------------------
# Crypto helpers (identical to those in usb-update-watcher.sh)
# ---------------------------------------------------------------------------
hmac_sha256() {
  printf '%s' "$2" | openssl dgst -sha256 -hmac "$1" 2>/dev/null | awk '{print $NF}'
}
sha256_str() {
  printf '%s' "$1" | openssl dgst -sha256 2>/dev/null | awk '{print $NF}'
}
sha256_file() {
  if command -v sha256sum &>/dev/null; then
    sha256sum "$1" | awk '{print $1}'
  else
    shasum -a 256 "$1" | awk '{print $1}'
  fi
}
json_field() {
  python3 -c "import sys,json; d=json.load(open('$1')); print(d$2)" 2>/dev/null || true
}

# ---------------------------------------------------------------------------
# SYNC-MARKER-BEGIN: verify_manifest (source: scripts/offline/usb-update-watcher.sh)
# Keep this body identical to the verify_manifest function in that file.
# ---------------------------------------------------------------------------
verify_manifest() {
  local manifest_file="$1"
  local bundle_file="$2"
  local K="$RELAY_OPERATOR_KEY"
  local log_file="$3"   # extra arg used by this test harness for log capture

  _vlog() { echo "[$(date -u +%Y-%m-%dT%H:%M:%SZ)] [USB-WATCHER] $*" | tee -a "$log_file"; }

  _vlog "Verifying manifest: $manifest_file"

  [[ -z "$K" ]] && { _vlog "RELAY_OPERATOR_KEY not set — cannot verify receipts"; return 1; }

  # Parse manifest fields
  local r_id version update_type wl_id bundle_hash bundle_size_kb ts
  local wuprl_cr wupbm_cr wupds_cr wupnn_cr wupgf_cr wupsd_cr manifest_hash
  r_id=$(json_field "$manifest_file" "['releaseId']")
  version=$(json_field "$manifest_file" "['version']")
  update_type=$(json_field "$manifest_file" "['updateType']")
  wl_id=$(json_field "$manifest_file" "['wlId']")
  bundle_hash=$(json_field "$manifest_file" "['bundleHash']")
  bundle_size_kb=$(json_field "$manifest_file" "['bundleSizeKb']")
  ts=$(json_field "$manifest_file" "['exportedAt']")
  wuprl_cr=$(json_field "$manifest_file" "['receipts']['WUPRL-CR']")
  wupbm_cr=$(json_field "$manifest_file" "['receipts']['WUPBM-CR']")
  wupds_cr=$(json_field "$manifest_file" "['receipts']['WUPDS-CR']")
  wupnn_cr=$(json_field "$manifest_file" "['receipts']['WUPNN-CR']")
  wupgf_cr=$(json_field "$manifest_file" "['receipts']['WUPGF-CR']")
  wupsd_cr=$(json_field "$manifest_file" "['receipts']['WUPSD-CR']")
  manifest_hash=$(json_field "$manifest_file" "['receipts']['manifestHash']")
  local operator
  operator=$(json_field "$manifest_file" "['exportedBy']")

  # Recompute and compare each receipt
  local expected_wuprl expected_wupbm expected_manifest_hash
  local expected_wupds expected_wupnn expected_wupgf expected_wupsd
  expected_wuprl=$(hmac_sha256 "$K" "WUPRL|${r_id}|${version}|${update_type}|${wl_id}|${ts}")
  [[ "$expected_wuprl" == "$wuprl_cr" ]] || { _vlog "RECEIPT FAIL: WUPRL-CR mismatch — bundle not authorized"; return 1; }

  expected_wupbm=$(hmac_sha256 "$K" "WUPBM|${bundle_hash}|${bundle_size_kb}|${wuprl_cr}")
  [[ "$expected_wupbm" == "$wupbm_cr" ]] || { _vlog "RECEIPT FAIL: WUPBM-CR mismatch — bundle integrity violation"; return 1; }

  expected_manifest_hash=$(sha256_str "${wuprl_cr}|${wupbm_cr}|${bundle_hash}")
  [[ "$expected_manifest_hash" == "$manifest_hash" ]] || { _vlog "RECEIPT FAIL: manifestHash mismatch"; return 1; }

  expected_wupds=$(hmac_sha256 "$K" "WUPDS|${manifest_hash}|${operator}|${wupbm_cr}")
  [[ "$expected_wupds" == "$wupds_cr" ]] || { _vlog "RECEIPT FAIL: WUPDS-CR mismatch"; return 1; }

  expected_wupnn=$(hmac_sha256 "$K" "WUPNN|${wl_id}|all|${wupds_cr}")
  [[ "$expected_wupnn" == "$wupnn_cr" ]] || { _vlog "RECEIPT FAIL: WUPNN-CR mismatch"; return 1; }

  expected_wupgf=$(hmac_sha256 "$K" "WUPGF|${wuprl_cr}|${wupbm_cr}|${wupds_cr}|${wupnn_cr}||||")
  [[ "$expected_wupgf" == "$wupgf_cr" ]] || { _vlog "RECEIPT FAIL: WUPGF-CR mismatch"; return 1; }

  expected_wupsd=$(sha256_str "${wupgf_cr}|${bundle_hash}|${r_id}|all")
  [[ "$expected_wupsd" == "$wupsd_cr" ]] || { _vlog "RECEIPT FAIL: WUPSD-CR mismatch — chain broken"; return 1; }

  _vlog "WUP receipt chain verified ✓  (releaseId=${r_id}  version=${version})"

  # Verify bundle hash
  _vlog "Verifying bundle SHA-256..."
  local actual_hash
  actual_hash=$(sha256_file "$bundle_file")
  [[ "$actual_hash" == "$bundle_hash" ]] || { _vlog "HASH MISMATCH: expected $bundle_hash got $actual_hash"; return 1; }
  _vlog "Bundle hash verified ✓"

  return 0
}
# SYNC-MARKER-END: verify_manifest

# ---------------------------------------------------------------------------
# build_valid_bundle DIR KEY VERSION
#   Creates a minimal valid gp-update/ bundle under DIR using KEY.
#   Sets BUNDLE_DIR to the gp-update path.
# ---------------------------------------------------------------------------
build_valid_bundle() {
  local dir="$1"
  local key="$2"
  local ver="${3:-2.0.0}"

  local gp_dir="${dir}/gp-update"
  mkdir -p "$gp_dir"

  # Create a small but real tarball (a single dummy file)
  local staging="${dir}/staging"
  mkdir -p "$staging"
  echo "GP bundle content v${ver}" > "${staging}/start.sh"
  local bundle="${gp_dir}/gp-bundle.tar.gz"
  tar -czf "$bundle" -C "$staging" start.sh

  local bundle_hash
  bundle_hash=$(sha256_file "$bundle")
  local bundle_size_bytes bundle_size_kb
  bundle_size_bytes=$(wc -c < "$bundle")
  bundle_size_kb=$(( (bundle_size_bytes + 1023) / 1024 ))

  local ts r_id operator update_type wl_id
  ts="2026-01-01T00:00:00Z"
  r_id="WUP-${ver//./-}-TEST"
  operator="test-operator"
  update_type="security"
  wl_id="all"

  local wuprl_cr wupbm_cr manifest_hash wupds_cr wupnn_cr wupgf_cr wupsd_cr
  wuprl_cr=$(hmac_sha256 "$key" "WUPRL|${r_id}|${ver}|${update_type}|${wl_id}|${ts}")
  wupbm_cr=$(hmac_sha256 "$key" "WUPBM|${bundle_hash}|${bundle_size_kb}|${wuprl_cr}")
  manifest_hash=$(sha256_str "${wuprl_cr}|${wupbm_cr}|${bundle_hash}")
  wupds_cr=$(hmac_sha256 "$key" "WUPDS|${manifest_hash}|${operator}|${wupbm_cr}")
  wupnn_cr=$(hmac_sha256 "$key" "WUPNN|${wl_id}|all|${wupds_cr}")
  wupgf_cr=$(hmac_sha256 "$key" "WUPGF|${wuprl_cr}|${wupbm_cr}|${wupds_cr}|${wupnn_cr}||||")
  wupsd_cr=$(sha256_str "${wupgf_cr}|${bundle_hash}|${r_id}|all")

  cat > "${gp_dir}/manifest.json" <<JSON
{
  "schema": "gp-wup-airgap-v1",
  "releaseId": "${r_id}",
  "version": "${ver}",
  "updateType": "${update_type}",
  "wlId": "${wl_id}",
  "notes": "",
  "bundleFile": "gp-bundle.tar.gz",
  "bundleHash": "${bundle_hash}",
  "bundleSizeKb": ${bundle_size_kb},
  "exportedAt": "${ts}",
  "exportedBy": "${operator}",
  "receipts": {
    "WUPRL-CR": "${wuprl_cr}",
    "WUPBM-CR": "${wupbm_cr}",
    "WUPDS-CR": "${wupds_cr}",
    "WUPNN-CR": "${wupnn_cr}",
    "WUPGF-CR": "${wupgf_cr}",
    "WUPSD-CR": "${wupsd_cr}",
    "manifestHash": "${manifest_hash}"
  }
}
JSON

  echo "${gp_dir}"
}

# ---------------------------------------------------------------------------
# Baseline: valid bundle passes (sanity check — guards against false positives)
# ---------------------------------------------------------------------------
BASELINE_DIR="${_TMPDIR}/baseline"
mkdir -p "$BASELINE_DIR"
BASELINE_KEY="test-baseline-key-$(date +%s)"
BASELINE_LOG="${_TMPDIR}/baseline.log"
: > "$BASELINE_LOG"

GP_DIR=$(build_valid_bundle "$BASELINE_DIR" "$BASELINE_KEY" "2.0.0")
RELAY_OPERATOR_KEY="$BASELINE_KEY"
BASELINE_RC=0
verify_manifest "${GP_DIR}/manifest.json" "${GP_DIR}/gp-bundle.tar.gz" "$BASELINE_LOG" || BASELINE_RC=$?
if [[ "$BASELINE_RC" -eq 0 ]]; then
  pass "BASELINE: valid bundle passes verify_manifest"
else
  fail "BASELINE: valid bundle passes verify_manifest"
  printf '       log dump:\n' >&2
  sed 's/^/         /' "$BASELINE_LOG" >&2
fi

# ---------------------------------------------------------------------------
# T1 – Tampered tarball: one byte flipped → HASH MISMATCH, exit non-zero
# ---------------------------------------------------------------------------
T1_DIR="${_TMPDIR}/t1"
mkdir -p "$T1_DIR"
T1_KEY="test-t1-key-tampertar"
T1_LOG="${_TMPDIR}/t1.log"
: > "$T1_LOG"

T1_GP=$(build_valid_bundle "$T1_DIR" "$T1_KEY" "2.0.0")
T1_BUNDLE="${T1_GP}/gp-bundle.tar.gz"

# Flip the 64th byte of the tarball (well past the header, guaranteed to land
# in the payload so the hash changes but the file remains the right size)
python3 - "$T1_BUNDLE" <<'PYEOF'
import sys
path = sys.argv[1]
with open(path, 'r+b') as f:
    f.seek(63)
    b = f.read(1)
    f.seek(63)
    f.write(bytes([b[0] ^ 0xFF]))
PYEOF

RELAY_OPERATOR_KEY="$T1_KEY"
T1_RC=0
verify_manifest "${T1_GP}/manifest.json" "$T1_BUNDLE" "$T1_LOG" || T1_RC=$?

assert_exit_nonzero "$T1_RC" "T1: tampered tarball → non-zero exit"
assert_log_contains  "$T1_LOG" "HASH MISMATCH" \
  "T1: tampered tarball → HASH MISMATCH in log"

# ---------------------------------------------------------------------------
# T2 – Edited WUPRL-CR in manifest: receipt chain broken at first step
# ---------------------------------------------------------------------------
T2_DIR="${_TMPDIR}/t2"
mkdir -p "$T2_DIR"
T2_KEY="test-t2-key-wuprl"
T2_LOG="${_TMPDIR}/t2.log"
: > "$T2_LOG"

T2_GP=$(build_valid_bundle "$T2_DIR" "$T2_KEY" "2.0.0")

# Overwrite WUPRL-CR with a corrupted value in manifest.json
python3 - "${T2_GP}/manifest.json" <<'PYEOF'
import sys, json
path = sys.argv[1]
with open(path) as f:
    d = json.load(f)
# Replace last 4 hex chars with 'dead' — guaranteed mismatch
orig = d['receipts']['WUPRL-CR']
d['receipts']['WUPRL-CR'] = orig[:-4] + 'dead'
with open(path, 'w') as f:
    json.dump(d, f, indent=2)
PYEOF

RELAY_OPERATOR_KEY="$T2_KEY"
T2_RC=0
verify_manifest "${T2_GP}/manifest.json" "${T2_GP}/gp-bundle.tar.gz" "$T2_LOG" || T2_RC=$?

assert_exit_nonzero "$T2_RC" "T2: edited WUPRL-CR → non-zero exit"
assert_log_contains  "$T2_LOG" "RECEIPT FAIL: WUPRL-CR mismatch" \
  "T2: edited WUPRL-CR → 'RECEIPT FAIL: WUPRL-CR mismatch' in log"

# ---------------------------------------------------------------------------
# T3 – Wrong RELAY_OPERATOR_KEY: chain cannot be re-derived → rejected
# ---------------------------------------------------------------------------
T3_DIR="${_TMPDIR}/t3"
mkdir -p "$T3_DIR"
T3_GOOD_KEY="test-t3-good-key"
T3_WRONG_KEY="test-t3-WRONG-key"
T3_LOG="${_TMPDIR}/t3.log"
: > "$T3_LOG"

# Build with the correct key …
T3_GP=$(build_valid_bundle "$T3_DIR" "$T3_GOOD_KEY" "2.0.0")

# … but verify with the wrong key
RELAY_OPERATOR_KEY="$T3_WRONG_KEY"
T3_RC=0
verify_manifest "${T3_GP}/manifest.json" "${T3_GP}/gp-bundle.tar.gz" "$T3_LOG" || T3_RC=$?

assert_exit_nonzero "$T3_RC" "T3: wrong RELAY_OPERATOR_KEY → non-zero exit"
assert_log_contains  "$T3_LOG" "RECEIPT FAIL: WUPRL-CR mismatch" \
  "T3: wrong RELAY_OPERATOR_KEY → WUPRL-CR chain rejected in log"

# ---------------------------------------------------------------------------
# T4 – Watcher --once mode end-to-end: tampered bundle → watcher exits 1
#       Runs the actual usb-update-watcher.sh binary to confirm the rejection
#       path fires before any extraction writes occur.
# ---------------------------------------------------------------------------
WATCHER="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/usb-update-watcher.sh"

if [[ -x "$WATCHER" ]]; then
  T4_DIR="${_TMPDIR}/t4"
  mkdir -p "$T4_DIR"
  T4_KEY="test-t4-e2e-key"

  T4_GP=$(build_valid_bundle "$T4_DIR" "$T4_KEY" "2.0.0")
  T4_BUNDLE="${T4_GP}/gp-bundle.tar.gz"

  # Tamper the tarball
  python3 - "$T4_BUNDLE" <<'PYEOF'
import sys
path = sys.argv[1]
with open(path, 'r+b') as f:
    f.seek(63)
    b = f.read(1)
    f.seek(63)
    f.write(bytes([b[0] ^ 0xAB]))
PYEOF

  # The watcher loads .env.offline from its own directory; pass the key via env
  # (the watcher uses RELAY_OPERATOR_KEY="${RELAY_OPERATOR_KEY:-}" so an
  # already-exported value is used as-is when the key is absent from .env.offline)
  T4_WATCHER_LOG="${_TMPDIR}/t4-watcher.log"
  T4_RC=0
  RELAY_OPERATOR_KEY="$T4_KEY" GP_VERSION="unknown" \
    bash "$WATCHER" --once --usb-dir "$T4_GP" \
    >"$T4_WATCHER_LOG" 2>&1 || T4_RC=$?

  assert_exit_nonzero "$T4_RC" "T4(e2e): watcher --once exits non-zero on tampered bundle"
  assert_log_contains  "$T4_WATCHER_LOG" "HASH MISMATCH" \
    "T4(e2e): watcher --once logs HASH MISMATCH for tampered bundle"

  # Confirm extraction never ran (no start.sh written outside the bundle dir)
  if [[ ! -f "${T4_DIR}/start.sh" ]]; then
    pass "T4(e2e): no extraction — start.sh not written outside bundle dir"
  else
    fail "T4(e2e): no extraction — start.sh not written outside bundle dir"
    printf '       start.sh appeared at %s/start.sh\n' "$T4_DIR" >&2
  fi
else
  printf '  SKIP T4(e2e): watcher not executable at %s\n' "$WATCHER"
fi

# ---------------------------------------------------------------------------
# T5 – Audit-log JSON: tampered bundle → verify_failed written, no applied
#       Runs watcher --once against a tampered bundle and inspects the
#       structured gp-update-audit.log written by the watcher itself.
#       Air-gap operators rely on this JSON log to see why a bundle was blocked.
# ---------------------------------------------------------------------------
WATCHER_AUDIT_LOG="$(dirname "$WATCHER")/gp-update-audit.log"

if [[ -x "$WATCHER" ]]; then
  T5_DIR="${_TMPDIR}/t5"
  mkdir -p "$T5_DIR"
  T5_KEY="test-t5-auditlog-key"

  T5_GP=$(build_valid_bundle "$T5_DIR" "$T5_KEY" "3.0.0")
  T5_BUNDLE="${T5_GP}/gp-bundle.tar.gz"

  # Tamper the tarball (flip one byte so SHA-256 mismatches)
  python3 - "$T5_BUNDLE" <<'PYEOF'
import sys
path = sys.argv[1]
with open(path, 'r+b') as f:
    f.seek(63)
    b = f.read(1)
    f.seek(63)
    f.write(bytes([b[0] ^ 0x5A]))
PYEOF

  # Snapshot how many lines the audit log has now (0 if it does not exist yet)
  T5_PRE_LINES=0
  if [[ -f "$WATCHER_AUDIT_LOG" ]]; then
    T5_PRE_LINES=$(wc -l < "$WATCHER_AUDIT_LOG")
  fi

  T5_WATCHER_LOG="${_TMPDIR}/t5-watcher.log"
  T5_RC=0
  RELAY_OPERATOR_KEY="$T5_KEY" GP_VERSION="unknown" \
    bash "$WATCHER" --once --usb-dir "$T5_GP" \
    >"$T5_WATCHER_LOG" 2>&1 || T5_RC=$?

  assert_exit_nonzero "$T5_RC" "T5(audit-log): watcher --once exits non-zero on tampered bundle"

  # Extract only the lines appended during this run
  T5_NEW_LINES=""
  if [[ -f "$WATCHER_AUDIT_LOG" ]]; then
    T5_NEW_LINES=$(tail -n +"$((T5_PRE_LINES + 1))" "$WATCHER_AUDIT_LOG")
  fi

  # Check that at least one verify_failed JSON event was appended
  if echo "$T5_NEW_LINES" | grep -qF '"event":"verify_failed"'; then
    pass 'T5(audit-log): gp-update-audit.log contains {"event":"verify_failed",...}'
  else
    fail 'T5(audit-log): gp-update-audit.log contains {"event":"verify_failed",...}'
    printf '       audit log new lines:\n' >&2
    if [[ -n "$T5_NEW_LINES" ]]; then
      echo "$T5_NEW_LINES" | sed 's/^/         /' >&2
    else
      printf '         (no new lines written to %s)\n' "$WATCHER_AUDIT_LOG" >&2
    fi
  fi

  # Confirm no applied event was written (bundle must not be applied)
  if echo "$T5_NEW_LINES" | grep -qF '"event":"applied"'; then
    fail 'T5(audit-log): no {"event":"applied"} line written (false apply must not occur)'
    printf '       an "applied" event was unexpectedly found in:\n' >&2
    echo "$T5_NEW_LINES" | grep '"event":"applied"' | sed 's/^/         /' >&2
  else
    pass 'T5(audit-log): no {"event":"applied"} line written (false apply must not occur)'
  fi

  # Confirm the verify_failed entry carries a non-empty releaseId so operators
  # can trace which specific bundle was blocked without the USB present.
  T5_FAILED_LINE=$(echo "$T5_NEW_LINES" | grep '"event":"verify_failed"' || true)
  if echo "$T5_FAILED_LINE" | grep -qE '"releaseId":"[^"]+"'; then
    pass 'T5(audit-log): verify_failed entry contains non-empty releaseId'
  else
    fail 'T5(audit-log): verify_failed entry contains non-empty releaseId'
    printf '       verify_failed line:\n' >&2
    if [[ -n "$T5_FAILED_LINE" ]]; then
      echo "$T5_FAILED_LINE" | sed 's/^/         /' >&2
    else
      printf '         (no verify_failed line found)\n' >&2
    fi
  fi
else
  printf '  SKIP T5(audit-log): watcher not executable at %s\n' "$WATCHER"
fi

# ---------------------------------------------------------------------------
# T6 – Daemon rejection-cooldown: a bad releaseId is NOT re-attempted within
#      one poll cycle.  Runs the watcher in daemon mode with a 1-second poll,
#      waits for 3 cycles, then counts rejection log lines — must be exactly 1.
# ---------------------------------------------------------------------------
WATCHER_DAEMON="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/usb-update-watcher.sh"

if [[ -x "$WATCHER_DAEMON" ]]; then
  T6_DIR="${_TMPDIR}/t6"
  mkdir -p "$T6_DIR"
  T6_KEY="test-t6-cooldown-key"
  T6_LOG="${_TMPDIR}/t6-daemon.log"
  : > "$T6_LOG"

  # Build a valid bundle then tamper the tarball so verification always fails.
  T6_GP=$(build_valid_bundle "$T6_DIR" "$T6_KEY" "2.0.0")
  T6_BUNDLE="${T6_GP}/gp-bundle.tar.gz"

  python3 - "$T6_BUNDLE" <<'PYEOF'
import sys
path = sys.argv[1]
with open(path, 'r+b') as f:
    f.seek(63)
    b = f.read(1)
    f.seek(63)
    f.write(bytes([b[0] ^ 0xCC]))
PYEOF

  # Mount-root override: point the daemon directly at our tmp dir so
  # find_usb_update() discovers T6_GP (which IS named "gp-update").
  T6_MOUNT_ROOT="$(dirname "$T6_GP")"

  # Run daemon with:
  #   - poll interval 1 s  (to get multiple cycles quickly)
  #   - rejection cooldown 300 s  (so the cooldown never expires during the test)
  #   - GP_VERSION unknown  (skip version comparison)
  T6_DAEMON_PID=""
  RELAY_OPERATOR_KEY="$T6_KEY" GP_VERSION="unknown" \
    USB_POLL_INTERVAL=1 USB_REJECTION_COOLDOWN=300 \
    USB_MOUNT_ROOTS="$T6_MOUNT_ROOT" \
    bash "$WATCHER_DAEMON" \
    >"$T6_LOG" 2>&1 &
  T6_DAEMON_PID=$!

  # Wait for 4 seconds — enough for at least 3 poll cycles at 1 s each.
  sleep 4

  # Stop the daemon.
  kill "$T6_DAEMON_PID" 2>/dev/null || true
  wait "$T6_DAEMON_PID" 2>/dev/null || true

  # Count how many times the rejection line appears in the daemon log.
  T6_REJECTION_COUNT=$(grep -c "Verification FAILED" "$T6_LOG" 2>/dev/null || true)

  if [[ "$T6_REJECTION_COUNT" -eq 1 ]]; then
    pass "T6(daemon): bad releaseId logged as rejected exactly once (cooldown suppressed retries)"
  else
    fail "T6(daemon): bad releaseId logged as rejected exactly once (cooldown suppressed retries)"
    printf '       expected 1 rejection line, got %d\n' "$T6_REJECTION_COUNT" >&2
    printf '       daemon log dump:\n' >&2
    sed 's/^/         /' "$T6_LOG" >&2
  fi

  # Also confirm the cooldown-skip path was exercised (at least one cycle was
  # silently skipped rather than re-verified).
  T6_VERIFY_ATTEMPTS=$(grep -c "USB update found" "$T6_LOG" 2>/dev/null || true)
  if [[ "$T6_VERIFY_ATTEMPTS" -eq 1 ]]; then
    pass "T6(daemon): verify only attempted once — subsequent cycles suppressed by cooldown"
  else
    fail "T6(daemon): verify only attempted once — subsequent cycles suppressed by cooldown"
    printf '       expected 1 verify attempt, got %d\n' "$T6_VERIFY_ATTEMPTS" >&2
  fi
else
  printf '  SKIP T6(daemon): watcher not executable at %s\n' "$WATCHER_DAEMON"
fi

# ---------------------------------------------------------------------------
# T7 – Daemon cooldown expiry: after the cooldown elapses the bad releaseId
#      IS re-attempted.  Uses USB_REJECTION_COOLDOWN=2 and a 1 s poll so the
#      cooldown expires within the 6-second test window.
# ---------------------------------------------------------------------------
WATCHER_T7="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/usb-update-watcher.sh"

if [[ -x "$WATCHER_T7" ]]; then
  T7_DIR="${_TMPDIR}/t7"
  mkdir -p "$T7_DIR"
  T7_KEY="test-t7-expiry-key"
  T7_LOG="${_TMPDIR}/t7-daemon.log"
  : > "$T7_LOG"

  T7_GP=$(build_valid_bundle "$T7_DIR" "$T7_KEY" "2.0.0")
  T7_BUNDLE="${T7_GP}/gp-bundle.tar.gz"

  python3 - "$T7_BUNDLE" <<'PYEOF'
import sys
path = sys.argv[1]
with open(path, 'r+b') as f:
    f.seek(63)
    b = f.read(1)
    f.seek(63)
    f.write(bytes([b[0] ^ 0xDD]))
PYEOF

  T7_MOUNT_ROOT="$(dirname "$T7_GP")"

  # 2-second cooldown, 1-second poll:
  #   cycle 0 (t≈0s): first rejection fires, cooldown armed
  #   cycles 1-2 (t≈1-2s): still within 2-second cooldown → skipped
  #   cycle 3+ (t≈3s+): cooldown expired → retry fires → second rejection
  # We wait 14 seconds to allow for slow openssl in CI (each verification
  # pass can take up to 3-4 s; cooldown=2 s; two full passes = ~10 s + margin).
  RELAY_OPERATOR_KEY="$T7_KEY" GP_VERSION="unknown" \
    USB_POLL_INTERVAL=1 USB_REJECTION_COOLDOWN=2 \
    USB_MOUNT_ROOTS="$T7_MOUNT_ROOT" \
    bash "$WATCHER_T7" \
    >"$T7_LOG" 2>&1 &
  T7_DAEMON_PID=$!

  sleep 14

  kill "$T7_DAEMON_PID" 2>/dev/null || true
  wait "$T7_DAEMON_PID" 2>/dev/null || true

  T7_REJECTION_COUNT=$(grep -c "Verification FAILED" "$T7_LOG" 2>/dev/null || true)
  T7_EXPIRY_COUNT=$(grep -c "Rejection cooldown expired" "$T7_LOG" 2>/dev/null || true)

  if [[ "$T7_REJECTION_COUNT" -ge 2 ]]; then
    pass "T7(daemon): bad releaseId retried after cooldown expiry (≥2 rejection events)"
  else
    fail "T7(daemon): bad releaseId retried after cooldown expiry (≥2 rejection events)"
    printf '       expected ≥2 rejection lines, got %d\n' "$T7_REJECTION_COUNT" >&2
    printf '       daemon log dump:\n' >&2
    sed 's/^/         /' "$T7_LOG" >&2
  fi

  if [[ "$T7_EXPIRY_COUNT" -ge 1 ]]; then
    pass "T7(daemon): 'Rejection cooldown expired' logged before retry"
  else
    fail "T7(daemon): 'Rejection cooldown expired' logged before retry"
    printf '       expected ≥1 expiry log line, got %d\n' "$T7_EXPIRY_COUNT" >&2
  fi
else
  printf '  SKIP T7(daemon): watcher not executable at %s\n' "$WATCHER_T7"
fi

# ---------------------------------------------------------------------------
# T8 – Daemon USB re-insertion: removing then re-inserting the USB (mount
#      path disappears then reappears) clears the rejection guard and allows
#      immediate re-verification of the same releaseId.
# ---------------------------------------------------------------------------
WATCHER_T8="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/usb-update-watcher.sh"

if [[ -x "$WATCHER_T8" ]]; then
  T8_DIR="${_TMPDIR}/t8"
  mkdir -p "$T8_DIR"
  T8_KEY="test-t8-reinsert-key"
  T8_LOG="${_TMPDIR}/t8-daemon.log"
  : > "$T8_LOG"

  T8_GP=$(build_valid_bundle "$T8_DIR" "$T8_KEY" "2.0.0")
  T8_BUNDLE="${T8_GP}/gp-bundle.tar.gz"

  python3 - "$T8_BUNDLE" <<'PYEOF'
import sys
path = sys.argv[1]
with open(path, 'r+b') as f:
    f.seek(63)
    b = f.read(1)
    f.seek(63)
    f.write(bytes([b[0] ^ 0xEE]))
PYEOF

  # The daemon discovers gp-update/ under T8_MOUNT_ROOT.
  # We simulate re-insertion by renaming the dir away and back.
  T8_MOUNT_ROOT="$(dirname "$T8_GP")"

  # Long cooldown (300 s) — re-insertion must override it.
  RELAY_OPERATOR_KEY="$T8_KEY" GP_VERSION="unknown" \
    USB_POLL_INTERVAL=1 USB_REJECTION_COOLDOWN=300 \
    USB_MOUNT_ROOTS="$T8_MOUNT_ROOT" \
    bash "$WATCHER_T8" \
    >"$T8_LOG" 2>&1 &
  T8_DAEMON_PID=$!

  # Wait for the first rejection to COMPLETE before pulling the USB.
  # Openssl HMAC can be slow in CI (~8-10 s per full verification pass).
  # 20 s ensures the first rejection is written to the log before we simulate
  # removal — if we pull the USB while verification is still running,
  # _USB_WAS_PRESENT is already 1 for that cycle and the subsequent poll
  # may re-find the just-reinserted USB without ever seeing an absent cycle.
  sleep 20

  # Simulate USB removal: rename gp-update away so find_usb_update returns nothing.
  mv "${T8_GP}" "${T8_GP}.pulled" 2>/dev/null || true

  # Keep the USB absent for ≥3 poll cycles so _USB_WAS_PRESENT is guaranteed
  # to reach 0 before we put it back.
  sleep 4

  # Simulate re-insertion: rename back.
  mv "${T8_GP}.pulled" "${T8_GP}" 2>/dev/null || true

  # Allow enough time for re-insertion detection (1 poll cycle = 1 s) plus a
  # full retry verification pass (~8-10 s for openssl HMAC chain in CI).
  sleep 20

  kill "$T8_DAEMON_PID" 2>/dev/null || true
  wait "$T8_DAEMON_PID" 2>/dev/null || true

  T8_REJECTION_COUNT=$(grep -c "Verification FAILED" "$T8_LOG" 2>/dev/null || true)
  T8_REINSERT_COUNT=$(grep -c "USB (re-)inserted" "$T8_LOG" 2>/dev/null || true)

  if [[ "$T8_REJECTION_COUNT" -ge 2 ]]; then
    pass "T8(daemon): bad releaseId retried after USB re-insertion (≥2 rejection events)"
  else
    fail "T8(daemon): bad releaseId retried after USB re-insertion (≥2 rejection events)"
    printf '       expected ≥2 rejection lines, got %d\n' "$T8_REJECTION_COUNT" >&2
    printf '       daemon log dump:\n' >&2
    sed 's/^/         /' "$T8_LOG" >&2
  fi

  if [[ "$T8_REINSERT_COUNT" -ge 1 ]]; then
    pass "T8(daemon): 'USB (re-)inserted' logged when mount reappears"
  else
    fail "T8(daemon): 'USB (re-)inserted' logged when mount reappears"
    printf '       expected ≥1 re-insertion log line, got %d\n' "$T8_REINSERT_COUNT" >&2
  fi
else
  printf '  SKIP T8(daemon): watcher not executable at %s\n' "$WATCHER_T8"
fi

# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------
echo
printf 'Results: %d passed, %d failed\n' "$PASS" "$FAIL"
if [[ "$FAIL" -gt 0 ]]; then
  exit 1
fi

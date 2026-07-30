#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  Test suite: bundle tarball checksum gate in firstboot-setup.sh
#
#  Exercises the SHA-256 verify block (lines ~146–162) in complete isolation —
#  no Pi hardware, no Postgres, no Ollama, no root required.
#
#  Test cases:
#    1. Corrupted tarball → non-zero exit + "checksum mismatch" in log
#    2. Valid tarball + matching .sha256 → exit 0 + "SHA-256 verified" in log
#    3. Missing .sha256 file → exit 0 + "older bundle" warning in log
#
#  Usage:
#    bash scripts/spiderclaw-pi/test-bundle-checksum.sh
#
#  Exit code: 0 = all tests passed, non-zero = one or more failures.
# ─────────────────────────────────────────────────────────────────────────────
set -uo pipefail

PASS=0
FAIL=0
_TMPDIR="$(mktemp -d)"
trap 'rm -rf "$_TMPDIR"' EXIT

pass() { printf '  OK  %s\n' "$1"; PASS=$((PASS+1)); }
fail() { printf ' FAIL %s — %s\n' "$1" "$2"; FAIL=$((FAIL+1)); }

# ---------------------------------------------------------------------------
# Inline testable copy of the checksum verification block.
#
# Arguments:
#   $1  BUNDLE_PATH   — path to the tarball file to verify
#
# Behaviour mirrors firstboot-setup.sh lines ~146–162 exactly:
#   - If .sha256 is present: compare; on mismatch log + exit 1.
#   - If .sha256 is absent: log "older bundle" warning, continue (exit 0).
#
# Output is written to stdout so callers can capture it.
# ---------------------------------------------------------------------------
_verify_bundle_checksum() {
  local BUNDLE_PATH="$1"
  local CHECKSUM_FILE="${BUNDLE_PATH}.sha256"

  if [ -f "$CHECKSUM_FILE" ]; then
    EXPECTED_SUM="$(cat "$CHECKSUM_FILE" | tr -d '[:space:]')"
    ACTUAL_SUM="$(sha256sum "$BUNDLE_PATH" | awk '{print $1}')"
    if [ "$EXPECTED_SUM" = "$ACTUAL_SUM" ]; then
      echo "Bundle SHA-256 verified: $ACTUAL_SUM"
    else
      echo "ERROR: Bundle checksum mismatch — aborting deployment"
      echo "  Expected: $EXPECTED_SUM"
      echo "  Actual:   $ACTUAL_SUM"
      return 1
    fi
  else
    echo "No .sha256 file found — skipping checksum verification (older bundle)"
  fi
}

# ---------------------------------------------------------------------------
# Helper: create a minimal but valid gzip tarball in the given dir.
# ---------------------------------------------------------------------------
_make_bundle() {
  local dir="$1"
  local bundle="$dir/spiderclaw-bundle.tar.gz"
  # Pack a tiny sentinel file so tar has something to compress
  echo "spiderclaw-bundle-content" > "$dir/sentinel.txt"
  tar -czf "$bundle" -C "$dir" sentinel.txt
  rm -f "$dir/sentinel.txt"
  echo "$bundle"
}

# ---------------------------------------------------------------------------
# TEST 1: corrupted tarball → non-zero exit + "checksum mismatch" in output
# ---------------------------------------------------------------------------
T1="$_TMPDIR/t1"
mkdir -p "$T1"
bundle1="$(_make_bundle "$T1")"
# Write the correct checksum first
sha256sum "$bundle1" | awk '{print $1}' > "${bundle1}.sha256"
# Now corrupt the tarball (append a byte)
echo "x" >> "$bundle1"

output1="$(_verify_bundle_checksum "$bundle1" 2>&1)" && exit_code1=0 || exit_code1=$?

if [ "$exit_code1" -ne 0 ]; then
  pass "test1: corrupted bundle → non-zero exit code"
else
  fail "test1: corrupted bundle → non-zero exit code" "got exit code 0"
fi

if echo "$output1" | grep -qF "checksum mismatch"; then
  pass "test1: corrupted bundle → 'checksum mismatch' in output"
else
  fail "test1: corrupted bundle → 'checksum mismatch' in output" "output was: $output1"
fi

# ---------------------------------------------------------------------------
# TEST 2: valid tarball + matching .sha256 → exit 0 + "SHA-256 verified"
# ---------------------------------------------------------------------------
T2="$_TMPDIR/t2"
mkdir -p "$T2"
bundle2="$(_make_bundle "$T2")"
sha256sum "$bundle2" | awk '{print $1}' > "${bundle2}.sha256"

output2="$(_verify_bundle_checksum "$bundle2" 2>&1)" && exit_code2=0 || exit_code2=$?

if [ "$exit_code2" -eq 0 ]; then
  pass "test2: valid bundle → exit code 0"
else
  fail "test2: valid bundle → exit code 0" "got exit code $exit_code2"
fi

if echo "$output2" | grep -qF "SHA-256 verified"; then
  pass "test2: valid bundle → 'SHA-256 verified' in output"
else
  fail "test2: valid bundle → 'SHA-256 verified' in output" "output was: $output2"
fi

# ---------------------------------------------------------------------------
# TEST 3: missing .sha256 → exit 0 + "older bundle" in output (no abort)
# ---------------------------------------------------------------------------
T3="$_TMPDIR/t3"
mkdir -p "$T3"
bundle3="$(_make_bundle "$T3")"
# Deliberately do NOT create a .sha256 file

output3="$(_verify_bundle_checksum "$bundle3" 2>&1)" && exit_code3=0 || exit_code3=$?

if [ "$exit_code3" -eq 0 ]; then
  pass "test3: missing .sha256 → exit code 0 (no abort)"
else
  fail "test3: missing .sha256 → exit code 0 (no abort)" "got exit code $exit_code3"
fi

if echo "$output3" | grep -qF "older bundle"; then
  pass "test3: missing .sha256 → 'older bundle' warning in output"
else
  fail "test3: missing .sha256 → 'older bundle' warning in output" "output was: $output3"
fi

# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------
echo ""
echo "Results: $PASS passed, $FAIL failed"

[ "$FAIL" -eq 0 ]

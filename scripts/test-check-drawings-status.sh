#!/usr/bin/env bash
# test-check-drawings-status.sh  (ref-758)
#
# Confirms that check-drawings-status.sh:
#   1. Exits 0 (passes) when all applications have drawings checked off.
#   2. Exits 1 (fails) and names the file when a newly-added application
#      still has an open "[ ] PART B drawings drafted" checkbox.
#   3. Does NOT flag an application whose drawings are already marked [x].
#
# Uses a temporary APPS_DIR override so the test never touches real patent files.

set -euo pipefail

SCRIPT="$(cd "$(dirname "$0")" && pwd)/check-drawings-status.sh"

if [ ! -x "$SCRIPT" ] && [ -f "$SCRIPT" ]; then
  chmod +x "$SCRIPT"
fi
if [ ! -f "$SCRIPT" ]; then
  echo "SKIP: $SCRIPT not found" >&2
  exit 0
fi

TMPDIR_TEST="$(mktemp -d)"
trap 'rm -rf "$TMPDIR_TEST"' EXIT

pass() { printf '  PASS  %s\n' "$1"; }
fail() { printf '  FAIL  %s\n' "$1" >&2; FAILURES=$((FAILURES + 1)); }
FAILURES=0

# ── Fixture helpers ──────────────────────────────────────────────────────────

make_checked_app() {
  local f="$TMPDIR_TEST/app-checked-$1.md"
  printf '# Test Application %s\n\n- [x] PART B drawings drafted\n' "$1" > "$f"
}

make_open_app() {
  local f="$TMPDIR_TEST/app-open-$1.md"
  printf '# Test Application %s\n\n- [ ] PART B drawings drafted\n' "$1" > "$f"
}

# ── T1: all applications checked off → exit 0 ───────────────────────────────
rm -f "$TMPDIR_TEST"/*.md
make_checked_app "AA"
make_checked_app "BB"

if APPS_DIR="$TMPDIR_TEST" bash "$SCRIPT" >/dev/null 2>&1; then
  pass "T1: all drawings checked → script exits 0"
else
  fail "T1: all drawings checked → expected exit 0, got exit $?"
fi

# ── T2: one newly-added app with open drawings → exit 1 (ref-758) ───────────
rm -f "$TMPDIR_TEST"/*.md
make_checked_app "CC"
make_open_app "NEW"

if APPS_DIR="$TMPDIR_TEST" bash "$SCRIPT" >/dev/null 2>&1; then
  fail "T2: open drawings → expected exit 1 (new application flagged), got exit 0"
else
  pass "T2: open drawings → script exits 1 (new application flagged)"
fi

# T2b: the failing application name is printed in the output
OUT="$(APPS_DIR="$TMPDIR_TEST" bash "$SCRIPT" 2>&1 || true)"
if echo "$OUT" | grep -q "app-open-NEW"; then
  pass "T2b: failing application filename appears in output"
else
  fail "T2b: expected 'app-open-NEW' in output; got: $OUT"
fi

# ── T3: only closed applications (no open) → exit 0 ────────────────────────
rm -f "$TMPDIR_TEST"/*.md
make_checked_app "DD"
make_checked_app "EE"
make_checked_app "FF"

if APPS_DIR="$TMPDIR_TEST" bash "$SCRIPT" >/dev/null 2>&1; then
  pass "T3: three checked applications → exit 0"
else
  fail "T3: three checked applications → expected exit 0"
fi

# ── T4: empty directory (no applications) → exit 0 (no false positives) ─────
rm -f "$TMPDIR_TEST"/*.md

if APPS_DIR="$TMPDIR_TEST" bash "$SCRIPT" >/dev/null 2>&1; then
  pass "T4: empty applications dir → exit 0 (no false positives)"
else
  fail "T4: empty applications dir → expected exit 0"
fi

# ── T5: multiple new open applications → all reported ───────────────────────
rm -f "$TMPDIR_TEST"/*.md
make_open_app "ALPHA"
make_open_app "BETA"
make_checked_app "GG"

OUT5="$(APPS_DIR="$TMPDIR_TEST" bash "$SCRIPT" 2>&1 || true)"
if echo "$OUT5" | grep -q "app-open-ALPHA" && echo "$OUT5" | grep -q "app-open-BETA"; then
  pass "T5: multiple open applications → all filenames reported"
else
  fail "T5: multiple open → expected both ALPHA and BETA in output; got: $OUT5"
fi

# ── Summary ─────────────────────────────────────────────────────────────────
echo ""
if [ "$FAILURES" -eq 0 ]; then
  echo "ALL PASS — check-drawings-status.sh (ref-758)"
  exit 0
else
  echo "FAILED: $FAILURES test(s) failed" >&2
  exit 1
fi

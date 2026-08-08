#!/usr/bin/env bash
# test-drawings-status.sh
#
# Verifies that check-drawings-status.sh correctly flags a newly-added
# application file that still has an open "[ ] PART B drawings drafted"
# checkbox.  (Task #758)
#
# Tests:
#   N1  A new application with an open checkbox is flagged (exit 1).
#   N2  The flagged filename appears in the output.
#   N3  A completed application (checked-off box) is NOT flagged (exit 0).
#   N4  An empty applications dir produces a clean exit-0 message.
#
# Usage:
#   bash scripts/test-drawings-status.sh
#   Exit code: 0 = all pass, non-zero = one or more failures.

set -euo pipefail

PASS=0
FAIL=0

pass() { printf '  OK  %s\n' "$1"; PASS=$((PASS+1)); }
fail() { printf ' FAIL %s\n' "$1"; FAIL=$((FAIL+1)); }

SCRIPT="$(dirname "$0")/check-drawings-status.sh"
if [ ! -f "$SCRIPT" ]; then
  printf ' FAIL check-drawings-status.sh not found at: %s\n' "$SCRIPT" >&2
  exit 1
fi

WORK_DIR="$(mktemp -d)"
trap 'rm -rf "$WORK_DIR"' EXIT

# ---------------------------------------------------------------------------
# N1 + N2: New application with an open PART B checkbox → exit 1, named
# ---------------------------------------------------------------------------
printf '\n--- N1+N2: open-checkbox application is flagged ---\n'

APPS_DIR_N1="$WORK_DIR/apps-n1"
mkdir -p "$APPS_DIR_N1"
cat > "$APPS_DIR_N1/99-new-invention.md" <<'EOF'
# New Invention Application

## Checklist
- [ ] PART B drawings drafted
- [x] Claims reviewed
EOF

_n1_out=""; _n1_rc=0
_n1_out="$(APPS_DIR="$APPS_DIR_N1" bash "$SCRIPT" 2>&1)" || _n1_rc=$?

if [ "$_n1_rc" -ne 0 ]; then
  pass "N1: open-checkbox file → non-zero exit"
else
  fail "N1: open-checkbox file → non-zero exit (got 0)"
fi

if printf '%s\n' "$_n1_out" | grep -q "99-new-invention.md"; then
  pass "N2: output names the flagged file"
else
  fail "N2: output names the flagged file"
  printf '       actual output:\n' >&2
  printf '%s\n' "$_n1_out" | sed 's/^/         /' >&2
fi

# ---------------------------------------------------------------------------
# N3: Completed application (checked box) → exit 0, not flagged
# ---------------------------------------------------------------------------
printf '\n--- N3: completed application is not flagged ---\n'

APPS_DIR_N3="$WORK_DIR/apps-n3"
mkdir -p "$APPS_DIR_N3"
cat > "$APPS_DIR_N3/01-completed.md" <<'EOF'
# Completed Application

## Checklist
- [x] PART B drawings drafted
- [x] Claims reviewed
EOF

_n3_out=""; _n3_rc=0
_n3_out="$(APPS_DIR="$APPS_DIR_N3" bash "$SCRIPT" 2>&1)" || _n3_rc=$?

if [ "$_n3_rc" -eq 0 ]; then
  pass "N3: completed application → exit 0"
else
  fail "N3: completed application → exit 0 (got $_n3_rc)"
fi

if printf '%s\n' "$_n3_out" | grep -q "01-completed.md"; then
  fail "N3: completed application must not appear in output"
else
  pass "N3: completed application does not appear in output"
fi

# ---------------------------------------------------------------------------
# N4: Empty applications dir → clean exit 0 with 'All applications' message
# ---------------------------------------------------------------------------
printf '\n--- N4: empty applications dir → clean exit 0 ---\n'

APPS_DIR_N4="$WORK_DIR/apps-n4"
mkdir -p "$APPS_DIR_N4"

_n4_out=""; _n4_rc=0
_n4_out="$(APPS_DIR="$APPS_DIR_N4" bash "$SCRIPT" 2>&1)" || _n4_rc=$?

if [ "$_n4_rc" -eq 0 ]; then
  pass "N4: empty dir → exit 0"
else
  fail "N4: empty dir → exit 0 (got $_n4_rc)"
fi

if printf '%s\n' "$_n4_out" | grep -qi "All applications"; then
  pass "N4: 'All applications' message emitted for empty dir"
else
  fail "N4: 'All applications' message emitted for empty dir"
  printf '       actual output:\n' >&2
  printf '%s\n' "$_n4_out" | sed 's/^/         /' >&2
fi

# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------
echo
printf 'Results: %d passed, %d failed\n' "$PASS" "$FAIL"
[ "$FAIL" -eq 0 ]

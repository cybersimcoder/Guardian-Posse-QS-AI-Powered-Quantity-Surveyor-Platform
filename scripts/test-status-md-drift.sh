#!/usr/bin/env bash
# ─── Drift guard: patent-filing/STATUS.md filing count (task #745) ───────────
#
# Verifies that the header sentence "X non-provisional utility applications
# filed" is consistent with the number of unique application IDs that carry
# the word "submitted" in the STATUS.md table rows.
#
# Any table row that starts with  | NN |  and contains the word "submitted"
# counts as one filed application.  The header must claim the same number.
#
# Run:  bash scripts/test-status-md-drift.sh
# Exit: 0 = all checks pass, 1 = at least one check failed.

set -euo pipefail
STATUS="patent-filing/STATUS.md"
PASS=0; FAIL=0

ok()   { echo "  OK  $*"; ((PASS++)) || true; }
fail() { echo " FAIL $*"; ((FAIL++)) || true; }

# ── Extract the claimed count from the header ─────────────────────────────────
# STATUS.md header contains:  **44 non-provisional utility applications filed**
# or the number appears in-line: "44 non-provisional utility applications"
CLAIMED=$(grep -oP '\*\*\d+(?= non-provisional)' "$STATUS" | grep -oP '\d+' | head -1 || true)

if [[ -z "$CLAIMED" ]]; then
  fail "N1: Could not parse 'X non-provisional utility applications filed' from STATUS.md header"
else
  ok "N1: Header claims $CLAIMED non-provisional utility applications"
fi

# ── Count unique application IDs marked submitted ─────────────────────────────
# Matches table rows like:   | 56 | ... | submitted | ...
# or:                        | 56 | ... | submitted | Live: ...
# Extracts the integer from column 2, deduplicates.
ACTUAL=$(grep -E '^\| *[0-9]+ *\|' "$STATUS" \
  | grep -i 'submitted' \
  | awk -F'|' '{n=int($2); if(n>0) print n}' \
  | sort -n | uniq | wc -l)

ok "N2: Found $ACTUAL unique submitted application IDs in table rows"

# ── Check they match ──────────────────────────────────────────────────────────
if [[ -z "$CLAIMED" ]]; then
  fail "N3: Cannot compare — header count could not be parsed"
elif [[ "$ACTUAL" -eq "$CLAIMED" ]]; then
  ok "N3: Submitted row count ($ACTUAL) matches header claim ($CLAIMED)"
else
  fail "N3: Submitted row count ($ACTUAL) does NOT match header claim ($CLAIMED) — update STATUS.md header or add missing rows"
fi

# ── Summary ───────────────────────────────────────────────────────────────────
echo ""
echo "Results: $PASS passed, $FAIL failed"
[[ "$FAIL" -eq 0 ]]

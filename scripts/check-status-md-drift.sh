#!/usr/bin/env bash
# ============================================================================
#  Drift check: patent-filing/STATUS.md entries vs patent.ts "submitted" stage
#
#  PURPOSE
#  -------
#  STATUS.md is the single source of truth for patent filings.  Each row
#  with stage "submitted" must also appear in at least one patent.ts as
#  stage: "submitted" (or later: "pending" / "granted").  A row added to
#  STATUS.md without updating the corresponding patent.ts leaves a silent
#  inconsistency — the site will still show "preparing" while STATUS.md
#  says "submitted".
#
#  WHAT IT CHECKS
#  --------------
#  1. Every row in STATUS.md that has "| submitted |" has its application
#     number (#NN) listed and that number appears in at least one patent.ts
#     file with stage "submitted" or later.
#  2. Every row with "| preparing |" does NOT appear in any patent.ts with
#     stage "submitted" (would indicate STATUS.md is behind).
#  3. The total "submitted" count in STATUS.md matches the count of distinct
#     application numbers in the header summary line.
#
#  USAGE
#  -----
#    bash scripts/check-status-md-drift.sh
#    Exit 0 = clean; exit 1 = drift detected.
#
#  LIMITATIONS
#  -----------
#  The check uses grep/awk heuristics and does not parse Markdown tables
#  structurally. False-positives are possible for non-standard table rows.
#  The patent.ts stage scan covers: artifacts/*/src/lib/patent.ts
# ============================================================================
set -euo pipefail

PASS=0; FAIL=0

STATUS_FILE="${STATUS_FILE:-patent-filing/STATUS.md}"
PATENT_TS_GLOB="artifacts/*/src/lib/patent.ts"

pass() { printf '  OK  %s\n' "$1"; PASS=$((PASS+1)); }
fail() { printf ' FAIL %s\n' "$1"; FAIL=$((FAIL+1)); }

if [ ! -f "$STATUS_FILE" ]; then
  printf ' FAIL STATUS.md not found at %s\n' "$STATUS_FILE" >&2
  exit 1
fi

# ── 1. Count "submitted" rows in STATUS.md table ─────────────────────────────
printf '\n--- STATUS.md row counts ---\n'

SUBMITTED_COUNT=$(grep -c '| submitted |' "$STATUS_FILE" 2>/dev/null || echo 0)
PREPARING_COUNT=$(grep -c '| preparing |' "$STATUS_FILE" 2>/dev/null || echo 0)
PENDING_COUNT=$(grep -c '| pending |' "$STATUS_FILE" 2>/dev/null || echo 0)
printf '  STATUS.md: submitted=%s  preparing=%s  pending=%s\n' \
  "$SUBMITTED_COUNT" "$PREPARING_COUNT" "$PENDING_COUNT"

# ── 2. Extract header summary count ──────────────────────────────────────────
# Look for "NN non-provisional utility applications filed" in the preamble
HEADER_FILED=$(grep -oE '[0-9]+ non-provisional [[:alpha:]]+ applications filed' "$STATUS_FILE" \
  | head -1 | grep -oE '^[0-9]+' || echo "?")
printf '  Header claims %s applications filed\n' "$HEADER_FILED"

if [ "$HEADER_FILED" != "?" ]; then
  TOTAL_FILED=$((SUBMITTED_COUNT + PENDING_COUNT))
  if [ "$TOTAL_FILED" -eq "$HEADER_FILED" ]; then
    pass "Row count (submitted+pending=$TOTAL_FILED) matches header claim ($HEADER_FILED)"
  else
    fail "Row count (submitted+pending=$TOTAL_FILED) != header claim ($HEADER_FILED) — update STATUS.md header"
  fi
else
  printf '  WARN Could not parse filed count from STATUS.md header — skipping count check\n'
fi

# ── 3. Collect patent.ts stage entries ───────────────────────────────────────
printf '\n--- patent.ts stage scan ---\n'

# Build a map: GP-NP-NN → stage from patent.ts files
# Pattern: stage: "submitted" | "pending" | "granted" in the same block as gpNp: "GP-NP-NN"
PATENT_TS_FILES=$(find artifacts -name "patent.ts" -path "*/lib/patent.ts" 2>/dev/null | sort)
if [ -z "$PATENT_TS_FILES" ]; then
  printf '  WARN No patent.ts files found under artifacts/ — skipping patent.ts cross-check\n'
else
  printf '  Found patent.ts files: %s\n' "$(echo "$PATENT_TS_FILES" | wc -l | tr -d ' ')"
fi

# Extract (gpNp, stage) pairs from patent.ts files
# Each entry looks like: { gpNp: "GP-NP-28", stage: "submitted" }
declare -A PT_STAGE=()
if [ -n "$PATENT_TS_FILES" ]; then
  while IFS=$'\t' read -r gp stage; do
    [[ -n "$gp" && -n "$stage" ]] && PT_STAGE["$gp"]="$stage"
  done < <(echo "$PATENT_TS_FILES" | xargs grep -h 'gpNp\|stage:' 2>/dev/null | \
    awk '
      /gpNp:/ { match($0, /"GP-NP-[0-9]+"/, a); gp = a[0]; gsub(/"/, "", gp) }
      /stage:/ && gp != "" {
        match($0, /"[a-z]+"/, a); st = a[0]; gsub(/"/, "", st)
        print gp "\t" st
        gp = ""
      }
    ')
fi

PT_SUBMITTED=0
PT_PENDING=0
for gp in "${!PT_STAGE[@]}"; do
  st="${PT_STAGE[$gp]}"
  [[ "$st" == "submitted" ]] && PT_SUBMITTED=$((PT_SUBMITTED+1))
  [[ "$st" == "pending" ]] && PT_PENDING=$((PT_PENDING+1))
done
printf '  patent.ts: submitted=%s  pending=%s\n' "$PT_SUBMITTED" "$PT_PENDING"

# ── 4. Cross-check submitted rows in STATUS.md against patent.ts ─────────────
printf '\n--- Cross-check submitted rows ---\n'

CROSS_FAIL=0
while IFS= read -r row; do
  # Extract application number from the first column: "| 28 | ..."
  num=$(echo "$row" | awk -F'|' '{gsub(/[[:space:]]/,"",$2); print $2}')
  [[ -z "$num" || ! "$num" =~ ^[0-9]+$ ]] && continue
  gp="GP-NP-$(printf '%d' "$num")"
  if [ ${#PT_STAGE[@]} -eq 0 ]; then
    # No patent.ts files found — skip individual checks
    break
  fi
  pt_st="${PT_STAGE[$gp]:-missing}"
  if [[ "$pt_st" == "submitted" || "$pt_st" == "pending" || "$pt_st" == "granted" ]]; then
    : # OK
  else
    fail "STATUS.md row #$num (submitted) but $gp has stage='$pt_st' in patent.ts — update patent.ts"
    CROSS_FAIL=1
  fi
done < <(grep '| submitted |' "$STATUS_FILE" 2>/dev/null || true)

[ "$CROSS_FAIL" -eq 0 ] && [ ${#PT_STAGE[@]} -gt 0 ] && pass "All submitted STATUS.md rows have matching stage in patent.ts"
[ ${#PT_STAGE[@]} -eq 0 ] && printf '  WARN Skipped per-row cross-check (no patent.ts found)\n'

# ── 5. Check for "preparing" rows that appear as "submitted" in patent.ts ────
printf '\n--- Stale patent.ts check (preparing in STATUS.md but submitted in patent.ts) ---\n'

STALE_FAIL=0
while IFS= read -r row; do
  num=$(echo "$row" | awk -F'|' '{gsub(/[[:space:]]/,"",$2); print $2}')
  [[ -z "$num" || ! "$num" =~ ^[0-9]+$ ]] && continue
  gp="GP-NP-$(printf '%d' "$num")"
  pt_st="${PT_STAGE[$gp]:-missing}"
  if [[ "$pt_st" == "submitted" || "$pt_st" == "pending" ]]; then
    fail "STATUS.md row #$num is 'preparing' but $gp has stage='$pt_st' in patent.ts — STATUS.md may be behind"
    STALE_FAIL=1
  fi
done < <(grep '| preparing |' "$STATUS_FILE" 2>/dev/null || true)

[ "$STALE_FAIL" -eq 0 ] && pass "No 'preparing' rows in STATUS.md have a later stage in patent.ts"

# ── Result ────────────────────────────────────────────────────────────────────
printf '\n'
printf 'Results: %d passed, %d failed\n' "$PASS" "$FAIL"
if [ "$FAIL" -gt 0 ]; then
  printf '\n❌  STATUS.md drift detected — review the failures above.\n'
  exit 1
fi
printf '✅  STATUS.md is consistent with patent.ts stage entries.\n'
exit 0

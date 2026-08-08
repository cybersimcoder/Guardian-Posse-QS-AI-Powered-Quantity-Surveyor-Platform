#!/usr/bin/env bash
# test-slides-manifest.sh — Guard: slides-manifest.json ↔ actual slide files (#932)
#
# Runs validate-slides for both slide deck artifacts.  The validator checks:
#   • Every manifest entry's filepath exists on disk.
#   • Every slide .tsx file under src/pages/slides/ appears in the manifest.
#   • No duplicate positions or IDs.
#   • Positions are contiguous (no gaps).
#
# Exits 0 if both decks pass validation; exits 1 on any failure.

set -euo pipefail

PASS=0
FAIL=0

ok()   { echo "PASS: $1"; PASS=$((PASS+1)); }
fail() { echo "FAIL: $1"; FAIL=$((FAIL+1)); }

echo "=== Slide manifest drift check (#932) ==="

run_validate() {
  local pkg="$1"
  local label="$2"
  if pnpm --filter "$pkg" run validate-slides --silent 2>&1; then
    ok "$label: manifest ↔ files consistent"
  else
    fail "$label: manifest/file mismatch — run 'pnpm --filter $pkg run validate-slides' for details"
  fi
}

run_validate "@workspace/gp-executive-briefing" "GP Executive Briefing"
run_validate "@workspace/gp-platform-tech-brief" "GP Platform Tech Brief"

echo ""
echo "PASSED=$PASS  FAILED=$FAIL"
if [[ $FAIL -gt 0 ]]; then
  echo "RESULT: FAIL"
  exit 1
fi
echo "RESULT: PASS"
exit 0

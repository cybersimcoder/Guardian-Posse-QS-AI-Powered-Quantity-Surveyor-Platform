#!/usr/bin/env bash
# test-oscal-full-doc-drift.sh — Guard: full OSCAL document vs summary parity (#148)
#
# The gen:oscal script writes two files in lockstep:
#   1. public/oscal/atombeam-cmmc-oscal.json  — the full OSCAL component-definition
#   2. src/data/oscalExport.generated.json     — dashboard summary (model, counts, bytes)
#
# This script verifies the two files are structurally consistent so a partial
# regeneration (or manual edit of one without the other) is caught before shipping.
#
# Checks:
#   A. Full document exists and is valid JSON.
#   B. summary.bytes matches the actual file size of the full document.
#   C. summary.familyCount matches the number of implemented-requirements in the full doc.
#   D. Full document root key is 'component-definition' (expected model).
#
# Exit 0 = all checks pass.  Exit 1 = at least one failure.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
GRID_DIR="$SCRIPT_DIR/../artifacts/guardianposse-grid"

FULL_DOC="$GRID_DIR/public/oscal/atombeam-cmmc-oscal.json"
SUMMARY="$GRID_DIR/src/data/oscalExport.generated.json"

PASS=0
FAIL=0

ok()   { echo "PASS: $1"; PASS=$((PASS+1)); }
fail() { echo "FAIL: $1"; FAIL=$((FAIL+1)); }

echo "=== OSCAL full-document drift check (#148) ==="

# ── A. Files exist ──────────────────────────────────────────────────────────
if [[ ! -f "$FULL_DOC" ]]; then
  fail "Full OSCAL document not found: $FULL_DOC"
else
  ok "Full OSCAL document exists"
fi

if [[ ! -f "$SUMMARY" ]]; then
  fail "OSCAL summary not found: $SUMMARY"
else
  ok "OSCAL summary exists"
fi

if [[ $FAIL -gt 0 ]]; then
  echo "--- Early exit: required files missing ---"
  echo "PASSED=$PASS FAILED=$FAIL"
  exit 1
fi

# ── B. Full doc is valid JSON ────────────────────────────────────────────────
if python3 -c "import json; json.load(open('$FULL_DOC'))" 2>/dev/null; then
  ok "Full OSCAL document is valid JSON"
else
  fail "Full OSCAL document is not valid JSON"
fi

# ── B2. Summary is valid JSON ────────────────────────────────────────────────
if python3 -c "import json; json.load(open('$SUMMARY'))" 2>/dev/null; then
  ok "OSCAL summary is valid JSON"
else
  fail "OSCAL summary is not valid JSON"
fi

# ── C. Model key ─────────────────────────────────────────────────────────────
ROOT_KEY=$(python3 -c "import json; d=json.load(open('$FULL_DOC')); print(list(d.keys())[0])" 2>/dev/null || echo "ERROR")
if [[ "$ROOT_KEY" == "component-definition" ]]; then
  ok "Full doc root key is 'component-definition'"
else
  fail "Full doc root key is '$ROOT_KEY' (expected 'component-definition')"
fi

# ── D. summary.bytes == actual file size ─────────────────────────────────────
ACTUAL_BYTES=$(wc -c < "$FULL_DOC" | tr -d ' ')
SUMMARY_BYTES=$(python3 -c "import json; print(json.load(open('$SUMMARY'))['bytes'])" 2>/dev/null || echo "0")
if [[ "$ACTUAL_BYTES" == "$SUMMARY_BYTES" ]]; then
  ok "summary.bytes ($SUMMARY_BYTES) matches actual file size ($ACTUAL_BYTES)"
else
  fail "summary.bytes=$SUMMARY_BYTES but actual file size=$ACTUAL_BYTES — run 'pnpm --filter @workspace/guardianposse-grid run gen:oscal' to regenerate both files"
fi

# ── E. summary.familyCount == implemented-requirements count in full doc ─────
IMPL_COUNT=$(python3 -c "
import json
doc = json.load(open('$FULL_DOC'))
cd = doc.get('component-definition', {})
comps = cd.get('components', [])
if not comps:
    print(0)
else:
    ci_list = comps[0].get('control-implementations', [])
    count = sum(len(ci.get('implemented-requirements', [])) for ci in ci_list)
    print(count)
" 2>/dev/null || echo "-1")

SUMMARY_FAMILY=$(python3 -c "import json; print(json.load(open('$SUMMARY'))['familyCount'])" 2>/dev/null || echo "-1")

if [[ "$IMPL_COUNT" == "$SUMMARY_FAMILY" ]]; then
  ok "summary.familyCount ($SUMMARY_FAMILY) matches implemented-requirements count ($IMPL_COUNT)"
else
  fail "summary.familyCount=$SUMMARY_FAMILY but full doc has $IMPL_COUNT implemented-requirements — files are out of sync"
fi

# ── F. evidenceLinkCount plausibility (links in full doc >= summary count) ───
LINK_COUNT=$(python3 -c "
import json, re
with open('$FULL_DOC') as f:
    content = f.read()
doc = json.loads(content)
cd = doc.get('component-definition', {})
comps = cd.get('components', [])
total = 0
for comp in comps:
    for ci in comp.get('control-implementations', []):
        for req in ci.get('implemented-requirements', []):
            total += len(req.get('links', []))
print(total)
" 2>/dev/null || echo "-1")

SUMMARY_LINKS=$(python3 -c "import json; print(json.load(open('$SUMMARY'))['evidenceLinkCount'])" 2>/dev/null || echo "-1")

if [[ "$LINK_COUNT" -ge "$SUMMARY_LINKS" ]] 2>/dev/null; then
  ok "Full doc evidence links ($LINK_COUNT) >= summary.evidenceLinkCount ($SUMMARY_LINKS)"
else
  fail "Full doc evidence links ($LINK_COUNT) < summary.evidenceLinkCount ($SUMMARY_LINKS) — files are out of sync"
fi

# ── Result ────────────────────────────────────────────────────────────────────
echo ""
echo "PASSED=$PASS  FAILED=$FAIL"
if [[ $FAIL -gt 0 ]]; then
  echo "RESULT: FAIL — run 'pnpm --filter @workspace/guardianposse-grid run gen:oscal' to regenerate"
  exit 1
fi
echo "RESULT: PASS"
exit 0

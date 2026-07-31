#!/usr/bin/env bash
# test-atombeam-brand-guard.sh
#
# Regression test: verifies that check-atombeam-brand.sh actually DETECTS
# a real violation (exit 1 + error message) rather than silently passing.
#
# Strategy:
#   1. Write a scratch .tsx file into the guarded pages directory that
#      contains an "AtomBeam" string in a rendered JSX context.
#   2. Run the brand guard script.
#   3. Assert exit code 1 and that the expected error text appears.
#   4. Clean up the scratch file regardless of outcome.
#
# A second pass confirms the guard still passes once the file is gone.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
GUARD="$SCRIPT_DIR/check-atombeam-brand.sh"
PAGES_DIR="artifacts/atombeam-grid/src/pages"
SCRATCH="$PAGES_DIR/__brand_guard_test_scratch__.tsx"
GQS_PAGES_DIR="artifacts/guardian-qs/src/pages"
GQS_SCRATCH="$GQS_PAGES_DIR/__brand_guard_test_scratch__.tsx"
CRM_PAGES_DIR="artifacts/guardian-crm/src/pages"
CRM_SCRATCH="$CRM_PAGES_DIR/__brand_guard_test_scratch__.tsx"

pass() { echo "✅  $*"; }
fail() { echo "❌  $*" >&2; exit 1; }

cleanup() {
  rm -f "$SCRATCH"
  rm -f "$GQS_SCRATCH"
  rm -f "$CRM_SCRATCH"
}
trap cleanup EXIT

# ── Test 1: guard MUST fail on an injected violation (atombeam-grid) ─────────
echo ""
echo "── Test 1: inject a rendered 'AtomBeam' string in atombeam-grid, expect exit 1 ─────────"

cat > "$SCRATCH" <<'EOF'
// Synthetic scratch file — brand-guard regression test
export default function ScratchViolation() {
  return <p>Powered by AtomBeam codec</p>;
}
EOF

output=$(bash "$GUARD" 2>&1) && exit_code=$? || exit_code=$?

if [ "$exit_code" -ne 1 ]; then
  fail "Expected exit code 1, got $exit_code. Guard did not detect violation."
fi

if ! echo "$output" | grep -q "BRAND GUARD FAILED"; then
  fail "Expected 'BRAND GUARD FAILED' in output. Got:\n$output"
fi

if ! echo "$output" | grep -q "AtomBeam"; then
  fail "Expected 'AtomBeam' referenced in error output. Got:\n$output"
fi

pass "Guard correctly returned exit code 1 and reported the violation (atombeam-grid)."

# ── Test 2: guard MUST pass once the atombeam-grid scratch file is gone ──────
echo ""
echo "── Test 2: after cleanup of atombeam-grid scratch, guard must still pass ────────────────"

rm -f "$SCRATCH"

output2=$(bash "$GUARD" 2>&1) && exit_code2=$? || exit_code2=$?

if [ "$exit_code2" -ne 0 ]; then
  fail "Guard failed after scratch file was removed (exit $exit_code2):\n$output2"
fi

pass "Guard correctly returned exit code 0 on clean codebase."

# ── Test 3: guard MUST fail on an injected violation (guardian-qs) ───────────
echo ""
echo "── Test 3: inject a rendered 'AtomBeam' string in guardian-qs pages, expect exit 1 ─────"

cat > "$GQS_SCRATCH" <<'EOF'
// Synthetic scratch file — brand-guard regression test (guardian-qs)
export default function GqsScratchViolation() {
  return <p>Powered by AtomBeam codec</p>;
}
EOF

output3=$(bash "$GUARD" 2>&1) && exit_code3=$? || exit_code3=$?

if [ "$exit_code3" -ne 1 ]; then
  fail "Expected exit code 1, got $exit_code3. Guard did not detect violation in guardian-qs."
fi

if ! echo "$output3" | grep -q "BRAND GUARD FAILED"; then
  fail "Expected 'BRAND GUARD FAILED' in output. Got:\n$output3"
fi

if ! echo "$output3" | grep -q "AtomBeam"; then
  fail "Expected 'AtomBeam' referenced in error output. Got:\n$output3"
fi

pass "Guard correctly returned exit code 1 and reported the violation (guardian-qs)."

# ── Test 4: guard MUST pass once the guardian-qs scratch file is gone ────────
echo ""
echo "── Test 4: after cleanup of guardian-qs scratch, guard must still pass ─────────────────"

rm -f "$GQS_SCRATCH"

output4=$(bash "$GUARD" 2>&1) && exit_code4=$? || exit_code4=$?

if [ "$exit_code4" -ne 0 ]; then
  fail "Guard failed after guardian-qs scratch file was removed (exit $exit_code4):\n$output4"
fi

pass "Guard correctly returned exit code 0 on clean codebase."

# ── Test 5: exemption annotation suppresses the violation (atombeam-grid) ────
echo ""
echo "── Test 5: exempted line must NOT trigger a failure ────────────────────"

cat > "$SCRATCH" <<'EOF'
// Synthetic scratch file — brand-guard exemption test
export default function ScratchExemption() {
  return <p>Powered by AtomBeam codec</p>; {/* atombeam-brand-ok */}
}
EOF

output5=$(bash "$GUARD" 2>&1) && exit_code5=$? || exit_code5=$?

if [ "$exit_code5" -ne 0 ]; then
  fail "Guard failed even though exemption annotation was present (exit $exit_code5):\n$output5"
fi

pass "Guard correctly ignored the exempted line."

# ── Test 4: violation inside a JSX attribute value is also caught ────────────
echo ""
echo "── Test 4: 'AtomBeam' in a JSX attribute value, expect exit 1 ──────────"

cat > "$SCRATCH" <<'EOF'
// Synthetic scratch file — brand-guard JSX attribute regression test
export default function ScratchAttrViolation() {
  return <img aria-label="AtomBeam platform" src="/logo.png" />;
}
EOF

output4=$(bash "$GUARD" 2>&1) && exit_code4=$? || exit_code4=$?

if [ "$exit_code4" -ne 1 ]; then
  fail "Expected exit code 1, got $exit_code4. Guard did not detect JSX attribute violation."
fi

if ! echo "$output4" | grep -q "BRAND GUARD FAILED"; then
  fail "Expected 'BRAND GUARD FAILED' in output for JSX attribute violation. Got:\n$output4"
fi

if ! echo "$output4" | grep -q "AtomBeam"; then
  fail "Expected 'AtomBeam' referenced in error output for JSX attribute violation. Got:\n$output4"
fi

pass "Guard correctly returned exit code 1 for 'AtomBeam' in a JSX attribute value."

rm -f "$SCRATCH"

# ── Test 6: guard MUST fail on an injected violation (guardian-crm pages) ────
echo ""
echo "── Test 6: inject a rendered 'AtomBeam' string in guardian-crm pages, expect exit 1 ──────"

cat > "$CRM_SCRATCH" <<'EOF'
// Synthetic scratch file — brand-guard regression test (guardian-crm)
export default function CrmScratchViolation() {
  return <p>Powered by AtomBeam codec</p>;
}
EOF

output6=$(bash "$GUARD" 2>&1) && exit_code6=$? || exit_code6=$?

if [ "$exit_code6" -ne 1 ]; then
  fail "Expected exit code 1, got $exit_code6. Guard did not detect violation in guardian-crm pages."
fi

if ! echo "$output6" | grep -q "BRAND GUARD FAILED"; then
  fail "Expected 'BRAND GUARD FAILED' in output. Got:\n$output6"
fi

if ! echo "$output6" | grep -q "AtomBeam"; then
  fail "Expected 'AtomBeam' referenced in error output. Got:\n$output6"
fi

pass "Guard correctly returned exit code 1 and reported the violation (guardian-crm pages)."

# ── Test 7: guard MUST pass once the guardian-crm scratch file is gone ────────
echo ""
echo "── Test 7: after cleanup of guardian-crm scratch, guard must still pass ─────────────────"

rm -f "$CRM_SCRATCH"

output7=$(bash "$GUARD" 2>&1) && exit_code7=$? || exit_code7=$?

if [ "$exit_code7" -ne 0 ]; then
  fail "Guard failed after guardian-crm scratch file was removed (exit $exit_code7):\n$output7"
fi

pass "Guard correctly returned exit code 0 on clean codebase."

echo ""
echo "✅  All brand-guard regression tests passed."

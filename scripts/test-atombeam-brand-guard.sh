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

pass() { echo "✅  $*"; }
fail() { echo "❌  $*" >&2; exit 1; }

cleanup() {
  rm -f "$SCRATCH"
}
trap cleanup EXIT

# ── Test 1: guard MUST fail on an injected violation ────────────────────────
echo ""
echo "── Test 1: inject a rendered 'AtomBeam' string, expect exit 1 ─────────"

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

pass "Guard correctly returned exit code 1 and reported the violation."

# ── Test 2: guard MUST pass once the scratch file is gone ───────────────────
echo ""
echo "── Test 2: after cleanup, guard must still pass ────────────────────────"

rm -f "$SCRATCH"

output2=$(bash "$GUARD" 2>&1) && exit_code2=$? || exit_code2=$?

if [ "$exit_code2" -ne 0 ]; then
  fail "Guard failed after scratch file was removed (exit $exit_code2):\n$output2"
fi

pass "Guard correctly returned exit code 0 on clean codebase."

# ── Test 3: exemption annotation suppresses the violation ───────────────────
echo ""
echo "── Test 3: exempted line must NOT trigger a failure ────────────────────"

cat > "$SCRATCH" <<'EOF'
// Synthetic scratch file — brand-guard exemption test
export default function ScratchExemption() {
  return <p>Powered by AtomBeam codec</p>; {/* atombeam-brand-ok */}
}
EOF

output3=$(bash "$GUARD" 2>&1) && exit_code3=$? || exit_code3=$?

if [ "$exit_code3" -ne 0 ]; then
  fail "Guard failed even though exemption annotation was present (exit $exit_code3):\n$output3"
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

echo ""
echo "✅  All brand-guard regression tests passed."

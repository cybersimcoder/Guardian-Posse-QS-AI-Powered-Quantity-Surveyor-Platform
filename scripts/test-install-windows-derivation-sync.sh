#!/usr/bin/env bash
# scripts/test-install-windows-derivation-sync.sh
#
# ref-275: Keep the DATABASE_URL derivation test in sync with install-windows.ps1.
#
# Guard: verifies that install-windows.ps1 delegates DATABASE_URL derivation to the
# shared Get-DatabaseUrl.ps1 module and does NOT contain an inline reimplementation of
# the URL-construction logic.  If someone bypasses the module and hard-codes
# "postgresql://localhost:5432/" directly in the installer, this guard fails.
#
# Also verifies that the pure-unit test file (test-install-windows-pure.ps1) still
# dot-sources the same module, so the tests can't silently drift.
#
# Exit code: 0 = all checks pass, 1 = one or more checks fail.

set -euo pipefail

INSTALL="scripts/offline/install-windows.ps1"
MODULE="scripts/offline/Get-DatabaseUrl.ps1"
TESTS="scripts/offline/test-install-windows-pure.ps1"

PASS=0
FAIL=0

ok()   { echo "  OK  $1"; ((PASS++)) || true; }
fail() { echo " FAIL $1"; ((FAIL++)) || true; }

echo "=== install-windows.ps1 derivation sync guard ==="

# 1. The shared module must exist.
if [[ -f "$MODULE" ]]; then
  ok "Get-DatabaseUrl.ps1 exists"
else
  fail "Get-DatabaseUrl.ps1 is MISSING — derivation module deleted"
fi

# 2. install-windows.ps1 must dot-source the shared module (not inline the logic).
if grep -qE '^\.\s+' "$INSTALL" 2>/dev/null && grep -q 'Get-DatabaseUrl.ps1' "$INSTALL" 2>/dev/null; then
  ok "install-windows.ps1 dot-sources Get-DatabaseUrl.ps1"
else
  fail "install-windows.ps1 does NOT dot-source Get-DatabaseUrl.ps1 — derivation may have drifted inline"
fi

# 3. install-windows.ps1 must call the shared function, not re-implement the URL.
if grep -q 'Get-DatabaseUrl' "$INSTALL" 2>/dev/null; then
  ok "install-windows.ps1 calls Get-DatabaseUrl function"
else
  fail "install-windows.ps1 does not call Get-DatabaseUrl — URL derivation may be inlined"
fi

# 4. install-windows.ps1 must NOT contain a standalone inline URL-construction pattern
#    that bypasses the shared module (e.g. hardcoding "postgresql://localhost:5432/" in
#    the installer body outside the module dot-source block).
#    We allow the comment/documentation lines but flag any assignment.
INLINE_COUNT=$(grep -c 'DATABASE_URL.*=.*["\x27]postgresql://' "$INSTALL" 2>/dev/null || true)
if [[ "$INLINE_COUNT" -eq 0 ]]; then
  ok "install-windows.ps1 has no inline DATABASE_URL string assignment (delegates to module)"
else
  fail "install-windows.ps1 contains $INLINE_COUNT inline DATABASE_URL assignment(s) — possible drift from shared module"
fi

# 5. The pure-unit test file must still dot-source the same shared module.
if [[ -f "$TESTS" ]]; then
  if grep -q 'Get-DatabaseUrl' "$TESTS" 2>/dev/null; then
    ok "test-install-windows-pure.ps1 references Get-DatabaseUrl (dot-source chain intact)"
  else
    fail "test-install-windows-pure.ps1 does NOT reference Get-DatabaseUrl — tests may have drifted from the module"
  fi
else
  fail "test-install-windows-pure.ps1 is MISSING — derivation test file deleted"
fi

# 6. The shared module must export the function that install-windows.ps1 calls.
if grep -q 'function Get-DatabaseUrl' "$MODULE" 2>/dev/null; then
  ok "Get-DatabaseUrl.ps1 exports the Get-DatabaseUrl function"
else
  fail "Get-DatabaseUrl.ps1 does not define Get-DatabaseUrl function — module is broken"
fi

# Summary
echo ""
echo "  Passed: $PASS"
echo "  Failed: $FAIL"
echo ""

if [[ "$FAIL" -gt 0 ]]; then
  echo "✗ Derivation sync checks FAILED — install-windows.ps1 and its test may have drifted."
  exit 1
else
  echo "✓ All derivation sync checks passed."
  exit 0
fi

#!/bin/bash
# ---------------------------------------------------------------------------
# Negative-path test: confirm _extract_set_env_var_win catches a deliberate
# divergence between install-windows.ps1 and test-install-windows-pure.ps1.
#
# Without this test the sync guard itself could silently regress — for example
# if the sed normaliser strips too much and always produces an empty diff,
# the check would pass even when the two files are completely different.
#
# Test cases
# ----------
#   N-1  Sanity: real files are currently in sync (positive baseline)
#   N-2  Extractor yields non-empty output (guards against trivial bypass)
#   N-3  Corrupted -replace RHS in installer copy → diff exits non-zero
#   N-4  Corrupted -match pattern in test copy   → diff exits non-zero
# ---------------------------------------------------------------------------
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WIN_PS1="$SCRIPT_DIR/install-windows.ps1"
TEST_PS1="$SCRIPT_DIR/test-install-windows-pure.ps1"

PASS=0
FAIL=0

_pass() { echo "  OK  $1"; PASS=$((PASS + 1)); }
_fail() { echo " FAIL $1" >&2; FAIL=$((FAIL + 1)); }

# ── Extractor: sourced from the shared library that post-merge.sh also uses ──
# This single source of truth means a regression in the real production guard
# (e.g. the grep filter stripping too much) is caught here, not hidden behind
# a stale duplicate defined in this file.
# shellcheck source=scripts/offline/lib-sync-set-env-var-win.sh
. "$SCRIPT_DIR/lib-sync-set-env-var-win.sh"

# ── Temp workspace ────────────────────────────────────────────────────────────
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

# ── N-1: Real files are currently in sync ─────────────────────────────────────
if diff \
    <(_extract_set_env_var_win "$WIN_PS1") \
    <(_extract_set_env_var_win "$TEST_PS1") \
    > /dev/null 2>&1; then
  _pass "N-1: real install-windows.ps1 and test-install-windows-pure.ps1 are in sync"
else
  echo " FAIL N-1: real files are already diverged — fix the sync before running this test" >&2
  diff \
    <(_extract_set_env_var_win "$WIN_PS1") \
    <(_extract_set_env_var_win "$TEST_PS1") >&2 || true
  FAIL=$((FAIL + 1))
fi

# ── N-2: Extractor produces non-empty output ─────────────────────────────────
extracted="$(_extract_set_env_var_win "$WIN_PS1")"
if [ -n "$extracted" ]; then
  _pass "N-2: extractor yields non-empty output from install-windows.ps1"
else
  _fail "N-2: extractor returned empty output — SYNC-MARKER region may be missing or the grep filter is too aggressive"
fi

# ── N-3: Corrupt -replace RHS in installer copy → divergence must be caught ──
TMP_WIN="$TMP_DIR/install-windows-n3.ps1"
TMP_TEST="$TMP_DIR/test-install-windows-pure-n3.ps1"

cp "$WIN_PS1"  "$TMP_WIN"
cp "$TEST_PS1" "$TMP_TEST"

# Change the replacement RHS from "$Key=$Value" to "$Key=BROKEN_REPLACE_RHS"
# inside the SYNC-MARKER region of the installer copy only.
# Single-quoted sed: the shell does not expand $Key or $Value.
sed -i 's/Set-InstallEnv \$EnvFile \$Key \$Value/Set-InstallEnv $EnvFile $Key "BROKEN_REPLACE_RHS"/' "$TMP_WIN"

if ! diff \
    <(_extract_set_env_var_win "$TMP_WIN") \
    <(_extract_set_env_var_win "$TMP_TEST") \
    > /dev/null 2>&1; then
  _pass "N-3: deliberately broken -replace RHS is detected (diff exits non-zero)"
else
  _fail "N-3: sync check did NOT detect a deliberate -replace RHS divergence"
  echo "       extractor output for corrupted install-windows.ps1 copy:" >&2
  _extract_set_env_var_win "$TMP_WIN" >&2
  echo "       extractor output for test-install-windows-pure.ps1:" >&2
  _extract_set_env_var_win "$TMP_TEST" >&2
fi

# ── N-4: Corrupt -match pattern in test copy → divergence must be caught ─────
TMP_WIN="$TMP_DIR/install-windows-n4.ps1"
TMP_TEST="$TMP_DIR/test-install-windows-pure-n4.ps1"

cp "$WIN_PS1"  "$TMP_WIN"
cp "$TEST_PS1" "$TMP_TEST"

# Change the match pattern in the test copy: replace the `(?m)^` anchor with
# `(?m)^^` (doubled caret) so the pattern string differs from the installer copy.
# Only the -match line contains "(?m)^$" so this is unambiguous.
sed -i 's/(?m)\^\\$([regex]/(?m)^^$([regex]/' "$TMP_TEST" 2>/dev/null || \
  perl -i -pe 's/\(\?m\)\^\\\$\(\[regex/(?m)^^\$([regex/g' "$TMP_TEST"

# Fallback: if the substitution above left the file unchanged (unlikely but
# possible on some sed flavours), append a synthetic -match line inside the
# marker region by rewriting the file with a known diverging line added.
if diff \
    <(_extract_set_env_var_win "$TMP_WIN") \
    <(_extract_set_env_var_win "$TMP_TEST") \
    > /dev/null 2>&1; then
  # Inject a synthetic diverging -match line directly after the BEGIN marker.
  sed -i 's/SYNC-MARKER-BEGIN: set-env-var-win.*/&\n    if ($content -match "INJECTED_BROKEN_PATTERN") { }/' "$TMP_TEST"
fi

if ! diff \
    <(_extract_set_env_var_win "$TMP_WIN") \
    <(_extract_set_env_var_win "$TMP_TEST") \
    > /dev/null 2>&1; then
  _pass "N-4: deliberately broken -match pattern is detected (diff exits non-zero)"
else
  _fail "N-4: sync check did NOT detect a deliberate -match divergence"
  echo "       extractor output for install-windows.ps1:" >&2
  _extract_set_env_var_win "$TMP_WIN" >&2
  echo "       extractor output for corrupted test-install-windows-pure.ps1 copy:" >&2
  _extract_set_env_var_win "$TMP_TEST" >&2
fi

# ── Summary ───────────────────────────────────────────────────────────────────
echo ""
echo "sync-set-env-var-win negative tests: $PASS passed, $FAIL failed"
if [ "$FAIL" -gt 0 ]; then
  exit 1
fi

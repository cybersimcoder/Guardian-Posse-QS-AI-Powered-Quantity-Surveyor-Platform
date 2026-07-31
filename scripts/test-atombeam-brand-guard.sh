#!/usr/bin/env bash
# test-atombeam-brand-guard.sh
#
# Regression test: verifies that check-atombeam-brand.sh actually DETECTS
# a real violation (exit 1 + error message) rather than silently passing.
#
# Strategy:
#   Each test creates a temporary directory that mirrors one of the guarded
#   source directories, writes a synthetic .tsx file there, and calls the
#   brand guard with the matching _BRAND_GUARD_*_DIR env var overridden to
#   point at the temp dir.  This avoids writing into the real source tree so
#   that concurrent validation runs (security:audit vs this script) cannot
#   race with each other.
#
# A second pass per artifact confirms the guard still passes once the
# injected file is gone.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
GUARD="$SCRIPT_DIR/check-atombeam-brand.sh"

pass() { echo "✅  $*"; }
fail() { echo "❌  $*" >&2; exit 1; }

# ── Helpers ───────────────────────────────────────────────────────────────────

# run_guard_with_override VAR_NAME TEMP_DIR
#   Calls the brand guard with ONE directory override set.  All other dirs
#   are overridden to an empty temp dir so only the targeted path is scanned.
run_guard_with_override() {
  local var_name="$1"
  local target_dir="$2"
  local empty_dir
  empty_dir="$(mktemp -d)"
  trap "rm -rf '$empty_dir'" RETURN

  # Build env with every dir var set to the empty dir, then override the one
  # we actually want to test.
  env \
    _BRAND_GUARD_PAGES_DIR="$empty_dir" \
    _BRAND_GUARD_COMPONENTS_DIR="$empty_dir" \
    _BRAND_GUARD_SRC_DIR="$empty_dir" \
    _BRAND_GUARD_GQS_PAGES_DIR="$empty_dir" \
    _BRAND_GUARD_CRM_PAGES_DIR="$empty_dir" \
    _BRAND_GUARD_CRM_COMPONENTS_DIR="$empty_dir" \
    _BRAND_GUARD_CRM_SRC_DIR="$empty_dir" \
    _BRAND_GUARD_VLA_PAGES_DIR="$empty_dir" \
    _BRAND_GUARD_VLA_COMPONENTS_DIR="$empty_dir" \
    "$var_name"="$target_dir" \
    bash "$GUARD"
}

# inject_violation TEMP_DIR FILENAME
#   Writes a synthetic .tsx file with a rendered AtomBeam violation into the
#   given temp directory.
inject_violation() {
  local dir="$1"
  local fname="${2:-violation.tsx}"
  cat > "$dir/$fname" <<'EOF'
// Synthetic scratch file — brand-guard regression test
export default function ScratchViolation() {
  return <p>Powered by AtomBeam codec</p>;
}
EOF
}

# inject_exemption TEMP_DIR FILENAME
#   Writes a synthetic .tsx file where the AtomBeam reference is annotated as
#   intentional (atombeam-brand-ok).
inject_exemption() {
  local dir="$1"
  local fname="${2:-exemption.tsx}"
  cat > "$dir/$fname" <<'EOF'
// Synthetic scratch file — brand-guard exemption test
export default function ScratchExemption() {
  return <p>Powered by AtomBeam codec</p>; {/* atombeam-brand-ok */}
}
EOF
}

# inject_attr_violation TEMP_DIR FILENAME
#   AtomBeam inside a JSX attribute value.
inject_attr_violation() {
  local dir="$1"
  local fname="${2:-attr_violation.tsx}"
  cat > "$dir/$fname" <<'EOF'
// Synthetic scratch file — brand-guard JSX attribute regression test
export default function ScratchAttrViolation() {
  return <img aria-label="AtomBeam platform" src="/logo.png" />;
}
EOF
}

# ── Test 1: violation in atombeam-grid pages dir ──────────────────────────────
echo ""
echo "── Test 1: inject rendered 'AtomBeam' in atombeam-grid pages dir, expect exit 1 ──────────"

TMP1=$(mktemp -d)
trap "rm -rf '$TMP1'" EXIT
inject_violation "$TMP1"

output=$(run_guard_with_override _BRAND_GUARD_PAGES_DIR "$TMP1" 2>&1) && ec=$? || ec=$?

[ "$ec" -ne 1 ] && fail "Expected exit code 1, got $ec. Guard did not detect violation."
echo "$output" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output."
echo "$output" | grep -q "AtomBeam"           || fail "Expected 'AtomBeam' in error output."
pass "Guard correctly detected violation in atombeam-grid pages dir."

# ── Test 2: guard passes once scratch is removed (atombeam-grid pages) ────────
echo ""
echo "── Test 2: after removing the violation, guard must pass ────────────────────────────────"

rm -rf "$TMP1"
mkdir -p "$TMP1"  # leave the dir empty

output2=$(run_guard_with_override _BRAND_GUARD_PAGES_DIR "$TMP1" 2>&1) && ec2=$? || ec2=$?

[ "$ec2" -ne 0 ] && fail "Guard failed after scratch removed (exit $ec2):\n$output2"
pass "Guard correctly returned exit code 0 on clean atombeam-grid pages dir."

# ── Test 3: violation in guardian-qs pages dir ────────────────────────────────
echo ""
echo "── Test 3: inject rendered 'AtomBeam' in guardian-qs pages dir, expect exit 1 ───────────"

TMP3=$(mktemp -d)
trap "rm -rf '$TMP3'" EXIT
inject_violation "$TMP3"

output3=$(run_guard_with_override _BRAND_GUARD_GQS_PAGES_DIR "$TMP3" 2>&1) && ec3=$? || ec3=$?

[ "$ec3" -ne 1 ] && fail "Expected exit code 1, got $ec3. Guard did not detect violation in guardian-qs."
echo "$output3" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output."
echo "$output3" | grep -q "AtomBeam"           || fail "Expected 'AtomBeam' in error output."
pass "Guard correctly detected violation in guardian-qs pages dir."

# ── Test 4: guard passes once scratch is removed (guardian-qs pages) ──────────
echo ""
echo "── Test 4: after removing the violation, guard must pass ────────────────────────────────"

rm -rf "$TMP3"
mkdir -p "$TMP3"

output4=$(run_guard_with_override _BRAND_GUARD_GQS_PAGES_DIR "$TMP3" 2>&1) && ec4=$? || ec4=$?

[ "$ec4" -ne 0 ] && fail "Guard failed after scratch removed (exit $ec4):\n$output4"
pass "Guard correctly returned exit code 0 on clean guardian-qs pages dir."

# ── Test 5: exemption annotation suppresses the violation ─────────────────────
echo ""
echo "── Test 5: exempted line must NOT trigger a failure ─────────────────────────────────────"

TMP5=$(mktemp -d)
trap "rm -rf '$TMP5'" EXIT
inject_exemption "$TMP5"

output5=$(run_guard_with_override _BRAND_GUARD_PAGES_DIR "$TMP5" 2>&1) && ec5=$? || ec5=$?

[ "$ec5" -ne 0 ] && fail "Guard failed even though exemption annotation was present (exit $ec5):\n$output5"
pass "Guard correctly ignored the exempted line."

# ── Test 6: violation inside a JSX attribute value is also caught ──────────────
echo ""
echo "── Test 6: 'AtomBeam' in a JSX attribute value, expect exit 1 ──────────────────────────"

TMP6=$(mktemp -d)
trap "rm -rf '$TMP6'" EXIT
inject_attr_violation "$TMP6"

output6=$(run_guard_with_override _BRAND_GUARD_PAGES_DIR "$TMP6" 2>&1) && ec6=$? || ec6=$?

[ "$ec6" -ne 1 ] && fail "Expected exit code 1, got $ec6. Guard did not detect JSX attribute violation."
echo "$output6" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' for JSX attribute violation."
echo "$output6" | grep -q "AtomBeam"           || fail "Expected 'AtomBeam' in error output for JSX attribute violation."
pass "Guard correctly detected 'AtomBeam' in a JSX attribute value."

# ── Test 7: violation in guardian-crm pages dir ───────────────────────────────
echo ""
echo "── Test 7: inject rendered 'AtomBeam' in guardian-crm pages dir, expect exit 1 ──────────"

TMP7=$(mktemp -d)
trap "rm -rf '$TMP7'" EXIT
inject_violation "$TMP7"

output7=$(run_guard_with_override _BRAND_GUARD_CRM_PAGES_DIR "$TMP7" 2>&1) && ec7=$? || ec7=$?

[ "$ec7" -ne 1 ] && fail "Expected exit code 1, got $ec7. Guard did not detect violation in guardian-crm pages."
echo "$output7" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output."
echo "$output7" | grep -q "AtomBeam"           || fail "Expected 'AtomBeam' in error output."
pass "Guard correctly detected violation in guardian-crm pages dir."

# ── Test 8: guard passes once scratch is removed (guardian-crm pages) ─────────
echo ""
echo "── Test 8: after removing the violation, guard must pass ────────────────────────────────"

rm -rf "$TMP7"
mkdir -p "$TMP7"

output8=$(run_guard_with_override _BRAND_GUARD_CRM_PAGES_DIR "$TMP7" 2>&1) && ec8=$? || ec8=$?

[ "$ec8" -ne 0 ] && fail "Guard failed after scratch removed (exit $ec8):\n$output8"
pass "Guard correctly returned exit code 0 on clean guardian-crm pages dir."

# ── Test 9: violation in verified-legal-ai pages dir ─────────────────────────
echo ""
echo "── Test 9: inject rendered 'AtomBeam' in verified-legal-ai pages dir, expect exit 1 ─────"

TMP9=$(mktemp -d)
trap "rm -rf '$TMP9'" EXIT
inject_violation "$TMP9"

output9=$(run_guard_with_override _BRAND_GUARD_VLA_PAGES_DIR "$TMP9" 2>&1) && ec9=$? || ec9=$?

[ "$ec9" -ne 1 ] && fail "Expected exit code 1, got $ec9. Guard did not detect violation in verified-legal-ai pages."
echo "$output9" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output."
echo "$output9" | grep -q "AtomBeam"           || fail "Expected 'AtomBeam' in error output."
pass "Guard correctly detected violation in verified-legal-ai pages dir."

# ── Test 10: guard passes once scratch is removed (verified-legal-ai pages) ───
echo ""
echo "── Test 10: after removing the violation, guard must pass ───────────────────────────────"

rm -rf "$TMP9"
mkdir -p "$TMP9"

output10=$(run_guard_with_override _BRAND_GUARD_VLA_PAGES_DIR "$TMP9" 2>&1) && ec10=$? || ec10=$?

[ "$ec10" -ne 0 ] && fail "Guard failed after scratch removed (exit $ec10):\n$output10"
pass "Guard correctly returned exit code 0 on clean verified-legal-ai pages dir."

# ── Test 11: violation in guardian-crm top-level src dir ─────────────────────
echo ""
echo "── Test 11: inject rendered 'AtomBeam' in guardian-crm top-level src, expect exit 1 ─────"

TMP11=$(mktemp -d)
trap "rm -rf '$TMP11'" EXIT
inject_violation "$TMP11" "App.tsx"

output11=$(run_guard_with_override _BRAND_GUARD_CRM_SRC_DIR "$TMP11" 2>&1) && ec11=$? || ec11=$?

[ "$ec11" -ne 1 ] && fail "Expected exit code 1, got $ec11. Guard did not detect violation in guardian-crm top-level src."
echo "$output11" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output."
echo "$output11" | grep -q "AtomBeam"           || fail "Expected 'AtomBeam' in error output."
pass "Guard correctly detected violation in guardian-crm top-level src dir."

# ── Test 12: guard passes once scratch is removed (guardian-crm top-level src) ─
echo ""
echo "── Test 12: after removing the violation, guard must pass ───────────────────────────────"

rm -rf "$TMP11"
mkdir -p "$TMP11"

output12=$(run_guard_with_override _BRAND_GUARD_CRM_SRC_DIR "$TMP11" 2>&1) && ec12=$? || ec12=$?

[ "$ec12" -ne 0 ] && fail "Guard failed after scratch removed (exit $ec12):\n$output12"
pass "Guard correctly returned exit code 0 on clean guardian-crm top-level src dir."

echo ""
echo "✅  All brand-guard regression tests passed."

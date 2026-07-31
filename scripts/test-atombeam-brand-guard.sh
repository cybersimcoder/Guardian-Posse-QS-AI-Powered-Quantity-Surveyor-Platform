#!/usr/bin/env bash
# test-atombeam-brand-guard.sh
#
# Regression test: verifies that check-atombeam-brand.sh actually DETECTS
# a real violation (exit 1 + error message) rather than silently passing.
#
# Strategy:
#   Each test creates a temporary directory that mirrors one of the guarded
#   source directories, writes a synthetic .tsx file there, and calls the
#   brand guard with the matching _BRAND_GUARD_*_SRC env var overridden to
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
    _BRAND_GUARD_ATOMBEAM_GRID_SRC="$empty_dir" \
    _BRAND_GUARD_GQS_SRC="$empty_dir" \
    _BRAND_GUARD_CRM_SRC="$empty_dir" \
    _BRAND_GUARD_VLA_SRC="$empty_dir" \
    "$var_name"="$target_dir" \
    bash "$GUARD"
}

# inject_violation TEMP_DIR [FILENAME]
#   Writes a synthetic .tsx file with a rendered AtomBeam violation.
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

# inject_exemption TEMP_DIR [FILENAME]
#   Writes a synthetic .tsx file where AtomBeam is annotated as intentional.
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

# inject_template_literal_violation TEMP_DIR FILENAME
#   AtomBeam hidden inside a multi-line JS template literal (backtick string).
#   The word appears on a body line that does NOT start with a comment marker,
#   so the guard must catch it even though it is inside a template literal.
inject_template_literal_violation() {
  local dir="$1"
  local fname="${2:-template_literal_violation.tsx}"
  cat > "$dir/$fname" <<'EOF'
// Synthetic scratch file — brand-guard template-literal regression test
export default function ScratchTemplateLiteral() {
  const label = `
    Powered by AtomBeam codec —
    multi-line template literal
  `;
  return <p>{label}</p>;
}
EOF
}

# inject_attr_violation TEMP_DIR [FILENAME]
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

# inject_bullet_template_violation TEMP_DIR [FILENAME]
#   AtomBeam on a bullet-prefixed line inside a template literal (not a comment).
inject_bullet_template_violation() {
  local dir="$1"
  local fname="${2:-bullet_violation.tsx}"
  cat > "$dir/$fname" <<'EOF'
// Synthetic scratch file — brand-guard bullet-in-template-literal regression test
const DESCRIPTION = `
  • Powered by AtomBeam codec
`;
export default function ScratchBulletViolation() {
  return <p>{DESCRIPTION}</p>;
}
EOF
}

# ── Test 1: violation in atombeam-grid src dir ────────────────────────────────
echo ""
echo "── Test 1: inject rendered 'AtomBeam' in atombeam-grid src, expect exit 1 ───────────────"

TMP1=$(mktemp -d)
trap "rm -rf '$TMP1'" EXIT
inject_violation "$TMP1"

output=$(run_guard_with_override _BRAND_GUARD_ATOMBEAM_GRID_SRC "$TMP1" 2>&1) && ec=$? || ec=$?

[ "$ec" -ne 1 ] && fail "Expected exit code 1, got $ec. Guard did not detect violation."
echo "$output" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output."
echo "$output" | grep -q "AtomBeam"           || fail "Expected 'AtomBeam' in error output."
pass "Guard correctly detected violation in atombeam-grid src."

# ── Test 2: guard passes once scratch is removed (atombeam-grid) ──────────────
echo ""
echo "── Test 2: after removing the violation, guard must pass ────────────────────────────────"

rm -rf "$TMP1"
mkdir -p "$TMP1"

output2=$(run_guard_with_override _BRAND_GUARD_ATOMBEAM_GRID_SRC "$TMP1" 2>&1) && ec2=$? || ec2=$?

[ "$ec2" -ne 0 ] && fail "Guard failed after scratch removed (exit $ec2)."
pass "Guard correctly returned exit code 0 on clean atombeam-grid src."

# ── Test 3: violation in guardian-qs src dir (pages subdirectory) ─────────────
echo ""
echo "── Test 3: inject rendered 'AtomBeam' in guardian-qs src/pages, expect exit 1 ───────────"

TMP3=$(mktemp -d)
trap "rm -rf '$TMP3'" EXIT
mkdir -p "$TMP3/pages"
inject_violation "$TMP3/pages"

output3=$(run_guard_with_override _BRAND_GUARD_GQS_SRC "$TMP3" 2>&1) && ec3=$? || ec3=$?

[ "$ec3" -ne 1 ] && fail "Expected exit code 1, got $ec3. Guard did not detect violation in guardian-qs pages."
echo "$output3" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output."
pass "Guard correctly detected violation in guardian-qs pages."

# ── Test 4: violation in guardian-qs src/routes (non-page subdir) ─────────────
# Confirms the fully-recursive scan catches subdirs beyond pages/ and components/.
echo ""
echo "── Test 4: inject rendered 'AtomBeam' in guardian-qs src/routes, expect exit 1 ──────────"

mkdir -p "$TMP3/routes"
inject_violation "$TMP3/routes" "sidebar.tsx"

output4=$(run_guard_with_override _BRAND_GUARD_GQS_SRC "$TMP3" 2>&1) && ec4=$? || ec4=$?

[ "$ec4" -ne 1 ] && fail "Expected exit code 1, got $ec4. Guard did not detect violation in guardian-qs/routes."
echo "$output4" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output."
pass "Guard correctly detected violation in guardian-qs/src/routes (non-page subdir)."

# ── Test 5: guard passes once all guardian-qs scratch files are gone ──────────
echo ""
echo "── Test 5: after removing all guardian-qs violations, guard must pass ───────────────────"

rm -rf "$TMP3"
mkdir -p "$TMP3"

output5=$(run_guard_with_override _BRAND_GUARD_GQS_SRC "$TMP3" 2>&1) && ec5=$? || ec5=$?

[ "$ec5" -ne 0 ] && fail "Guard failed after guardian-qs scratch removed (exit $ec5)."
pass "Guard correctly returned exit code 0 on clean guardian-qs src."

# ── Test 6: violation in guardian-crm src dir ─────────────────────────────────
echo ""
echo "── Test 6: inject rendered 'AtomBeam' in guardian-crm src, expect exit 1 ──────────────"

TMP6=$(mktemp -d)
trap "rm -rf '$TMP6'" EXIT
inject_violation "$TMP6" "App.tsx"

output6=$(run_guard_with_override _BRAND_GUARD_CRM_SRC "$TMP6" 2>&1) && ec6=$? || ec6=$?

[ "$ec6" -ne 1 ] && fail "Expected exit code 1, got $ec6. Guard did not detect violation in guardian-crm."
echo "$output6" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output."
pass "Guard correctly detected violation in guardian-crm src."

# ── Test 7: guard passes once guardian-crm scratch is removed ─────────────────
echo ""
echo "── Test 7: after removing the violation, guard must pass ────────────────────────────────"

rm -rf "$TMP6"
mkdir -p "$TMP6"

output7=$(run_guard_with_override _BRAND_GUARD_CRM_SRC "$TMP6" 2>&1) && ec7=$? || ec7=$?

[ "$ec7" -ne 0 ] && fail "Guard failed after guardian-crm scratch removed (exit $ec7)."
pass "Guard correctly returned exit code 0 on clean guardian-crm src."

# ── Test 8: violation in verified-legal-ai src dir ────────────────────────────
echo ""
echo "── Test 8: inject rendered 'AtomBeam' in verified-legal-ai src, expect exit 1 ──────────"

TMP8=$(mktemp -d)
trap "rm -rf '$TMP8'" EXIT
mkdir -p "$TMP8/components"
inject_violation "$TMP8/components"

output8=$(run_guard_with_override _BRAND_GUARD_VLA_SRC "$TMP8" 2>&1) && ec8=$? || ec8=$?

[ "$ec8" -ne 1 ] && fail "Expected exit code 1, got $ec8. Guard did not detect violation in verified-legal-ai."
echo "$output8" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output."
pass "Guard correctly detected violation in verified-legal-ai src."

# ── Test 9: guard passes once verified-legal-ai scratch is removed ─────────────
echo ""
echo "── Test 9: after removing the violation, guard must pass ────────────────────────────────"

rm -rf "$TMP8"
mkdir -p "$TMP8"

output9=$(run_guard_with_override _BRAND_GUARD_VLA_SRC "$TMP8" 2>&1) && ec9=$? || ec9=$?

[ "$ec9" -ne 0 ] && fail "Guard failed after verified-legal-ai scratch removed (exit $ec9)."
pass "Guard correctly returned exit code 0 on clean verified-legal-ai src."

# ── Test 10: exemption annotation suppresses the violation ────────────────────
echo ""
echo "── Test 10: exempted line must NOT trigger a failure ────────────────────────────────────"

TMP10=$(mktemp -d)
trap "rm -rf '$TMP10'" EXIT
inject_exemption "$TMP10"

output10=$(run_guard_with_override _BRAND_GUARD_ATOMBEAM_GRID_SRC "$TMP10" 2>&1) && ec10=$? || ec10=$?

[ "$ec10" -ne 0 ] && fail "Guard failed even though exemption annotation was present (exit $ec10)."
pass "Guard correctly ignored the exempted line."

# ── Test 11: violation inside a JSX attribute value is also caught ─────────────
echo ""
echo "── Test 11: 'AtomBeam' in a JSX attribute value, expect exit 1 ─────────────────────────"

TMP11=$(mktemp -d)
trap "rm -rf '$TMP11'" EXIT
inject_attr_violation "$TMP11"

output11=$(run_guard_with_override _BRAND_GUARD_ATOMBEAM_GRID_SRC "$TMP11" 2>&1) && ec11=$? || ec11=$?

[ "$ec11" -ne 1 ] && fail "Expected exit code 1, got $ec11. Guard did not detect JSX attribute violation."
echo "$output11" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' for JSX attribute violation."
echo "$output11" | grep -q "AtomBeam"           || fail "Expected 'AtomBeam' in error output for JSX attribute violation."
pass "Guard correctly detected 'AtomBeam' in a JSX attribute value."

# ── Test 12: bullet-prefixed line in a template literal is caught ──────────────
# Ensures the guard does NOT misclassify rendered content starting with •
# (a block-comment bullet character) as a comment when it appears in code.
echo ""
echo "── Test 12: 'AtomBeam' on a bullet-prefixed line in a template literal, expect exit 1 ───"

TMP12=$(mktemp -d)
trap "rm -rf '$TMP12'" EXIT
inject_bullet_template_violation "$TMP12"

output12=$(run_guard_with_override _BRAND_GUARD_ATOMBEAM_GRID_SRC "$TMP12" 2>&1) && ec12=$? || ec12=$?

[ "$ec12" -ne 1 ] && fail "Expected exit code 1 for bullet-in-template violation, got $ec12. Guard did not detect it."
echo "$output12" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' for bullet-template violation."
pass "Guard correctly caught 'AtomBeam' on a bullet-prefixed line inside a template literal."

# ── Test 13: violation inside verified-legal-ai src/components is caught ───────
# Confirms the fully-recursive VLA scan reaches the components/ subdirectory,
# not just pages/ or top-level src files.
echo ""
echo "── Test 13: inject 'AtomBeam' in verified-legal-ai src/components, expect exit 1 ─────────"

TMP13=$(mktemp -d)
trap "rm -rf '$TMP13'" EXIT
mkdir -p "$TMP13/components"
inject_violation "$TMP13/components" "__brand_guard_test_scratch__.tsx"

output13=$(run_guard_with_override _BRAND_GUARD_VLA_SRC "$TMP13" 2>&1) && ec13=$? || ec13=$?

[ "$ec13" -ne 1 ] && fail "Expected exit code 1, got $ec13. Guard did not detect violation in verified-legal-ai/components."
echo "$output13" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output."
echo "$output13" | grep -q "AtomBeam"           || fail "Expected 'AtomBeam' in error output."
pass "Guard correctly detected violation in verified-legal-ai src/components."

# ── Test 14: guard passes once verified-legal-ai/components scratch is removed ─
echo ""
echo "── Test 14: after removing the violation, guard must pass ───────────────────────────────"

rm -rf "$TMP13"
mkdir -p "$TMP13"

output14=$(run_guard_with_override _BRAND_GUARD_VLA_SRC "$TMP13" 2>&1) && ec14=$? || ec14=$?

[ "$ec14" -ne 0 ] && fail "Guard failed after verified-legal-ai/components scratch removed (exit $ec14)."
pass "Guard correctly returned exit code 0 on clean verified-legal-ai src."

# ── Test 15: multi-line template literal in verified-legal-ai src is caught ─────
echo ""
echo "── Test 15: 'AtomBeam' in a multi-line template literal in verified-legal-ai src, expect exit 1 ──"

TMP15=$(mktemp -d)
trap "rm -rf '$TMP15'" EXIT
inject_template_literal_violation "$TMP15"

output15=$(run_guard_with_override _BRAND_GUARD_VLA_SRC "$TMP15" 2>&1) && ec15=$? || ec15=$?

[ "$ec15" -ne 1 ] && fail "Expected exit code 1, got $ec15. Guard did not detect template-literal violation in verified-legal-ai src."
echo "$output15" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output."
echo "$output15" | grep -q "AtomBeam"           || fail "Expected 'AtomBeam' in error output."
pass "Guard correctly detected 'AtomBeam' inside a multi-line template literal in verified-legal-ai src."

# ── Test 16: guard passes once template-literal scratch is removed ─────────────
echo ""
echo "── Test 16: after removing the template-literal violation, guard must pass ──────────────"

rm -rf "$TMP15"
mkdir -p "$TMP15"

output16=$(run_guard_with_override _BRAND_GUARD_VLA_SRC "$TMP15" 2>&1) && ec16=$? || ec16=$?

[ "$ec16" -ne 0 ] && fail "Guard failed after template-literal scratch removed (exit $ec16):\n$output16"
pass "Guard correctly returned exit code 0 on clean verified-legal-ai src (post template-literal test)."

echo ""
echo "✅  All brand-guard regression tests passed."

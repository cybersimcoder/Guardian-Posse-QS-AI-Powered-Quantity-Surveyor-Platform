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
    _BRAND_GUARD_GRID_SRC="$empty_dir" \
    _BRAND_GUARD_GQS_SRC="$empty_dir" \
    _BRAND_GUARD_CRM_SRC="$empty_dir" \
    _BRAND_GUARD_VLA_SRC="$empty_dir" \
    _BRAND_GUARD_VLA_COMPONENTS_DIR="$empty_dir" \
    _BRAND_GUARD_KOJIE_TOOLS_SRC="$empty_dir" \
    _BRAND_GUARD_KOJIE_SCOUT_SRC="$empty_dir" \
    _BRAND_GUARD_AGE_SRC="$empty_dir" \
    _BRAND_GUARD_FPE_SRC="$empty_dir" \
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

# inject_block_comment TEMP_DIR [FILENAME]
#   AtomBeam on a non-leading continuation line inside a /* ... */ block
#   comment — must NOT trigger a violation.
inject_block_comment() {
  local dir="$1"
  local fname="${2:-block_comment.tsx}"
  cat > "$dir/$fname" <<'EOF'
/* ── product catalogue ─────────────────────────────────────────
   Rules:
   • No "AtomBeam" — it is Guardian Posse brand
   • No "NeurPac"  — it is Nucleus
   • Nucleus Codec = Guardian Posse Nucleus Encoder / Decoder
──────────────────────────────────────────────────────────────── */
export default function ScratchBlockComment() {
  return <p>No rendered brand copy here</p>;
}
EOF
}

# inject_inline_comment_then_code TEMP_DIR [FILENAME]
#   /* comment */ followed immediately by rendered AtomBeam code on the same
#   line — MUST trigger a violation (guard must not skip the trailing code).
inject_inline_comment_then_code() {
  local dir="$1"
  local fname="${2:-inline_then_code.tsx}"
  cat > "$dir/$fname" <<'EOF'
/* comment */ export default function Bad() { return <p>AtomBeam codec</p>; }
EOF
}

# inject_dual_inline_comments TEMP_DIR [FILENAME]
#   Two inline block comments on one line with rendered AtomBeam between them:
#   /* a */ <p>AtomBeam</p> /* b */
#   MUST trigger a violation — the greedy-match false-negative regression.
inject_dual_inline_comments() {
  local dir="$1"
  local fname="${2:-dual_inline.tsx}"
  cat > "$dir/$fname" <<'EOF'
export default function Bad() { return /* a */ <p>AtomBeam codec</p>; /* b */ }
EOF
}

# ── Test 1: violation in guardianposse-grid src dir ────────────────────────────────
echo ""
echo "── Test 1: inject rendered 'AtomBeam' in guardianposse-grid src, expect exit 1 ───────────────"

TMP1=$(mktemp -d)
trap "rm -rf '$TMP1'" EXIT
inject_violation "$TMP1"

output=$(run_guard_with_override _BRAND_GUARD_GRID_SRC "$TMP1" 2>&1) && ec=$? || ec=$?

[ "$ec" -ne 1 ] && fail "Expected exit code 1, got $ec. Guard did not detect violation."
echo "$output" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output."
echo "$output" | grep -q "AtomBeam"           || fail "Expected 'AtomBeam' in error output."
pass "Guard correctly detected violation in guardianposse-grid src."

# ── Test 2: guard passes once scratch is removed (guardianposse-grid) ──────────────
echo ""
echo "── Test 2: after removing the violation, guard must pass ────────────────────────────────"

rm -rf "$TMP1"
mkdir -p "$TMP1"

output2=$(run_guard_with_override _BRAND_GUARD_GRID_SRC "$TMP1" 2>&1) && ec2=$? || ec2=$?

[ "$ec2" -ne 0 ] && fail "Guard failed after scratch removed (exit $ec2)."
pass "Guard correctly returned exit code 0 on clean guardianposse-grid src."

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

output10=$(run_guard_with_override _BRAND_GUARD_GRID_SRC "$TMP10" 2>&1) && ec10=$? || ec10=$?

[ "$ec10" -ne 0 ] && fail "Guard failed even though exemption annotation was present (exit $ec10)."
pass "Guard correctly ignored the exempted line."

# ── Test 11: violation inside a JSX attribute value is also caught ─────────────
echo ""
echo "── Test 11: 'AtomBeam' in a JSX attribute value, expect exit 1 ─────────────────────────"

TMP11=$(mktemp -d)
trap "rm -rf '$TMP11'" EXIT
inject_attr_violation "$TMP11"

output11=$(run_guard_with_override _BRAND_GUARD_GRID_SRC "$TMP11" 2>&1) && ec11=$? || ec11=$?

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

output12=$(run_guard_with_override _BRAND_GUARD_GRID_SRC "$TMP12" 2>&1) && ec12=$? || ec12=$?

[ "$ec12" -ne 1 ] && fail "Expected exit code 1 for bullet-in-template violation, got $ec12. Guard did not detect it."
grep -qF "BRAND GUARD FAILED" <<< "$output12" || fail "Expected 'BRAND GUARD FAILED' for bullet-template violation. Output: $output12"
pass "Guard correctly caught 'AtomBeam' on a bullet-prefixed line inside a template literal."

# ── Test 13: violation inside verified-legal-ai src/components is caught ───────
# Confirms the fully-recursive VLA scan reaches the components/ subdirectory.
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

TMP_15=$(mktemp -d)
trap "rm -rf '$TMP_15'" EXIT
inject_template_literal_violation "$TMP_15"

output15=$(run_guard_with_override _BRAND_GUARD_VLA_SRC "$TMP_15" 2>&1) && ec15=$? || ec15=$?

[ "$ec15" -ne 1 ] && fail "Expected exit code 1, got $ec15. Guard did not detect template-literal violation in verified-legal-ai src."
echo "$output15" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output."
echo "$output15" | grep -q "AtomBeam"           || fail "Expected 'AtomBeam' in error output."
pass "Guard correctly detected 'AtomBeam' inside a multi-line template literal in verified-legal-ai src."

# ── Test 16: guard passes once template-literal scratch is removed ─────────────
echo ""
echo "── Test 16: after removing the template-literal violation, guard must pass ──────────────"

rm -rf "$TMP_15"
mkdir -p "$TMP_15"

output16=$(run_guard_with_override _BRAND_GUARD_VLA_SRC "$TMP_15" 2>&1) && ec16=$? || ec16=$?

[ "$ec16" -ne 0 ] && fail "Guard failed after template-literal scratch removed (exit $ec16):\n$output16"
pass "Guard correctly returned exit code 0 on clean verified-legal-ai src (post template-literal test)."

# ── Test 17: block comment continuation lines must NOT trigger a failure ───────
echo ""
echo "── Test 17: 'AtomBeam' on a continuation line inside /* … */ — expect exit 0 ────────────"

TMP17=$(mktemp -d)
trap "rm -rf '$TMP17'" EXIT
inject_block_comment "$TMP17"

output17=$(run_guard_with_override _BRAND_GUARD_GRID_SRC "$TMP17" 2>&1) && ec17=$? || ec17=$?

[ "$ec17" -ne 0 ] && fail "Guard failed on a block-comment continuation line (exit $ec17):\n$output17"
pass "Guard correctly ignored 'AtomBeam' inside a /* … */ block comment continuation line."

# ── Test 18: rendered code after */ on the same closing line IS caught ─────────
echo ""
echo "── Test 18: 'AtomBeam' in code after */ on the same line — expect exit 1 ─────────────────"

TMP18=$(mktemp -d)
trap "rm -rf '$TMP18'" EXIT
inject_inline_comment_then_code "$TMP18"

output18=$(run_guard_with_override _BRAND_GUARD_GRID_SRC "$TMP18" 2>&1) && ec18=$? || ec18=$?

[ "$ec18" -ne 1 ] && fail "Expected exit code 1, got $ec18. Guard missed rendered code after */ on the same line."
echo "$output18" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output."
pass "Guard correctly caught 'AtomBeam' in rendered code appearing after */ on the same line."

# ── Test 19: two inline block comments with rendered AtomBeam between them ────
echo ""
echo "── Test 19: 'AtomBeam' between /* a */ and /* b */ on one line — expect exit 1 ───────────"

TMP19=$(mktemp -d)
trap "rm -rf '$TMP19'" EXIT
inject_dual_inline_comments "$TMP19"

output19=$(run_guard_with_override _BRAND_GUARD_GRID_SRC "$TMP19" 2>&1) && ec19=$? || ec19=$?

[ "$ec19" -ne 1 ] && fail "Expected exit code 1, got $ec19. Guard missed AtomBeam between two inline block comments (greedy-match regression)."
echo "$output19" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output."
pass "Guard correctly caught 'AtomBeam' between two inline block comments on one line."

# ── Helper: inject_object_string_violation ─────────────────────────────────────
# inject_object_string_violation TEMP_DIR [FILENAME]
#   Writes a synthetic .tsx file with 'AtomBeam' inside a plain JS object
#   string property — e.g. const meta = { provider: "AtomBeam" };
#   This is a rendered surface (feeds UI labels) but is neither a JSX text node,
#   a JSX attribute, nor a template literal.
inject_object_string_violation() {
  local dir="$1"
  local fname="${2:-object_string_violation.tsx}"
  cat > "$dir/$fname" <<'EOF'
// Synthetic scratch file — brand-guard object-string-property regression test
const meta = { provider: "AtomBeam", version: "1.0" };
export default function ScratchObjectString() {
  return <p>{meta.provider}</p>;
}
EOF
}

# ── Test 20: 'AtomBeam' inside a JS object string property is caught ───────────
echo ""
echo "── Test 20: 'AtomBeam' in a JS object string property in verified-legal-ai src, expect exit 1 ──"

TMP20=$(mktemp -d)
trap "rm -rf '$TMP20'" EXIT
inject_object_string_violation "$TMP20"

output20=$(run_guard_with_override _BRAND_GUARD_VLA_SRC "$TMP20" 2>&1) && ec20=$? || ec20=$?

[ "$ec20" -ne 1 ] && fail "Expected exit code 1, got $ec20. Guard did not detect object-string-property violation."
echo "$output20" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output."
echo "$output20" | grep -q "AtomBeam"           || fail "Expected 'AtomBeam' in error output."
pass "Guard correctly detected 'AtomBeam' inside a JS object string property."

# ── Test 21: guard passes once object-string-property scratch is removed ────────
echo ""
echo "── Test 21: after removing the object-string-property violation, guard must pass ──────────"

rm -rf "$TMP20"
mkdir -p "$TMP20"

output21=$(run_guard_with_override _BRAND_GUARD_VLA_SRC "$TMP20" 2>&1) && ec21=$? || ec21=$?

[ "$ec21" -ne 0 ] && fail "Guard failed after object-string-property scratch removed (exit $ec21):\n$output21"
pass "Guard correctly returned exit code 0 on clean verified-legal-ai src (post object-string-property test)."

# ── Test 22: multi-line template literal in verified-legal-ai components dir ───
# Exercises _BRAND_GUARD_VLA_COMPONENTS_DIR specifically so a violation buried
# inside a shared component (e.g. <LegalBadge> building its label from a
# template literal) is confirmed to be caught.
echo ""
echo "── Test 22: 'AtomBeam' in a multi-line template literal via _BRAND_GUARD_VLA_COMPONENTS_DIR, expect exit 1 ──"

TMP22=$(mktemp -d)
trap "rm -rf '$TMP22'" EXIT
inject_template_literal_violation "$TMP22" "__brand_guard_component_test__.tsx"

output22=$(run_guard_with_override _BRAND_GUARD_VLA_COMPONENTS_DIR "$TMP22" 2>&1) && ec22=$? || ec22=$?

[ "$ec22" -ne 1 ] && fail "Expected exit code 1, got $ec22. Guard did not detect template-literal violation in verified-legal-ai components dir."
echo "$output22" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output."
echo "$output22" | grep -q "AtomBeam"           || fail "Expected 'AtomBeam' in error output."
pass "Guard correctly detected 'AtomBeam' inside a multi-line template literal via _BRAND_GUARD_VLA_COMPONENTS_DIR."

# ── Test 23: guard passes once the components-dir scratch file is removed ──────
echo ""
echo "── Test 23: after removing the component violation, guard must pass ─────────────────────"

rm -rf "$TMP22"
mkdir -p "$TMP22"

output23=$(run_guard_with_override _BRAND_GUARD_VLA_COMPONENTS_DIR "$TMP22" 2>&1) && ec23=$? || ec23=$?

[ "$ec23" -ne 0 ] && fail "Guard failed after verified-legal-ai components scratch removed (exit $ec23)."
pass "Guard correctly returned exit code 0 on clean verified-legal-ai components dir."

# ── Helper: inject_css_in_js_violation ────────────────────────────────────────
# inject_css_in_js_violation TEMP_DIR [FILENAME]
#   Writes a synthetic .tsx file with 'AtomBeam' inside a CSS-in-JS style
#   object string value — e.g. const styles = { badge: { content: '"AtomBeam"' } }.
#   This is a rendered surface (feeds the DOM via style props) but is neither a
#   JSX text node, a JSX attribute, nor a standalone template literal.
inject_css_in_js_violation() {
  local dir="$1"
  local fname="${2:-css_in_js_violation.tsx}"
  cat > "$dir/$fname" <<'EOF'
// Synthetic scratch file — brand-guard CSS-in-JS style object regression test
const styles = {
  badge: {
    content: '"AtomBeam"',
    fontFamily: 'sans-serif',
  },
};
export default function ScratchCssInJs() {
  return <div style={styles.badge} />;
}
EOF
}

# ── Test 24: 'AtomBeam' inside a CSS-in-JS style object string value ──────────
echo ""
echo "── Test 24: 'AtomBeam' in a CSS-in-JS style object string value, expect exit 1 ─────────────"

TMP24=$(mktemp -d)
trap "rm -rf '$TMP24'" EXIT
inject_css_in_js_violation "$TMP24"

output24=$(run_guard_with_override _BRAND_GUARD_GRID_SRC "$TMP24" 2>&1) && ec24=$? || ec24=$?

[ "$ec24" -ne 1 ] && fail "Expected exit code 1, got $ec24. Guard did not detect CSS-in-JS style object string violation."
echo "$output24" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output."
echo "$output24" | grep -q "AtomBeam"           || fail "Expected 'AtomBeam' in error output."
pass "Guard correctly detected 'AtomBeam' inside a CSS-in-JS style object string value."

# ── Test 25: guard passes once CSS-in-JS scratch is removed ───────────────────
echo ""
echo "── Test 25: after removing the CSS-in-JS violation, guard must pass ─────────────────────────"

rm -rf "$TMP24"
mkdir -p "$TMP24"

output25=$(run_guard_with_override _BRAND_GUARD_GRID_SRC "$TMP24" 2>&1) && ec25=$? || ec25=$?

[ "$ec25" -ne 0 ] && fail "Guard failed after CSS-in-JS scratch removed (exit $ec25):\n$output25"
pass "Guard correctly returned exit code 0 on clean guardianposse-grid src (post CSS-in-JS test)."


# ── Test 26: violation in kojie-tools src dir ─────────────────────────────────
echo ""
echo "── Test 26: inject rendered 'AtomBeam' in kojie-tools src, expect exit 1 ─────────────────"

TMP26=$(mktemp -d)
trap "rm -rf '$TMP26'" EXIT
inject_violation "$TMP26" "App.tsx"

output26=$(run_guard_with_override _BRAND_GUARD_KOJIE_TOOLS_SRC "$TMP26" 2>&1) && ec26=$? || ec26=$?

[ "$ec26" -ne 1 ] && fail "Expected exit code 1, got $ec26. Guard did not detect violation in kojie-tools src."
echo "$output26" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output."
echo "$output26" | grep -q "AtomBeam"           || fail "Expected 'AtomBeam' in error output."
pass "Guard correctly detected violation in kojie-tools src."

# ── Test 27: guard passes once kojie-tools scratch is removed ─────────────────
echo ""
echo "── Test 27: after removing the violation, guard must pass ───────────────────────────────"

rm -rf "$TMP26"
mkdir -p "$TMP26"

output27=$(run_guard_with_override _BRAND_GUARD_KOJIE_TOOLS_SRC "$TMP26" 2>&1) && ec27=$? || ec27=$?

[ "$ec27" -ne 0 ] && fail "Guard failed after kojie-tools scratch removed (exit $ec27)."
pass "Guard correctly returned exit code 0 on clean kojie-tools src."

# ── Test 28: violation in kojie-talent-scout src dir ─────────────────────────
echo ""
echo "── Test 28: inject rendered 'AtomBeam' in kojie-talent-scout src, expect exit 1 ──────────"

TMP28=$(mktemp -d)
trap "rm -rf '$TMP28'" EXIT
mkdir -p "$TMP28/components"
inject_violation "$TMP28/components" "Scout.tsx"

output28=$(run_guard_with_override _BRAND_GUARD_KOJIE_SCOUT_SRC "$TMP28" 2>&1) && ec28=$? || ec28=$?

[ "$ec28" -ne 1 ] && fail "Expected exit code 1, got $ec28. Guard did not detect violation in kojie-talent-scout src."
echo "$output28" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output."
echo "$output28" | grep -q "AtomBeam"           || fail "Expected 'AtomBeam' in error output."
pass "Guard correctly detected violation in kojie-talent-scout src."

# ── Test 29: guard passes once kojie-talent-scout scratch is removed ──────────
echo ""
echo "── Test 29: after removing the violation, guard must pass ───────────────────────────────"

rm -rf "$TMP28"
mkdir -p "$TMP28"

output29=$(run_guard_with_override _BRAND_GUARD_KOJIE_SCOUT_SRC "$TMP28" 2>&1) && ec29=$? || ec29=$?

[ "$ec29" -ne 0 ] && fail "Guard failed after kojie-talent-scout scratch removed (exit $ec29)."
pass "Guard correctly returned exit code 0 on clean kojie-talent-scout src."

# ── Test 30: violation in a top-level GQS src file (no subdir) ────────────────
# Sidebar data files (lib/, data/) sit directly under src/ — not inside pages/
# or routes/.  This test confirms the guard's recursive scan reaches a file
# placed at the immediate root of the GQS src tree.
echo ""
echo "── Test 30: inject 'AtomBeam' into a top-level GQS src file (e.g. sidebar.ts), expect exit 1 ──"

TMP30=$(mktemp -d)
trap "rm -rf '$TMP30'" EXIT
inject_violation "$TMP30" "sidebar.ts"

output30=$(run_guard_with_override _BRAND_GUARD_GQS_SRC "$TMP30" 2>&1) && ec30=$? || ec30=$?

[ "$ec30" -ne 1 ] && fail "Expected exit code 1, got $ec30. Guard did not detect violation in top-level GQS src file."
echo "$output30" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output."
echo "$output30" | grep -q "AtomBeam"           || fail "Expected 'AtomBeam' in error output."
pass "Guard correctly detected 'AtomBeam' injected at the top level of the GQS src tree."

# ── Test 31: guard passes once the top-level GQS violation is removed ─────────
echo ""
echo "── Test 31: after removing the top-level GQS violation, guard must pass ───────────────────"

rm -rf "$TMP30"
mkdir -p "$TMP30"

output31=$(run_guard_with_override _BRAND_GUARD_GQS_SRC "$TMP30" 2>&1) && ec31=$? || ec31=$?

[ "$ec31" -ne 0 ] && fail "Guard failed after top-level GQS scratch removed (exit $ec31)."
pass "Guard correctly returned exit code 0 on clean GQS src (post top-level file test)."

# ── Test 32: missing VLA_COMPONENTS_DIR emits a warning but does NOT fail ───────
# When _BRAND_GUARD_VLA_COMPONENTS_DIR points at a path that does not exist the
# guard must emit a warning line to stderr and still exit 0 (no violation found).
echo ""
echo "── Test 32: nonexistent _BRAND_GUARD_VLA_COMPONENTS_DIR — expect warning on stderr, exit 0 ─"

NONEXISTENT_DIR="/tmp/__brand_guard_nonexistent_$(date +%s)__"

# Capture stdout and stderr separately so we can check the warning independently.
TMP32_OUT=$(mktemp)
TMP32_ERR=$(mktemp)
trap "rm -f '$TMP32_OUT' '$TMP32_ERR'" EXIT

env \
  _BRAND_GUARD_GRID_SRC="$(mktemp -d)" \
  _BRAND_GUARD_GQS_SRC="$(mktemp -d)" \
  _BRAND_GUARD_CRM_SRC="$(mktemp -d)" \
  _BRAND_GUARD_VLA_SRC="$(mktemp -d)" \
  _BRAND_GUARD_VLA_COMPONENTS_DIR="$NONEXISTENT_DIR" \
  bash "$GUARD" >"$TMP32_OUT" 2>"$TMP32_ERR" && ec32=$? || ec32=$?

[ "$ec32" -ne 0 ] && fail "Guard exited $ec32 for a missing directory — expected exit 0 (warn-only)."
grep -q "brand-guard warning" "$TMP32_ERR" || fail "Expected a 'brand-guard warning' line on stderr for the missing directory."
grep -q "$NONEXISTENT_DIR" "$TMP32_ERR"    || fail "Warning line should include the missing directory path."
pass "Guard correctly emitted a warning for the nonexistent _BRAND_GUARD_VLA_COMPONENTS_DIR and exited 0."

# ── Test 33: violation in ai-governance-evidence src dir ──────────────────────
echo ""
echo "── Test 33: inject rendered 'AtomBeam' in ai-governance-evidence src, expect exit 1 ───────"

TMP33=$(mktemp -d)
trap "rm -rf '$TMP33'" EXIT
inject_violation "$TMP33" "App.tsx"

output33=$(run_guard_with_override _BRAND_GUARD_AGE_SRC "$TMP33" 2>&1) && ec33=$? || ec33=$?

[ "$ec33" -ne 1 ] && fail "Expected exit code 1, got $ec33. Guard did not detect violation in ai-governance-evidence."
echo "$output33" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output."
echo "$output33" | grep -q "AtomBeam"           || fail "Expected 'AtomBeam' in error output."
pass "Guard correctly detected violation in ai-governance-evidence src."

# ── Test 34: guard passes once ai-governance-evidence scratch is removed ───────
echo ""
echo "── Test 34: after removing the violation, guard must pass ───────────────────────────────"

rm -rf "$TMP33"
mkdir -p "$TMP33"

output34=$(run_guard_with_override _BRAND_GUARD_AGE_SRC "$TMP33" 2>&1) && ec34=$? || ec34=$?

[ "$ec34" -ne 0 ] && fail "Guard failed after ai-governance-evidence scratch removed (exit $ec34)."
pass "Guard correctly returned exit code 0 on clean ai-governance-evidence src."

# ── Test 35: violation buried in a nested subdirectory of the components dir ───
# Simulates the barrel-file pattern: an index.ts re-exports a component whose
# implementation lives in components/badges/LegalBadge.tsx.  The guard scans
# recursively via find, so the violation in the implementation file must be
# caught even though the barrel itself contains no "AtomBeam" text.
echo ""
echo "── Test 35: 'AtomBeam' in components/badges/LegalBadge.tsx (nested subdir) via _BRAND_GUARD_VLA_COMPONENTS_DIR, expect exit 1 ──"

TMP35=$(mktemp -d)
trap "rm -rf '$TMP35'" EXIT

# Create a barrel index that re-exports cleanly
mkdir -p "$TMP35/badges"
cat > "$TMP35/index.ts" <<'EOF'
// Barrel re-export — no brand copy here
export { LegalBadge } from './badges/LegalBadge';
EOF

# The implementation file carries the violation
cat > "$TMP35/badges/LegalBadge.tsx" <<'EOF'
// Synthetic scratch file — barrel re-export brand-guard regression test
export function LegalBadge() {
  return <span>Verified by AtomBeam</span>;
}
EOF

output35=$(run_guard_with_override _BRAND_GUARD_VLA_COMPONENTS_DIR "$TMP35" 2>&1) && ec35=$? || ec35=$?

[ "$ec35" -ne 1 ] && fail "Expected exit code 1, got $ec35. Guard did not detect violation in nested components/badges/ subdir."
echo "$output35" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output for barrel-subdir test."
echo "$output35" | grep -q "AtomBeam"           || fail "Expected 'AtomBeam' in error output for barrel-subdir test."
pass "Guard correctly detected 'AtomBeam' in a nested components/badges/ subdir (barrel re-export pattern)."

# ── Test 36: guard passes once the nested subdir violation is removed ───────────
echo ""
echo "── Test 36: after removing the nested subdir violation, guard must pass ──────────────────"

rm -rf "$TMP35"
mkdir -p "$TMP35"

output36=$(run_guard_with_override _BRAND_GUARD_VLA_COMPONENTS_DIR "$TMP35" 2>&1) && ec36=$? || ec36=$?

[ "$ec36" -ne 0 ] && fail "Guard failed after nested components/badges/ scratch removed (exit $ec36)."
pass "Guard correctly returned exit code 0 on clean verified-legal-ai components dir (post barrel-subdir test)."

# ── Test 37: violation buried two levels deep in kojie-tools ─────────────────
# Confirms the fully-recursive scan reaches a file placed at depth 2 inside the
# kojie-tools src tree (e.g. src/pages/nuclear/SomePanel.tsx).  Tests 26–27
# already cover the top level and one level deep (the src root and components/);
# this test exercises an additional nesting layer to close the gap.
echo ""
echo "── Test 37: inject 'AtomBeam' in kojie-tools src/pages/nuclear (two levels deep), expect exit 1 ──"

TMP37=$(mktemp -d)
trap "rm -rf '$TMP37'" EXIT
mkdir -p "$TMP37/pages/nuclear"
inject_violation "$TMP37/pages/nuclear" "SomePanel.tsx"

output37=$(run_guard_with_override _BRAND_GUARD_KOJIE_TOOLS_SRC "$TMP37" 2>&1) && ec37=$? || ec37=$?

[ "$ec37" -ne 1 ] && fail "Expected exit code 1, got $ec37. Guard did not detect violation buried two levels deep in kojie-tools."
echo "$output37" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output."
echo "$output37" | grep -q "AtomBeam"           || fail "Expected 'AtomBeam' in error output."
pass "Guard correctly detected 'AtomBeam' buried two levels deep in kojie-tools (src/pages/nuclear/SomePanel.tsx)."

# ── Test 38: guard passes once the two-levels-deep violation is removed ────────
echo ""
echo "── Test 38: after removing the two-levels-deep kojie-tools violation, guard must pass ──────"

rm -rf "$TMP37"
mkdir -p "$TMP37"

output38=$(run_guard_with_override _BRAND_GUARD_KOJIE_TOOLS_SRC "$TMP37" 2>&1) && ec38=$? || ec38=$?

[ "$ec38" -ne 0 ] && fail "Guard failed after two-levels-deep kojie-tools scratch removed (exit $ec38)."
pass "Guard correctly returned exit code 0 on clean kojie-tools src (post two-levels-deep test)."

# ── Helper: inject_styled_components_violation ────────────────────────────────
# inject_styled_components_violation TEMP_DIR [FILENAME]
#   Writes a synthetic .tsx file with 'AtomBeam' inside a styled-components
#   tagged template literal, e.g.:
#     const Box = styled.div`content: "AtomBeam";`
#   This is a rendered CSS surface; the guard's awk scanner must catch it
#   because the word appears on a non-comment body line.
inject_styled_components_violation() {
  local dir="$1"
  local fname="${2:-styled_components_violation.tsx}"
  cat > "$dir/$fname" <<'EOF'
// Synthetic scratch file — brand-guard styled-components regression test
import styled from 'styled-components';

const Box = styled.div`
  &::before {
    content: "AtomBeam";
  }
`;

const Badge = styled.span`color: red; /* label: AtomBeam */`;

export default function ScratchStyledComponents() {
  return <Box><Badge>demo</Badge></Box>;
}
EOF
}

# ── Test 39: 'AtomBeam' inside a styled-components tagged template literal ────
echo ""
echo "── Test 39: 'AtomBeam' inside a styled-components tagged template literal, expect exit 1 ──"

TMP39=$(mktemp -d)
trap "rm -rf '$TMP39'" EXIT
inject_styled_components_violation "$TMP39"

output39=$(run_guard_with_override _BRAND_GUARD_GRID_SRC "$TMP39" 2>&1) && ec39=$? || ec39=$?

[ "$ec39" -ne 1 ] && fail "Expected exit code 1, got $ec39. Guard did not detect styled-components tagged template literal violation."
echo "$output39" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output."
echo "$output39" | grep -q "AtomBeam"           || fail "Expected 'AtomBeam' in error output."
pass "Guard correctly detected 'AtomBeam' inside a styled-components tagged template literal."

# ── Test 40: guard passes once styled-components scratch is removed ────────────
echo ""
echo "── Test 40: after removing the styled-components violation, guard must pass ───────────────"

rm -rf "$TMP39"
mkdir -p "$TMP39"

output40=$(run_guard_with_override _BRAND_GUARD_GRID_SRC "$TMP39" 2>&1) && ec40=$? || ec40=$?

[ "$ec40" -ne 0 ] && fail "Guard failed after styled-components scratch removed (exit $ec40):\n$output40"
pass "Guard correctly returned exit code 0 on clean guardianposse-grid src (post styled-components test)."

# ── Test 41: violation buried in a kojie-talent-scout subdirectory ─────────────
# Tests 28–29 inject into the top-level of the kojie-talent-scout temp tree via
# a components/ path.  This test goes one level deeper — a pages/ subdirectory —
# to confirm the recursive find flag is correct and catches nested violations
# (mirrors the guardian-qs tests 3–4).
echo ""
echo "── Test 41: inject 'AtomBeam' into kojie-talent-scout src/pages/, expect exit 1 ──────────"

TMP41=$(mktemp -d)
trap "rm -rf '$TMP41'" EXIT
mkdir -p "$TMP41/pages"
inject_violation "$TMP41/pages" "CandidateCard.tsx"

output41=$(run_guard_with_override _BRAND_GUARD_KOJIE_SCOUT_SRC "$TMP41" 2>&1) && ec41=$? || ec41=$?

[ "$ec41" -ne 1 ] && fail "Expected exit code 1, got $ec41. Guard did not detect violation in kojie-talent-scout src/pages/."
echo "$output41" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output."
echo "$output41" | grep -q "AtomBeam"           || fail "Expected 'AtomBeam' in error output."
pass "Guard correctly detected violation in kojie-talent-scout src/pages/ (nested subdirectory)."

# ── Test 42: guard passes once the kojie-talent-scout pages/ scratch is removed ─
echo ""
echo "── Test 42: after removing the pages/ violation, guard must pass ───────────────────────"

rm -rf "$TMP41"
mkdir -p "$TMP41"

output42=$(run_guard_with_override _BRAND_GUARD_KOJIE_SCOUT_SRC "$TMP41" 2>&1) && ec42=$? || ec42=$?

[ "$ec42" -ne 0 ] && fail "Guard failed after kojie-talent-scout pages/ scratch removed (exit $ec42)."
pass "Guard correctly returned exit code 0 on clean kojie-talent-scout src (post pages/ subdir test)."

# ── Test 43: violation buried in a nested subdirectory of ai-governance-evidence ─
# Tests 33–34 place the violation at the top level of the AGE temp dir.  This test
# injects it one level deeper (e.g. src/components/EvidenceCard.tsx) to confirm that
# a future scope-narrowing of the find command cannot silently miss nested paths.
echo ""
echo "── Test 43: inject 'AtomBeam' in ai-governance-evidence src/components (nested subdir), expect exit 1 ──"

TMP43=$(mktemp -d)
trap "rm -rf '$TMP43'" EXIT
mkdir -p "$TMP43/components"
inject_violation "$TMP43/components" "EvidenceCard.tsx"

output43=$(run_guard_with_override _BRAND_GUARD_AGE_SRC "$TMP43" 2>&1) && ec43=$? || ec43=$?

[ "$ec43" -ne 1 ] && fail "Expected exit code 1, got $ec43. Guard did not detect violation nested in ai-governance-evidence/components."
echo "$output43" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output."
echo "$output43" | grep -q "AtomBeam"           || fail "Expected 'AtomBeam' in error output."
pass "Guard correctly detected 'AtomBeam' nested in ai-governance-evidence src/components/EvidenceCard.tsx."

# ── Test 44: guard passes once the nested AGE violation is removed ────────────
echo ""
echo "── Test 44: after removing the nested ai-governance-evidence violation, guard must pass ──────"

rm -rf "$TMP43"
mkdir -p "$TMP43"

output44=$(run_guard_with_override _BRAND_GUARD_AGE_SRC "$TMP43" 2>&1) && ec44=$? || ec44=$?

[ "$ec44" -ne 0 ] && fail "Guard failed after nested ai-governance-evidence scratch removed (exit $ec44)."
pass "Guard correctly returned exit code 0 on clean ai-governance-evidence src (post nested-subdir test)."

# ── Test 45: violation in a kojie-tools nested subdirectory (src/components/) ──
# Tests 26–27 cover the top-level src root; tests 37–38 cover two levels deep
# (src/pages/nuclear/).  This test fills the one-level gap — a file placed
# directly inside src/components/ — making kojie-tools subdirectory coverage
# symmetric with the kojie-talent-scout tests 41–42 (src/pages/).
echo ""
echo "── Test 45: inject 'AtomBeam' into kojie-tools src/components/, expect exit 1 ──────────────"

TMP45=$(mktemp -d)
trap "rm -rf '$TMP45'" EXIT
mkdir -p "$TMP45/components"
inject_violation "$TMP45/components" "ToolCard.tsx"

output45=$(run_guard_with_override _BRAND_GUARD_KOJIE_TOOLS_SRC "$TMP45" 2>&1) && ec45=$? || ec45=$?

[ "$ec45" -ne 1 ] && fail "Expected exit code 1, got $ec45. Guard did not detect violation in kojie-tools src/components/."
echo "$output45" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output."
echo "$output45" | grep -q "AtomBeam"           || fail "Expected 'AtomBeam' in error output."
pass "Guard correctly detected violation in kojie-tools src/components/ (nested subdirectory)."

# ── Test 46: guard passes once the kojie-tools components/ scratch is removed ──
echo ""
echo "── Test 46: after removing the components/ violation, guard must pass ───────────────────────"

rm -rf "$TMP45"
mkdir -p "$TMP45"

output46=$(run_guard_with_override _BRAND_GUARD_KOJIE_TOOLS_SRC "$TMP45" 2>&1) && ec46=$? || ec46=$?

[ "$ec46" -ne 0 ] && fail "Guard failed after kojie-tools components/ scratch removed (exit $ec46)."
pass "Guard correctly returned exit code 0 on clean kojie-tools src (post components/ subdir test)."

# ═══════════════════════════════════════════════════════════════════════════════
# Sovereign Composer™ guard tests (Tests 47–52)
# These tests verify that check-atombeam-brand.sh catches the string
# "Sovereign Composer™" (with Unicode ™ U+2122) in rendered non-comment
# content, while correctly ignoring it inside comments or without the ™ symbol.
# ═══════════════════════════════════════════════════════════════════════════════

# Helper: inject_sco_tm_violation TEMP_DIR [FILENAME]
#   Writes a .tsx file with "Sovereign Composer™" in rendered JSX text.
inject_sco_tm_violation() {
  local dir="$1"
  local fname="${2:-sco_tm_violation.tsx}"
  printf '%s\n' \
    '// Synthetic scratch file — SCO-TM brand-guard regression test' \
    'export default function ScratchScoTm() {' \
    '  return <p>Powered by Sovereign Composer™</p>;' \
    '}' \
    > "$dir/$fname"
}

# Helper: inject_sco_tm_exemption TEMP_DIR [FILENAME]
inject_sco_tm_exemption() {
  local dir="$1"
  local fname="${2:-sco_tm_exemption.tsx}"
  printf '%s\n' \
    '// Synthetic scratch file — SCO-TM exemption test' \
    'export default function ScratchScoTmExempt() {' \
    '  return <p>Sovereign Composer™</p>; /* sovereign-composer-tm-ok */' \
    '}' \
    > "$dir/$fname"
}

# Helper: inject_sco_no_tm TEMP_DIR [FILENAME]
#   "Sovereign Composer" WITHOUT ™ — must NOT trigger.
inject_sco_no_tm() {
  local dir="$1"
  local fname="${2:-sco_no_tm.tsx}"
  printf '%s\n' \
    '// Synthetic scratch file — SCO without TM mark, must not trigger' \
    'export default function ScratchScoNoTm() {' \
    '  return <p>Built on Sovereign Composer orchestration</p>;' \
    '}' \
    > "$dir/$fname"
}

# Helper: inject_sco_tm_in_comment TEMP_DIR [FILENAME]
#   "Sovereign Composer™" inside a // comment — must NOT trigger.
inject_sco_tm_in_comment() {
  local dir="$1"
  local fname="${2:-sco_tm_comment.tsx}"
  printf '%s\n' \
    '// Sovereign Composer™ — intentional non-TM note' \
    'export default function ScratchScoTmComment() {' \
    '  return <p>No trademark in rendered content</p>;' \
    '}' \
    > "$dir/$fname"
}

# Helper: inject_sco_tm_in_block_comment TEMP_DIR [FILENAME]
#   "Sovereign Composer™" inside /* */ block comment — must NOT trigger.
inject_sco_tm_in_block_comment() {
  local dir="$1"
  local fname="${2:-sco_tm_block_comment.tsx}"
  printf '%s\n' \
    '/* FAM-SCO Sovereign Composer™ process authority */' \
    'export default function ScratchScoTmBlock() {' \
    '  return <p>No trademark in rendered content</p>;' \
    '}' \
    > "$dir/$fname"
}

# ── Test 47: "Sovereign Composer™" in guardian-qs src/pages, expect exit 1 ────
echo ""
echo "── Test 47: inject 'Sovereign Composer™' in guardian-qs src/pages, expect exit 1 ─────────"

TMP47=$(mktemp -d)
trap "rm -rf '$TMP47'" EXIT
mkdir -p "$TMP47/pages"
inject_sco_tm_violation "$TMP47/pages"

output47=$(run_guard_with_override _BRAND_GUARD_GQS_SRC "$TMP47" 2>&1) && ec47=$? || ec47=$?

[ "$ec47" -ne 1 ] && fail "Expected exit code 1, got $ec47. Guard did not detect Sovereign Composer™ violation in guardian-qs."
echo "$output47" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output for SCO-TM test."
echo "$output47" | grep -q "Sovereign Composer" || fail "Expected 'Sovereign Composer' in error output."
pass "Guard correctly detected 'Sovereign Composer™' violation in guardian-qs src/pages."

# ── Test 48: guard passes once the SCO-TM scratch is removed ──────────────────
echo ""
echo "── Test 48: after removing the 'Sovereign Composer™' violation, guard must pass ───────────"

rm -rf "$TMP47"
mkdir -p "$TMP47"

output48=$(run_guard_with_override _BRAND_GUARD_GQS_SRC "$TMP47" 2>&1) && ec48=$? || ec48=$?

[ "$ec48" -ne 0 ] && fail "Guard failed after SCO-TM scratch removed (exit $ec48)."
pass "Guard correctly returned exit code 0 after removing SCO-TM violation from guardian-qs."

# ── Test 49: exemption annotation suppresses the SCO-TM violation ─────────────
echo ""
echo "── Test 49: exempted 'Sovereign Composer™' line must NOT trigger a failure ───────────────"

TMP49=$(mktemp -d)
trap "rm -rf '$TMP49'" EXIT
inject_sco_tm_exemption "$TMP49"

output49=$(run_guard_with_override _BRAND_GUARD_GQS_SRC "$TMP49" 2>&1) && ec49=$? || ec49=$?

[ "$ec49" -ne 0 ] && fail "Guard failed even though sovereign-composer-tm-ok exemption annotation was present (exit $ec49)."
pass "Guard correctly ignored 'Sovereign Composer™' with sovereign-composer-tm-ok annotation."

# ── Test 50: "Sovereign Composer" without ™ must NOT trigger ──────────────────
echo ""
echo "── Test 50: 'Sovereign Composer' without ™ must NOT trigger a failure ────────────────────"

TMP50=$(mktemp -d)
trap "rm -rf '$TMP50'" EXIT
inject_sco_no_tm "$TMP50"

output50=$(run_guard_with_override _BRAND_GUARD_GQS_SRC "$TMP50" 2>&1) && ec50=$? || ec50=$?

[ "$ec50" -ne 0 ] && fail "Guard failed on 'Sovereign Composer' without ™ (exit $ec50). Only ™ variant should be blocked."
pass "Guard correctly allowed 'Sovereign Composer' without ™ symbol."

# ── Test 51: "Sovereign Composer™" in a // comment must NOT trigger ───────────
echo ""
echo "── Test 51: 'Sovereign Composer™' inside a // comment — expect exit 0 ─────────────────────"

TMP51=$(mktemp -d)
trap "rm -rf '$TMP51'" EXIT
inject_sco_tm_in_comment "$TMP51"

output51=$(run_guard_with_override _BRAND_GUARD_GRID_SRC "$TMP51" 2>&1) && ec51=$? || ec51=$?

[ "$ec51" -ne 0 ] && fail "Guard failed on 'Sovereign Composer™' inside a // comment (exit $ec51)."
pass "Guard correctly ignored 'Sovereign Composer™' inside a // comment line."

# ── Test 52: "Sovereign Composer™" in a /* */ block comment must NOT trigger ──
echo ""
echo "── Test 52: 'Sovereign Composer™' inside /* */ block comment — expect exit 0 ─────────────"

TMP52=$(mktemp -d)
trap "rm -rf '$TMP52'" EXIT
inject_sco_tm_in_block_comment "$TMP52"

output52=$(run_guard_with_override _BRAND_GUARD_GRID_SRC "$TMP52" 2>&1) && ec52=$? || ec52=$?

[ "$ec52" -ne 0 ] && fail "Guard failed on 'Sovereign Composer™' inside a /* */ block comment (exit $ec52)."
pass "Guard correctly ignored 'Sovereign Composer™' inside a /* */ block comment."

# ── Helper: inject_neurpac_violation ─────────────────────────────────────────
# inject_neurpac_violation TEMP_DIR [FILENAME]
#   Writes a synthetic .tsx file with a rendered "NeurPac" brand label.
inject_neurpac_violation() {
  local dir="$1"
  local fname="${2:-neurpac_violation.tsx}"
  cat > "$dir/$fname" <<'EOF'
// Synthetic scratch file — neurpac brand-guard regression test
export default function ScratchPartnerBrand() {
  return <p>Powered by NeurPac codec technology</p>;
}
EOF
}

# inject_neurpac_exemption TEMP_DIR [FILENAME]
inject_neurpac_exemption() {
  local dir="$1"
  local fname="${2:-neurpac_exemption.tsx}"
  cat > "$dir/$fname" <<'EOF'
// Synthetic scratch file — neurpac brand-guard exemption test
export default function ScratchPartnerBrandExemption() {
  return <p>Powered by NeurPac codec technology</p>; {/* neurpac-brand-ok */}
}
EOF
}

# inject_css_classname_violation TEMP_DIR [FILENAME]
#   "atombeam" appearing inside a className string.
inject_css_classname_violation() {
  local dir="$1"
  local fname="${2:-css_classname_violation.tsx}"
  cat > "$dir/$fname" <<'EOF'
// Synthetic scratch file — css classname brand-guard regression test
export default function ScratchCssClass() {
  return <div className="atombeam-header text-white">content</div>;
}
EOF
}

# ── Test 53: "NeurPac" in a pure GP artifact — expect exit 1 ──────────────────
echo ""
echo "── Test 53: inject 'NeurPac' rendered label in guardian-qs, expect exit 1 ────────────────"

TMP53=$(mktemp -d)
trap "rm -rf '$TMP53'" EXIT
inject_neurpac_violation "$TMP53"

output53=$(run_guard_with_override _BRAND_GUARD_GQS_SRC "$TMP53" 2>&1) && ec53=$? || ec53=$?

[ "$ec53" -ne 1 ] && fail "Expected exit code 1 for NeurPac violation in guardian-qs, got $ec53."
echo "$output53" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' in output for NeurPac test."
echo "$output53" | grep -q "NeurPac" || fail "Expected 'NeurPac' mentioned in error output."
pass "Guard correctly detected 'NeurPac' rendered label in guardian-qs."

# ── Test 54: neurpac-brand-ok exemption suppresses the violation ───────────────
echo ""
echo "── Test 54: neurpac-brand-ok annotation — expect exit 0 ────────────────────────────────"

TMP54=$(mktemp -d)
trap "rm -rf '$TMP54'" EXIT
inject_neurpac_exemption "$TMP54"

output54=$(run_guard_with_override _BRAND_GUARD_GQS_SRC "$TMP54" 2>&1) && ec54=$? || ec54=$?

[ "$ec54" -ne 1 ] && fail "A legacy annotation must not restore a retired product (exit $ec54)."
pass "Guard correctly rejected retired copy even with a legacy annotation."

# ── Test 55: guard passes once NeurPac scratch is removed ─────────────────────
TMP_RETIRED_GRID=$(mktemp -d)
inject_neurpac_violation "$TMP_RETIRED_GRID"
output_retired=$(run_guard_with_override _BRAND_GUARD_GRID_SRC "$TMP_RETIRED_GRID" 2>&1) && retired_ec=$? || retired_ec=$?
[ "$retired_ec" -eq 1 ] || fail "Retired codec must also be blocked in Grid."
rm -rf "$TMP_RETIRED_GRID"
echo ""
echo "── Test 55: after removing NeurPac violation, guard must pass ───────────────────────────"

rm -rf "$TMP53"
mkdir -p "$TMP53"

output55=$(run_guard_with_override _BRAND_GUARD_GQS_SRC "$TMP53" 2>&1) && ec55=$? || ec55=$?

[ "$ec55" -ne 0 ] && fail "Guard failed after NeurPac scratch removed (exit $ec55)."
pass "Guard correctly returned exit code 0 after removing NeurPac violation."

# ── Test 56: "atombeam" in className attr — expect exit 1 ─────────────────────
echo ""
echo "── Test 56: inject 'atombeam' in className attr in guardian-qs, expect exit 1 ──────────"

TMP56=$(mktemp -d)
trap "rm -rf '$TMP56'" EXIT
inject_css_classname_violation "$TMP56"

output56=$(run_guard_with_override _BRAND_GUARD_GQS_SRC "$TMP56" 2>&1) && ec56=$? || ec56=$?

[ "$ec56" -ne 1 ] && fail "Expected exit code 1 for atombeam className violation, got $ec56."
echo "$output56" | grep -q "BRAND GUARD FAILED" || fail "Expected 'BRAND GUARD FAILED' for className test."
pass "Guard correctly detected 'atombeam' in a className attribute."

# ── Test 57: guard passes once CSS className scratch is removed ────────────────
echo ""
echo "── Test 57: after removing className violation, guard must pass ─────────────────────────"

rm -rf "$TMP56"
mkdir -p "$TMP56"

output57=$(run_guard_with_override _BRAND_GUARD_GQS_SRC "$TMP56" 2>&1) && ec57=$? || ec57=$?

[ "$ec57" -ne 0 ] && fail "Guard failed after className scratch removed (exit $ec57)."
pass "Guard correctly returned exit code 0 after removing className violation."

echo ""
echo "✅  All brand-guard regression tests passed."

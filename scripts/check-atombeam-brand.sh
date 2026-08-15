#!/usr/bin/env bash
# check-atombeam-brand.sh
#
# Guard: prevent brand-split violations across all GP artifact source trees.
#
# Brand rules:
#   1. "AtomBeam" (exact case) must never appear as user-visible rendered copy
#      in any GP artifact.  Code comments and import paths are allowed.
#      Annotate intentional exceptions with: {/* atombeam-brand-ok */}
#
#   2. "atombeam" (lowercase) must not appear in className attributes, CSS
#      class selectors, or template-literal class strings in any GP artifact.
#      The legacy directory name "atombeam-grid" is allowed in URL path strings
#      only; it must not be used as a CSS class prefix or JS identifier that
#      leaks into rendered class output.  Annotate exceptions with:
#      {/* atombeam-brand-ok */}
#
#   3. "NeurPac" (AtomBeam's codec brand) must not appear as user-visible
#      rendered copy in pure GP artifacts (guardian-qs, guardian-crm,
#      verified-legal-ai, kojie-tools, kojie-talent-scout,
#      ai-governance-evidence, forward-plan-engine).  The guardianposse-grid
#      artifact integrates with NeurPac as a third-party codec and is exempt.
#      Annotate intentional exceptions with: {/* neurpac-brand-ok */}
#
#   4. "Sovereign Composer™" (with Unicode ™) is not trademarked — only
#      "Sovereign Site Composer™" is.  Annotate exceptions with:
#      {/* sovereign-composer-tm-ok */}
#
# The guardianposse-grid (artifacts/atombeam-grid) is GP's own PCM^RTOS
# platform.  The "atombeam-grid" directory name is a legacy artefact from
# the original AtomBeam demo context.
#
# Directory overrides (used by test-atombeam-brand-guard.sh):
#   _BRAND_GUARD_ATOMBEAM_GRID_SRC  — replaces artifacts/atombeam-grid/src
#   _BRAND_GUARD_GQS_SRC            — replaces artifacts/guardian-qs/src
#   _BRAND_GUARD_CRM_SRC            — replaces artifacts/guardian-crm/src
#   _BRAND_GUARD_VLA_SRC            — replaces artifacts/verified-legal-ai/src
#   _BRAND_GUARD_VLA_COMPONENTS_DIR — replaces artifacts/verified-legal-ai/src/components
#   _BRAND_GUARD_KOJIE_TOOLS_SRC    — replaces artifacts/kojie-tools/src
#   _BRAND_GUARD_KOJIE_SCOUT_SRC    — replaces artifacts/kojie-talent-scout/src
#   _BRAND_GUARD_AGE_SRC            — replaces artifacts/ai-governance-evidence/src
#   _BRAND_GUARD_FPE_SRC            — replaces artifacts/forward-plan-engine/src

ATOMBEAM_GRID_SRC="${_BRAND_GUARD_ATOMBEAM_GRID_SRC:-artifacts/atombeam-grid/src}"
GUARDIAN_QS_SRC="${_BRAND_GUARD_GQS_SRC:-artifacts/guardian-qs/src}"
GUARDIAN_CRM_SRC="${_BRAND_GUARD_CRM_SRC:-artifacts/guardian-crm/src}"
VERIFIED_LEGAL_AI_SRC="${_BRAND_GUARD_VLA_SRC:-artifacts/verified-legal-ai/src}"
VLA_COMPONENTS_DIR="${_BRAND_GUARD_VLA_COMPONENTS_DIR:-artifacts/verified-legal-ai/src/components}"
KOJIE_TOOLS_SRC="${_BRAND_GUARD_KOJIE_TOOLS_SRC:-artifacts/kojie-tools/src}"
KOJIE_SCOUT_SRC="${_BRAND_GUARD_KOJIE_SCOUT_SRC:-artifacts/kojie-talent-scout/src}"
AI_GOVERNANCE_EVIDENCE_SRC="${_BRAND_GUARD_AGE_SRC:-artifacts/ai-governance-evidence/src}"
FORWARD_PLAN_SRC="${_BRAND_GUARD_FPE_SRC:-artifacts/forward-plan-engine/src}"
GP_MASTERY_SRC="${_BRAND_GUARD_GP_MASTERY_SRC:-artifacts/gp-mastery/src}"

# Warn (but do not fail) when a configured scan directory does not exist.
for _dir in "$ATOMBEAM_GRID_SRC" "$GUARDIAN_QS_SRC" "$GUARDIAN_CRM_SRC" "$VERIFIED_LEGAL_AI_SRC" "$VLA_COMPONENTS_DIR" "$KOJIE_TOOLS_SRC" "$KOJIE_SCOUT_SRC" "$FORWARD_PLAN_SRC" "$GP_MASTERY_SRC"; do
  if [ ! -d "$_dir" ]; then
    echo "⚠️  brand-guard warning: scan directory does not exist and will be skipped: $_dir" >&2
  fi
done

# ── File lists ─────────────────────────────────────────────────────────────────

# ALL_FILES — every GP artifact (including guardianposse-grid)
ALL_FILES=$(find \
    "$ATOMBEAM_GRID_SRC" \
    "$GUARDIAN_QS_SRC" \
    "$GUARDIAN_CRM_SRC" \
    "$VERIFIED_LEGAL_AI_SRC" \
    "$VLA_COMPONENTS_DIR" \
    "$KOJIE_TOOLS_SRC" \
    "$KOJIE_SCOUT_SRC" \
    "$AI_GOVERNANCE_EVIDENCE_SRC" \
    "$FORWARD_PLAN_SRC" \
    "$GP_MASTERY_SRC" \
    \( -name "*.tsx" -o -name "*.ts" \) 2>/dev/null | sort -u | grep -v '^$')

# GP_PURE_FILES — all GP artifacts EXCEPT guardianposse-grid (which may legitimately
# reference the NeurPac codec as a third-party integration).
GP_PURE_FILES=$(find \
    "$GUARDIAN_QS_SRC" \
    "$GUARDIAN_CRM_SRC" \
    "$VERIFIED_LEGAL_AI_SRC" \
    "$VLA_COMPONENTS_DIR" \
    "$KOJIE_TOOLS_SRC" \
    "$KOJIE_SCOUT_SRC" \
    "$AI_GOVERNANCE_EVIDENCE_SRC" \
    "$FORWARD_PLAN_SRC" \
    "$GP_MASTERY_SRC" \
    \( -name "*.tsx" -o -name "*.ts" \) 2>/dev/null | sort -u | grep -v '^$')

# CSS_FILES — stylesheets across all GP artifacts
CSS_FILES=$(find \
    "$ATOMBEAM_GRID_SRC" \
    "$GUARDIAN_QS_SRC" \
    "$GUARDIAN_CRM_SRC" \
    "$VERIFIED_LEGAL_AI_SRC" \
    "$KOJIE_TOOLS_SRC" \
    "$KOJIE_SCOUT_SRC" \
    "$AI_GOVERNANCE_EVIDENCE_SRC" \
    "$FORWARD_PLAN_SRC" \
    "$GP_MASTERY_SRC" \
    -name "*.css" 2>/dev/null | sort -u | grep -v '^$')

# GP_HTML_FILES — index.html in pure GP artifact roots (guardianposse-grid exempt)
GP_HTML_FILES=$(find \
    "artifacts/guardian-qs" \
    "artifacts/guardian-crm" \
    "artifacts/verified-legal-ai" \
    "artifacts/kojie-tools" \
    "artifacts/kojie-talent-scout" \
    "artifacts/ai-governance-evidence" \
    "artifacts/forward-plan-engine" \
    "artifacts/gp-mastery" \
    -maxdepth 1 -name "index.html" 2>/dev/null | sort -u | grep -v '^$')

if [ -z "$ALL_FILES" ]; then
  echo "✅  No files found to scan — brand guard passed."
  exit 0
fi

if [ -z "$ALL_FILES" ]; then
  echo "✅  No files found to scan — brand guard passed."
  exit 0
fi

# Scan every file with awk so block-comment state can be tracked across lines.
#
# The awk program reads every line of every file.  It keeps track of whether
# the current line sits inside a /* ... */ block comment; if so the line is
# skipped regardless of content.  Only lines that:
#   (a) contain "AtomBeam",
#   (b) are NOT inside a /* ... */ block comment,
#   (c) do NOT start with a pure-comment token (// * /*), and
#   (d) do NOT carry an atombeam-brand-ok exemption annotation
# are printed as violations.
RENDERED_MATCHES=$(echo "$ALL_FILES" | tr '\n' '\0' | xargs -0 awk '
BEGIN { in_block = 0 }

# Reset block-comment state at the first line of every new file.
FNR == 1 { in_block = 0 }

{
  line = $0

  # ── inside a block comment ─────────────────────────────────────────────
  # If we are inside a /* ... */ block, skip until we see the closer.
  # When the closer appears, strip up to and including */ and continue
  # processing any code that trails on the same line.
  if (in_block) {
    pos = index(line, "*/")
    if (pos == 0) { next }      # still fully inside block — skip entire line
    in_block = 0
    line = substr(line, pos + 2)   # keep only the post-closer content
    if (line ~ /^[[:space:]]*$/) { next }
  }

  # ── strip complete inline /* ... */ spans (non-greedy, left-to-right) ────
  # Iteratively find the first /* and the first */ after it, strip that span,
  # and repeat.  This avoids the greedy false-negative where two inline
  # comments on one line (/* a */ <rendered> /* b */) would swallow the
  # rendered content between them.
  while ((open_pos = index(line, "/*")) > 0) {
    rest = substr(line, open_pos + 2)
    close_pos = index(rest, "*/")
    if (close_pos == 0) break   # unclosed — handled by block-opener check below
    line = substr(line, 1, open_pos - 1) substr(rest, close_pos + 2)
  }

  # ── detect an unclosed block-comment opener on this line ───────────────
  # After stripping complete spans, if /* remains there is no matching */,
  # so everything from /* onward is a block-comment opening.
  if (index(line, "/*") > 0) {
    in_block = 1
    sub(/\/\*.*/, "", line)     # strip the opener and everything after it
  }

  # ── skip if nothing meaningful remains after stripping comments ─────────
  if (line ~ /^[[:space:]]*$/) { next }

  # ── skip pure single-line comment lines (// …) or continuation (* …) ───
  if (line ~ /^[[:space:]]*(\/\/|\*)/) next

  # ── skip lines carrying an explicit exemption annotation ───────────────
  if (index($0, "atombeam-brand-ok") > 0) next

  # ── report any line with "AtomBeam" in the non-comment content ─────────
  if (index(line, "AtomBeam") > 0) print FILENAME ":" FNR ":" $0
}
')

# ── Sovereign Composer™ guard ─────────────────────────────────────────────────
# Rule: "Sovereign Composer" is intentionally NON-trademarked (FAM-SCO, GP-#1603–#1612).
# The string "Sovereign Composer™" with the Unicode trademark symbol ™ (U+2122)
# must never appear in rendered non-comment content in any GP artifact source tree.
# "Sovereign Site Composer™" (FAM-VSF) carries the ™ mark — not "Sovereign Composer".
#
# To allow an intentional exception, add the annotation on the same line:
#   {/* sovereign-composer-tm-ok */}
SCO_TM_MATCHES=$(echo "$ALL_FILES" | tr '\n' '\0' | xargs -0 awk '
BEGIN { in_block = 0 }
FNR == 1 { in_block = 0 }
{
  line = $0
  if (in_block) {
    pos = index(line, "*/")
    if (pos == 0) { next }
    in_block = 0
    line = substr(line, pos + 2)
    if (line ~ /^[[:space:]]*$/) { next }
  }
  while ((open_pos = index(line, "/*")) > 0) {
    rest = substr(line, open_pos + 2)
    close_pos = index(rest, "*/")
    if (close_pos == 0) break
    line = substr(line, 1, open_pos - 1) substr(rest, close_pos + 2)
  }
  if (index(line, "/*") > 0) {
    in_block = 1
    sub(/\/\*.*/, "", line)
  }
  if (line ~ /^[[:space:]]*$/) { next }
  if (line ~ /^[[:space:]]*(\/\/|\*)/) next
  if (index($0, "sovereign-composer-tm-ok") > 0) next
  if (index(line, "Sovereign Composer\342\204\242") > 0) print FILENAME ":" FNR ":" $0
}
' 2>/dev/null)

# ── CSS class name / template literal check (#590) ───────────────────────────
# Rule: "atombeam" (lowercase) must not appear in className attribute values,
# CSS class selectors, or template-literal strings in any GP artifact.
# URL paths (href="/atombeam-grid/") are excluded because the legacy directory
# name is intentional; only class-name and non-URL contexts are flagged.
# Annotate intentional exceptions with: {/* atombeam-brand-ok */}
CSS_CLASS_TS_MATCHES=$(echo "$ALL_FILES" | tr '\n' '\0' | xargs -0 awk '
BEGIN { in_block = 0 }
FNR == 1 {
  in_block = 0
  # Skip test/spec files — describe() identifiers are not user-visible brand names
  skip_file = (FILENAME ~ /\.(test|spec)\.(tsx?|jsx?)$/ || FILENAME ~ /\.smoke\.test\.(tsx?|jsx?)$/ || FILENAME ~ /\.integration\.test\.(tsx?|jsx?)$/)
}
skip_file { next }
{
  line = $0
  if (in_block) {
    pos = index(line, "*/")
    if (pos == 0) { next }
    in_block = 0
    line = substr(line, pos + 2)
    if (line ~ /^[[:space:]]*$/) { next }
  }
  while ((open_pos = index(line, "/*")) > 0) {
    rest = substr(line, open_pos + 2)
    close_pos = index(rest, "*/")
    if (close_pos == 0) break
    line = substr(line, 1, open_pos - 1) substr(rest, close_pos + 2)
  }
  if (index(line, "/*") > 0) {
    in_block = 1
    sub(/\/\*.*/, "", line)
  }
  if (line ~ /^[[:space:]]*$/) { next }
  if (line ~ /^[[:space:]]*(\/\/|\*)/) next
  if (index($0, "atombeam-brand-ok") > 0) next
  # Skip import statements and plain href/src URL path strings
  if (line ~ /^[[:space:]]*import /) next
  if (line ~ /from[[:space:]]+["\x27]/) next
  # Only flag if "atombeam" appears inside a className, class, or template literal
  # context — NOT in plain href="/atombeam-grid/" path strings.
  stripped = line
  # Remove href="..." and src="..." values to avoid false positives on path strings
  gsub(/href=["\x27][^"'\'']*["\x27]/, "", stripped)
  gsub(/src=["\x27][^"'\'']*["\x27]/, "", stripped)
  gsub(/url\([^)]*\)/, "", stripped)
  gsub(/path[[:space:]]*:[[:space:]]*["\x27][^"'\'']*["\x27]/, "", stripped)
  gsub(/to[[:space:]]*=[[:space:]]*["\x27][^"'\'']*["\x27]/, "", stripped)
  if (index(tolower(stripped), "atombeam") > 0) {
    # Only flag if it appears in a className, CSS-class-like, or template literal context
    if (stripped ~ /className|class[[:space:]]*=|[`]/ ||
        stripped ~ /"[^"]*atombeam[^"]*"/ ||
        stripped ~ /'\''[^'\'']*atombeam[^'\'']*'\''/) {
      print FILENAME ":" FNR ":" $0
    }
  }
}
' 2>/dev/null)

CSS_CLASS_CSS_MATCHES=""
if [ -n "$CSS_FILES" ]; then
  # Filter out CSS comment lines (lines whose content starts with /* or * continuation)
  CSS_CLASS_CSS_MATCHES=$(echo "$CSS_FILES" | tr '\n' '\0' | xargs -0 grep -in "atombeam" 2>/dev/null \
    | grep -v "atombeam-brand-ok" \
    | grep -v ":[0-9]*:[[:space:]]*/\*" \
    | grep -v ":[0-9]*:[[:space:]]*\*" \
    || true)
fi

# ── NeurPac brand guard for pure GP artifacts (#585) ─────────────────────────
# Rule: "NeurPac" (AtomBeam's codec brand) must not appear as user-visible
# rendered copy in pure GP artifacts.  The guardianposse-grid artifact (dir:
# atombeam-grid) is exempt because it integrates NeurPac as a third-party codec.
# Import paths and URL paths to the NeurPac C2 API are excluded.
# Annotate intentional exceptions with: {/* neurpac-brand-ok */}
NEURPAC_MATCHES=$(echo "$GP_PURE_FILES" | tr '\n' '\0' | xargs -0 awk '
BEGIN { in_block = 0 }
FNR == 1 { in_block = 0 }
{
  line = $0
  if (in_block) {
    pos = index(line, "*/")
    if (pos == 0) { next }
    in_block = 0
    line = substr(line, pos + 2)
    if (line ~ /^[[:space:]]*$/) { next }
  }
  while ((open_pos = index(line, "/*")) > 0) {
    rest = substr(line, open_pos + 2)
    close_pos = index(rest, "*/")
    if (close_pos == 0) break
    line = substr(line, 1, open_pos - 1) substr(rest, close_pos + 2)
  }
  if (index(line, "/*") > 0) {
    in_block = 1
    sub(/\/\*.*/, "", line)
  }
  if (line ~ /^[[:space:]]*$/) { next }
  if (line ~ /^[[:space:]]*(\/\/|\*)/) next
  if (index($0, "neurpac-brand-ok") > 0) next
  # Skip import lines and fetch() URL strings that reference the API path
  if (line ~ /^[[:space:]]*import /) next
  if (line ~ /from[[:space:]]+["\x27]@workspace\/neurpac/) next
  if (line ~ /neurpac\/c2\//) next
  if (index(line, "NeurPac") > 0) print FILENAME ":" FNR ":" $0
}
' 2>/dev/null)

# ── NeurPac HTML check — index.html in pure GP artifacts (#585 regression gate) ──
# Flags visible "NeurPac" text in HTML. Lines where NeurPac appears only inside
# a URL attribute value (href="..." / src="..." / item="...") are excluded because
# the neurpac-testbed URL path is a technical reference, not a brand display.
NEURPAC_HTML_MATCHES=""
if [ -n "$GP_HTML_FILES" ]; then
  NEURPAC_HTML_MATCHES=$(echo "$GP_HTML_FILES" | tr '\n' '\0' | xargs -0 awk '
  {
    if (index($0, "neurpac-brand-ok") > 0) next
    if (index($0, "NeurPac") == 0) next
    # Strip URL-attribute values so only visible text is checked
    line = $0
    gsub(/href="[^"]*"/, "", line)
    gsub(/src="[^"]*"/, "", line)
    gsub(/item="[^"]*"/, "", line)
    gsub(/content="[^"]*neurpac[^"]*"/,"", line)
    if (index(line, "NeurPac") > 0) print FILENAME ":" FNR ":" $0
  }
  ' 2>/dev/null)
fi

# ── Combined result ────────────────────────────────────────────────────────────
BRAND_FAIL=0

if [ -z "$RENDERED_MATCHES" ]; then
  echo "✅  All 'AtomBeam' occurrences are in code comments — brand guard passed."
else
  BRAND_FAIL=1
  echo ""
  echo "❌  BRAND GUARD FAILED: 'AtomBeam' found in rendered (non-comment) context"
  echo ""
  echo "    Brand rule: Guardian Posse is the product brand. The guardianposse-grid"
  echo "    is GP's own PCM^RTOS platform; 'AtomBeam' must not appear as user-visible"
  echo "    copy in any GP artifact. GP integrates NeurPac as a third-party codec."
  echo ""
  echo "    Offending lines:"
  echo "$RENDERED_MATCHES" | sed 's/^/      /'
  echo ""
  echo "    To exempt an intentional reference, add on the same line:"
  echo "      {/* atombeam-brand-ok */}"
  echo ""
fi

if [ -z "$CSS_CLASS_TS_MATCHES" ] && [ -z "$CSS_CLASS_CSS_MATCHES" ]; then
  echo "✅  No 'atombeam' in className attrs, CSS selectors, or template literals — brand guard passed."
else
  BRAND_FAIL=1
  echo ""
  echo "❌  BRAND GUARD FAILED: 'atombeam' found in a className/CSS/template-literal context"
  echo ""
  echo "    Rule: 'atombeam' (lowercase) must not appear as a CSS class prefix or"
  echo "    template-literal identifier in GP artifacts. URL paths (/atombeam-grid/)"
  echo "    are allowed; class names and rendered strings are not."
  echo ""
  if [ -n "$CSS_CLASS_TS_MATCHES" ]; then
    echo "    TypeScript/TSX offending lines:"
    echo "$CSS_CLASS_TS_MATCHES" | sed 's/^/      /'
  fi
  if [ -n "$CSS_CLASS_CSS_MATCHES" ]; then
    echo "    CSS offending lines:"
    echo "$CSS_CLASS_CSS_MATCHES" | sed 's/^/      /'
  fi
  echo ""
  echo "    To exempt an intentional reference, add on the same line:"
  echo "      {/* atombeam-brand-ok */}"
  echo ""
fi

if [ -z "$SCO_TM_MATCHES" ]; then
  echo "✅  No 'Sovereign Composer™' (with ™) found in rendered content — brand guard passed."
else
  BRAND_FAIL=1
  echo ""
  echo "❌  BRAND GUARD FAILED: 'Sovereign Composer™' (with trademark symbol ™) found"
  echo "    in rendered non-comment content in a GP artifact source tree."
  echo ""
  echo "    Brand rule: 'Sovereign Composer' (FAM-SCO, GP-#1603–#1612) is intentionally"
  echo "    NON-trademarked. Only 'Sovereign Site Composer™' (FAM-VSF) carries the ™ mark."
  echo ""
  echo "    Offending lines:"
  echo "$SCO_TM_MATCHES" | sed 's/^/      /'
  echo ""
  echo "    To exempt an intentional reference, add on the same line:"
  echo "      {/* sovereign-composer-tm-ok */}"
  echo ""
fi

if [ -z "$NEURPAC_MATCHES" ] && [ -z "$NEURPAC_HTML_MATCHES" ]; then
  echo "✅  No 'NeurPac' brand name in rendered content of pure GP artifacts — brand guard passed."
else
  BRAND_FAIL=1
  echo ""
  echo "❌  BRAND GUARD FAILED: 'NeurPac' found as user-visible copy in a pure GP artifact"
  echo ""
  echo "    Brand rule: 'NeurPac' is AtomBeam's codec brand — a third-party integration."
  echo "    It must not appear as a rendered label in guardian-qs, guardian-crm,"
  echo "    verified-legal-ai, kojie-tools, kojie-talent-scout, ai-governance-evidence,"
  echo "    or forward-plan-engine. (The guardianposse-grid is exempt.)"
  echo "    Import paths and API URL strings are excluded automatically."
  echo ""
  if [ -n "$NEURPAC_MATCHES" ]; then
    echo "    Offending lines (TS/TSX):"
    echo "$NEURPAC_MATCHES" | sed 's/^/      /'
  fi
  if [ -n "$NEURPAC_HTML_MATCHES" ]; then
    echo "    Offending lines (index.html):"
    echo "$NEURPAC_HTML_MATCHES" | sed 's/^/      /'
  fi
  echo ""
  echo "    To exempt an intentional reference, add on the same line:"
  echo "      {/* neurpac-brand-ok */}  (TS/TSX)"
  echo "      <!-- neurpac-brand-ok --> (HTML)"
  echo ""
fi

[ "$BRAND_FAIL" -eq 0 ] && exit 0 || exit 1

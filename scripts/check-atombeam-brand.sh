#!/usr/bin/env bash
# check-atombeam-brand.sh
#
# Guard: prevent "AtomBeam" brand copy from appearing in rendered JSX/TSX in
# the Guardian Posse Grid UI (pages, components, and top-level src files).
#
# Brand-split rule: AtomBeam owns the NeurPac codec IP; GP owns VeriGate /
# relay / audit IP.  "AtomBeam" must never appear as a user-visible string
# (JSX string literal, rendered label, heading, paragraph, etc.) in these
# files.  Code comments and import paths are not rendered and are allowed.
#
# To allow an intentional exception (e.g. a NeurPac partnership page that
# needs to mention the partner brand in rendered copy), add the annotation
# comment on the same line:
#
#   <p>Powered by AtomBeam Nucleus</p> {/* atombeam-brand-ok */}
#
# This script fails with a non-zero exit code if any non-comment, non-exempt
# match is found.
#
# Directory overrides (used by test-atombeam-brand-guard.sh to avoid touching
# the real source tree during concurrent validation runs):
#   _BRAND_GUARD_ATOMBEAM_GRID_SRC  — replaces artifacts/atombeam-grid/src
#   _BRAND_GUARD_GQS_SRC            — replaces artifacts/guardian-qs/src
#   _BRAND_GUARD_CRM_SRC            — replaces artifacts/guardian-crm/src
#   _BRAND_GUARD_VLA_SRC            — replaces artifacts/verified-legal-ai/src
#   _BRAND_GUARD_VLA_COMPONENTS_DIR — replaces artifacts/verified-legal-ai/src/components
#   _BRAND_GUARD_KOJIE_TOOLS_SRC    — replaces artifacts/kojie-tools/src
#   _BRAND_GUARD_KOJIE_SCOUT_SRC    — replaces artifacts/kojie-talent-scout/src
#   _BRAND_GUARD_AGE_SRC            — replaces artifacts/ai-governance-evidence/src

ATOMBEAM_GRID_SRC="${_BRAND_GUARD_ATOMBEAM_GRID_SRC:-artifacts/atombeam-grid/src}"
GUARDIAN_QS_SRC="${_BRAND_GUARD_GQS_SRC:-artifacts/guardian-qs/src}"
GUARDIAN_CRM_SRC="${_BRAND_GUARD_CRM_SRC:-artifacts/guardian-crm/src}"
VERIFIED_LEGAL_AI_SRC="${_BRAND_GUARD_VLA_SRC:-artifacts/verified-legal-ai/src}"
VLA_COMPONENTS_DIR="${_BRAND_GUARD_VLA_COMPONENTS_DIR:-artifacts/verified-legal-ai/src/components}"
KOJIE_TOOLS_SRC="${_BRAND_GUARD_KOJIE_TOOLS_SRC:-artifacts/kojie-tools/src}"
KOJIE_SCOUT_SRC="${_BRAND_GUARD_KOJIE_SCOUT_SRC:-artifacts/kojie-talent-scout/src}"
AI_GOVERNANCE_EVIDENCE_SRC="${_BRAND_GUARD_AGE_SRC:-artifacts/ai-governance-evidence/src}"

# Warn (but do not fail) when a configured scan directory does not exist.
# A missing directory could indicate a misconfigured override or a fresh checkout
# where a subdirectory has not been created yet.
for _dir in "$ATOMBEAM_GRID_SRC" "$GUARDIAN_QS_SRC" "$GUARDIAN_CRM_SRC" "$VERIFIED_LEGAL_AI_SRC" "$VLA_COMPONENTS_DIR" "$KOJIE_TOOLS_SRC" "$KOJIE_SCOUT_SRC"; do
  if [ ! -d "$_dir" ]; then
    echo "⚠️  brand-guard warning: scan directory does not exist and will be skipped: $_dir" >&2
  fi
done

# Collect all .tsx/.ts files to scan — fully recursive across all artifact src trees.
# VLA_COMPONENTS_DIR is included separately so _BRAND_GUARD_VLA_COMPONENTS_DIR can be
# overridden in isolation (e.g. to test just a components/ subtree without touching VLA_SRC).
ALL_FILES=$(find \
    "$ATOMBEAM_GRID_SRC" \
    "$GUARDIAN_QS_SRC" \
    "$GUARDIAN_CRM_SRC" \
    "$VERIFIED_LEGAL_AI_SRC" \
    "$VLA_COMPONENTS_DIR" \
    "$KOJIE_TOOLS_SRC" \
    "$KOJIE_SCOUT_SRC" \
    "$AI_GOVERNANCE_EVIDENCE_SRC" \
    \( -name "*.tsx" -o -name "*.ts" \) 2>/dev/null | sort -u | grep -v '^$')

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

# ── Combined result ────────────────────────────────────────────────────────────
BRAND_FAIL=0

if [ -z "$RENDERED_MATCHES" ]; then
  echo "✅  All 'AtomBeam' occurrences are in code comments — brand guard passed."
else
  BRAND_FAIL=1
  echo ""
  echo "❌  BRAND GUARD FAILED: 'AtomBeam' found in rendered (non-comment) context"
  echo "    in atombeam-grid/src/, guardian-qs/src/, guardian-crm/src/,"
  echo "    verified-legal-ai/src/, kojie-tools/src/, kojie-talent-scout/src/, or"
  echo "    ai-governance-evidence/src/ (all subdirectories)"
  echo ""
  echo "    Brand-split rule: 'AtomBeam' must not appear as user-visible copy in"
  echo "    the Guardian Posse Grid UI or Guardian QS sidebar/hub copy."
  echo "    AtomBeam owns NeurPac codec IP; GP owns VeriGate / relay / audit IP."
  echo ""
  echo "    Offending lines:"
  echo "$RENDERED_MATCHES" | sed 's/^/      /'
  echo ""
  echo "    If this is intentional (e.g. a NeurPac partnership page), add the"
  echo "    inline annotation on the same line to exempt it:"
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
  echo "    Using ™ on 'Sovereign Composer' creates a false trademark claim and brand"
  echo "    confusion between FAM-SCO (process authority) and FAM-VSF (product)."
  echo ""
  echo "    Offending lines:"
  echo "$SCO_TM_MATCHES" | sed 's/^/      /'
  echo ""
  echo "    If this is intentional, add the inline annotation on the same line:"
  echo "      {/* sovereign-composer-tm-ok */}"
  echo ""
fi

[ "$BRAND_FAIL" -eq 0 ] && exit 0 || exit 1

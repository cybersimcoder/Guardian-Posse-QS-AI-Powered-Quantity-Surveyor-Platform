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
#   _BRAND_GUARD_PAGES_DIR        — replaces artifacts/atombeam-grid/src/pages
#   _BRAND_GUARD_COMPONENTS_DIR   — replaces artifacts/atombeam-grid/src/components
#   _BRAND_GUARD_SRC_DIR          — replaces artifacts/atombeam-grid/src
#   _BRAND_GUARD_GQS_PAGES_DIR    — replaces artifacts/guardian-qs/src/pages
#   _BRAND_GUARD_CRM_PAGES_DIR    — replaces artifacts/guardian-crm/src/pages
#   _BRAND_GUARD_CRM_COMPONENTS_DIR — replaces artifacts/guardian-crm/src/components
#   _BRAND_GUARD_CRM_SRC_DIR      — replaces artifacts/guardian-crm/src (top-level only)
#   _BRAND_GUARD_VLA_PAGES_DIR    — replaces artifacts/verified-legal-ai/src/pages
#   _BRAND_GUARD_VLA_COMPONENTS_DIR — replaces artifacts/verified-legal-ai/src/components

PAGES_DIR="${_BRAND_GUARD_PAGES_DIR:-artifacts/atombeam-grid/src/pages}"
COMPONENTS_DIR="${_BRAND_GUARD_COMPONENTS_DIR:-artifacts/atombeam-grid/src/components}"
SRC_DIR="${_BRAND_GUARD_SRC_DIR:-artifacts/atombeam-grid/src}"
GQS_PAGES_DIR="${_BRAND_GUARD_GQS_PAGES_DIR:-artifacts/guardian-qs/src/pages}"
CRM_PAGES_DIR="${_BRAND_GUARD_CRM_PAGES_DIR:-artifacts/guardian-crm/src/pages}"
CRM_COMPONENTS_DIR="${_BRAND_GUARD_CRM_COMPONENTS_DIR:-artifacts/guardian-crm/src/components}"
CRM_SRC_DIR="${_BRAND_GUARD_CRM_SRC_DIR:-artifacts/guardian-crm/src}"
VLA_PAGES_DIR="${_BRAND_GUARD_VLA_PAGES_DIR:-artifacts/verified-legal-ai/src/pages}"
VLA_COMPONENTS_DIR="${_BRAND_GUARD_VLA_COMPONENTS_DIR:-artifacts/verified-legal-ai/src/components}"

# Step 1: collect every line that contains "AtomBeam" across all scanned layers.

# Pages directory (atombeam-grid)
PAGES_MATCHES=$(grep -rn "AtomBeam" "$PAGES_DIR" --include="*.tsx" 2>/dev/null)
# Components directory (atombeam-grid)
COMPONENTS_MATCHES=$(grep -rn "AtomBeam" "$COMPONENTS_DIR" --include="*.tsx" 2>/dev/null)
# Top-level src files (App.tsx, main.tsx, etc.) — not recursive into subdirs
TOPLEVEL_MATCHES=$(grep -n "AtomBeam" "$SRC_DIR"/*.tsx "$SRC_DIR"/*.ts 2>/dev/null | grep -v "^Binary")
# Pages directory (guardian-qs)
GQS_PAGES_MATCHES=$(grep -rn "AtomBeam" "$GQS_PAGES_DIR" --include="*.tsx" 2>/dev/null)
# Pages directory (guardian-crm)
CRM_PAGES_MATCHES=$(grep -rn "AtomBeam" "$CRM_PAGES_DIR" --include="*.tsx" 2>/dev/null)
# Components directory (guardian-crm)
CRM_COMPONENTS_MATCHES=$(grep -rn "AtomBeam" "$CRM_COMPONENTS_DIR" --include="*.tsx" $EXCLUDE_SCRATCH 2>/dev/null)
# Top-level src files in guardian-crm (App.tsx, main.tsx, etc.) — not recursive into subdirs
CRM_TOPLEVEL_MATCHES=$(grep -n "AtomBeam" "$CRM_SRC_DIR"/*.tsx "$CRM_SRC_DIR"/*.ts 2>/dev/null | grep -v "^Binary" | grep -v "__brand_guard_test_scratch__")
# Pages directory (verified-legal-ai)
VLA_PAGES_MATCHES=$(grep -rn "AtomBeam" "$VLA_PAGES_DIR" --include="*.tsx" $EXCLUDE_SCRATCH 2>/dev/null)
# Components directory (verified-legal-ai)
VLA_COMPONENTS_MATCHES=$(grep -rn "AtomBeam" "$VLA_COMPONENTS_DIR" --include="*.tsx" $EXCLUDE_SCRATCH 2>/dev/null)

# Combine all matches
ALL_MATCHES=$(printf '%s\n%s\n%s\n%s\n%s\n%s\n%s\n%s\n%s' "$PAGES_MATCHES" "$COMPONENTS_MATCHES" "$TOPLEVEL_MATCHES" "$GQS_PAGES_MATCHES" "$CRM_PAGES_MATCHES" "$CRM_COMPONENTS_MATCHES" "$CRM_TOPLEVEL_MATCHES" "$VLA_PAGES_MATCHES" "$VLA_COMPONENTS_MATCHES" | grep -v '^$')

if [ -z "$ALL_MATCHES" ]; then
  echo "✅  No 'AtomBeam' occurrences found — brand guard passed."
  exit 0
fi

# Step 2: filter out lines that are purely in comments.
#   The grep -n output format is  "path/file.tsx:LINE: <content>"
#   A comment line's content (the part after "path:N:") will start with
#   optional whitespace then one of:  //   *   /*
#   We match that by stripping the "path:N:" prefix and checking the rest.
RENDERED_MATCHES=$(echo "$ALL_MATCHES" | while IFS= read -r line; do
  # Extract the content part: everything after the third colon group
  # (file.tsx:42:<content>) — works for absolute/relative paths too.
  content=$(echo "$line" | sed 's|^[^:]*:[0-9]*:||')

  # Skip pure comment lines (// …  or  * …  or  /* … )
  if echo "$content" | grep -qE '^\s*(//|/\*|\*)'; then
    continue
  fi

  # Skip lines carrying an explicit exemption annotation
  if echo "$content" | grep -q "atombeam-brand-ok"; then
    continue
  fi

  # This line has "AtomBeam" in a non-comment, non-exempt context — report it.
  echo "$line"
done)

if [ -z "$RENDERED_MATCHES" ]; then
  echo "✅  All 'AtomBeam' occurrences are in code comments — brand guard passed."
  exit 0
fi

echo ""
echo "❌  BRAND GUARD FAILED: 'AtomBeam' found in rendered (non-comment) context"
echo "    in artifacts/atombeam-grid/src/ (pages/, components/, or top-level files),"
echo "    in artifacts/guardian-qs/src/pages/, in artifacts/guardian-crm/src/"
echo "    (pages/, components/, or top-level files), or in artifacts/verified-legal-ai/src/"
echo "    (pages/ or components/)."
echo ""
echo "    Brand-split rule: 'AtomBeam' must not appear as user-visible copy in"
echo "    the Guardian Posse Grid UI.  AtomBeam owns NeurPac codec IP; GP owns"
echo "    VeriGate / relay / audit IP."
echo ""
echo "    Offending lines:"
echo "$RENDERED_MATCHES" | sed 's/^/      /'
echo ""
echo "    If this is intentional (e.g. a NeurPac partnership page), add the"
echo "    inline annotation on the same line to exempt it:"
echo "      {/* atombeam-brand-ok */}"
echo ""
exit 1

#!/usr/bin/env bash
# =============================================================================
#  check-drawing-pdf-drift.sh
#  Content-regression guard for patent drawing PDFs #56, #57, and #58.
#
#  Checks (per spec):
#    1. The generator runs without error for the spec in isolation.
#    2. The output PDF contains exactly EXPECTED_SHEETS pages.
#    3. Required labels (receipt names, sovereignty-declaration identifiers)
#       are present in the PDF text layer extracted by pdftotext.
#
#  Typical exit codes:
#    0 — all checks passed
#    1 — one or more checks failed (details on stderr)
#
#  Usage:
#    bash scripts/check-drawing-pdf-drift.sh
# =============================================================================

set -euo pipefail

# ---------------------------------------------------------------------------
# Locate tools
# ---------------------------------------------------------------------------
PDFINFO=$(command -v pdfinfo 2>/dev/null || true)
PDFTOTEXT=$(command -v pdftotext 2>/dev/null || true)

if [[ -z "$PDFINFO" || -z "$PDFTOTEXT" ]]; then
  echo "SKIP: pdfinfo / pdftotext not available — skipping PDF drift check" >&2
  exit 0
fi

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
FAIL=0
pass() { echo "  PASS: $*"; }
fail() { echo "  FAIL: $*" >&2; FAIL=1; }
info() { echo "$*"; }

OUT_DIR="patent-filing/applications"
GEN_CMD="pnpm --filter @workspace/guardianposse-grid run gen:patent-drawings"

# ---------------------------------------------------------------------------
# Spec table: slug | expected-sheets | required labels (space-separated)
# ---------------------------------------------------------------------------
declare -A SLUGS
SLUGS[56]="56-sovereign-codebook-sifting-chain"
SLUGS[57]="57-codeword-encryption-session-suite"
SLUGS[58]="58-nucleus-codec-attestation"
SLUGS[88]="88-pcmrtos-governance-bundle"

declare -A SHEETS
SHEETS[56]=5
SHEETS[57]=5
SHEETS[58]=5
SHEETS[88]=3

# Labels that MUST appear in each spec's PDF text layer.
# These are the canonical sovereignty-declaration identifiers that reviewers
# and examiners reference; their absence means a sheet dropped or was garbled.
declare -A LABELS
LABELS[56]="CBSSD-CR CBSDI-CR CBSFT-CR CBSCS-CR CBSEC-CR CBSVA-CR CBSCP-CR CBSPK-CR CBSRV-CR CBSGF-CR AIRSD-CR"
LABELS[57]="CWESD-CR CWEGK-CR CWESC-CR CWESP-CR CWECV-CR CWERT-CR CWECC-CR CWEVL-CR CWEAK-CR CWEGF-CR CBSSD-CR"
LABELS[58]="NCASD-CR NCAEI-CR NCAEO-CR NCADR-CR NCAVR-CR NCAGF-CR CWESD-CR CBSSD-CR"
LABELS[88]="RTCR RWA STC RHA RFG RIS RCP VERIGATE"

# ---------------------------------------------------------------------------
# Run checks for each spec
# ---------------------------------------------------------------------------
for NUM in 56 57 58 88; do
  SLUG="${SLUGS[$NUM]}"
  EXPECTED="${SHEETS[$NUM]}"
  PDF="$OUT_DIR/${SLUG}-drawings.pdf"

  info ""
  info "── Spec #${NUM}: ${SLUG} ──────────────────────────────────────"

  # 1. Regenerate the PDF in isolation using the slug filter
  info "  Regenerating PDF..."
  if ! $GEN_CMD "$SLUG" 2>&1; then
    fail "Generator failed for slug '$SLUG'"
    continue
  fi

  # 2. PDF must exist after generation
  if [[ ! -f "$PDF" ]]; then
    fail "Output PDF not found: $PDF"
    continue
  fi

  # 3. Page count check
  PAGES=$("$PDFINFO" "$PDF" 2>/dev/null | awk '/^Pages:/{print $2}')
  if [[ "$PAGES" == "$EXPECTED" ]]; then
    pass "Sheet count: $PAGES of $EXPECTED"
  else
    fail "Sheet count mismatch: got $PAGES, expected $EXPECTED (PDF: $PDF)"
  fi

  # 4. Text-layer label checks
  PDF_TEXT=$("$PDFTOTEXT" "$PDF" - 2>/dev/null)
  for LABEL in ${LABELS[$NUM]}; do
    if echo "$PDF_TEXT" | grep -qF "$LABEL"; then
      pass "Label present: $LABEL"
    else
      fail "Label MISSING from PDF text layer: $LABEL (spec #${NUM}, $PDF)"
    fi
  done
done

# ---------------------------------------------------------------------------
# Summary
# ---------------------------------------------------------------------------
echo ""
if [[ $FAIL -eq 0 ]]; then
  echo "ALL CHECKS PASSED — drawing PDFs #56, #57, #58 are regression-free."
  exit 0
else
  echo "ONE OR MORE CHECKS FAILED — see FAIL lines above." >&2
  exit 1
fi

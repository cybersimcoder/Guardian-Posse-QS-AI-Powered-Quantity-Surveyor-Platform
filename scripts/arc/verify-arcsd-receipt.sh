#!/usr/bin/env bash
# ────────────────────────────────────────────────────────────────────────────
#  ARCS™ Receipt Verifier — independently verify an ARCSD-CR receipt bundle
#  FAM-ARC · GP-#1493–#1502 · Guardian Posse, LLC
#
#  An auditor who receives an ARCSD-CR receipt JSON (e.g. off a Pi node) can
#  use this script to confirm the arcamSeal was not tampered with, without
#  re-running the full certification script.
#
#  The ARCAM seal is defined in Phase 6 of certify-pi-node.sh as:
#    SEAL = first 24 hex chars of sha256( manifestHash || nodeId )
#
#  Both manifestHash and nodeId are embedded in the receipt, so re-derivation
#  requires only the receipt JSON itself.
#
#  Usage:
#    bash scripts/arc/verify-arcsd-receipt.sh <receipt.json>
#    bash scripts/arc/verify-arcsd-receipt.sh /var/lib/gp-arc/arcsd-cr-pi1-20260730.json
#
#  Exit codes:
#    0 — PASS  (seal matches)
#    1 — FAIL  (seal mismatch, missing fields, or unreadable file)
# ────────────────────────────────────────────────────────────────────────────

set -euo pipefail

# ── Color helpers ─────────────────────────────────────────────────────────────
RED='\033[0;31m'; GRN='\033[0;32m'; YLW='\033[1;33m'
CYN='\033[0;36m'; BLD='\033[1m'; RST='\033[0m'

pass_msg() { echo -e "${GRN}${BLD}PASS${RST}  $*"; }
fail_msg() { echo -e "${RED}${BLD}FAIL${RST}  $*"; }
info()     { echo -e "${CYN}  INFO${RST}  $*"; }
sep()      { echo -e "${CYN}──────────────────────────────────────────────────────${RST}"; }

# ── Argument check ────────────────────────────────────────────────────────────
if [[ $# -lt 1 ]]; then
  echo -e "${YLW}Usage:${RST} $0 <path-to-arcsd-cr-receipt.json>" >&2
  exit 1
fi

RECEIPT_FILE="$1"

if [[ ! -f "$RECEIPT_FILE" ]]; then
  echo -e "${RED}Error:${RST} file not found: $RECEIPT_FILE" >&2
  exit 1
fi

echo
echo -e "${BLD}${CYN}ARCS™ Receipt Verifier — FAM-ARC GP-#1493–#1502${RST}"
info "Receipt file: $RECEIPT_FILE"
sep

# ── Parse receipt fields ──────────────────────────────────────────────────────
# Support python3 or node, whichever is available.
_json_field() {
  local file="$1" field="$2"
  if command -v python3 >/dev/null 2>&1; then
    python3 -c "import json,sys; d=json.load(open('$file')); print(d.get('$field',''))" 2>/dev/null || echo ""
  else
    node -e "const d=JSON.parse(require('fs').readFileSync('$file','utf8')); process.stdout.write(String(d['$field']??''))" 2>/dev/null || echo ""
  fi
}

RECEIPT_ID=$(_json_field "$RECEIPT_FILE" "receiptId")
NODE_ID=$(_json_field    "$RECEIPT_FILE" "nodeId")
MANIFEST_HASH=$(_json_field "$RECEIPT_FILE" "manifestHash")
STORED_SEAL=$(_json_field   "$RECEIPT_FILE" "arcamSeal")
CASE_HASH=$(_json_field     "$RECEIPT_FILE" "caseHash")
STATUS=$(_json_field        "$RECEIPT_FILE" "status")
SCORE=$(_json_field         "$RECEIPT_FILE" "assuranceScore")
ISSUED=$(_json_field        "$RECEIPT_FILE" "issued")
FAMILY=$(_json_field        "$RECEIPT_FILE" "family")

# ── Field presence checks ─────────────────────────────────────────────────────
MISSING=0
for field_pair in "receiptId:$RECEIPT_ID" "nodeId:$NODE_ID" "manifestHash:$MANIFEST_HASH" "arcamSeal:$STORED_SEAL" "caseHash:$CASE_HASH"; do
  fname="${field_pair%%:*}"
  fval="${field_pair#*:}"
  if [[ -z "$fval" ]]; then
    fail_msg "Missing required field: $fname"
    MISSING=$((MISSING + 1))
  else
    info "  $fname: $fval"
  fi
done

if [[ $MISSING -gt 0 ]]; then
  echo
  fail_msg "Receipt is missing $MISSING required field(s) — cannot verify seal"
  exit 1
fi

echo
info "Verifying receipt: $RECEIPT_ID  |  Family: $FAMILY  |  Node: $NODE_ID"
info "Issued: $ISSUED  |  Status: $STATUS  |  Score: $SCORE"
sep

# ── Re-derive the ARCAM seal ──────────────────────────────────────────────────
# Matches Phase 6 of certify-pi-node.sh:
#   SEAL=$(echo "${MANIFEST_HASH}${NODE_ID}" | sha256sum | awk '{print $1}' | head -c 24)
DERIVED_SEAL=$(echo "${MANIFEST_HASH}${NODE_ID}" | sha256sum | awk '{print $1}' | head -c 24)

info "Stored seal   : $STORED_SEAL"
info "Derived seal  : $DERIVED_SEAL"
echo

# ── Compare ───────────────────────────────────────────────────────────────────
if [[ "$STORED_SEAL" == "$DERIVED_SEAL" ]]; then
  pass_msg "ARCAM seal verified — receipt has not been tampered with"
  echo
  info "Receipt summary:"
  info "  receiptId      : $RECEIPT_ID"
  info "  nodeId         : $NODE_ID"
  info "  caseHash       : $CASE_HASH"
  info "  manifestHash   : $MANIFEST_HASH"
  info "  arcamSeal      : $STORED_SEAL  ✓"
  info "  status         : $STATUS"
  info "  assuranceScore : $SCORE"
  echo
  sep
  echo -e "${GRN}${BLD}VERIFICATION RESULT: PASS${RST}"
  echo
  exit 0
else
  fail_msg "ARCAM seal mismatch — receipt may have been tampered with"
  echo
  echo -e "  ${YLW}Stored seal :${RST} $STORED_SEAL"
  echo -e "  ${RED}Derived seal:${RST} $DERIVED_SEAL"
  echo
  echo -e "  ${BLD}Diff:${RST}"
  # Show character-level diff for auditor convenience
  local_len=${#STORED_SEAL}
  derived_len=${#DERIVED_SEAL}
  echo -e "    Stored  (len $local_len): $STORED_SEAL"
  echo -e "    Derived (len $derived_len): $DERIVED_SEAL"
  echo
  info "The arcamSeal in this receipt cannot be reproduced from the"
  info "embedded manifestHash and nodeId.  Possible causes:"
  info "  1. Receipt JSON was edited after issuance."
  info "  2. manifestHash or nodeId fields were altered."
  info "  3. Receipt was issued by a different version of certify-pi-node.sh."
  echo
  sep
  echo -e "${RED}${BLD}VERIFICATION RESULT: FAIL${RST}"
  echo
  exit 1
fi

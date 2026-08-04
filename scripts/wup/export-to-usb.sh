#!/usr/bin/env bash
# =============================================================================
#  GP Air-Gap Bundle Export  (FAM-WUP air-gap extension)
#  Run at GP HQ on the build machine.  Produces a signed /gp-update/ directory
#  that can be copied to any USB stick and applied by any air-gapped Pi.
#
#  Usage:
#    bash scripts/wup/export-to-usb.sh \
#         --version 2.4.1 \
#         --bundle  .pi-bundle-cache.tar.gz \
#         --usb     /Volumes/GP-UPDATE \
#         [--type   security|system|feature|hotfix] \
#         [--notes  "Security patch for CVE-XXXX"] \
#         [--wl-id  all]
#
#  Environment (or set in .env.offline / shell):
#    RELAY_OPERATOR_KEY   shared HMAC key (provisioned on every Pi at install)
#
#  Output on USB:
#    <usb>/gp-update/
#      manifest.json     signed release metadata + full WUP receipt chain
#      gp-bundle.tar.gz  the GP application bundle (verbatim copy)
#      CHECKSUM          sha256 of gp-bundle.tar.gz (for manual verification)
#
#  Security model:
#    All 6 WUP receipts (WUPRL/WUPBM/WUPDS/WUPNN/WUPGF/WUPSD) are computed
#    with RELAY_OPERATOR_KEY — the same key provisioned on every Pi at install.
#    The Pi verifier re-derives each receipt and rejects any mismatch.
#    The bundle hash (SHA-256 of the tarball) additionally guards against
#    content tampering after export.
#
# =============================================================================

set -euo pipefail

# ── Colour helpers ────────────────────────────────────────────────────────────
GREEN='\033[0;32m'; CYAN='\033[0;36m'; AMBER='\033[0;33m'; RED='\033[0;31m'
BOLD='\033[1m'; RESET='\033[0m'
step()  { echo -e "\n${CYAN}${BOLD}▶ $*${RESET}"; }
ok()    { echo -e "${GREEN}  ✓ $*${RESET}"; }
warn()  { echo -e "${AMBER}  ⚠ $*${RESET}"; }
fail()  { echo -e "${RED}${BOLD}  ✗ $*${RESET}" >&2; exit 1; }

# ── Argument parsing ──────────────────────────────────────────────────────────
VERSION=""
BUNDLE_SRC=""
USB_MOUNT=""
UPDATE_TYPE="security"
NOTES=""
WL_ID="all"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --version|-v)   VERSION="$2";      shift 2 ;;
    --bundle|-b)    BUNDLE_SRC="$2";   shift 2 ;;
    --usb|-u)       USB_MOUNT="$2";    shift 2 ;;
    --type|-t)      UPDATE_TYPE="$2";  shift 2 ;;
    --notes|-n)     NOTES="$2";        shift 2 ;;
    --wl-id)        WL_ID="$2";        shift 2 ;;
    --dry-run)      DRY_RUN=1;         shift   ;;
    *) fail "Unknown argument: $1" ;;
  esac
done

DRY_RUN="${DRY_RUN:-0}"

# ── Validate inputs ───────────────────────────────────────────────────────────
[[ -z "$VERSION" ]] && fail "--version is required (e.g. 2.4.1)"
[[ -z "$BUNDLE_SRC" ]] && fail "--bundle is required (path to .tar.gz)"
[[ -z "$USB_MOUNT" ]] && fail "--usb is required (USB mount point, e.g. /Volumes/GP-UPDATE)"

echo "$VERSION" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+' || fail "--version must be semver (e.g. 2.4.1)"
echo "$UPDATE_TYPE" | grep -Eq '^(security|system|feature|hotfix)$' \
  || fail "--type must be security|system|feature|hotfix"

[[ -f "$BUNDLE_SRC" ]] || fail "Bundle not found: $BUNDLE_SRC"

# Resolve RELAY_OPERATOR_KEY from env or .env.offline
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${SCRIPT_DIR}/../../scripts/offline/.env.offline"
if [[ -z "${RELAY_OPERATOR_KEY:-}" && -f "$ENV_FILE" ]]; then
  # shellcheck disable=SC2046
  export $(grep -v '^#' "$ENV_FILE" | grep '^RELAY_OPERATOR_KEY=' | xargs) 2>/dev/null || true
fi
[[ -z "${RELAY_OPERATOR_KEY:-}" ]] && \
  fail "RELAY_OPERATOR_KEY not set — export it or put it in scripts/offline/.env.offline"

# ── Crypto helpers ────────────────────────────────────────────────────────────
hmac_sha256() {
  # hmac_sha256 <key> <data>
  printf '%s' "$2" | openssl dgst -sha256 -hmac "$1" 2>/dev/null | awk '{print $NF}'
}
sha256_str() {
  printf '%s' "$1" | openssl dgst -sha256 2>/dev/null | awk '{print $NF}'
}
sha256_file() {
  if command -v sha256sum &>/dev/null; then
    sha256sum "$1" | awk '{print $1}'
  else
    shasum -a 256 "$1" | awk '{print $1}'
  fi
}

# ── Compute bundle metadata ───────────────────────────────────────────────────
step "Reading bundle: $BUNDLE_SRC"
BUNDLE_HASH=$(sha256_file "$BUNDLE_SRC")
BUNDLE_SIZE_BYTES=$(wc -c < "$BUNDLE_SRC")
BUNDLE_SIZE_KB=$(( (BUNDLE_SIZE_BYTES + 1023) / 1024 ))
ok "SHA-256: $BUNDLE_HASH"
ok "Size:    ${BUNDLE_SIZE_KB} KB"

# ── Build WUP receipt chain (mirrors buildReleaseChain in wup.ts) ─────────────
step "Computing WUP receipt chain..."
K="$RELAY_OPERATOR_KEY"
TS=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
R_ID="WUP-$(echo "$VERSION" | tr '.' '-')-$(date +%s)"
OPERATOR="${GP_EXPORT_OPERATOR:-gp-airgap-export}"

WUPRL_CR=$(hmac_sha256 "$K" "WUPRL|${R_ID}|${VERSION}|${UPDATE_TYPE}|${WL_ID}|${TS}")
WUPBM_CR=$(hmac_sha256 "$K" "WUPBM|${BUNDLE_HASH}|${BUNDLE_SIZE_KB}|${WUPRL_CR}")
MANIFEST_HASH=$(sha256_str "${WUPRL_CR}|${WUPBM_CR}|${BUNDLE_HASH}")
WUPDS_CR=$(hmac_sha256 "$K" "WUPDS|${MANIFEST_HASH}|${OPERATOR}|${WUPBM_CR}")
WUPNN_CR=$(hmac_sha256 "$K" "WUPNN|${WL_ID}|all|${WUPDS_CR}")
WUPGF_CR=$(hmac_sha256 "$K" "WUPGF|${WUPRL_CR}|${WUPBM_CR}|${WUPDS_CR}|${WUPNN_CR}||||")
WUPSD_CR=$(sha256_str "${WUPGF_CR}|${BUNDLE_HASH}|${R_ID}|all")

ok "WUPRL-CR: ${WUPRL_CR:0:16}..."
ok "WUPBM-CR: ${WUPBM_CR:0:16}..."
ok "WUPGF-CR: ${WUPGF_CR:0:16}..."
ok "WUPSD-CR: ${WUPSD_CR:0:16}..."

# ── Write to USB ──────────────────────────────────────────────────────────────
OUT_DIR="${USB_MOUNT}/gp-update"

if [[ "$DRY_RUN" == "1" ]]; then
  warn "DRY RUN — would write to: $OUT_DIR"
  warn "  manifest.json  (releaseId=$R_ID  version=$VERSION  bundleHash=${BUNDLE_HASH:0:12}...)"
  warn "  gp-bundle.tar.gz  (${BUNDLE_SIZE_KB} KB)"
  warn "  CHECKSUM"
  echo -e "\n${GREEN}${BOLD}Dry-run complete — no files written.${RESET}"
  exit 0
fi

[[ -d "$USB_MOUNT" ]] || fail "USB mount point not found: $USB_MOUNT"

step "Writing to USB: $OUT_DIR"
mkdir -p "$OUT_DIR"

# manifest.json — human-readable + machine-verifiable
cat > "${OUT_DIR}/manifest.json" <<JSON
{
  "schema": "gp-wup-airgap-v1",
  "releaseId": "${R_ID}",
  "version": "${VERSION}",
  "updateType": "${UPDATE_TYPE}",
  "wlId": "${WL_ID}",
  "notes": $(printf '%s' "${NOTES}" | python3 -c "import sys,json; print(json.dumps(sys.stdin.read()))" 2>/dev/null || echo "\"\""),
  "bundleFile": "gp-bundle.tar.gz",
  "bundleHash": "${BUNDLE_HASH}",
  "bundleSizeKb": ${BUNDLE_SIZE_KB},
  "exportedAt": "${TS}",
  "exportedBy": "${OPERATOR}",
  "receipts": {
    "WUPRL-CR": "${WUPRL_CR}",
    "WUPBM-CR": "${WUPBM_CR}",
    "WUPDS-CR": "${WUPDS_CR}",
    "WUPNN-CR": "${WUPNN_CR}",
    "WUPGF-CR": "${WUPGF_CR}",
    "WUPSD-CR": "${WUPSD_CR}",
    "manifestHash": "${MANIFEST_HASH}"
  },
  "applyInstructions": "Insert USB into Pi. The usb-update-watcher service applies automatically. Manual: bash scripts/offline/usb-update-watcher.sh --once --usb-dir <mountpoint>/gp-update"
}
JSON
ok "manifest.json written"

# Copy bundle (preserve exact bytes — hash must match)
cp "$BUNDLE_SRC" "${OUT_DIR}/gp-bundle.tar.gz"
ok "gp-bundle.tar.gz copied (${BUNDLE_SIZE_KB} KB)"

# CHECKSUM for operator visual verification
echo "${BUNDLE_HASH}  gp-bundle.tar.gz" > "${OUT_DIR}/CHECKSUM"
ok "CHECKSUM written"

# ── Summary ───────────────────────────────────────────────────────────────────
echo ""
echo -e "${GREEN}${BOLD}══════════════════════════════════════════════════════${RESET}"
echo -e "${GREEN}${BOLD}  Air-gap bundle export COMPLETE${RESET}"
echo -e "${GREEN}${BOLD}══════════════════════════════════════════════════════${RESET}"
echo ""
echo "  Release ID : $R_ID"
echo "  Version    : $VERSION  ($UPDATE_TYPE)"
echo "  Bundle hash: $BUNDLE_HASH"
echo "  Written to : $OUT_DIR"
echo ""
echo "  Files on USB:"
ls -lh "${OUT_DIR}/"
echo ""
echo "  Next steps:"
echo "    1. Safely eject the USB stick"
echo "    2. Insert into air-gapped Pi (usb-update-watcher auto-applies)"
echo "    3. Confirm via: cat <pi-install-dir>/gp-update-audit.log"
echo "    4. When Pi is next online: bash scripts/wup/sync-pending-acks.sh"
echo ""

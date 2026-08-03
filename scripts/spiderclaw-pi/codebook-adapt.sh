#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  Guardian Posse — Nucleus Codec Codebook Adapter
#  Part of the Supercharged Deploy Suite (FAM-SPDS)
#
#  Reads a hw-profile.sh JSON output and selects or generates the optimal
#  GCQ codebook tier for the detected hardware, then writes it to the
#  standard .nucleus/codebook.json location.
#
#  Tiers:
#    lite     — <2 GB RAM, no crypto offload  → minimal 16-entry codebook
#    standard — 2–6 GB RAM or crypto offload  → balanced domain-tuned codebook
#    turbo    — >6 GB + AES+SHA2 offload      → high-entropy max-compression
#
#  Usage (as root, from the install dir):
#    sudo bash codebook-adapt.sh [--profile /tmp/gp-hw-profile.json]
#                                [--repo-root /opt/spiderclaw]
#                                [--force-tier lite|standard|turbo]
#                                [--codebooks-dir ./codebooks]
#                                [--build-from-source]   # requires pnpm + neurpac-sdk
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROFILE_FILE="/tmp/gp-hw-profile.json"
REPO_ROOT="${REPO_ROOT:-/opt/spiderclaw}"
CODEBOOKS_DIR="${SCRIPT_DIR}/codebooks"
FORCE_TIER=""
BUILD_FROM_SOURCE=false
RECEIPT_DIR="${GP_RECEIPT_DIR:-/var/gp/receipts}"

for arg in "$@"; do
  case "$arg" in
    --profile=*)         PROFILE_FILE="${arg#--profile=}" ;;
    --repo-root=*)       REPO_ROOT="${arg#--repo-root=}" ;;
    --codebooks-dir=*)   CODEBOOKS_DIR="${arg#--codebooks-dir=}" ;;
    --force-tier=*)      FORCE_TIER="${arg#--force-tier=}" ;;
    --build-from-source) BUILD_FROM_SOURCE=true ;;
  esac
done

RED='\033[0;31m'; GREEN='\033[0;32m'; AMBER='\033[0;33m'
CYAN='\033[0;36m'; BOLD='\033[1m'; RESET='\033[0m'

log()  { echo -e "${CYAN}${BOLD}[codebook-adapt]${RESET} $*"; }
ok()   { echo -e "${GREEN}  ✓ $*${RESET}"; }
warn() { echo -e "${AMBER}  ⚠ $*${RESET}"; }
die()  { echo -e "${RED}  ✗ $*${RESET}" >&2; exit 1; }

NUCLEUS_DIR="$REPO_ROOT/.nucleus"
OUTPUT_CODEBOOK="$NUCLEUS_DIR/codebook.json"
OUTPUT_RECEIPT="$NUCLEUS_DIR/codebook-profile.json"

mkdir -p "$NUCLEUS_DIR"

log "Guardian Posse — Nucleus Codec Codebook Adapter"

# ── 1. Read hardware profile ──────────────────────────────────────────────────
if [ -n "$FORCE_TIER" ]; then
  HW_TIER="$FORCE_TIER"
  HW_RAM_MB=0
  HW_CRYPTO_OFFLOAD="false"
  HW_NIC_SPEED=0
  PI_SERIAL="unknown"
  PI_MODEL="unknown"
  log "Tier forced via --force-tier: $HW_TIER"
elif [ -f "$PROFILE_FILE" ]; then
  HW_TIER=$(python3 -c "import json,sys; d=json.load(open('$PROFILE_FILE')); print(d['derived']['hwTier'])" 2>/dev/null || echo "standard")
  HW_RAM_MB=$(python3 -c "import json,sys; d=json.load(open('$PROFILE_FILE')); print(d['memory']['totalMb'])" 2>/dev/null || echo "0")
  HW_CRYPTO_OFFLOAD=$(python3 -c "import json,sys; d=json.load(open('$PROFILE_FILE')); print(str(d['crypto']['offload']).lower())" 2>/dev/null || echo "false")
  HW_NIC_SPEED=$(python3 -c "import json,sys; d=json.load(open('$PROFILE_FILE')); print(d['nic']['speedMbps'])" 2>/dev/null || echo "0")
  PI_SERIAL=$(python3 -c "import json,sys; d=json.load(open('$PROFILE_FILE')); print(d['piSerial'])" 2>/dev/null || echo "unknown")
  PI_MODEL=$(python3 -c "import json,sys; d=json.load(open('$PROFILE_FILE')); print(d['piModel'])" 2>/dev/null || echo "unknown")
  log "Hardware profile loaded: tier=$HW_TIER  RAM=${HW_RAM_MB}MB  crypto=$HW_CRYPTO_OFFLOAD  NIC=${HW_NIC_SPEED}Mbps"
else
  warn "No hardware profile found at $PROFILE_FILE — defaulting to standard tier"
  HW_TIER="standard"
  HW_RAM_MB=0
  HW_CRYPTO_OFFLOAD="false"
  HW_NIC_SPEED=0
  PI_SERIAL="unknown"
  PI_MODEL="unknown"
fi

# Validate tier value
case "$HW_TIER" in
  lite|standard|turbo) ;;
  *) warn "Unknown tier '$HW_TIER' — falling back to standard"; HW_TIER="standard" ;;
esac

ok "Selected codebook tier: $HW_TIER"

# ── 2. Try to copy pre-built codebook for this tier ───────────────────────────
PREBUILT_PATH="${CODEBOOKS_DIR}/${HW_TIER}.json"
ADAPTED=false

if [ -f "$PREBUILT_PATH" ] && [ "$BUILD_FROM_SOURCE" = "false" ]; then
  log "Using pre-built codebook: $PREBUILT_PATH"

  # Validate entry count before copying
  ENTRY_COUNT=$(python3 -c "
import json, sys
d = json.load(open('$PREBUILT_PATH'))
print(len(d.get('entries', [])))
" 2>/dev/null || echo "0")

  if [ "$ENTRY_COUNT" -ne 16 ]; then
    warn "Pre-built codebook has $ENTRY_COUNT entries (expected 16) — will build from source"
  else
    cp "$PREBUILT_PATH" "$OUTPUT_CODEBOOK"
    ok "Pre-built codebook copied: $ENTRY_COUNT entries"
    ADAPTED=true
  fi
fi

# ── 3. Fall back to building from source ──────────────────────────────────────
if [ "$ADAPTED" = "false" ]; then
  log "Building codebook from source (tier=$HW_TIER)..."

  BUILD_SCRIPT=""
  for candidate in \
      "${REPO_ROOT}/scripts/offline/build-codebook.sh" \
      "${SCRIPT_DIR}/../offline/build-codebook.sh" \
      "/opt/spiderclaw/scripts/offline/build-codebook.sh"; do
    [ -f "$candidate" ] && BUILD_SCRIPT="$candidate" && break
  done

  if [ -z "$BUILD_SCRIPT" ]; then
    die "Cannot find build-codebook.sh and no pre-built codebook available for tier '$HW_TIER'"
  fi

  log "Found build script: $BUILD_SCRIPT"
  REPO_ROOT="$REPO_ROOT" bash "$BUILD_SCRIPT"

  if [ ! -f "$OUTPUT_CODEBOOK" ]; then
    die "build-codebook.sh ran but $OUTPUT_CODEBOOK was not produced"
  fi
  ok "Source-built codebook written: $OUTPUT_CODEBOOK"
  ADAPTED=true
fi

# ── 4. Final validation ───────────────────────────────────────────────────────
FINAL_COUNT=$(python3 -c "
import json, sys
d = json.load(open('$OUTPUT_CODEBOOK'))
print(len(d.get('entries', [])))
" 2>/dev/null || echo "0")

if [ "$FINAL_COUNT" -ne 16 ]; then
  die "Codebook validation failed — $FINAL_COUNT entries (need 16)"
fi
ok "Codebook validated: 16 entries"

# ── 5. Write codebook-profile receipt (CBAD-CR) ───────────────────────────────
mkdir -p "$RECEIPT_DIR"
ADAPT_TS="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
CODEBOOK_HASH=$(sha256sum "$OUTPUT_CODEBOOK" 2>/dev/null | awk '{print $1}' || shasum -a 256 "$OUTPUT_CODEBOOK" 2>/dev/null | awk '{print $1}' || echo "unavailable")

RECEIPT_CONTENT=$(cat <<EOF
{
  "schema": "CBAD-CR",
  "invention": "FAM-SPDS / GP Supercharged Deploy Suite",
  "adaptedAt": "$ADAPT_TS",
  "node": "$(hostname)",
  "piSerial": "$PI_SERIAL",
  "piModel": "$PI_MODEL",
  "hwTier": "$HW_TIER",
  "hwRamMb": $HW_RAM_MB,
  "hwCryptoOffload": $HW_CRYPTO_OFFLOAD,
  "hwNicSpeedMbps": $HW_NIC_SPEED,
  "codebookPath": "$OUTPUT_CODEBOOK",
  "codebookHash": "$CODEBOOK_HASH",
  "codebookEntries": $FINAL_COUNT,
  "sourceMethod": "$([ '$ADAPTED' = 'true' ] && echo 'prebuilt' || echo 'source-build')",
  "prebuiltPath": "$PREBUILT_PATH"
}
EOF
)

echo "$RECEIPT_CONTENT" > "$OUTPUT_RECEIPT"
cp "$OUTPUT_RECEIPT" "$RECEIPT_DIR/cbad-cr-$(date -u +%Y%m%dT%H%M%SZ).json"
ok "CBAD-CR receipt written: $OUTPUT_RECEIPT"

echo ""
echo -e "${BOLD}  ┌─ Codebook Adaptation Summary ─────────────────┐${RESET}"
printf "  │  %-20s %-26s│\n" "Tier:"     "$HW_TIER"
printf "  │  %-20s %-26s│\n" "Entries:"  "$FINAL_COUNT"
printf "  │  %-20s %-26s│\n" "Output:"   "$OUTPUT_CODEBOOK"
printf "  │  %-20s %-26s│\n" "Hash:"     "${CODEBOOK_HASH:0:24}..."
echo -e "  └────────────────────────────────────────────────┘"

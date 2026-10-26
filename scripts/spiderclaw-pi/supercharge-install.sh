#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  Guardian Posse — Supercharged Pi Install Orchestrator
#  FAM-SPDS · GP Supercharged Deploy Suite
#
#  Master orchestration script.  Runs every stage of the supercharged deploy
#  in order, producing a fully hardened, network-configured, codebook-optimised
#  Pi node with no hub or distributed architecture required.
#
#  Stages:
#    1. HARDWARE PROFILE   — deep Pi fingerprint → /tmp/gp-hw-profile.json
#    2. CODEBOOK ADAPT     — select/build optimal GCQ codebook for this Pi
#    3. BASE INSTALL       — run standard install.sh with codebook + profile
#    4. NET DISCOVER       — map switches / routers / firewalls / APs
#    5. NET AUTOCONFIG     — push GP hardening to discovered devices
#    6. PATCH MANAGER      — install systemd timer for standalone patch scans
#    7. SDEP RECEIPT       — emit sovereign deployment CRTA receipt
#
#  Usage (as root):
#    sudo bash supercharge-install.sh [options]
#
#  Key flags:
#    --auto-net              Skip confirmation before net-autoconfig (unattended)
#    --skip-net              Skip network discovery + autoconfig entirely
#    --patch-source <src>    Patch source: usb | lan=<path> | url=<https>  (default: usb)
#    --pi-tier <tier>        Override tier: home|enterprise|ot|nuclear  (default: auto)
#    --force-cb-tier <tier>  Force codebook tier: lite|standard|turbo
#    --api-only              Skip web app builds in base install
#    --dry-run-net           Dry-run net-autoconfig (discover but don't push)
#    --repo-root <path>      Path to spiderclaw install/repo root
#    --skip-base-install     Skip base install.sh (useful if already installed)
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="${REPO_ROOT:-/opt/spiderclaw}"
AUTO_NET=false
SKIP_NET=false
PATCH_SOURCE="usb"
PI_TIER_OVERRIDE=""
FORCE_CB_TIER=""
API_ONLY=false
DRY_RUN_NET=false
SKIP_BASE_INSTALL=false
STANDALONE_EXTRACTED_ROOT=""
LOG_FILE="/var/log/gp-supercharge-install.log"
RECEIPT_DIR="${GP_RECEIPT_DIR:-/var/gp/receipts}"

for arg in "$@"; do
  case "$arg" in
    --auto-net)             AUTO_NET=true ;;
    --skip-net)             SKIP_NET=true ;;
    --patch-source=*)       PATCH_SOURCE="${arg#--patch-source=}" ;;
    --pi-tier=*)            PI_TIER_OVERRIDE="${arg#--pi-tier=}" ;;
    --force-cb-tier=*)      FORCE_CB_TIER="${arg#--force-cb-tier=}" ;;
    --api-only)             API_ONLY=true ;;
    --dry-run-net)          DRY_RUN_NET=true ;;
    --repo-root=*)          REPO_ROOT="${arg#--repo-root=}" ;;
    --standalone-extracted=*) STANDALONE_EXTRACTED_ROOT="${arg#--standalone-extracted=}" ;;
    --skip-base-install)    SKIP_BASE_INSTALL=true ;;
  esac
done

RED='\033[0;31m'; GREEN='\033[0;32m'; AMBER='\033[0;33m'
CYAN='\033[0;36m'; BLUE='\033[0;34m'; BOLD='\033[1m'; RESET='\033[0m'

banner() {
  echo ""
  echo -e "${BLUE}${BOLD}╔══════════════════════════════════════════════════════════════╗${RESET}"
  printf "${BLUE}${BOLD}║  %-60s║${RESET}\n" "$*"
  echo -e "${BLUE}${BOLD}╚══════════════════════════════════════════════════════════════╝${RESET}"
  echo ""
}
stage()  { echo -e "\n${CYAN}${BOLD}▶▶ STAGE: $*${RESET}"; echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) [STAGE] $*" >> "$LOG_FILE" 2>/dev/null || true; }
ok()     { echo -e "${GREEN}  ✓ $*${RESET}"; echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) [OK]    $*" >> "$LOG_FILE" 2>/dev/null || true; }
warn()   { echo -e "${AMBER}  ⚠ $*${RESET}"; echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) [WARN]  $*" >> "$LOG_FILE" 2>/dev/null || true; }
die()    { echo -e "${RED}  ✗ $*${RESET}" >&2; echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) [ERR]   $*" >> "$LOG_FILE" 2>/dev/null || true; exit 1; }
confirm(){ echo -e "${AMBER}  ? $*${RESET}"; read -r -p "    Proceed? [y/N] " RESP; [[ "${RESP,,}" == "y" ]]; }

mkdir -p "$RECEIPT_DIR" "$(dirname "$LOG_FILE")"
DEPLOY_START="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

banner "Guardian Posse Supercharged Pi Installer  v1.0"
echo -e "  ${BOLD}FAM-SPDS${RESET} — Standalone · Self-Governing · Hardware-Adaptive"
echo ""
echo -e "  auto-net:      $AUTO_NET"
echo -e "  patch-source:  $PATCH_SOURCE"
echo -e "  tier-override: ${PI_TIER_OVERRIDE:-auto-detect}"
echo -e "  dry-run-net:   $DRY_RUN_NET"
echo ""

[ "$(id -u)" -eq 0 ] || die "Run as root: sudo bash supercharge-install.sh"
if [ -n "$STANDALONE_EXTRACTED_ROOT" ]; then
  [ -d "$STANDALONE_EXTRACTED_ROOT" ] || die "standalone extracted bundle root is missing"
  STANDALONE_EXTRACTED_ROOT="$(cd "$STANDALONE_EXTRACTED_ROOT" && pwd)"
  [ -f "$STANDALONE_EXTRACTED_ROOT/standalone/scripts/verify-pi1-tool-inventory.sh" ] ||
    die "standalone inventory verifier is missing"
  bash "$STANDALONE_EXTRACTED_ROOT/standalone/scripts/verify-pi1-tool-inventory.sh" \
    --bundle-root "$STANDALONE_EXTRACTED_ROOT" ||
    die "standalone bundle inventory verification failed"
fi

# ── Track stage timing ─────────────────────────────────────────────────────────
declare -A STAGE_STATUS
STAGE_NAMES=("hw-profile" "codebook-adapt" "base-install" "local-governance" "net-discover" "net-autoconfig" "patch-timer" "sdep-receipt")
for s in "${STAGE_NAMES[@]}"; do STAGE_STATUS[$s]="pending"; done
STAGE_STATUS[local-governance]="not-applicable"

_mark_stage() { STAGE_STATUS[$1]="$2"; }

# ── STAGE 1: Hardware Profile ─────────────────────────────────────────────────
stage "1/7 — Hardware Profile"

HW_PROFILE_SCRIPT="${SCRIPT_DIR}/hw-profile.sh"
[ -f "$HW_PROFILE_SCRIPT" ] || die "hw-profile.sh not found at $HW_PROFILE_SCRIPT"

# Capture both the JSON output file path and the KEY=VALUE export lines
HW_ENV_VARS=$(bash "$HW_PROFILE_SCRIPT" --output /tmp/gp-hw-profile.json 2>/dev/null | grep '^GP_HW_')
eval "$HW_ENV_VARS" 2>/dev/null || true

HW_TIER="${GP_HW_TIER:-standard}"
TOTAL_RAM_MB="${GP_HW_TOTAL_RAM_MB:-0}"
CRYPTO_OFFLOAD="${GP_HW_CRYPTO_OFFLOAD:-false}"
PI_MODEL_STR="${GP_HW_PI_MODEL:-unknown}"
PI_SERIAL="${GP_HW_PI_SERIAL:-unknown}"

ok "Hardware tier: $HW_TIER  RAM: ${TOTAL_RAM_MB} MB  Crypto: $CRYPTO_OFFLOAD"
ok "Board: $PI_MODEL_STR  Serial: $PI_SERIAL"
_mark_stage "hw-profile" "done"

# ── STAGE 2: Codebook Adaptation ──────────────────────────────────────────────
stage "2/7 — Codebook Adaptation"

CB_ADAPT_SCRIPT="${SCRIPT_DIR}/codebook-adapt.sh"
[ -f "$CB_ADAPT_SCRIPT" ] || die "codebook-adapt.sh not found at $CB_ADAPT_SCRIPT"

CB_ARGS="--profile=/tmp/gp-hw-profile.json --repo-root=${REPO_ROOT} --codebooks-dir=${SCRIPT_DIR}/codebooks"
[ -n "$FORCE_CB_TIER" ] && CB_ARGS="$CB_ARGS --force-tier=${FORCE_CB_TIER}"

bash "$CB_ADAPT_SCRIPT" $CB_ARGS
ok "Codebook adapted for tier: ${FORCE_CB_TIER:-$HW_TIER}"
_mark_stage "codebook-adapt" "done"

# ── STAGE 3: Base Install ─────────────────────────────────────────────────────
stage "3/7 — Base Install"

if $SKIP_BASE_INSTALL; then
  warn "Skipping base install (--skip-base-install)"
  _mark_stage "base-install" "skipped"
else
  BASE_INSTALL_SCRIPT="${SCRIPT_DIR}/install.sh"
  [ -f "$BASE_INSTALL_SCRIPT" ] || die "install.sh not found at $SCRIPT_DIR/install.sh"

  # Auto-select pi-tier from hardware profile if not overridden
  if [ -z "$PI_TIER_OVERRIDE" ]; then
    if   [ "$TOTAL_RAM_MB" -ge 7000 ] && [ "$CRYPTO_OFFLOAD" = "true" ]; then PI_TIER_OVERRIDE="nuclear"
    elif [ "$TOTAL_RAM_MB" -ge 4000 ]; then PI_TIER_OVERRIDE="ot"
    elif [ "$TOTAL_RAM_MB" -ge 2000 ]; then PI_TIER_OVERRIDE="enterprise"
    else PI_TIER_OVERRIDE="home"
    fi
    ok "Auto-selected Pi tier: $PI_TIER_OVERRIDE (from hardware profile)"
  fi

  # Derive recommended Ollama model
  RECOMMENDED_MODEL=$(python3 -c "
import json, sys
d = json.load(open('/tmp/gp-hw-profile.json'))
print(d['derived']['recommendedOllamaModel'])
" 2>/dev/null || echo "llama3.2:3b")

  INSTALL_ARGS=(--model="$RECOMMENDED_MODEL")
  $API_ONLY && INSTALL_ARGS+=(--api-only)
  [ -n "$STANDALONE_EXTRACTED_ROOT" ] &&
    INSTALL_ARGS+=(--standalone-extracted="$STANDALONE_EXTRACTED_ROOT")

  GP_DEPLOY_TIER="$PI_TIER_OVERRIDE" bash "$BASE_INSTALL_SCRIPT" "${INSTALL_ARGS[@]}"
  ok "Base install complete (tier=$PI_TIER_OVERRIDE  model=$RECOMMENDED_MODEL)"
  _mark_stage "base-install" "done"
fi

# Pi 1 standalone delivery must exercise its local verifier and hosted harness.
# This is a bounded source check, not service installation or device admission.
if [ -n "$STANDALONE_EXTRACTED_ROOT" ]; then
  stage "Pi 1 — Local VeriGate and GP_RTOS hosted check"
  LOCAL_CHECK="$REPO_ROOT/dist/pi1-governance/qualify.mjs"
  [ -f "$LOCAL_CHECK" ] || die "Required Pi 1 governance runtime is missing"
  mkdir -p "$RECEIPT_DIR"
  LOCAL_REPORT="$(mktemp "$RECEIPT_DIR/pi1-governance.XXXXXX")"
  chmod 600 "$LOCAL_REPORT"
  if ! node "$LOCAL_CHECK" --check >"$LOCAL_REPORT"; then
    die "Pi 1 local governance check failed; retained report: $LOCAL_REPORT"
  fi
  ok "Local hosted checks passed; NOT native RTOS acceptance. Report: $LOCAL_REPORT"
  _mark_stage "local-governance" "done"
fi

# ── STAGE 4: Network Discovery ────────────────────────────────────────────────
stage "4/7 — Network Discovery"

if $SKIP_NET; then
  warn "Skipping network stages (--skip-net)"
  _mark_stage "net-discover" "skipped"
  _mark_stage "net-autoconfig" "skipped"
else
  NET_DISCOVER_SCRIPT="${SCRIPT_DIR}/net-discover.sh"
  [ -f "$NET_DISCOVER_SCRIPT" ] || die "net-discover.sh not found"

  bash "$NET_DISCOVER_SCRIPT" --output=/tmp/gp-net-inventory.json \
    --snmp-community="${SNMP_COMMUNITY:-public}"

  DEVICE_COUNT=$(python3 -c "import json; print(json.load(open('/tmp/gp-net-inventory.json'))['deviceCount'])" 2>/dev/null || echo "0")
  ok "Network inventory: $DEVICE_COUNT devices discovered"
  _mark_stage "net-discover" "done"

  # ── STAGE 5: Network Auto-Configuration ────────────────────────────────────
  stage "5/7 — Network Auto-Configuration"

  NET_AUTOCONFIG_SCRIPT="${SCRIPT_DIR}/net-autoconfig.sh"
  [ -f "$NET_AUTOCONFIG_SCRIPT" ] || die "net-autoconfig.sh not found"

  MANAGED_COUNT=$(python3 -c "
import json
d = json.load(open('/tmp/gp-net-inventory.json'))
print(sum(1 for x in d['devices'] if x['class'] in ('switch','router','firewall','ap')))
" 2>/dev/null || echo "0")

  if [ "$MANAGED_COUNT" -eq 0 ]; then
    ok "No managed network devices found — net-autoconfig skipped"
    _mark_stage "net-autoconfig" "skipped"
  else
    echo ""
    echo -e "  ${BOLD}$MANAGED_COUNT managed network device(s) discovered.${RESET}"
    echo -e "  Net-autoconfig will push GP-hardened config to:"
    python3 -c "
import json
d = json.load(open('/tmp/gp-net-inventory.json'))
for x in d['devices']:
    if x['class'] in ('switch','router','firewall','ap'):
        print(f\"    {x['ip']:16s} {x['class']:10s} {x.get('vendor','unknown')}\")
" 2>/dev/null || true
    echo ""

    RUN_AUTOCONFIG=false
    if $AUTO_NET; then
      ok "Auto-net enabled — proceeding without prompt"
      RUN_AUTOCONFIG=true
    elif $DRY_RUN_NET; then
      ok "Dry-run-net enabled — will simulate without pushing"
      RUN_AUTOCONFIG=true
    else
      if confirm "Push GP network hardening to $MANAGED_COUNT device(s)?"; then
        RUN_AUTOCONFIG=true
      else
        warn "Net-autoconfig skipped by operator"
        _mark_stage "net-autoconfig" "skipped"
      fi
    fi

    if $RUN_AUTOCONFIG; then
      AUTOCONFIG_FLAGS="--inventory=/tmp/gp-net-inventory.json --pi-tier=${PI_TIER_OVERRIDE:-enterprise}"
      $DRY_RUN_NET && AUTOCONFIG_FLAGS="$AUTOCONFIG_FLAGS --dry-run"
      [ -n "${SSH_USER:-}" ] && AUTOCONFIG_FLAGS="$AUTOCONFIG_FLAGS --ssh-user=${SSH_USER}"
      [ -n "${SSH_KEY:-}" ]  && AUTOCONFIG_FLAGS="$AUTOCONFIG_FLAGS --ssh-key=${SSH_KEY}"

      bash "$NET_AUTOCONFIG_SCRIPT" $AUTOCONFIG_FLAGS
      ok "Net-autoconfig complete"
      _mark_stage "net-autoconfig" "done"
    fi
  fi
fi

# ── STAGE 6: Patch Manager Timer ─────────────────────────────────────────────
stage "6/7 — Patch Manager Timer"

PATCH_MANAGER_SCRIPT="${SCRIPT_DIR}/patch-manager.sh"
if [ -f "$PATCH_MANAGER_SCRIPT" ]; then
  # Write the patch source into the env file so the timer picks it up
  ENV_FILE="${REPO_ROOT}/.env.offline"
  if [ -f "$ENV_FILE" ]; then
    if grep -q '^GP_PATCH_SOURCE=' "$ENV_FILE" 2>/dev/null; then
      sed -i "s|^GP_PATCH_SOURCE=.*|GP_PATCH_SOURCE=${PATCH_SOURCE}|" "$ENV_FILE"
    else
      echo "GP_PATCH_SOURCE=${PATCH_SOURCE}" >> "$ENV_FILE"
    fi
    ok "GP_PATCH_SOURCE=$PATCH_SOURCE written to $ENV_FILE"
  fi

  bash "$PATCH_MANAGER_SCRIPT" --install-timer --install-dir="$REPO_ROOT" --port="${GP_PORT:-8080}"
  ok "Patch manager timer installed (source=$PATCH_SOURCE)"
  _mark_stage "patch-timer" "done"
else
  warn "patch-manager.sh not found — timer not installed"
  _mark_stage "patch-timer" "skipped"
fi

# ── STAGE 7: Sovereign Deployment Receipt (SDEP-CR) ──────────────────────────
stage "7/7 — Sovereign Deployment Receipt"

DEPLOY_END="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
CODEBOOK_HASH=$(sha256sum "${REPO_ROOT}/.nucleus/codebook.json" 2>/dev/null | awk '{print $1}' \
  || shasum -a 256 "${REPO_ROOT}/.nucleus/codebook.json" 2>/dev/null | awk '{print $1}' \
  || echo "unavailable")

# Build stage summary
STAGE_SUMMARY=""
for s in "${STAGE_NAMES[@]}"; do
  STAGE_SUMMARY="${STAGE_SUMMARY}\"$s\": \"${STAGE_STATUS[$s]}\", "
done
STAGE_SUMMARY="${STAGE_SUMMARY%, }"

NET_INVENTORY_EMBEDDED="null"
if [ -f "/tmp/gp-net-inventory.json" ]; then
  DEVICE_COUNT=$(python3 -c "import json; print(json.load(open('/tmp/gp-net-inventory.json'))['deviceCount'])" 2>/dev/null || echo "0")
  NET_INVENTORY_EMBEDDED="{\"deviceCount\": $DEVICE_COUNT, \"inventoryFile\": \"/tmp/gp-net-inventory.json\"}"
fi

SDEP_RECEIPT="$RECEIPT_DIR/sdep-cr-$(date -u +%Y%m%dT%H%M%SZ).json"
cat > "$SDEP_RECEIPT" <<EOF
{
  "schema": "SDEP-CR",
  "invention": "FAM-SPDS / GP Supercharged Standalone Deploy Suite",
  "deployedAt": "$DEPLOY_END",
  "deployStartedAt": "$DEPLOY_START",
  "node": "$(hostname)",
  "piSerial": "$PI_SERIAL",
  "piModel": "$PI_MODEL_STR",
  "hwTier": "$HW_TIER",
  "hwRamMb": $TOTAL_RAM_MB,
  "hwCryptoOffload": $CRYPTO_OFFLOAD,
  "piTier": "${PI_TIER_OVERRIDE:-auto}",
  "codebookHash": "$CODEBOOK_HASH",
  "patchSource": "$PATCH_SOURCE",
  "autoNet": $AUTO_NET,
  "dryRunNet": $DRY_RUN_NET,
  "networkInventory": $NET_INVENTORY_EMBEDDED,
  "stages": { $STAGE_SUMMARY }
}
EOF

ok "SDEP-CR receipt: $SDEP_RECEIPT"
_mark_stage "sdep-receipt" "done"

# ── Final summary ─────────────────────────────────────────────────────────────
echo ""
echo -e "${GREEN}${BOLD}╔══════════════════════════════════════════════════════════════╗${RESET}"
echo -e "${GREEN}${BOLD}║  GP Supercharged Deploy — COMPLETE                          ║${RESET}"
echo -e "${GREEN}${BOLD}╚══════════════════════════════════════════════════════════════╝${RESET}"
echo ""
printf "  %-26s %s\n" "Board:"            "$PI_MODEL_STR"
printf "  %-26s %s\n" "Hardware tier:"    "$HW_TIER"
printf "  %-26s %s\n" "Pi tier:"          "${PI_TIER_OVERRIDE:-auto}"
printf "  %-26s %s\n" "Codebook:"         "${FORCE_CB_TIER:-$HW_TIER} (hash: ${CODEBOOK_HASH:0:16}...)"
printf "  %-26s %s\n" "Patch source:"     "$PATCH_SOURCE"
printf "  %-26s %s\n" "Network hardening:" "${STAGE_STATUS[net-autoconfig]}"
printf "  %-26s %s\n" "SDEP receipt:"     "$SDEP_RECEIPT"
echo ""
echo -e "  ${BOLD}Stages:${RESET}"
for s in "${STAGE_NAMES[@]}"; do
  STATUS="${STAGE_STATUS[$s]}"
  case "$STATUS" in
    done)    printf "    ${GREEN}✓${RESET} %-18s %s\n" "$s" "$STATUS" ;;
    skipped) printf "    ${AMBER}−${RESET} %-18s %s\n" "$s" "$STATUS" ;;
    *)       printf "    ${RED}✗${RESET} %-18s %s\n"   "$s" "$STATUS" ;;
  esac
done
echo ""
echo -e "  ${CYAN}This Pi is now fully self-governing.${RESET}"
echo -e "  ${CYAN}No hub or relay required for ongoing operation.${RESET}"
echo ""

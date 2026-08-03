#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  Guardian Posse — Pi Hardware Profiler
#  Part of the Supercharged Deploy Suite (FAM-SPDS)
#
#  Performs a deep hardware fingerprint of the host Pi and emits a JSON
#  profile consumed by codebook-adapt.sh, net-discover.sh, and the master
#  supercharge-install.sh orchestrator.
#
#  Usage (as root):
#    sudo bash hw-profile.sh [--output /path/to/profile.json] [--quiet]
#
#  Output: /tmp/gp-hw-profile.json  (or --output path)
#  Returns 0 on success; non-zero on critical detection failure.
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OUTPUT_FILE="/tmp/gp-hw-profile.json"
QUIET=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    --output=*) OUTPUT_FILE="${1#--output=}" ;;
    --output)   shift; OUTPUT_FILE="$1" ;;
    --quiet)    QUIET=true ;;
  esac
  shift
done

RED='\033[0;31m'; GREEN='\033[0;32m'; AMBER='\033[0;33m'
CYAN='\033[0;36m'; BOLD='\033[1m'; RESET='\033[0m'

log()  { $QUIET || echo -e "${CYAN}${BOLD}[hw-profile]${RESET} $*"; }
ok()   { $QUIET || echo -e "${GREEN}  ✓ $*${RESET}"; }
warn() { $QUIET || echo -e "${AMBER}  ⚠ $*${RESET}"; }
die()  { echo -e "${RED}  ✗ $*${RESET}" >&2; exit 1; }

log "Guardian Posse — Pi Hardware Profiler"
log "Output: $OUTPUT_FILE"

# ── 1. Architecture & kernel ──────────────────────────────────────────────────
ARCH=$(uname -m)
KERNEL=$(uname -r)
OS_ID=$(grep -m1 '^ID=' /etc/os-release 2>/dev/null | cut -d= -f2 | tr -d '"' || echo "unknown")
OS_VERSION=$(grep -m1 '^VERSION_ID=' /etc/os-release 2>/dev/null | cut -d= -f2 | tr -d '"' || echo "unknown")
log "Arch: $ARCH  Kernel: $KERNEL  OS: $OS_ID $OS_VERSION"

# ── 2. CPU ────────────────────────────────────────────────────────────────────
CPU_MODEL=$(grep -m1 '^model name\|^Model name\|^Processor' /proc/cpuinfo 2>/dev/null \
  | cut -d: -f2 | xargs || echo "unknown")
CPU_CORES=$(nproc 2>/dev/null || grep -c '^processor' /proc/cpuinfo 2>/dev/null || echo "1")
CPU_MAX_MHZ=$(grep -m1 'cpu MHz\|BogoMIPS' /proc/cpuinfo 2>/dev/null \
  | awk '{printf "%d", $NF}' || echo "0")

# Pi-specific board model
PI_MODEL=$(grep -m1 '^Model' /proc/cpuinfo 2>/dev/null \
  | cut -d: -f2 | xargs || echo "unknown")
PI_REVISION=$(grep -m1 '^Revision' /proc/cpuinfo 2>/dev/null \
  | cut -d: -f2 | xargs || echo "unknown")
PI_SERIAL=$(grep -m1 '^Serial' /proc/cpuinfo 2>/dev/null \
  | cut -d: -f2 | xargs || echo "unknown")

ok "CPU: $CPU_MODEL ($CPU_CORES cores @ ~${CPU_MAX_MHZ} MHz)"
ok "Board: $PI_MODEL  Rev: $PI_REVISION"

# ── 3. RAM ────────────────────────────────────────────────────────────────────
TOTAL_RAM_MB=$(awk '/MemTotal/{printf "%d", $2/1024}' /proc/meminfo)
AVAILABLE_RAM_MB=$(awk '/MemAvailable/{printf "%d", $2/1024}' /proc/meminfo)
ok "RAM: ${TOTAL_RAM_MB} MB total / ${AVAILABLE_RAM_MB} MB available"

# ── 4. Crypto hardware acceleration ───────────────────────────────────────────
HAS_AES="false"
HAS_SHA1="false"
HAS_SHA2="false"
HAS_NEON="false"
HAS_SVE="false"
CRYPTO_FLAGS=""

CPU_FLAGS=$(grep -m1 '^Features\|^flags' /proc/cpuinfo 2>/dev/null | cut -d: -f2 || echo "")
if echo "$CPU_FLAGS" | grep -qw 'aes';    then HAS_AES="true";  fi
if echo "$CPU_FLAGS" | grep -qw 'sha1';   then HAS_SHA1="true"; fi
if echo "$CPU_FLAGS" | grep -qw 'sha2\|sha256'; then HAS_SHA2="true"; fi
if echo "$CPU_FLAGS" | grep -qw 'neon\|asimd'; then HAS_NEON="true"; fi
if echo "$CPU_FLAGS" | grep -qw 'sve';    then HAS_SVE="true";  fi

# Probe kernel crypto driver if available
if [ -f /proc/crypto ]; then
  if grep -q 'name.*:.*aes\|driver.*:.*aes' /proc/crypto 2>/dev/null; then HAS_AES="true"; fi
  if grep -q 'name.*:.*sha256\|driver.*:.*sha256' /proc/crypto 2>/dev/null; then HAS_SHA2="true"; fi
fi

# Build readable flags string
[[ "$HAS_AES"  == "true" ]] && CRYPTO_FLAGS="${CRYPTO_FLAGS}aes,"
[[ "$HAS_SHA1" == "true" ]] && CRYPTO_FLAGS="${CRYPTO_FLAGS}sha1,"
[[ "$HAS_SHA2" == "true" ]] && CRYPTO_FLAGS="${CRYPTO_FLAGS}sha2,"
[[ "$HAS_NEON" == "true" ]] && CRYPTO_FLAGS="${CRYPTO_FLAGS}neon,"
[[ "$HAS_SVE"  == "true" ]] && CRYPTO_FLAGS="${CRYPTO_FLAGS}sve,"
CRYPTO_FLAGS="${CRYPTO_FLAGS%,}"

CRYPTO_OFFLOAD="false"
if [[ "$HAS_AES" == "true" && "$HAS_SHA2" == "true" ]]; then
  CRYPTO_OFFLOAD="true"
  ok "Crypto offload: ENABLED ($CRYPTO_FLAGS)"
else
  warn "Crypto offload: NOT available (flags: ${CRYPTO_FLAGS:-none})"
fi

# ── 5. Primary NIC speed ──────────────────────────────────────────────────────
NIC_IFACE=""
NIC_SPEED_MBPS=0
NIC_DUPLEX="unknown"
NIC_DRIVER="unknown"

# Find primary non-loopback, non-wifi interface
for iface in $(ls /sys/class/net/ 2>/dev/null); do
  [[ "$iface" == "lo" ]] && continue
  [[ "$iface" == wlan* || "$iface" == wifi* ]] && continue
  if [ -d "/sys/class/net/$iface" ]; then
    NIC_IFACE="$iface"
    break
  fi
done

if [ -n "$NIC_IFACE" ]; then
  # Try ethtool first
  if command -v ethtool &>/dev/null; then
    ETHTOOL_OUT=$(ethtool "$NIC_IFACE" 2>/dev/null || true)
    SPEED_STR=$(echo "$ETHTOOL_OUT" | grep -m1 'Speed:' | awk '{print $2}' || true)
    if [[ "$SPEED_STR" =~ ^([0-9]+) ]]; then
      NIC_SPEED_MBPS="${BASH_REMATCH[1]}"
    fi
    DUPLEX_STR=$(echo "$ETHTOOL_OUT" | grep -m1 'Duplex:' | awk '{print $2}' || true)
    [[ -n "$DUPLEX_STR" ]] && NIC_DUPLEX="$DUPLEX_STR"
  fi
  # Fallback: sysfs speed file
  if [ "$NIC_SPEED_MBPS" -eq 0 ] && [ -f "/sys/class/net/$NIC_IFACE/speed" ]; then
    SYSFS_SPEED=$(cat "/sys/class/net/$NIC_IFACE/speed" 2>/dev/null || echo "0")
    [[ "$SYSFS_SPEED" =~ ^[0-9]+$ ]] && NIC_SPEED_MBPS="$SYSFS_SPEED"
  fi
  # Driver name
  if [ -L "/sys/class/net/$NIC_IFACE/device/driver" ]; then
    NIC_DRIVER=$(basename "$(readlink -f "/sys/class/net/$NIC_IFACE/device/driver")" 2>/dev/null || echo "unknown")
  fi
  ok "NIC: $NIC_IFACE — ${NIC_SPEED_MBPS} Mbps $NIC_DUPLEX ($NIC_DRIVER)"
else
  warn "No wired NIC found — NIC speed defaulting to 0"
fi

# ── 6. Storage class ──────────────────────────────────────────────────────────
ROOT_DEV=""
ROOT_ROTATIONAL=1
STORAGE_TYPE="unknown"
ROOT_SIZE_GB=0

# Find the block device backing root
ROOT_DEV_NAME=$(findmnt -n -o SOURCE / 2>/dev/null | sed 's|/dev/||;s|[0-9]*$||' || echo "")
if [ -z "$ROOT_DEV_NAME" ]; then
  ROOT_DEV_NAME=$(df / 2>/dev/null | awk 'NR==2{print $1}' | sed 's|/dev/||;s|[0-9]*$||' || echo "mmcblk0")
fi

if [ -f "/sys/block/${ROOT_DEV_NAME}/queue/rotational" ]; then
  ROOT_ROTATIONAL=$(cat "/sys/block/${ROOT_DEV_NAME}/queue/rotational" 2>/dev/null || echo "1")
fi
if [ -f "/sys/block/${ROOT_DEV_NAME}/size" ]; then
  BLK_SECTORS=$(cat "/sys/block/${ROOT_DEV_NAME}/size" 2>/dev/null || echo "0")
  ROOT_SIZE_GB=$(( BLK_SECTORS / 2 / 1024 / 1024 ))
fi

case "$ROOT_DEV_NAME" in
  mmcblk*) STORAGE_TYPE="sdcard"   ;;
  nvme*)   STORAGE_TYPE="nvme"     ;;
  sd*)     [ "$ROOT_ROTATIONAL" = "0" ] && STORAGE_TYPE="ssd" || STORAGE_TYPE="hdd" ;;
  usb*)    STORAGE_TYPE="usb"      ;;
  *)       [ "$ROOT_ROTATIONAL" = "0" ] && STORAGE_TYPE="ssd" || STORAGE_TYPE="hdd" ;;
esac

ok "Storage: $STORAGE_TYPE ($ROOT_DEV_NAME, ~${ROOT_SIZE_GB} GB)"

# ── 7. Derive hardware tier ───────────────────────────────────────────────────
# turbo:    >6 GB RAM  AND crypto offload (AES+SHA2)
# standard: 2–6 GB RAM OR crypto offload
# lite:     <2 GB RAM  AND no crypto offload
HW_TIER="lite"
if [[ "$TOTAL_RAM_MB" -ge 6000 && "$CRYPTO_OFFLOAD" == "true" ]]; then
  HW_TIER="turbo"
elif [[ "$TOTAL_RAM_MB" -ge 2000 || "$CRYPTO_OFFLOAD" == "true" ]]; then
  HW_TIER="standard"
else
  HW_TIER="lite"
fi

RECOMMENDED_OLLAMA_MODEL="tinyllama:1.1b"
if   [[ "$TOTAL_RAM_MB" -ge 7500 ]]; then RECOMMENDED_OLLAMA_MODEL="llama3.1:8b"
elif [[ "$TOTAL_RAM_MB" -ge 3500 ]]; then RECOMMENDED_OLLAMA_MODEL="llama3.2:3b"
fi

ok "Hardware tier: $HW_TIER  Recommended AI model: $RECOMMENDED_OLLAMA_MODEL"

# ── Sanitise all string values before embedding in JSON ───────────────────────
# xargs on empty input runs `echo` producing a blank line; combined with
# `|| echo "unknown"` the $() capture becomes "\nunknown".  Strip every
# string variable of leading/trailing whitespace and control characters.
_sanitize() { printf '%s' "$1" | tr -d '\000-\037' | sed 's/^[[:space:]]*//;s/[[:space:]]*$//'; }

PI_SERIAL=$(   _sanitize "$PI_SERIAL");   PI_SERIAL="${PI_SERIAL:-unknown}"
PI_MODEL=$(    _sanitize "$PI_MODEL");    PI_MODEL="${PI_MODEL:-unknown}"
PI_REVISION=$( _sanitize "$PI_REVISION"); PI_REVISION="${PI_REVISION:-unknown}"
CPU_MODEL=$(   _sanitize "$CPU_MODEL");   CPU_MODEL="${CPU_MODEL:-unknown}"
NIC_IFACE=$(   _sanitize "$NIC_IFACE");   NIC_IFACE="${NIC_IFACE:-none}"
NIC_DUPLEX=$(  _sanitize "$NIC_DUPLEX");  NIC_DUPLEX="${NIC_DUPLEX:-unknown}"
NIC_DRIVER=$(  _sanitize "$NIC_DRIVER");  NIC_DRIVER="${NIC_DRIVER:-unknown}"
STORAGE_TYPE=$(_sanitize "$STORAGE_TYPE"); STORAGE_TYPE="${STORAGE_TYPE:-unknown}"
ROOT_DEV_NAME=$(_sanitize "$ROOT_DEV_NAME"); ROOT_DEV_NAME="${ROOT_DEV_NAME:-unknown}"
CRYPTO_FLAGS=$(_sanitize "$CRYPTO_FLAGS")
OS_ID=$(       _sanitize "$OS_ID");       OS_ID="${OS_ID:-unknown}"
OS_VERSION=$(  _sanitize "$OS_VERSION");  OS_VERSION="${OS_VERSION:-unknown}"
ARCH=$(        _sanitize "$ARCH");        ARCH="${ARCH:-unknown}"
KERNEL=$(      _sanitize "$KERNEL");      KERNEL="${KERNEL:-unknown}"
RECOMMENDED_OLLAMA_MODEL=$(_sanitize "$RECOMMENDED_OLLAMA_MODEL"); RECOMMENDED_OLLAMA_MODEL="${RECOMMENDED_OLLAMA_MODEL:-tinyllama:1.1b}"
HW_TIER=$(_sanitize "$HW_TIER"); HW_TIER="${HW_TIER:-standard}"

# ── 8. Emit JSON profile ──────────────────────────────────────────────────────
mkdir -p "$(dirname "$OUTPUT_FILE")"
PROFILE_TS="$(date -u +%Y-%m-%dT%H:%M:%SZ)"

cat > "$OUTPUT_FILE" <<EOF
{
  "schema": "GP-HW-PROFILE-v1",
  "generatedAt": "$PROFILE_TS",
  "node": "$(hostname)",
  "piSerial": "$PI_SERIAL",
  "piModel": "$PI_MODEL",
  "piRevision": "$PI_REVISION",
  "arch": "$ARCH",
  "kernel": "$KERNEL",
  "os": {
    "id": "$OS_ID",
    "version": "$OS_VERSION"
  },
  "cpu": {
    "model": "$CPU_MODEL",
    "cores": $CPU_CORES,
    "maxMhz": $CPU_MAX_MHZ
  },
  "memory": {
    "totalMb": $TOTAL_RAM_MB,
    "availableMb": $AVAILABLE_RAM_MB
  },
  "crypto": {
    "offload": $CRYPTO_OFFLOAD,
    "flags": "$CRYPTO_FLAGS",
    "hasAes": $HAS_AES,
    "hasSha1": $HAS_SHA1,
    "hasSha2": $HAS_SHA2,
    "hasNeon": $HAS_NEON,
    "hasSve": $HAS_SVE
  },
  "nic": {
    "iface": "$NIC_IFACE",
    "speedMbps": $NIC_SPEED_MBPS,
    "duplex": "$NIC_DUPLEX",
    "driver": "$NIC_DRIVER"
  },
  "storage": {
    "device": "$ROOT_DEV_NAME",
    "type": "$STORAGE_TYPE",
    "sizeGb": $ROOT_SIZE_GB,
    "rotational": $ROOT_ROTATIONAL
  },
  "derived": {
    "hwTier": "$HW_TIER",
    "recommendedOllamaModel": "$RECOMMENDED_OLLAMA_MODEL"
  }
}
EOF

ok "Hardware profile written: $OUTPUT_FILE"

if ! $QUIET; then
  echo ""
  echo -e "${BOLD}  ┌─ Hardware Summary ─────────────────────────────┐${RESET}"
  printf "  │  %-18s %-28s│\n" "Board:"    "$PI_MODEL"
  printf "  │  %-18s %-28s│\n" "CPU:"      "$CPU_CORES cores — $CPU_MODEL"
  printf "  │  %-18s %-28s│\n" "RAM:"      "${TOTAL_RAM_MB} MB"
  printf "  │  %-18s %-28s│\n" "NIC:"      "${NIC_SPEED_MBPS} Mbps ($NIC_IFACE)"
  printf "  │  %-18s %-28s│\n" "Storage:"  "$STORAGE_TYPE (${ROOT_SIZE_GB} GB)"
  printf "  │  %-18s %-28s│\n" "Crypto HW:" "$CRYPTO_FLAGS"
  printf "  │  %-18s %-28s│\n" "HW Tier:"  ">>> $HW_TIER <<<"
  echo -e "  └────────────────────────────────────────────────┘"
  echo ""
fi

# Echo tier to stdout for scripted consumption: eval $(hw-profile.sh --quiet) style
echo "GP_HW_TIER=$HW_TIER"
echo "GP_HW_TOTAL_RAM_MB=$TOTAL_RAM_MB"
echo "GP_HW_CRYPTO_OFFLOAD=$CRYPTO_OFFLOAD"
echo "GP_HW_NIC_SPEED=$NIC_SPEED_MBPS"
echo "GP_HW_STORAGE_TYPE=$STORAGE_TYPE"
echo "GP_HW_PI_MODEL=$PI_MODEL"
echo "GP_HW_PI_SERIAL=$PI_SERIAL"
echo "GP_HW_PROFILE_FILE=$OUTPUT_FILE"

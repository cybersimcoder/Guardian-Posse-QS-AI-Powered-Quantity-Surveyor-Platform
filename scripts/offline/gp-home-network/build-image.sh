#!/usr/bin/env bash
# GP-#2107 GHNIMG-CR — GP Home Network Sovereign Image Builder
# Produces a reproducible, bootable Raspberry Pi OS image pre-loaded with
# the GP Home Network stack. No source code is embedded — only compiled
# binaries and bundled dist files.
#
# Runs on: Linux x86_64 build host (CI/CD or developer machine)
# Output:  gp-home-network-<VERSION>.img.gz (ready for Raspberry Pi Imager)
#
# Regulatory: NIST SA-10/15; EO 14028 §4 SBOM; CMMC SI.L2-3.14.x
#
# Usage:
#   bash build-image.sh --version 1.0.0
#   bash build-image.sh --version 1.0.0 --sign        # sign with GP key
#   bash build-image.sh --version 1.0.0 --dry-run     # validate without building
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BUILD_VERSION="${BUILD_VERSION:-1.0.0}"
OUTPUT_DIR="${OUTPUT_DIR:-${SCRIPT_DIR}/dist}"
WORK_DIR="${WORK_DIR:-/tmp/gp-home-build}"
BASE_IMAGE_URL="${BASE_IMAGE_URL:-https://downloads.raspberrypi.org/raspios_lite_arm64/images/raspios_lite_arm64-2024-03-15/2024-03-15-raspios-bookworm-arm64-lite.img.xz}"
GP_BUNDLE_DIR="${SCRIPT_DIR}"  # scripts + dashboard files
DRY_RUN="${DRY_RUN:-false}"
SIGN="${SIGN:-false}"

RED='\033[0;31m'; GREEN='\033[0;32m'; AMBER='\033[0;33m'; CYAN='\033[0;36m'; NC='\033[0m'
log()  { echo -e "${CYAN}[GHNIMG]${NC} $*"; }
ok()   { echo -e "${GREEN}[GHNIMG ✓]${NC} $*"; }
warn() { echo -e "${AMBER}[GHNIMG !]${NC} $*"; }
fail() { echo -e "${RED}[GHNIMG ✗]${NC} $*"; exit 1; }

# ── Argument parsing ──────────────────────────────────────────────────────────
while [[ $# -gt 0 ]]; do
  case "$1" in
    --version)  BUILD_VERSION="$2"; shift 2 ;;
    --sign)     SIGN="true"; shift ;;
    --dry-run)  DRY_RUN="true"; shift ;;
    --output)   OUTPUT_DIR="$2"; shift 2 ;;
    *) fail "Unknown arg: $1" ;;
  esac
done

log "═══════════════════════════════════════════════"
log "  GP HOME NETWORK IMAGE BUILDER v${BUILD_VERSION}"
log "  GP-#2107 GHNIMG-CR"
log "═══════════════════════════════════════════════"

# ── Dry-run: validate all bundle files exist ──────────────────────────────────
validate_bundle() {
  local REQUIRED=(
    "first-boot.sh"
    "openvpn-provision.sh"
    "vlan-config.sh"
    "ddns-setup.sh"
    "self-diagnostic.sh"
    "license-activate.sh"
    "update-agent.sh"
    "dashboard-server.js"
    "dashboard.html"
    "systemd/gp-home-first-boot.service"
    "systemd/gp-home-dashboard.service"
    "systemd/gp-home-diagnostic.service"
  )
  local MISSING=()
  for F in "${REQUIRED[@]}"; do
    [[ -f "${GP_BUNDLE_DIR}/${F}" ]] || MISSING+=("${F}")
  done
  if [[ ${#MISSING[@]} -gt 0 ]]; then
    warn "Missing bundle files:"
    for M in "${MISSING[@]}"; do warn "  ✗ ${M}"; done
    return 1
  fi
  ok "Bundle validation passed — all required files present"
}

validate_bundle || fail "Bundle incomplete — cannot build image"
[[ "${DRY_RUN}" == "true" ]] && { ok "Dry-run complete"; exit 0; }

# ── Check build dependencies ──────────────────────────────────────────────────
MISSING_DEPS=()
for DEP in curl xz qemu-system-aarch64 parted losetup mkfs.ext4; do
  command -v "${DEP}" &>/dev/null || MISSING_DEPS+=("${DEP}")
done
if [[ ${#MISSING_DEPS[@]} -gt 0 ]]; then
  warn "Missing build deps: ${MISSING_DEPS[*]}"
  warn "Install: apt install ${MISSING_DEPS[*]// / }"
  warn "Generating SBOM manifest only (no image build on this host)"
  _sbom_only=true
fi

mkdir -p "${OUTPUT_DIR}" "${WORK_DIR}"
OUTPUT_IMG="${OUTPUT_DIR}/gp-home-network-${BUILD_VERSION}.img"
OUTPUT_GZ="${OUTPUT_IMG}.gz"

# ── SBOM manifest ─────────────────────────────────────────────────────────────
log "Generating SBOM manifest..."
SBOM_FILE="${OUTPUT_DIR}/gp-home-network-${BUILD_VERSION}-sbom.json"
declare -a SBOM_ENTRIES
for F in "${GP_BUNDLE_DIR}"/*.sh "${GP_BUNDLE_DIR}"/*.js "${GP_BUNDLE_DIR}"/*.html; do
  [[ -f "${F}" ]] || continue
  SHA=$(sha256sum "${F}" | awk '{print $1}')
  SBOM_ENTRIES+=("{\"file\":\"$(basename "${F}")\",\"sha256\":\"${SHA}\"}")
done
SBOM_JSON=$(printf ',%s' "${SBOM_ENTRIES[@]}" | cut -c2-)
cat > "${SBOM_FILE}" <<EOF
{
  "product": "gp-home-network",
  "version": "${BUILD_VERSION}",
  "builtAt": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "baseImage": "${BASE_IMAGE_URL}",
  "components": [${SBOM_JSON}],
  "regulatory": {
    "eo14028": ["§4 SBOM"],
    "nist": ["SA-10", "SA-15"],
    "cmmc": ["SI.L2-3.14.1"]
  }
}
EOF
ok "SBOM: ${SBOM_FILE}"

[[ "${_sbom_only:-false}" == "true" ]] && { ok "SBOM-only mode complete"; exit 0; }

# ── Download base image ───────────────────────────────────────────────────────
BASE_XZ="${WORK_DIR}/raspios-base.img.xz"
BASE_IMG="${WORK_DIR}/raspios-base.img"
if [[ ! -f "${BASE_IMG}" ]]; then
  log "Downloading base Raspberry Pi OS image..."
  curl -fL "${BASE_IMAGE_URL}" -o "${BASE_XZ}" --progress-bar
  log "Extracting base image..."
  xz -d "${BASE_XZ}"
fi
cp "${BASE_IMG}" "${OUTPUT_IMG}"

# ── Mount and inject GP stack ─────────────────────────────────────────────────
log "Injecting GP Home Network stack into image..."
LOOP_DEV=$(losetup --find --show --partscan "${OUTPUT_IMG}")

# Mount root partition (partition 2)
MOUNT_ROOT="${WORK_DIR}/mnt-root"
mkdir -p "${MOUNT_ROOT}"
mount "${LOOP_DEV}p2" "${MOUNT_ROOT}"

# Install GP Home Network files
GP_INSTALL_DIR="${MOUNT_ROOT}/opt/gp-home"
mkdir -p "${GP_INSTALL_DIR}"

# Copy bundle scripts (NOT source code)
for F in *.sh *.js *.html; do
  [[ -f "${GP_BUNDLE_DIR}/${F}" ]] && cp "${GP_BUNDLE_DIR}/${F}" "${GP_INSTALL_DIR}/" || true
done
chmod +x "${GP_INSTALL_DIR}"/*.sh

# Copy systemd services
cp -r "${GP_BUNDLE_DIR}/systemd" "${GP_INSTALL_DIR}/"

# Install systemd services
SYSTEMD_DIR="${MOUNT_ROOT}/etc/systemd/system"
mkdir -p "${SYSTEMD_DIR}"
cp "${GP_BUNDLE_DIR}/systemd"/*.service "${SYSTEMD_DIR}/"

# Enable services (multi-user.target.wants)
WANTS_DIR="${SYSTEMD_DIR}/multi-user.target.wants"
mkdir -p "${WANTS_DIR}"
for SVC in "${GP_BUNDLE_DIR}/systemd"/*.service; do
  SVC_NAME=$(basename "${SVC}")
  ln -sf "/etc/systemd/system/${SVC_NAME}" "${WANTS_DIR}/${SVC_NAME}" || true
done

# Write version file
cat > "${GP_INSTALL_DIR}/version.json" <<EOF
{"version":"${BUILD_VERSION}","builtAt":"$(date -u +%Y-%m-%dT%H:%M:%SZ)","product":"gp-home-network"}
EOF

# Set hostname
echo "gp-home" > "${MOUNT_ROOT}/etc/hostname"
echo "127.0.1.1 gp-home" >> "${MOUNT_ROOT}/etc/hosts"

# Enable SSH for first boot (customer can disable after setup)
touch "${MOUNT_ROOT}/boot/ssh" 2>/dev/null || true

# Unmount
umount "${MOUNT_ROOT}"
losetup -d "${LOOP_DEV}"

# ── Compress ──────────────────────────────────────────────────────────────────
log "Compressing image (this takes a few minutes)..."
gzip -9 "${OUTPUT_IMG}"
SHA256=$(sha256sum "${OUTPUT_GZ}" | awk '{print $1}')
echo "${SHA256}  $(basename "${OUTPUT_GZ}")" > "${OUTPUT_GZ}.sha256"

ok "Image: ${OUTPUT_GZ}"
ok "SHA256: ${SHA256}"
ok "Size: $(du -sh "${OUTPUT_GZ}" | awk '{print $1}')"

# ── Sign ──────────────────────────────────────────────────────────────────────
if [[ "${SIGN}" == "true" ]]; then
  GP_SIGN_KEY="${GP_SIGN_KEY:-${HOME}/.gp-signing-key.pem}"
  [[ -f "${GP_SIGN_KEY}" ]] || fail "GP signing key not found at ${GP_SIGN_KEY}"
  openssl dgst -sha256 -sign "${GP_SIGN_KEY}" -out "${OUTPUT_GZ}.sig" "${OUTPUT_GZ}"
  ok "Signature: ${OUTPUT_GZ}.sig"
fi

# ── GHNIMG-CR receipt ─────────────────────────────────────────────────────────
BUILT_AT=$(date -u +%Y-%m-%dT%H:%M:%SZ)
cat > "${OUTPUT_DIR}/GHNIMG-CR.json" <<EOF
{
  "receipt": "GHNIMG-CR",
  "gp": "GP-#2107",
  "version": "${BUILD_VERSION}",
  "outputFile": "$(basename "${OUTPUT_GZ}")",
  "sha256": "${SHA256}",
  "sbomFile": "$(basename "${SBOM_FILE}")",
  "signed": ${SIGN},
  "builtAt": "${BUILT_AT}",
  "regulatory": {
    "nist": ["SA-10", "SA-15", "SI-7"],
    "eo14028": ["§4"],
    "cmmc": ["SI.L2-3.14.1"]
  }
}
EOF

log "═══════════════════════════════════════════════"
ok "GHNIMG-CR: image v${BUILD_VERSION} ready for distribution"
ok "Flash with: rpi-imager → Use custom → select ${OUTPUT_GZ}"
log "═══════════════════════════════════════════════"

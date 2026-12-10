#!/usr/bin/env bash
# =============================================================================
#  build-pi-image.sh — Development-only pre-flashed Raspberry Pi OS image.
#  NOT customer release media: the base download is not authenticated, and
#  first boot can fetch dependencies. Use a signed, offline-tested fleet agent
#  kit for existing Pis instead. This script refuses to run by default.
#
#  The output image can be flashed to an SD card with:
#    sudo dd if=guardian-posse-pi.img of=/dev/sdX bs=4M status=progress
#    # or use Raspberry Pi Imager → "Use Custom Image"
#
#  Strategy:
#    1. Download official Raspberry Pi OS Lite (64-bit) base image
#    2. Mount the image via loop device
#    3. Inject GP software, systemd units, first-boot setup script
#    4. A systemd one-shot service runs install.sh on first boot
#    5. Unmount and compress the image
#
#  Requirements (run on a Linux host — NOT on the Pi itself):
#    - qemu-utils, kpartx, mount (sudo required for loop mount)
#    - curl, rsync
#    - ~8 GB free disk space
#
#  Usage:
#    sudo bash scripts/offline/build-pi-image.sh --development-only [--version <1.0.0>]
#
#  Output:
#    ./dist/guardian-posse-pi-<version>.img.gz
# =============================================================================

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
VERSION="1.0.0"
DEVELOPMENT_ONLY=0
while (($#)); do
  case "$1" in
    --version=*) VERSION="${1#*=}"; shift ;;
    --version)   [[ $# -ge 2 ]] || { echo "ERROR: --version needs a value" >&2; exit 2; }
                 VERSION="$2"; shift 2 ;;
    --development-only) DEVELOPMENT_ONLY=1; shift ;;
    *) echo "ERROR: unknown option: $1" >&2; exit 2 ;;
  esac
done
[[ "$VERSION" =~ ^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$ ]] || { echo "ERROR: invalid version" >&2; exit 2; }
if [[ "$DEVELOPMENT_ONLY" != 1 ]]; then
  echo "RELEASE BLOCKED: this legacy Pi image downloads an unverified base and can fetch dependencies on first boot." >&2
  echo "It is development-only; do not distribute it as an offline installation. Use --development-only for non-customer experiments." >&2
  exit 1
fi
if [ "$(id -u)" != "0" ]; then
  echo "ERROR: This script must be run as root (requires loop mount access)" >&2
  exit 1
fi

DIST_DIR="${REPO_ROOT}/dist"
WORK_DIR="/tmp/gp-pi-image-build"
BASE_IMG_URL="https://downloads.raspberrypi.org/raspios_lite_arm64/images/raspios_lite_arm64-2024-11-19/2024-11-19-raspios-bookworm-arm64-lite.img.xz"
BASE_IMG_XZ="${WORK_DIR}/raspios-base.img.xz"
BASE_IMG="${WORK_DIR}/raspios-base.img"
OUT_IMG="${WORK_DIR}/guardian-posse-pi.img"
MOUNT_DIR="${WORK_DIR}/mnt"

echo "Guardian Posse Pi Image Builder v${VERSION}"
echo "  Output: ${DIST_DIR}/guardian-posse-pi-${VERSION}.img.gz"
echo

mkdir -p "$WORK_DIR" "$MOUNT_DIR" "$DIST_DIR"

# ── 1. Download base image ────────────────────────────────────────────────────
if [ ! -f "$BASE_IMG" ]; then
  echo "Downloading Raspberry Pi OS base image..."
  curl -L --progress-bar -o "$BASE_IMG_XZ" "$BASE_IMG_URL"
  echo "Extracting..."
  xz -d "$BASE_IMG_XZ"
fi

# ── 2. Copy and expand image ──────────────────────────────────────────────────
echo "Copying base image..."
cp "$BASE_IMG" "$OUT_IMG"
# Expand by 3 GB for GP software
echo "Expanding image by 3 GB..."
truncate -s +3G "$OUT_IMG"

# Set up loop device
LOOP_DEV="$(losetup --find --show --partscan "$OUT_IMG")"
echo "Loop device: $LOOP_DEV"

cleanup() {
  echo "Cleaning up loop mount..."
  umount "${MOUNT_DIR}/boot" 2>/dev/null || true
  umount "${MOUNT_DIR}" 2>/dev/null || true
  losetup -d "$LOOP_DEV" 2>/dev/null || true
}
trap cleanup EXIT

# Expand the root partition
parted -s "$OUT_IMG" resizepart 2 100%
partprobe "$LOOP_DEV" 2>/dev/null || true
sleep 2
e2fsck -f "${LOOP_DEV}p2" 2>/dev/null || true
resize2fs "${LOOP_DEV}p2"

# ── 3. Mount the image ────────────────────────────────────────────────────────
echo "Mounting image..."
mount "${LOOP_DEV}p2" "$MOUNT_DIR"
mount "${LOOP_DEV}p1" "${MOUNT_DIR}/boot" 2>/dev/null || true

# ── 4. Copy GP software into image ───────────────────────────────────────────
echo "Injecting Guardian Posse software..."
GP_DEST="${MOUNT_DIR}/opt/guardian-posse"
mkdir -p "$GP_DEST"

# Copy only what's needed (exclude node_modules, .git, dist artifacts)
rsync -a --exclude='.git' --exclude='node_modules' --exclude='dist' \
  --exclude='.env.offline' --exclude='*.log' \
  "${REPO_ROOT}/" "${GP_DEST}/"

# ── 5. Create systemd first-boot service ─────────────────────────────────────
echo "Creating first-boot service..."
SYSTEMD_DIR="${MOUNT_DIR}/etc/systemd/system"
mkdir -p "$SYSTEMD_DIR"

cat > "${SYSTEMD_DIR}/gp-first-boot.service" <<'UNIT'
[Unit]
Description=Guardian Posse First-Boot Setup
After=network-online.target
Wants=network-online.target
ConditionPathExists=!/opt/guardian-posse/.installed

[Service]
Type=oneshot
RemainAfterExit=yes
User=pi
WorkingDirectory=/opt/guardian-posse
ExecStart=/bin/bash /opt/guardian-posse/scripts/offline/install.sh
ExecStartPost=/bin/touch /opt/guardian-posse/.installed
StandardOutput=journal
StandardError=journal
TimeoutStartSec=600

[Install]
WantedBy=multi-user.target
UNIT

# Enable the first-boot service
ln -sf "/etc/systemd/system/gp-first-boot.service" \
  "${MOUNT_DIR}/etc/systemd/system/multi-user.target.wants/gp-first-boot.service" 2>/dev/null || true

# ── 6. Configure first-boot environment ──────────────────────────────────────
echo "Configuring Pi environment..."

# Enable SSH
touch "${MOUNT_DIR}/boot/ssh" 2>/dev/null || touch "${MOUNT_DIR}/boot/firmware/ssh" 2>/dev/null || true

# Create userdata for Pi Imager (sets hostname and configures wifi)
cat > "${MOUNT_DIR}/boot/userdata.txt" 2>/dev/null <<'USERDATA' || true
[all]
hostname=guardian-posse-pi
USERDATA

# Add GP to /etc/hosts for local access
echo "127.0.0.1  guardian-posse-pi.local" >> "${MOUNT_DIR}/etc/hosts" 2>/dev/null || true

# Set correct ownership
chown -R 1000:1000 "$GP_DEST" 2>/dev/null || true

# ── 7. Unmount and compress ───────────────────────────────────────────────────
echo "Unmounting..."
umount "${MOUNT_DIR}/boot" 2>/dev/null || true
umount "$MOUNT_DIR"
losetup -d "$LOOP_DEV"
trap - EXIT

echo "Compressing image..."
gzip -k -9 -c "$OUT_IMG" > "${DIST_DIR}/guardian-posse-pi-${VERSION}.img.gz"
rm "$OUT_IMG"

echo
echo "  Image built: ${DIST_DIR}/guardian-posse-pi-${VERSION}.img.gz"
SIZE="$(du -sh "${DIST_DIR}/guardian-posse-pi-${VERSION}.img.gz" | cut -f1)"
echo "  Size: $SIZE"
echo
echo "  Flash with:"
echo "    gunzip -c guardian-posse-pi-${VERSION}.img.gz | sudo dd of=/dev/sdX bs=4M status=progress"
echo "  Or use Raspberry Pi Imager → 'Use Custom Image'"
echo
echo "  On first boot: the Pi will install Guardian Posse automatically."
echo "  Dashboard will be available at: http://guardian-posse-pi.local:8080/api/pi-dashboard"

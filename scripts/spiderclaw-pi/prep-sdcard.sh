#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  SpiderClaw™ SD Card Prep
#  Run this on your Mac or Linux machine after flashing Pi OS to the SD card.
#
#  What it does:
#    1. Copies the app bundle, setup scripts, and service files onto the card
#    2. Injects a systemd first-boot service that runs setup automatically
#    3. Enables SSH so you can monitor progress remotely
#    4. Sets the hostname to "spiderclaw"
#
#  Prerequisites:
#    - Raspberry Pi OS Lite 64-bit (Bookworm) flashed with Pi Imager
#    - SD card mounted (Pi Imager mounts it automatically when done)
#    - Run bundle-app.sh first to build a versioned bundle and manifest
#
#  Usage:
#    bash scripts/spiderclaw-pi/prep-sdcard.sh [BOOT_MOUNT] [ROOTFS_MOUNT]
#
#  Defaults (Pi Imager on macOS):
#    BOOT_MOUNT   = /Volumes/bootfs
#    ROOTFS_MOUNT = /Volumes/rootfs
#
#  On Linux (SD card at /dev/sdb):
#    sudo mount /dev/sdb1 /mnt/boot && sudo mount /dev/sdb2 /mnt/root
#    bash scripts/spiderclaw-pi/prep-sdcard.sh /mnt/boot /mnt/root
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
BOOT_MOUNT="${1:-/Volumes/bootfs}"
ROOT_MOUNT="${2:-/Volumes/rootfs}"

GREEN='\033[0;32m'; CYAN='\033[0;36m'; AMBER='\033[0;33m'; BOLD='\033[1m'; RESET='\033[0m'
step() { echo -e "\n${CYAN}${BOLD}▶ $*${RESET}"; }
ok()   { echo -e "${GREEN}  ✓ $*${RESET}"; }
warn() { echo -e "${AMBER}  ⚠ $*${RESET}"; }
die()  { echo -e "\033[0;31m  ✗ $*${RESET}"; exit 1; }

# ── Validate mounts ───────────────────────────────────────────────────────────
[ -d "$BOOT_MOUNT" ] || die "Boot partition not found at $BOOT_MOUNT"
[ -f "$BOOT_MOUNT/config.txt" ] || die "$BOOT_MOUNT doesn't look like a Pi boot partition (no config.txt)"
echo "Boot  : $BOOT_MOUNT"

HAS_ROOTFS=false
if [ -d "$ROOT_MOUNT" ] && [ -d "$ROOT_MOUNT/etc" ]; then
  HAS_ROOTFS=true
  echo "Rootfs: $ROOT_MOUNT"
else
  warn "rootfs not mounted at $ROOT_MOUNT — skipping rootfs steps (SSH, hostname)"
  warn "You can still boot and it will work, but SSH won't be pre-enabled"
fi

# ── Copy app bundle ───────────────────────────────────────────────────────────
step "Copying SpiderClaw app bundle"
shopt -s nullglob
BUNDLES=("$SCRIPT_DIR"/dist/spiderclaw-bundle-*.tar.gz)
shopt -u nullglob
if [ "${#BUNDLES[@]}" -eq 1 ]; then
  BUNDLE="${BUNDLES[0]}"
  MANIFEST="${BUNDLE%.tar.gz}.manifest.json"
  CHECKSUM="${BUNDLE}.sha256"
  [ -f "$MANIFEST" ] && [ -f "$CHECKSUM" ] || die "Bundle evidence missing: build manifest and .sha256 are required"
  cp "$BUNDLE" "$BOOT_MOUNT/spiderclaw-bundle.tar.gz"
  cp "$MANIFEST" "$BOOT_MOUNT/spiderclaw-bundle.manifest.json"
  cp "$CHECKSUM" "$BOOT_MOUNT/spiderclaw-bundle.tar.gz.sha256"
  ok "Bundle copied ($(du -sh "$BUNDLE" | cut -f1))"
elif [ "${#BUNDLES[@]}" -gt 1 ]; then
  die "Multiple versioned bundles found; keep exactly one in $SCRIPT_DIR/dist"
else
  die "No versioned bundle found — run bundle-app.sh first"
fi

# ── Copy scripts onto boot partition ─────────────────────────────────────────
step "Copying setup scripts"
mkdir -p "$BOOT_MOUNT/spiderclaw"
cp "$SCRIPT_DIR/firstboot-setup.sh"   "$BOOT_MOUNT/spiderclaw/"
cp "$SCRIPT_DIR/provision-keys.mjs"   "$BOOT_MOUNT/spiderclaw/"
cp "$SCRIPT_DIR/spiderclaw.service"   "$BOOT_MOUNT/spiderclaw/"
cp "$SCRIPT_DIR/wait-for-ollama.sh"   "$BOOT_MOUNT/spiderclaw/"
cp "$SCRIPT_DIR/../offline/installation-receipt.mjs" "$BOOT_MOUNT/spiderclaw/"
chmod +x "$BOOT_MOUNT/spiderclaw/"*.sh
ok "Scripts copied to boot partition"

# ── Write status placeholder ──────────────────────────────────────────────────
cat > "$BOOT_MOUNT/spiderclaw-status.txt" <<EOF
STATUS=PENDING
MESSAGE=SpiderClaw setup will run on first boot. This takes 10-20 minutes.
WRITTEN=$(date -u +%Y-%m-%dT%H:%M:%SZ)
EOF
ok "Status placeholder written"

# ── Inject systemd first-boot service (rootfs steps) ─────────────────────────
if [ "$HAS_ROOTFS" = "true" ]; then
  step "Injecting first-boot systemd service"

  # Pi OS Bookworm systemd unit path
  SYSTEMD_DIR="$ROOT_MOUNT/etc/systemd/system"
  mkdir -p "$SYSTEMD_DIR"

  cat > "$SYSTEMD_DIR/spiderclaw-firstboot.service" <<'EOF'
[Unit]
Description=SpiderClaw First-Boot Setup
After=network-online.target
Wants=network-online.target
ConditionPathExists=/boot/firmware/spiderclaw/firstboot-setup.sh

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/boot/firmware/spiderclaw/firstboot-setup.sh
StandardOutput=journal+console
StandardError=journal+console
TimeoutSec=1800

[Install]
WantedBy=multi-user.target
EOF

  # Enable it by creating the symlink
  mkdir -p "$SYSTEMD_DIR/multi-user.target.wants"
  ln -sf /etc/systemd/system/spiderclaw-firstboot.service \
         "$SYSTEMD_DIR/multi-user.target.wants/spiderclaw-firstboot.service"
  ok "First-boot service enabled"

  # ── Enable SSH ──────────────────────────────────────────────────────────────
  step "Enabling SSH"
  touch "$BOOT_MOUNT/ssh"
  ok "SSH enabled (touch /boot/ssh)"

  # ── Set hostname ────────────────────────────────────────────────────────────
  step "Setting hostname to 'spiderclaw'"
  echo "spiderclaw" > "$ROOT_MOUNT/etc/hostname"
  # Update /etc/hosts too
  sed -i "s/raspberrypi/spiderclaw/g" "$ROOT_MOUNT/etc/hosts" 2>/dev/null || \
    echo "127.0.1.1 spiderclaw" >> "$ROOT_MOUNT/etc/hosts"
  ok "Hostname set"
fi

# ── Summary ───────────────────────────────────────────────────────────────────
echo ""
echo -e "${BOLD}═══════════════════════════════════════════════════════${RESET}"
echo -e "${GREEN}${BOLD}  SD Card Ready${RESET}"
echo -e "${BOLD}═══════════════════════════════════════════════════════${RESET}"
echo ""
echo "  1. Eject the SD card safely"
echo "  2. Insert into Raspberry Pi 5"
echo "  3. Plug in power and ethernet"
echo "  4. Wait 10–20 minutes for first-boot setup to complete"
echo ""
echo "  Monitor progress:"
echo "    ssh guardian@spiderclaw.local"
echo "    sudo tail -f /var/log/spiderclaw-firstboot.log"
echo ""
echo "  Or check the status file (readable from any computer):"
echo "    cat /boot/firmware/spiderclaw-status.txt"
echo ""
echo "  When STATUS=READY, SpiderClaw is running."
echo ""
if [ -z "${2:-}" ] || [ "$HAS_ROOTFS" = "false" ]; then
  echo -e "${AMBER}  NOTE: rootfs was not mounted, so the first-boot service"
  echo -e "  was not injected. On first boot, run manually:"
  echo -e "  sudo bash /boot/firmware/spiderclaw/firstboot-setup.sh${RESET}"
  echo ""
fi

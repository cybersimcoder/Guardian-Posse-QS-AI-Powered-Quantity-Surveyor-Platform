#!/usr/bin/env bash
# =============================================================================
#  build-deb.sh — Build a Debian .deb package for Guardian Posse Sovereign Pi
#
#  Creates a proper apt-installable package:
#    apt install ./guardian-posse_1.0.0_arm64.deb
#
#  The package:
#    - Installs to /opt/guardian-posse/
#    - Registers a systemd service (guardianposse.service)
#    - Depends on nodejs (>=20), postgresql, ollama (via recommends)
#    - Runs the GP installer as a post-install hook
#    - Creates a Desktop icon for Pi OS with GUI
#
#  Requirements:
#    - dpkg-deb (pre-installed on Debian/Ubuntu/Pi OS)
#    - pnpm and Node.js (for pre-build of assets)
#
#  Usage:
#    bash scripts/offline/build-deb.sh [--version <1.0.0>] [--arch <arm64|amd64>]
#
#  Output:
#    ./dist/guardian-posse_<version>_<arch>.deb
# =============================================================================

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
VERSION="1.0.0"
ARCH="arm64"

for arg in "$@"; do
  case "$arg" in
    --version=*) VERSION="${arg#--version=}" ;;
    --version)   shift; VERSION="$1" ;;
    --arch=*)    ARCH="${arg#--arch=}" ;;
    --arch)      shift; ARCH="$1" ;;
  esac
done

PKG_NAME="guardian-posse_${VERSION}_${ARCH}"
BUILD_DIR="/tmp/${PKG_NAME}"
DIST_DIR="${REPO_ROOT}/dist"
INSTALL_DIR="${BUILD_DIR}/opt/guardian-posse"
SYSTEMD_DIR="${BUILD_DIR}/lib/systemd/system"
DESKTOP_DIR="${BUILD_DIR}/usr/share/applications"
ICON_DIR="${BUILD_DIR}/usr/share/icons/hicolor/256x256/apps"

echo "Building Guardian Posse .deb package v${VERSION} (${ARCH})..."
echo "  Build dir: $BUILD_DIR"
echo "  Output:    ${DIST_DIR}/${PKG_NAME}.deb"
echo

# ── Clean and create package structure ────────────────────────────────────────
rm -rf "$BUILD_DIR"
mkdir -p "$INSTALL_DIR" "$SYSTEMD_DIR" "$DESKTOP_DIR" "$ICON_DIR" \
         "${BUILD_DIR}/DEBIAN" "$DIST_DIR"

# ── Copy application files ────────────────────────────────────────────────────
echo "Copying application files..."
cp -r "${REPO_ROOT}/artifacts" "${INSTALL_DIR}/"
cp -r "${REPO_ROOT}/lib" "${INSTALL_DIR}/"
cp -r "${REPO_ROOT}/scripts" "${INSTALL_DIR}/"
cp -r "${REPO_ROOT}/package.json" "${INSTALL_DIR}/"
cp -r "${REPO_ROOT}/pnpm-workspace.yaml" "${INSTALL_DIR}/"
[ -f "${REPO_ROOT}/pnpm-lock.yaml" ] && cp "${REPO_ROOT}/pnpm-lock.yaml" "${INSTALL_DIR}/"

# ── Systemd service unit ──────────────────────────────────────────────────────
cat > "${SYSTEMD_DIR}/guardianposse.service" <<UNIT
[Unit]
Description=Guardian Posse Sovereign Pi Platform
Documentation=https://gpcybersecurity.com/docs/sovereign-pi
After=network.target postgresql.service
Wants=postgresql.service

[Service]
Type=simple
User=guardianposse
Group=guardianposse
WorkingDirectory=/opt/guardian-posse
ExecStart=/usr/bin/bash /opt/guardian-posse/scripts/offline/start.sh --no-open
ExecStartPost=/usr/bin/bash /opt/guardian-posse/scripts/offline/first-boot-register.sh
Restart=on-failure
RestartSec=15
StandardOutput=journal
StandardError=journal
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
UNIT

# ── Watchdog service unit ─────────────────────────────────────────────────────
cat > "${SYSTEMD_DIR}/guardianposse-watchdog.service" <<UNIT
[Unit]
Description=Guardian Posse Service Watchdog
After=guardianposse.service
Requires=guardianposse.service

[Service]
Type=simple
User=guardianposse
WorkingDirectory=/opt/guardian-posse
ExecStart=/usr/bin/bash /opt/guardian-posse/scripts/offline/watchdog.sh
Restart=always
RestartSec=10
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
UNIT

# ── Desktop icon ──────────────────────────────────────────────────────────────
cat > "${DESKTOP_DIR}/guardian-posse.desktop" <<DESKTOP
[Desktop Entry]
Version=1.0
Type=Application
Name=Guardian Posse
Comment=AI Governer · Sovereign Pi Platform
Exec=/usr/bin/bash /opt/guardian-posse/scripts/offline/launch-dashboard.sh
Icon=guardian-posse
Categories=Science;Education;Network;
StartupNotify=true
Terminal=false
DESKTOP

# ── Debian control file ───────────────────────────────────────────────────────
cat > "${BUILD_DIR}/DEBIAN/control" <<CONTROL
Package: guardian-posse
Version: ${VERSION}
Architecture: ${ARCH}
Maintainer: Guardian Posse <kojie@guardianposse.com>
Homepage: https://gpcybersecurity.com
Section: science
Priority: optional
Depends: nodejs (>= 20), postgresql
Recommends: ollama, chromium-browser
Description: Guardian Posse Sovereign Pi Platform
 AI Governer, CRTA attestation, and offline-first project controls
 intelligence for SovereignPi nodes. Includes the Forward Plan Engine,
 Guardian QS, and the Nucleus Codec governance stack.
 .
 Features:
  * Offline AI governance scanning (Ollama local model)
  * CRTA-sealed audit receipts
  * DOE/NRC/CMMC regulation corpus persistence
  * Kiosk dashboard auto-launch
  * Fleet registration and management
CONTROL

# ── Post-install script ───────────────────────────────────────────────────────
cat > "${BUILD_DIR}/DEBIAN/postinst" <<'POSTINST'
#!/usr/bin/env bash
set -e

# Create system user
if ! id guardianposse >/dev/null 2>&1; then
  useradd --system --home-dir /opt/guardian-posse --shell /bin/bash guardianposse
fi

# Set permissions
chown -R guardianposse:guardianposse /opt/guardian-posse

# Run the installer
su - guardianposse -c "bash /opt/guardian-posse/scripts/offline/install.sh" || true

# Enable and start services
systemctl daemon-reload
systemctl enable guardianposse.service
systemctl enable guardianposse-watchdog.service
systemctl start guardianposse.service || true
systemctl start guardianposse-watchdog.service || true

echo ""
echo "  ╔══════════════════════════════════════════════════════╗"
echo "  ║   Guardian Posse installed successfully!            ║"
echo "  ║   Dashboard: http://localhost:8080/api/pi-dashboard ║"
echo "  ║   Status: systemctl status guardianposse            ║"
echo "  ╚══════════════════════════════════════════════════════╝"
echo ""
POSTINST

cat > "${BUILD_DIR}/DEBIAN/prerm" <<'PRERM'
#!/usr/bin/env bash
set -e
systemctl stop guardianposse-watchdog.service 2>/dev/null || true
systemctl stop guardianposse.service 2>/dev/null || true
systemctl disable guardianposse.service 2>/dev/null || true
systemctl disable guardianposse-watchdog.service 2>/dev/null || true
PRERM

chmod 755 "${BUILD_DIR}/DEBIAN/postinst" "${BUILD_DIR}/DEBIAN/prerm"

# ── Build the package ─────────────────────────────────────────────────────────
echo "Building .deb package..."
dpkg-deb --build --root-owner-group "$BUILD_DIR" "${DIST_DIR}/${PKG_NAME}.deb"
echo
echo "  Package built: ${DIST_DIR}/${PKG_NAME}.deb"
echo "  Install with:  sudo apt install ./${PKG_NAME}.deb"
echo "  Or:            sudo dpkg -i ./${PKG_NAME}.deb && sudo apt-get install -f"
echo
ls -lh "${DIST_DIR}/${PKG_NAME}.deb"

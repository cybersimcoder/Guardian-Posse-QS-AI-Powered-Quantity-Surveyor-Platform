#!/usr/bin/env bash
# Run as root on the new Debian pilot through IAP. No disk formatting or app start.
set -euo pipefail
[[ "$(id -u)" == 0 ]] || { echo "STOP: root is required" >&2; exit 1; }
. /etc/os-release
[[ "$ID" == debian && "$VERSION_ID" == 12 && "$(uname -m)" == x86_64 ]] ||
  { echo "STOP: expected Debian 12 x86_64" >&2; exit 1; }

NODE_VERSION="24.22.3"
NODE_ARCHIVE="node-v${NODE_VERSION}-linux-x64.tar.xz"
NODE_SHA256="4f2b175a6d53a5c617a80dba2676238a0688cef28c6da4eba35c7d844e66fcfb"
RUNTIME="/opt/guardian-posse/runtime"
DEST="$RUNTIME/node-v${NODE_VERSION}-linux-x64"
[[ ! -e "$DEST" && ! -L "$DEST" ]] ||
  { echo "STOP: runtime already exists; inspect rather than overwrite" >&2; exit 1; }
if systemctl is-active --quiet nginx.service; then
  echo "STOP: nginx is already active; do not modify a running gateway" >&2
  exit 1
fi
[[ -b /dev/disk/by-id/google-gp-cloud-pilot-data ]] ||
  { echo "STOP: expected pilot data disk was not found" >&2; exit 1; }

# The new gateway stays disabled until its routes and auth boundary are reviewed.
systemctl mask nginx.service
export DEBIAN_FRONTEND=noninteractive
apt-get -o DPkg::Lock::Timeout=120 update
apt-get -o DPkg::Lock::Timeout=120 install -y --no-install-recommends \
  ca-certificates curl xz-utils jq openssl python3 nginx \
  postgresql-client-15 poppler-utils tesseract-ocr tesseract-ocr-eng

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
curl --fail --silent --show-error --location --proto '=https' \
  --connect-timeout 20 --max-time 300 \
  "https://nodejs.org/dist/v${NODE_VERSION}/${NODE_ARCHIVE}" \
  --output "$WORK/$NODE_ARCHIVE"
printf '%s  %s\n' "$NODE_SHA256" "$WORK/$NODE_ARCHIVE" | sha256sum --check
tar --extract --xz --file="$WORK/$NODE_ARCHIVE" --directory="$WORK" \
  --no-same-owner --no-same-permissions
[[ "$("$WORK/node-v${NODE_VERSION}-linux-x64/bin/node" --version)" == "v$NODE_VERSION" ]]
install -d -m 0755 "$RUNTIME"
mv "$WORK/node-v${NODE_VERSION}-linux-x64" "$DEST"
chown -R root:root "$DEST"

printf '\n=== PINNED NODE RUNTIME ===\n'
"$DEST/bin/node" --version
printf '\n=== PDF AND OCR ===\n'
pdftotext -v
tesseract --version
tesseract --list-langs | grep -qx eng
printf '\n=== POSTGRESQL CLIENT ===\n'
psql --version
printf '\n=== GATEWAY STATE ===\n'
[[ "$(systemctl is-enabled nginx.service 2>/dev/null || true)" == masked ]]
if systemctl is-active --quiet nginx.service; then
  echo "STOP: unexpected active gateway" >&2
  exit 1
fi
echo "nginx is masked and inactive"
echo "GUEST_TOOLS_PREPARED: no disk formatted, database initialized, or application started."

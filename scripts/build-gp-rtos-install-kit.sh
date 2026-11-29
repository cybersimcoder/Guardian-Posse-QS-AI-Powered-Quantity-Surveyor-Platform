#!/usr/bin/env bash
# Assemble the customer-downloadable GP_RTOS POSIX Proof Runtime install kit.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION="${1:-1.0.0}"
[[ "$VERSION" =~ ^[A-Za-z0-9._-]{1,64}$ ]] || { echo "unsafe version" >&2; exit 1; }

MEDIA="$ROOT/releases/sovereign-components/gp-rtos-pcm-premium-${VERSION}-linux.tar.gz"
MEDIA_SHA="$MEDIA.sha256"
MEDIA_SIG="$MEDIA.sig"
MEDIA_KEY_ID="$MEDIA.key-id"
TRUST_KEY="$ROOT/releases/trust/gp-rtos/gp-rtos-release-signing-key.pub.pem"
INSTALLER="$ROOT/scripts/offline/install-gp-rtos-proof-package.sh"
RELEASE_OUT="$ROOT/releases/install-kits"
PUBLIC_OUT="$ROOT/artifacts/guardianposse-grid/public/downloads/gp-rtos"
KIT_NAME="gp-rtos-posix-proof-install-kit-$VERSION"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

[ -f "$MEDIA" ] && [ -f "$MEDIA_SHA" ] && [ -f "$MEDIA_SIG" ] &&
[ -f "$MEDIA_KEY_ID" ] && [ -f "$TRUST_KEY" ] && [ -x "$INSTALLER" ] || {
  echo "GP_RTOS release media or executable installer is missing" >&2
  exit 1
}
(cd "$(dirname "$MEDIA")" && sha256sum -c "$(basename "$MEDIA_SHA")")
KEY_ID="$(cat "$MEDIA_KEY_ID")"
ACTUAL_KEY_ID="$(openssl pkey -pubin -in "$TRUST_KEY" -outform DER | sha256sum | awk '{print $1}')"
[[ "$KEY_ID" == "$ACTUAL_KEY_ID" ]] || { echo "release signing key ID mismatch" >&2; exit 1; }
openssl pkeyutl -verify -pubin -inkey "$TRUST_KEY" -rawin -in "$MEDIA" -sigfile "$MEDIA_SIG" >/dev/null

mkdir -p "$STAGE/$KIT_NAME" "$RELEASE_OUT" "$PUBLIC_OUT"
cp "$MEDIA" "$MEDIA_SHA" "$MEDIA_SIG" "$MEDIA_KEY_ID" "$STAGE/$KIT_NAME/"
cp "$INSTALLER" "$STAGE/$KIT_NAME/install-gp-rtos-proof-package.sh"
chmod 755 "$STAGE/$KIT_NAME/install-gp-rtos-proof-package.sh"

cat >"$STAGE/$KIT_NAME/INSTALL.md" <<EOF
# GP_RTOS POSIX Proof Runtime $VERSION — Linux install kit

## Product boundary

This kit installs and executes the delivered FreeRTOS GCC/POSIX host proof on
Linux x86_64 or aarch64. It is not native, bare-metal, MCU, or licensed
vendor-RTOS execution. It establishes no WCET, footprint, FIPS validation,
safety certification, hardware qualification, or automatic compliance.

The release carries a detached Ed25519 publisher signature. The trust key is
deliberately not bundled with the executable kit. Obtain the expected key and
SHA-256 key ID through an independent signed order, release notice, or
pre-approved trust registry. Do not treat a key downloaded beside the kit as
independent proof of publisher identity.

## Host prerequisites

- Linux x86_64 or aarch64
- Bash, tar, sha256sum, flock, make, Node.js, gcc, g++, and OpenSSL
- Permission to create the selected installation root
- Approximately 1 GB free workspace for extraction and compilation

The kit does not install operating-system packages or modify firmware.

## Verify the delivered kit

\`\`\`bash
sha256sum -c gp-rtos-pcm-premium-$VERSION-linux.tar.gz.sha256
sudo bash install-gp-rtos-proof-package.sh \\
  --archive gp-rtos-pcm-premium-$VERSION-linux.tar.gz \\
  --signature gp-rtos-pcm-premium-$VERSION-linux.tar.gz.sig \\
  --trust-key /absolute/path/to/preapproved-gp-rtos-release-key.pub.pem \\
  --expected-key-id \$(cat gp-rtos-pcm-premium-$VERSION-linux.tar.gz.key-id) \\
  --version $VERSION \\
  --dry-run
\`\`\`

Dry-run validates the archive hash, exact release manifest, SPDX 2.3 SBOM, and
static evidence inventory. It reports NOT_READY and activates nothing.

## Install and accept

\`\`\`bash
sudo bash install-gp-rtos-proof-package.sh \\
  --archive gp-rtos-pcm-premium-$VERSION-linux.tar.gz \\
  --signature gp-rtos-pcm-premium-$VERSION-linux.tar.gz.sig \\
  --trust-key /absolute/path/to/preapproved-gp-rtos-release-key.pub.pem \\
  --expected-key-id \$(cat gp-rtos-pcm-premium-$VERSION-linux.tar.gz.key-id) \\
  --version $VERSION \\
  --acknowledge-limitations
sudo bash install-gp-rtos-proof-package.sh --verify-install
\`\`\`

Acceptance requires an independently pinned Ed25519 publisher key, a
POSIX_PROOF_READY receipt with limitationsAcknowledged=true, exactly five passing
round-trip payload receipts, a valid exact-file release manifest, a valid SPDX
2.3 SBOM, and the documented limitations above to be acknowledged.

## Lifecycle

\`\`\`bash
sudo bash install-gp-rtos-proof-package.sh --verify-install
sudo bash install-gp-rtos-proof-package.sh --rollback
sudo bash install-gp-rtos-proof-package.sh --uninstall
\`\`\`

Rollback reactivates the previous immutable release. Uninstall removes the
active link while retaining release files and receipts for operator review.
EOF

KIT="$RELEASE_OUT/$KIT_NAME.tar.gz"
python3 "$ROOT/scripts/release-content-gate.py" "$STAGE/$KIT_NAME"
tar --sort=name --mtime='@0' --owner=0 --group=0 --numeric-owner \
  -C "$STAGE" -czf "$KIT" "$KIT_NAME"
python3 "$ROOT/scripts/release-content-gate.py" "$KIT"
(cd "$RELEASE_OUT" && sha256sum "$(basename "$KIT")" >"$(basename "$KIT").sha256")

# The preview proxy can transparently decompress .tar.gz responses. Publish
# under a neutral transport extension and restore the archive name in HTML.
rm -f "$PUBLIC_OUT/$KIT_NAME.tar.gz" "$PUBLIC_OUT/$KIT_NAME.tar.gz.sha256"
cp "$KIT" "$PUBLIC_OUT/$KIT_NAME.kit"
cp "$KIT.sha256" "$PUBLIC_OUT/$KIT_NAME.kit.sha256"
echo "built $KIT and published static download media"
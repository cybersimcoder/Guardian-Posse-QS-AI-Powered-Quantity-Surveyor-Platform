#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
VERSION="${1:-1.0.0}"
BUILDER="$ROOT/scripts/build-gp-rtos-install-kit.sh"
KIT="$ROOT/releases/install-kits/gp-rtos-posix-proof-install-kit-$VERSION.tar.gz"
PUBLIC="$ROOT/artifacts/guardianposse-grid/public/downloads/gp-rtos/gp-rtos-posix-proof-install-kit-$VERSION.kit"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

bash "$BUILDER" "$VERSION" >/dev/null
(cd "$(dirname "$KIT")" && sha256sum -c "$(basename "$KIT").sha256") >/dev/null
cmp "$KIT" "$PUBLIC"
cmp "$KIT.sha256" "$PUBLIC.sha256"

tar -xzf "$KIT" -C "$TMP"
DIR="$TMP/gp-rtos-posix-proof-install-kit-$VERSION"
MEDIA="$DIR/gp-rtos-pcm-premium-$VERSION-linux.tar.gz"
SIGNATURE="$MEDIA.sig"
KEY_ID="$(cat "$MEDIA.key-id")"
TRUST_KEY="$ROOT/releases/trust/gp-rtos/gp-rtos-release-signing-key.pub.pem"
test -x "$DIR/install-gp-rtos-proof-package.sh"
test -f "$DIR/INSTALL.md"
test -f "$MEDIA"
(cd "$DIR" && sha256sum -c "$(basename "$MEDIA").sha256") >/dev/null

OUTPUT="$(bash "$DIR/install-gp-rtos-proof-package.sh" \
  --archive "$MEDIA" --signature "$SIGNATURE" --trust-key "$TRUST_KEY" \
  --expected-key-id "$KEY_ID" --version "$VERSION" --root "$TMP/install" --dry-run)"
node -e '
const r=JSON.parse(process.argv[1]);
if(r.status!=="dry-run" || r.readiness!=="NOT_READY" ||
   r.targetRtosReady!==false || r.certification!==false ||
   r.archiveSignatureVerified!==true || r.signatureAlgorithm!=="Ed25519" ||
   r.publisherKeyId!==process.argv[2] || r.limitationsAcknowledged!==false) {
  throw new Error("install-kit dry-run violated the proof boundary");
}
' "$OUTPUT" "$KEY_ID"
test ! -e "$TMP/install/current"

grep -q 'exactly five passing' "$DIR/INSTALL.md"
grep -q 'not native, bare-metal, MCU' "$DIR/INSTALL.md"
grep -q -- '--acknowledge-limitations' "$DIR/INSTALL.md"
echo "PASS: GP_RTOS customer install-kit regression tests"
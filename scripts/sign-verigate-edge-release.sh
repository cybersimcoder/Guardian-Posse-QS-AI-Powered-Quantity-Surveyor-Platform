#!/usr/bin/env bash
# Sign VeriGate Edge release media with its dedicated Ed25519 authority.
# Never use, inspect, or derive this key from the GP_RTOS authority.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION="${1:-0.1.0}"
PACKAGE_ID="verigate-edge-evaluation-runtime"
KIT_NAME="${PACKAGE_ID}-${VERSION}-linux"
RELEASE_OUT="$ROOT/releases/install-kits"
MEDIA="$RELEASE_OUT/$KIT_NAME.tar.gz"
PUBLIC_ROOT="$ROOT/artifacts/guardianposse-grid/public/downloads/verigate"
PUBLIC_OUT="$PUBLIC_ROOT/$VERSION"
TRUST_OUT="$ROOT/releases/trust/verigate"
KEY="${VERIGATE_SIGNING_PRIVATE_KEY_FILE:-}"

[[ "$VERSION" =~ ^[A-Za-z0-9._-]{1,64}$ ]] || { echo "unsafe version" >&2; exit 1; }
command -v openssl >/dev/null || { echo "openssl is required" >&2; exit 1; }
[[ -f "$MEDIA" ]] || { echo "release media is missing: $MEDIA (run build-verigate-edge-kit.sh first)" >&2; exit 1; }
[[ -f "$KEY" ]] || { echo "VERIGATE_SIGNING_PRIVATE_KEY_FILE must name the dedicated VeriGate Ed25519 private key" >&2; exit 1; }

mkdir -p "$PUBLIC_ROOT" "$TRUST_OUT"
PUBLIC="$TRUST_OUT/verigate-release-signing-key.pub.pem"
openssl pkey -in "$KEY" -pubout -out "$PUBLIC"
TYPE="$(openssl pkey -pubin -in "$PUBLIC" -text_pub -noout | head -n1)"
[[ "$TYPE" == *ED25519* ]] || { echo "VeriGate release key must be Ed25519" >&2; exit 1; }
KEY_ID="$(openssl pkey -pubin -in "$PUBLIC" -outform DER | sha256sum | awk '{print $1}')"
openssl pkeyutl -sign -rawin -inkey "$KEY" -in "$MEDIA" -out "$MEDIA.sig"
printf '%s\n' "$KEY_ID" >"$MEDIA.key-id"
openssl pkeyutl -verify -pubin -inkey "$PUBLIC" -rawin -in "$MEDIA" -sigfile "$MEDIA.sig" >/dev/null

for companion in "$KIT_NAME-install.sh" "$KIT_NAME-INSTALL.md"; do
  [[ -f "$RELEASE_OUT/$companion" ]] || { echo "release companion is missing: $companion" >&2; exit 1; }
  openssl pkeyutl -sign -rawin -inkey "$KEY" -in "$RELEASE_OUT/$companion" -out "$RELEASE_OUT/$companion.sig"
  openssl pkeyutl -verify -pubin -inkey "$PUBLIC" -rawin -in "$RELEASE_OUT/$companion" -sigfile "$RELEASE_OUT/$companion.sig" >/dev/null
done

[[ ! -e "$PUBLIC_OUT" ]] || { echo "immutable public release already exists: $PUBLIC_OUT" >&2; exit 1; }
STAGED="$(mktemp -d "$PUBLIC_ROOT/.publish-$VERSION.XXXXXX")"
cleanup() { rm -rf "$STAGED"; }
trap cleanup EXIT
cp "$MEDIA" "$STAGED/$KIT_NAME.kit"
cp "$MEDIA.sig" "$STAGED/$KIT_NAME.kit.sig"
cp "$MEDIA.key-id" "$STAGED/$KIT_NAME.kit.key-id"
for companion in "$KIT_NAME-install.sh" "$KIT_NAME-INSTALL.md"; do
  cp "$RELEASE_OUT/$companion" "$STAGED/$companion"
  cp "$RELEASE_OUT/$companion.sig" "$STAGED/$companion.sig"
done
cp "$PUBLIC" "$STAGED/verigate-release-signing-key.pub.pem"
printf '%s\n' "$KEY_ID" >"$STAGED/verigate-release-signing-key.key-id"
(
  cd "$STAGED"
  sha256sum "$KIT_NAME.kit" >"$KIT_NAME.kit.sha256"
  sha256sum "$KIT_NAME-install.sh" >"$KIT_NAME-install.sh.sha256"
  sha256sum "$KIT_NAME-INSTALL.md" >"$KIT_NAME-INSTALL.md.sha256"
)
for item in "$KIT_NAME.kit" "$KIT_NAME-install.sh" "$KIT_NAME-INSTALL.md"; do
  openssl pkeyutl -verify -pubin -inkey "$PUBLIC" -rawin -in "$STAGED/$item" -sigfile "$STAGED/$item.sig" >/dev/null
done
mv "$STAGED" "$PUBLIC_OUT"
trap - EXIT
echo "signed $KIT_NAME with the dedicated VeriGate Ed25519 release authority"
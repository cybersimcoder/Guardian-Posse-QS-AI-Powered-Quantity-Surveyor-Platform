#!/usr/bin/env bash
# Sign GP_RTOS release media with a dedicated, externally held Ed25519 key.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION="${1:-1.0.0}"
KEY="${GP_RTOS_SIGNING_PRIVATE_KEY_FILE:-}"
MEDIA="$ROOT/releases/sovereign-components/gp-rtos-pcm-premium-${VERSION}-linux.tar.gz"
PUBLIC_OUT="$ROOT/artifacts/guardianposse-grid/public/downloads/gp-rtos"
TRUST_OUT="$ROOT/releases/trust/gp-rtos"

[[ "$VERSION" =~ ^[A-Za-z0-9._-]{1,64}$ ]] || { echo "unsafe version" >&2; exit 1; }
[ -f "$KEY" ] || { echo "GP_RTOS_SIGNING_PRIVATE_KEY_FILE must name a dedicated Ed25519 private key" >&2; exit 1; }
[ -f "$MEDIA" ] || { echo "release media is missing: $MEDIA" >&2; exit 1; }
command -v openssl >/dev/null || { echo "openssl is required" >&2; exit 1; }

mkdir -p "$PUBLIC_OUT" "$TRUST_OUT"
PUBLIC="$TRUST_OUT/gp-rtos-release-signing-key.pub.pem"
openssl pkey -in "$KEY" -pubout -out "$PUBLIC"
TYPE="$(openssl pkey -pubin -in "$PUBLIC" -text_pub -noout | head -n1)"
[[ "$TYPE" == *ED25519* ]] || { echo "GP_RTOS release key must be Ed25519" >&2; exit 1; }

KEY_ID="$(openssl pkey -pubin -in "$PUBLIC" -outform DER | sha256sum | awk '{print $1}')"
openssl pkeyutl -sign -rawin -inkey "$KEY" -in "$MEDIA" -out "$MEDIA.sig"
printf '%s\n' "$KEY_ID" >"$MEDIA.key-id"
openssl pkeyutl -verify -pubin -inkey "$PUBLIC" -rawin -in "$MEDIA" -sigfile "$MEDIA.sig" >/dev/null

cp "$PUBLIC" "$PUBLIC_OUT/gp-rtos-release-signing-key.pub.pem"
printf '%s\n' "$KEY_ID" >"$PUBLIC_OUT/gp-rtos-release-signing-key.key-id"
echo "signed $(basename "$MEDIA") with key $KEY_ID"
#!/usr/bin/env bash
# Acceptance test for the signed, customer-downloadable VeriGate kit.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION="${1:-0.1.0}"
NAME="verigate-edge-evaluation-runtime-${VERSION}-linux"
PUBLIC="$ROOT/artifacts/guardianposse-grid/public/downloads/verigate/$VERSION"
KIT="$PUBLIC/$NAME.kit"
SIG="$PUBLIC/$NAME.kit.sig"
KEY="$ROOT/releases/trust/verigate/verigate-release-signing-key.pub.pem"
KEY_ID_FILE="$PUBLIC/$NAME.kit.key-id"
INSTALLER="$PUBLIC/$NAME-install.sh"
RUNBOOK="$PUBLIC/$NAME-INSTALL.md"
[[ -f "$KIT" && -f "$SIG" && -f "$KEY" && -f "$KEY_ID_FILE" && -f "$INSTALLER" && -f "$RUNBOOK" ]] || {
  echo "signed kit or distinct VeriGate trust key is missing; run build and sign scripts first" >&2; exit 1;
}
EXPECTED="$(cat "$KEY_ID_FILE")"
for companion in "$INSTALLER" "$RUNBOOK"; do
  (cd "$PUBLIC" && sha256sum -c "$(basename "$companion").sha256" >/dev/null)
  openssl pkeyutl -verify -pubin -inkey "$KEY" -rawin -in "$companion" -sigfile "$companion.sig" >/dev/null
done
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
DOWNLOAD="$TMP/download"
mkdir -p "$DOWNLOAD"
cp "$KIT" "$KIT.sha256" "$SIG" "$KEY_ID_FILE" "$INSTALLER" "$INSTALLER.sha256" "$INSTALLER.sig" "$RUNBOOK" "$RUNBOOK.sha256" "$RUNBOOK.sig" "$DOWNLOAD/"
cp "$KEY" "$DOWNLOAD/independently-pinned-verigate-release-key.pub.pem"
(
  cd "$DOWNLOAD"
  sha256sum -c "$NAME-install.sh.sha256" >/dev/null
  openssl pkeyutl -verify -pubin \
    -inkey independently-pinned-verigate-release-key.pub.pem \
    -rawin -in "$NAME-install.sh" -sigfile "$NAME-install.sh.sig" >/dev/null
  bash "$NAME-install.sh" \
    --archive "$NAME.kit" --signature "$NAME.kit.sig" \
    --trust-key independently-pinned-verigate-release-key.pub.pem \
    --expected-key-id "$EXPECTED" --version "$VERSION" --root "$TMP/install" \
    --acknowledge-limitations
)
[[ -x "$TMP/install/current/bin/verigate-edge" ]]
bash "$DOWNLOAD/$NAME-install.sh" \
  --archive "$DOWNLOAD/$NAME.kit" --signature "$DOWNLOAD/$NAME.kit.sig" --trust-key "$KEY" \
  --expected-key-id "$EXPECTED" --version "$VERSION" --root "$TMP/dry-run" \
  --dry-run | grep -q "acceptance scenarios verified"
echo "PASS signed VeriGate Edge kit acceptance"
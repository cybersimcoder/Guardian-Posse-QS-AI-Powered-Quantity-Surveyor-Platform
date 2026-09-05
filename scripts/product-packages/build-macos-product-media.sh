#!/usr/bin/env bash
# Build a notarized macOS package whose payload is the immutable release, not an
# unrelated /Applications application.
set -euo pipefail
PRODUCT="${1:?product id}"; VERSION="${GP_PRODUCT_VERSION:-1.0.0}"
[ "$(uname -s)" = Darwin ] && [ "$(uname -m)" = arm64 ] || { echo "macOS arm64 release host required" >&2; exit 1; }
: "${GP_DEVELOPER_ID_INSTALLER:?Developer ID Installer identity required}"
: "${GP_NOTARY_PROFILE:?notarytool keychain profile required}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; REPO="$(cd "$HERE/../.." && pwd)"
PAYLOAD="$REPO/releases/standalone-products/$PRODUCT-$VERSION-macos-aarch64.tar.gz"; OUT="$REPO/releases/standalone-products/$PRODUCT-$VERSION-macos-aarch64.pkg"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
[ -f "$PAYLOAD" ] || { echo "build deterministic payload first" >&2; exit 1; }
ROOT="$T/root/Library/Application Support/GuardianPosse/$PRODUCT/releases"; mkdir -p "$ROOT" "$T/scripts"
tar -xzf "$PAYLOAD" -C "$ROOT" --no-same-owner
RELEASE="$ROOT/$PRODUCT-$VERSION"
# Node is intentionally not bundled: the signed lifecycle gate enforces Node 20.
cat >"$T/scripts/postinstall" <<EOF
#!/bin/bash
set -euo pipefail
ROOT="/Library/Application Support/GuardianPosse/$PRODUCT"; RELEASE="\$ROOT/releases/$PRODUCT-$VERSION"
NODE="\$(command -v node || true)"; [ -n "\$NODE" ] && [ "\$("\$NODE" -p 'process.versions.node.split(".")[0]')" -ge 20 ] || { echo "Node >=20 is required" >&2; exit 1; }
REGISTRY="/Library/Application Support/GuardianPosse/trust/$PRODUCT-registry.json"
KEYID_FILE="/Library/Application Support/GuardianPosse/trust/$PRODUCT-key-id"
[ -f "\$REGISTRY" ] && [ -f "\$KEYID_FILE" ] || { echo "approved absolute Ed25519 trust registry/key id configuration is required" >&2; exit 1; }
KEYID="\$(cat "\$KEYID_FILE")"; case "\$REGISTRY" in /*) ;; *) exit 1;; esac
"\$NODE" "\$RELEASE/runtime/verify-product-release.mjs" "\$RELEASE"
"\$NODE" "\$RELEASE/runtime/verify-release-signature.mjs" "\$RELEASE" "\$REGISTRY" "\$KEYID"
OLD=""; [ ! -L "\$ROOT/current" ] || OLD="\$(readlink "\$ROOT/current")"
ln -sfn "\$RELEASE" "\$ROOT/current"
[ -z "\$OLD" ] || [ "\$OLD" = "\$RELEASE" ] || ln -sfn "\$OLD" "\$ROOT/previous"
mkdir -p /Library/LaunchDaemons
cat >/Library/LaunchDaemons/com.guardianposse.$PRODUCT.plist <<PLIST
<?xml version="1.0" encoding="UTF-8"?><!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd"><plist version="1.0"><dict><key>Label</key><string>com.guardianposse.$PRODUCT</string><key>ProgramArguments</key><array><string>\$NODE</string><string>\$ROOT/current/runtime/server.mjs</string></array><key>EnvironmentVariables</key><dict><key>GP_PRODUCT_ROOT</key><string>\$ROOT/current</string><key>GP_BIND_HOST</key><string>127.0.0.1</string></dict><key>RunAtLoad</key><true/></dict></plist>
PLIST
launchctl bootstrap system /Library/LaunchDaemons/com.guardianposse.$PRODUCT.plist 2>/dev/null || launchctl kickstart -k system/com.guardianposse.$PRODUCT
HEALTH=""; for i in {1..20}; do HEALTH="\$(curl -fsS --max-time 2 http://127.0.0.1:8788/__gp/health 2>/dev/null || true)"; [ -n "\$HEALTH" ] && break; sleep 1; done
if [ -z "\$HEALTH" ]; then
  launchctl bootout system /Library/LaunchDaemons/com.guardianposse.$PRODUCT.plist 2>/dev/null || true
  [ -z "\$OLD" ] || { ln -sfn "\$OLD" "\$ROOT/current"; launchctl bootstrap system /Library/LaunchDaemons/com.guardianposse.$PRODUCT.plist; }
  echo "activation health failed; previous release restored" >&2; exit 1
fi
READY="\$(curl -fsS --max-time 3 http://127.0.0.1:8788/__gp/readiness 2>/dev/null || echo '{"state":"NOT_READY"}')"
STATE="\$("\$NODE" -e 'try{let x=JSON.parse(process.argv[1]);console.log(["READY","STAGED"].includes(x.state)?x.state:"NOT_READY")}catch{console.log("NOT_READY")}' "\$READY")"
mkdir -p "\$ROOT/receipts"
ARCHIVE_SHA="\$(shasum -a 256 "\$RELEASE/release-manifest.json"|awk '{print \$1}')"
MANIFEST_SHA="\$ARCHIVE_SHA"; ENVELOPE_SHA="\$(shasum -a 256 "\$RELEASE/release-signature.json"|awk '{print \$1}')"
"\$NODE" -e 'const fs=require("fs");fs.writeFileSync(process.argv[1],JSON.stringify({product:process.argv[2],version:process.argv[3],platform:"macos",arch:"aarch64",archiveSha256:process.argv[4],manifestSha256:process.argv[5],releaseSignatureEnvelopeSha256:process.argv[6],signerKeyId:process.argv[7],fixture:false,activatedReleasePath:process.argv[8],healthResult:JSON.parse(process.argv[9]),readinessState:process.argv[10],timestamp:new Date().toISOString()},null,2))' "\$ROOT/receipts/$VERSION.json" "$PRODUCT" "$VERSION" "\$ARCHIVE_SHA" "\$MANIFEST_SHA" "\$ENVELOPE_SHA" "\$KEYID" "\$RELEASE" "\$HEALTH" "\$STATE"
EOF
chmod 755 "$T/scripts/postinstall"
# This artifact ships no .app or Mach-O executable. Developer ID Application
# signing is therefore inapplicable; Developer ID Installer plus notarization
# authenticates transport, while pinned Ed25519 authenticates release content.
rm -f "$OUT"
pkgbuild --root "$T/root" --scripts "$T/scripts" --identifier "com.guardianposse.$PRODUCT" --version "$VERSION" --install-location / --sign "$GP_DEVELOPER_ID_INSTALLER" "$T/component.pkg"
productbuild --package "$T/component.pkg" --sign "$GP_DEVELOPER_ID_INSTALLER" "$OUT"
xcrun notarytool submit "$OUT" --keychain-profile "$GP_NOTARY_PROFILE" --wait
xcrun stapler staple "$OUT"; xcrun stapler validate "$OUT"; pkgutil --check-signature "$OUT"
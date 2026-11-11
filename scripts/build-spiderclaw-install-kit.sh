#!/usr/bin/env bash
# Assemble the customer-downloadable SpiderClaw install kit from verified release media.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION="${1:-1.0.0}"
[[ "$VERSION" =~ ^[A-Za-z0-9._-]{1,64}$ ]] || { echo "unsafe version" >&2; exit 1; }

MEDIA="$ROOT/releases/sovereign-components/spiderclaw-$VERSION-linux.tar.gz"
MEDIA_SHA="$MEDIA.sha256"
INSTALLER="$ROOT/scripts/offline/install-spiderclaw.sh"
RELEASE_OUT="$ROOT/releases/install-kits"
PUBLIC_OUT="$ROOT/artifacts/guardianposse-grid/public/downloads/spiderclaw"
KIT_NAME="spiderclaw-install-kit-$VERSION"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

[ -f "$MEDIA" ] && [ -f "$MEDIA_SHA" ] && [ -x "$INSTALLER" ] || {
  echo "SpiderClaw release media or installer is missing" >&2
  exit 1
}
(cd "$(dirname "$MEDIA")" && sha256sum -c "$(basename "$MEDIA_SHA")")

mkdir -p "$STAGE/$KIT_NAME" "$RELEASE_OUT" "$PUBLIC_OUT"
cp "$MEDIA" "$MEDIA_SHA" "$STAGE/$KIT_NAME/"
cp "$INSTALLER" "$STAGE/$KIT_NAME/install-spiderclaw.sh"
chmod 755 "$STAGE/$KIT_NAME/install-spiderclaw.sh"

cat >"$STAGE/$KIT_NAME/INSTALL.md" <<EOF
# SpiderClaw Standalone $VERSION — Linux install kit

Supported targets: Linux x86_64 and aarch64 with systemd, Node.js 20+, curl,
a loopback Ollama service, and the configured local model already installed.

The package does not include PostgreSQL data, Ollama, model weights, operator
configuration, third-party tool licenses, or a cryptographic publisher signature.
Do not put secrets on the command line. Use a root-owned mode-0600 env file.

## Verify and inspect

\`\`\`bash
sha256sum -c spiderclaw-$VERSION-linux.tar.gz.sha256
sudo bash install-spiderclaw.sh --dry-run
\`\`\`

## Install and require live readiness

\`\`\`bash
sudo bash install-spiderclaw.sh --model llama3.2:3b
sudo bash install-spiderclaw.sh --verify-install
sudo /opt/spiderclaw-package/current/runtime/service/servicectl.sh status
\`\`\`

The install receipt reports READY only when the local API, loopback Ollama, and
configured model probes all pass. A staged or incomplete host reports NOT_READY.

## Lifecycle

\`\`\`bash
sudo bash install-spiderclaw.sh --rollback
sudo bash install-spiderclaw.sh --uninstall
\`\`\`

Uninstall deactivates the service and retains immutable releases, configuration,
state, logs, and receipts for deliberate operator review.
EOF

KIT="$RELEASE_OUT/$KIT_NAME.tar.gz"
tar --sort=name --mtime='@0' --owner=0 --group=0 --numeric-owner \
  -C "$STAGE" -czf "$KIT" "$KIT_NAME"
(cd "$RELEASE_OUT" && sha256sum "$(basename "$KIT")" >"$(basename "$KIT").sha256")
rm -f "$PUBLIC_OUT/$KIT_NAME.tar.gz" "$PUBLIC_OUT/$KIT_NAME.tar.gz.sha256"
cp "$KIT" "$PUBLIC_OUT/$KIT_NAME.kit"
cp "$KIT.sha256" "$PUBLIC_OUT/$KIT_NAME.kit.sha256"
echo "built $KIT and published static download media"
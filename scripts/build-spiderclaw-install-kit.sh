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

**Start here:** this kit is for a separately assigned Linux x86_64 or aarch64
collector, not the integrated Mac Hub, Windows, Sovereign Pi 1, or the
pentesting Pi 2. Use the approved installation source for that exact target.

The package does not include PostgreSQL data, Ollama, model weights, operator
configuration, third-party tool licenses, or a cryptographic publisher signature.
Do not put secrets on the command line. Use a root-owned mode-0600 env file.

## 1. Check the media without sudo

\`\`\`bash
bash install-spiderclaw.sh --verify-media
\`\`\`

Use Bash, Node.js 22, GNU tar and sha256sum. Extract the entire kit before
running the command. A pass means the inner archive matched its checksum,
manifest, SBOM, and syntax checks; it does not install or start the service.
Obtain the kit and outer checksum independently through the approved release
channel; a checksum is not a publisher signature.

## 2. Install through the approved host procedure

After media verification, use the SpiderClaw section of the Guardian Posse
Operations Manual from the maintained source for the selected host. Start only
on an approved maintenance window, with the intended collector identity,
dedicated systemd service/port, local dependencies, and reviewed configuration.
Stop if the host already has a collector, Hub, existing Pi role, or unknown
listener. Do not reuse keys, overwrite configuration, or add a second service
to make a check pass.

## 3. Verify installation and record what was observed

\`\`\`bash
bash install-spiderclaw.sh --verify-install
systemctl is-enabled spiderclaw.service
systemctl is-active spiderclaw.service
\`\`\`

Use the same release root selected at installation. These checks do not show
receipt acceptance. Keep staged files, running supervision, local API/model
probes, signed owner-bound receipts, and receiver acknowledgment separate;
missing evidence remains NOT_READY for the affected acceptance gate.
Do not run scans or remediation as part of setup verification.
EOF

KIT="$RELEASE_OUT/$KIT_NAME.tar.gz"
tar --sort=name --mtime='@0' --owner=0 --group=0 --numeric-owner \
  -C "$STAGE" -czf "$KIT" "$KIT_NAME"
(cd "$RELEASE_OUT" && sha256sum "$(basename "$KIT")" >"$(basename "$KIT").sha256")
rm -f "$PUBLIC_OUT/$KIT_NAME.tar.gz" "$PUBLIC_OUT/$KIT_NAME.tar.gz.sha256"
cp "$KIT" "$PUBLIC_OUT/$KIT_NAME.kit"
cp "$KIT.sha256" "$PUBLIC_OUT/$KIT_NAME.kit.sha256"
echo "built $KIT and updated the workspace download copy (not deployed)"
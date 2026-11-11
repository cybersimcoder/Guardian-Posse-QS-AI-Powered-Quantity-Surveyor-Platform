#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
KIT="$ROOT/releases/install-kits/spiderclaw-install-kit-1.0.0.tar.gz"
KIT_SHA="$KIT.sha256"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

bash "$ROOT/scripts/build-spiderclaw-install-kit.sh" 1.0.0
(cd "$(dirname "$KIT")" && sha256sum -c "$(basename "$KIT_SHA")")

tar -xzf "$KIT" -C "$TMP"
DIR="$TMP/spiderclaw-install-kit-1.0.0"
[ -x "$DIR/install-spiderclaw.sh" ]
[ -f "$DIR/INSTALL.md" ]
[ -f "$DIR/spiderclaw-1.0.0-linux.tar.gz" ]
[ -f "$DIR/spiderclaw-1.0.0-linux.tar.gz.sha256" ]
[ "$(find "$DIR" -mindepth 1 -maxdepth 1 -type f | wc -l)" -eq 4 ]

(cd "$DIR" && sha256sum -c spiderclaw-1.0.0-linux.tar.gz.sha256)
bash "$DIR/install-spiderclaw.sh" --root "$TMP/runtime" --skip-start --dry-run
[ ! -e "$TMP/runtime" ] || { echo "FAIL downloadable dry-run mutated target"; exit 1; }

cmp "$KIT" "$ROOT/artifacts/guardianposse-grid/public/downloads/spiderclaw/spiderclaw-install-kit-1.0.0.kit"
cmp "$KIT_SHA" "$ROOT/artifacts/guardianposse-grid/public/downloads/spiderclaw/spiderclaw-install-kit-1.0.0.kit.sha256"
echo "PASS SpiderClaw downloadable install kit"
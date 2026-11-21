#!/usr/bin/env bash
# Isolated package/launcher test; no user state, GUI, model, or service startup.
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
[[ "$(uname -s)" == Linux && "$(uname -m)" == x86_64 ]] || { echo "Requires Linux x86_64"; exit 1; }
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
export SOVEREIGN_REPO_ROOT="$tmp/review source"
export HOME="$tmp/test home"
export XDG_DATA_HOME="$HOME/data"
mkdir -p "$SOVEREIGN_REPO_ROOT"/{artifacts/api-server/src/data,desktop/lsoa-agent/{scripts,release},scripts/lib} "$tmp/build/App Dir/resources"
cp "$root/desktop/lsoa-agent/scripts/verify-release-hash.mjs" "$SOVEREIGN_REPO_ROOT/desktop/lsoa-agent/scripts/"
cp "$root/scripts/lib/file-digest.mjs" "$SOVEREIGN_REPO_ROOT/scripts/lib/"
cp "$(type -P true)" "$tmp/build/App Dir/guardian-posse-lsoa"
printf 'synthetic payload\n' >"$tmp/build/App Dir/resources/app.asar"
rel="desktop/lsoa-agent/release/GuardianPosse-LSOA-0.1.0-linux-x64.tar.gz"
archive="$SOVEREIGN_REPO_ROOT/$rel"
tar -czf "$archive" -C "$tmp/build" "App Dir"
node - "$rel" <<'JS'
const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');
const root = process.env.SOVEREIGN_REPO_ROOT, relative = process.argv[2];
const sha256 = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, relative))).digest('hex');
fs.writeFileSync(path.join(root, 'artifacts/api-server/src/data/sovereign-package-manifest.json'),
  JSON.stringify({components:[{id:'lsoa',deliveryIntegrity:{artifacts:[{platform:'linux',architecture:'x86_64',path:relative,sha256}]}}]}));
JS
installer="$root/scripts/offline/install-lsoa-linux.sh"
bash "$installer" install
bash "$installer" --verify-install
grep -Fx "Exec=\"$HOME/.local/bin/guardian-posse-lsoa\"" "$XDG_DATA_HOME/applications/guardian-posse-lsoa.desktop"
bash "$installer" install
app="$XDG_DATA_HOME/guardian-posse/lsoa/0.1.0"
printf 'keep existing data\n' >"$app/resources/app.asar"
if bash "$installer" install >"$tmp/collision" 2>&1; then exit 1; fi
grep -F "no existing installation was replaced" "$tmp/collision"
grep -Fx "keep existing data" "$app/resources/app.asar"
printf 'bad media' >>"$archive"
if LSOA_INSTALL_ROOT="$tmp/never-created" bash "$installer" install >"$tmp/bad-pin" 2>&1; then exit 1; fi
grep -F "did not match the trusted release manifest" "$tmp/bad-pin"
test ! -e "$tmp/never-created"
echo "PASS Linux LSOA disposable installation contract"

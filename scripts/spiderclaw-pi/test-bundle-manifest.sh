#!/usr/bin/env bash
# Safe build-host checks for the fail-closed local bundle evidence contract.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
pass=0; fail=0
ok() { printf '  OK  %s\n' "$1"; pass=$((pass + 1)); }
bad() { printf ' FAIL %s\n' "$1"; fail=$((fail + 1)); }

for script in bundle-app.sh install.sh firstboot-setup.sh smoke-test.sh prep-sdcard.sh; do
  bash -n "$SCRIPT_DIR/$script" && ok "syntax: $script" || bad "syntax: $script"
done

mkdir -p "$TMP/stage/installer"
printf 'fixture\n' > "$TMP/stage/installer/smoke-test.sh"
printf 'CREATE TABLE governance_fixture (id integer);\n' > "$TMP/stage/installer/provision-db.sql"
tar -czf "$TMP/bundle.tar.gz" -C "$TMP/stage" .
hash="$(sha256sum "$TMP/bundle.tar.gz" | awk '{print $1}')"
printf '%s\n' "$hash" > "$TMP/bundle.tar.gz.sha256"
cat > "$TMP/bundle.manifest.json" <<EOF
{"schema":"spiderclaw.bundle-manifest.v1","architectureTarget":"linux/arm64","bundle":{"sha256":"$hash"},"artifacts":[]}
EOF

if grep -Fq '"schema":"spiderclaw.bundle-manifest.v1"' "$TMP/bundle.manifest.json" &&
   grep -Fq '"architectureTarget":"linux/arm64"' "$TMP/bundle.manifest.json" &&
   [ "$(sed -n 's/.*"sha256":"\([a-f0-9]\{64\}\)".*/\1/p' "$TMP/bundle.manifest.json")" = "$hash" ]; then
  ok "fixture manifest authenticates local bundle"
else
  bad "fixture manifest authenticates local bundle"
fi

if tar -tzf "$TMP/bundle.tar.gz" | grep -Eq '(^|/)\./?installer/provision-db\.sql$'; then
  ok "bundle carries provision-db.sql under installer/"
else
  bad "bundle carries provision-db.sql under installer/"
fi

FIRSTBOOT="$SCRIPT_DIR/firstboot-setup.sh"
SCHEMA_LINE="$(grep -n 'SCHEMA_SQL=.*INSTALL_DIR/installer/provision-db.sql' "$FIRSTBOOT" | head -n1 | cut -d: -f1 || true)"
GATE_CALL_LINE="$(grep -n '^phase7_governance_gate$' "$FIRSTBOOT" | tail -n1 | cut -d: -f1 || true)"
READY_LINE="$(grep -n '^STATUS=READY$' "$FIRSTBOOT" | tail -n1 | cut -d: -f1 || true)"
if [ -n "$SCHEMA_LINE" ]; then
  ok "firstboot reads schema from installer/"
else
  bad "firstboot reads schema from installer/"
fi
if [ -n "$GATE_CALL_LINE" ] && [ -n "$READY_LINE" ] && [ "$GATE_CALL_LINE" -lt "$READY_LINE" ]; then
  ok "firstboot governance gate runs before STATUS=READY"
else
  bad "firstboot governance gate runs before STATUS=READY"
fi
if grep -qF 'install-verification-receipt.json' "$FIRSTBOOT" &&
   grep -qF '"logAggregationReady":true' "$FIRSTBOOT" &&
   grep -qF '"bundleSha256":"' "$FIRSTBOOT"; then
  ok "firstboot receipt binds readiness and bundle hash"
else
  bad "firstboot receipt binds readiness and bundle hash"
fi

printf '%064d\n' 0 > "$TMP/bundle.tar.gz.sha256"
if [ "$(tr -d '[:space:]' < "$TMP/bundle.tar.gz.sha256")" != "$(sha256sum "$TMP/bundle.tar.gz" | awk '{print $1}')" ]; then
  ok "checksum mismatch is detectable"
else
  bad "checksum mismatch is detectable"
fi

echo "Results: $pass passed, $fail failed"
[ "$fail" -eq 0 ]
#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HELPER="$SCRIPT_DIR/publish-hub-lan-config.sh"
TMP_ROOT="$(mktemp -d "${TMPDIR:-/tmp}/gp-hub-lan-config.XXXXXX")"
trap 'rm -rf "$TMP_ROOT"' EXIT
PASS=0

fail() { echo "FAIL: $*" >&2; exit 1; }
ok() { PASS=$((PASS + 1)); echo "PASS: $*"; }

CONFIG_ROOT="$TMP_ROOT/first-boot"
OUTPUT="$CONFIG_ROOT/artifacts/guardianposse-grid/dist/public/hub-lan.json"
mkdir -p "$CONFIG_ROOT"
cat > "$CONFIG_ROOT/hub-info.env" <<'HUBINFO'
HUB_IP=192.168.40.12
HUB_PORT=8080
HUBINFO
bash "$HELPER" "$CONFIG_ROOT" 8080 >/dev/null \
  || fail "valid first-boot Hub info was rejected"
[ -f "$OUTPUT" ] || fail "helper did not create the first-boot output path"
[ "$(cat "$OUTPUT")" = '{"apiUrl":"http://192.168.40.12:8080"}' ] \
  || fail "published LAN URL did not match validated Hub info"
ok "valid first-boot Hub info publishes LAN API URL"

MALFORMED_ROOT="$TMP_ROOT/malformed"
MALFORMED_OUTPUT="$MALFORMED_ROOT/artifacts/guardianposse-grid/dist/public/hub-lan.json"
mkdir -p "$(dirname "$MALFORMED_OUTPUT")"
printf '{"apiUrl":"http://192.168.1.5:8080"}\n' > "$MALFORMED_OUTPUT"
cat > "$MALFORMED_ROOT/hub-info.env" <<'HUBINFO'
HUB_IP=192.168.40.invalid
HUB_PORT=8080
HUBINFO
if bash "$HELPER" "$MALFORMED_ROOT" 8080 >/dev/null 2>&1; then
  fail "malformed IPv4 input was accepted"
fi
[ ! -e "$MALFORMED_OUTPUT" ] || fail "stale output survived malformed input"
ok "malformed IPv4 input removes stale URL"

MISMATCH_ROOT="$TMP_ROOT/mismatch"
MISMATCH_OUTPUT="$MISMATCH_ROOT/artifacts/guardianposse-grid/dist/public/hub-lan.json"
mkdir -p "$(dirname "$MISMATCH_OUTPUT")"
printf '{"apiUrl":"http://192.168.1.5:8080"}\n' > "$MISMATCH_OUTPUT"
cat > "$MISMATCH_ROOT/hub-info.env" <<'HUBINFO'
HUB_IP=192.168.40.12
HUB_PORT=8081
HUBINFO
if bash "$HELPER" "$MISMATCH_ROOT" 8080 >/dev/null 2>&1; then
  fail "Hub/API port mismatch was accepted"
fi
[ ! -e "$MISMATCH_OUTPUT" ] || fail "stale output survived Hub/API port mismatch"
ok "stale port mismatch removes previous URL"

echo "PASS: $PASS Hub LAN config tests"
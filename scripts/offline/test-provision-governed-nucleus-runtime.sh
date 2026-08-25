#!/usr/bin/env bash
# Focused static/idempotency checks for provision-governed-nucleus-runtime.sh.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROVISIONER="$SCRIPT_DIR/provision-governed-nucleus-runtime.sh"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

fail() { printf 'FAIL: %s\n' "$1" >&2; exit 1; }
assert_contains() { grep -qF "$2" "$1" || fail "$3"; }
assert_not_contains() { ! grep -qF "$2" "$1" || fail "$3"; }

mkdir -p "$TMP/artifacts/api-server/src/lib"
printf 'lossless NC2 test codec\n' > "$TMP/artifacts/api-server/src/lib/embeddedCodec.ts"

NUCLEUS_REPO_ROOT="$TMP" bash "$PROVISIONER" >/dev/null
MANIFEST="$TMP/.nucleus/state/governed-compression-manifest.json"
[ -f "$MANIFEST" ] || fail "manifest was not created"
FIRST_HASH="$(sha256sum "$MANIFEST" | awk '{print $1}')"
assert_contains "$MANIFEST" '"schema": "governed-compression-manifest-v1"' "manifest uses the runtime schema"
assert_contains "$MANIFEST" '"mode": "lossless"' "NC2 is recorded as lossless"
assert_contains "$MANIFEST" '"governanceOnly": true' "codebook is governance-only"
assert_contains "$MANIFEST" '"appliesTo": "future-codebook-mode-only"' "codebook is not applied to lossless NC2"
assert_contains "$MANIFEST" '"status": "unavailable"' "RTOS status is unavailable without a run record"
assert_contains "$MANIFEST" '"onTarget": false' "manifest makes no on-target claim"
assert_not_contains "$MANIFEST" 'lossless NC2 test codec' "manifest contains no codec source data"

NUCLEUS_REPO_ROOT="$TMP" bash "$PROVISIONER" >/dev/null
[ "$FIRST_HASH" = "$(sha256sum "$MANIFEST" | awk '{print $1}')" ] ||
  fail "second identical run changed the manifest"

printf '{"entries":[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15]}\n' > "$TMP/.nucleus/codebook.json"
NUCLEUS_REPO_ROOT="$TMP" bash "$PROVISIONER" >/dev/null
assert_contains "$MANIFEST" '"status": "present-verified"' "optional codebook fingerprint is recorded when present"
assert_contains "$MANIFEST" '"governanceOnly": true' "optional codebook remains governance-only"

mkdir -p "$TMP/native/gp-rtos-harness/build"
cat > "$TMP/native/gp-rtos-harness/build/gp-rtos-run.json" <<'EOF'
{"harness":"gp-rtos-native","codec":"NC2-LZ77","scheduler":"FreeRTOS GCC POSIX",
"receipts":[{"roundtripValid":true}],"summary":{"result":"PASS"}}
EOF
NUCLEUS_REPO_ROOT="$TMP" bash "$PROVISIONER" >/dev/null
assert_contains "$MANIFEST" '"status": "recorded-simulator-port"' "compatible passing simulator record is available"

printf 'OK: governed Nucleus provisioner static/idempotency checks passed\n'
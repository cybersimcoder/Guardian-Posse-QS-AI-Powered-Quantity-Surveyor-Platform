#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

cat > "$TMP/config.json" <<'EOF'
{
  "installer": "fixture",
  "releaseVersion": "1.2.3",
  "bundleDigest": "sha256:fixture",
  "targetArchitecture": "linux/arm64",
  "componentVersions": {"api": "1.2.3", "nucleus": "2"},
  "dependencies": [{"name":"node","present":true,"version":"20.0.0"}],
  "readiness": {
    "api":{"required":true,"ready":true,"detail":"health"},
    "postgresql":{"required":true,"ready":true,"detail":"SELECT 1"},
    "nucleusEncoder":{"required":false,"ready":false,"detail":"not installed"},
    "nucleusDecoder":{"required":false,"ready":false,"detail":"not installed"},
    "ollama":{"required":true,"ready":true,"detail":"version"},
    "model":{"required":true,"ready":true,"detail":"fixture"},
    "govRnd":{"required":true,"ready":true,"detail":"local chain"},
    "auditStorage":{"required":true,"ready":true,"detail":"archive"},
    "webSurfaces":{"required":false,"ready":false,"detail":"not installed"}
  }
}
EOF

node "$SCRIPT_DIR/installation-receipt.mjs" write --config "$TMP/config.json" --output "$TMP/installation-readiness.json" >/dev/null
node "$SCRIPT_DIR/verify-installation-receipt.mjs" verify --file "$TMP/installation-readiness.json" --expected-architecture linux/arm64 >/dev/null

if node "$SCRIPT_DIR/verify-installation-receipt.mjs" verify --file "$TMP/installation-readiness.json" --expected-architecture win32/x64 >/dev/null 2>&1; then
  echo "architecture mismatch was accepted" >&2
  exit 1
fi

cp "$TMP/installation-readiness.json" "$TMP/tampered.json"
node -e 'const fs=require("fs");const p=process.argv[1],r=JSON.parse(fs.readFileSync(p));r.installer="tampered";fs.writeFileSync(p,JSON.stringify(r))' "$TMP/tampered.json"
if node "$SCRIPT_DIR/verify-installation-receipt.mjs" verify --file "$TMP/tampered.json" >/dev/null 2>&1; then
  echo "tampered receipt was accepted" >&2
  exit 1
fi

printf '{not-json\n' > "$TMP/malformed.json"
if node "$SCRIPT_DIR/verify-installation-receipt.mjs" verify --file "$TMP/malformed.json" >/dev/null 2>&1; then
  echo "malformed receipt was accepted" >&2
  exit 1
fi
if node "$SCRIPT_DIR/verify-installation-receipt.mjs" verify --file "$TMP" >/dev/null 2>&1; then
  echo "unreadable receipt path was accepted" >&2
  exit 1
fi

cp "$TMP/installation-readiness.json" "$TMP/missing-component.json"
node --input-type=module - "$TMP/missing-component.json" <<'NODE'
import crypto from "node:crypto";
import fs from "node:fs";
const [file] = process.argv.slice(2);
const stable = (value) => Array.isArray(value)
  ? value.map(stable)
  : value && typeof value === "object"
    ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key])]))
    : value;
const receipt = JSON.parse(fs.readFileSync(file, "utf8"));
delete receipt.readiness.api;
const { receiptHash: _oldHash, ...payload } = receipt;
receipt.receiptHash = crypto.createHash("sha256").update(JSON.stringify(stable(payload))).digest("hex");
fs.writeFileSync(file, JSON.stringify(receipt));
NODE
if node "$SCRIPT_DIR/verify-installation-receipt.mjs" verify --file "$TMP/missing-component.json" >/dev/null 2>&1; then
  echo "receipt with a missing component check was accepted" >&2
  exit 1
fi

node -e 'const fs=require("fs");const p=process.argv[1],c=JSON.parse(fs.readFileSync(p));c.readiness.api.ready=false;fs.writeFileSync(process.argv[2],JSON.stringify(c))' \
  "$TMP/config.json" "$TMP/not-ready-config.json"
node "$SCRIPT_DIR/installation-receipt.mjs" write --config "$TMP/not-ready-config.json" --output "$TMP/not-ready.json" >/dev/null
set +e
node "$SCRIPT_DIR/verify-installation-receipt.mjs" verify --file "$TMP/not-ready.json" >/dev/null 2>&1
not_ready_rc=$?
set -e
if [ "$not_ready_rc" -ne 2 ]; then
  echo "valid NOT_READY receipt returned $not_ready_rc instead of 2" >&2
  exit 1
fi

printf 'installation receipt contract: PASS\n'
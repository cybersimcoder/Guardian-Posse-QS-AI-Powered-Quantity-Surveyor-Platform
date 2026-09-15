#!/usr/bin/env bash
set -euo pipefail
ROOT="$(mktemp -d)"; trap 'chmod -R u+w "$ROOT" 2>/dev/null || true; rm -rf "$ROOT"' EXIT
SCRIPT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/install-gp-rtos-proof-package.sh"
openssl genpkey -algorithm ED25519 -out "$ROOT/signing-key.pem"
openssl pkey -in "$ROOT/signing-key.pem" -pubout -out "$ROOT/signing-key.pub.pem"
KEY_ID="$(openssl pkey -pubin -in "$ROOT/signing-key.pub.pem" -outform DER | sha256sum | awk '{print $1}')"
sign_archive() { openssl pkeyutl -sign -rawin -inkey "$ROOT/signing-key.pem" -in "$1" -out "$1.sig"; }
PAYLOAD="$ROOT/payload"; mkdir -p "$PAYLOAD/native/gp-rtos-harness" "$PAYLOAD/artifacts/ai-governance-evidence/dist/public"
cp "$(dirname "$SCRIPT")/../../native/gp-rtos-harness/ai-governance-static-inventory.json" "$PAYLOAD/native/gp-rtos-harness/"
printf 'CRTA-CR MIA-CR IAR-CR ACL-CR\n' >"$PAYLOAD/artifacts/ai-governance-evidence/dist/public/index.html"
mkdir -p "$PAYLOAD/package"
printf '%s\n' '{"spdxVersion":"SPDX-2.3","SPDXID":"SPDXRef-DOCUMENT","packages":[{"SPDXID":"SPDXRef-FreeRTOS","licenseDeclared":"MIT"}]}' >"$PAYLOAD/package/sbom.spdx.json"
cat >"$PAYLOAD/native/gp-rtos-harness/Makefile" <<'EOF'
.PHONY: clean all run
clean: ; rm -rf build
all: ; mkdir -p build
run: all ; printf '%s\n' '{"honesty":"POSIX simulator; NOT on-target; NOT WCET; NOT cert.","receipts":[{"roundtripValid":true},{"roundtripValid":true},{"roundtripValid":true},{"roundtripValid":true},{"roundtripValid":true}],"summary":{"payloads":5,"pass":5,"fail":0,"result":"PASS"}}' > build/gp-rtos-run.json
EOF
seal_payload() {
  local payload="$1" version="$2"
  node - "$payload" "$version" <<'NODE'
const crypto=require("crypto"),fs=require("fs"),path=require("path");
const [root,version]=process.argv.slice(2), files=[];
function visit(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){const a=path.join(dir,e.name);if(e.isDirectory())visit(a);else if(e.isFile()){const r=path.relative(root,a).split(path.sep).join("/");if(r==="package/release-manifest.json")continue;const b=fs.readFileSync(a);files.push({path:r,size:b.length,sha256:crypto.createHash("sha256").update(b).digest("hex")});}}}
visit(root);
fs.writeFileSync(path.join(root,"package/release-manifest.json"),JSON.stringify({schema:"gp.rtos-pcm.release-manifest.v1",packageId:"gp-rtos-pcm-premium",version,algorithm:"sha256",archiveSignatureProfile:"external-detached-ed25519",files},null,2)+"\n");
NODE
}
seal_payload "$PAYLOAD" test-v1
tar -C "$PAYLOAD" -cf "$ROOT/proof.tar" .
HASH="$(sha256sum "$ROOT/proof.tar" | awk '{print $1}')"
sign_archive "$ROOT/proof.tar"
AUTH=(--signature "$ROOT/proof.tar.sig" --trust-key "$ROOT/signing-key.pub.pem" --expected-key-id "$KEY_ID")
if bash "$SCRIPT" --archive "$ROOT/proof.tar" --sha256 "$HASH" "${AUTH[@]}" --root "$ROOT/no-ack" --version test-v1 >/dev/null 2>&1; then exit 1; fi
bash "$SCRIPT" --archive "$ROOT/proof.tar" --sha256 "$HASH" "${AUTH[@]}" --root "$ROOT/install" --version test-v1 --acknowledge-limitations >/dev/null
bash "$SCRIPT" --root "$ROOT/install" --verify-install >/dev/null
[[ -L "$ROOT/install/current" && ! -w "$ROOT/install/releases/test-v1/readiness-receipt.json" ]]
# Exact retries are idempotent.
bash "$SCRIPT" --archive "$ROOT/proof.tar" --sha256 "$HASH" "${AUTH[@]}" --root "$ROOT/install" --version test-v1 --acknowledge-limitations >/dev/null
cp -a "$PAYLOAD" "$ROOT/failing"
sed -i 's/"pass":5/"pass":4/' "$ROOT/failing/native/gp-rtos-harness/Makefile"
tar -C "$ROOT/failing" -cf "$ROOT/failing.tar" .
FAIL_HASH="$(sha256sum "$ROOT/failing.tar" | awk '{print $1}')"
sign_archive "$ROOT/failing.tar"
if bash "$SCRIPT" --archive "$ROOT/failing.tar" --sha256 "$FAIL_HASH" --signature "$ROOT/failing.tar.sig" --trust-key "$ROOT/signing-key.pub.pem" --expected-key-id "$KEY_ID" --root "$ROOT/install" --version test-v2 --acknowledge-limitations >/dev/null 2>&1; then exit 1; fi
[[ "$(readlink "$ROOT/install/current")" == "releases/test-v1" ]]
# A transport-valid archive with payload bytes changed behind the release
# manifest is rejected before package code executes.
cp -a "$PAYLOAD" "$ROOT/tampered"
printf 'tampered\n' >>"$ROOT/tampered/artifacts/ai-governance-evidence/dist/public/index.html"
tar -C "$ROOT/tampered" -cf "$ROOT/tampered.tar" .
TAMPERED_HASH="$(sha256sum "$ROOT/tampered.tar" | awk '{print $1}')"
sign_archive "$ROOT/tampered.tar"
if bash "$SCRIPT" --archive "$ROOT/tampered.tar" --sha256 "$TAMPERED_HASH" --signature "$ROOT/tampered.tar.sig" --trust-key "$ROOT/signing-key.pub.pem" --expected-key-id "$KEY_ID" --root "$ROOT/install" --version tampered --acknowledge-limitations >/dev/null 2>&1; then exit 1; fi
if bash "$SCRIPT" --archive "$ROOT/tampered.tar" --sha256 "$TAMPERED_HASH" --signature "$ROOT/tampered.tar.sig" --trust-key "$ROOT/signing-key.pub.pem" --expected-key-id "$KEY_ID" --root "$ROOT/dry" --version test-v1 --dry-run >/dev/null 2>&1; then exit 1; fi
[[ "$(readlink "$ROOT/install/current")" == "releases/test-v1" ]]
# A second valid release can be rolled back without firmware/device changes.
cp -a "$PAYLOAD" "$ROOT/payload-v2"
seal_payload "$ROOT/payload-v2" test-v2
tar -C "$ROOT/payload-v2" -cf "$ROOT/proof-v2.tar" .
HASH_V2="$(sha256sum "$ROOT/proof-v2.tar" | awk '{print $1}')"
sign_archive "$ROOT/proof-v2.tar"
bash "$SCRIPT" --archive "$ROOT/proof-v2.tar" --sha256 "$HASH_V2" --signature "$ROOT/proof-v2.tar.sig" --trust-key "$ROOT/signing-key.pub.pem" --expected-key-id "$KEY_ID" --root "$ROOT/install" --version test-v2 --acknowledge-limitations >/dev/null
[[ "$(readlink "$ROOT/install/current")" == "releases/test-v2" ]]
bash "$SCRIPT" --root "$ROOT/install" --rollback >/dev/null
[[ "$(readlink "$ROOT/install/current")" == "releases/test-v1" ]]
bash "$SCRIPT" --root "$ROOT/install" --uninstall >/dev/null
[[ ! -e "$ROOT/install/current" && -d "$ROOT/install/releases/test-v1" ]]
mkdir -p "$ROOT/bad"; printf x >"$ROOT/bad/x"; tar -C "$ROOT/bad" -cf "$ROOT/bad.tar" x --transform='s|x|../escape|'
BAD="$(sha256sum "$ROOT/bad.tar"|awk '{print $1}')"
sign_archive "$ROOT/bad.tar"
if bash "$SCRIPT" --archive "$ROOT/bad.tar" --sha256 "$BAD" --signature "$ROOT/bad.tar.sig" --trust-key "$ROOT/signing-key.pub.pem" --expected-key-id "$KEY_ID" --root "$ROOT/other" --dry-run >/dev/null 2>&1; then exit 1; fi
echo "PASS: GP-RTOS proof-package installer regression tests"
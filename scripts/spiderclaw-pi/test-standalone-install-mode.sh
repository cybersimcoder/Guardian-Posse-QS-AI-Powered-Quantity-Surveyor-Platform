#!/usr/bin/env bash
# Fixture regression for the current extracted SovereignPi PI1 install path.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
INSTALLER="$SCRIPT_DIR/install.sh"
MAPPER="$SCRIPT_DIR/install-standalone-web-surfaces.sh"
INVENTORY="$SCRIPT_DIR/PI1-TOOL-INVENTORY.json"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
PASS=0
FAIL=0
ok() { printf '  PASS  %s\n' "$1"; PASS=$((PASS + 1)); }
bad() { printf '  FAIL  %s\n' "$1" >&2; FAIL=$((FAIL + 1)); }

for script in "$INSTALLER" "$MAPPER" "$SCRIPT_DIR/supercharge-install.sh" \
  "$SCRIPT_DIR/sovereignpi-standalone.sh"; do
  if bash -n "$script"; then ok "shell syntax: $(basename "$script")"; else bad "shell syntax: $(basename "$script")"; fi
done

BUNDLE="$TMP/extracted"
INSTALLED="$TMP/install"
mkdir -p "$BUNDLE" "$INSTALLED"
python3 - "$INVENTORY" "$BUNDLE" <<'PY'
import json, pathlib, sys
inventory = json.loads(pathlib.Path(sys.argv[1]).read_text())
root = pathlib.Path(sys.argv[2])
for item in inventory["includedRequired"]:
    target = root / item["bundlePath"]
    target.parent.mkdir(parents=True, exist_ok=True)
    if item["kind"] == "file":
        target.write_bytes(b"x" * item["minimumBytes"])
    else:
        target.mkdir(parents=True, exist_ok=True)
        for index in range(item.get("minimumFiles", 1)):
            size = item["minimumBytes"] if index == 0 else 1
            (target / f"fixture-{index}.bin").write_bytes(b"x" * size)
inventory_copy = root / "standalone/scripts/PI1-TOOL-INVENTORY.json"
inventory_copy.parent.mkdir(parents=True, exist_ok=True)
inventory_copy.write_bytes(pathlib.Path(sys.argv[1]).read_bytes())
(root / "SOVEREIGNPI-BUNDLE-METADATA.json").write_text(
    '{"bundleFormat":"sovereignpi-standalone-v1","runtimeArchitecture":"arm64","piInstallSupported":true}\n'
)
PY
for file in sovereignpi-standalone.sh supercharge-install.sh install.sh \
  install-standalone-web-surfaces.sh firstboot-setup.sh hw-profile.sh \
  codebook-adapt.sh provision-db.sql provision-keys.mjs spiderclaw.service \
  spiderclaw-nginx.conf wait-for-ollama.sh run-api.sh \
  verify-pi1-tool-inventory.sh PI1-TOOL-INVENTORY.json; do
  cp "$SCRIPT_DIR/$file" "$BUNDLE/standalone/scripts/$file"
done
cp "$SCRIPT_DIR/codebooks/lite.json" "$BUNDLE/standalone/scripts/codebooks/lite.json"
cp -a "$BUNDLE/api-server/dist" "$INSTALLED/dist"
cp "$BUNDLE/api-server/package.json" "$INSTALLED/package.json"
cp -a "$BUNDLE/api-server/node_modules" "$INSTALLED/node_modules"
cp -a "$BUNDLE/web" "$INSTALLED/web"
cp -a "$BUNDLE/standalone/scripts" "$INSTALLED/sovereignpi-scripts"

write_manifest() {
  (
    cd "$BUNDLE"
    find . -type f ! -name MANIFEST.sha256 -print0 |
      sort -z | xargs -0 sha256sum > MANIFEST.sha256
  )
}
write_manifest

if SPIDERCLAW_INSTALL_DIR="$INSTALLED" bash "$INSTALLER" \
  --standalone-extracted="$BUNDLE" --verify-standalone-only >"$TMP/preflight.out" 2>&1; then
  ok "extracted standalone mode passes verified-byte installer preflight without tarball"
else
  bad "extracted standalone mode passes verified-byte installer preflight without tarball"
  cat "$TMP/preflight.out"
fi

if grep -Fq 'archive SHA-256 was not retained' "$INSTALLER" &&
   grep -Fq '"bundleSha256":null' "$INSTALLER" &&
   grep -Fq 'archive-bound readiness receipt omitted' "$INSTALLER"; then
  ok "extracted mode reports unavailable archive digest without fabricating one"
else
  bad "extracted mode reports unavailable archive digest without fabricating one"
fi

printf 'tampered runtime copy\n' >> "$INSTALLED/node_modules/fixture-0.bin"
if SPIDERCLAW_INSTALL_DIR="$INSTALLED" bash "$INSTALLER" \
  --standalone-extracted="$BUNDLE" --verify-standalone-only >"$TMP/copy-mismatch.out" 2>&1; then
  bad "preflight rejects installed runtime bytes that differ from the bundle manifest"
else
  ok "preflight rejects installed runtime bytes that differ from the bundle manifest"
fi
cp "$BUNDLE/api-server/node_modules/fixture-0.bin" "$INSTALLED/node_modules/fixture-0.bin"
if SPIDERCLAW_INSTALL_DIR="$INSTALLED" bash "$INSTALLER" \
  --standalone-extracted="$BUNDLE" --verify-standalone-only >/dev/null 2>&1; then
  ok "restored installed runtime passes full copied-file manifest verification"
else
  bad "restored installed runtime passes full copied-file manifest verification"
fi

GATE_BIN="$TMP/gate-bin"
mkdir -p "$GATE_BIN"
cat > "$GATE_BIN/psql" <<'MOCK'
#!/usr/bin/env bash
echo 1
MOCK
cat > "$GATE_BIN/curl" <<'MOCK'
#!/usr/bin/env bash
url="${!#}"
case "$url" in
  */api/log-agg/install-readiness)
    printf '%s\n' '{"ok":true,"checks":{"eventStore":true,"writeOnceArchive":true}}' ;;
  */api/spiderclaw/field/status) printf '{}\n' ;;
  *) printf '{"ok":true}\n' ;;
esac
MOCK
cat > "$GATE_BIN/node" <<'MOCK'
#!/usr/bin/env bash
cat >/dev/null
MOCK
chmod +x "$GATE_BIN/psql" "$GATE_BIN/curl" "$GATE_BIN/node"
if bash -s -- "$INSTALLER" "$BUNDLE" "$TMP/gate-keys" "$GATE_BIN" >"$TMP/gate.out" 2>&1 <<'UNIT'
set -euo pipefail
source <(sed '/^require_root$/,$d' "$1")
PATH="$4:$PATH"
STANDALONE_EXTRACTED_ROOT="$2"
BUNDLE_MANIFEST="$2/MANIFEST.sha256"
KEYS_DIR="$3"
API_ONLY=true
WEB_GATE_SURFACES=()
phase7_governance_gate
UNIT
then
  if python3 - "$TMP/gate-keys/install-verification-receipt.json" <<'PY'
import json, pathlib, sys
receipt = json.loads(pathlib.Path(sys.argv[1]).read_text())
assert receipt["bundleSha256"] is None
assert receipt["webSurfacesReady"] is False
assert receipt["webSurfacesChecked"] == []
assert "archive digest unavailable" in receipt["attestation"]
assert receipt["localRuntime"].startswith("AVAILABLE:")
assert receipt["installationAcceptance"].startswith("NOT_READY:")
assert "status" not in receipt
PY
  then
    ok "governance-gate control-flow success path writes local-only receipt without undefined logger"
  else
    bad "governance-gate control-flow success path writes local-only receipt without undefined logger"
    cat "$TMP/gate.out"
  fi
else
  bad "governance-gate control-flow success path writes local-only receipt without undefined logger"
  cat "$TMP/gate.out"
fi
set +e
bash -s -- "$INSTALLER" "$BUNDLE" "$TMP/gate-keys" >"$TMP/acceptance.out" 2>&1 <<'UNIT'
set -euo pipefail
source <(sed '/^require_root$/,$d' "$1")
STANDALONE_EXTRACTED_ROOT="$2"
INSTALLATION_RECEIPT="$3/installation-readiness.json"
write_installation_readiness_receipt
UNIT
acceptance_rc=$?
set -e
if [ "$acceptance_rc" -eq 20 ] &&
   grep -Fq 'governed installation acceptance remains NOT_READY' "$TMP/acceptance.out" &&
   [ ! -e "$TMP/gate-keys/installation-readiness.json" ]; then
  ok "extracted standalone install refuses READY when archive-bound and governed acceptance evidence are missing"
else
  bad "extracted standalone install refuses READY when archive-bound and governed acceptance evidence are missing"
  cat "$TMP/acceptance.out"
fi

if SPIDERCLAW_INSTALL_DIR="$INSTALLED" bash "$INSTALLER" \
  --verify-standalone-only >"$TMP/no-mode.out" 2>&1; then
  bad "legacy install cannot use standalone preflight without explicit extracted mode"
else
  ok "legacy install cannot use standalone preflight without explicit extracted mode"
fi

MOCK_BIN="$TMP/mock-bin"
mkdir -p "$MOCK_BIN"
cat > "$MOCK_BIN/id" <<'MOCK'
#!/usr/bin/env bash
[[ "${1:-}" == "-u" ]] && { echo 0; exit 0; }
exit 1
MOCK
cat > "$MOCK_BIN/uname" <<'MOCK'
#!/usr/bin/env bash
[[ "${1:-}" == "-m" ]] && { echo aarch64; exit 0; }
exec /usr/bin/uname "$@"
MOCK
chmod +x "$MOCK_BIN/id" "$MOCK_BIN/uname"
if PATH="$MOCK_BIN:$PATH" SPIDERCLAW_INSTALL_DIR="$TMP/unused-legacy-target" \
  bash "$INSTALLER" --bundle="$TMP/missing-legacy.tar.gz" >"$TMP/legacy.out" 2>&1; then
  bad "legacy path does not substitute extracted mode for a missing archive"
elif grep -Fq 'Verified local bundle is required' "$TMP/legacy.out"; then
  ok "legacy path does not substitute extracted mode for a missing archive"
else
  bad "legacy path does not substitute extracted mode for a missing archive"
  cat "$TMP/legacy.out"
fi
if grep -Fq 'Verified local bundle is required' "$INSTALLER" &&
   grep -Fq 'Bundle SHA-256 evidence is required' "$INSTALLER" &&
   grep -Fq 'Manifest hash does not authenticate bundle bytes' "$INSTALLER"; then
  ok "legacy archive mode retains all explicit digest/manifest requirements"
else
  bad "legacy archive mode retains all explicit digest/manifest requirements"
fi

# A missing required tool must still fail the extracted-mode installer preflight.
rm -f "$BUNDLE/standalone/scripts/install.sh"
write_manifest
if SPIDERCLAW_INSTALL_DIR="$INSTALLED" bash "$INSTALLER" \
  --standalone-extracted="$BUNDLE" --verify-standalone-only >"$TMP/missing.out" 2>&1; then
  bad "standalone preflight rejects missing inventory-required installer"
else
  ok "standalone preflight rejects missing inventory-required installer"
fi

WEB_SOURCE="$TMP/web-source"
WEB_ROOT="$TMP/web-root"
mkdir -p "$WEB_SOURCE/guardian-qs" "$WEB_SOURCE/guardianposse-grid" \
  "$WEB_ROOT/guardianposse-grid/guardianposse-grid"
printf '<html>qs</html>\n' > "$WEB_SOURCE/guardian-qs/index.html"
printf '<html>grid</html>\n' > "$WEB_SOURCE/guardianposse-grid/index.html"
printf 'stale nested fixture\n' > "$WEB_ROOT/guardianposse-grid/guardianposse-grid/stale.txt"
if endpoints="$(bash "$MAPPER" "$WEB_SOURCE" "$WEB_ROOT")" &&
   endpoints_again="$(bash "$MAPPER" "$WEB_SOURCE" "$WEB_ROOT")" &&
   [ "$endpoints" = $'/\n/guardianposse-grid/' ] &&
   [ "$endpoints_again" = "$endpoints" ] &&
   grep -q 'grid' "$WEB_ROOT/guardianposse-grid/index.html" &&
   [ ! -e "$WEB_ROOT/guardianposse-grid/guardianposse-grid" ] &&
   grep -Fq 'location /guardianposse-grid/' "$SCRIPT_DIR/spiderclaw-nginx.conf" &&
   grep -Fq 'WEB_GATE_SURFACES' "$INSTALLER"; then
  ok "guardianposse-grid maps idempotently to nginx guardianposse-grid and its readiness probe"
else
  bad "guardianposse-grid maps idempotently to nginx guardianposse-grid and its readiness probe"
fi

if grep -Fq -- '--standalone-extracted="$BUNDLE_ROOT"' "$SCRIPT_DIR/sovereignpi-standalone.sh" &&
   grep -Fq 'exec bash "$INSTALL_DIR/sovereignpi-scripts/pi2-field-agent.sh"' "$SCRIPT_DIR/sovereignpi-standalone.sh" &&
   grep -Fq 'bash "$INSTALL_DIR/sovereignpi-scripts/supercharge-install.sh"' "$SCRIPT_DIR/sovereignpi-standalone.sh" &&
   grep -Fq 'INSTALL_ARGS+=(--standalone-extracted="$STANDALONE_EXTRACTED_ROOT")' \
     "$SCRIPT_DIR/supercharge-install.sh"; then
  ok "PI1 receives extracted mode while PI2 keeps its separate agent path"
else
  bad "PI1 receives extracted mode while PI2 keeps its separate agent path"
fi
if python3 - "$SCRIPT_DIR/sovereignpi-standalone.sh" <<'PY'
import pathlib, sys
source = pathlib.Path(sys.argv[1]).read_text()
stage_verify = source.index("PI1 staged copy verified:")
make_immutable = source.index('chown -R root:root "$COPY_STAGE"')
exec_root_script = source.index('exec bash "$INSTALL_DIR/sovereignpi-scripts/supercharge-install.sh"')
assert stage_verify < make_immutable < exec_root_script
assert 'chmod -R a-w "$COPY_STAGE"' in source
for copied in ("api-server/dist", "api-server/package.json", "api-server/node_modules",
               "BUNDLE_ROOT/web", "standalone/scripts"):
    assert copied in source
assert "MANIFEST.sha256 changed while staging" in source
PY
then
  ok "PI1 stages all copied executable/runtime/static trees and verifies them before root script execution"
else
  bad "PI1 stages all copied executable/runtime/static trees and verifies them before root script execution"
fi

printf '\nStandalone install regression: %d passed, %d failed\n' "$PASS" "$FAIL"
[[ "$FAIL" -eq 0 ]]
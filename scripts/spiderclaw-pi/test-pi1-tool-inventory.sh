#!/usr/bin/env bash
# Offline fixture for the current ARM64 SovereignPi standalone PI1 payload gate.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
CHECKER="$SCRIPT_DIR/verify-pi1-tool-inventory.sh"
INVENTORY="$SCRIPT_DIR/PI1-TOOL-INVENTORY.json"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
PASS=0
FAIL=0
ok() { printf '  PASS  %s\n' "$1"; PASS=$((PASS + 1)); }
bad() { printf '  FAIL  %s\n' "$1" >&2; FAIL=$((FAIL + 1)); }

assert() {
  local label="$1"
  shift
  if "$@"; then ok "$label"; else bad "$label"; fi
}

bash -n "$CHECKER" && ok "inventory verifier shell syntax" || bad "inventory verifier shell syntax"
bash -n "$SCRIPT_DIR/sovereignpi-standalone.sh" &&
  ok "standalone launcher shell syntax" || bad "standalone launcher shell syntax"

if python3 - "$INVENTORY" "$TMP/fixture" <<'PY'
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
        count = item.get("minimumFiles", 1)
        for index in range(count):
            size = item["minimumBytes"] if index == 0 else 1
            (target / f"fixture-{index}.bin").write_bytes(b"x" * size)
inventory_target = root / "standalone/scripts/PI1-TOOL-INVENTORY.json"
inventory_target.parent.mkdir(parents=True, exist_ok=True)
inventory_target.write_bytes(pathlib.Path(sys.argv[1]).read_bytes())
PY
then
  ok "required payload fixture staged from explicit inventory"
else
  bad "required payload fixture staged from explicit inventory"
fi

write_manifest() {
  (
    cd "$TMP/fixture"
    find . -type f ! -name MANIFEST.sha256 -print0 |
      sort -z | xargs -0 sha256sum > MANIFEST.sha256
  )
}
write_manifest
if bash "$CHECKER" --bundle-root "$TMP/fixture" >"$TMP/good.out" 2>&1; then
  ok "all inventory bytes verify while target readiness stays unverified"
else
  bad "all inventory bytes verify while target readiness stays unverified"
  cat "$TMP/good.out"
fi

python3 - "$INVENTORY" "$TMP/fixture" <<'PY'
import json, pathlib, sys
item = json.loads(pathlib.Path(sys.argv[1]).read_text())["includedRequired"][0]
(pathlib.Path(sys.argv[2]) / item["bundlePath"]).unlink()
PY
write_manifest
if bash "$CHECKER" --bundle-root "$TMP/fixture" >"$TMP/missing.out" 2>&1; then
  bad "missing required tool fails even when omitted from file manifest"
else
  ok "missing required tool fails even when omitted from file manifest"
fi

# Restore the file and prove the manifest itself cannot omit a delivered tool.
python3 - "$INVENTORY" "$TMP/fixture" <<'PY'
import json, pathlib, sys
item = json.loads(pathlib.Path(sys.argv[1]).read_text())["includedRequired"][0]
target = pathlib.Path(sys.argv[2]) / item["bundlePath"]
target.parent.mkdir(parents=True, exist_ok=True)
target.write_bytes(b"x" * item["minimumBytes"])
PY
write_manifest
python3 - "$INVENTORY" "$TMP/fixture/MANIFEST.sha256" <<'PY'
import json, pathlib, sys
item = json.loads(pathlib.Path(sys.argv[1]).read_text())["includedRequired"][0]
manifest = pathlib.Path(sys.argv[2])
manifest.write_text("\n".join(
    line for line in manifest.read_text().splitlines()
    if line.split("  ", 1)[-1].removeprefix("./") != item["bundlePath"]
) + "\n")
PY
if bash "$CHECKER" --bundle-root "$TMP/fixture" >"$TMP/unmanifested.out" 2>&1; then
  bad "delivered tool omitted from integrity manifest is rejected"
else
  ok "delivered tool omitted from integrity manifest is rejected"
fi

write_manifest
python3 - "$INVENTORY" "$TMP/fixture" <<'PY'
import json, pathlib, sys
item = json.loads(pathlib.Path(sys.argv[1]).read_text())["includedRequired"][1]
(pathlib.Path(sys.argv[2]) / item["bundlePath"]).write_bytes(b"tampered")
PY
if bash "$CHECKER" --bundle-root "$TMP/fixture" >"$TMP/tampered.out" 2>&1; then
  bad "tampered required tool bytes fail checksum verification"
else
  ok "tampered required tool bytes fail checksum verification"
fi

ROUTE="$ROOT/artifacts/api-server/src/routes/kojie-hub.ts"
if grep -Fq 'function _buildPiBundle()' "$ROUTE" &&
   grep -Fq 'src: "scripts/spiderclaw-pi"' "$ROUTE" &&
   grep -Fq '"/kojie/sovereignpi-standalone-bundle"' "$ROUTE" &&
   grep -Fq 'sovereignpi-standalone-bundle.tar.gz' "$ROUTE"; then
  ok "inventory names the current standalone ARM64 bundle builder and download"
else
  bad "inventory names the current standalone ARM64 bundle builder and download"
fi

if grep -Fq 'verify-pi1-tool-inventory.sh' "$SCRIPT_DIR/sovereignpi-standalone.sh" &&
   grep -Fq 'sha256sum' "$CHECKER" &&
   grep -Fq '"status": "NOT_VERIFIED"' "$INVENTORY" &&
   grep -Fq 'physical-pi-installation' "$INVENTORY"; then
  ok "launcher gates on inventory and retains physical readiness boundary"
else
  bad "launcher gates on inventory and retains physical readiness boundary"
fi

printf '\nPI1 tool inventory regression: %d passed, %d failed\n' "$PASS" "$FAIL"
[[ "$FAIL" -eq 0 ]]
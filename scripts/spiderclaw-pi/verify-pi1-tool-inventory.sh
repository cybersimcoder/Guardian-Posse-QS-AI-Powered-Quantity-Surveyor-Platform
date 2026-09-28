#!/usr/bin/env bash
# Verify the authoritative standalone archive's sealed bytes and required PI1
# field/governance payload inventory. This proves package contents only.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BUNDLE_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
INSTALLED_ROOT=""
while [ "$#" -gt 0 ]; do
  case "$1" in
    --bundle-root) BUNDLE_ROOT="${2:-}"; shift 2 ;;
    --installed-root) INSTALLED_ROOT="${2:-}"; shift 2 ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
done

[ -n "$BUNDLE_ROOT" ] && [ -d "$BUNDLE_ROOT" ] || {
  echo "PI1 inventory: bundle root is missing." >&2
  exit 1
}
[ -z "$INSTALLED_ROOT" ] || [ -d "$INSTALLED_ROOT" ] || {
  echo "PI1 inventory: installed copy root is missing." >&2
  exit 1
}
INVENTORY="$BUNDLE_ROOT/standalone/scripts/PI1-TOOL-INVENTORY.json"
MANIFEST="$BUNDLE_ROOT/MANIFEST.sha256"
[ -f "$INVENTORY" ] || { echo "PI1 inventory: required tool inventory is missing." >&2; exit 1; }
[ -f "$MANIFEST" ] || { echo "PI1 inventory: MANIFEST.sha256 is missing." >&2; exit 1; }

python3 - "$BUNDLE_ROOT" "$INVENTORY" "$MANIFEST" "$INSTALLED_ROOT" <<'PY'
import json
import os
import pathlib
import re
import subprocess
import sys
import hashlib

root = pathlib.Path(sys.argv[1]).resolve()
inventory_path = pathlib.Path(sys.argv[2])
manifest_path = pathlib.Path(sys.argv[3])
installed_root = pathlib.Path(sys.argv[4]).resolve() if sys.argv[4] else None

def fail(message):
    print(f"PI1 inventory: {message}", file=sys.stderr)
    raise SystemExit(1)

try:
    inventory = json.loads(inventory_path.read_text(encoding="utf-8"))
except Exception as error:
    fail(f"cannot read inventory: {error}")

if inventory.get("schema") != "sovereignpi.pi1-tool-inventory.v1":
    fail("unsupported inventory schema")
if inventory.get("packageId") != "sovereignpi-pi1-field-governance":
    fail("unexpected package identity")
readiness = inventory.get("readinessBoundary", {})
if readiness.get("status") != "NOT_VERIFIED" or readiness.get("packagePresenceIsReadiness") is not False:
    fail("inventory must not claim target readiness from package presence")
if not readiness.get("requiredTargetEvidence") or not readiness.get("signatureBoundary"):
    fail("explicit readiness and signature boundaries are required")

try:
    checked = subprocess.run(
        ["sha256sum", "-c", "--quiet", str(manifest_path)],
        cwd=root,
        text=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        check=False,
    )
except OSError as error:
    fail(f"cannot run sha256sum: {error}")
if checked.returncode:
    fail("bundle file integrity check failed; " + checked.stdout.strip().splitlines()[-1])

try:
    manifest_lines = manifest_path.read_text(encoding="utf-8").splitlines()
except Exception as error:
    fail(f"cannot read checksum manifest: {error}")
manifested = set()
manifest_hashes = {}
for line in manifest_lines:
    match = re.fullmatch(r"([0-9a-fA-F]{64})  (.+)", line)
    if not match:
        fail("malformed checksum manifest entry")
    relative = match.group(2).removeprefix("./")
    manifested.add(relative)
    manifest_hashes[relative] = match.group(1).lower()

if "standalone/scripts/PI1-TOOL-INVENTORY.json" not in manifested:
    fail("tool inventory bytes are not covered by MANIFEST.sha256")

tools = inventory.get("includedRequired")
if not isinstance(tools, list) or not tools:
    fail("includedRequired must be a non-empty explicit inventory")
seen_ids, seen_paths = set(), set()
for tool in tools:
    tool_id, rel = tool.get("id"), tool.get("bundlePath")
    if not isinstance(tool_id, str) or not tool_id or tool_id in seen_ids:
        fail("required tool IDs must be unique and non-empty")
    if not isinstance(rel, str) or not rel or rel.startswith("/") or ".." in pathlib.PurePosixPath(rel).parts:
        fail(f"{tool_id}: unsafe or missing bundlePath")
    if rel in seen_paths:
        fail(f"{tool_id}: duplicate required bundlePath")
    seen_ids.add(tool_id)
    seen_paths.add(rel)
    target = (root / rel).resolve()
    if root not in target.parents:
        fail(f"{tool_id}: bundlePath escapes the bundle root")
    if tool.get("kind") == "file":
        if not target.is_file():
            fail(f"{tool_id}: required delivered file is missing: {rel}")
        byte_count = target.stat().st_size
        file_count = 1
        expected_paths = {rel}
    elif tool.get("kind") == "directory":
        if not target.is_dir():
            fail(f"{tool_id}: required delivered directory is missing: {rel}")
        files = sorted(path for path in target.rglob("*") if path.is_file())
        byte_count = sum(path.stat().st_size for path in files)
        file_count = len(files)
        expected_paths = {
            path.relative_to(root).as_posix()
            for path in files
        }
    else:
        fail(f"{tool_id}: kind must be file or directory")
    try:
        minimum_bytes = int(tool["minimumBytes"])
    except (KeyError, TypeError, ValueError):
        fail(f"{tool_id}: minimumBytes is required")
    if minimum_bytes <= 0 or byte_count < minimum_bytes:
        fail(f"{tool_id}: delivered bytes {byte_count} are below required {minimum_bytes}")
    minimum_files = int(tool.get("minimumFiles", 1))
    if file_count < minimum_files:
        fail(f"{tool_id}: delivered file count {file_count} is below required {minimum_files}")
    if not expected_paths.issubset(manifested):
        fail(f"{tool_id}: required delivered path is absent from MANIFEST.sha256")

if installed_root is not None:
    copy_mappings = (
        ("api-server/dist/", "dist/"),
        ("api-server/package.json", "package.json"),
        ("api-server/node_modules/", "node_modules/"),
        ("web/", "web/"),
        ("standalone/scripts/", "sovereignpi-scripts/"),
    )
    expected_copy = {}
    for source_path, digest in manifest_hashes.items():
        for source_prefix, installed_prefix in copy_mappings:
            if source_path == source_prefix.rstrip("/"):
                expected_copy[installed_prefix.rstrip("/")] = digest
                break
            if source_prefix.endswith("/") and source_path.startswith(source_prefix):
                suffix = source_path[len(source_prefix):]
                expected_copy[installed_prefix + suffix] = digest
                break

    actual_copy = set()
    copy_roots = {path.split("/", 1)[0] for path in expected_copy}
    for root_name in copy_roots:
        copy_root = installed_root / root_name
        if copy_root.is_symlink():
            fail(f"installed copy root is a symbolic link: {root_name}")
        if copy_root.is_file():
            actual_copy.add(root_name)
            continue
        if not copy_root.is_dir():
            fail(f"installed copy root is missing: {root_name}")
        for directory, dirnames, filenames in os.walk(copy_root, followlinks=False):
            current = pathlib.Path(directory)
            for name in list(dirnames):
                path = current / name
                if path.is_symlink():
                    fail(f"installed copy contains a symbolic link: {path.relative_to(installed_root)}")
            for name in filenames:
                path = current / name
                rel = path.relative_to(installed_root).as_posix()
                if not path.is_file() or path.is_symlink():
                    fail(f"installed copy contains a non-regular file: {rel}")
                actual_copy.add(rel)
    if actual_copy != set(expected_copy):
        missing = sorted(set(expected_copy) - actual_copy)
        extra = sorted(actual_copy - set(expected_copy))
        fail(f"installed copy file set differs from manifest (missing={missing[:3]}, extra={extra[:3]})")
    for relative, expected_digest in expected_copy.items():
        target = installed_root / relative
        digest = hashlib.sha256(target.read_bytes()).hexdigest()
        if digest != expected_digest:
            fail(f"installed copy differs from MANIFEST.sha256: {relative}")
    print(f"PI1 installed copy verified: {len(expected_copy)} executable/runtime/static files match MANIFEST.sha256.")

print(f"PI1 inventory verified: {len(tools)} required payload entries; integrity only, target readiness NOT_VERIFIED.")
PY
#!/usr/bin/env bash
# SovereignPi portable launcher — runs from the extracted standalone bundle.
# PI1 is a full local hub; PI2 is a small local telemetry agent that reports to PI1.
set -euo pipefail

ROLE=""
BUNDLE_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
HUB_URL=""
ENROLLMENT_TOKEN=""
ALLOW_NETWORK_DISCOVERY=false

usage() {
  cat <<'EOF'
Usage:
  sudo bash standalone/scripts/sovereignpi-standalone.sh --role pi1 [--bundle-root PATH] [--allow-network-discovery]
  sudo bash standalone/scripts/sovereignpi-standalone.sh --role pi2 --hub-url https://PI1-HOST/api --enrollment-token TOKEN [--bundle-root PATH]

PI1 installs the self-governing local hub. Network discovery/configuration is disabled
unless --allow-network-discovery is explicitly supplied.
PI2 generates its own Ed25519 key, consumes a one-time operator enrollment token, then sends verified receipts.
EOF
}

fail() {
  echo "SovereignPi installer: $*" >&2
  exit 1
}

validate_pi2_hub_url() {
  python3 - "$1" <<'PY'
import ipaddress, re, sys
from urllib.parse import urlsplit
try:
    raw = sys.argv[1]
    if not re.fullmatch(r"[A-Za-z0-9:/._~\-\[\]]+", raw) or len(raw) > 2048:
        raise ValueError("unsafe URL characters")
    u = urlsplit(raw)
    if not u.hostname or u.username is not None or u.password is not None:
        raise ValueError("invalid authority")
    if u.netloc.endswith(":"):
        raise ValueError("empty port")
    _ = u.port
    if u.query or u.fragment:
        raise ValueError("query and fragment are not allowed")
    api_path = u.path.rstrip("/")
    if not api_path.endswith("/api") or "//" in api_path:
        raise ValueError("Hub URL must include the API base path ending in /api")
    if any(part in {".", ".."} for part in api_path.split("/")):
        raise ValueError("invalid API base path")
    if u.scheme == "https":
        raise SystemExit(0)
    if u.scheme != "http":
        raise ValueError("unsupported scheme")
    host = u.hostname.lower()
    try:
        is_loopback = ipaddress.ip_address(host).is_loopback
    except ValueError:
        is_loopback = host == "localhost"
        if not re.fullmatch(r"(?=.{1,253}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)(?:\.(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?))*", host):
            raise ValueError("invalid DNS hostname")
    if not is_loopback:
        raise ValueError("cleartext HTTP is limited to loopback")
except Exception:
    raise SystemExit(1)
PY
}

require_supported_pi_runtime() {
  local host_arch node_major bundle_arch
  host_arch="$(uname -m)"
  case "$host_arch" in
    aarch64|arm64) ;;
    *) fail "unsupported architecture '$host_arch'. This package supports 64-bit ARM Raspberry Pi hosts only." ;;
  esac

  command -v node >/dev/null 2>&1 || fail "Node.js 20 or newer is required."
  node_major="$(node --version | sed -E 's/^v([0-9]+).*/\1/')"
  [ "$node_major" -ge 20 ] 2>/dev/null || fail "Node.js 20 or newer is required (found $(node --version))."
  for command in curl openssl python3 sha256sum systemctl; do
    command -v "$command" >/dev/null 2>&1 || fail "required command '$command' is unavailable."
  done

  [ -f SOVEREIGNPI-BUNDLE-METADATA.json ] || fail "bundle metadata is missing; obtain a current ARM64 release."
  bundle_arch="$(python3 - <<'PY'
import json
with open("SOVEREIGNPI-BUNDLE-METADATA.json", encoding="utf-8") as source:
    metadata = json.load(source)
if not metadata.get("piInstallSupported"):
    raise SystemExit(2)
print(metadata.get("runtimeArchitecture", "unknown"))
PY
)" || fail "bundle metadata does not declare an installable ARM64 Pi runtime."
  case "$bundle_arch" in
    arm64|aarch64) ;;
    *) fail "bundle runtime '$bundle_arch' does not match this ARM64 Pi. Build/download an ARM64 release." ;;
  esac
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --role) ROLE="${2:-}"; shift 2 ;;
    --hub-url) HUB_URL="${2:-}"; shift 2 ;;
    --enrollment-token) ENROLLMENT_TOKEN="${2:-}"; shift 2 ;;
    --bundle-root) BUNDLE_ROOT="${2:-}"; shift 2 ;;
    --allow-network-discovery) ALLOW_NETWORK_DISCOVERY=true; shift ;;
    --help|-h) usage; exit 0 ;;
    *) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
done

[ "$(id -u)" -eq 0 ] || { echo "Run with sudo." >&2; exit 1; }
[ "$ROLE" = "pi1" ] || [ "$ROLE" = "pi2" ] || { echo "--role must be pi1 or pi2." >&2; exit 2; }
if [ "$ROLE" = "pi2" ]; then
  [ -n "$HUB_URL" ] || { echo "PI2 requires --hub-url https://PI1-HOST/api" >&2; exit 2; }
fi

cd "$BUNDLE_ROOT"
require_supported_pi_runtime
[ -f MANIFEST.sha256 ] || { echo "MANIFEST.sha256 not found in $BUNDLE_ROOT." >&2; exit 1; }
if [ "$ROLE" = "pi1" ]; then
  [ -f "$BUNDLE_ROOT/standalone/scripts/verify-pi1-tool-inventory.sh" ] || {
    echo "PI1 tool inventory verifier is missing from $BUNDLE_ROOT." >&2
    exit 1
  }
  bash "$BUNDLE_ROOT/standalone/scripts/verify-pi1-tool-inventory.sh" --bundle-root "$BUNDLE_ROOT"
else
  sha256sum -c MANIFEST.sha256
fi
if [ "$ROLE" = "pi2" ]; then
  validate_pi2_hub_url "$HUB_URL" ||
    { echo "PI2 Hub URL must use HTTPS; cleartext HTTP is allowed only for loopback." >&2; exit 2; }
fi

INSTALL_DIR="/opt/spiderclaw"
install -d -m 0755 "$INSTALL_DIR"
if [ "$ROLE" = "pi1" ]; then
  MANIFEST_SHA256="$(sha256sum "$BUNDLE_ROOT/MANIFEST.sha256" | awk '{print $1}')"
  bash "$BUNDLE_ROOT/standalone/scripts/verify-pi1-tool-inventory.sh" \
    --bundle-root "$BUNDLE_ROOT" ||
    fail "PI1 bundle bytes changed after initial verification"
  [ -d "$BUNDLE_ROOT/api-server/node_modules" ] ||
    fail "bundle is missing its packaged production runtime."

  COPY_STAGE="$(mktemp -d "$INSTALL_DIR/.sovereignpi-stage.XXXXXX")"
  cleanup_copy_stage() {
    [ -z "${COPY_STAGE:-}" ] || rm -rf "$COPY_STAGE"
  }
  trap cleanup_copy_stage EXIT
  cp -a "$BUNDLE_ROOT/api-server/dist" "$COPY_STAGE/dist"
  cp -a "$BUNDLE_ROOT/api-server/package.json" "$COPY_STAGE/package.json"
  cp -a "$BUNDLE_ROOT/api-server/node_modules" "$COPY_STAGE/node_modules"
  [ ! -d "$BUNDLE_ROOT/web" ] || cp -a "$BUNDLE_ROOT/web" "$COPY_STAGE/web"
  cp -a "$BUNDLE_ROOT/standalone/scripts" "$COPY_STAGE/sovereignpi-scripts"

  [ "$(sha256sum "$BUNDLE_ROOT/MANIFEST.sha256" | awk '{print $1}')" = "$MANIFEST_SHA256" ] ||
    fail "MANIFEST.sha256 changed while staging the PI1 installation"
  python3 - "$BUNDLE_ROOT/MANIFEST.sha256" "$COPY_STAGE" <<'PY' ||
import hashlib, os, pathlib, re, sys
manifest_path = pathlib.Path(sys.argv[1])
stage = pathlib.Path(sys.argv[2]).resolve()
mapping = (
    ("api-server/dist/", "dist/"),
    ("api-server/package.json", "package.json"),
    ("api-server/node_modules/", "node_modules/"),
    ("web/", "web/"),
    ("standalone/scripts/", "sovereignpi-scripts/"),
)
expected = {}
for line in manifest_path.read_text(encoding="utf-8").splitlines():
    match = re.fullmatch(r"([0-9a-fA-F]{64})  (.+)", line)
    if not match:
        raise SystemExit("malformed manifest entry while verifying staged PI1 copy")
    source, digest = match.group(2).removeprefix("./"), match.group(1).lower()
    for source_prefix, dest_prefix in mapping:
        if source == source_prefix.rstrip("/"):
            expected[dest_prefix.rstrip("/")] = digest
            break
        if source_prefix.endswith("/") and source.startswith(source_prefix):
            expected[dest_prefix + source[len(source_prefix):]] = digest
            break
if not expected:
    raise SystemExit("manifest has no files for the PI1 installed-copy roots")
actual = set()
roots = {relative.split("/", 1)[0] for relative in expected}
for root_name in roots:
    root = stage / root_name
    if root.is_symlink():
        raise SystemExit(f"staged PI1 copy root is a symbolic link: {root_name}")
    if root.is_file():
        actual.add(root_name)
        continue
    if not root.is_dir():
        raise SystemExit(f"staged PI1 copy root is missing: {root_name}")
    for current, dirs, files in os.walk(root, followlinks=False):
        current_path = pathlib.Path(current)
        for name in dirs:
            path = current_path / name
            if path.is_symlink():
                raise SystemExit(f"staged PI1 copy contains a symbolic link: {path.relative_to(stage)}")
        for name in files:
            path = current_path / name
            relative = path.relative_to(stage).as_posix()
            if path.is_symlink() or not path.is_file():
                raise SystemExit(f"staged PI1 copy contains a non-regular file: {relative}")
            actual.add(relative)
if actual != set(expected):
    missing, extra = sorted(set(expected) - actual), sorted(actual - set(expected))
    raise SystemExit(f"staged PI1 file set differs from manifest (missing={missing[:3]}, extra={extra[:3]})")
for relative, wanted in expected.items():
    actual_digest = hashlib.sha256((stage / relative).read_bytes()).hexdigest()
    if actual_digest != wanted:
        raise SystemExit(f"staged PI1 file differs from MANIFEST.sha256: {relative}")
print(f"PI1 staged copy verified: {len(expected)} files match MANIFEST.sha256.")
PY
    fail "staged PI1 executable/runtime/static bytes do not match MANIFEST.sha256"
  [ "$(sha256sum "$BUNDLE_ROOT/MANIFEST.sha256" | awk '{print $1}')" = "$MANIFEST_SHA256" ] ||
    fail "MANIFEST.sha256 changed during PI1 staged-copy verification"
  chown -R root:root "$COPY_STAGE"
  chmod -R a-w "$COPY_STAGE"

  rm -rf "$INSTALL_DIR/dist" "$INSTALL_DIR/package.json" \
    "$INSTALL_DIR/node_modules" "$INSTALL_DIR/web" "$INSTALL_DIR/sovereignpi-scripts"
  mv "$COPY_STAGE/dist" "$INSTALL_DIR/dist"
  mv "$COPY_STAGE/package.json" "$INSTALL_DIR/package.json"
  mv "$COPY_STAGE/node_modules" "$INSTALL_DIR/node_modules"
  [ ! -d "$COPY_STAGE/web" ] || mv "$COPY_STAGE/web" "$INSTALL_DIR/web"
  mv "$COPY_STAGE/sovereignpi-scripts" "$INSTALL_DIR/sovereignpi-scripts"
  rm -rf "$COPY_STAGE"
  COPY_STAGE=""
  trap - EXIT

  FLAGS=(--repo-root="$INSTALL_DIR" --skip-net --standalone-extracted="$BUNDLE_ROOT")
  if [ "$ALLOW_NETWORK_DISCOVERY" = "true" ]; then
    FLAGS=(--repo-root="$INSTALL_DIR" --dry-run-net --standalone-extracted="$BUNDLE_ROOT")
  fi
  exec bash "$INSTALL_DIR/sovereignpi-scripts/supercharge-install.sh" "${FLAGS[@]}"
fi

# PI2 retains its separate runtime/agent copy and enrollment path.
cp -a "$BUNDLE_ROOT/api-server/dist" "$INSTALL_DIR/"
cp -a "$BUNDLE_ROOT/api-server/package.json" "$INSTALL_DIR/package.json"
[ -d "$BUNDLE_ROOT/api-server/node_modules" ] || fail "bundle is missing its packaged production runtime."
cp -a "$BUNDLE_ROOT/api-server/node_modules" "$INSTALL_DIR/"
[ ! -d "$BUNDLE_ROOT/web" ] || cp -a "$BUNDLE_ROOT/web" "$INSTALL_DIR/"
cp -a "$BUNDLE_ROOT/standalone/scripts" "$INSTALL_DIR/sovereignpi-scripts"
[ -n "$ENROLLMENT_TOKEN" ] || { echo "PI2 requires --enrollment-token from an authorized operator." >&2; exit 2; }

exec bash "$INSTALL_DIR/sovereignpi-scripts/pi2-field-agent.sh" --hub-url "$HUB_URL" --enrollment-token "$ENROLLMENT_TOKEN"
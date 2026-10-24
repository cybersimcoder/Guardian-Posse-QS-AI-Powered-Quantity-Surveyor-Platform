#!/usr/bin/env bash
# Offline installer and signature gate for the VeriGate Edge Evaluation Runtime.
set -euo pipefail

die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
usage() {
  cat <<'EOF'
Usage: install-verigate-edge-evaluation-runtime.sh --archive FILE [options]
  --signature FILE         Detached Ed25519 signature over FILE
  --trust-key FILE         Independently pinned Ed25519 public key
  --expected-key-id HEX    SHA-256 of the public key DER encoding
  --sha256 HEX             Expected archive SHA-256 (otherwise FILE.sha256)
  --version NAME           Release version (default: archive digest)
  --root DIR               Installation root (default: ~/.local/verigate-edge)
  --acknowledge-limitations
                           Required before activation
  --dry-run                Verify media and payload without activating
EOF
}

ARCHIVE="" SIGNATURE="" TRUST_KEY="" EXPECTED_KEY_ID="" EXPECTED="" VERSION=""
ROOT="${VERIGATE_EDGE_ROOT:-$HOME/.local/verigate-edge}" DRY_RUN=0 ACK=0
while (($#)); do
  case "$1" in
    --archive) ARCHIVE="${2:-}"; shift 2 ;;
    --archive=*) ARCHIVE="${1#*=}"; shift ;;
    --signature) SIGNATURE="${2:-}"; shift 2 ;;
    --signature=*) SIGNATURE="${1#*=}"; shift ;;
    --trust-key) TRUST_KEY="${2:-}"; shift 2 ;;
    --trust-key=*) TRUST_KEY="${1#*=}"; shift ;;
    --expected-key-id) EXPECTED_KEY_ID="${2:-}"; shift 2 ;;
    --expected-key-id=*) EXPECTED_KEY_ID="${1#*=}"; shift ;;
    --sha256) EXPECTED="${2:-}"; shift 2 ;;
    --sha256=*) EXPECTED="${1#*=}"; shift ;;
    --version) VERSION="${2:-}"; shift 2 ;;
    --version=*) VERSION="${1#*=}"; shift ;;
    --root) ROOT="${2:-}"; shift 2 ;;
    --root=*) ROOT="${1#*=}"; shift ;;
    --acknowledge-limitations) ACK=1; shift ;;
    --dry-run) DRY_RUN=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) die "unknown option: $1" ;;
  esac
done
[[ "$(uname -s)" == Linux ]] || die "Linux is required"
[[ "$(uname -m)" == x86_64 || "$(uname -m)" == aarch64 ]] || die "only Linux x86_64 and aarch64 are supported"
command -v sha256sum >/dev/null || die "sha256sum is required"
command -v tar >/dev/null || die "tar is required"
command -v node >/dev/null || die "Node.js 20+ is required"
NODE_MAJOR="$(node -p 'Number(process.versions.node.split(".")[0])')"
(( NODE_MAJOR >= 20 )) || die "Node.js 20 or newer is required"
command -v openssl >/dev/null || die "openssl is required"
command -v diff >/dev/null || die "diff is required"
[[ -f "$ARCHIVE" ]] || die "--archive must name a local kit"
[[ -f "$SIGNATURE" ]] || die "--signature must name the detached signature"
[[ -f "$TRUST_KEY" ]] || die "--trust-key must name an independently pinned public key"
EXPECTED_KEY_ID="${EXPECTED_KEY_ID,,}"
[[ "$EXPECTED_KEY_ID" =~ ^[a-f0-9]{64}$ ]] || die "--expected-key-id must be a SHA-256 key ID"
ACTUAL="$(sha256sum "$ARCHIVE" | awk '{print tolower($1)}')"
if [[ -z "$EXPECTED" && -f "$ARCHIVE.sha256" ]]; then EXPECTED="$(awk 'NR==1 {print $1}' "$ARCHIVE.sha256")"; fi
EXPECTED="${EXPECTED,,}"
[[ "$EXPECTED" =~ ^[a-f0-9]{64}$ && "$EXPECTED" == "$ACTUAL" ]] || die "archive SHA-256 mismatch"
ACTUAL_KEY_ID="$(openssl pkey -pubin -in "$TRUST_KEY" -outform DER | sha256sum | awk '{print $1}')"
[[ "$ACTUAL_KEY_ID" == "$EXPECTED_KEY_ID" ]] || die "publisher trust-key ID mismatch"
openssl pkeyutl -verify -pubin -inkey "$TRUST_KEY" -rawin -in "$ARCHIVE" -sigfile "$SIGNATURE" >/dev/null 2>&1 ||
  die "publisher Ed25519 signature verification failed"
VERSION="${VERSION:-$ACTUAL}"
[[ "$VERSION" =~ ^[A-Za-z0-9._-]{1,128}$ ]] || die "unsafe release version"

while IFS= read -r member; do
  [[ -n "$member" && "$member" != /* && "$member" != ../* && "$member" != *"/../"* && "$member" != ".." ]] ||
    die "unsafe archive member: $member"
done < <(tar -tzf "$ARCHIVE")
if tar -tvzf "$ARCHIVE" | awk 'substr($0,1,1)=="l" || substr($0,1,1)=="h"{found=1} END{exit(found?0:1)}'; then
  die "archive links are not permitted"
fi

verify_payload() {
  local release="$1"
  node - "$release" "$VERSION" <<'NODE'
const crypto = require("crypto"), fs = require("fs"), path = require("path");
const [root, version] = process.argv.slice(2);
const manifestPath = path.join(root, "package/release-manifest.json");
const sbomPath = path.join(root, "package/sbom.spdx.json");
if (!fs.existsSync(manifestPath) || !fs.existsSync(sbomPath)) throw Error("release manifest or SPDX SBOM missing");
const m = JSON.parse(fs.readFileSync(manifestPath));
if (m.schema !== "verigate.edge.release-manifest.v1" || m.packageId !== "verigate-edge-evaluation-runtime" ||
    m.version !== version || m.platform !== "linux" || JSON.stringify(m.architectures) !== JSON.stringify(["x86_64","aarch64"]) ||
    m.algorithm !== "sha256" || m.archiveSignatureProfile !== "external-detached-ed25519" || !Array.isArray(m.files)) throw Error("invalid release manifest");
const expected = new Map();
for (const row of m.files) {
  if (!row || typeof row.path !== "string" || row.path.startsWith("/") || row.path.split("/").includes("..") ||
      !/^[a-f0-9]{64}$/.test(row.sha256 || "") || !Number.isSafeInteger(row.size) || row.size < 0 || expected.has(row.path))
    throw Error("unsafe or duplicate manifest entry");
  expected.set(row.path, row);
}
const actual = [];
function walk(dir) {
  for (const e of fs.readdirSync(dir, {withFileTypes:true})) {
    const a = path.join(dir, e.name);
    if (e.isDirectory()) walk(a);
    else if (e.isFile()) {
      const r = path.relative(root, a).split(path.sep).join("/");
      if (r !== "package/release-manifest.json" && r !== "package/sbom.spdx.json" &&
          r !== "share/trusted-release.json") actual.push(r);
    } else throw Error("unsupported extracted entry");
  }
}
walk(root); actual.sort();
const declared = [...expected.keys()].sort();
if (JSON.stringify(actual) !== JSON.stringify(declared)) throw Error("installed payload differs from exact manifest");
for (const r of actual) {
  const b = fs.readFileSync(path.join(root, r)), row = expected.get(r);
  if (b.length !== row.size || crypto.createHash("sha256").update(b).digest("hex") !== row.sha256) throw Error(`payload mismatch: ${r}`);
}
const sb = JSON.parse(fs.readFileSync(sbomPath));
if (sb.spdxVersion !== "SPDX-2.3" || sb.SPDXID !== "SPDXRef-DOCUMENT" ||
    !Array.isArray(sb.packages) || !Array.isArray(sb.files) ||
    sb.files.length !== m.files.length || sb.packages[0]?.licenseDeclared !== "MIT") throw Error("invalid SPDX 2.3 SBOM");
NODE
  [[ -x "$release/bin/verigate-edge" && -x "$release/acceptance.sh" ]] || die "standalone CLI or acceptance test missing"
}

TMP="$(mktemp -d)"
cleanup() { rm -rf "$TMP"; }
trap cleanup EXIT
tar -xzf "$ARCHIVE" -C "$TMP" --no-same-owner --no-same-permissions
mapfile -t roots < <(find "$TMP" -mindepth 1 -maxdepth 1 -type d -print)
[[ "${#roots[@]}" -eq 1 ]] || die "archive must contain exactly one kit directory"
RELEASE="${roots[0]}"
verify_payload "$RELEASE"
cat >"$RELEASE/share/trusted-release.json" <<EOF
{"schema":"verigate.edge.trusted-release.v1","version":"$VERSION","archiveSha256":"$ACTUAL","publisherKeyId":"$EXPECTED_KEY_ID","signatureAlgorithm":"Ed25519","archiveSignatureVerified":true,"limitationsAcknowledged":false,"readiness":"PENDING_ACCEPTANCE"}
EOF
"$RELEASE/acceptance.sh"
if ((DRY_RUN)); then
  echo "NOT_READY: detached Ed25519 signature, SHA-256, exact manifest, SPDX SBOM, payload, and acceptance scenarios verified; nothing activated"
  exit 0
fi
(( ACK )) || die "--acknowledge-limitations is required before activation"
mkdir -p "$ROOT/releases"
TARGET="$ROOT/releases/$VERSION"
if [[ -e "$TARGET" ]]; then
  [[ -d "$TARGET" ]] || die "release path already exists and is not a directory"
  diff -qr --exclude=trusted-release.json "$RELEASE" "$TARGET" >/dev/null ||
    die "existing release differs from the signed archive"
else
  mv "$RELEASE" "$TARGET"
fi
cat >"$TARGET/share/trusted-release.json" <<EOF
{"schema":"verigate.edge.trusted-release.v1","version":"$VERSION","archiveSha256":"$ACTUAL","publisherKeyId":"$EXPECTED_KEY_ID","signatureAlgorithm":"Ed25519","archiveSignatureVerified":true,"limitationsAcknowledged":true,"readiness":"SYNTHETIC_EVALUATION_READY"}
EOF
chmod 755 "$TARGET/bin/verigate-edge" "$TARGET/acceptance.sh"
ln -sfn "releases/$VERSION" "$ROOT/current"
echo "VERIGATE_EDGE_READY: $ROOT/current"
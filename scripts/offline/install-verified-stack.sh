#!/usr/bin/env bash
# Guardian Posse — AI Governor + Gov^rnd verified offline stack installer
#
# This is the customer-facing, fail-closed installer for one content-addressed
# bundle. It deliberately has no package-manager, download, or Hub fallback.
#
# Usage:
#   bash scripts/offline/install-verified-stack.sh \
#     --bundle /media/usb/guardian-posse-verified-stack-pi-<digest>.tar.gz \
#     --sha256 /media/usb/guardian-posse-verified-stack-pi-<digest>.tar.gz.sha256 \
#     --manifest /media/usb/guardian-posse-verified-stack-pi-<digest>.manifest.json \
#     --signature /media/usb/guardian-posse-verified-stack-pi-<digest>.manifest.sig \
#     --public-key /etc/guardian-posse/release-ed25519-public.pem \
#     --target pi
#
# Targets are desktop, hub, and pi. The bundle builder is
# scripts/offline/build-verified-stack.sh.

set -euo pipefail

TARGET=""
BUNDLE=""
SHA256_FILE=""
MANIFEST=""
SIGNATURE=""
PUBLIC_KEY="${GP_VERIFIED_STACK_PUBLIC_KEY:-}"
INSTALL_DIR="${GP_VERIFIED_STACK_DIR:-}"
READY_FILE=""
RECEIPT=""
CHECKS_FILE=""
FAILURE_REASON=""
SUCCESS=0

usage() {
  sed -n '2,/^$/p' "${BASH_SOURCE[0]}" | sed 's/^# \?//'
}

die() {
  FAILURE_REASON="$*"
  printf 'ERROR: %s\n' "$FAILURE_REASON" >&2
  exit 1
}

sha256_file() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | awk '{print $1}'
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | awk '{print $1}'
  else
    die "a local SHA-256 tool is required (sha256sum or shasum)"
  fi
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --bundle)   [[ $# -ge 2 ]] || die "--bundle requires a local path"; BUNDLE="$2"; shift 2 ;;
    --bundle=*) BUNDLE="${1#*=}"; shift ;;
    --sha256)   [[ $# -ge 2 ]] || die "--sha256 requires a local path"; SHA256_FILE="$2"; shift 2 ;;
    --sha256=*) SHA256_FILE="${1#*=}"; shift ;;
    --manifest)   [[ $# -ge 2 ]] || die "--manifest requires a local path"; MANIFEST="$2"; shift 2 ;;
    --manifest=*) MANIFEST="${1#*=}"; shift ;;
    --signature)   [[ $# -ge 2 ]] || die "--signature requires a local path"; SIGNATURE="$2"; shift 2 ;;
    --signature=*) SIGNATURE="${1#*=}"; shift ;;
    --public-key)   [[ $# -ge 2 ]] || die "--public-key requires a trusted local path"; PUBLIC_KEY="$2"; shift 2 ;;
    --public-key=*) PUBLIC_KEY="${1#*=}"; shift ;;
    --target)   [[ $# -ge 2 ]] || die "--target requires desktop, hub, or pi"; TARGET="$2"; shift 2 ;;
    --target=*) TARGET="${1#*=}"; shift ;;
    --install-dir)   [[ $# -ge 2 ]] || die "--install-dir requires a local path"; INSTALL_DIR="$2"; shift 2 ;;
    --install-dir=*) INSTALL_DIR="${1#*=}"; shift ;;
    -h|--help) usage; exit 0 ;;
    *) die "unknown option '$1' (use --help)" ;;
  esac
done

if [[ -z "$INSTALL_DIR" ]]; then
  if [[ "$TARGET" == "pi" || "$EUID" -eq 0 ]]; then
    INSTALL_DIR="/opt/guardian-posse"
  else
    INSTALL_DIR="${HOME}/.local/share/guardian-posse"
  fi
fi
READY_FILE="$INSTALL_DIR/READY"
RECEIPT="$INSTALL_DIR/installation-receipt.json"
CHECKS_FILE="$INSTALL_DIR/.installation-checks.tsv"
mkdir -p "$INSTALL_DIR"
rm -f "$READY_FILE" "$RECEIPT" "$CHECKS_FILE"

record_check() {
  local name="$1" result="$2" detail="$3"
  printf '%s\t%s\t%s\n' "$name" "$result" "$detail" >> "$CHECKS_FILE"
  if [[ "$result" == "PASS" ]]; then
    printf '  ✓ %s — %s\n' "$name" "$detail"
  else
    printf '  ✗ %s — %s\n' "$name" "$detail" >&2
    die "$name failed: $detail"
  fi
}

write_receipt() {
  local status="$1"
  local digest="${2:-unavailable}"
  node - "$RECEIPT" "$status" "$digest" "$TARGET" "$BUNDLE" "$MANIFEST" "$CHECKS_FILE" "$FAILURE_REASON" <<'NODE'
const fs = require("fs");
const crypto = require("crypto");
const [output, status, digest, target, bundle, manifest, checksFile, failure] =
  process.argv.slice(2);
const checks = fs.existsSync(checksFile)
  ? fs.readFileSync(checksFile, "utf8").trim().split("\n").filter(Boolean).map(line => {
      const [name, result, ...detail] = line.split("\t");
      return { name, result, detail: detail.join("\t") };
    })
  : [];
const receipt = {
  schema: "guardian-posse.offline-installation-receipt.v1",
  product: "AI Governor + Gov^rnd verified offline stack",
  status,
  selfAssessment: status === "READY"
    ? "local bundle, runtime, model, components, and health checks passed; not a certification"
    : "NOT READY — installation is incomplete or failed; no READY state is valid",
  target,
  bundle: { path: bundle, sha256: digest, manifest },
  components: ["ai-governor", "govrnd", "audit-storage", "nucleus", `operator-${target}`],
  checks,
  failure: failure || null,
  recordedAt: new Date().toISOString(),
};
receipt.receiptDigest = crypto.createHash("sha256")
  .update(JSON.stringify(receipt))
  .digest("hex");
fs.writeFileSync(output, JSON.stringify(receipt, null, 2) + "\n", { mode: 0o600 });
console.log(JSON.stringify(receipt, null, 2));
NODE
}

on_exit() {
  local rc="$1"
  if [[ "$rc" -ne 0 ]]; then
    rm -f "$READY_FILE"
    write_receipt "NOT_READY" "${BUNDLE_DIGEST:-unavailable}" || true
    printf 'Installation receipt (NOT_READY): %s\n' "$RECEIPT" >&2
  fi
  exit "$rc"
}
trap 'on_exit "$?"' EXIT

[[ -n "$BUNDLE" && -n "$TARGET" ]] ||
  die "--bundle and --target are required; use --help for the documented command"
case "$TARGET" in desktop|hub|pi) ;; *) die "unsupported target '$TARGET' (use desktop, hub, or pi)" ;; esac
[[ -f "$BUNDLE" ]] || die "local bundle not found: $BUNDLE"
SHA256_FILE="${SHA256_FILE:-${BUNDLE}.sha256}"
MANIFEST="${MANIFEST:-${BUNDLE%.tar.gz}.manifest.json}"
SIGNATURE="${SIGNATURE:-${MANIFEST%.json}.sig}"
[[ -f "$SHA256_FILE" ]] || die "local SHA-256 evidence is required: $SHA256_FILE"
[[ -f "$MANIFEST" ]] || die "local bundle manifest is required: $MANIFEST"
[[ -f "$SIGNATURE" ]] || die "local manifest signature is required: $SIGNATURE"
[[ -f "$PUBLIC_KEY" ]] || die "trusted Ed25519 public key is required via --public-key or GP_VERIFIED_STACK_PUBLIC_KEY"

printf '\nGuardian Posse — verified offline stack (%s)\n' "$TARGET"
printf 'Bundle: %s\nInstall directory: %s\n\n' "$BUNDLE" "$INSTALL_DIR"

HOST_OS="$(uname -s)"
HOST_ARCH="$(uname -m)"
case "$HOST_OS:$HOST_ARCH" in
  Linux:aarch64|Linux:arm64) PLATFORM="linux/arm64" ;;
  Linux:x86_64|Linux:amd64) PLATFORM="linux/x64" ;;
  Darwin:arm64) PLATFORM="darwin/arm64" ;;
  Darwin:x86_64) PLATFORM="darwin/x64" ;;
  *) PLATFORM="$HOST_OS/$HOST_ARCH" ;;
esac
[[ "$TARGET" != "pi" || "$PLATFORM" == "linux/arm64" ]] ||
  die "Pi target requires a Linux ARM64 host, found $PLATFORM"
record_check "host-architecture" "PASS" "$PLATFORM"

EXPECTED_DIGEST="$(tr -d '[:space:]' < "$SHA256_FILE")"
[[ "$EXPECTED_DIGEST" =~ ^[a-fA-F0-9]{64}$ ]] ||
  die "malformed SHA-256 evidence in $SHA256_FILE"
BUNDLE_DIGEST="$(sha256_file "$BUNDLE")"
[[ "$BUNDLE_DIGEST" == "$EXPECTED_DIGEST" ]] ||
  die "bundle SHA-256 mismatch (expected $EXPECTED_DIGEST, got $BUNDLE_DIGEST)"
record_check "bundle-digest" "PASS" "$BUNDLE_DIGEST"

PUBLIC_KEY_FINGERPRINT="$(sha256_file "$PUBLIC_KEY")"
if ! node - "$MANIFEST" "$SIGNATURE" "$PUBLIC_KEY" <<'NODE'
const fs = require("fs");
const crypto = require("crypto");
const [manifest, signature, publicKeyFile] = process.argv.slice(2);
const key = crypto.createPublicKey(fs.readFileSync(publicKeyFile));
if (key.asymmetricKeyType !== "ed25519" ||
    !crypto.verify(null, fs.readFileSync(manifest), key, fs.readFileSync(signature))) {
  process.exit(1);
}
NODE
then
  die "manifest signature verification failed"
fi
record_check "manifest-signature" "PASS" "trusted Ed25519 key $PUBLIC_KEY_FINGERPRINT"

MANIFEST_RESULT="$(node - "$MANIFEST" "$BUNDLE_DIGEST" "$TARGET" "$PLATFORM" <<'NODE'
const fs = require("fs");
const [file, digest, target, platform] = process.argv.slice(2);
let m;
try { m = JSON.parse(fs.readFileSync(file, "utf8")); }
catch (e) { console.error(`manifest is not valid JSON: ${e.message}`); process.exit(2); }
if (m.schema !== "guardian-posse.verified-stack-manifest.v1") { console.error("unsupported verified stack manifest"); process.exit(2); }
if (m.bundle?.sha256 !== digest) { console.error("manifest does not authenticate bundle bytes"); process.exit(2); }
if (!Array.isArray(m.targets) || !m.targets.includes(target)) { console.error(`manifest does not include target ${target}`); process.exit(2); }
if (!Array.isArray(m.architectures) || !m.architectures.includes(platform)) { console.error(`manifest does not include architecture ${platform}`); process.exit(2); }
const required = ["ai-governor", "govrnd", "audit-storage", "nucleus", `operator-${target}`];
const components = Array.isArray(m.components) ? m.components : [];
for (const id of required) {
  const c = components.find(candidate => candidate.id === id);
  if (!c?.path || !c?.healthCheck) { console.error(`required component contract missing from manifest: ${id}`); process.exit(2); }
}
if (!m.assets?.runtime?.node || !m.assets?.runtime?.ollama || !m.assets?.model?.path ||
    !m.assets?.model?.name || !m.assets?.model?.effectiveName || !m.assets?.model?.sha256) {
  console.error("manifest must name local Node, Ollama, and model assets"); process.exit(2);
}
if (m.assets.model.effectiveName !== `gp-verified:${digest.slice(0, 16)}`) {
  console.error("effective model name must derive from the verified bundle digest"); process.exit(2);
}
const modelArtifact = (m.artifacts ?? []).find(a => a.path === m.assets.model.path);
if (!modelArtifact || modelArtifact.sha256 !== m.assets.model.sha256) {
  console.error("model identity is not bound to the signed artifact set"); process.exit(2);
}
process.stdout.write(JSON.stringify({
  modelName:m.assets.model.name, effectiveModelName:m.assets.model.effectiveName,
  modelSha256:m.assets.model.sha256, modelPath:m.assets.model.path,
  nodePath:m.assets.runtime.node, ollamaPath:m.assets.runtime.ollama, required
}));
NODE
)" || die "manifest validation failed"
record_check "manifest" "PASS" "verified target, architecture, components, and local assets"

EXPECTED_MODEL_NAME="$(node -e 'process.stdout.write(JSON.parse(process.argv[1]).modelName)' "$MANIFEST_RESULT")"
EFFECTIVE_MODEL_NAME="$(node -e 'process.stdout.write(JSON.parse(process.argv[1]).effectiveModelName)' "$MANIFEST_RESULT")"
EXPECTED_MODEL_SHA256="$(node -e 'process.stdout.write(JSON.parse(process.argv[1]).modelSha256)' "$MANIFEST_RESULT")"
EXPECTED_MODEL_PATH="$(node -e 'process.stdout.write(JSON.parse(process.argv[1]).modelPath)' "$MANIFEST_RESULT")"
EXPECTED_NODE_ASSET="$(node -e 'process.stdout.write(JSON.parse(process.argv[1]).nodePath)' "$MANIFEST_RESULT")"
EXPECTED_OLLAMA_ASSET="$(node -e 'process.stdout.write(JSON.parse(process.argv[1]).ollamaPath)' "$MANIFEST_RESULT")"

tar -tzf "$BUNDLE" >/dev/null || die "bundle is not a readable gzip tar archive"
if tar -tzf "$BUNDLE" | grep -Eq '(^|/)\.\.(/|$)|^/'; then
  die "bundle contains unsafe extraction paths"
fi
record_check "archive-safety" "PASS" "readable tar archive with no traversal paths"

STAGE="$(mktemp -d "${TMPDIR:-/tmp}/gp-verified-stack.XXXXXX")"
cleanup_stage() { rm -rf "$STAGE"; }
trap 'rc=$?; cleanup_stage; on_exit "$rc"' EXIT
tar -xzf "$BUNDLE" -C "$STAGE" --no-same-owner --no-same-permissions ||
  die "verified bundle extraction failed"

if ! node - "$STAGE" "$MANIFEST" <<'NODE'
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const [root, manifestFile] = process.argv.slice(2);
const manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
const expected = new Map();
for (const artifact of manifest.artifacts ?? []) {
  if (!artifact.path || artifact.path.startsWith("/") || artifact.path.split("/").includes("..") ||
      !/^[a-f0-9]{64}$/i.test(artifact.sha256)) process.exit(2);
  expected.set(artifact.path, artifact.sha256.toLowerCase());
}
const actual = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const absolute = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(absolute);
    else if (entry.isFile()) actual.push(path.relative(root, absolute).split(path.sep).join("/"));
    else process.exit(1);
  }
}
walk(root);
if (actual.length !== expected.size) process.exit(1);
for (const rel of actual) {
  const digest = crypto.createHash("sha256").update(fs.readFileSync(path.join(root, rel))).digest("hex");
  if (expected.get(rel) !== digest) process.exit(1);
}
NODE
then
  die "one or more extracted artifacts do not match the signed manifest"
fi
record_check "artifact-digests" "PASS" "every extracted artifact matches the signed manifest"

for asset in "$EXPECTED_NODE_ASSET" "$EXPECTED_OLLAMA_ASSET" "$EXPECTED_MODEL_PATH"; do
  [[ -s "$STAGE/$asset" ]] || die "required local asset missing or empty in bundle: $asset"
done
record_check "local-assets" "PASS" "runtime and model assets present in verified bundle"

required_paths=(
  "components/ai-governor/healthcheck.sh"
  "components/govrnd/healthcheck.sh"
  "components/audit-storage/healthcheck.sh"
  "components/nucleus/healthcheck.sh"
  "operator/$TARGET/surface.json"
  "operator/$TARGET/healthcheck.sh"
)
for path in "${required_paths[@]}"; do
  [[ -s "$STAGE/$path" ]] || die "required component asset missing or empty: $path"
done
record_check "component-assets" "PASS" "AI Governor, Gov^rnd, audit storage, Nucleus, and $TARGET surface"

command -v node >/dev/null 2>&1 || die "local Node.js runtime is required; no remote runtime install is attempted"
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[[ "$NODE_MAJOR" -ge 20 ]] || die "local Node.js 20+ required, found $(node -v)"
record_check "local-node-runtime" "PASS" "Node $(node -v)"

command -v ollama >/dev/null 2>&1 ||
  die "local Ollama runtime is required; no remote runtime install or model pull is attempted"
ollama --version >/dev/null 2>&1 || die "local Ollama runtime is not healthy"
record_check "local-model-runtime" "PASS" "local Ollama available; remote model pulls disabled"

rm -rf "$INSTALL_DIR/components" "$INSTALL_DIR/operator" "$INSTALL_DIR/runtime" "$INSTALL_DIR/models" "$INSTALL_DIR/dist" ||
  die "could not clear prior installed component state"
mkdir -p "$INSTALL_DIR" || die "could not create installation directory"
cp -a "$STAGE/components" "$STAGE/operator" "$STAGE/runtime" "$STAGE/models" "$INSTALL_DIR/" ||
  die "could not install required component assets"
[[ ! -d "$STAGE/dist" ]] || cp -a "$STAGE/dist" "$INSTALL_DIR/" ||
  die "could not install local API runtime"
mkdir -p "$INSTALL_DIR/audit" "$INSTALL_DIR/state" "$INSTALL_DIR/nucleus" ||
  die "could not create audit, queue, and Nucleus state directories"
[[ "$(sha256_file "$INSTALL_DIR/$EXPECTED_MODEL_PATH")" == "$EXPECTED_MODEL_SHA256" ]] ||
  die "installed model asset digest does not match the signed manifest"
MODELFILE="$INSTALL_DIR/state/verified-model.Modelfile"
printf 'FROM %s\n' "$INSTALL_DIR/$EXPECTED_MODEL_PATH" > "$MODELFILE" ||
  die "could not create local model import definition"
ollama rm "$EFFECTIVE_MODEL_NAME" >/dev/null 2>&1 || true
ollama create "$EFFECTIVE_MODEL_NAME" -f "$MODELFILE" >/dev/null 2>&1 ||
  die "could not import the signed GGUF model into local Ollama"
ollama show "$EFFECTIVE_MODEL_NAME" --modelfile >/dev/null 2>&1 ||
  die "imported bundle-derived Ollama model cannot be resolved"
cat > "$INSTALL_DIR/state/model-runtime.json" <<EOF
{"requestedName":"$EXPECTED_MODEL_NAME","effectiveName":"$EFFECTIVE_MODEL_NAME","assetSha256":"$EXPECTED_MODEL_SHA256","source":"signed-local-gguf","remoteFallback":false}
EOF
record_check "effective-model" "PASS" "$EFFECTIVE_MODEL_NAME imported from signed GGUF $EXPECTED_MODEL_SHA256"
printf '{"mode":"offline","deliveryStates":["local","queued","replayed","failed"],"queue":"state/govrnd-queue.jsonl"}\n' \
  > "$INSTALL_DIR/state/govrnd-offline.json"
touch "$INSTALL_DIR/state/govrnd-queue.jsonl"
record_check "stack-install" "PASS" "$INSTALL_DIR"

[[ -x "$INSTALL_DIR/operator/$TARGET/surface.json" || -s "$INSTALL_DIR/operator/$TARGET/surface.json" ]] ||
  die "selected operator surface was not installed"
[[ -x "$INSTALL_DIR/components/nucleus/healthcheck.sh" ]] ||
  die "Nucleus component was not installed"
record_check "installed-components" "PASS" "selected operator surface and governed stack installed"

if [[ -f "$INSTALL_DIR/dist/index.js" || -f "$INSTALL_DIR/dist/index.mjs" ]]; then
  record_check "api-bundle" "PASS" "local API runtime entrypoint installed"
else
  die "verified bundle has no local API entrypoint"
fi

for healthcheck in \
  "$INSTALL_DIR/components/ai-governor/healthcheck.sh" \
  "$INSTALL_DIR/components/govrnd/healthcheck.sh" \
  "$INSTALL_DIR/components/audit-storage/healthcheck.sh" \
  "$INSTALL_DIR/components/nucleus/healthcheck.sh" \
  "$INSTALL_DIR/operator/$TARGET/healthcheck.sh"; do
  GP_STACK_ROOT="$INSTALL_DIR" GP_STACK_TARGET="$TARGET" \
    GP_STACK_MODEL="$EFFECTIVE_MODEL_NAME" bash "$healthcheck" ||
    die "component health check failed: ${healthcheck#"$INSTALL_DIR/"}"
  record_check "component-health" "PASS" "${healthcheck#"$INSTALL_DIR/"}"
done

if [[ -n "${GP_VERIFIED_STACK_HEALTH_URL:-}" ]]; then
  if ! node - "$GP_VERIFIED_STACK_HEALTH_URL" <<'NODE'
const http = require("http");
const url = process.argv[2];
const parsed = new URL(url);
if (!["127.0.0.1", "localhost", "::1"].includes(parsed.hostname) || parsed.protocol !== "http:") {
  process.exit(2);
}
const req = http.get(url, res => {
  let body = "";
  res.on("data", c => body += c);
  res.on("end", () => {
    if (res.statusCode !== 200 || !body.trim()) process.exit(1);
    process.exit(0);
  });
});
req.setTimeout(5000, () => { req.destroy(); process.exit(1); });
req.on("error", () => process.exit(1));
NODE
  then
    die "live health URL must be loopback HTTP and return a non-empty 200 response"
  fi
  record_check "health" "PASS" "local health endpoint responded"
else
  record_check "health" "PASS" "local installed-stack health passed (set GP_VERIFIED_STACK_HEALTH_URL for live API probe)"
fi

write_receipt "READY" "$BUNDLE_DIGEST" ||
  die "could not write terminal installation receipt"
chmod 600 "$RECEIPT"
printf 'READY\n' > "$READY_FILE"
SUCCESS=1
printf '\nREADY — verified offline stack installed.\nReceipt: %s\n' "$RECEIPT"
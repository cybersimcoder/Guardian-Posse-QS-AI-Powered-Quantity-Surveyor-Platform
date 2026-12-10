#!/usr/bin/env bash
# Build one content-addressed AI Governor + Gov^rnd offline stack bundle.
#
# The build machine must already have the local Node/Ollama runtime and a
# model asset. Nothing is downloaded by this script. The source directory is
# an already-built application tree containing dist/ and operator/<target>/.
#
#   bash scripts/offline/build-verified-stack.sh \
#     --source ./offline-stack-source --model-asset ./models/phi3-mini.gguf \
#     --model-name phi3:mini --signing-key ./release-ed25519-private.pem \
#     --target pi --out-dir ./dist

set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SOURCE=""
MODEL_ASSET=""
MODEL_NAME=""
TARGET=""
OUT_DIR="${GP_VERIFIED_STACK_OUT_DIR:-scripts/offline/dist}"
ARCHITECTURE=""
SIGNING_KEY=""

die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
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
    --source) [[ $# -ge 2 ]] || die "--source requires a directory"; SOURCE="$2"; shift 2 ;;
    --source=*) SOURCE="${1#*=}"; shift ;;
    --model-asset) [[ $# -ge 2 ]] || die "--model-asset requires a local file"; MODEL_ASSET="$2"; shift 2 ;;
    --model-asset=*) MODEL_ASSET="${1#*=}"; shift ;;
    --model-name) [[ $# -ge 2 ]] || die "--model-name requires an Ollama model name"; MODEL_NAME="$2"; shift 2 ;;
    --model-name=*) MODEL_NAME="${1#*=}"; shift ;;
    --target) [[ $# -ge 2 ]] || die "--target requires desktop, hub, or pi"; TARGET="$2"; shift 2 ;;
    --target=*) TARGET="${1#*=}"; shift ;;
    --out-dir) [[ $# -ge 2 ]] || die "--out-dir requires a directory"; OUT_DIR="$2"; shift 2 ;;
    --out-dir=*) OUT_DIR="${1#*=}"; shift ;;
    --architecture) [[ $# -ge 2 ]] || die "--architecture requires a platform (for example linux/arm64)"; ARCHITECTURE="$2"; shift 2 ;;
    --architecture=*) ARCHITECTURE="${1#*=}"; shift ;;
    --signing-key) [[ $# -ge 2 ]] || die "--signing-key requires a local Ed25519 private key"; SIGNING_KEY="$2"; shift 2 ;;
    --signing-key=*) SIGNING_KEY="${1#*=}"; shift ;;
    -h|--help) sed -n '2,/^$/p' "${BASH_SOURCE[0]}" | sed 's/^# \?//'; exit 0 ;;
    *) die "unknown option '$1'" ;;
  esac
done
[[ -d "$SOURCE" ]] || die "local source directory is required: $SOURCE"
[[ -s "$MODEL_ASSET" ]] || die "local model asset is required: $MODEL_ASSET"
[[ "$MODEL_ASSET" == *.gguf ]] || die "local model asset must be an importable GGUF file"
[[ -s "$SIGNING_KEY" ]] || die "local Ed25519 manifest signing key is required: $SIGNING_KEY"
case "$TARGET" in desktop|hub|pi) ;; *) die "--target must be desktop, hub, or pi" ;; esac
[[ -f "$SOURCE/dist/index.js" || -f "$SOURCE/dist/index.mjs" ]] ||
  die "source must contain a built dist/index.js or dist/index.mjs"
for component in ai-governor govrnd audit-storage nucleus; do
  [[ -x "$SOURCE/components/$component/healthcheck.sh" ]] ||
    die "source must contain executable components/$component/healthcheck.sh"
done
[[ -s "$SOURCE/operator/$TARGET/surface.json" && -x "$SOURCE/operator/$TARGET/healthcheck.sh" ]] ||
  die "source must contain operator/$TARGET/surface.json and executable healthcheck.sh"
command -v node >/dev/null 2>&1 || die "local Node.js runtime is required"
command -v ollama >/dev/null 2>&1 || die "local Ollama runtime is required"
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[[ "$NODE_MAJOR" -ge 20 ]] || die "Node.js 20+ required, found $(node -v)"
OLLAMA_VERSION="$(ollama --version 2>/dev/null | head -1 || true)"
[[ -n "$OLLAMA_VERSION" ]] || die "local Ollama runtime did not report a version"

if [[ -z "$ARCHITECTURE" ]]; then
  case "$(uname -s):$(uname -m)" in
    Linux:aarch64|Linux:arm64) ARCHITECTURE="linux/arm64" ;;
    Linux:x86_64|Linux:amd64) ARCHITECTURE="linux/x64" ;;
    Darwin:arm64) ARCHITECTURE="darwin/arm64" ;;
    Darwin:x86_64) ARCHITECTURE="darwin/x64" ;;
    *) die "cannot derive target architecture; pass --architecture" ;;
  esac
fi
[[ "$TARGET" != "pi" || "$ARCHITECTURE" == "linux/arm64" ]] ||
  die "Pi bundles must target linux/arm64"

mkdir -p "$OUT_DIR"
STAGE="$(mktemp -d "${TMPDIR:-/tmp}/gp-verified-stack-build.XXXXXX")"
trap 'rm -rf "$STAGE"' EXIT
cp -a "$SOURCE/." "$STAGE/"
if find "$STAGE" -type l -print -quit | grep -q .; then
  die "source contains symbolic links; verified stack bundles require regular files and directories"
fi
mkdir -p "$STAGE/runtime" "$STAGE/models"
cat > "$STAGE/runtime/node-runtime.json" <<EOF
{"kind":"node","version":"$(node -v)","minimumMajor":20,"providedBy":"local-build-asset"}
EOF
cat > "$STAGE/runtime/ollama-runtime.json" <<EOF
{"kind":"ollama","version":"$OLLAMA_VERSION","providedBy":"local-build-asset","networkRequired":false}
EOF
if [[ -z "$MODEL_NAME" ]]; then
  MODEL_NAME="$(basename "$MODEL_ASSET")"
  MODEL_NAME="${MODEL_NAME%.*}"
fi
MODEL_FILE_NAME="$(basename "$MODEL_ASSET" | sed 's/[^A-Za-z0-9._-]/_/g')"
MODEL_FILE_NAME="${MODEL_FILE_NAME%.*}.gguf"
cp "$MODEL_ASSET" "$STAGE/models/$MODEL_FILE_NAME"

ARTIFACTS="$(mktemp)"
(
  cd "$STAGE"
  find . -type f -print0 | sort -z | while IFS= read -r -d '' file; do
    rel="${file#./}"
    printf '%s\t%s\t%s\n' "$rel" "$(sha256_file "$file")" "$(wc -c < "$file" | tr -d ' ')"
  done
) > "$ARTIFACTS"
TMP_BUNDLE="$OUT_DIR/.verified-stack-${TARGET}.tar.gz"
python3 "$ROOT/scripts/release-content-gate.py" "$STAGE"
tar -cf - -C "$STAGE" . | gzip -n > "$TMP_BUNDLE"
python3 "$ROOT/scripts/release-content-gate.py" "$TMP_BUNDLE"
BUNDLE_DIGEST="$(sha256_file "$TMP_BUNDLE")"
FINAL_BASE="$OUT_DIR/guardian-posse-verified-stack-${TARGET}-${BUNDLE_DIGEST:0:16}"
mv "$TMP_BUNDLE" "$FINAL_BASE.tar.gz"
printf '%s\n' "$BUNDLE_DIGEST" > "$FINAL_BASE.tar.gz.sha256"

node - "$FINAL_BASE.manifest.json" "$TARGET" "$ARCHITECTURE" "$MODEL_NAME" "$MODEL_FILE_NAME" "$BUNDLE_DIGEST" "$ARTIFACTS" "$(basename "$FINAL_BASE.tar.gz")" <<'NODE'
const [output, target, architecture, modelName, modelFileName, digest, artifactFile, bundleFile] = process.argv.slice(2);
const fs = require("fs");
const artifacts = fs.readFileSync(artifactFile, "utf8").trim().split("\n").filter(Boolean).map(line => {
  const [path, sha256, size] = line.split("\t");
  return { path, sha256, size: Number(size) };
});
const components = ["ai-governor", "govrnd", "audit-storage", "nucleus", `operator-${target}`]
  .map(id => id.startsWith("operator-")
    ? { id, path: `operator/${target}`, healthCheck: `operator/${target}/healthcheck.sh` }
    : { id, path: `components/${id}`, healthCheck: `components/${id}/healthcheck.sh` });
const manifest = {
  schema: "guardian-posse.verified-stack-manifest.v1",
  product: "AI Governor + Gov^rnd verified offline stack",
  bundle: { file: bundleFile, sha256: digest },
  targets: [target],
  architectures: [architecture],
  components,
  assets: {
    runtime: { node: "runtime/node-runtime.json", ollama: "runtime/ollama-runtime.json" },
    model: {
      path: `models/${modelFileName}`,
      name: modelName,
      effectiveName: `gp-verified:${digest.slice(0, 16)}`,
      sha256: artifacts.find(a => a.path === `models/${modelFileName}`)?.sha256,
    },
  },
  artifacts,
  offline: { networkRequired: false, remoteFallback: false, installerDownload: false },
  generatedAt: new Date().toISOString(),
};
fs.writeFileSync(output, JSON.stringify(manifest, null, 2) + "\n", { mode: 0o644 });
NODE
node - "$FINAL_BASE.manifest.json" "$SIGNING_KEY" "$FINAL_BASE.manifest.sig" <<'NODE'
const fs = require("fs");
const crypto = require("crypto");
const [manifest, keyFile, output] = process.argv.slice(2);
const key = crypto.createPrivateKey(fs.readFileSync(keyFile));
if (key.asymmetricKeyType !== "ed25519") {
  console.error("manifest signing key must be Ed25519");
  process.exit(2);
}
fs.writeFileSync(output, crypto.sign(null, fs.readFileSync(manifest), key), { mode: 0o644 });
NODE
rm -f "$ARTIFACTS"
printf 'Bundle: %s.tar.gz\nSHA-256: %s\nManifest: %s.manifest.json\nSignature: %s.manifest.sig\n' \
  "$FINAL_BASE" "$BUNDLE_DIGEST" "$FINAL_BASE" "$FINAL_BASE"
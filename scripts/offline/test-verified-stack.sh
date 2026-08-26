#!/usr/bin/env bash
# Hermetic checks for the content-addressed verified offline stack installer.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TMP="$(mktemp -d "${TMPDIR:-/tmp}/gp-verified-stack-test.XXXXXX")"
trap 'rm -rf "$TMP"' EXIT

FAKE_BIN="$TMP/bin"
mkdir -p "$FAKE_BIN"
cat > "$FAKE_BIN/ollama" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
state="${FAKE_OLLAMA_STATE:?}"
log="${FAKE_OLLAMA_LOG:?}"
case "${1:-}" in
  --version) echo "ollama version 0.0-test" ;;
  list) printf 'NAME ID SIZE MODIFIED\n'; [[ ! -f "$state" ]] || awk '{print $1" abc 1B now"}' "$state" ;;
  rm)
    name="${2:?}"; [[ -f "$state" ]] || exit 1
    printf 'rm %s\n' "$name" >> "$log"
    grep -Fvx "$name" "$state" > "$state.tmp" || true
    mv "$state.tmp" "$state"
    ;;
  create)
    name="${2:?}"; [[ "${3:-}" == "-f" && -s "${4:-}" ]]
    printf 'create %s %s\n' "$name" "$4" >> "$log"
    mkdir -p "$(dirname "$state")"
    { if [[ -f "$state" ]]; then grep -Fvx "$name" "$state" || true; fi; echo "$name"; } > "$state.tmp"
    mv "$state.tmp" "$state"
    ;;
  show)
    name="${2:?}"; grep -Fxq "$name" "$state"
    printf 'FROM sha256-test\n'
    ;;
  *) exit 1 ;;
esac
EOF
chmod 755 "$FAKE_BIN/ollama"
export FAKE_OLLAMA_STATE="$TMP/fake-ollama-state"
export FAKE_OLLAMA_LOG="$TMP/fake-ollama.log"
: > "$FAKE_OLLAMA_LOG"

SOURCE="$TMP/source"
mkdir -p "$SOURCE/dist" "$SOURCE/operator/desktop" "$SOURCE/operator/hub" "$SOURCE/operator/pi"
printf 'console.log("verified stack test")\n' > "$SOURCE/dist/index.js"
for target in desktop hub pi; do
  printf '{"target":"%s","offline":true}\n' "$target" > "$SOURCE/operator/$target/surface.json"
  printf '#!/usr/bin/env bash\n[[ -s "$GP_STACK_ROOT/operator/%s/surface.json" ]]\n' "$target" > "$SOURCE/operator/$target/healthcheck.sh"
  chmod 755 "$SOURCE/operator/$target/healthcheck.sh"
done
for component in ai-governor govrnd audit-storage nucleus; do
  mkdir -p "$SOURCE/components/$component"
  printf '%s component payload\n' "$component" > "$SOURCE/components/$component/payload.bin"
  printf '#!/usr/bin/env bash\n[[ -s "$GP_STACK_ROOT/components/%s/payload.bin" ]]\n' "$component" > "$SOURCE/components/$component/healthcheck.sh"
  chmod 755 "$SOURCE/components/$component/healthcheck.sh"
done
printf 'local GGUF model bytes\n' > "$TMP/local-model.gguf"
node - "$TMP/release-private.pem" "$TMP/release-public.pem" <<'NODE'
const fs = require("fs");
const crypto = require("crypto");
const { privateKey, publicKey } = crypto.generateKeyPairSync("ed25519");
fs.writeFileSync(process.argv[2], privateKey.export({ type: "pkcs8", format: "pem" }));
fs.writeFileSync(process.argv[3], publicKey.export({ type: "spki", format: "pem" }));
NODE

(
  cd "$ROOT"
  PATH="$FAKE_BIN:$PATH" bash scripts/offline/build-verified-stack.sh \
    --source "$SOURCE" --model-asset "$TMP/local-model.gguf" \
    --model-name local:test --signing-key "$TMP/release-private.pem" \
    --target desktop --out-dir "$TMP/bundles" >/dev/null
)
BUNDLE="$(find "$TMP/bundles" -name '*.tar.gz' -print -quit)"
SHA="$BUNDLE.sha256"
MANIFEST="${BUNDLE%.tar.gz}.manifest.json"
SIGNATURE="${MANIFEST%.json}.sig"
[[ -s "$BUNDLE" && -s "$SHA" && -s "$MANIFEST" && -s "$SIGNATURE" ]]
EXPECTED_EFFECTIVE_MODEL="$(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1])).assets.model.effectiveName' "$MANIFEST")"
printf '%s\n' "$EXPECTED_EFFECTIVE_MODEL" > "$FAKE_OLLAMA_STATE"

(
  cd "$ROOT"
  PATH="$FAKE_BIN:$PATH" bash scripts/offline/install-verified-stack.sh \
    --bundle "$BUNDLE" --sha256 "$SHA" --manifest "$MANIFEST" \
    --signature "$SIGNATURE" --public-key "$TMP/release-public.pem" \
    --target desktop --install-dir "$TMP/install"
)
[[ -f "$TMP/install/READY" && "$(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1])).status' "$TMP/install/installation-receipt.json")" == "READY" ]]
EFFECTIVE_MODEL="$(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1])).effectiveName' "$TMP/install/state/model-runtime.json")"
grep -Fxq "$EFFECTIVE_MODEL" "$FAKE_OLLAMA_STATE"
grep -Fxq "rm $EFFECTIVE_MODEL" "$FAKE_OLLAMA_LOG"
grep -Fq "create $EFFECTIVE_MODEL " "$FAKE_OLLAMA_LOG"

STALE_INSTALL="$TMP/stale-install"
mkdir -p "$STALE_INSTALL"
printf 'READY\n' > "$STALE_INSTALL/READY"
printf '{"status":"READY","stale":true}\n' > "$STALE_INSTALL/installation-receipt.json"
if (
  cd "$ROOT"
  PATH="$FAKE_BIN:$PATH" bash scripts/offline/install-verified-stack.sh \
    --bundle "$BUNDLE" --sha256 "$SHA" --manifest "$MANIFEST" \
    --signature "$TMP/missing.manifest.sig" --public-key "$TMP/release-public.pem" \
    --target desktop --install-dir "$STALE_INSTALL"
); then
  echo "missing signature unexpectedly preserved stale READY" >&2
  exit 1
fi
[[ ! -e "$STALE_INSTALL/READY" ]]
[[ "$(node -p 'JSON.parse(require("fs").readFileSync(process.argv[1])).status' "$STALE_INSTALL/installation-receipt.json")" == "NOT_READY" ]]

BAD_MANIFEST="$TMP/bad.manifest.json"
cp "$MANIFEST" "$BAD_MANIFEST"
printf ' \n' >> "$BAD_MANIFEST"
if (
  cd "$ROOT"
  PATH="$FAKE_BIN:$PATH" bash scripts/offline/install-verified-stack.sh \
    --bundle "$BUNDLE" --sha256 "$SHA" --manifest "$BAD_MANIFEST" \
    --signature "$SIGNATURE" --public-key "$TMP/release-public.pem" \
    --target desktop --install-dir "$TMP/bad-signature-install"
); then
  echo "unsigned manifest change unexpectedly installed" >&2
  exit 1
fi
[[ ! -e "$TMP/bad-signature-install/READY" ]]

TAMPER="$TMP/tampered.tar.gz"
cp "$BUNDLE" "$TAMPER"
printf 'tamper\n' >> "$TAMPER"
if (
  cd "$ROOT"
  PATH="$FAKE_BIN:$PATH" bash scripts/offline/install-verified-stack.sh \
    --bundle "$TAMPER" --sha256 "$SHA" --manifest "$MANIFEST" \
    --signature "$SIGNATURE" --public-key "$TMP/release-public.pem" \
    --target desktop --install-dir "$TMP/tampered-install"
); then
  echo "tampered bundle unexpectedly installed" >&2
  exit 1
fi
[[ ! -e "$TMP/tampered-install/READY" ]]

if (
  cd "$ROOT"
  PATH="$FAKE_BIN:$PATH" bash scripts/offline/install-verified-stack.sh \
    --bundle "$BUNDLE" --sha256 "$SHA" --manifest "$MANIFEST" \
    --signature "$SIGNATURE" --public-key "$TMP/release-public.pem" \
    --target pi --install-dir "$TMP/pi-install"
); then
  echo "Pi bundle unexpectedly installed on non-ARM host" >&2
  exit 1
fi
[[ ! -e "$TMP/pi-install/READY" ]]

if (
  cd "$ROOT"
  PATH="$FAKE_BIN:$PATH" GP_VERIFIED_STACK_HEALTH_URL="http://example.com/health" \
    bash scripts/offline/install-verified-stack.sh \
    --bundle "$BUNDLE" --sha256 "$SHA" --manifest "$MANIFEST" \
    --signature "$SIGNATURE" --public-key "$TMP/release-public.pem" \
    --target desktop --install-dir "$TMP/remote-health-install"
); then
  echo "non-loopback health URL unexpectedly accepted" >&2
  exit 1
fi
[[ ! -e "$TMP/remote-health-install/READY" ]]
grep -Fq "live health URL must be loopback HTTP" "$TMP/remote-health-install/installation-receipt.json"

FAILED_SOURCE="$TMP/failed-source"
cp -a "$SOURCE" "$FAILED_SOURCE"
printf '#!/usr/bin/env bash\nexit 1\n' > "$FAILED_SOURCE/components/nucleus/healthcheck.sh"
chmod 755 "$FAILED_SOURCE/components/nucleus/healthcheck.sh"
PATH="$FAKE_BIN:$PATH" bash "$ROOT/scripts/offline/build-verified-stack.sh" \
  --source "$FAILED_SOURCE" --model-asset "$TMP/local-model.gguf" \
  --model-name local:test --signing-key "$TMP/release-private.pem" \
  --target desktop --out-dir "$TMP/failed-bundles" >/dev/null
FAILED_BUNDLE="$(find "$TMP/failed-bundles" -name '*.tar.gz' -print -quit)"
FAILED_MANIFEST="${FAILED_BUNDLE%.tar.gz}.manifest.json"
if (
  cd "$ROOT"
  PATH="$FAKE_BIN:$PATH" bash scripts/offline/install-verified-stack.sh \
    --bundle "$FAILED_BUNDLE" --sha256 "$FAILED_BUNDLE.sha256" \
    --manifest "$FAILED_MANIFEST" --signature "${FAILED_MANIFEST%.json}.sig" \
    --public-key "$TMP/release-public.pem" --target desktop \
    --install-dir "$TMP/failed-health-install"
); then
  echo "failed component health check unexpectedly produced READY" >&2
  exit 1
fi
[[ ! -e "$TMP/failed-health-install/READY" ]]
grep -Fq "component health check failed: components/nucleus/healthcheck.sh" \
  "$TMP/failed-health-install/installation-receipt.json"

echo "verified offline stack: success and all fail-closed negative cases passed"
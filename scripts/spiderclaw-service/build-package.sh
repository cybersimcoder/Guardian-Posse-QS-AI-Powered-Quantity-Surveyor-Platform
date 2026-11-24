#!/usr/bin/env bash
# Deterministically package service integration and an already-built runtime.
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
OUT_DIR="${SPIDERCLAW_PACKAGE_OUT_DIR:-$SCRIPT_DIR/dist}"
RUNTIME_DIR="${SPIDERCLAW_RUNTIME_DIR:-$REPO_ROOT/artifacts/api-server/dist}"
EPOCH="${SOURCE_DATE_EPOCH:-0}"
VERSION="${SPIDERCLAW_VERSION:-$(git -C "$REPO_ROOT" rev-parse --short=12 HEAD 2>/dev/null || echo source)}"
case "$EPOCH" in *[!0-9]*|'') echo "SOURCE_DATE_EPOCH must be numeric" >&2; exit 64;; esac
[ -d "$RUNTIME_DIR" ] || { echo "runtime directory is required: $RUNTIME_DIR" >&2; exit 1; }
# Assemble the canonical local guide once for every target archive. This is a
# release-build prerequisite, never a download or a target-host activation.
python3 "$REPO_ROOT/scripts/offline/build-operator-manual.py" >/dev/null
OPERATOR_MANUAL="$REPO_ROOT/generated-artifacts/guardian-posse-operator-manual/Guardian-Posse-Operator-Manual.html"
[ -f "$OPERATOR_MANUAL" ] || { echo "assembled operator manual is required" >&2; exit 1; }
mkdir -p "$OUT_DIR"
OUT_DIR="$(cd "$OUT_DIR" && pwd)"
sha256() { sha256sum "$1" | awk '{print $1}'; }
for target in linux-x64 linux-arm64 macos-arm64 windows-x64; do
  stage="$(mktemp -d "${TMPDIR:-/tmp}/spiderclaw-package.XXXXXX")"
  trap 'rm -rf "$stage"' EXIT
  mkdir -p "$stage/runtime" "$stage/service" "$stage/docs"
  cp "$OPERATOR_MANUAL" "$stage/docs/QuickStart.html"
  cp "$SCRIPT_DIR/README.md" "$stage/docs/SpiderClaw-Service.md"
  cp -a "$RUNTIME_DIR/." "$stage/runtime/"
  # The API build is normally an esbuild dist directory, not a daemon binary.
  # Supply the portable launcher expected by each native adapter.
  if [ ! -e "$stage/runtime/run-api.sh" ]; then
    cat >"$stage/runtime/run-api.sh" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ -f "$here/index.mjs" ]; then exec node "$here/index.mjs"; fi
if [ -f "$here/index.js" ]; then exec node "$here/index.js"; fi
printf 'SpiderClaw runtime entrypoint is absent (expected index.mjs or index.js)\n' >&2
exit 1
EOF
    chmod 755 "$stage/runtime/run-api.sh"
  fi
  cp -a "$SCRIPT_DIR/servicectl.sh" "$SCRIPT_DIR/lib" "$SCRIPT_DIR/adapters" "$stage/service/"
  if [ "$target" = windows-x64 ]; then
    mkdir -p "$stage/service/windows"
    cp "$SCRIPT_DIR/windows/SpiderClawService.ps1" "$SCRIPT_DIR/windows/SpiderClawServiceHost.cs" "$stage/service/windows/"
    archive="$OUT_DIR/spiderclaw-service-${VERSION}-${target}.zip"
    # ZIP timestamps cannot represent dates before 1980. Normalize every entry
    # to a stable, representable timestamp before creating the sorted archive.
    zip_epoch="$EPOCH"; [ "$zip_epoch" -ge 315532800 ] || zip_epoch=315532800
    find "$stage" -exec touch -h -d "@$zip_epoch" {} +
    (cd "$stage" && find . -print | LC_ALL=C sort | zip -X -q "$archive" -@)
  else
    [ "$target" != macos-arm64 ] || { mkdir -p "$stage/service/macos"; cp "$SCRIPT_DIR/macos/run-api.sh" "$stage/service/macos/"; }
    archive="$OUT_DIR/spiderclaw-service-${VERSION}-${target}.tar.gz"
    (cd "$stage" && tar --sort=name --mtime="@${EPOCH}" --owner=0 --group=0 --numeric-owner -cf - . | gzip -n >"$archive")
  fi
  digest="$(sha256 "$archive")"; printf '%s\n' "$digest" >"$archive.sha256"
  node - "$archive.manifest.json" "$target" "$VERSION" "$EPOCH" "$(basename "$archive")" "$digest" <<'NODE'
const [out,target,version,epoch,file,sha256]=process.argv.slice(2);
require("fs").writeFileSync(out, JSON.stringify({schema:"spiderclaw.native-service-package.v1",target,version,sourceDateEpoch:Number(epoch),archive:{file,sha256},lifecycle:["install","start","stop","restart","status","logs","uninstall"],readiness:"live API, Ollama, and configured-model probes required"},null,2)+"\n");
NODE
  rm -rf "$stage"; trap - EXIT
done
printf 'Built native service packages in %s\n' "$OUT_DIR"
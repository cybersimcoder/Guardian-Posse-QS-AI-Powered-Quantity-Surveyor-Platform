#!/bin/sh
set -eu

ROOT="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
SOURCE_PACKAGE="$ROOT/artifacts/api-server"
TARGET_PACKAGE="${API_RUNTIME_PACKAGE_DIR:-$SOURCE_PACKAGE}"
STAGE_DIR="$(mktemp -d "${TMPDIR:-/tmp}/api-server-runtime.XXXXXX")"

cleanup() {
  rm -rf "$STAGE_DIR"
}
trap cleanup EXIT INT TERM

echo "[deploy] staging self-contained API production dependencies"
pnpm --filter @workspace/api-server deploy --prod --legacy "$STAGE_DIR"

for package_path in \
  "express" \
  "pg" \
  "exceljs" \
  "@e965/xlsx" \
  "@google/genai" \
  "sharp"
do
  if [ ! -e "$STAGE_DIR/node_modules/$package_path" ]; then
    echo "[deploy] missing staged runtime dependency: $package_path" >&2
    exit 1
  fi
done

broken_link="$(find "$STAGE_DIR/node_modules" -xtype l -print -quit)"
if [ -n "$broken_link" ]; then
  echo "[deploy] staged runtime contains a broken symlink: $broken_link" >&2
  exit 1
fi

mkdir -p "$TARGET_PACKAGE"
rm -rf "$TARGET_PACKAGE/node_modules"
mv "$STAGE_DIR/node_modules" "$TARGET_PACKAGE/node_modules"

echo "[deploy] API production dependency tree staged at $TARGET_PACKAGE/node_modules"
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
# Fail at publication, not when a candidate uploads a PDF. Both text PDFs
# and scans need Poppler; Tesseract also needs its English language data.
for tool in pdftotext pdfinfo pdftoppm tesseract; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "[deploy] required resume PDF/OCR tool missing: $tool" >&2
    exit 1
  fi
done
if ! tesseract --list-langs 2>/dev/null | grep -qx 'eng'; then
  echo "[deploy] required resume OCR English language data missing" >&2
  exit 1
fi
# Exercise real text/scanned fixtures through the packaged tools, not the
# build image's Nix PATH. Development test dependencies still exist here;
# the production-only dependency tree is staged immediately afterward.
PATH="$ROOT/deploy/pdf-tools/bin:/usr/bin:/bin" "$(command -v node)" \
  "$SOURCE_PACKAGE/node_modules/vitest/vitest.mjs" run \
  --root "$SOURCE_PACKAGE" src/services/resumeTextExtraction.test.ts
pnpm --filter @workspace/api-server deploy --prod --legacy "$STAGE_DIR"

for package_path in \
  "express" \
  "pg" \
  "jsdom" \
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

# Root build dependencies can be removed only when every staged dependency
# link is self-contained. An existing link back to the workspace is not safe
# merely because its target currently exists.
node --input-type=module - "$STAGE_DIR/node_modules" "$SOURCE_PACKAGE" <<'JS'
import { readdirSync, readlinkSync, realpathSync, unlinkSync, symlinkSync } from "node:fs";
import path from "node:path";
const root = realpathSync(process.argv[2]);
const packageRoot = path.dirname(root);
const sourcePackage = realpathSync(process.argv[3]);
function inspect(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) {
      if (realpathSync(file) === sourcePackage &&
          path.relative(root, file) === path.join(".pnpm", "node_modules", "@workspace", "api-server")) {
        // Legacy deploy keeps its package self-link pointed at the source.
        // Make that one metadata link relocate to the destination package.
        unlinkSync(file);
        symlinkSync(path.relative(path.dirname(file), packageRoot), file);
      }
      if (path.isAbsolute(readlinkSync(file))) {
        throw new Error(`Staged runtime contains a nonportable absolute symlink: ${file}`);
      }
      const resolved = realpathSync(file);
      // pnpm's package self-reference relocates with node_modules and points
      // to the destination API package, not the root development tree.
      if (resolved === packageRoot) continue;
      const relative = path.relative(root, resolved);
      if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
        throw new Error(`Staged runtime link escapes its dependency tree: ${file}`);
      }
    } else if (entry.isDirectory()) inspect(file);
  }
}
inspect(root);
console.log("[deploy] verified production dependencies are independent of the root build tree");
JS

mkdir -p "$TARGET_PACKAGE"
rm -rf "$TARGET_PACKAGE/node_modules"
mv "$STAGE_DIR/node_modules" "$TARGET_PACKAGE/node_modules"

echo "[deploy] API production dependency tree staged at $TARGET_PACKAGE/node_modules"
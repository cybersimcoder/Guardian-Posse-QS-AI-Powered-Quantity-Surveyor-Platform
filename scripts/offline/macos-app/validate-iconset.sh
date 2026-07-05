#!/usr/bin/env bash
# validate-iconset.sh — CI-safe lint for the committed Apple .iconset directory.
#
# Verifies that every one of the 10 required Apple iconset filenames is present
# and has the correct pixel dimensions.  Reads PNG header bytes directly (no
# iconutil, no Pillow, no ImageMagick) — runs on Linux and macOS alike.
#
# Usage:
#   bash scripts/offline/macos-app/validate-iconset.sh [<iconset-dir>]
#
# Default iconset-dir: scripts/offline/macos-app/assets/icon.iconset
# (relative to the repo root, or an absolute path)
#
# Exit codes:
#   0 — all checks passed
#   1 — one or more files are missing or have wrong dimensions

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"

ICONSET="${1:-$REPO_ROOT/scripts/offline/macos-app/assets/icon.iconset}"

bold()  { printf '\033[1m%s\033[0m\n' "$1"; }
ok()    { printf '  \033[32m✓\033[0m  %s\n' "$1"; }
fail()  { printf '  \033[31m✗\033[0m  %s\n' "$1"; }

bold "Validating Apple iconset: $ICONSET"
echo

if [ ! -d "$ICONSET" ]; then
  fail "Iconset directory not found: $ICONSET"
  echo
  echo "  Run gen-iconset.sh to create it, then commit the result:" >&2
  echo "    bash scripts/offline/macos-app/gen-iconset.sh \\" >&2
  echo "         scripts/offline/macos-app/assets/icon.png \\" >&2
  echo "         scripts/offline/macos-app/assets/icon.iconset" >&2
  exit 1
fi

# Required Apple iconset entries: filename → expected pixel width (= height)
# Source: Apple Human Interface Guidelines / iconutil requirements
# @2x names are hard-links to the corresponding larger-size file in the iconset.
REQUIRED_FILES=(
  "icon_16x16.png:16"
  "icon_16x16@2x.png:32"
  "icon_32x32.png:32"
  "icon_32x32@2x.png:64"
  "icon_128x128.png:128"
  "icon_128x128@2x.png:256"
  "icon_256x256.png:256"
  "icon_256x256@2x.png:512"
  "icon_512x512.png:512"
  "icon_512x512@2x.png:1024"
)

# Read PNG width from file header using only Python's built-in struct module.
# PNG layout: 8-byte signature, then IHDR chunk:
#   4 bytes chunk length, 4 bytes "IHDR", 4 bytes width, 4 bytes height, ...
# Width is at byte offset 16, height at offset 20 (big-endian uint32).
read_png_dim() {
  local file="$1"
  python3 - "$file" <<'PYEOF'
import sys, struct
path = sys.argv[1]
try:
    with open(path, 'rb') as f:
        header = f.read(24)
    if len(header) < 24 or header[:8] != b'\x89PNG\r\n\x1a\n':
        sys.exit("not-png")
    w, h = struct.unpack('>II', header[16:24])
    print(f"{w}x{h}")
except Exception as e:
    sys.exit(str(e))
PYEOF
}

ERRORS=0

for entry in "${REQUIRED_FILES[@]}"; do
  filename="${entry%%:*}"
  expected_px="${entry##*:}"
  filepath="$ICONSET/$filename"

  if [ ! -f "$filepath" ]; then
    fail "MISSING: $filename"
    ERRORS=$((ERRORS + 1))
    continue
  fi

  dims="$(read_png_dim "$filepath" 2>&1)" || {
    fail "UNREADABLE: $filename — $dims"
    ERRORS=$((ERRORS + 1))
    continue
  }

  actual_w="${dims%%x*}"
  actual_h="${dims##*x}"
  expected="${expected_px}x${expected_px}"

  if [ "$actual_w" != "$expected_px" ] || [ "$actual_h" != "$expected_px" ]; then
    fail "WRONG SIZE: $filename — expected ${expected}, got ${dims}"
    ERRORS=$((ERRORS + 1))
  else
    ok "$filename  (${dims})"
  fi
done

echo

if [ "$ERRORS" -gt 0 ]; then
  echo "  $ERRORS error(s) found. Fix them, then commit the updated iconset." >&2
  echo "  To regenerate the full iconset from icon.png:" >&2
  echo "    bash scripts/offline/macos-app/gen-iconset.sh \\" >&2
  echo "         scripts/offline/macos-app/assets/icon.png \\" >&2
  echo "         scripts/offline/macos-app/assets/icon.iconset" >&2
  exit 1
fi

bold "Iconset OK — all 10 required files present with correct dimensions."

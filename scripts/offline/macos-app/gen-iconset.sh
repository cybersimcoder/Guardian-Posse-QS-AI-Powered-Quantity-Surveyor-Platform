#!/usr/bin/env bash
# gen-iconset.sh — MAINTENANCE TOOL: regenerate the committed Apple .iconset.
#
# ⚠  This script is NOT called by build-macos-app.sh.
#    The build consumes the pre-built, committed assets/icon.iconset/ directly
#    so that icon quality is deterministic on every build host.
#
# Run this only when you replace assets/icon.png with a new master image:
#   bash scripts/offline/macos-app/gen-iconset.sh \
#        scripts/offline/macos-app/assets/icon.png \
#        scripts/offline/macos-app/assets/icon.iconset
# Then commit the updated .iconset/ files alongside the new icon.png.
#
# Usage:
#   gen-iconset.sh <source.png> <output.iconset>
#
# Required Apple iconset files (pixel dimensions):
#   icon_16x16.png        16×16
#   icon_16x16@2x.png     32×32
#   icon_32x32.png        32×32
#   icon_32x32@2x.png     64×64
#   icon_128x128.png      128×128
#   icon_128x128@2x.png   256×256
#   icon_256x256.png      256×256
#   icon_256x256@2x.png   512×512
#   icon_512x512.png      512×512
#   icon_512x512@2x.png   1024×1024
#
# Resampling strategy (in order of preference):
#   1. Python + Pillow  — LANCZOS (best quality, widely available)
#   2. ImageMagick      — Lanczos resampling via `convert`
#   3. sips             — macOS built-in (bilinear, acceptable fallback)
#
# Each unique pixel size is rendered once from the 1024×1024 source;
# @2x names are hard-links to the corresponding larger-size file so no
# extra resampling pass is needed.

set -euo pipefail

SRC="${1:?Usage: gen-iconset.sh <source.png> <output.iconset>}"
ICONSET="${2:?Usage: gen-iconset.sh <source.png> <output.iconset>}"

[ -f "$SRC" ] || { echo "ERROR: source not found: $SRC" >&2; exit 1; }

mkdir -p "$ICONSET"

# Ordered list of unique pixel sizes needed
SIZES=(16 32 64 128 256 512 1024)

# ── Attempt 1: Python + Pillow (LANCZOS) ─────────────────────────────────────
if python3 - <<'PYEOF' "$SRC" "$ICONSET" "${SIZES[@]}" 2>/dev/null
import sys, pathlib
try:
    from PIL import Image
except ImportError:
    sys.exit(1)

src  = pathlib.Path(sys.argv[1])
out  = pathlib.Path(sys.argv[2])
sizes = [int(s) for s in sys.argv[3:]]

img = Image.open(src).convert("RGBA")
for px in sizes:
    dest = out / f"icon_{px}x{px}.png"
    resized = img.resize((px, px), Image.LANCZOS)
    resized.save(dest, "PNG", optimize=True)
    print(f"  Pillow LANCZOS  {px:>4}x{px:<4}  → {dest.name}")
PYEOF
then
  METHOD="Pillow (LANCZOS)"

# ── Attempt 2: ImageMagick convert (Lanczos) ─────────────────────────────────
elif command -v convert >/dev/null 2>&1; then
  for SIZE in "${SIZES[@]}"; do
    convert -filter Lanczos -resize "${SIZE}x${SIZE}" "$SRC" \
      "$ICONSET/icon_${SIZE}x${SIZE}.png" 2>/dev/null
    echo "  ImageMagick     ${SIZE}x${SIZE}  → icon_${SIZE}x${SIZE}.png"
  done
  METHOD="ImageMagick (Lanczos)"

# ── Attempt 3: sips (bilinear, last resort) ───────────────────────────────────
elif command -v sips >/dev/null 2>&1; then
  for SIZE in "${SIZES[@]}"; do
    sips -z "$SIZE" "$SIZE" "$SRC" --out "$ICONSET/icon_${SIZE}x${SIZE}.png" >/dev/null
    echo "  sips (bilinear) ${SIZE}x${SIZE}  → icon_${SIZE}x${SIZE}.png"
  done
  METHOD="sips (bilinear fallback)"

else
  echo "ERROR: no image-resize tool found (need python3+Pillow, ImageMagick, or sips)" >&2
  exit 1
fi

# ── Wire @2x names as hard-links (same bytes, no extra resampling) ────────────
# Apple convention: icon_NxN@2x.png is the same pixel file as icon_(2N)x(2N).png
declare -A X2=(
  [16]=32
  [32]=64
  [128]=256
  [256]=512
  [512]=1024
)
for BASE in "${!X2[@]}"; do
  DOUBLE="${X2[$BASE]}"
  SRC_FILE="$ICONSET/icon_${DOUBLE}x${DOUBLE}.png"
  DEST_FILE="$ICONSET/icon_${BASE}x${BASE}@2x.png"
  [ -f "$SRC_FILE" ] || { echo "ERROR: expected $SRC_FILE not found" >&2; exit 1; }
  ln -f "$SRC_FILE" "$DEST_FILE"
done

echo "  @2x links       16→32  32→64  128→256  256→512  512→1024"
echo "  Method: $METHOD"
echo "  Iconset: $ICONSET"

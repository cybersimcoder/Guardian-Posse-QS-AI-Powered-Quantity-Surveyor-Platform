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
# Hand-crafted small-icon sources (preferred over auto-resize):
#   assets/iconset-sources/icon_16x16.png   — sharpened/contrast-lifted 16×16
#   assets/iconset-sources/icon_32x32.png   — sharpened/contrast-lifted 32×32
#
#   If a hand-crafted source exists for a given pixel size it is copied
#   directly into the iconset without any further resampling.  All other
#   sizes are derived from the 1024×1024 master using the best available
#   resampling tool (in priority order):
#     1. Python + Pillow  — LANCZOS (best quality, widely available)
#     2. ImageMagick      — Lanczos resampling via `magick`/`convert`
#     3. sips             — macOS built-in (bilinear, acceptable fallback)
#
# @2x names are hard-links to the corresponding larger-size file so no
# extra resampling pass is needed.

set -euo pipefail

SRC="${1:?Usage: gen-iconset.sh <source.png> <output.iconset>}"
ICONSET="${2:?Usage: gen-iconset.sh <source.png> <output.iconset>}"

[ -f "$SRC" ] || { echo "ERROR: source not found: $SRC" >&2; exit 1; }

mkdir -p "$ICONSET"

# Directory of hand-crafted small-icon sources (relative to this script).
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SOURCES_DIR="$SCRIPT_DIR/assets/iconset-sources"

# ── Copy any hand-crafted sources first ──────────────────────────────────────
# Sizes that have a dedicated source PNG get copied verbatim; their names are
# recorded so the resize loop below can skip them.
declare -A HANDCRAFTED=()
for CANDIDATE_SRC in "$SOURCES_DIR"/icon_*x*.png; do
  [ -f "$CANDIDATE_SRC" ] || continue
  BASENAME="$(basename "$CANDIDATE_SRC")"
  # Extract the pixel size from filenames of the form icon_NxN.png
  if [[ "$BASENAME" =~ ^icon_([0-9]+)x([0-9]+)\.png$ ]]; then
    PX="${BASH_REMATCH[1]}"
    DEST="$ICONSET/$BASENAME"
    cp "$CANDIDATE_SRC" "$DEST"
    echo "  hand-crafted    ${PX}x${PX}  → $BASENAME"
    HANDCRAFTED[$PX]=1
  fi
done

# Ordered list of unique pixel sizes needed; hand-crafted ones are skipped.
SIZES=(16 32 64 128 256 512 1024)

# Build the list of sizes that still need auto-resizing.
RESIZE_SIZES=()
for S in "${SIZES[@]}"; do
  if [[ -z "${HANDCRAFTED[$S]+set}" ]]; then
    RESIZE_SIZES+=("$S")
  fi
done

if [ "${#RESIZE_SIZES[@]}" -gt 0 ]; then

# ── Attempt 1: Python + Pillow (LANCZOS) ─────────────────────────────────────
if python3 - <<'PYEOF' "$SRC" "$ICONSET" "${RESIZE_SIZES[@]}" 2>/dev/null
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

# ── Attempt 2: ImageMagick (Lanczos) ─────────────────────────────────────────
# `magick` (IMv7) takes: magick <input> [ops] <output>
# `convert` (IMv6 compat) takes: convert [ops] <input> <output>
elif command -v magick >/dev/null 2>&1; then
  for SIZE in "${RESIZE_SIZES[@]}"; do
    magick "$SRC" -filter Lanczos -resize "${SIZE}x${SIZE}" \
      "$ICONSET/icon_${SIZE}x${SIZE}.png"
    echo "  ImageMagick(v7) ${SIZE}x${SIZE}  → icon_${SIZE}x${SIZE}.png"
  done
  METHOD="ImageMagick v7 (Lanczos)"
elif command -v convert >/dev/null 2>&1; then
  for SIZE in "${RESIZE_SIZES[@]}"; do
    convert -filter Lanczos -resize "${SIZE}x${SIZE}" "$SRC" \
      "$ICONSET/icon_${SIZE}x${SIZE}.png"
    echo "  ImageMagick(v6) ${SIZE}x${SIZE}  → icon_${SIZE}x${SIZE}.png"
  done
  METHOD="ImageMagick v6 (Lanczos)"

# ── Attempt 3: sips (bilinear, last resort) ───────────────────────────────────
elif command -v sips >/dev/null 2>&1; then
  for SIZE in "${RESIZE_SIZES[@]}"; do
    sips -z "$SIZE" "$SIZE" "$SRC" --out "$ICONSET/icon_${SIZE}x${SIZE}.png" >/dev/null
    echo "  sips (bilinear) ${SIZE}x${SIZE}  → icon_${SIZE}x${SIZE}.png"
  done
  METHOD="sips (bilinear fallback)"

else
  echo "ERROR: no image-resize tool found (need python3+Pillow, ImageMagick, or sips)" >&2
  exit 1
fi

else
  METHOD="hand-crafted only (all sizes covered)"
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

#!/usr/bin/env python3
"""Derive Jacob identity assets from approved repository artwork, without network access."""
import argparse
import hashlib
import io
import json
from pathlib import Path

import PIL
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[2]
SOURCE = "artifacts/guardian-qs/src/assets/jacob-nuclear-landing.png"
NATIVE = "lib/brand-tokens/assets/jacob"
SIZES = (16, 32, 48, 64, 128, 180, 192, 256, 512, 1024)


def encoded(image, kind, **options):
    stream = io.BytesIO()
    image.save(stream, format=kind, **options)
    return stream.getvalue()


def assets(root):
    source = root / SOURCE
    with Image.open(source) as image:
        character = image.convert("RGBA")
    if character.size != (478, 845):
        raise ValueError("Approved artwork dimensions changed; review the source before regenerating")
    workwear = encoded(character, "WEBP", quality=82, method=6, exact=True)
    if len(workwear) >= 100_000:
        raise ValueError("Character exceeds the local/offline artwork budget")
    # Keep the complete approved figure: never crop to a floating face or redraw it.
    master = Image.new("RGBA", (1024, 1024), "#0a1a33")
    figure = ImageOps.contain(character, (920, 920), Image.Resampling.LANCZOS)
    master.alpha_composite(figure, ((1024 - figure.width) // 2, (1024 - figure.height) // 2))
    pngs = {size: encoded(master.resize((size, size), Image.Resampling.LANCZOS), "PNG", optimize=True)
            for size in SIZES}
    result = {f"{NATIVE}/jacob-{size}.png": data for size, data in pngs.items()}
    result[f"{NATIVE}/jacob.ico"] = encoded(
        master, "ICO", sizes=[(s, s) for s in (16, 24, 32, 48, 64, 128, 256)])
    result[f"{NATIVE}/jacob.icns"] = encoded(master, "ICNS")
    for name in ("jacob-1024.png", "jacob.ico", "jacob.icns"):
        result[f"scripts/offline/macos-app/assets/{name}"] = result[f"{NATIVE}/{name}"]
    result["lib/brand-tokens/src/assets/jacob-workwear.webp"] = workwear
    result["lib/brand-tokens/src/assets/jacob-icon-128.png"] = pngs[128]
    result["lib/brand-tokens/src/assets/jacob-icon-256.png"] = pngs[256]
    result["desktop/lsoa-agent/src-renderer/assets/jacob-nuclear.webp"] = workwear
    result["desktop/lsoa-agent/src-renderer/assets/jacob-icon-128.png"] = pngs[128]
    for size in (32, 180, 192, 512):
        result[f"artifacts/guardian-qs/public/jacob-icons/jacob-{size}.png"] = pngs[size]
    result["artifacts/guardian-qs/public/jacob-icons/favicon.ico"] = result[f"{NATIVE}/jacob.ico"]
    for size in (16, 32, 128, 256, 512):
        result[f"{NATIVE}/icon.iconset/icon_{size}x{size}.png"] = pngs[size]
        result[f"{NATIVE}/icon.iconset/icon_{size}x{size}@2x.png"] = (
            pngs[size * 2] if size * 2 in pngs else
            encoded(master.resize((size * 2, size * 2), Image.Resampling.LANCZOS), "PNG", optimize=True))
    manifest = {
        "schema": "jacob-character-assets/v1",
        "source": SOURCE,
        "sourceSha256": hashlib.sha256(source.read_bytes()).hexdigest(),
        "generator": "scripts/branding/generate-jacob-icons.py",
        "pillowVersion": PIL.__version__,
        "authority": "unsigned asset inventory; not signing or native acceptance",
        "files": {name: hashlib.sha256(data).hexdigest() for name, data in sorted(result.items())},
    }
    result[f"{NATIVE}/manifest.json"] = (json.dumps(manifest, indent=2) + "\n").encode()
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    action = parser.add_mutually_exclusive_group(required=True)
    action.add_argument("--write", action="store_true")
    action.add_argument("--check", action="store_true")
    args = parser.parse_args()
    expected = assets(ROOT)
    mismatches = []
    for relative, data in expected.items():
        target = ROOT / relative
        if args.write:
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
        elif not target.is_file() or target.read_bytes() != data:
            mismatches.append(relative)
    if mismatches:
        raise SystemExit("Jacob asset drift:\n" + "\n".join(mismatches))
    print(f"Jacob assets {'generated' if args.write else 'verified'}: {len(expected)} files")


if __name__ == "__main__":
    main()

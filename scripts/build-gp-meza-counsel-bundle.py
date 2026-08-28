#!/usr/bin/env python3
"""Create a deterministic ZIP containing only validated GP-MEZA canonical files."""

from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parents[1]
VALIDATOR = ROOT / "scripts/validate-gp-meza-portfolio.py"
RANGES = {"01-20": (1, 20), "21-40": (21, 40), "01-40": (1, 40)}
ZIP_TIMESTAMP = (1980, 1, 1, 0, 0, 0)


def add_bytes(archive: zipfile.ZipFile, name: str, content: bytes) -> None:
    info = zipfile.ZipInfo(name, ZIP_TIMESTAMP)
    info.compress_type = zipfile.ZIP_DEFLATED
    info.external_attr = 0o100644 << 16
    archive.writestr(info, content, compresslevel=9)


def sha256_bytes(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()


def safe_output_path(requested: Path) -> Path:
    resolved = requested.resolve()
    allowed = ((ROOT / "tmp").resolve(), Path("/tmp").resolve())
    if not any(resolved == base or base in resolved.parents for base in allowed):
        raise ValueError("bundle output must be inside workspace tmp/ or /tmp")
    return resolved


def main() -> int:
    parser = argparse.ArgumentParser(description="Build a deterministic GP-MEZA counsel ZIP.")
    parser.add_argument("range", choices=RANGES, help="candidate tranche to include")
    parser.add_argument("--output", type=Path, required=True, help="destination ZIP path")
    args = parser.parse_args()
    try:
        output = safe_output_path(args.output)
    except ValueError as exc:
        parser.error(str(exc))
    with tempfile.NamedTemporaryFile(suffix=".json", dir="/tmp", delete=False) as temporary:
        report_path = Path(temporary.name)
    try:
        validated = subprocess.run(
            [
                sys.executable,
                str(VALIDATOR),
                "--range",
                args.range,
                "--report",
                str(report_path),
            ],
            cwd=ROOT,
            stdout=subprocess.DEVNULL,
            check=False,
        )
        source = json.loads(report_path.read_text(encoding="utf-8"))
    finally:
        report_path.unlink(missing_ok=True)
    if validated.returncode:
        print("Refusing to build: immutable-input validation failed.", file=sys.stderr)
        return validated.returncode

    start, end = RANGES[args.range]
    candidates = source["candidates"][start - 1:end]
    subset = {key: value for key, value in source.items() if key != "candidates"}
    subset["bundleRange"] = args.range
    subset["candidates"] = candidates
    members = []
    for candidate in candidates:
        for file in candidate["canonicalFiles"]:
            relative = file["expectedPath"]
            archive_path = PurePosixPath(relative)
            if archive_path.is_absolute() or ".." in archive_path.parts:
                print(f"Refusing unsafe archive path: {relative}", file=sys.stderr)
                return 1
            source_path = (ROOT / relative).resolve()
            patent_root = (ROOT / "patent-filing").resolve()
            if patent_root not in source_path.parents:
                print(f"Refusing source outside patent-filing: {relative}", file=sys.stderr)
                return 1
            content = source_path.read_bytes()
            if sha256_bytes(content) != file.get("sha256"):
                print(f"Refusing changed input after validation: {relative}", file=sys.stderr)
                return 1
            members.append((relative, content))

    output.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        add_bytes(archive, "GP-MEZA-EVIDENCE-VERIFICATION-REPORT.json",
                  (json.dumps(subset, indent=2, sort_keys=True) + "\n").encode("utf-8"))
        for relative, content in members:
            add_bytes(archive, relative, content)
    print(f"Built deterministic GP-MEZA {args.range} counsel bundle: {output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
#!/usr/bin/env python3
"""Package only the dependency-free review tools and their documentation."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import zipfile

ROOT = Path(__file__).resolve().parents[2]
FILES = (
    "scripts/training/jacob-correction-case.cjs",
    "scripts/training/jacob-correction-review.cjs",
    "scripts/training/spiderclaw-correction-baseline.cjs",
    "docs/lsoa/jacob-correction-pilot.md",
    "docs/governance/spiderclaw-correction-baseline.md",
    "docs/governance/us-cmmc-data-governance-plan.md",
)
PREFIX = "guardian-posse-offline-correction-review/"


def build(destination):
    payloads = {name: (ROOT / name).read_bytes() for name in FILES}
    payloads["README.md"] = (ROOT / "docs/lsoa/offline-correction-review-setup.md").read_bytes()
    if not all(payloads.values()):
        raise ValueError("Review archive has an empty input")
    manifest = {name: sha256(data).hexdigest() for name, data in payloads.items()}
    payloads["SHA256SUMS"] = "".join(f"{digest}  {name}\n" for name, digest in sorted(manifest.items())).encode()
    with destination.open("x+b") as output:
        try:
            with zipfile.ZipFile(output, "w") as archive:
                for name, data in sorted(payloads.items()):
                    entry = zipfile.ZipInfo(PREFIX + name)
                    entry.external_attr = 0o100644 << 16
                    archive.writestr(entry, data, compress_type=zipfile.ZIP_DEFLATED)
            with zipfile.ZipFile(output) as archive:
                if set(archive.namelist()) != {PREFIX + name for name in payloads} or archive.testzip() is not None:
                    raise ValueError("Review ZIP contents did not validate")
                for name, data in payloads.items():
                    if archive.read(PREFIX + name) != data:
                        raise ValueError(f"Review ZIP byte mismatch: {name}")
        except Exception:
            destination.unlink()
            raise
    return {"archive": str(destination), "entries": len(payloads), "sha256": sha256(destination.read_bytes()).hexdigest()}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="New ZIP path; will not overwrite an existing file")
    print(json.dumps(build(parser.parse_args().output)))

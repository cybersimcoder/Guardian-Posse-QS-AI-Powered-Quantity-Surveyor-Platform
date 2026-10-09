#!/usr/bin/env python3
"""Repack a source-checked, unsigned ARM64 app for QA, never a signed release."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import plistlib
import stat
import struct
import tempfile
import zipfile


def _is_runtime_file(path):
    return path.suffix not in (".map", ".ts")


def _asar_runtime_entries(name, directory):
    entries = {}

    def walk(node, prefix):
        children = node.get("files")
        if not isinstance(children, dict):
            raise ValueError(f"Invalid ASAR directory: {prefix}")
        for name, child in children.items():
            if not isinstance(child, dict):
                raise ValueError(f"Invalid ASAR entry: {prefix}/{name}")
            relative = f"{prefix}/{name}"
            if "files" in child:
                walk(child, relative)
            elif _is_runtime_file(Path(name)):
                entries[relative] = child

    walk(directory, name)
    return entries


def validate_payload(app, root):
    app = Path(app).resolve()
    plist = plistlib.loads((app / "Contents/Info.plist").read_bytes())
    if plist.get("CFBundleIdentifier") != "com.guardianposse.lsoa":
        raise ValueError("Unexpected app identity")
    if plist.get("CFBundleShortVersionString") != "0.1.0":
        raise ValueError("Unexpected app version")
    executable = app / "Contents/MacOS" / plist["CFBundleExecutable"]
    with executable.open("rb") as f:
        magic, cpu = struct.unpack("<II", f.read(8))
    if magic != 0xFEEDFACF or cpu != 0x0100000C:
        raise ValueError("Expected a Mach-O ARM64 executable")
    source_root = Path(root) / "desktop/lsoa-agent"
    source_files = {}
    for directory in ("dist", "regulations"):
        source = source_root / directory
        if not source.is_dir():
            raise ValueError(f"Missing expected source directory: {directory}")
        files = {
            local.relative_to(source_root).as_posix(): local
            for local in source.rglob("*")
            if local.is_file() and _is_runtime_file(local)
        }
        if not files:
            raise ValueError(f"Expected nonempty runtime source directory: {directory}")
        source_files.update(files)

    try:
        package = json.loads((source_root / "package.json").read_text())
        entrypoint_name = package["main"]
        entrypoint = Path(entrypoint_name)
    except (OSError, json.JSONDecodeError, KeyError, TypeError) as exc:
        raise ValueError("Cannot determine compiled application entrypoint from package.json") from exc
    if (not isinstance(entrypoint_name, str) or entrypoint.is_absolute()
            or ".." in entrypoint.parts or not entrypoint.parts or entrypoint.parts[0] != "dist"
            or entrypoint.as_posix() not in source_files
            or source_files[entrypoint.as_posix()].stat().st_size == 0):
        raise ValueError(f"Missing compiled application entrypoint: {entrypoint_name}")

    archive = app / "Contents/Resources/app.asar"
    with archive.open("rb") as f:
        _, header_size, _, json_size = struct.unpack("<IIII", f.read(16))
        header = json.loads(f.read(json_size))
        data_start = 8 + header_size
        for directory in ("dist", "regulations"):
            expected = {
                path: local for path, local in source_files.items()
                if Path(path).parts[0] == directory
            }
            directory_entry = header.get("files", {}).get(directory)
            packaged = (_asar_runtime_entries(directory, directory_entry)
                        if isinstance(directory_entry, dict) else {})
            missing = sorted(expected.keys() - packaged.keys())
            extra = sorted(packaged.keys() - expected.keys())
            if missing or extra:
                details = []
                if missing:
                    details.append(f"missing packaged files: {', '.join(missing)}")
                if extra:
                    details.append(f"extra packaged files: {', '.join(extra)}")
                raise ValueError(f"ASAR {directory} file set differs from local runtime files ({'; '.join(details)})")
            for relative, local in expected.items():
                entry = packaged[relative]
                if entry.get("unpacked"):
                    if relative != "dist/spreadsheet-parser-worker.cjs":
                        raise ValueError(f"Unexpected unpacked source file: {relative}")
                    unpacked = app / "Contents/Resources/app.asar.unpacked" / relative
                    worker_paths = [
                        unpacked,
                        unpacked.parent,
                        unpacked.parent.parent,
                        unpacked.parent.parent.parent,
                    ]
                    if (any(candidate.is_symlink() for candidate in worker_paths)
                            or not unpacked.is_file()
                            or not unpacked.resolve().is_relative_to(app)):
                        raise ValueError(f"Missing regular unpacked worker: {relative}")
                    if unpacked.read_bytes() != local.read_bytes():
                        raise ValueError(f"Stale app payload: {relative}; rebuild before repacking")
                    continue
                if "offset" not in entry:
                    raise ValueError(f"Expected an ASAR-contained source file: {relative}")
                f.seek(data_start + int(entry["offset"]))
                if f.read(entry["size"]) != local.read_bytes():
                    raise ValueError(f"Stale app payload: {relative}; rebuild before repacking")
    return app


def validate_app(app, root):
    if any(Path(app).rglob("_CodeSignature")):
        raise ValueError("QA repacking cannot replace a signed app")
    return validate_payload(app, root)


def repack(app, destination):
    """Retain relative framework symlinks; do not flatten them into duplicates."""
    with zipfile.ZipFile(destination, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for current, dirs, files in os.walk(app, followlinks=False):
            for name in sorted(dirs + files):
                entry = Path(current) / name
                if entry.is_symlink():
                    target = os.readlink(entry)
                    if os.path.isabs(target) or not entry.resolve().is_relative_to(app):
                        raise ValueError(f"Unsafe app symlink: {entry}")
                    info = zipfile.ZipInfo(entry.relative_to(app.parent).as_posix())
                    info.create_system = 3
                    info.external_attr = (stat.S_IFLNK | 0o777) << 16
                    z.writestr(info, target.encode())
                elif entry.is_file():
                    z.write(entry, entry.relative_to(app.parent).as_posix())
    with zipfile.ZipFile(destination) as z:
        bad = z.testzip()
        if bad:
            raise ValueError(f"Archive CRC failure: {bad}")
        for entry in z.infolist():
            relative = Path(entry.filename)
            if relative.is_absolute() or ".." in relative.parts:
                raise ValueError("Unsafe archive entry")
            source = app.parent / relative
            expected = os.readlink(source).encode() if source.is_symlink() else source.read_bytes()
            if z.read(entry) != expected:
                raise ValueError(f"Archive/source mismatch: {relative}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--app", required=True)
    parser.add_argument("--record", action="store_true",
                        help="Atomically replace the QA archive and record its unsigned digest")
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[3]
    manifest_path = root / "artifacts/api-server/src/data/sovereign-package-manifest.json"
    manifest = json.loads(manifest_path.read_text())
    component = next(c for c in manifest["components"] if c["id"] == "lsoa")
    artifact = next(a for a in component["deliveryIntegrity"]["artifacts"]
                    if a["platform"] == "macos" and a["architecture"] == "aarch64")
    if artifact["signature"]["status"] != "unsigned":
        raise ValueError("This command may register only an explicitly unsigned QA archive")
    destination = (root / artifact["path"]).resolve()
    if not destination.is_relative_to(root / "desktop/lsoa-agent/release"):
        raise ValueError("Unexpected QA archive destination")
    app = validate_app(args.app, root)
    with tempfile.TemporaryDirectory(prefix="lsoa-qa-", dir=destination.parent) as staging:
        rebuilt = Path(staging) / destination.name
        repack(app, rebuilt)
        with rebuilt.open("rb") as archive:
            digest = hashlib.file_digest(archive, "sha256").hexdigest()
        print(f"Source-checked ARM64 QA archive: {digest}; unsigned, not notarized")
        if args.record:
            artifact["sha256"] = digest
            # An interrupted multi-file replacement remains detectable by the
            # release checker. Never disable the checker or change signature state.
            os.replace(rebuilt, destination)
            temporary_manifest = Path(staging) / "manifest.json"
            temporary_manifest.write_text(json.dumps(manifest, indent=2) + "\n")
            os.replace(temporary_manifest, manifest_path)
            checksums = destination.parent / "MAC-SHA256SUMS.txt"
            retained = [line for line in checksums.read_text().splitlines()
                        if line.split() and line.split()[-1].lstrip("*") != destination.name] if checksums.exists() else []
            temporary_sums = Path(staging) / "checksums.txt"
            temporary_sums.write_text("\n".join(retained + [f"{digest}  {destination.name}"]) + "\n")
            os.replace(temporary_sums, checksums)
            print("Recorded QA checksum; native signed-release acceptance is still required.")


if __name__ == "__main__":
    main()
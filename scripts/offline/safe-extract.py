#!/usr/bin/env python3
"""Fail-closed extraction for signed offline update archives.

Only regular files and directories are accepted.  Archive path traversal,
symlinks/hardlinks/devices, excessive depth/member counts, and expanded-size
bombs are rejected before any untrusted entry reaches the live install tree.
"""
from __future__ import annotations

import argparse
import fnmatch
import os
from pathlib import PurePosixPath
import shutil
import sys
import tarfile

MAX_ARCHIVE_BYTES = int(os.environ.get("GP_MAX_UPDATE_ARCHIVE_BYTES", 512 * 1024 * 1024))
MAX_EXPANDED_BYTES = int(os.environ.get("GP_MAX_UPDATE_EXPANDED_BYTES", 2 * 1024 * 1024 * 1024))
MAX_MEMBERS = int(os.environ.get("GP_MAX_UPDATE_MEMBERS", 50_000))
MAX_DEPTH = int(os.environ.get("GP_MAX_UPDATE_PATH_DEPTH", 32))


def fail(message: str) -> None:
    print(f"SAFE-EXTRACT: {message}", file=sys.stderr)
    raise SystemExit(1)


def normalized_member_path(name: str, strip_components: int) -> PurePosixPath | None:
    if "\x00" in name or "\\" in name:
        fail("archive member has an unsafe path encoding")
    path = PurePosixPath(name)
    if path.is_absolute() or ".." in path.parts:
        fail(f"archive member escapes destination: {name!r}")
    parts = [part for part in path.parts if part not in ("", ".")]
    if len(parts) <= strip_components:
        return None
    parts = parts[strip_components:]
    if not parts or len(parts) > MAX_DEPTH:
        fail(f"archive member path depth is unsafe: {name!r}")
    return PurePosixPath(*parts)


def is_excluded(path: PurePosixPath, patterns: list[str]) -> bool:
    value = path.as_posix()
    return any(fnmatch.fnmatch(value, pattern) or fnmatch.fnmatch(path.name, pattern) for pattern in patterns)


def extract(archive: str, destination: str, strip_components: int, excludes: list[str]) -> None:
    if not os.path.isfile(archive):
        fail("archive does not exist")
    if os.path.getsize(archive) > MAX_ARCHIVE_BYTES:
        fail("archive exceeds compressed-size limit")
    if os.path.exists(destination):
        fail("destination must not already exist")
    os.makedirs(destination, mode=0o700)
    total_size = 0
    extracted = 0
    try:
        with tarfile.open(archive, mode="r:gz") as tar:
            for member in tar:
                extracted += 1
                if extracted > MAX_MEMBERS:
                    fail("archive exceeds member-count limit")
                path = normalized_member_path(member.name, strip_components)
                if path is None or is_excluded(path, excludes):
                    continue
                if member.issym() or member.islnk() or member.isdev() or member.isfifo():
                    fail(f"archive contains a link or special file: {member.name!r}")
                if not (member.isdir() or member.isreg()):
                    fail(f"archive member type is not allowed: {member.name!r}")
                total_size += member.size
                if total_size > MAX_EXPANDED_BYTES:
                    fail("archive exceeds expanded-size limit")
                output = os.path.join(destination, *path.parts)
                if member.isdir():
                    os.makedirs(output, mode=0o755, exist_ok=True)
                    continue
                os.makedirs(os.path.dirname(output), mode=0o755, exist_ok=True)
                source = tar.extractfile(member)
                if source is None:
                    fail(f"unable to read archive member: {member.name!r}")
                with source, open(output, "xb") as target:
                    shutil.copyfileobj(source, target, length=1024 * 1024)
                os.chmod(output, member.mode & 0o777)
    except (tarfile.TarError, OSError) as error:
        fail(str(error))


def main() -> None:
    parser = argparse.ArgumentParser(description="Safely extract a gzip tar archive.")
    parser.add_argument("archive")
    parser.add_argument("destination")
    parser.add_argument("--strip-components", type=int, default=0)
    parser.add_argument("--exclude", action="append", default=[])
    args = parser.parse_args()
    if args.strip_components < 0:
        fail("strip-components must be non-negative")
    extract(args.archive, args.destination, args.strip_components, args.exclude)


if __name__ == "__main__":
    main()
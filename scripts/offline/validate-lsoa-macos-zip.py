#!/usr/bin/env python3
"""Validate an LSOA macOS app ZIP and its internal symlink graph."""
from __future__ import annotations

import argparse
import os
from pathlib import Path
import stat
import sys
import zipfile

MAX_ARCHIVE_BYTES = 1024 * 1024 * 1024
MAX_EXPANDED_BYTES = 2 * 1024 * 1024 * 1024
MAX_MEMBERS = 50_000
MAX_SYMLINK_BYTES = 4096


class UnsafeArchive(ValueError):
    pass


def _fail(message: str) -> None:
    raise UnsafeArchive(message)


def _parts(name: str, *, directory: bool = False) -> tuple[str, ...]:
    if not name or "\x00" in name or "\n" in name or "\r" in name or "\t" in name or "\\" in name:
        _fail(f"archive path has invalid encoding: {name!r}")
    if name.startswith("/") or (len(name) >= 2 and name[1] == ":"):
        _fail(f"archive path is absolute: {name!r}")
    raw_parts = name[:-1].split("/") if directory and name.endswith("/") else name.split("/")
    if not raw_parts or any(part in ("", ".", "..") for part in raw_parts):
        _fail(f"archive path has traversal or ambiguous components: {name!r}")
    return tuple(raw_parts)


def _resolve(
    path: tuple[str, ...],
    link_targets: dict[tuple[str, ...], str],
    app_root: str,
) -> tuple[str, ...]:
    pending = list(path)
    resolved: list[str] = []
    followed: set[tuple[str, ...]] = set()
    while pending:
        component = pending.pop(0)
        if component in ("", "."):
            continue
        if component == "..":
            if len(resolved) <= 1:
                _fail("symlink target escapes the application bundle")
            resolved.pop()
            continue
        resolved.append(component)
        prefix = tuple(resolved)
        target = link_targets.get(prefix)
        if target is not None:
            if prefix in followed:
                _fail(f"symlink cycle detected at {'/'.join(prefix)!r}")
            followed.add(prefix)
            if target.startswith("/") or "\\" in target or "\x00" in target:
                _fail(f"symlink target is absolute or malformed: {target!r}")
            resolved.pop()
            pending = target.split("/") + pending
        if not resolved or resolved[0] != app_root:
            _fail("symlink target escapes the application bundle")
    return tuple(resolved)


def _validate_members(
    members: list[tuple[tuple[str, ...], bool, bool, str | None]],
) -> tuple[str, int]:
    if not members:
        _fail("archive is empty")
    if len(members) > MAX_MEMBERS:
        _fail("archive exceeds the member-count limit")
    app_roots = {parts[0] for parts, _, _, _ in members}
    if len(app_roots) != 1:
        _fail("archive must contain exactly one top-level application bundle")
    app_root = next(iter(app_roots))
    if not app_root.endswith(".app"):
        _fail("archive root is not an application bundle")

    entries: set[tuple[str, ...]] = set()
    directories: set[tuple[str, ...]] = {(app_root,)}
    links: dict[tuple[str, ...], str] = {}
    files: set[tuple[str, ...]] = set()
    expanded = 0
    for parts, is_directory, is_symlink, payload in members:
        if parts in entries:
            _fail(f"duplicate archive path: {'/'.join(parts)!r}")
        entries.add(parts)
        if is_directory:
            directories.add(parts)
        if is_symlink:
            if payload is None or len(payload.encode("utf-8")) > MAX_SYMLINK_BYTES:
                _fail(f"symlink target is missing or too long: {'/'.join(parts)!r}")
            links[parts] = payload
        elif not is_directory:
            files.add(parts)
        for index in range(1, len(parts)):
            directories.add(parts[:index])
        if not (is_directory or is_symlink):
            expanded += len(payload.encode("utf-8")) if payload is not None else 0
            if expanded > MAX_EXPANDED_BYTES:
                _fail("archive exceeds the expanded-size limit")

    for parts, _, _, _ in members:
        for index in range(1, len(parts)):
            if parts[:index] in links:
                _fail(f"archive entry is written through symlink ancestor: {'/'.join(parts)!r}")
            if parts[:index] in files:
                _fail(f"archive path descends through a regular file: {'/'.join(parts)!r}")

    for link_path, target in links.items():
        if not target or target.startswith("/") or "\\" in target or "\x00" in target or "\n" in target or "\r" in target:
            _fail(f"symlink target is absolute or malformed: {target!r}")
        resolved = _resolve(link_path[:-1] + tuple(target.split("/")), links, app_root)
        if resolved not in entries and resolved not in directories:
            _fail(f"symlink target does not exist in the application: {'/'.join(link_path)!r}")

    # The application must have a real executable path, not a symlinked parent.
    if not any(
        len(parts) >= 4
        and parts[:3] == (app_root, "Contents", "MacOS")
        and not is_directory
        and not is_symlink
        for parts, is_directory, is_symlink, _ in members
    ):
        _fail("application bundle has no regular Contents/MacOS executable")
    return app_root, len(links)


def validate_archive(archive: Path) -> tuple[str, int]:
    if archive.is_symlink() or not archive.is_file():
        _fail("archive is missing or is a symlink")
    if archive.stat().st_size > MAX_ARCHIVE_BYTES:
        _fail("archive exceeds the compressed-size limit")
    members: list[tuple[tuple[str, ...], bool, bool, str | None]] = []
    try:
        with zipfile.ZipFile(archive) as zipped:
            infos = zipped.infolist()
            if len(infos) > MAX_MEMBERS:
                _fail("archive exceeds the member-count limit")
            total_size = 0
            for info in infos:
                name = info.filename
                is_directory = info.is_dir()
                parts = _parts(name, directory=is_directory)
                mode = info.external_attr >> 16
                file_type = stat.S_IFMT(mode) if info.create_system == 3 else 0
                is_symlink = file_type == stat.S_IFLNK
                if file_type not in (0, stat.S_IFREG, stat.S_IFDIR, stat.S_IFLNK):
                    _fail(f"archive contains a special file: {name!r}")
                if is_directory and file_type not in (0, stat.S_IFDIR):
                    _fail(f"directory entry has inconsistent Unix type: {name!r}")
                if is_symlink and info.file_size > MAX_SYMLINK_BYTES:
                    _fail(f"symlink target is too long: {name!r}")
                total_size += info.file_size
                if total_size > MAX_EXPANDED_BYTES:
                    _fail("archive exceeds the expanded-size limit")
                payload: str | None = None
                if is_symlink:
                    raw_target = zipped.read(info)
                    try:
                        payload = raw_target.decode("utf-8")
                    except UnicodeDecodeError:
                        _fail(f"symlink target is not UTF-8: {name!r}")
                elif not is_directory and file_type not in (0, stat.S_IFREG):
                    _fail(f"archive entry is not a regular file: {name!r}")
                members.append((parts, is_directory, is_symlink, payload))
            if zipped.testzip() is not None:
                _fail("archive CRC validation failed")
    except (OSError, zipfile.BadZipFile, RuntimeError, EOFError) as error:
        _fail(f"cannot read ZIP archive: {error}")
    return _validate_members(members)


def validate_tree(root: Path) -> int:
    if root.is_symlink() or not root.is_dir() or not root.name.endswith(".app"):
        _fail("application tree is missing or is not a real .app directory")
    members: list[tuple[tuple[str, ...], bool, bool, str | None]] = []
    root_name = root.name
    for current, dirs, files in os.walk(root, topdown=True, followlinks=False):
        current_path = Path(current)
        names = list(dirs) + files
        dirs[:] = [name for name in dirs if not (current_path / name).is_symlink()]
        for name in names:
            path = current_path / name
            relative = (root_name,) + path.relative_to(root).parts
            if path.is_symlink():
                members.append((relative, False, True, os.readlink(path)))
            elif path.is_dir():
                members.append((relative, True, False, None))
            elif path.is_file():
                members.append((relative, False, False, None))
            else:
                _fail(f"application tree contains a special file: {path}")
    _, link_count = _validate_members(members)
    return link_count


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    actions = parser.add_mutually_exclusive_group(required=True)
    actions.add_argument("--validate-archive", type=Path)
    actions.add_argument("--validate-tree", type=Path)
    args = parser.parse_args()
    try:
        if args.validate_archive:
            root, links = validate_archive(args.validate_archive)
            print(f"{root}\t{links}")
        else:
            print(validate_tree(args.validate_tree))
        return 0
    except (UnsafeArchive, OSError) as error:
        print(f"LSOA ZIP validation failed: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
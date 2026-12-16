"""Portable, read-only full-desktop inventory checks. No native execution."""
import hashlib
import json
import os
from pathlib import Path
import re
import stat
from packaging_inputs import reviewed_public_file

MAX_FILES = 100000
MAX_BYTES = 16 * 1024**3
AGENT_DIR = "desktop/jacob-native-agent"
MANIFEST = AGENT_DIR + "/payload.json"
PRIVATE = {".git", ".lsoa", ".guardian-posse", ".nucleus", ".ssh", ".aws",
           ".netrc", ".npmrc", "secrets", "state.json", "config.env",
           ".local", ".agents", "attached_assets", "uploads", "backups", "pgdata"}


def location(root, relative):
    if (not isinstance(relative, str) or relative.startswith("/") or "\\" in relative
            or ":" in relative or any(p in ("", ".", "..") for p in relative.split("/"))):
        raise ValueError("unsafe desktop payload path")
    root = Path(root).absolute()
    item = root
    for part in relative.split("/"):
        item /= part
        if item.is_symlink():
            raise ValueError("linked desktop metadata path")
    return item


def regular_bytes(file, limit):
    """Portable bounded read; never require Unix-only flags on Windows."""
    file = Path(file)
    before = file.lstat()
    if (not stat.S_ISREG(before.st_mode) or before.st_nlink != 1 or
            before.st_size > limit or getattr(before, "st_reparse_tag", 0)):
        raise ValueError("invalid bounded desktop input")
    flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_BINARY", 0)
    fd = os.open(file, flags)
    with os.fdopen(fd, "rb") as stream:
        held = os.fstat(stream.fileno())
        fields = lambda s: (s.st_ino, s.st_size, s.st_mtime_ns, s.st_nlink)
        if fields(before) != fields(held):
            raise ValueError("desktop input changed before opening")
        raw = stream.read(limit + 1)
        if len(raw) > limit or fields(held) != fields(os.fstat(stream.fileno())) or fields(held) != fields(file.lstat()):
            raise ValueError("desktop input changed during reading")
    return raw


def read_json(file):
    st = file.lstat()
    if (not stat.S_ISREG(st.st_mode) or st.st_nlink != 1 or st.st_size > 32 * 1024**2):
        raise ValueError("unsafe desktop metadata")
    return json.loads(regular_bytes(file, 32 * 1024**2))


def real_directory(value):
    p = Path(value).absolute()
    if not p.is_dir() or p != p.resolve(strict=True):
        raise ValueError("canonical real desktop directory required")
    if getattr(p.lstat(), "st_reparse_tag", 0) and not p.is_symlink():
        raise ValueError("Windows reparse directory refused")
    return p


def inventory(root, public_files=None):
    """Hash files and confined relative links; never traverse a linked directory.

    Windows ACL qualification is separate, not inferred from POSIX mode bits.
    A hash inventory is consistency evidence, not a release signature.
    """
    root = real_directory(root)
    rows, total, entries = [], 0, 0
    public_files = public_files or {}
    declared = set()
    for folder, dirs, files in os.walk(root, followlinks=False):
        for name in sorted([*dirs, *files]):
            p = Path(folder) / name
            relative = p.relative_to(root).as_posix()
            st = p.lstat()
            entries += 1
            if entries > MAX_FILES or (getattr(st, "st_reparse_tag", 0) and not stat.S_ISLNK(st.st_mode)):
                raise ValueError("desktop entry bound or reparse point refused")
            if relative in public_files:
                if (not stat.S_ISREG(st.st_mode) or st.st_size > 1024**2):
                    raise ValueError("unsafe reviewed public input")
                data = regular_bytes(p, 1024**2)
                if (hashlib.sha256(data).hexdigest() != public_files[relative] or
                        not reviewed_public_file(name.lower(), data)):
                    raise ValueError("public-source declaration mismatch")
                declared.add(relative)
            elif (name.lower() in PRIVATE or name.lower().startswith(".env") or
                    name.lower().endswith((".pem", ".key", ".p12", ".pfx", ".keychain", ".log"))):
                raise ValueError("private/state material in desktop payload")
            if stat.S_ISLNK(st.st_mode):
                target = os.readlink(p)
                if Path(target).is_absolute() or not p.resolve(strict=True).is_relative_to(root):
                    raise ValueError("escaping desktop payload link")
                rows.append({"path": relative, "type": "symlink", "target": target})
            elif stat.S_ISREG(st.st_mode):
                if st.st_nlink != 1 or st.st_mode & (stat.S_ISUID | stat.S_ISGID):
                    raise ValueError("hardlinked or privileged desktop file")
                h = hashlib.sha256()
                fd = os.open(p, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_BINARY", 0))
                with os.fdopen(fd, "rb") as stream:
                    held = os.fstat(stream.fileno())
                    if (st.st_ino, st.st_size, st.st_mtime_ns, st.st_nlink) != (
                            held.st_ino, held.st_size, held.st_mtime_ns, held.st_nlink):
                        raise ValueError("desktop file changed before opening")
                    for block in iter(lambda: stream.read(1024**2), b""):
                        h.update(block)
                after = p.lstat()
                if (st.st_ino, st.st_size, st.st_mtime_ns) != (after.st_ino, after.st_size, after.st_mtime_ns):
                    raise ValueError("desktop payload changed during observation")
                total += st.st_size
                rows.append({"path": relative, "type": "file", "size": st.st_size, "sha256": h.hexdigest()})
            elif not stat.S_ISDIR(st.st_mode):
                raise ValueError("special desktop file")
            if len(rows) > MAX_FILES or total > MAX_BYTES:
                raise ValueError("desktop inventory bound exceeded")
    if not rows:
        raise ValueError("empty desktop payload")
    if declared != set(public_files):
        raise ValueError("reviewed public input missing")
    return sorted(rows, key=lambda row: row["path"])


def verify(root, manifest, expected):
    if not re.fullmatch("[a-f0-9]{64}", expected):
        raise ValueError("independently approved desktop inventory pin required")
    file = Path(manifest).absolute()
    if file.is_relative_to(Path(root).absolute()) or file.is_symlink():
        raise ValueError("inventory must be outside its payload")
    if not file.is_file() or file.stat().st_size > 32 * 1024**2:
        raise ValueError("bounded desktop inventory required")
    raw = regular_bytes(file, 32 * 1024**2)
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError("desktop inventory pin mismatch")
    parsed = json.loads(raw)
    public = parsed.get("reviewedPublicSourceFiles", {})
    observed = {"schema": "gp.jacob.desktop-inputs.v1", "files": inventory(root, public)}
    if public:
        observed["reviewedPublicSourceFiles"] = public
    if parsed != observed:
        raise ValueError("desktop inputs changed")
    return parsed


def validate_agent(root, platform=None):
    root = Path(root)
    c = read_json(location(root, "lib/verigate-contract/src/jacob-release.json"))
    delivery = c.get("desktopDelivery")
    if not delivery:
        if c.get("desktopRelease") == "hub-shell-1.1.0":
            raise ValueError("v1.1 full desktop contract missing")
        return None  # Historical contracts are not silently upgraded.
    agent = delivery.get("nativeAgent", {})
    if (delivery.get("version") != "1.1.0" or delivery.get("mode") != "full-application" or
            delivery.get("platforms") != ["darwin-arm64", "win32-x64"] or
            agent != {"version": "0.1.0", "bundleId": "com.guardianposse.lsoa",
                      "manifest": MANIFEST, "activation": "explicit-native-menu",
                      "isolation": "separate-electron-process"}):
        raise ValueError("invalid full desktop contract")
    m = read_json(location(root, MANIFEST))
    expected = {
        "darwin": ("arm64", "Guardian Posse LSOA.app",
                   "Guardian Posse LSOA.app/Contents/Resources/app.asar"),
        "win32": ("x64", "Guardian Posse LSOA.exe", "resources/app.asar"),
    }
    if m.get("platform") not in expected:
        raise ValueError("unsupported native agent platform")
    arch, entry, compiled = expected[m["platform"]]
    if (m.get("schema") != "gp.jacob.native-agent.v1" or m.get("architecture") != arch or
            m.get("entry") != entry or m.get("bundleId") != agent["bundleId"] or
            m.get("version") != agent["version"] or (platform and platform != m["platform"])):
        raise ValueError("native agent identity/platform mismatch")
    if m["platform"] == "win32" and (not isinstance(m.get("publisherName"), str) or
            not m["publisherName"].strip() or len(m["publisherName"]) > 200):
        raise ValueError("approved native Windows publisher CN required")
    payload = location(root, AGENT_DIR + "/app")
    actual = inventory(payload, m.get("reviewedPublicSourceFiles"))
    if m.get("files") != actual or not any(row["path"] == compiled and row.get("size", 0) > 0 for row in actual):
        raise ValueError("native agent bytes missing or changed")
    entry_path = location(payload, entry)
    if (m["platform"] == "darwin" and not entry_path.is_dir()) or (
            m["platform"] == "win32" and not entry_path.is_file()):
        raise ValueError("native agent entry missing")
    return {"version": agent["version"], "platform": m["platform"], "architecture": arch,
            "isolation": agent["isolation"], "nativeAcceptance": "NOT_VERIFIED"}


if __name__ == "__main__":
    import argparse
    import sys
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--inventory", required=True, help="selected code-only input directory")
    cli.add_argument("--reviewed-public-files", help="separately reviewed exact path/digest declarations")
    args = cli.parse_args()
    try:
        public = read_json(Path(args.reviewed_public_files)) if args.reviewed_public_files else {}
        result = {"schema": "gp.jacob.desktop-inputs.v1", "files": inventory(args.inventory, public)}
        if public:
            result["reviewedPublicSourceFiles"] = public
        print(json.dumps(result, indent=2))
        print("INVENTORIED_NOT_APPROVED: retain outside inputs; independent approval is required", file=sys.stderr)
    except Exception:
        raise SystemExit("STOP: desktop code inventory refused; no input changes")

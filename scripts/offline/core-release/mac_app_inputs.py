"""Validate approved app inputs and retained build bytes, without executing them."""
import hashlib
import json
from pathlib import Path, PurePosixPath
import re

from build_mac_hub_pkg import PLATFORMS
from packaging_inputs import digest, directory, regular_bytes

SHELL_FILES = ("main.js", "managed-hub.cjs", "owner-window.cjs", "preload.js",
               "owner-access-error.html", "setup.html", "model-switcher.html",
               "reconnecting.html")


def file_below(root, relative):
    if (not isinstance(relative, str) or not relative or "\\" in relative or
            "\0" in relative or relative.startswith("/") or
            any(part in ("", ".", "..") for part in relative.split("/"))):
        raise ValueError("invalid retained path")
    p = root
    for part in PurePosixPath(relative).parts:
        p = p / part
        if p.is_symlink():
            raise ValueError("linked retained file path")
    if not p.is_file():
        raise ValueError("retained file missing")
    return p


def file_digest(p):
    h = hashlib.sha256()
    # Callers validate parents; opening the leaf never follows a link.
    import os
    import stat
    fd = os.open(p, os.O_RDONLY | os.O_NOFOLLOW)
    try:
        before = os.fstat(fd)
        if not stat.S_ISREG(before.st_mode) or before.st_nlink != 1:
            raise ValueError("unsafe retained file")
        with os.fdopen(os.dup(fd), "rb") as f:
            for block in iter(lambda: f.read(1024 * 1024), b""):
                h.update(block)
        after = os.fstat(fd)
        if (before.st_ino, before.st_size, before.st_mtime_ns) != (
                after.st_ino, after.st_size, after.st_mtime_ns):
            raise ValueError("retained file changed")
        return before.st_size, h.hexdigest()
    finally:
        os.close(fd)


def verify_rows(runtime, raw):
    rows = json.loads(raw)
    if not isinstance(rows, list) or not 0 < len(rows) <= 250000:
        raise ValueError("invalid retained inventory")
    seen = set()
    for row in rows:
        relative = row["path"]
        if relative in seen:
            raise ValueError("duplicate retained path")
        seen.add(relative)
        if row.get("mode") == "120000":
            # Same one internal source alias admitted by the isolated builder.
            if relative != "artifacts/guardian-qs/public/kojie-tools":
                raise ValueError("unapproved retained source link")
            parent = directory(runtime / "artifacts/guardian-qs/public")
            link = parent / "kojie-tools"
            import os
            if not link.is_symlink() or os.readlink(link) != "../../kojie-tools/public":
                raise ValueError("retained source alias changed")
            if link.resolve(strict=True) != directory(runtime / "artifacts/kojie-tools/public"):
                raise ValueError("retained source alias escaped")
            data = os.readlink(link).encode()
            observed = (len(data), digest(data))
        else:
            observed = file_digest(file_below(runtime, relative))
        if observed != (row["bytes"], row["sha256"]):
            raise ValueError("retained bytes changed")
    return len(rows)


def validate_inputs(inputs, expected_commit):
    if not re.fullmatch(r"[a-f0-9]{40}", expected_commit):
        raise ValueError("approved retained source commit required")
    if {p.name for p in inputs.iterdir()} != {"shell", "hub-runtime", "build-records"}:
        raise ValueError("separate shell, hub-runtime and build-records required")
    shell = directory(inputs / "shell")
    runtime = directory(inputs / "hub-runtime")
    records = directory(inputs / "build-records")
    for relative in (*SHELL_FILES, "package.json", "electron-builder.json",
                     "assets/icon.png", "assets/entitlements.mac.plist"):
        if not file_below(shell, relative).stat().st_size:
            raise ValueError("empty shell input")
    required = ["scripts/offline/install.sh", "scripts/offline/install-mac-hub.sh",
                "scripts/offline/start.sh", "scripts/offline/mac-owner-access.mjs",
                "artifacts/api-server/src/lib/macOwnerProtocol.cjs",
                "scripts/offline/configure-mac-hub-startup.cjs",
                "scripts/offline/lib/hub-platform-sources.sh", "package.json", "pnpm-lock.yaml",
                "artifacts/api-server/dist/index.mjs", "lib/nucleus-sdk/dist/index.js"]
    required += [f"artifacts/{app}/dist/public/index.html" for app in PLATFORMS]
    for relative in required:
        if not file_below(runtime, relative).stat().st_size:
            raise ValueError("incomplete Hub runtime")
    report = json.loads(regular_bytes(file_below(records, "build-receipt.json"), 2 * 1024**2))
    if (report.get("schema") != "gp.mac-hub.isolated-build.v1" or
            report.get("status") != "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED" or
            report.get("sourceCommit") != expected_commit or
            report.get("platform") != "darwin" or report.get("architecture") != "arm64" or
            not re.fullmatch(r"(?:2[2-9]|[3-9][0-9])\.\d+\.\d+", report.get("node", ""))):
        raise ValueError("retained build receipt does not match approved candidate")
    count = 0
    for name, key in (("build-artifact-inventory.json", "artifactInventorySha256"),
                      ("postbuild-source-inventory.json", "postbuildSourceInventorySha256")):
        raw = regular_bytes(file_below(records, name), 64 * 1024**2)
        if digest(raw) != report.get(key):
            raise ValueError("retained inventory digest changed")
        n = verify_rows(runtime, raw)
        if name == "build-artifact-inventory.json":
            count = n
    if count != report.get("artifactCount"):
        raise ValueError("retained artifact count mismatch")
    return shell, runtime, report

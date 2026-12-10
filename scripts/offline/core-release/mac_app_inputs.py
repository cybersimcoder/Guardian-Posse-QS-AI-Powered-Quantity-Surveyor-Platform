"""Validate approved app inputs and retained build bytes, without executing them."""
import hashlib
import json
from pathlib import Path, PurePosixPath
import re

from build_mac_hub_pkg import PLATFORMS
from packaging_inputs import digest, directory, regular_bytes
from jacob_runtime import contract as unified_contract, verify_alias, validate_unified, frontend_build_evidence

SHELL_FILES = ("main.js", "managed-hub.cjs", "owner-window.cjs", "desktop-origin.cjs",
               "native-agent.cjs", "runtime-home.cjs", "verify-windows-signatures.ps1", "preload.js",
               "owner-access-error.html", "setup.html", "model-switcher.html",
               "reconnecting.html")

def verify_nested_macos_code(app, run):
    """Verify discovered Mach-O files individually, including Resources helpers.

    Parent seal verification remains mandatory. Do not re-sign vendor files or
    follow aliases; callers separately validate the complete input link graph.
    """
    import os
    import stat
    magic = {bytes.fromhex(value) for value in (
        "feedface", "cefaedfe", "feedfacf", "cffaedfe",
        "cafebabe", "bebafeca", "cafebabf", "bfbafeca")}
    app = Path(app)
    count, visited = 0, 0
    for folder, directories, files in os.walk(app, followlinks=False):
        directories[:] = sorted(name for name in directories
                                 if not (Path(folder) / name).is_symlink())
        for name in sorted(files):
            visited += 1
            if visited > 250000:
                raise ValueError("nested code inventory bound exceeded")
            item = Path(folder) / name
            before = item.lstat()
            if stat.S_ISLNK(before.st_mode):
                continue
            if not stat.S_ISREG(before.st_mode):
                raise ValueError("unsupported nested code entry")
            fd = os.open(item, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
            with os.fdopen(fd, "rb") as stream:
                current = os.fstat(stream.fileno())
                if (current.st_ino, current.st_size, current.st_mtime_ns) != (
                        before.st_ino, before.st_size, before.st_mtime_ns):
                    raise ValueError("nested code changed during discovery")
                header = stream.read(4)
            if header not in magic:
                continue
            count += 1
            if count > 2048:
                raise ValueError("nested code verification bound exceeded")
            run(["/usr/bin/codesign", "--verify", "--strict", str(item)])
            after = item.lstat()
            if (after.st_ino, after.st_size, after.st_mtime_ns) != (
                    before.st_ino, before.st_size, before.st_mtime_ns):
                raise ValueError("nested code changed during verification")
    return {"machOFilesVerified": count, "scope": "discovered regular Mach-O files; no alias traversal",
            "publisherQualification": "separate", "signedOrExecuted": False}

def jacob_release_input(shell, runtime):
    """New Jacob shells require matching candidate metadata; legacy bytes stay legacy."""
    main = regular_bytes(file_below(shell, "main.js"), 2 * 1024**2)
    if b'entryPath: "jacob"' not in main:
        return None
    contract = json.loads(regular_bytes(file_below(runtime,
        "lib/verigate-contract/src/jacob-release.json"), 256 * 1024))
    if (contract.get("schema") != "gp.jacob.release.v1" or
            contract.get("qualification") != "candidate" or
            contract.get("protocolVersion") != 1 or contract.get("entryPath") != "/jacob" or
            contract.get("bundleId") != "works.kojie.guardian-posse-offline" or
            not re.fullmatch(r"[a-z0-9][a-z0-9.-]{0,99}", contract.get("releaseId", ""))):
        raise ValueError("invalid Jacob release input")
    shell_version = json.loads(regular_bytes(file_below(shell, "package.json"), 1024**2)).get("version")
    if contract.get("desktopRelease") != "hub-shell-" + str(shell_version):
        raise ValueError("Jacob shell version differs from release contract")
    web = [row["id"] for row in contract.get("components", []) if row.get("kind") == "web-assets"]
    if sorted(web) != sorted(PLATFORMS):
        raise ValueError("Jacob release inventory differs from full Hub")
    pairs = contract.get("compatibility")
    if not isinstance(pairs, list) or not any(
            pair.get("desktopRelease") == contract["desktopRelease"] and
            pair.get("cloudRelease") == contract["releaseId"] and
            pair.get("protocolVersion") == 1 and pair.get("qualification") == "candidate"
            for pair in pairs):
        raise ValueError("missing candidate Jacob compatibility record")
    return contract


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
            data = verify_alias(runtime, relative).encode()
            observed = (len(data), digest(data))
        else:
            observed = file_digest(file_below(runtime, relative))
        if observed != (row["bytes"], row["sha256"]):
            raise ValueError("retained bytes changed")
    return len(rows)


def validate_inputs(inputs, expected_commit, dependencies=False):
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
    platforms = ("guardian-qs",) if unified_contract(runtime) else PLATFORMS
    required += [f"artifacts/{app}/dist/public/index.html" for app in platforms]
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
    jacob_release_input(shell, runtime)
    unified = validate_unified(runtime, dependencies, platform="darwin")
    if unified:
        # Native assembly is independently bound by the approved complete input
        # inventory/payload record. Never add it to or rewrite the older receipt.
        if report.get("frontendCount") != 1 or report.get("jacobDelivery") != frontend_build_evidence(unified):
            raise ValueError("unified frontend build receipt mismatch")
        for name in ("jacob-1024.png", "jacob.icns", "jacob.ico"):
            if regular_bytes(file_below(shell, "assets/" + name), 4 * 1024**2) != regular_bytes(
                    file_below(runtime, "lib/brand-tokens/assets/jacob/" + name), 4 * 1024**2):
                raise ValueError("Jacob shell icon differs from approved retained artwork")
    return shell, runtime, report

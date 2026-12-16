"""Copy retained, inventoried Mac build bytes into NEW unsigned review inputs."""
import json
import os
from pathlib import Path
import platform
import re
import shutil
import stat

from mac_app_inputs import (SHELL_FILES, file_below, file_digest,
                            validate_inputs, verify_rows)
from packaging_inputs import (digest, directory, inventory, output_parent,
                              regular_bytes, reviewed_public_file, write_json, PRIVATE_NAMES)
from jacob_runtime import verify_alias

RECORDS = ("build-receipt.json", "build-artifact-inventory.json",
           "postbuild-source-inventory.json")


def inspect_source_paths(source, rows):
    for row in rows:
        relative = row["path"]
        if (not isinstance(relative, str) or relative.startswith("/") or
                "\\" in relative or "\0" in relative or
                any(part in ("", ".", "..") for part in relative.split("/"))):
            raise ValueError("unsafe inventoried source path")
        parts = relative.lower().split("/")
        if any(part in PRIVATE_NAMES or part.startswith(".env") for part in parts[:-1]):
            raise ValueError("private source directory")
        name = parts[-1]
        public_candidate = (name == ".npmrc" or name.endswith(".pub.pem") or
                            name.startswith(".env.") and name.endswith((".example", ".sample", ".template")))
        private = (name in PRIVATE_NAMES or name.startswith(".env") or
                   name.endswith((".pem", ".key", ".p12", ".pfx", ".keychain", ".log")))
        if private and not public_candidate:
            raise ValueError("private source filename")
        if public_candidate:
            data = regular_bytes(file_below(source, relative), 1024**2)
            if not reviewed_public_file(name, data):
                raise ValueError("unsupported public-source candidate")


def retained_records(retained, commit):
    source = directory(retained / "source")
    raw = {name: regular_bytes(file_below(retained, name), 64 * 1024**2) for name in RECORDS}
    report = json.loads(raw["build-receipt.json"])
    if (report.get("schema") != "gp.mac-hub.isolated-build.v1" or
            report.get("status") != "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED" or
            report.get("sourceCommit") != commit or report.get("platform") != "darwin" or
            report.get("architecture") != "arm64"):
        raise ValueError("retained completion record mismatch")
    rows = {}
    for name, key in ((RECORDS[1], "artifactInventorySha256"),
                      (RECORDS[2], "postbuildSourceInventorySha256")):
        if digest(raw[name]) != report.get(key):
            raise ValueError("retained inventory digest mismatch")
        entries = json.loads(raw[name])
        if not isinstance(entries, list) or not 0 < len(entries) <= 250000:
            raise ValueError("invalid retained inventory")
        inspect_source_paths(source, entries)
        count = verify_rows(source, raw[name])
        if name == RECORDS[1] and count != report.get("artifactCount"):
            raise ValueError("retained artifact count mismatch")
        for row in json.loads(raw[name]):
            prior = rows.get(row["path"])
            if prior and (prior["bytes"], prior["sha256"]) != (row["bytes"], row["sha256"]):
                raise ValueError("conflicting retained inventories")
            if prior is None or row.get("mode") == "120000":
                rows[row["path"]] = row
    return source, raw, report, rows


def copy_file(source, destination, expected=None):
    """Exclusive copy; never execute, follow links, preserve unsafe modes or overwrite."""
    fd = os.open(source, os.O_RDONLY | os.O_NOFOLLOW)
    try:
        before = os.fstat(fd)
        if (not stat.S_ISREG(before.st_mode) or before.st_nlink != 1 or
                before.st_size > 256 * 1024**2 or before.st_mode & 0o7022):
            raise ValueError("unsafe retained file")
        destination.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        with os.fdopen(os.dup(fd), "rb") as original, open(destination, "xb") as copied:
            os.chmod(destination, 0o700 if before.st_mode & 0o111 else 0o600)
            shutil.copyfileobj(original, copied, length=1024 * 1024)
            copied.flush()
            os.fsync(copied.fileno())
        after = os.fstat(fd)
        if (before.st_ino, before.st_size, before.st_mtime_ns) != (
                after.st_ino, after.st_size, after.st_mtime_ns):
            raise ValueError("retained file changed during staging")
        observed = file_digest(destination)
        if expected and observed != (expected["bytes"], expected["sha256"]):
            raise ValueError("copied bytes do not match retained inventory")
        if observed != file_digest(source):
            raise ValueError("source changed during staging")
    finally:
        os.close(fd)


def proposed_public_files(inputs):
    """Identify eligible files for review; do not grant approval or a builder pin."""
    proposed = {}
    for folder, dirs, files in os.walk(inputs, followlinks=False):
        # inventory() below independently checks directory modes and all links.
        for name in files:
            if not (name.lower() == ".npmrc" or name.lower().startswith(".env") or
                    name.lower().endswith(".pem")):
                continue
            p = Path(folder) / name
            data = regular_bytes(p, 1024**2)
            if not reviewed_public_file(name.lower(), data):
                raise ValueError("private or unsupported public-source candidate")
            proposed[p.relative_to(inputs).as_posix()] = digest(data)
    return proposed


def stage(*, retained, output, commit):
    if platform.system() != "Darwin" or platform.machine() != "arm64" or os.getuid() == 0:
        raise ValueError("non-root native Apple Silicon staging host required")
    if not re.fullmatch(r"[a-f0-9]{40}", commit):
        raise ValueError("exact retained source commit required")
    retained = directory(retained)
    if retained.stat().st_uid != os.getuid():
        raise ValueError("retained build is not operator-owned")
    source, raw, build, rows = retained_records(retained, commit)
    output = output_parent(output, retained)
    size = sum(row["bytes"] for row in rows.values())
    if size > 8 * 1024**3 or shutil.disk_usage(output.parent).free < size * 2 + 256 * 1024**2:
        raise ValueError("insufficient private staging capacity")
    # Reserve only a new destination after verifying the source records/bytes.
    output.mkdir(mode=0o700)
    runtime = output / "hub-runtime"
    runtime.mkdir(mode=0o700)
    for relative, row in sorted(rows.items()):
        if row.get("mode") == "120000":
            continue
        original = file_below(source, relative)
        copy_file(original, runtime / relative, row)
    for relative, row in sorted(rows.items()):
        if row.get("mode") != "120000":
            continue
        # Literal allowlisted aliases only; canonical targets were copied first.
        target = runtime / relative
        target.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        target.symlink_to(verify_alias(source, relative))
    records = output / "build-records"
    records.mkdir(mode=0o700)
    for name in RECORDS:
        target = records / name
        with open(target, "xb") as f:
            os.chmod(target, 0o600)
            f.write(raw[name])
    shell = output / "shell"
    shell.mkdir(mode=0o700)
    for name in (*SHELL_FILES, "package.json", "electron-builder.json"):
        original = file_below(runtime, "scripts/offline/macos-app/" + name)
        copy_file(original, shell / name)
    prefix = "scripts/offline/macos-app/assets/"
    for relative, row in sorted(rows.items()):
        if relative.startswith(prefix):
            if row.get("mode") == "120000":
                raise ValueError("shell asset aliases are not admitted")
            copy_file(file_below(runtime, relative),
                      shell / "assets" / relative[len(prefix):], row)
    validate_inputs(output, commit)
    # Preserve exact original evidence and recheck it after all copying.
    _, after, _, _ = retained_records(retained, commit)
    if after != raw:
        raise ValueError("retained records changed during staging")
    public = proposed_public_files(output)
    observed = inventory(output, public)
    proposal = {
        "schema": "gp.mac-hub.staging-review-proposal.v1",
        "approval": "NOT_GRANTED",
        "warning": "NOT a builder input inventory or independent build attestation",
        "proposedPublicSourceFiles": public,
        "proposedInventory": observed,
    }
    proposal_file = output.parent / "staged-input-review-proposal.json"
    write_json(proposal_file, proposal)
    receipt = {
        "schema": "gp.mac-hub.app-staging.v1", "status": "STAGED_FOR_REVIEW_NOT_APPROVED",
        "sourceCommit": commit, "retainedBuildFolder": retained.name,
        "retainedBuildReceiptSha256": digest(raw[RECORDS[0]]),
        "artifactInventorySha256": digest(raw[RECORDS[1]]),
        "postbuildSourceInventorySha256": digest(raw[RECORDS[2]]),
        "copiedInventoriedFileCount": len(rows), "artifactCount": build["artifactCount"],
        "proposedPublicFileCount": len(public),
        "reviewProposalSha256": file_digest(proposal_file)[1],
        "runtimeDependencyClosure": "NOT_REVIEWED_SOURCE_AND_INVENTORIED_BUILD_FILES_ONLY",
        "toolchainStaged": False, "inputApproval": "NOT_GRANTED",
        "buildPerformed": False, "signingPerformed": False, "appExecuted": False,
        "servicesChanged": False, "keychainAccessed": False, "releaseReady": False,
        "installed": False, "published": False,
        "writeScope": "NEW_PRIVATE_STAGE_ONLY",
    }
    write_json(output.parent / "staging-receipt.json", receipt)
    return receipt

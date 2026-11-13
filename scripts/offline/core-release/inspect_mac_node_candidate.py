"""Read one exact candidate and receipt; never load or execute native code."""
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import stat
import struct
import time

NODE = Path("/opt/homebrew/Cellar/node@22/22.23.1/bin/node")
RECEIPT = NODE.parent.parent / "INSTALL_RECEIPT.json"
MAX_BINARY = 256 * 1024**2
MAX_COMMANDS = 4 * 1024**2


class Refusal(Exception):
    pass


def identity(st):
    return tuple(getattr(st, key) for key in (
        "st_dev", "st_ino", "st_size", "st_mtime_ns", "st_ctime_ns",
        "st_mode", "st_uid", "st_gid", "st_nlink"))


def ancestry(path, uid):
    rows, identities = [], {}
    for entry in reversed((path, *path.parents)):
        st = entry.lstat()
        identities[entry] = identity(st)
        leaf = entry == path
        if stat.S_ISLNK(st.st_mode) or not (
                stat.S_ISREG(st.st_mode) if leaf else stat.S_ISDIR(st.st_mode)):
            raise Refusal("NONREGULAR_OR_LINKED_INPUT")
        if st.st_uid not in (0, uid) or st.st_mode & 0o002:
            raise Refusal("UNACCEPTABLE_OWNER_OR_WORLD_WRITABLE_INPUT")
        # Diagnostic-only exception for the exact already-observed ancestor.
        # This does not change the parser selector or approve these bytes.
        if st.st_mode & 0o020 and entry != Path("/opt/homebrew/Cellar"):
            raise Refusal("UNEXPECTED_GROUP_WRITABLE_INPUT")
        rows.append({"path": str(entry), "mode": format(stat.S_IMODE(st.st_mode), "04o"),
                     "ownerClass": "root" if st.st_uid == 0 else "operator",
                     "groupOrWorldWritable": bool(st.st_mode & 0o022)})
    return rows, identities


def read_exact_candidate(path, limit, uid, deadline):
    if path not in (NODE, RECEIPT):
        raise Refusal("OUTSIDE_EXACT_SCOPE")
    rows, observed = ancestry(path, uid)
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    try:
        before = os.fstat(fd)
        if (identity(before) != observed[path] or before.st_nlink != 1 or
                not stat.S_ISREG(before.st_mode) or not 0 < before.st_size <= limit):
            raise Refusal("CHANGED_HARDLINKED_EMPTY_OR_OVERSIZED_INPUT")
        sha, total, captured = hashlib.sha256(), 0, bytearray()
        capture_limit = MAX_COMMANDS + 32 if path == NODE else limit
        while True:
            if time.monotonic() > deadline:
                raise Refusal("READ_DEADLINE")
            block = os.read(fd, min(1024**2, limit + 1 - total))
            if not block:
                break
            total += len(block)
            if total > limit:
                raise Refusal("INPUT_GREW_OVER_LIMIT")
            sha.update(block)
            captured.extend(block[:max(0, capture_limit - len(captured))])
        if total != before.st_size or identity(before) != identity(os.fstat(fd)):
            raise Refusal("INPUT_CHANGED_DURING_READ")
        for entry, expected in observed.items():
            if identity(entry.lstat()) != expected:
                raise Refusal("INPUT_PATH_CHANGED_DURING_READ")
        return bytes(captured), {"sha256": sha.hexdigest(), "bytesRead": total,
                                "singleLinkObserved": True, "ancestry": rows}, observed
    finally:
        os.close(fd)


def safe_reference(raw):
    try:
        text = raw.decode("ascii")
    except UnicodeError:
        return "WITHHELD_NONSTANDARD_REFERENCE"
    if (len(text) > 512 or not re.fullmatch(r"[A-Za-z0-9_./+@-]+", text) or
            ".." in text.split("/") or not text.startswith((
                "/opt/homebrew/", "/usr/lib/", "/System/Library/",
                "@rpath/", "@loader_path/", "@executable_path/"))):
        return "WITHHELD_NONSTANDARD_REFERENCE"
    return text


def macho(data, file_size):
    if len(data) < 32:
        raise Refusal("SHORT_MACH_O_HEADER")
    magic, cpu, _, _, count, size, _, _ = struct.unpack("<8I", data[:32])
    if (magic, cpu) != (0xFEEDFACF, 0x0100000C):
        return {"headerKind": "NOT_THIN_ARM64_MACH_O", "loadCommandsParsed": False}
    if count > 4096 or size > MAX_COMMANDS or 32 + size > min(len(data), file_size):
        raise Refusal("MACH_O_COMMAND_BOUND")
    offset, end, libraries, rpaths, signatures = 32, 32 + size, [], [], 0
    dylibs = {0xC, 0x18, 0x80000018, 0x1F, 0x8000001F, 0x20, 0x23, 0x80000023}
    for _ in range(count):
        if offset + 8 > end:
            raise Refusal("MALFORMED_LOAD_COMMAND")
        command, length = struct.unpack_from("<II", data, offset)
        if length < 8 or length % 8 or offset + length > end:
            raise Refusal("MALFORMED_LOAD_COMMAND")
        if command in dylibs or command == 0x8000001C:
            minimum = 12 if command == 0x8000001C else 24
            if length < minimum:
                raise Refusal("MALFORMED_LOAD_COMMAND")
            start = struct.unpack_from("<I", data, offset + 8)[0]
            if not minimum <= start < length:
                raise Refusal("MALFORMED_LOAD_STRING")
            value = data[offset + start:offset + length]
            if b"\0" not in value:
                raise Refusal("UNTERMINATED_LOAD_STRING")
            label = safe_reference(value.split(b"\0", 1)[0])
            (rpaths if command == 0x8000001C else libraries).append(label)
        if command == 0x1D:
            if length < 16:
                raise Refusal("MALFORMED_SIGNATURE_COMMAND")
            start, span = struct.unpack_from("<II", data, offset + 8)
            if start + span > file_size:
                raise Refusal("SIGNATURE_RANGE_OUTSIDE_FILE")
            signatures += 1
        offset += length
    if offset != end:
        raise Refusal("LOAD_COMMAND_SIZE_MISMATCH")
    return {"headerKind": "THIN_ARM64_MACH_O", "loadCommandsParsed": True,
            "declaredLibraryReferences": libraries, "declaredRpaths": rpaths,
            "codeSignatureCommandCount": signatures,
            "signatureVerified": False, "libraryTargetsRead": False}


def error_code(error):
    if isinstance(error, Refusal):
        return str(error)
    if isinstance(error, OSError):
        return {2: "MISSING_COMPONENT", 13: "ACCESS_DENIED",
                1: "OPERATION_NOT_PERMITTED", 40: "LINK_REFUSED"}.get(
                    error.errno, "FILESYSTEM_OBSERVATION_FAILED")
    return "OBSERVATION_FAILED"


def inspect():
    result = {
        "schema": "gp.mac-hub.node-candidate-byte-inspection.v1",
        "status": "STOPPED_NODE_CANDIDATE_INSPECTION", "phase": "HOST",
        "candidate": str(NODE), "candidateApproved": False,
        "nodeExecuted": False, "parserExecuted": False, "runtimeCopied": False,
        "dependenciesInstalled": False, "permissionsChanged": False,
        "linksChanged": False, "retainedBuildRead": False, "appStageRead": False,
        "keychainAccessed": False, "signingPerformed": False,
        "networkRequested": False, "servicesChanged": False, "releaseReady": False,
        "writeScope": "NO_APPLICATION_FILES_WRITTEN",
        "limitations": [
            "Cellar group-write is observed, not repaired or accepted by the parser selector",
            "hashes and local installation receipts are not publisher signatures",
            "path label is not actual runtime version or retained-build provenance",
            "declared library references are not resolved or dependency closure",
            "no signature verification, startup, ACL or hostile-filesystem attestation",
            "trusted idle host assumed; ordinary OS bookkeeping is not zero-write proof",
        ],
    }
    try:
        if platform.system() != "Darwin" or platform.machine() != "arm64" or os.getuid() == 0:
            raise Refusal("NON_ROOT_APPLE_SILICON_HOST_REQUIRED")
        deadline = time.monotonic() + 30
        result["phase"] = "EXACT_BINARY_BYTES"
        data, result["binary"], binary_identities = read_exact_candidate(
            NODE, MAX_BINARY, os.getuid(), deadline)
        result["phase"] = "MACH_O_DECLARATIONS"
        result["machO"] = macho(data, result["binary"]["bytesRead"])
        result["phase"] = "EXACT_LOCAL_INSTALL_RECEIPT"
        try:
            raw, receipt, _ = read_exact_candidate(RECEIPT, 1024**2, os.getuid(), deadline)
            result["localInstallReceipt"] = receipt
            value = json.loads(raw)
            if not isinstance(value, dict):
                raise Refusal("RECEIPT_NOT_OBJECT")
            receipt["booleanFacts"] = {key: value[key] for key in (
                "poured_from_bottle", "built_as_bottle") if type(value.get(key)) is bool}
            receipt["publisherVerified"] = False
        except Exception as error:
            result["localInstallReceiptObservation"] = error_code(error)
        result["phase"] = "FINAL_BINARY_PATH_RECHECK"
        # Re-read metadata only after the separate receipt observation.
        _, final_identities = ancestry(NODE, os.getuid())
        if final_identities != binary_identities:
            raise Refusal("BINARY_ANCESTRY_CHANGED")
        result["status"] = "CANDIDATE_BYTES_OBSERVED_NOT_QUALIFIED"
        result["phase"] = "OBSERVATION_FINISHED"
    except Exception as error:
        result["reason"] = error_code(error)
    return result

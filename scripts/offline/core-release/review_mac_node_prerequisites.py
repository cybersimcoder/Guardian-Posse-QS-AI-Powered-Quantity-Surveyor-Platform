"""Metadata and eight-byte header observations only; no executable is launched."""
from collections import deque
import errno
import os
from pathlib import Path
import platform
import re
import stat
import struct

CANDIDATES = ("/opt/homebrew/bin/node", "/usr/local/bin/node")
PREFIXES = ("/opt/homebrew", "/usr/local")


class Refusal(Exception):
    def __init__(self, code):
        self.code = code


def allowed(path):
    return str(path) in ("/", "/opt", "/usr") or any(
        str(path) == prefix or str(path).startswith(prefix + "/") for prefix in PREFIXES)


def display(path):
    value = str(path)
    if allowed(path) and len(value) <= 512 and re.fullmatch(r"[A-Za-z0-9_./+@-]+", value):
        return value
    return "WITHHELD_NONSTANDARD_OR_OUTSIDE_LOCATION"


def metadata(st, uid):
    return {
        "type": "symlink" if stat.S_ISLNK(st.st_mode) else
                "file" if stat.S_ISREG(st.st_mode) else
                "directory" if stat.S_ISDIR(st.st_mode) else "other",
        "ownerClass": "root" if st.st_uid == 0 else "operator" if st.st_uid == uid else "other",
        "mode": format(stat.S_IMODE(st.st_mode), "04o"),
        "groupOrWorldWritable": bool(st.st_mode & 0o022),
        "linkCount": st.st_nlink,
    }


def resolve_bounded(candidate, links):
    """Read metadata only within the two prefixes/ancestors; never enumerate."""
    pending, resolved, visits = deque(Path(candidate).parts[1:]), Path("/"), 0
    while pending:
        visits += 1
        if visits > 160:
            raise Refusal("PATH_COMPONENT_BOUND")
        part = pending.popleft()
        if part in ("", "."):
            continue
        if part == "..":
            resolved = resolved.parent
            continue
        current = resolved / part
        if not allowed(current) or display(current).startswith("WITHHELD"):
            raise Refusal("OUTSIDE_OR_NONSTANDARD_PATH_NOT_INSPECTED")
        st = current.lstat()
        if stat.S_ISLNK(st.st_mode):
            if len(links) >= 16:
                raise Refusal("SYMLINK_BOUND")
            target = Path(os.readlink(current))
            combined = target if target.is_absolute() else current.parent / target
            links.append({"at": display(current), "target": display(combined)})
            if len(str(target)) > 1024:
                raise Refusal("SYMLINK_TEXT_BOUND")
            pending.extendleft(reversed(target.parts[1:] if target.is_absolute() else target.parts))
            if target.is_absolute():
                resolved = Path("/")
        else:
            resolved = current
    if not any(str(resolved).startswith(prefix + "/") for prefix in PREFIXES):
        raise Refusal("OUTSIDE_SUPPORTED_NODE_TARGET")
    return resolved


def header_kind(header):
    if len(header) != 8:
        return "SHORT_HEADER"
    if struct.unpack("<II", header) == (0xFEEDFACF, 0x0100000C):
        return "THIN_ARM64_MACH_O"
    if struct.unpack("<II", header) == (0xFEEDFACF, 0x01000007):
        return "THIN_X86_64_MACH_O"
    if header[:4] in (b"\xca\xfe\xba\xbe", b"\xbe\xba\xfe\xca",
                      b"\xca\xfe\xba\xbf", b"\xbf\xba\xfe\xca"):
        return "FAT_OR_UNIVERSAL_MACH_O"
    return "OTHER_NOT_REPORTED"


def error_code(error):
    if isinstance(error, Refusal):
        return error.code
    if isinstance(error, OSError):
        return {
            errno.ENOENT: "MISSING_COMPONENT_OR_DANGLING_LINK",
            errno.EACCES: "ACCESS_DENIED", errno.EPERM: "OPERATION_NOT_PERMITTED",
            errno.ELOOP: "SYMLINK_LOOP", errno.ENOTDIR: "NON_DIRECTORY_COMPONENT",
        }.get(error.errno, "FILESYSTEM_OBSERVATION_FAILED")
    return "OBSERVATION_FAILED"


def observe(candidate, uid):
    result = {"location": candidate, "links": [], "phase": "CANDIDATE_METADATA",
              "targetPresent": None, "headerBytesRead": 0,
              "metadataAndHeaderCompatibleWithSelector": None}
    try:
        result["entry"] = metadata(Path(candidate).lstat(), uid)
        result["phase"] = "RESOLVE_KNOWN_LOCATION"
        node = resolve_bounded(candidate, result["links"])
        result["resolvedTarget"] = display(node)
        st = node.lstat()
        result["targetPresent"] = True
        result["target"] = metadata(st, uid)
        result["phase"] = "RESOLVED_ANCESTOR_METADATA"
        ancestors, unsafe = [], False
        for path in (node, *node.parents):
            info = path.lstat()
            row = {"path": display(path), **metadata(info, uid)}
            ancestors.append(row)
            if (stat.S_ISLNK(info.st_mode) or info.st_uid not in (0, uid) or
                    info.st_mode & 0o022):
                unsafe = True
        result["ancestors"] = ancestors
        if unsafe:
            raise Refusal("OWNER_MODE_OR_CHANGED_PATH_REJECTED")
        if not stat.S_ISREG(st.st_mode) or not os.access(node, os.X_OK):
            raise Refusal("NOT_A_REGULAR_EXECUTABLE")
        result["phase"] = "EIGHT_BYTE_HEADER"
        fd = os.open(node, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
        try:
            before = os.fstat(fd)
            if not stat.S_ISREG(before.st_mode) or (before.st_dev, before.st_ino) != (st.st_dev, st.st_ino):
                raise Refusal("EXECUTABLE_CHANGED_BEFORE_HEADER_READ")
            header = os.read(fd, 8)
            result["headerBytesRead"] = len(header)
            after = os.fstat(fd)
            fields = ("st_dev", "st_ino", "st_size", "st_mtime_ns", "st_mode", "st_uid", "st_nlink")
            if any(getattr(before, key) != getattr(after, key) for key in fields):
                raise Refusal("EXECUTABLE_CHANGED_DURING_HEADER_READ")
        finally:
            os.close(fd)
        result["headerKind"] = header_kind(header)
        result["metadataAndHeaderCompatibleWithSelector"] = result["headerKind"] == "THIN_ARM64_MACH_O"
        result["singleLinkRequirementForLaterHash"] = st.st_nlink == 1
        result["reason"] = "METADATA_AND_HEADER_MATCH" if result["metadataAndHeaderCompatibleWithSelector"] else \
                           "THIN_ARM64_HEADER_REQUIRED_BY_PRIOR_SELECTOR"
        result["phase"] = "OBSERVATION_FINISHED"
    except Exception as error:
        result["reason"] = error_code(error)
        if isinstance(error, OSError) and error.errno in (errno.ENOENT, errno.ENOTDIR):
            result["targetPresent"] = False
        if isinstance(error, Refusal) and error.code in (
                "OWNER_MODE_OR_CHANGED_PATH_REJECTED", "NOT_A_REGULAR_EXECUTABLE"):
            result["metadataAndHeaderCompatibleWithSelector"] = False
    return result


def inspect():
    if (platform.system() != "Darwin" or platform.machine() != "arm64" or
            os.getuid() == 0):
        raise Refusal("NON_ROOT_APPLE_SILICON_HOST_REQUIRED")
    rows = [observe(candidate, os.getuid()) for candidate in CANDIDATES]
    selected, selection = None, "NEITHER_STANDARD_TARGET_PRESENT"
    for row in rows:
        if row["targetPresent"] is None:
            selection = "UNKNOWN_FIRST_LOCATION_OBSERVATION_INCOMPLETE"
            break
        if row["targetPresent"]:
            selected, selection = row, "FIRST_PRESENT_TARGET"
            break
    return {
        "schema": "gp.mac-hub.node-prerequisite-observation.v1",
        "status": "NODE_PREREQUISITES_OBSERVED_NOT_EXECUTED",
        "context": "FOLLOW_UP_TO_Z5LE81_AST_REFUSAL_NO_RETAINED_RECHECK",
        "locations": rows, "selectorPrediction": selection,
        "firstPresentLocation": selected["location"] if selected else None,
        "selectedMetadataAndHeaderCompatible": selected["metadataAndHeaderCompatibleWithSelector"] if selected else None,
        "selectedSingleLinkRequirementForLaterHash": selected.get("singleLinkRequirementForLaterHash") if selected else None,
        "limitations": [
            "current bounded metadata only; original failure phase remains unknown",
            "out-of-prefix/nonstandard paths and excessive link chains are not followed",
            "does not check Node version, startup, dynamic libraries, parser behavior or process results",
            "no retained-code, full-executable hash, signature, ACL, runtime closure or release requalification",
        ],
        "nodeExecuted": False, "parserExecuted": False, "applicationCodeExecuted": False,
        "retainedBuildRead": False, "appStageRead": False, "fullExecutableRead": False,
        "directoriesEnumerated": False, "dependenciesInstalled": False, "dependenciesCopied": False,
        "keychainAccessed": False, "signingPerformed": False, "networkRequested": False,
        "servicesChanged": False, "writeScope": "NO_APPLICATION_FILES_WRITTEN",
        "originalFailureExplained": False, "releaseReady": False,
    }

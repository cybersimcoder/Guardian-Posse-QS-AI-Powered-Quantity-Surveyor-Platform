"""Bounded reads of the exact staged inputs and public OS metadata; no writes."""
import hashlib
import os
from pathlib import Path
import plistlib
import re
import stat
import time

from inspect_mac_node_candidate import identity

MAX_PREFIX = 4 * 1024**2 + 32
SYSTEM_VERSION = Path("/System/Library/CoreServices/SystemVersion.plist")
SYSTEM_VERSION_OWNER = 0


class Refusal(Exception):
    pass


def require(value, reason):
    if not value:
        raise Refusal(reason)


def deadline_check(deadline):
    require(time.monotonic() <= deadline, "READ_ONLY_REVIEW_DEADLINE")


def metadata(path, leaf_uid, leaf_mode, limit, ancestor_uids, stage=None):
    observed = {}
    for item in reversed((path, *path.parents)):
        info = item.lstat()
        if item == path:
            require(stat.S_ISREG(info.st_mode) and info.st_uid == leaf_uid
                    and info.st_nlink == 1 and 0 < info.st_size <= limit,
                    "UNSAFE_READ_ONLY_INPUT")
            if leaf_mode is not None:
                require(stat.S_IMODE(info.st_mode) == leaf_mode, "UNSAFE_INPUT_MODE")
            else:
                require(not info.st_mode & 0o022, "WRITABLE_SYSTEM_METADATA")
        else:
            require(stat.S_ISDIR(info.st_mode) and info.st_uid in ancestor_uids
                    and not info.st_mode & 0o022, "UNSAFE_READ_ONLY_ANCESTRY")
            if item == stage:
                require(info.st_uid == leaf_uid and stat.S_IMODE(info.st_mode) == 0o700,
                        "UNSAFE_EXISTING_STAGE")
        observed[item] = identity(info)
    return observed


def read_regular(path, *, uid, mode, limit, owners, deadline, pin=None,
                 expected_size=None, capture_limit=MAX_PREFIX, stage=None):
    deadline_check(deadline)
    before = metadata(path, uid, mode, limit, owners, stage)
    if expected_size is not None:
        require(before[path][2] == expected_size, "READ_ONLY_INPUT_SIZE_MISMATCH")
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    digest, count, captured = hashlib.sha256(), 0, bytearray()
    with os.fdopen(fd, "rb") as stream:
        require(identity(os.fstat(stream.fileno())) == before[path], "INPUT_CHANGED_BEFORE_READ")
        while True:
            deadline_check(deadline)
            block = stream.read(min(64 * 1024, limit + 1 - count))
            if not block:
                break
            count += len(block)
            require(count <= limit, "READ_ONLY_INPUT_SIZE_BOUND")
            digest.update(block)
            captured.extend(block[:max(0, capture_limit - len(captured))])
        require(identity(os.fstat(stream.fileno())) == before[path], "INPUT_CHANGED_DURING_READ")
    require(metadata(path, uid, mode, limit, owners, stage) == before, "INPUT_ANCESTRY_CHANGED")
    require(count == before[path][2], "READ_ONLY_INPUT_SIZE_MISMATCH")
    observed_hash = digest.hexdigest()
    if pin is not None:
        require(observed_hash == pin, "READ_ONLY_INPUT_HASH_MISMATCH")
    return bytes(captured), {"size": count, "sha256": observed_hash}, before


def version_tuple(value):
    require(isinstance(value, str) and re.fullmatch(r"[1-9][0-9]{0,2}(?:\.[0-9]{1,3}){0,2}", value),
            "UNSUPPORTED_HOST_OS_VERSION")
    parts = tuple(int(part) for part in value.split("."))
    return parts + (0,) * (3 - len(parts))


def read_system_version(deadline):
    data, details, observed = read_regular(
        SYSTEM_VERSION, uid=SYSTEM_VERSION_OWNER, mode=None, limit=64 * 1024,
        owners={0, SYSTEM_VERSION_OWNER}, deadline=deadline, capture_limit=64 * 1024)
    try:
        value = plistlib.loads(data)
    except Exception:
        raise Refusal("INVALID_HOST_OS_METADATA") from None
    require(isinstance(value, dict), "INVALID_HOST_OS_METADATA")
    version = version_tuple(value.get("ProductVersion"))
    return {"productVersion": list(version), "metadataSha256": details["sha256"]}, observed

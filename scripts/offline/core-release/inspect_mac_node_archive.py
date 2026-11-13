"""Inspect one pinned gzip/tar in memory; never extract files or execute tools."""
import gzip
import hashlib
import io
import os
from pathlib import Path, PurePosixPath
import platform
import posixpath
import re
import stat
import struct
import sys
import tarfile
import time

from inspect_mac_node_candidate import identity, macho

DIRECTORY = "GuardianPosse-Node-archive-review.tz37oji3"
ROOT = "node-v22.23.5-darwin-arm64"
FILENAME = ROOT + ".tar.gz"
EXPECTED_SIZE = 50004868
EXPECTED = "e7131995759b61a0170b646010d2ad35a5d37b4cb0d471f3e8317eac6f742f3d"
MAX_EXPANDED = 512 * 1024**2
MAX_MEMBER = 256 * 1024**2
MAX_HEADERS = 30000
MAX_METADATA = 64 * 1024


class Refusal(Exception):
    pass


def check_deadline(deadline):
    if time.monotonic() > deadline:
        raise Refusal("ARCHIVE_INSPECTION_DEADLINE")


class LimitedReader:
    def __init__(self, source, deadline):
        self.source, self.deadline, self.count = source, deadline, 0

    def read(self, size=-1):
        check_deadline(self.deadline)
        if not 0 <= size <= 64 * 1024:
            raise Refusal("DECOMPRESSION_READ_BOUND")
        data = self.source.read(size)
        self.count += len(data)
        if self.count > MAX_EXPANDED:
            raise Refusal("DECOMPRESSED_SIZE_BOUND")
        return data


def read_exact(source, size):
    data = bytearray()
    while len(data) < size:
        block = source.read(min(64 * 1024, size - len(data)))
        if not block:
            raise Refusal("TRUNCATED_TAR_STREAM")
        data.extend(block)
    return bytes(data)


def pax_values(data):
    values, offset = {}, 0
    allowed = {"path", "linkpath", "size", "uid", "gid", "uname", "gname",
               "mtime", "atime", "ctime", "charset", "comment"}
    while offset < len(data):
        space = data.find(b" ", offset, min(offset + 12, len(data)))
        if space < 0 or not data[offset:space].isdigit():
            raise Refusal("MALFORMED_PAX_LENGTH")
        length = int(data[offset:space])
        if length < 5 or offset + length > len(data):
            raise Refusal("MALFORMED_PAX_LENGTH")
        record = data[space + 1:offset + length]
        if not record.endswith(b"\n") or b"=" not in record:
            raise Refusal("MALFORMED_PAX_RECORD")
        key, value = record[:-1].split(b"=", 1)
        key, value = key.decode("ascii"), value.decode("ascii")
        if "sparse" in key.lower():
            raise Refusal("SPARSE_ARCHIVE_ENTRY_REFUSED")
        if key not in allowed or key in values:
            raise Refusal("UNSUPPORTED_OR_DUPLICATE_PAX_KEY")
        values[key] = value
        offset += length
    return values


class MemberReader:
    def __init__(self, source, size):
        self.source, self.remaining = source, size

    def read(self, size):
        if not 0 <= size <= 64 * 1024:
            raise Refusal("MEMBER_READ_BOUND")
        amount = min(size, self.remaining)
        value = read_exact(self.source, amount)
        self.remaining -= len(value)
        return value


def explicit_members(source, counters):
    """Own each physical header read; never delegate iteration to TarFile."""
    global_pax, pending = {}, {}
    while True:
        header = read_exact(source, 512)
        if not any(header):
            if pending:
                raise Refusal("DANGLING_EXTENDED_METADATA")
            if any(read_exact(source, 512)):
                raise Refusal("NONZERO_DATA_AFTER_TAR_END")
            while True:
                tail = source.read(64 * 1024)
                if not tail:
                    return
                if any(tail):
                    raise Refusal("NONZERO_DATA_AFTER_TAR_END")
        counters["headers"] += 1
        if counters["headers"] > MAX_HEADERS:
            raise Refusal("TAR_HEADER_COUNT_BOUND")
        kind = header[156:157]
        metadata = kind in (b"x", b"g", b"L", b"K")
        if kind not in (b"\0", b"0", b"1", b"2", b"5", b"x", b"g", b"L", b"K"):
            raise Refusal("UNSUPPORTED_TAR_ENTRY_TYPE")
        # Fixed 512-byte decoding only: no stdlib callback or extended-body processing.
        member = tarfile.TarInfo.frombuf(header, "ascii", "strict")
        limit = MAX_METADATA if metadata else MAX_MEMBER
        if not 0 <= member.size <= limit:
            raise Refusal("TAR_MEMBER_OR_METADATA_SIZE_BOUND")
        if metadata:
            counters["metadata"] += 1
            data = read_exact(source, member.size)
            read_exact(source, (-member.size) % 512)
            if kind in (b"x", b"g"):
                values = pax_values(data)
                if kind == b"g":
                    # Global path/size overrides are not needed for this scoped vendor archive.
                    if {"path", "linkpath", "size"} & set(values):
                        raise Refusal("GLOBAL_STRUCTURAL_PAX_OVERRIDE_REFUSED")
                    global_pax.update(values)
                else:
                    if set(values) & set(pending):
                        raise Refusal("CONFLICTING_EXTENDED_METADATA")
                    pending.update(values)
            else:
                if not data.endswith(b"\0") or b"\0" in data[:-1]:
                    raise Refusal("MALFORMED_GNU_LONG_STRING")
                key = "path" if kind == b"L" else "linkpath"
                if key in pending:
                    raise Refusal("CONFLICTING_EXTENDED_METADATA")
                pending[key] = data[:-1].decode("ascii")
            continue
        overrides = dict(global_pax)
        overrides.update(pending)
        pending.clear()
        if "path" in overrides:
            member.name = overrides["path"]
        if "linkpath" in overrides:
            member.linkname = overrides["linkpath"]
        if "size" in overrides:
            value = overrides["size"]
            if not value.isascii() or not value.isdigit() or len(value) > 12:
                raise Refusal("MALFORMED_PAX_SIZE")
            member.size = int(value)
        member.pax_headers = overrides
        if not 0 <= member.size <= MAX_MEMBER:
            raise Refusal("TAR_MEMBER_OR_METADATA_SIZE_BOUND")
        counters["ordinary"] += 1
        body = MemberReader(source, member.size)
        yield member, body
        while body.remaining:
            body.read(64 * 1024)
        read_exact(source, (-member.size) % 512)


def validate_counters(counters, entry_count):
    if (entry_count <= 0 or counters["ordinary"] != entry_count or
            counters["headers"] != entry_count + counters["metadata"] or
            not entry_count <= counters["headers"] <= MAX_HEADERS):
        raise Refusal("HEADER_GUARD_COUNTER_INCONSISTENCY")


def member_path(raw):
    if raw.startswith("./"):
        raw = raw[2:]
    raw = raw.rstrip("/")
    if (not raw or len(raw) > 512 or raw.startswith("/") or
            not re.fullmatch(r"[A-Za-z0-9_./+@-]+", raw) or
            any(part in ("", ".", "..") for part in raw.split("/"))):
        raise Refusal("UNSAFE_OR_NONSTANDARD_ARCHIVE_PATH")
    if raw != ROOT and not raw.startswith(ROOT + "/"):
        raise Refusal("ARCHIVE_PATH_OUTSIDE_VERSION_ROOT")
    return raw


def link_target(member, target):
    if (not target or len(target) > 512 or target.startswith("/") or
            not re.fullmatch(r"[A-Za-z0-9_./+@-]+", target)):
        raise Refusal("UNSAFE_OR_NONSTANDARD_LINK_TARGET")
    combined = target if member.islnk() else posixpath.join(posixpath.dirname(member.name), target)
    normalized = posixpath.normpath(combined)
    if normalized != ROOT and not normalized.startswith(ROOT + "/"):
        raise Refusal("ARCHIVE_LINK_OUTSIDE_VERSION_ROOT")
    return normalized


def scan_tar(source, deadline, node_sink=None):
    limited = LimitedReader(source, deadline)
    counters = {"headers": 0, "metadata": 0, "ordinary": 0}
    paths, folded, counts, links, sample = {}, set(), {}, [], []
    node, declared_bytes = None, 0
    for member, stream in explicit_members(limited, counters):
        check_deadline(deadline)
        name = member_path(member.name)
        if name in paths or name.casefold() in folded:
            raise Refusal("DUPLICATE_OR_CASE_COLLIDING_ARCHIVE_PATH")
        if member.sparse is not None:
            raise Refusal("SPARSE_ARCHIVE_ENTRY_REFUSED")
        if member.mode & 0o7000:
            raise Refusal("PRIVILEGED_ARCHIVE_MODE")
        kind = ("file" if member.isreg() else "directory" if member.isdir()
                else "symlink" if member.issym() else "hardlink" if member.islnk() else None)
        if kind is None or (kind != "file" and member.size != 0):
            raise Refusal("UNSUPPORTED_ARCHIVE_ENTRY")
        if name == ROOT and kind != "directory":
            raise Refusal("VERSION_ROOT_NOT_DIRECTORY")
        paths[name] = kind
        folded.add(name.casefold())
        counts[kind] = counts.get(kind, 0) + 1
        declared_bytes += member.size
        if declared_bytes > MAX_EXPANDED:
            raise Refusal("DECLARED_EXPANDED_SIZE_BOUND")
        if len(sample) < 24:
            sample.append({"path": name, "kind": kind})
        if kind in ("symlink", "hardlink"):
            target = link_target(member, member.linkname)
            if len(links) < 16:
                links.append({"path": name, "kind": kind, "lexicalTarget": target})
        if name == ROOT + "/bin/node":
            if kind != "file" or member.size < 32:
                raise Refusal("NODE_MEMBER_NOT_REGULAR_EXECUTABLE_BYTES")
            sha, prefix, read_count = hashlib.sha256(), bytearray(), 0
            while True:
                check_deadline(deadline)
                block = stream.read(64 * 1024)
                if not block:
                    break
                read_count += len(block)
                sha.update(block)
                if node_sink is not None and node_sink.write(block) != len(block):
                    raise Refusal("SHORT_NODE_STAGE_WRITE")
                prefix.extend(block[:max(0, 4 * 1024**2 + 32 - len(prefix))])
            if read_count != member.size:
                raise Refusal("NODE_MEMBER_SIZE_MISMATCH")
            node = {"path": name, "size": read_count, "sha256": sha.hexdigest(),
                    "archiveMode": format(member.mode, "04o"),
                    "executeBitsPresent": bool(member.mode & 0o111),
                    "machO": macho(bytes(prefix), read_count)}
    for name in paths:
        for parent in PurePosixPath(name).parents:
            if str(parent) in paths and paths[str(parent)] != "directory":
                raise Refusal("ARCHIVE_PARENT_TYPE_CONFLICT")
    if node is None:
        raise Refusal("EXACT_NODE_MEMBER_MISSING")
    validate_counters(counters, len(paths))
    return {"entryCount": len(paths), "headerCount": counters["headers"],
            "ordinaryHeaderCount": counters["ordinary"],
            "metadataHeaderCount": counters["metadata"],
            "headerGuardImplementation": "EXPLICIT_512_BYTE_STREAM_LOOP",
            "headerCounterInvariantPassed": True,
            "typeCounts": counts, "declaredRegularBytes": declared_bytes,
            "decompressedBytesRead": limited.count, "pathSample": sample,
            "linkSample": links, "linkGraphResolved": False, "node": node,
            "completeStreamInspectedWithinBounds": True}


def guard_selftest():
    fixture = tarfile.TarInfo(ROOT + "/bin/node")
    fixture.mode, fixture.size = 0o755, 32
    raw = (fixture.tobuf(format=tarfile.USTAR_FORMAT) +
           struct.pack("<8I", 0xFEEDFACF, 0x0100000C, 0, 2, 0, 0, 0, 0) +
           b"\0" * 480 + b"\0" * 1024)
    observed = scan_tar(io.BytesIO(raw), time.monotonic() + 5)
    if (observed["entryCount"] != 1 or observed["headerCount"] != 1 or
            observed["metadataHeaderCount"] != 0 or
            observed["headerCounterInvariantPassed"] is not True):
        raise Refusal("HEADER_GUARD_SELFTEST_FAILED")


def archive_metadata(path, uid):
    observed = {}
    for entry in reversed((path, *path.parents)):
        info = entry.lstat()
        if (not (stat.S_ISREG(info.st_mode) if entry == path else stat.S_ISDIR(info.st_mode))
                or info.st_uid not in (0, uid) or info.st_mode & 0o022):
            raise Refusal("UNSAFE_OR_LINKED_ARCHIVE_ANCESTRY")
        observed[entry] = identity(info)
    leaf = path.lstat()
    if leaf.st_uid != uid or leaf.st_nlink != 1 or leaf.st_size != EXPECTED_SIZE:
        raise Refusal("ARCHIVE_OWNER_LINK_OR_SIZE_MISMATCH")
    return observed


def hash_stream(stream, deadline):
    sha, count = hashlib.sha256(), 0
    while True:
        check_deadline(deadline)
        data = stream.read(64 * 1024)
        if not data:
            break
        count += len(data)
        if count > EXPECTED_SIZE:
            raise Refusal("COMPRESSED_ARCHIVE_SIZE_BOUND")
        sha.update(data)
    if count != EXPECTED_SIZE or sha.hexdigest() != EXPECTED:
        raise Refusal("ARCHIVE_HASH_OR_SIZE_MISMATCH")
    return sha.hexdigest()


def inspect():
    result = {
        "schema": "gp.mac-hub.node-archive-inspection.v2",
        "status": "STOPPED_NODE_ARCHIVE_INSPECTION", "phase": "HOST",
        "pythonVersion": list(sys.version_info[:3]),
        "pythonImplementation": sys.implementation.name,
        "headerGuardSelfTestPassed": False,
        "archiveDirectory": "~/" + DIRECTORY, "archiveFile": FILENAME,
        "expectedArchiveSha256": EXPECTED, "nodeExecuted": False,
        "parserExecuted": False, "filesExtractedToDisk": False,
        "archiveDownloadedAgain": False, "networkRequested": False,
        "permissionsChanged": False, "dependenciesInstalled": False,
        "retainedBuildRead": False, "appStageRead": False,
        "keychainAccessed": False, "signingPerformed": False,
        "servicesChanged": False, "candidateApprovedForExecution": False,
        "extractionApproved": False, "releaseReady": False,
        "writeScope": "NO_APPLICATION_FILES_WRITTEN",
        "limitations": [
            "archive hash uses prior workspace-authenticated pin; no fresh Mac PGP verification",
            "signature-command presence is not Apple signature or notarization verification",
            "library declarations are not resolved targets or transitive dependency closure",
            "path and link observations are not extraction approval; link graph is not resolved",
            "actual runtime version, startup and parser behavior remain unknown",
            "trusted idle host assumed; no hostile-filesystem or zero-write OS attestation",
        ],
    }
    try:
        if platform.system() != "Darwin" or platform.machine() != "arm64" or os.getuid() == 0:
            raise Refusal("NON_ROOT_APPLE_SILICON_HOST_REQUIRED")
        result["phase"] = "IN_MEMORY_HEADER_GUARD_SELFTEST"
        guard_selftest()
        result["headerGuardSelfTestPassed"] = True
        path = Path.home() / DIRECTORY / FILENAME
        deadline = time.monotonic() + 180
        result["phase"] = "EXACT_ARCHIVE_METADATA"
        before = archive_metadata(path, os.getuid())
        fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
        with os.fdopen(fd, "rb") as stream:
            if identity(os.fstat(stream.fileno())) != before[path]:
                raise Refusal("ARCHIVE_CHANGED_BEFORE_READ")
            result["phase"] = "COMPRESSED_ARCHIVE_SHA256"
            result["observedArchiveSha256"] = hash_stream(stream, deadline)
            stream.seek(0)
            result["phase"] = "BOUNDED_IN_MEMORY_ARCHIVE_INSPECTION"
            with gzip.GzipFile(fileobj=stream, mode="rb") as decoded:
                result["archive"] = scan_tar(decoded, deadline)
            result["phase"] = "FINAL_ARCHIVE_RECHECK"
            stream.seek(0)
            hash_stream(stream, deadline)
            if identity(os.fstat(stream.fileno())) != before[path]:
                raise Refusal("ARCHIVE_CHANGED_DURING_READ")
        if archive_metadata(path, os.getuid()) != before:
            raise Refusal("ARCHIVE_ANCESTRY_CHANGED_DURING_READ")
        result["status"] = "ARCHIVE_INSPECTED_IN_MEMORY_NOT_EXECUTION_QUALIFIED"
        result["phase"] = "OBSERVATION_FINISHED"
    except Exception as error:
        if isinstance(error, Refusal):
            result["reason"] = str(error)
        elif isinstance(error, OSError):
            result["reason"] = {2: "MISSING_COMPONENT", 13: "ACCESS_DENIED"}.get(
                error.errno, "FILESYSTEM_OR_GZIP_READ_FAILED")
        else:
            result["reason"] = "ARCHIVE_FORMAT_OR_INSPECTION_FAILED"
    return result

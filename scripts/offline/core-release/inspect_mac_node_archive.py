"""Inspect one pinned gzip/tar in memory; never extract files or execute tools."""
import gzip
import hashlib
import os
from pathlib import Path, PurePosixPath
import platform
import posixpath
import re
import stat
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


def checked_info_class():
    class CheckedInfo(tarfile.TarInfo):
        headers = 0

        @classmethod
        def frombuf(cls, buf, encoding, errors):
            cls.headers += 1
            if cls.headers > MAX_HEADERS:
                raise Refusal("TAR_HEADER_COUNT_BOUND")
            value = super().frombuf(buf, encoding, errors)
            if value.type not in (b"\0", b"0", b"1", b"2", b"5", b"x", b"g", b"L", b"K"):
                raise Refusal("UNSUPPORTED_TAR_ENTRY_TYPE")
            limit = MAX_METADATA if value.type in (b"x", b"g", b"L", b"K") else MAX_MEMBER
            if not 0 <= value.size <= limit:
                raise Refusal("TAR_MEMBER_OR_METADATA_SIZE_BOUND")
            return value
    return CheckedInfo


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


def scan_tar(source, deadline):
    limited = LimitedReader(source, deadline)
    info_class = checked_info_class()
    paths, folded, counts, links, sample = {}, set(), {}, [], []
    node, declared_bytes = None, 0
    # Streaming iteration; metadata allocations are bounded before stdlib processing.
    with tarfile.open(fileobj=limited, mode="r|", tarinfo=info_class,
                      encoding="ascii", errors="strict") as archive:
        for member in archive:
            check_deadline(deadline)
            name = member_path(member.name)
            if name in paths or name.casefold() in folded:
                raise Refusal("DUPLICATE_OR_CASE_COLLIDING_ARCHIVE_PATH")
            if member.sparse is not None or any("sparse" in key.lower() for key in member.pax_headers):
                raise Refusal("SPARSE_ARCHIVE_ENTRY_REFUSED")
            if not 0 <= member.size <= MAX_MEMBER:
                raise Refusal("TAR_MEMBER_OR_METADATA_SIZE_BOUND")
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
                stream = archive.extractfile(member)  # Memory reader only, no filesystem extraction.
                sha, prefix, read_count = hashlib.sha256(), bytearray(), 0
                with stream:
                    while True:
                        check_deadline(deadline)
                        block = stream.read(64 * 1024)
                        if not block:
                            break
                        read_count += len(block)
                        if read_count > member.size:
                            raise Refusal("NODE_MEMBER_SIZE_MISMATCH")
                        sha.update(block)
                        prefix.extend(block[:max(0, 4 * 1024**2 + 32 - len(prefix))])
                if read_count != member.size:
                    raise Refusal("NODE_MEMBER_SIZE_MISMATCH")
                node = {"path": name, "size": read_count, "sha256": sha.hexdigest(),
                        "archiveMode": format(member.mode, "04o"),
                        "executeBitsPresent": bool(member.mode & 0o111),
                        "machO": macho(bytes(prefix), read_count)}
        # tarfile can stop at the first zero header, retaining buffered tail bytes.
        # Require the rest of this decompressed stream to be zero padding only.
        while True:
            padding = archive.fileobj.read(64 * 1024)
            if not padding:
                break
            if any(padding):
                raise Refusal("NONZERO_DATA_AFTER_TAR_END")
    for name in paths:
        for parent in PurePosixPath(name).parents:
            if str(parent) in paths and paths[str(parent)] != "directory":
                raise Refusal("ARCHIVE_PARENT_TYPE_CONFLICT")
    if node is None:
        raise Refusal("EXACT_NODE_MEMBER_MISSING")
    return {"entryCount": len(paths), "headerCount": info_class.headers,
            "typeCounts": counts, "declaredRegularBytes": declared_bytes,
            "decompressedBytesRead": limited.count, "pathSample": sample,
            "linkSample": links, "linkGraphResolved": False, "node": node,
            "completeStreamInspectedWithinBounds": True}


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
        "schema": "gp.mac-hub.node-archive-inspection.v1",
        "status": "STOPPED_NODE_ARCHIVE_INSPECTION", "phase": "HOST",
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

"""Acquire one pinned archive; do not extract, install, import or execute it."""
import hashlib
import json
import os
from pathlib import Path
import platform
import ssl
import stat
import tempfile
import time
import urllib.error
import urllib.request

ARCHIVE = "node-v22.23.5-darwin-arm64.tar.gz"
URL = "https://nodejs.org/dist/v22.23.5/" + ARCHIVE
EXPECTED = "e7131995759b61a0170b646010d2ad35a5d37b4cb0d471f3e8317eac6f742f3d"
SIGNER = "5BE8A3F6C8A5C01D106C0AD820B1A390B168D356"
SIGNED_MANIFEST = "fa48c3ebf4d3246b12090c0a5e0de342b65c7a035737d5fc7d24d6af8c60b884"
MAX_BYTES = 128 * 1024**2


class Refusal(Exception):
    pass


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        raise Refusal("REDIRECT_REFUSED")


def open_archive():
    # No inherited proxy credentials, cookies, netrc, key-log or custom Node state.
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    context.minimum_version = ssl.TLSVersion.TLSv1_2
    context.load_default_certs()
    opener = urllib.request.build_opener(
        urllib.request.ProxyHandler({}), NoRedirect(),
        urllib.request.HTTPSHandler(context=context))
    request = urllib.request.Request(URL, headers={
        "Accept-Encoding": "identity", "User-Agent": "GP-Node-Archive-Review/1"})
    return opener.open(request, timeout=20)


def check_home(home, uid):
    if not home.is_absolute() or ".." in home.parts:
        raise Refusal("UNSUPPORTED_HOME")
    for entry in (home, *home.parents):
        info = entry.lstat()
        if (not stat.S_ISDIR(info.st_mode) or info.st_uid not in (0, uid) or
                info.st_mode & 0o022):
            raise Refusal("UNSAFE_OR_LINKED_HOME_ANCESTRY")


def private_stage(home, uid):
    check_home(home, uid)
    stage = Path(tempfile.mkdtemp(prefix="GuardianPosse-Node-archive-review.", dir=home))
    info = stage.lstat()
    if info.st_uid != uid or stat.S_IMODE(info.st_mode) != 0o700:
        raise Refusal("NEW_STAGE_NOT_PRIVATE")
    return stage


def exclusive_json(path, value):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, "w", encoding="utf8") as stream:
        json.dump(value, stream, sort_keys=True, indent=2)
        stream.write("\n")
        stream.flush()
        os.fsync(stream.fileno())


def error_code(error):
    if isinstance(error, Refusal):
        return str(error)
    if isinstance(error, (TimeoutError,)):
        return "NETWORK_OR_READ_TIMEOUT"
    if isinstance(error, ssl.SSLError):
        return "TLS_VERIFICATION_OR_CONNECTION_FAILED"
    if isinstance(error, urllib.error.HTTPError):
        return "HTTP_REQUEST_FAILED"
    if isinstance(error, urllib.error.URLError):
        return "HTTPS_CONNECTION_FAILED"
    if isinstance(error, OSError):
        return "FILESYSTEM_OR_CONNECTION_FAILED"
    return "ACQUISITION_FAILED"


def download(stage, result, fetch=open_archive):
    partial = stage / (ARCHIVE + ".partial")
    deadline = time.monotonic() + 180
    digest, total = hashlib.sha256(), 0
    result["phase"] = "HTTPS_ARCHIVE_DOWNLOAD"
    result["networkRequested"] = True
    with fetch() as response:
        if response.geturl() != URL or response.status != 200:
            raise Refusal("UNEXPECTED_RESPONSE_OR_ORIGIN")
        if response.headers.get("Content-Encoding", "identity").lower() != "identity":
            raise Refusal("TRANSFER_ENCODING_REFUSED")
        size = response.headers.get("Content-Length", "")
        if not size.isascii() or not size.isdigit() or not 0 < int(size) <= MAX_BYTES:
            raise Refusal("MISSING_OR_OVERSIZED_CONTENT_LENGTH")
        expected_size = int(size)
        fd = os.open(partial, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
        result["partialArchiveCreated"] = True
        with os.fdopen(fd, "wb") as stream:
            while True:
                if time.monotonic() > deadline:
                    raise Refusal("DOWNLOAD_DEADLINE")
                chunk = response.read(min(256 * 1024, MAX_BYTES + 1 - total))
                if not chunk:
                    break
                total += len(chunk)
                result["downloadedBytes"] = total
                if total > MAX_BYTES or total > expected_size:
                    raise Refusal("DOWNLOAD_SIZE_BOUND")
                digest.update(chunk)
                stream.write(chunk)
            stream.flush()
            os.fsync(stream.fileno())
    result["phase"] = "ARCHIVE_SHA256"
    result["observedArchiveSha256"] = digest.hexdigest()
    if total != expected_size:
        raise Refusal("TRUNCATED_DOWNLOAD")
    if digest.hexdigest() != EXPECTED:
        raise Refusal("ARCHIVE_SHA256_MISMATCH")
    result["phase"] = "SAVED_BYTES_RECHECK"
    fd = os.open(partial, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    try:
        before = os.fstat(fd)
        if (not stat.S_ISREG(before.st_mode) or before.st_nlink != 1 or
                before.st_uid != os.getuid() or before.st_mode & 0o077 or before.st_size != total):
            raise Refusal("SAVED_ARCHIVE_METADATA_REFUSED")
        saved = hashlib.sha256()
        read_count = 0
        while True:
            if time.monotonic() > deadline:
                raise Refusal("SAVED_BYTES_DEADLINE")
            chunk = os.read(fd, min(256 * 1024, MAX_BYTES + 1 - read_count))
            if not chunk:
                break
            read_count += len(chunk)
            if read_count > total:
                raise Refusal("SAVED_ARCHIVE_GREW")
            saved.update(chunk)
        after = os.fstat(fd)
        fields = ("st_dev", "st_ino", "st_size", "st_mtime_ns", "st_ctime_ns",
                  "st_uid", "st_mode", "st_nlink")
        if (read_count != total or saved.hexdigest() != EXPECTED or
                any(getattr(before, key) != getattr(after, key) for key in fields) or
                any(getattr(after, key) != getattr(partial.lstat(), key) for key in fields)):
            raise Refusal("SAVED_ARCHIVE_CHANGED")
    finally:
        os.close(fd)
    destination = stage / ARCHIVE
    # Stage is newly created, owner-only, and never reused; no occupied output is accepted.
    if destination.exists() or destination.is_symlink():
        raise Refusal("DESTINATION_ALREADY_EXISTS")
    partial.rename(destination)
    result["savedBytesRechecked"] = True
    result["archiveSha256Matched"] = True
    result["archiveFile"] = ARCHIVE


def inspect():
    result = {
        "schema": "gp.mac-hub.node-archive-acquisition.v1",
        "status": "STOPPED_NODE_ARCHIVE_ACQUISITION", "phase": "HOST",
        "sourceUrl": URL, "expectedArchiveSha256": EXPECTED,
        "verificationBasis": "SHA256_PIN_FROM_WORKSPACE_SIGNATURE_VERIFIED_MANIFEST",
        "reviewedSignedManifestSha256": SIGNED_MANIFEST,
        "reviewedSignerFingerprint": SIGNER,
        "publisherSignatureReverifiedOnMac": False,
        "archiveSha256Matched": False, "savedBytesRechecked": False,
        "networkRequested": False, "downloadedBytes": 0,
        "nodeExecuted": False, "parserExecuted": False, "archiveExtracted": False,
        "runtimeInstalled": False, "runtimeCopiedIntoApplication": False,
        "dependenciesInstalled": False, "existingPermissionsChanged": False,
        "linksChanged": False, "retainedBuildRead": False, "appStageRead": False,
        "keychainAccessed": False, "signingPerformed": False, "servicesChanged": False,
        "candidateApprovedForExecution": False, "releaseReady": False,
        "writeScope": "NEW_PRIVATE_ARCHIVE_REVIEW_DIRECTORY_ONLY",
        "limitations": [
            "Mac hash check relies on the previously reviewed manifest and handoff delivery",
            "no fresh Mac PGP verification, revocation check, Apple signature or notarization check",
            "archive contents, architecture, libraries, version and startup are not inspected",
            "TLS uses existing Python trust; certificate failure stops without repair",
            "trusted idle host assumed; no hostile-filesystem or zero-egress attestation",
            "failure retains partial bytes and receipt; no automatic retry, cleanup or resume",
        ],
    }
    stage = None
    try:
        if platform.system() != "Darwin" or platform.machine() != "arm64" or os.getuid() == 0:
            raise Refusal("NON_ROOT_APPLE_SILICON_HOST_REQUIRED")
        result["phase"] = "NEW_PRIVATE_STAGE"
        home = Path.home()
        stage = private_stage(home, os.getuid())
        result["reviewDirectory"] = "~/" + stage.name
        download(stage, result)
        result["phase"] = "OBSERVATION_FINISHED"
        result["status"] = "ARCHIVE_SHA256_VERIFIED_NOT_EXTRACTED"
    except Exception as error:
        result["reason"] = error_code(error)
    if stage is not None:
        try:
            exclusive_json(stage / "acquisition-receipt.json", result)
        except Exception:
            result["status"] = "STOPPED_NODE_ARCHIVE_ACQUISITION"
            result["phase"] = "RETAIN_RECEIPT"
            result["reason"] = "LOCAL_RECEIPT_WRITE_FAILED"
    return result

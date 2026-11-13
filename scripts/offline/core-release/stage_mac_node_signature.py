"""WI-SIGN-17: stage one pinned Node as data and inspect its existing signature."""
import gzip
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import stat
import sys
import tempfile
import time

import inspect_mac_node_archive as archive
from inspect_mac_node_candidate import identity
from mac_node_signature_tools import ToolRefusal, inspect_signature

NODE_HASH = "ff9365ccf73e95b7ac69867418124973addde63043650c0db96bd6a722c53cd8"
NODE_SIZE = 113024160
PREFIX = "GuardianPosse-Node-signature-review."


def require(value, reason):
    if not value:
        raise archive.Refusal(reason)


class PinnedNodeWriter:
    def __init__(self, stream):
        self.stream, self.count = stream, 0

    def write(self, data):
        require(self.count + len(data) <= NODE_SIZE, "PINNED_NODE_WRITE_BOUND")
        written = self.stream.write(data)
        require(written == len(data), "SHORT_NODE_STAGE_WRITE")
        self.count += written
        return written


def check_node(observed):
    node = observed["node"]
    require(node["size"] == NODE_SIZE and node["sha256"] == NODE_HASH,
            "PINNED_NODE_MEMBER_MISMATCH")
    require(node["machO"]["headerKind"] == "THIN_ARM64_MACH_O", "NODE_ARM64_HEADER_REQUIRED")


def check_home(home, uid):
    result = {}
    for item in reversed((home, *home.parents)):
        info = item.lstat()
        require(stat.S_ISDIR(info.st_mode) and info.st_uid in (0, uid)
                and not info.st_mode & 0o022, "UNSAFE_STAGE_HOME_ANCESTRY")
        result[item] = (info.st_dev, info.st_ino, info.st_mode, info.st_uid, info.st_gid)
    require(home.lstat().st_uid == uid, "STAGE_HOME_NOT_OPERATOR_OWNED")
    return result


def stage_identity(stage, uid):
    info = stage.lstat()
    require(stat.S_ISDIR(info.st_mode) and info.st_uid == uid
            and stat.S_IMODE(info.st_mode) == 0o700, "UNSAFE_NODE_STAGE_DIRECTORY")
    # Directory size/times legitimately change when we create the two approved files.
    return (info.st_dev, info.st_ino, info.st_mode, info.st_uid, info.st_gid)


def archive_after_stage_creation(path, uid, home, before):
    after = archive.archive_metadata(path, uid)
    require(after.keys() == before.keys(), "ARCHIVE_ANCESTRY_CHANGED")
    for item, expected in before.items():
        current = after[item]
        # Creating this one child legitimately changes home-directory size,
        # timestamps and possibly link count, not its identity/owner/mode.
        indexes = (0, 1, 5, 6, 7) if item == home else range(len(expected))
        require(all(current[i] == expected[i] for i in indexes), "ARCHIVE_ANCESTRY_CHANGED")
    return after


def check_staged(target, uid, deadline):
    before = target.lstat()
    require(stat.S_ISREG(before.st_mode) and before.st_uid == uid and before.st_nlink == 1
            and stat.S_IMODE(before.st_mode) == 0o600 and before.st_size == NODE_SIZE,
            "UNSAFE_STAGED_NODE_METADATA")
    digest, count = hashlib.sha256(), 0
    fd = os.open(target, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as stream:
        require(identity(os.fstat(stream.fileno())) == identity(before), "STAGED_NODE_CHANGED")
        while True:
            archive.check_deadline(deadline)
            data = stream.read(64 * 1024)
            if not data:
                break
            count += len(data)
            require(count <= NODE_SIZE, "STAGED_NODE_SIZE_BOUND")
            digest.update(data)
        require(identity(os.fstat(stream.fileno())) == identity(before)
                and identity(target.lstat()) == identity(before), "STAGED_NODE_CHANGED")
    require(count == NODE_SIZE and digest.hexdigest() == NODE_HASH, "STAGED_NODE_HASH_MISMATCH")
    return {"size": count, "sha256": digest.hexdigest(), "mode": "0600",
            "executeBitsPresent": False}


def save_receipt(stage, result):
    data = (json.dumps(dict(result, evidenceReceiptWritten=True), sort_keys=True) + "\n").encode()
    fd = os.open(stage / "inspection-receipt.json",
                 os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, "wb") as stream:
        require(stream.write(data) == len(data), "SHORT_EVIDENCE_RECEIPT_WRITE")
        stream.flush()
        os.fsync(stream.fileno())
    result["evidenceReceiptWritten"] = True
    result["evidenceReceiptSha256"] = hashlib.sha256(data).hexdigest()


def stage_and_inspect(payload_pin):
    result = {
        "schema": "gp.mac-hub.node-only-signature-inspection.v1",
        "status": "STOPPED_NODE_ONLY_STAGING", "phase": "HOST_AND_HANDOFF",
        "reviewProcedurePayloadSha256": payload_pin,
        "pythonVersion": list(sys.version_info[:3]), "pythonImplementation": sys.implementation.name,
        "archiveDirectory": "~/" + archive.DIRECTORY, "archiveFile": archive.FILENAME,
        "expectedArchiveSha256": archive.EXPECTED, "expectedNodeSha256": NODE_HASH,
        "expectedNodeSize": NODE_SIZE, "stageCreated": False, "nodeFileCreated": False,
        "nodeFileComplete": False, "evidenceReceiptWritten": False,
        "signatureInspectionAttempted": False, "headerGuardSelfTestPassed": False,
        "nodeExecuted": False, "parserExecuted": False, "executableBitsActivated": False,
        "archiveDownloadedAgain": False, "networkRequestedByThisProcedure": False,
        "dependenciesInstalled": False, "existingPermissionsChanged": False,
        "trustOrQuarantineChanged": False, "pathOrSelectorChanged": False,
        "retainedBuildRead": False, "appStageRead": False, "installedLsoaRead": False,
        "signingPerformed": False, "keychainCredentialProbePerformed": False,
        "servicesChanged": False, "candidateApprovedForExecution": False, "releaseReady": False,
        "writeScope": "ONE_NEW_PRIVATE_REVIEW_DIRECTORY_ONLY",
        "limitations": [
            "not an installation, runtime execution approval or app/PKG qualification",
            "archive pin uses prior workspace PGP review; no fresh Mac PGP verification",
            "only the exact Node member is staged; package-manager links are not created",
            "the full archive link graph and resolved/transitive library closure remain unqualified",
            "strict signature verification does not pin the expected publisher identity",
            "no Gatekeeper assessment, notarization verification or network submission",
            "system signature verification may use OS trust services/caches; no zero-network OS claim",
            "trusted idle host assumed; no hostile-filesystem or zero-write OS attestation",
            "failed or partial stages are preserved; no retry, repair or cleanup",
        ],
    }
    stage, home, uid, home_before, stage_before = None, None, None, None, None
    try:
        require(platform.system() == "Darwin" and platform.machine() == "arm64"
                and os.getuid() != 0, "NON_ROOT_APPLE_SILICON_HOST_REQUIRED")
        require(isinstance(payload_pin, str) and re.fullmatch(r"[a-f0-9]{64}", payload_pin),
                "INVALID_HANDOFF_PAYLOAD_PIN")
        uid, home = os.getuid(), Path.home()
        home_before = check_home(home, uid)
        deadline = time.monotonic() + 180
        result["phase"] = "IN_MEMORY_HEADER_GUARD_SELFTEST"
        archive.guard_selftest()
        result["headerGuardSelfTestPassed"] = True
        path = home / archive.DIRECTORY / archive.FILENAME
        result["phase"] = "ARCHIVE_REVALIDATION_BEFORE_WRITES"
        before = archive.archive_metadata(path, uid)
        fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
        with os.fdopen(fd, "rb") as source:
            require(identity(os.fstat(source.fileno())) == before[path], "ARCHIVE_CHANGED_BEFORE_READ")
            result["observedArchiveSha256"] = archive.hash_stream(source, deadline)
            source.seek(0)
            with gzip.GzipFile(fileobj=source, mode="rb") as decoded:
                first = archive.scan_tar(decoded, deadline)
            check_node(first)
            result["archive"] = first
            source.seek(0)
            archive.hash_stream(source, deadline)
            require(archive.archive_metadata(path, uid) == before
                    and identity(os.fstat(source.fileno())) == before[path], "ARCHIVE_CHANGED")
            require(check_home(home, uid) == home_before, "STAGE_HOME_CHANGED")
            result["phase"] = "CREATE_PRIVATE_NODE_STAGE"
            stage = Path(tempfile.mkdtemp(prefix=PREFIX, dir=str(home)))
            result["stageCreated"], result["stageDirectory"] = True, "~/" + stage.name
            stage_before = stage_identity(stage, uid)
            before = archive_after_stage_creation(path, uid, home, before)
            target = stage / "node"
            result["phase"] = "STREAM_EXACT_NODE_MEMBER"
            out_fd = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
            result["nodeFileCreated"] = True
            with os.fdopen(out_fd, "wb") as sink:
                source.seek(0)
                with gzip.GzipFile(fileobj=source, mode="rb") as decoded:
                    second = archive.scan_tar(decoded, deadline, node_sink=PinnedNodeWriter(sink))
                sink.flush()
                os.fsync(sink.fileno())
            check_node(second)
            require(second == first, "ARCHIVE_OBSERVATIONS_CHANGED")
            source.seek(0)
            archive.hash_stream(source, deadline)
            require(archive.archive_metadata(path, uid) == before
                    and identity(os.fstat(source.fileno())) == before[path], "ARCHIVE_CHANGED")
        require(check_home(home, uid) == home_before and
                stage_identity(stage, uid) == stage_before, "STAGE_ANCESTRY_CHANGED")
        result["phase"] = "STAGED_NODE_RECHECK"
        result["stagedNode"] = check_staged(target, uid, deadline)
        result["nodeFileComplete"] = True
        result["phase"] = "APPLE_SIGNATURE_INSPECTION"
        result["signatureInspectionAttempted"] = True
        result["appleSignature"] = inspect_signature(target, stage)
        result["phase"] = "FINAL_STAGE_RECHECK"
        require(check_staged(target, uid, deadline) == result["stagedNode"], "STAGED_NODE_CHANGED")
        require(check_home(home, uid) == home_before and
                stage_identity(stage, uid) == stage_before, "STAGE_ANCESTRY_CHANGED")
        require(set(stage.iterdir()) == {target}, "UNEXPECTED_STAGE_CONTENTS")
        require(result["appleSignature"]["strictVerificationPassed"],
                result["appleSignature"].get("reason", "APPLE_SIGNATURE_NOT_VERIFIED"))
        result["status"] = "NODE_STAGED_AS_DATA_SIGNATURE_CHECKED_NOT_EXECUTION_QUALIFIED"
        result["phase"] = "OBSERVATION_FINISHED"
    except Exception as error:
        result["reason"] = (str(error) if isinstance(error, (archive.Refusal, ToolRefusal))
                            else "NODE_STAGE_OR_SIGNATURE_INSPECTION_FAILED")
    if stage is not None:
        try:
            require(check_home(home, uid) == home_before and
                    stage_identity(stage, uid) == stage_before, "RECEIPT_STAGE_ANCESTRY_CHANGED")
            save_receipt(stage, result)
        except Exception:
            result["status"] = "STOPPED_NODE_ONLY_STAGING"
            result["receiptReason"] = "PRIVATE_EVIDENCE_RECEIPT_NOT_SAVED"
            if result["phase"] == "OBSERVATION_FINISHED":
                result["phase"] = "EVIDENCE_RECEIPT"
    return result

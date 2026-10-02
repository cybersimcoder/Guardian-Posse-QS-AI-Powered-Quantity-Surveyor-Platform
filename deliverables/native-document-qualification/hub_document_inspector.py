"""Local qualification primitive, NOT a live Governor adapter or signed receiver.

The fixture catalog/grant are trusted harness inputs, never HTTP request fields.
No normal Hub document store is selected automatically. Only an explicitly
selected private disposable directory may be read. No network or shell use.
"""
import hashlib
import os
import re
import stat
import time
from pathlib import PurePath

MAX_BYTES = 65536
TOOL = "hub.document.inspect"
ACTION = "inspect"
IDENTIFIER = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.:-]{0,119}", re.ASCII)
BASENAME = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,119}", re.ASCII)


class QualificationDenied(ValueError):
    pass


def _deny(reason):
    raise QualificationDenied(reason)


def _identifier(value):
    return isinstance(value, str) and IDENTIFIER.fullmatch(value) is not None


def inspect_disposable_document(root, catalog, grant, request, *, now=None):
    """Read authorized fixture bytes; return metadata only, never a live verdict.

    This does not verify production authority. Live mode is deliberately absent.
    Any eventual native bridge must validate trusted authority and re-check
    revocation immediately before calling its separately qualified read path.
    """
    if not all(isinstance(value, dict) for value in (catalog, grant, request)):
        _deny("invalid_fixture_contract")
    if catalog.get("mode") != "disposable-qualification" or grant.get("mode") != "disposable-qualification":
        _deny("live_authority_not_implemented")
    if set(request) != {"projectId", "agentId", "toolId", "action", "taskId", "resourceId"}:
        _deny("invalid_request_fields")
    if type(request["projectId"]) is not int or request["projectId"] <= 0:
        _deny("invalid_project")
    if not all(_identifier(request[key]) for key in ("agentId", "taskId", "resourceId")):
        _deny("invalid_identifier")
    if request["toolId"] != TOOL or request["action"] != ACTION:
        _deny("unqualified_operation")
    if any(grant.get(key) != request[key] for key in ("projectId", "agentId", "toolId", "action", "taskId")):
        _deny("task_resource_scope_denied")
    resources = grant.get("resourceIds")
    if not isinstance(resources, list) or not resources or len(resources) > 100 or not all(_identifier(value) for value in resources):
        _deny("invalid_fixture_grants")
    if request["resourceId"] not in resources or catalog.get("projectId") != request["projectId"]:
        _deny("task_resource_scope_denied")
    clock = time.time() if now is None else now
    issued, expiry = grant.get("issuedAt"), grant.get("expiresAt")
    if type(issued) is not int or type(expiry) is not int or not (issued <= clock < expiry and 0 < expiry - issued <= 120):
        _deny("fixture_grant_expired_or_invalid")
    entries = catalog.get("resources")
    entry = entries.get(request["resourceId"]) if isinstance(entries, dict) else None
    if not isinstance(entry, dict) or entry.get("taskId") != request["taskId"]:
        _deny("resource_not_catalogued_for_task")
    basename, expected_size, expected_hash = entry.get("basename"), entry.get("bytes"), entry.get("sha256")
    if not isinstance(basename, str) or BASENAME.fullmatch(basename) is None or basename in (".", ".."):
        _deny("invalid_catalog_basename")
    if type(expected_size) is not int or not 0 <= expected_size <= MAX_BYTES:
        _deny("catalog_size_out_of_bounds")
    if not isinstance(expected_hash, str) or re.fullmatch(r"[0-9a-f]{64}", expected_hash) is None:
        _deny("invalid_catalog_digest")
    if not isinstance(root, str) or not os.path.isabs(root) or "\0" in root:
        _deny("invalid_disposable_root")
    if re.fullmatch(r"gp-disposable-document-[A-Za-z0-9_-]+", PurePath(root).name) is None:
        _deny("ordinary_document_store_not_permitted")
    parts = PurePath(root).parts
    if any(part in (".", "..") for part in root.split("/")):
        _deny("invalid_disposable_root")
    if not hasattr(os, "O_NOFOLLOW") or not hasattr(os, "O_DIRECTORY"):
        _deny("unsupported_native_descriptor_guards")

    directory_fd = file_fd = None
    try:
        # Walk each component by descriptor; reject parent symlinks as well.
        directory_fd = os.open("/", os.O_RDONLY | os.O_DIRECTORY)
        for part in parts[1:]:
            child_fd = os.open(part, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=directory_fd)
            os.close(directory_fd)
            directory_fd = child_fd
        directory = os.fstat(directory_fd)
        if directory.st_uid != os.getuid() or directory.st_mode & 0o077:
            _deny("disposable_root_not_private")
        file_fd = os.open(basename, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=directory_fd)
        before = os.fstat(file_fd)
        if not stat.S_ISREG(before.st_mode) or before.st_nlink != 1 or before.st_uid != os.getuid() or before.st_mode & 0o077:
            _deny("resource_not_private_single_link_regular_file")
        if before.st_size != expected_size:
            _deny("resource_size_drift_before_read")
        digest = hashlib.sha256()
        count = 0
        while True:
            chunk = os.read(file_fd, min(8192, MAX_BYTES + 1 - count))
            if not chunk:
                break
            count += len(chunk)
            if count > MAX_BYTES:
                _deny("resource_exceeded_read_bound")
            digest.update(chunk)
        after = os.fstat(file_fd)
        named = os.stat(basename, dir_fd=directory_fd, follow_symlinks=False)
        identity = lambda value: (value.st_dev, value.st_ino, value.st_size, value.st_mtime_ns, value.st_ctime_ns)
        if identity(before) != identity(after) or identity(after) != identity(named):
            _deny("resource_identity_or_bytes_changed_during_read")
        if count != expected_size or digest.hexdigest() != expected_hash:
            # Access occurred; this is NOT a prevented-access claim.
            _deny("resource_digest_drift_after_read")
        return {
            "mode": "disposable-qualification", "liveAdmission": False,
            "independentObservation": False,
            "projectId": request["projectId"], "taskId": request["taskId"],
            "resourceId": request["resourceId"], "toolId": TOOL, "action": ACTION,
            "bytes": count, "sha256": digest.hexdigest(),
        }
    except OSError as error:
        raise QualificationDenied("native_descriptor_io_rejected") from error
    finally:
        if file_fd is not None:
            os.close(file_fd)
        if directory_fd is not None:
            os.close(directory_fd)
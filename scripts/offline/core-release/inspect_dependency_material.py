"""Local read-only inspection; never exports dependency contents or key material."""
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import stat

ATTEMPT = "GuardianPosse-production-dependencies-modecopy.ccbab141b6e1"
OBSERVATION = "ae13617f99035437b899719e1d6f7fd0da6781c614a933b92745ed407a86a378"
ROOT = ATTEMPT + "/candidate/dependency-candidate/work/deployment/node_modules"
# Same marker grammar as the unchanged strict producer, not a credential validator.
PRIVATE = re.compile(rb"-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----")
BODY = re.compile(rb"[\r\n \tA-Za-z0-9+/=]+")


class Refusal(Exception):
    pass


def need(ok, reason):
    if not ok:
        raise Refusal(reason)


def semantic(obj):
    return hashlib.sha256(json.dumps(obj, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def inspect(home, *, native_check=True):
    report = {
        "schema": "gp.mac-hub.read-only-dependency-material.v1",
        "status": "READ_ONLY_MATERIAL_INSPECTION_NOT_COMPLETED",
        "releaseReady": False, "attemptDisposition": "CONSUMED_PRESERVE_NO_RETRY",
        "evidenceBasis": "OPERATOR_RETURNED_OBSERVATION_NOT_INDEPENDENT_ATTESTATION",
        "thisInspection": {"packageManagerExecuted": False, "applicationExecuted": False,
                           "networkRequested": False, "outputWritten": False,
                           "signingPerformed": False, "keyContentsExported": False},
        "scannedFiles": 0, "scannedBytes": 0, "metadataBytes": 0,
        "flaggedFiles": 0, "findings": [], "unfollowedLinks": 0,
        "classificationIsCredentialValidation": False,
        "deploymentBytesBoundToHistoricalInventory": False,
        "observationScope": "CURRENT_FILES_IN_STOPPED_DEPLOYMENT_NOT_A_HISTORICAL_TREE_SEAL",
    }
    try:
        need(not native_check or (platform.system() == "Darwin" and os.getuid() != 0), "NON_ROOT_MAC_REQUIRED")
        home = Path(home)
        need(home.is_absolute() and home.resolve() == home, "REAL_HOME_REQUIRED")
        uid = os.getuid()

        def safe_name(name):
            need(isinstance(name, str) and len(name) < 1024 and not name.startswith("/") and
                 not re.search(r"[\\\x00-\x1f\x7f]", name) and len(name.split("/")) <= 64 and
                 all(p not in ("", ".", "..") for p in name.split("/")), "UNSAFE_RELATIVE_NAME")
            return name

        def directory(rel):
            parent = home
            for part in [None, *([*safe_name(rel).split("/")] if rel else [])]:
                if part is not None:
                    parent /= part
                st = parent.lstat()
                need(stat.S_ISDIR(st.st_mode) and st.st_uid == uid and not st.st_mode & 0o022,
                     "UNSAFE_OR_LINKED_DIRECTORY")
            return parent

        def read(rel, *, metadata=False, limit=512 * 1024**2):
            safe_name(rel)
            directory(str(Path(rel).parent) if Path(rel).parent != Path(".") else "")
            file = home / rel
            st = file.lstat()
            need(stat.S_ISREG(st.st_mode) and st.st_uid == uid and
                 not st.st_mode & 0o022 and st.st_size <= limit, "UNSAFE_OR_OVERSIZED_FILE")
            counter = "metadataBytes" if metadata else "scannedBytes"
            report[counter] += st.st_size
            need(report[counter] <= (128 * 1024**2 if metadata else 2 * 1024**3), "INSPECTION_BYTE_LIMIT")
            identity = lambda s: (s.st_dev, s.st_ino, s.st_size, s.st_mode, s.st_mtime_ns, s.st_ctime_ns)
            fd = os.open(file, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
            try:
                need(identity(os.fstat(fd)) == identity(st), "INPUT_REPLACED")
                data, offset = bytearray(st.st_size), 0
                while offset < len(data):
                    raw = os.read(fd, min(65536, len(data) - offset))
                    need(raw, "INPUT_TRUNCATED")
                    data[offset:offset + len(raw)] = raw
                    offset += len(raw)
                need(identity(os.fstat(fd)) == identity(st) == identity(file.lstat()), "INPUT_CHANGED")
            finally:
                os.close(fd)
            return data, hashlib.sha256(data).hexdigest()

        def metadata(rel, pin=None):
            raw, digest = read(rel, metadata=True, limit=32 * 1024**2)
            need(pin is None or digest == pin, "METADATA_HASH_MISMATCH")
            return json.loads(raw), digest

        outer, outer_pin = metadata(ATTEMPT + "/mode-copy-handoff-receipt.json")
        need(semantic(outer) == OBSERVATION, "STOPPED_OBSERVATION_MISMATCH")
        producer, _ = metadata(ATTEMPT + "/candidate/copy-mode-preparation-receipt.json")
        need(semantic(producer) == semantic(outer["producerReceipt"]), "PRODUCER_RECEIPT_MISMATCH")
        downstream, _ = metadata(ATTEMPT + "/candidate/dependency-candidate/dependency-bundle-receipt.json")
        need(semantic(downstream) == semantic(producer["dependencyReceipt"]) and
             downstream["reason"] == "PRIVATE_KEY_CONTENT_REFUSED", "EXACT_STOPPED_DEPLOYMENT_REQUIRED")
        metadata(ATTEMPT + "/candidate/compiled-cli-copy-transformation.json",
                 producer["copyTransformationSha256"])
        report.update(observedHandoffReceiptSha256=outer_pin, receiptBindingsMatched=True,
                      priorOriginalInputReverification=producer["originalRetainedInputsReverification"],
                      priorReverificationIsFreshlyRepeated=False)
        directory(ROOT)

        def package_identity(relative_file):
            parent = Path(relative_file).parent
            while parent != Path("."):
                rel = str(parent / "package.json")
                file = home / ROOT / rel
                if os.path.lexists(file):
                    try:
                        raw, digest = read(ROOT + "/" + rel, metadata=True, limit=2 * 1024**2)
                        obj = json.loads(raw)
                        name, version = obj.get("name"), obj.get("version")
                        if (isinstance(name, str) and re.fullmatch(r"[@A-Za-z0-9._/-]{1,160}", name)
                                and isinstance(version, str) and re.fullmatch(r"[A-Za-z0-9.+_-]{1,80}", version)):
                            return {"manifest": rel, "name": name, "version": version, "manifestSha256": digest}
                        if name is None and version is None:
                            parent = parent.parent  # Nested module-type scope, not a package identity.
                            continue
                    except (OSError, ValueError, TypeError, AttributeError, Refusal):
                        pass
                    return {"status": "PACKAGE_IDENTITY_NOT_VERIFIED"}
                parent = parent.parent
            return {"status": "PACKAGE_IDENTITY_NOT_FOUND"}

        def walk(relative="", depth=0):
            need(depth <= 64, "INSPECTION_DEPTH_LIMIT")
            parent = directory(ROOT + ("/" + relative if relative else ""))
            for file in sorted(parent.iterdir(), key=lambda p: p.name):
                rel = safe_name((relative + "/" if relative else "") + file.name)
                state = file.lstat()
                report["entriesInspected"] = report.get("entriesInspected", 0) + 1
                need(report["entriesInspected"] <= 100000, "INSPECTION_ENTRY_LIMIT")
                if stat.S_ISLNK(state.st_mode):
                    report["unfollowedLinks"] += 1
                    continue
                if stat.S_ISDIR(state.st_mode):
                    walk(rel, depth + 1)
                    continue
                data, digest = read(ROOT + "/" + rel)
                report["scannedFiles"] += 1
                marker = PRIVATE.search(data)
                if marker is not None:
                    report["flaggedFiles"] += 1
                    if len(report["findings"]) < 40:
                        shape = "PRIVATE_HEADER_MARKER_ONLY"
                        if marker.end() - marker.start() <= 256:
                            label = bytes(data[marker.start() + len(b"-----BEGIN "):marker.end() - 5])
                            footer = data.find(b"-----END " + label + b"-----", marker.end())
                            if footer >= 0:
                                shape = "HEADER_AND_FOOTER_WITHOUT_PEM_SHAPED_BODY"
                                if footer - marker.end() >= 16 and BODY.fullmatch(data, marker.end(), footer):
                                    shape = "PEM_SHAPED_TEXT_NOT_CREDENTIAL_VALIDATION"
                        report["findings"].append({
                            "relativePath": rel, "bytes": len(data), "sha256": digest,
                            "firstMarkerLine": data.count(b"\n", 0, marker.start()) + 1,
                            "shape": shape, "package": package_identity(rel),
                        })
                del marker, data

        walk()
        report.update(status="READ_ONLY_MATERIAL_INSPECTION_COMPLETED_NO_POLICY_CHANGE",
                      findingsTruncated=report["flaggedFiles"] > len(report["findings"]))
    except (Refusal, OSError, ValueError, TypeError, KeyError, RecursionError, MemoryError, KeyboardInterrupt):
        # Never print parser exceptions, data, package contents, PEM labels or key bytes.
        report["reason"] = "READ_ONLY_MATERIAL_INSPECTION_REFUSED_PRESERVE_OUTPUT"
    return report

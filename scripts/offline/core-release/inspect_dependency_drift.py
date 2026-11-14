"""Read-only comparison of the consumed Mac dependency-preparation output."""
import hashlib
import json
import os
from pathlib import Path
import platform
import stat

BUILD = "GuardianPosseHub-isolated-build.v8Lsk5"
OUTPUT = "GuardianPosse-production-dependencies.ccbab141b6e1"
BUILD_PIN = "a58a7ae59100f8903fd6ca1247e044149bd5a66f636b93acfd234701fed35075"
# Semantic digest of the stopped producer receipt returned by the operator.
STOP_OBSERVATION = "9b055777185058f9ef718664cb5c459e460fb508a3f8cb21356a24020bfa980b"


class Refusal(Exception):
    pass


def need(ok, reason):
    if not ok:
        raise Refusal(reason)


def semantic(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def inspect(home, *, native_check=True):
    report = {
        "schema": "gp.mac-hub.read-only-dependency-drift.v1",
        "status": "READ_ONLY_COMPARISON_NOT_COMPLETED", "releaseReady": False,
        "thisInspection": {"packageManagerExecuted": False, "applicationExecuted": False,
                           "networkRequested": False, "outputWritten": False,
                           "servicesChanged": False, "signingPerformed": False},
        "attemptDisposition": "CONSUMED_PRESERVE_NO_RETRY",
    }
    try:
        need(not native_check or (platform.system() == "Darwin" and os.getuid() != 0),
             "NON_ROOT_MAC_REQUIRED")
        home = Path(home)
        need(home.is_absolute() and home.resolve() == home, "REAL_HOME_REQUIRED")
        total = 0

        def read(name, capture=False):
            nonlocal total
            need(isinstance(name, str) and not name.startswith("/") and
                 all(p not in ("", ".", "..") for p in name.split("/")), "UNSAFE_INVENTORY_PATH")
            parts = name.split("/")
            parent = home
            for part in [None, *parts[:-1]]:
                if part is not None:
                    parent /= part
                s = parent.lstat()
                need(stat.S_ISDIR(s.st_mode) and s.st_uid == os.getuid() and
                     not s.st_mode & 0o022, "UNSAFE_PARENT_DIRECTORY")
            file = home / name
            before = file.lstat()
            identity = lambda s: (s.st_dev, s.st_ino, s.st_size, s.st_mode, s.st_mtime_ns, s.st_ctime_ns)
            if stat.S_ISLNK(before.st_mode):
                raw = os.fsencode(os.readlink(file))
                need(identity(before) == identity(file.lstat()), "LINK_CHANGED_DURING_INSPECTION")
                return {"sha256": hashlib.sha256(raw).hexdigest(), "bytes": len(raw),
                        "kind": "link"}, b""
            need(stat.S_ISREG(before.st_mode) and before.st_uid == os.getuid() and
                 not before.st_mode & 0o022 and before.st_size <= 256 * 1024**2, "UNSAFE_REGULAR_FILE")
            need(not capture or before.st_size <= 32 * 1024**2, "METADATA_SIZE_LIMIT")
            total += before.st_size
            need(total <= 5 * 1024**3, "COMPARISON_BYTE_LIMIT")
            fd = os.open(file, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
            digest, chunks, count = hashlib.sha256(), [], 0
            try:
                need(identity(os.fstat(fd)) == identity(before), "INPUT_REPLACED")
                while True:
                    raw = os.read(fd, 1024 * 1024)
                    if not raw:
                        break
                    count += len(raw)
                    need(count <= before.st_size, "INPUT_GREW")
                    digest.update(raw)
                    if capture:
                        chunks.append(raw)
                need(count == before.st_size and identity(os.fstat(fd)) == identity(before) ==
                     identity(file.lstat()), "INPUT_CHANGED_DURING_INSPECTION")
            finally:
                os.close(fd)
            return {"sha256": digest.hexdigest(), "bytes": count, "kind": "file",
                    "executable": bool(before.st_mode & 0o111)}, b"".join(chunks)

        def metadata(name, pin=None):
            item, raw = read(name, True)
            need(item["kind"] == "file" and (pin is None or item["sha256"] == pin),
                 "RECEIPT_OR_INVENTORY_HASH_MISMATCH")
            return json.loads(raw), item["sha256"]

        stopped, stopped_pin = metadata(OUTPUT + "/dependency-bundle-receipt.json")
        need(semantic(stopped) == STOP_OBSERVATION, "STOPPED_RECEIPT_OBSERVATION_MISMATCH")
        report["observedStoppedReceiptSha256"] = stopped_pin
        receipt, _ = metadata(BUILD + "/build-receipt.json", BUILD_PIN)
        need(receipt.get("sourceCommit") == stopped["sourceCommit"], "SOURCE_IDENTITY_MISMATCH")
        post, _ = metadata(BUILD + "/postbuild-source-inventory.json",
                           receipt["postbuildSourceInventorySha256"])
        artifacts, _ = metadata(BUILD + "/build-artifact-inventory.json", receipt["artifactInventorySha256"])
        need(isinstance(post, list) and isinstance(artifacts, list) and
             len(post) + len(artifacts) <= 100000 and len(artifacts) == receipt["artifactCount"],
             "COMPLETE_BOUNDED_INVENTORIES_REQUIRED")
        seen, drift, count, retained_count, different_paths = set(), [], 0, 0, 0
        report.update(inventoriedFiles=len(post) + len(artifacts), comparedFiles=0,
                      workingCopyDriftCount=0, retainedInputDriftCount=0, differences=drift,
                      compiledModeBasis="CURRENT_RETAINED_FILE_NOT_RECORDED_IN_BUILD_INVENTORY")
        for role, rows in (("source", post), ("compiled", artifacts)):
            for row in rows:
                name = row["path"]
                need(isinstance(name, str) and name not in seen, "INVALID_OR_DUPLICATE_PATH")
                seen.add(name)
                pin, size = row["sha256"], row["bytes"]
                need(isinstance(pin, str) and len(pin) == 64 and
                     all(c in "0123456789abcdef" for c in pin) and
                     type(size) is int and size >= 0, "INVALID_INVENTORY_ROW")
                original, _ = read(BUILD + "/source/" + name)
                expected = {"sha256": pin, "bytes": size, "kind": "file"}
                if role == "source":
                    need(row.get("mode") in ("100644", "100755", "120000"), "INVALID_SOURCE_MODE")
                    if row["mode"] == "120000":
                        expected["kind"] = "link"
                    else:
                        expected["executable"] = row["mode"] == "100755"
                else:
                    expected["executable"] = original.get("executable")
                original_matches = all(original.get(k) == v for k, v in expected.items())
                try:
                    actual, _ = read(OUTPUT + "/work/source/" + name)
                except FileNotFoundError:
                    actual = {"kind": "missing"}
                changed = any(actual.get(k) != v for k, v in expected.items())
                count += int(changed)
                retained_count += int(not original_matches)
                different_paths += int(changed or not original_matches)
                if (changed or not original_matches) and len(drift) < 40:
                    drift.append({"path": name, "role": role, "expected": expected,
                                  "working": actual, "retainedMatchesInventory": original_matches,
                                  "differenceFields": [k for k, v in expected.items() if actual.get(k) != v]})
                report.update(comparedFiles=report["comparedFiles"] + 1,
                              workingCopyDriftCount=count, retainedInputDriftCount=retained_count)
        report.update(status="READ_ONLY_COMPARISON_COMPLETED_NO_PREPARATION_RETRY",
                      differencesTruncated=different_paths > len(drift),
                      retainedSourceAndArtifactsMatchedInventories=retained_count == 0)
    except (Refusal, OSError, ValueError, KeyError, TypeError) as error:
        report["reason"] = str(error) if isinstance(error, Refusal) else "READ_ONLY_COMPARISON_REFUSED"
    return report

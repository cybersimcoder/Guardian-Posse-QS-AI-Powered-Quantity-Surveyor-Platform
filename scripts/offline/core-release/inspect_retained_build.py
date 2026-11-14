"""Read-only retained-build byte inspection. Never imports or executes payloads."""
import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import platform
import re
import stat
import time

MAX_FILE = 256 * 1024**2
MAX_TOTAL = 4 * 1024**3
MAX_ROWS = 100000


class Refusal(Exception):
    pass


def require(value, reason):
    if not value:
        raise Refusal(reason)


def relative(value):
    require(isinstance(value, str) and 0 < len(value) < 1024 and
            not re.search(r"[\x00-\x1f\x7f\\]", value), "UNSAFE_INVENTORY_PATH")
    parts = PurePosixPath(value).parts
    require(not value.startswith("/") and
            all(p not in ("", ".", "..") for p in value.split("/")) and
            len(parts) <= 64, "UNSAFE_INVENTORY_PATH")
    return value


def inspect(home, stage_name, receipt_pin, source_pin, *, native_check=True):
    result = {
        "schema": "gp.mac-hub.retained-build-readonly.v1",
        "status": "READ_ONLY_REVIEW_STOPPED", "releaseReady": False,
        "filesWritten": False, "payloadExecuted": False, "networkRequested": False,
        "dependenciesInstalled": False, "keychainAccessed": False,
        "signingPerformed": False, "servicesChanged": False,
        "limitations": [
            "Operator-supplied receipt pin is not independent host attestation.",
            "Only inventoried compiled outputs and selected source metadata are read.",
            "Extra files, dependency closure, native ABI and runtime behavior are not verified.",
            "Matching bytes do not approve the build Node version or grant signing authority.",
            "Idle trusted host assumed; metadata checks do not defeat a hostile same-user process.",
        ],
    }
    try:
        require(not native_check or
                (platform.system() == "Darwin" and platform.machine() == "arm64" and os.getuid() != 0),
                "NON_ROOT_ARM64_MAC_REQUIRED")
        require(re.fullmatch(r"GuardianPosseHub-isolated-build\.[A-Za-z0-9]+", stage_name),
                "EXACT_BUILD_FOLDER_NAME_REQUIRED")
        require(re.fullmatch(r"[a-f0-9]{64}", receipt_pin) and
                re.fullmatch(r"[a-f0-9]{40}", source_pin), "EXTERNAL_PINS_REQUIRED")
        home = Path(home)
        require(home.is_absolute() and home.resolve() == home, "REAL_HOME_REQUIRED")
        uid, deadline, total = os.getuid(), time.monotonic() + 240, 0

        def directory(p):
            info = p.lstat()
            require(stat.S_ISDIR(info.st_mode) and info.st_uid in (0, uid) and
                    not info.st_mode & 0o022, "UNSAFE_INPUT_DIRECTORY")
            return info

        directory(home)
        stage = home / stage_name
        st = directory(stage)
        require(st.st_uid == uid and stat.S_IMODE(st.st_mode) == 0o700,
                "OWNED_PRIVATE_BUILD_REQUIRED")

        def identity(s):
            return (s.st_dev, s.st_ino, s.st_size, s.st_mtime_ns, s.st_ctime_ns,
                    s.st_mode, s.st_uid, s.st_nlink)

        observations = {}

        def read(name, expected=None, *, capture=False, limit=MAX_FILE):
            nonlocal total
            require(time.monotonic() <= deadline, "READ_DEADLINE")
            name = relative(name)
            p = stage / name
            parent = stage
            parents = {stage: identity(directory(stage))}
            for part in name.split("/")[:-1]:
                parent /= part
                parents[parent] = identity(directory(parent))
            before = p.lstat()
            require(stat.S_ISREG(before.st_mode) and before.st_uid == uid and
                    before.st_nlink == 1 and not before.st_mode & 0o022 and
                    0 <= before.st_size <= limit, "UNSAFE_INPUT_FILE")
            total += before.st_size
            require(total <= MAX_TOTAL, "TOTAL_READ_LIMIT")
            fd = os.open(p, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
            digest, chunks, count = hashlib.sha256(), [], 0
            try:
                require(identity(os.fstat(fd)) == identity(before), "OPEN_INPUT_CHANGED")
                while True:
                    require(time.monotonic() <= deadline, "READ_DEADLINE")
                    chunk = os.read(fd, 1024 * 1024)
                    if not chunk:
                        break
                    count += len(chunk)
                    require(count <= before.st_size, "INPUT_GREW")
                    digest.update(chunk)
                    if capture:
                        chunks.append(chunk)
                require(count == before.st_size and
                        identity(os.fstat(fd)) == identity(before) and
                        identity(p.lstat()) == identity(before), "INPUT_CHANGED")
            finally:
                os.close(fd)
            for parent, old in parents.items():
                require(identity(directory(parent)) == old, "INPUT_PARENT_CHANGED")
            value = digest.hexdigest()
            require(expected is None or value == expected, "INPUT_HASH_MISMATCH")
            observations[name] = identity(before)
            return b"".join(chunks), value, count

        def data(name, pin):
            require(re.fullmatch(r"[a-f0-9]{64}", pin or ""), "RECORD_HASH_REQUIRED")
            return json.loads(read(name, pin, capture=True, limit=32 * 1024**2)[0])

        receipt = data("build-receipt.json", receipt_pin)
        require(receipt.get("schema") == "gp.mac-hub.isolated-build.v1" and
                receipt.get("status") == "NATIVE_BUILDS_COMPLETED_NOT_ACCEPTED" and
                receipt.get("sourceCommit") == source_pin and
                receipt.get("platform") == "darwin" and receipt.get("architecture") == "arm64" and
                receipt.get("originalSourceReverification") == "PASS" and
                receipt.get("installHooks") == "DISABLED" and
                receipt.get("productionReady") is False, "COMPLETED_PINNED_BUILD_REQUIRED")
        require(isinstance(receipt.get("steps"), list) and receipt["steps"] and
                all(s.get("status") == "PASS" for s in receipt["steps"]),
                "ALL_RECORDED_BUILD_STEPS_MUST_PASS")
        require(isinstance(receipt.get("targets"), list) and receipt["targets"] and
                all(t.get("status") == "COMPILED_NOT_ACCEPTED" for t in receipt["targets"]),
                "ALL_RECORDED_TARGETS_MUST_BE_COMPILED")
        artifacts = data("build-artifact-inventory.json", receipt.get("artifactInventorySha256"))
        post = data("postbuild-source-inventory.json", receipt.get("postbuildSourceInventorySha256"))
        original = data("source-inventory.json", receipt.get("sourceInventorySha256"))

        def index(rows):
            require(isinstance(rows, list) and 0 < len(rows) <= MAX_ROWS, "INVENTORY_LIMIT")
            indexed = {}
            for row in rows:
                require(isinstance(row, dict), "INVALID_INVENTORY_ROW")
                name = relative(row.get("path"))
                require(name not in indexed and
                        re.fullmatch(r"[a-f0-9]{64}", row.get("sha256", "")) and
                        type(row.get("bytes")) is int and
                        0 <= row["bytes"] <= MAX_FILE, "INVALID_INVENTORY_ROW")
                indexed[name] = row
            return indexed

        artifact_rows, post_rows, original_rows = index(artifacts), index(post), index(original)
        require(len(artifact_rows) == receipt.get("artifactCount"), "ARTIFACT_COUNT_MISMATCH")
        require(set(post_rows) == set(original_rows), "SOURCE_PATH_SET_CHANGED")
        require(not (set(post_rows) & set(artifact_rows)), "SOURCE_ARTIFACT_COLLISION")
        for name, row in artifact_rows.items():
            _, _, count = read("source/" + name, row["sha256"])
            require(count == row["bytes"], "ARTIFACT_SIZE_MISMATCH")
        packages = {}
        for name in ("package.json", "artifacts/api-server/package.json",
                     "pnpm-lock.yaml", "pnpm-workspace.yaml"):
            require(name in post_rows, "SOURCE_METADATA_NOT_INVENTORIED")
            row = post_rows[name]
            raw, _, count = read("source/" + name, row["sha256"], capture=True, limit=16 * 1024**2)
            require(count == row["bytes"], "SOURCE_METADATA_SIZE_MISMATCH")
            if name.endswith("package.json"):
                value = json.loads(raw)
                packages[name] = {k: value.get(k) for k in ("name", "packageManager", "engines")}
        for name, old in observations.items():
            p = stage / name
            parent = stage
            directory(parent)
            for part in name.split("/")[:-1]:
                parent /= part
                directory(parent)
            require(identity(p.lstat()) == old, "REVIEW_INPUT_DRIFT")
        build_node = receipt.get("node")
        root = packages["package.json"]
        gaps = []
        if build_node != "22.23.5":
            gaps.append("BUILD_NODE_DIFFERS_FROM_QUALIFIED_PREPARATION_RUNTIME")
        engines = root.get("engines")
        if (root.get("packageManager") != "pnpm@10.26.1" or
                not isinstance(engines, dict) or engines.get("node") != "22.x"):
            gaps.append("SOURCE_POLICY_COMPATIBILITY_REVIEW_REQUIRED")
        result.update({
            "status": "INVENTORIED_COMPILED_BYTES_MATCH_NOT_QUALIFIED",
            "stageFolder": stage_name, "sourceCommit": source_pin,
            "buildReceiptSha256": receipt_pin, "buildNode": build_node,
            "qualifiedPreparationNode": "22.23.5",
            "recordedPnpm": receipt.get("pnpm"),
            "requiredPnpm": receipt.get("requiredPnpm"),
            "pnpmEntrySha256": receipt.get("pnpmEntrySha256"),
            "artifactCountVerified": len(artifact_rows),
            "recordedBuildStepCount": len(receipt["steps"]),
            "recordedTargetCount": len(receipt.get("targets", [])),
            "sourceMetadata": packages, "compatibilityReviewItems": gaps,
            "nativeArtifactNames": [name for name in artifact_rows
                                    if re.search(r"\.(node|dylib|so|exe)$", name, re.I)][:40],
            "runtimeDependencyClosure": "NOT_ESTABLISHED",
            "allSourceFileBytesVerified": False,
            "nativeSigningOrNotarizationVerified": False,
        })
    except (Refusal, OSError, ValueError, TypeError, KeyError, AttributeError):
        # Fixed reasons only: do not leak private paths or raw payload values.
        import sys
        error = sys.exc_info()[1]
        result["reason"] = str(error) if isinstance(error, Refusal) else "INPUT_READ_OR_FORMAT_FAILURE"
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stage-name", required=True)
    parser.add_argument("--receipt-sha256", required=True)
    parser.add_argument("--source-commit", required=True)
    args = parser.parse_args()
    report = inspect(Path.home(), args.stage_name, args.receipt_sha256, args.source_commit)
    print(json.dumps(report, indent=2))
    return 0 if report["status"] == "INVENTORIED_COMPILED_BYTES_MATCH_NOT_QUALIFIED" else 1


if __name__ == "__main__":
    raise SystemExit(main())

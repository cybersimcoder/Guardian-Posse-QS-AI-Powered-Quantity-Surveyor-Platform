#!/usr/bin/env python3
"""Print scoped approval information; never build, repair, sign or grant authority."""
import datetime
import json
import os
import platform
import shutil
import stat
import subprocess
from pathlib import Path

PIN = "7d52d99d9a44adf00c8589905401a1e99e875d34"
NATIVE_TREE = "aa9734f371ea1cdd4b05ddb5f13bde5d35ca2e59"
BUILDER = "scripts/offline/build-gp-rtos-mac-candidate.sh"


def collect(home=None):
    home = Path.home() if home is None else Path(home)
    packet = {
        "schema": "gp.rtos.mac.approval-information.v1",
        "observedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "basis": "local-unattested-read-only-observations",
        "host": {"os": platform.system(), "architecture": platform.machine(), "uid": os.getuid()},
        "authority": "NOT_GRANTED_BY_THIS_REPORT",
        "productionReady": False,
        "knownPinnedBuilderIssue": "ARCHIVED_FOREIGN_BINARY_CAN_SKIP_COMPILATION; retry requires canonical fix and new execution approval",
        "notPerformed": ["build", "workerExecution", "keyCreation", "signing",
                         "enrollment", "installation", "repair", "networkUpload"],
    }
    if (packet["host"]["os"], packet["host"]["architecture"]) != ("Darwin", "arm64"):
        packet["status"] = "UNSUPPORTED_HOST_NO_MAC_PROBES"
        return packet
    env = {"HOME": str(home), "PATH": "/usr/bin:/bin:/usr/sbin:/sbin", "LC_ALL": "C",
           "GIT_CONFIG_NOSYSTEM": "1", "GIT_CONFIG_GLOBAL": "/dev/null",
           "GIT_OPTIONAL_LOCKS": "0", "GIT_NO_REPLACE_OBJECTS": "1",
           "GIT_TERMINAL_PROMPT": "0"}

    def run(*args):
        try:
            result = subprocess.run(args, env=env, stdin=subprocess.DEVNULL,
                                    stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                    timeout=15, check=False)
            if result.returncode == 0 and len(result.stdout) <= 65536:
                return result.stdout.decode("utf8").strip()
        except (OSError, subprocess.SubprocessError, UnicodeError):
            pass
        return None

    def metadata(path):
        try:
            if any(p.is_symlink() for p in (path, *path.parents)):
                return {"status": "SYMLINK_PATH_STOP"}
            info = path.lstat()
            return {"status": "PRESENT", "ownerUid": info.st_uid,
                    "mode": oct(stat.S_IMODE(info.st_mode)),
                    "directory": stat.S_ISDIR(info.st_mode),
                    "regularFile": stat.S_ISREG(info.st_mode),
                    "privateOperatorOwned": info.st_uid == os.getuid() and not (info.st_mode & 0o077),
                    "writableAndSearchable": os.access(path, os.W_OK | os.X_OK)}
        except FileNotFoundError:
            return {"status": "MISSING"}
        except OSError:
            return {"status": "UNKNOWN"}

    root = home / ("GP-RTOS-Native-Source-Review-" + PIN[:12])
    parent = home / "Library/Application Support/GuardianPosse/GP_RTOS"
    output = parent / "builds" / ("candidate-" + PIN[:12])
    source = {"root": str(root), "expectedCommit": PIN, "metadata": metadata(root)}
    git_ok = source["metadata"].get("directory") and metadata(root / ".git").get("directory")

    def git(*args):
        return run("/usr/bin/git", "-c", "core.hooksPath=/dev/null", "-c", "core.fsmonitor=false",
                   "-C", str(root), *args) if git_ok else None

    scope = [BUILDER, "native/gp-rtos-harness", "native/vendor/freertos-kernel"]
    source["observedCommit"] = git("rev-parse", "--verify", "HEAD")
    source["nativeTree"] = git("rev-parse", "HEAD:native")
    source["checkoutRootMatches"] = git("rev-parse", "--show-toplevel") == str(root)
    changes = git("status", "--porcelain", "--untracked-files=all", "--", *scope)
    flags = git("ls-files", "-v", "--", *scope)
    source["buildInputStatus"] = "UNKNOWN" if changes is None else ("CLEAN" if not changes else "MODIFIED_OR_UNTRACKED")
    source["indexVisibility"] = ("UNKNOWN" if flags is None else
                                "HIDDEN_FLAGS_STOP" if any(r and (r[0].islower() or r[0] == "S")
                                                           for r in flags.splitlines()) else "VISIBLE")
    required = [BUILDER, "native/gp-rtos-harness/Makefile",
                "native/gp-rtos-harness/service/gp_rtos_service.c",
                "native/vendor/freertos-kernel/tasks.c"]
    source["requiredFileMetadata"] = {name: metadata(root / name) for name in required}
    source["scope"] = "build inputs only; no online source refresh or complete engineering approval"
    packet["source"] = source
    sdk = run("/usr/bin/xcrun", "--sdk", "macosx", "--show-sdk-path")
    compiler = run("/usr/bin/xcrun", "--sdk", "macosx", "--find", "clang")
    packet["tools"] = {
        "macOSVersion": run("/usr/bin/sw_vers", "-productVersion"),
        "sdk": sdk, "sdkHeaderPresent": bool(sdk and (Path(sdk) / "usr/include/string.h").is_file()),
        "compiler": compiler, "compilerFilePresent": bool(compiler and Path(compiler).is_file()),
        "compilerExecutionTest": "NOT_PERFORMED"}
    packet["directories"] = {str(p): metadata(p) for p in (parent, parent / "builds", parent / "packages")}
    packet["proposedBuildOutput"] = {"path": str(output), "metadata": metadata(output)}
    try:
        packet["homeFilesystemFreeBytes"] = shutil.disk_usage(home).free
    except OSError:
        packet["homeFilesystemFreeBytes"] = None
    packet["proposedActionsRequireExplicitApproval"] = [
        "Create only missing dedicated GP_RTOS directories as mode 0700; never chmod existing paths",
        "Compile the exact reviewed source into the proposed new build output",
        "Execute the newly compiled unsigned worker once with synthetic self-test input"]
    packet["futureReleaseReferencesNotProvided"] = dict.fromkeys([
        "signedMacArchive", "detachedPublisherSignature", "publisherPublicKeyFile",
        "independentlyApprovedPublisherSpkiSha256", "approvedAppleTeamId",
        "approvedSignedBinarySha256", "sourceBuildApprovalReference"])
    packet["futureCommissioningReferencesNotProvided"] = dict.fromkeys([
        "ownerId", "workspaceId", "projectId", "nodeId", "environment", "policySha256",
        "declaredDeadlineMs", "maxInputBytes", "workerTimeoutMs", "approvedConfigPath",
        "independentlyApprovedConfigSha256", "nativeAuthorityPublicKeyFile",
        "independentlyApprovedAuthoritySpkiSha256", "ownerProjectIssuerQualificationEvidence",
        "nodeEnrollmentEvidence", "nodePublicKeyFile", "independentlyApprovedNodeSpkiSha256",
        "nodeSigningKeyCustodyAttestation", "timingPublicationApproval", "receiverAdmissionEvidence"])
    blockers = []
    if source["observedCommit"] != PIN or source["nativeTree"] != NATIVE_TREE or not source["checkoutRootMatches"]:
        blockers.append("SOURCE_PIN_OR_TREE_OR_ROOT_NOT_VERIFIED")
    if source["buildInputStatus"] != "CLEAN" or source["indexVisibility"] != "VISIBLE":
        blockers.append("SOURCE_CLEANLINESS_OR_INDEX_VISIBILITY_NOT_VERIFIED")
    if any(not value.get("regularFile") for value in source["requiredFileMetadata"].values()):
        blockers.append("REQUIRED_SOURCE_FILE_METADATA_NOT_VERIFIED")
    if not packet["tools"]["sdkHeaderPresent"] or not packet["tools"]["compilerFilePresent"]:
        blockers.append("SDK_OR_COMPILER_LOCATION_NOT_VERIFIED")
    for name, value in packet["directories"].items():
        if not (value.get("directory") and value.get("privateOperatorOwned") and value.get("writableAndSearchable")):
            blockers.append("DIRECTORY_REQUIRES_REVIEW: " + name)
    if packet["proposedBuildOutput"]["metadata"]["status"] != "MISSING":
        blockers.append("PROPOSED_BUILD_OUTPUT_NOT_CONFIRMED_NEW")
    packet["buildPrerequisiteFindings"] = blockers
    packet["status"] = "INFORMATION_ONLY_NOT_APPROVAL"
    return packet


if __name__ == "__main__":
    try:
        print(json.dumps(collect(), indent=2))
    except Exception:
        print(json.dumps({"status": "COLLECTION_FAILED", "productionReady": False,
                          "authority": "NOT_GRANTED_BY_THIS_REPORT", "rawErrorsWithheld": True}))
        raise SystemExit(1)

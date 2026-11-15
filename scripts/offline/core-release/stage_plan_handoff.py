"""One fixed, separately approved tool-staging attempt, then a read-only plan."""
import hashlib
import json
import os
from pathlib import Path
import platform
import selectors
import signal
import stat
import subprocess
import time

RECEIPT_LIMIT = 32 * 1024**2
NODE_LIMIT = 128 * 1024**2
SOURCE_METADATA_LIMIT = 16 * 1024**2


class Refusal(Exception):
    pass


def need(value, reason):
    if not value:
        raise Refusal(reason)


def execute(home, payload, *, native_check=True, run=None):
    result = {
        "schema": "gp.mac-hub.stage-tools-and-plan.v1",
        "status": "TOOL_STAGING_AND_PLAN_STOPPED",
        "packageManagerExecuted": False, "applicationExecuted": False,
        "dependencyMaterializationPerformed": False, "networkRequested": False,
        "signingPerformed": False, "keychainAccessed": False,
        "servicesChanged": False, "releaseReady": False,
        "attemptClaimed": False,
        "privateNodeStarted": False,
    }
    stage = None
    try:
        need(payload["authority"] == "APPROVED_SINGLE_TOOL_STAGE_AND_READ_ONLY_PLAN",
             "EXACT_OPERATION_APPROVAL_NOT_GRANTED")
        need(not native_check or (platform.system() == "Darwin" and
             platform.machine() == "arm64" and os.getuid() != 0), "NON_ROOT_ARM64_MAC_REQUIRED")
        home = Path(home)
        need(home.is_absolute() and home.resolve() == home, "REAL_HOME_REQUIRED")
        uid = os.getuid()

        def metadata(p):
            for parent in reversed([p, *p.parents]):
                if parent == home or home in parent.parents:
                    s = parent.lstat()
                    if parent == p:
                        need(stat.S_ISREG(s.st_mode) and s.st_uid == uid and
                             s.st_nlink == 1 and not s.st_mode & 0o022, "UNSAFE_INPUT_FILE")
                    else:
                        need(stat.S_ISDIR(s.st_mode) and s.st_uid == uid and
                             not s.st_mode & 0o022, "UNSAFE_INPUT_DIRECTORY")
            return p.lstat()

        def read(rel, pin, maximum, role):
            result["inputCheck"] = {"role": role}
            p = home / rel
            before = metadata(p)
            result["inputCheck"].update(observedBytes=before.st_size, maximumBytes=maximum)
            need(before.st_size <= maximum, "INPUT_SIZE_LIMIT")
            fd = os.open(p, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
            digest, count = hashlib.sha256(), 0
            try:
                opened = os.fstat(fd)
                need((opened.st_dev, opened.st_ino) == (before.st_dev, before.st_ino), "INPUT_REPLACED")
                while True:
                    raw = os.read(fd, 1024 * 1024)
                    if not raw:
                        break
                    count += len(raw)
                    need(count <= before.st_size, "INPUT_GREW")
                    digest.update(raw)
                after = os.fstat(fd)
                current = metadata(p)
                fields = lambda s: (s.st_dev, s.st_ino, s.st_size, s.st_mtime_ns, s.st_ctime_ns, s.st_mode)
                need(count == before.st_size and fields(after) == fields(before) == fields(current),
                     "INPUT_CHANGED")
            finally:
                os.close(fd)
            need(digest.hexdigest() == pin, "INPUT_HASH_MISMATCH")
            result.pop("inputCheck", None)

        pins = payload["pins"]
        source = home / "GuardianPosseHub-twelve-ccbab141b6e1-review"
        build = home / "GuardianPosseHub-isolated-build.v8Lsk5"
        runtime = home / "GuardianPosse-Node-build-runtime.6xeq0wn6"
        node = runtime / "node"
        node_receipt = runtime / "qualification-receipt.json"
        read(str(node.relative_to(home)), pins["node"], NODE_LIMIT, "QUALIFIED_NODE_BINARY")
        read(str(node_receipt.relative_to(home)), pins["nodeReceipt"],
             RECEIPT_LIMIT, "NODE_QUALIFICATION_RECEIPT")
        read(str((build / "build-receipt.json").relative_to(home)), pins["buildReceipt"],
             RECEIPT_LIMIT, "RETAINED_BUILD_RECEIPT")
        for name, pin in pins["sourceFiles"].items():
            read(str((source / name).relative_to(home)), pin, SOURCE_METADATA_LIMIT,
                 "SOURCE_METADATA:" + name)
        # Fixed attempt folder is the durable one-use claim. Never delete/reuse it.
        stage = home / "GuardianPosse-release-input-plan.ccbab141b6e1"
        stage.mkdir(mode=0o700)
        result.update(attemptClaimed=True, attemptFolder="~/" + stage.name,
                      nodeSignatureProbeRepeated=False)
        procedure = stage / "procedure"
        for name, entry in payload["files"].items():
            need(not name.startswith("/") and all(p not in ("", ".", "..") for p in name.split("/")),
                 "UNSAFE_HANDOFF_PATH")
            raw = entry["text"].encode()
            need(hashlib.sha256(raw).hexdigest() == entry["sha256"], "PROCEDURE_HASH_MISMATCH")
            p = procedure / name
            p.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
            with p.open("xb") as f:
                os.fchmod(f.fileno(), 0o600)
                f.write(raw)
        (stage / "tmp").mkdir(mode=0o700)
        base = procedure / "scripts/offline/core-release"
        review = base / "PNPM_TOOL_REVIEW.json"
        policy = base / "RETAINED_BUILD_DEPENDENCY_POLICY_APPROVED.json"
        env = {
            "PATH": "/usr/bin:/bin:/usr/sbin:/sbin", "HOME": str(home),
            "TMPDIR": str(stage / "tmp"), "LC_ALL": "C", "LANG": "C",
            "GIT_CONFIG_GLOBAL": "/dev/null", "GIT_CONFIG_NOSYSTEM": "1",
            "GIT_OPTIONAL_LOCKS": "0", "GIT_TERMINAL_PROMPT": "0",
        }

        def launch(script, args, label):
            result["phase"] = label
            argv = [str(node), "--no-addons", "--no-global-search-paths", "--disable-proto=throw",
                    str(base / script), *map(str, args)]
            if run is not None:
                return run(argv, env, stage, label)
            # Bound output and time; terminate the private process group without retries.
            read(str(node.relative_to(home)), pins["node"], NODE_LIMIT, "QUALIFIED_NODE_BINARY")
            child = subprocess.Popen(argv, cwd=procedure, env=env, stdin=subprocess.DEVNULL,
                                     stdout=subprocess.PIPE, stderr=subprocess.PIPE, start_new_session=True)
            result["privateNodeStarted"] = True
            selector, output, count = selectors.DefaultSelector(), {1: bytearray(), 2: bytearray()}, 0
            deadline = time.monotonic() + 300
            try:
                for stream, key in ((child.stdout, 1), (child.stderr, 2)):
                    selector.register(stream, selectors.EVENT_READ, key)
                while selector.get_map():
                    need(time.monotonic() <= deadline, "PLAN_PROCESS_TIMEOUT")
                    for key, _ in selector.select(timeout=0.2):
                        chunk = os.read(key.fileobj.fileno(), 65536)
                        if not chunk:
                            selector.unregister(key.fileobj)
                        else:
                            count += len(chunk)
                            need(count <= 2 * 1024**2, "PLAN_PROCESS_OUTPUT_LIMIT")
                            output[key.data].extend(chunk)
                need(child.wait(timeout=max(1, deadline - time.monotonic())) == 0, "PLAN_PROCESS_REFUSED")
                return json.loads(bytes(output[1]))
            finally:
                try:
                    os.killpg(child.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                try:
                    child.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    raise Refusal("PLAN_PROCESS_TERMINATION_UNKNOWN")
                selector.close()
                child.stdout.close()
                child.stderr.close()
                for key, suffix in ((1, "stdout"), (2, "stderr")):
                    with (stage / (label + "." + suffix + ".log")).open("xb") as f:
                        os.fchmod(f.fileno(), 0o600)
                        f.write(output[key])

        staged = launch("stage-pnpm-build-tool.mjs", [
            "--stage", "--input", home / ".cache/node/corepack/v1/pnpm/10.26.1",
            "--review", review, "--review-sha256", pins["pnpmReview"],
            "--output", stage / "pnpm",
        ], "tool-stage")
        need(staged.get("status") == "REVIEWED_VENDOR_TOOL_STAGED_NOT_NATIVE_QUALIFIED" and
             staged.get("toolExecuted") is False, "TOOL_STAGE_RESULT_INVALID")
        result["toolStage"] = staged
        plan = launch("materialize-production-dependencies.mjs", [
            "--plan", "--source", source, "--expected-source", pins["sourceCommit"],
            "--build-source", build / "source", "--build-records", build,
            "--build-receipt-sha256", pins["buildReceipt"],
            "--pnpm-root", stage / "pnpm", "--pnpm-review", review,
            "--pnpm-review-sha256", pins["pnpmReview"],
            "--node-receipt", node_receipt, "--node-receipt-sha256", pins["nodeReceipt"],
            "--compatibility-policy", policy, "--compatibility-policy-sha256", pins["policy"],
        ], "dependency-plan")
        need(plan.get("status") == "DEPENDENCY_PLAN_NOT_EXECUTED" and
             plan.get("releaseReady") is False and
             plan.get("workspacePolicy", {}).get("approvalRequired") is False,
             "DEPENDENCY_PLAN_RESULT_INVALID")
        result.update(status="PRIVATE_TOOL_STAGED_AND_READ_ONLY_PLAN_COMPLETED_NOT_QUALIFIED",
                      dependencyPlan=plan)
    except (Refusal, OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError) as error:
        result["reason"] = str(error) if isinstance(error, Refusal) else (
            "ATTEMPT_FOLDER_OCCUPIED_PRESERVE_AND_STOP" if isinstance(error, FileExistsError)
            else "STAGING_OR_PLAN_REFUSED_PRESERVE_ATTEMPT")
    if stage is not None and result["attemptClaimed"]:
        with (stage / "stage-and-plan-receipt.json").open("xb") as f:
            os.fchmod(f.fileno(), 0o600)
            f.write((json.dumps(result, indent=2) + "\n").encode())
    return result

"""Locked by default: one future, exact mode-aware connected preparation attempt."""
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

ATTEMPT = "GuardianPosse-production-dependencies-modecopy.ccbab141b6e1"
STAGE = "GuardianPosse-release-input-plan.ccbab141b6e1"
STOPPED = "GuardianPosse-production-dependencies.ccbab141b6e1"
RUNTIME = "GuardianPosse-Node-build-runtime.6xeq0wn6"
CORE = "scripts/offline/core-release/"


class Refusal(Exception):
    pass


def need(ok, reason):
    if not ok:
        raise Refusal(reason)


def prepare(home, payload, *, native_check=True, run=None):
    report = {
        "schema": "gp.mac-hub.mode-copy-connected-preparation.v1",
        "status": "MODE_COPY_PREPARATION_NOT_STARTED",
        "attemptClaimed": False, "privateNodeStarted": False,
        "packageManagerExecutionAttempted": False, "registryDownloadsAuthorized": False,
        "applicationExecuted": False, "servicesChanged": False, "installed": False,
        "signingPerformed": False, "keychainAccessed": False, "nodeSignatureProbeRepeated": False,
        "releaseReady": False,
    }
    receipt = None

    def record():
        if receipt is None:
            return
        fd = os.open(receipt, os.O_WRONLY | os.O_CREAT | os.O_TRUNC | os.O_NOFOLLOW, 0o600)
        with os.fdopen(fd, "w") as out:
            out.write(json.dumps(report, indent=2) + "\n")

    try:
        need(payload["authority"] == "APPROVED_SINGLE_MODE_COPY_CONNECTED_PREPARATION",
             "MODE_COPY_CONNECTED_PREPARATION_NOT_APPROVED")
        need(not native_check or (platform.system() == "Darwin" and platform.machine() == "arm64"
             and os.getuid() != 0), "NON_ROOT_ARM64_MAC_REQUIRED")
        home = Path(home)
        need(home.is_absolute() and home.resolve() == home, "REAL_HOME_REQUIRED")
        total, uid = 0, os.getuid()

        def read(rel, pin=None, *, limit=32 * 1024**2):
            nonlocal total
            need(isinstance(rel, str) and not rel.startswith("/") and
                 all(p not in ("", ".", "..") for p in rel.split("/")), "UNSAFE_INPUT_PATH")
            parent = home
            for part in [None, *rel.split("/")[:-1]]:
                if part is not None:
                    parent /= part
                st = parent.lstat()
                need(stat.S_ISDIR(st.st_mode) and st.st_uid == uid and
                     not st.st_mode & 0o022, "UNSAFE_INPUT_DIRECTORY")
            file = home / rel
            before = file.lstat()
            need(stat.S_ISREG(before.st_mode) and before.st_uid == uid and before.st_nlink == 1
                 and not before.st_mode & 0o022 and before.st_size <= limit, "UNSAFE_INPUT_FILE")
            total += before.st_size
            need(total <= 256 * 1024**2, "PREFLIGHT_READ_LIMIT")
            key = lambda s: (s.st_dev, s.st_ino, s.st_mode, s.st_size, s.st_mtime_ns, s.st_ctime_ns)
            fd = os.open(file, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
            digest, chunks, count = hashlib.sha256(), [], 0
            try:
                need(key(before) == key(os.fstat(fd)), "INPUT_REPLACED")
                while True:
                    raw = os.read(fd, 1024 * 1024)
                    if not raw:
                        break
                    count += len(raw)
                    need(count <= before.st_size, "INPUT_GREW")
                    digest.update(raw)
                    # Only small procedure/receipt data is retained, never the Node binary.
                    if limit <= 32 * 1024**2:
                        chunks.append(raw)
                need(count == before.st_size and key(before) == key(os.fstat(fd)) == key(file.lstat()),
                     "INPUT_CHANGED")
            finally:
                os.close(fd)
            need(pin is None or digest.hexdigest() == pin, "INPUT_HASH_MISMATCH")
            return b"".join(chunks)

        pins = payload["pins"]
        read(STAGE + "/stage-and-plan-receipt.json", pins["precedingPlanReceipt"])
        stopped = json.loads(read(STOPPED + "/dependency-bundle-receipt.json", pins["stoppedReceipt"]))
        need(stopped.get("reason") == "STAGED_SOURCE_DRIFT" and
             stopped.get("sourceCommit") == pins["sourceCommit"], "STOPPED_ATTEMPT_REQUIRED")
        read("GuardianPosseHub-isolated-build.v8Lsk5/build-receipt.json", pins["buildReceipt"])
        read(RUNTIME + "/node", pins["node"], limit=128 * 1024**2)
        read(RUNTIME + "/qualification-receipt.json", pins["nodeReceipt"])
        files = {name: read(STAGE + "/procedure/" + name, pin)
                 for name, pin in payload["historicalFiles"].items()}
        for name, value in payload["newFiles"].items():
            raw = value["text"].encode()
            need(name.startswith(CORE) and not any(p in ("", ".", "..") for p in name.split("/"))
                 and name not in files and len(raw) <= 2 * 1024**2 and
                 hashlib.sha256(raw).hexdigest() == value["sha256"], "NEW_PROCEDURE_BYTES_MISMATCH")
            files[name] = raw
        policy_name = CORE + "DEPENDENCY_EXECUTABLE_MODE_POLICY_APPROVED.json"
        policy = json.loads(files[policy_name])
        need(hashlib.sha256(files[policy_name]).hexdigest() == pins["copyModePolicy"] and
             policy["approval"] == "OPERATOR_APPROVED_EXACT_COMPILED_CLI_COPY_MODE" and
             policy["executionAuthorized"] is False, "APPROVED_POLICY_NOT_EXECUTION_AUTHORITY")
        attempt = home / ATTEMPT
        need(not os.path.lexists(attempt), "ATTEMPT_OCCUPIED_PRESERVE_AND_STOP")
        space = os.statvfs(home)
        need(space.f_bavail * space.f_frsize >= 20 * 1024**3, "TWENTY_GIB_FREE_SPACE_REQUIRED")
        attempt.mkdir(mode=0o700)
        report.update(attemptClaimed=True, attemptFolder="~/" + ATTEMPT,
                      status="MODE_COPY_PROCEDURE_STAGING_STARTED")
        receipt = attempt / "mode-copy-handoff-receipt.json"
        record()
        for name, raw in files.items():
            target = attempt / "procedure" / name
            target.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
            with os.fdopen(os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as out:
                out.write(raw)
        base = attempt / "procedure" / CORE
        old_base = home / STAGE / "procedure" / CORE
        argv = [
            str(home / RUNTIME / "node"), "--no-addons", "--no-global-search-paths",
            "--disable-proto=throw", str(base / "run-compiled-cli-preparation.mjs"),
            "--materialize", "--fetch",
            "--source", str(home / "GuardianPosseHub-twelve-ccbab141b6e1-review"),
            "--expected-source", pins["sourceCommit"],
            "--build-source", str(home / "GuardianPosseHub-isolated-build.v8Lsk5/source"),
            "--build-records", str(home / "GuardianPosseHub-isolated-build.v8Lsk5"),
            "--build-receipt-sha256", pins["buildReceipt"],
            "--pnpm-root", str(home / STAGE / "pnpm"),
            "--pnpm-review", str(old_base / "PNPM_TOOL_REVIEW.json"),
            "--pnpm-review-sha256", pins["pnpmReview"],
            "--node-receipt", str(home / RUNTIME / "qualification-receipt.json"),
            "--node-receipt-sha256", pins["nodeReceipt"],
            "--compatibility-policy", str(old_base / "RETAINED_BUILD_DEPENDENCY_POLICY_APPROVED.json"),
            "--compatibility-policy-sha256", pins["policy"],
            "--copy-mode-policy", str(base / "DEPENDENCY_EXECUTABLE_MODE_POLICY_APPROVED.json"),
            "--copy-mode-policy-sha256", pins["copyModePolicy"],
            "--stopped-receipt", str(home / STOPPED / "dependency-bundle-receipt.json"),
            "--output", str(attempt / "candidate"),
        ]
        env = {"PATH": "/usr/bin:/bin:/usr/sbin:/sbin", "HOME": str(home), "LANG": "C", "LC_ALL": "C",
               "GIT_CONFIG_GLOBAL": "/dev/null", "GIT_CONFIG_NOSYSTEM": "1",
               "GIT_OPTIONAL_LOCKS": "0", "GIT_TERMINAL_PROMPT": "0"}
        report.update(status="MODE_COPY_CONNECTED_PREPARATION_ATTEMPTED_PRESERVE_OUTPUT",
                      registryDownloadsAuthorized=True, packageManagerExecutionAttempted=None,
                      procedureFiles={name: hashlib.sha256(raw).hexdigest() for name, raw in files.items()})
        record()
        if run is not None:
            result = run(argv, env)
        else:
            child = subprocess.Popen(argv, cwd=home, env=env, stdin=subprocess.DEVNULL,
                                     stdout=subprocess.PIPE, stderr=subprocess.PIPE, start_new_session=True)
            report["privateNodeStarted"] = True
            record()
            streams, chunks, count = selectors.DefaultSelector(), {1: bytearray(), 2: bytearray()}, 0
            deadline = time.monotonic() + 1500
            try:
                for stream, number in ((child.stdout, 1), (child.stderr, 2)):
                    streams.register(stream, selectors.EVENT_READ, number)
                while streams.get_map():
                    need(time.monotonic() <= deadline, "PREPARATION_TIMEOUT_PRESERVE_OUTPUT")
                    for key, _ in streams.select(0.2):
                        raw = os.read(key.fileobj.fileno(), 65536)
                        if not raw:
                            streams.unregister(key.fileobj)
                        else:
                            count += len(raw)
                            need(count <= 2 * 1024**2, "PREPARATION_OUTPUT_LIMIT_PRESERVE_OUTPUT")
                            chunks[key.data].extend(raw)
                code = child.wait(timeout=max(1, deadline - time.monotonic()))
                need(code == 0, "PRODUCER_REFUSED_PRESERVE_OUTPUT")
                result = json.loads(bytes(chunks[1]))
            finally:
                if child.poll() is None:
                    report["interruptedTermination"] = "ENTRY_STOP_REQUESTED_DESCENDANTS_NOT_VERIFIED"
                    try:
                        try:
                            os.killpg(child.pid, signal.SIGTERM)
                        except ProcessLookupError:
                            pass
                        child.wait(timeout=8)
                        report["interruptedTermination"] = "COOPERATIVE_ENTRY_EXIT"
                    except subprocess.TimeoutExpired:
                        report["interruptedTermination"] = "FORCED_ENTRY_EXIT_DESCENDANTS_NOT_VERIFIED"
                        os.killpg(child.pid, signal.SIGKILL)
                        child.wait(timeout=5)
                streams.close()
                child.stdout.close()
                child.stderr.close()
        need(result.get("status") == "MODE_AWARE_DEPENDENCY_CANDIDATE_NOT_QUALIFIED" and
             result.get("releaseReady") is False and result.get("originalRetainedInputsReverification") == "PASS"
             and result.get("applicationExecuted") is False, "UNEXPECTED_RESULT_PRESERVE_OUTPUT")
        report.update(status="MODE_COPY_DEPENDENCY_CANDIDATE_CREATED_NOT_QUALIFIED",
                      producerReceipt=result, packageManagerExecutionAttempted=result.get("packageManagerExecutionAttempted"))
    except (Refusal, OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError, KeyboardInterrupt) as error:
        report["reason"] = str(error) if isinstance(error, Refusal) else "MODE_COPY_PREPARATION_STOPPED_PRESERVE_OUTPUT"
        if receipt is not None:
            try:
                file = home / ATTEMPT / "candidate/copy-mode-preparation-receipt.json"
                # Read only the known new receipt, not private deployment logs.
                raw = read(str(file.relative_to(home)))
                report["producerReceipt"] = json.loads(raw)
                report["packageManagerExecutionAttempted"] = report["producerReceipt"].get("packageManagerExecutionAttempted")
            except (OSError, Refusal, ValueError, KeyError):
                pass
        if not report["privateNodeStarted"] and run is None:
            report["packageManagerExecutionAttempted"] = False
    try:
        record()
    except OSError:
        report["handoffReceiptWriteFailed"] = True
    return report

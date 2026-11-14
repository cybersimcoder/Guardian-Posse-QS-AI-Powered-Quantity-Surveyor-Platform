"""Authorize only a separately approved connected dependency-candidate attempt."""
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


class Refusal(Exception):
    pass


def need(value, reason):
    if not value:
        raise Refusal(reason)


def prepare(home, payload, *, native_check=True, run=None):
    report = {
        "schema": "gp.mac-hub.connected-dependency-preparation.v1",
        "status": "DEPENDENCY_PREPARATION_NOT_STARTED",
        "privateNodeStarted": False, "packageManagerExecutionAttempted": False,
        "registryDownloadsAuthorized": False, "applicationExecuted": False,
        "signingPerformed": False, "servicesChanged": False, "installed": False,
        "releaseReady": False,
    }
    try:
        need(payload["authority"] == "APPROVED_SINGLE_CONNECTED_DEPENDENCY_PREPARATION",
             "CONNECTED_DEPENDENCY_PREPARATION_NOT_APPROVED")
        need(not native_check or (platform.system() == "Darwin" and
             platform.machine() == "arm64" and os.getuid() != 0), "NON_ROOT_ARM64_MAC_REQUIRED")
        home = Path(home)
        need(home.is_absolute() and home.resolve() == home, "REAL_HOME_REQUIRED")
        uid, total = os.getuid(), 0

        def read(rel, pin=None, capture=False, limit=32 * 1024**2):
            nonlocal total
            need(not rel.startswith("/") and
                 all(p not in ("", ".", "..") for p in rel.split("/")), "UNSAFE_INPUT_PATH")
            p = home
            for part in [None, *rel.split("/")[:-1]]:
                if part is not None:
                    p /= part
                s = p.lstat()
                need(stat.S_ISDIR(s.st_mode) and s.st_uid == uid and
                     not s.st_mode & 0o022, "UNSAFE_INPUT_DIRECTORY")
            p = home / rel
            before = p.lstat()
            need(stat.S_ISREG(before.st_mode) and before.st_uid == uid and before.st_nlink == 1 and
                 not before.st_mode & 0o022 and before.st_size <= limit, "UNSAFE_INPUT_FILE")
            total += before.st_size
            need(total <= 256 * 1024**2, "PREFLIGHT_READ_LIMIT")
            fd = os.open(p, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
            digest, chunks, count = hashlib.sha256(), [], 0
            key = lambda s: (s.st_dev, s.st_ino, s.st_size, s.st_mtime_ns, s.st_ctime_ns, s.st_mode)
            try:
                need(key(os.fstat(fd)) == key(before), "INPUT_REPLACED")
                while True:
                    raw = os.read(fd, 1024 * 1024)
                    if not raw:
                        break
                    count += len(raw)
                    need(count <= before.st_size, "INPUT_GREW")
                    digest.update(raw)
                    if capture:
                        chunks.append(raw)
                need(count == before.st_size and key(os.fstat(fd)) == key(before) == key(p.lstat()),
                     "INPUT_CHANGED")
            finally:
                os.close(fd)
            need(pin is None or digest.hexdigest() == pin, "INPUT_HASH_MISMATCH")
            return b"".join(chunks), digest.hexdigest()

        stage = "GuardianPosse-release-input-plan.ccbab141b6e1"
        raw, plan_receipt_pin = read(stage + "/stage-and-plan-receipt.json", capture=True)
        observation = json.loads(raw)
        semantic = hashlib.sha256(json.dumps(observation, sort_keys=True,
                                             separators=(",", ":")).encode()).hexdigest()
        need(semantic == payload["precedingPlanObservationSha256"], "PRECEDING_PLAN_OBSERVATION_MISMATCH")
        need(observation.get("status") == "PRIVATE_TOOL_STAGED_AND_READ_ONLY_PLAN_COMPLETED_NOT_QUALIFIED"
             and observation.get("attemptClaimed") is True, "COMPLETED_PRECEDING_PLAN_REQUIRED")
        report["precedingPlanReceiptSha256"] = plan_receipt_pin
        for name, pin in payload["procedureFiles"].items():
            read(stage + "/procedure/" + name, pin)
        runtime = "GuardianPosse-Node-build-runtime.6xeq0wn6"
        read(runtime + "/node", payload["pins"]["node"], limit=128 * 1024**2)
        read(runtime + "/qualification-receipt.json", payload["pins"]["nodeReceipt"])
        output = home / "GuardianPosse-production-dependencies.ccbab141b6e1"
        need(not os.path.lexists(output), "OUTPUT_OCCUPIED_PRESERVE_AND_STOP")
        space = os.statvfs(home)
        need(space.f_bavail * space.f_frsize >= 10 * 1024**3, "TEN_GIB_FREE_SPACE_REQUIRED")
        base = home / stage / "procedure/scripts/offline/core-release"
        pins = payload["pins"]
        argv = [
            str(home / runtime / "node"), "--no-addons", "--no-global-search-paths",
            "--disable-proto=throw", str(base / "materialize-production-dependencies.mjs"),
            "--materialize", "--fetch",
            "--source", str(home / "GuardianPosseHub-twelve-ccbab141b6e1-review"),
            "--expected-source", pins["sourceCommit"],
            "--build-source", str(home / "GuardianPosseHub-isolated-build.v8Lsk5/source"),
            "--build-records", str(home / "GuardianPosseHub-isolated-build.v8Lsk5"),
            "--build-receipt-sha256", pins["buildReceipt"],
            "--pnpm-root", str(home / stage / "pnpm"),
            "--pnpm-review", str(base / "PNPM_TOOL_REVIEW.json"),
            "--pnpm-review-sha256", pins["pnpmReview"],
            "--node-receipt", str(home / runtime / "qualification-receipt.json"),
            "--node-receipt-sha256", pins["nodeReceipt"],
            "--compatibility-policy", str(base / "RETAINED_BUILD_DEPENDENCY_POLICY_APPROVED.json"),
            "--compatibility-policy-sha256", pins["policy"],
            "--output", str(output),
        ]
        env = {
            "PATH": "/usr/bin:/bin:/usr/sbin:/sbin", "HOME": str(home),
            "LC_ALL": "C", "LANG": "C", "GIT_CONFIG_GLOBAL": "/dev/null",
            "GIT_CONFIG_NOSYSTEM": "1", "GIT_OPTIONAL_LOCKS": "0", "GIT_TERMINAL_PROMPT": "0",
        }
        report.update(status="CONNECTED_PREPARATION_ATTEMPTED_PRESERVE_OUTPUT",
                      registryDownloadsAuthorized=True, packageManagerExecutionAttempted=None,
                      candidateFolder="~/" + output.name)
        if run is not None:
            result = run(argv, env)
        else:
            child = subprocess.Popen(argv, cwd=home, env=env, stdin=subprocess.DEVNULL,
                                     stdout=subprocess.PIPE, stderr=subprocess.PIPE, start_new_session=True)
            report["privateNodeStarted"] = True
            streams, chunks, count = selectors.DefaultSelector(), {1: bytearray(), 2: bytearray()}, 0
            deadline = time.monotonic() + 1500
            try:
                for stream, key in ((child.stdout, 1), (child.stderr, 2)):
                    streams.register(stream, selectors.EVENT_READ, key)
                while streams.get_map():
                    need(time.monotonic() <= deadline, "PREPARATION_TIMEOUT_PRESERVE_OUTPUT")
                    for key, _ in streams.select(0.2):
                        data = os.read(key.fileobj.fileno(), 65536)
                        if not data:
                            streams.unregister(key.fileobj)
                        else:
                            count += len(data)
                            need(count <= 2 * 1024**2, "PREPARATION_OUTPUT_LIMIT_PRESERVE_OUTPUT")
                            chunks[key.data].extend(data)
                code = child.wait(timeout=max(1, deadline - time.monotonic()))
                if code != 0:
                    try:
                        raw, _ = read(output.name + "/dependency-bundle-receipt.json", capture=True)
                        report["producerReceipt"] = json.loads(raw)
                        report["packageManagerExecutionAttempted"] = report["producerReceipt"].get(
                            "pnpmExecutionAttempted")
                    except (OSError, Refusal, ValueError):
                        pass
                    raise Refusal("PRODUCER_REFUSED_PRESERVE_OUTPUT")
                result = json.loads(bytes(chunks[1]))
            finally:
                try:
                    os.killpg(child.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                try:
                    child.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    raise Refusal("PREPARATION_TERMINATION_UNKNOWN")
                streams.close()
                child.stdout.close()
                child.stderr.close()
        need(result.get("status") == "PRODUCTION_DEPENDENCIES_STAGED_NOT_QUALIFIED" and
             result.get("releaseReady") is False and result.get("payloadExecuted") is False,
             "UNEXPECTED_PRODUCER_RESULT_PRESERVE_OUTPUT")
        report.update(status="DEPENDENCY_CANDIDATE_CREATED_NOT_QUALIFIED", producerReceipt=result,
                      packageManagerExecutionAttempted=result.get("pnpmExecutionAttempted"))
    except (Refusal, OSError, ValueError, KeyError, TypeError, subprocess.SubprocessError) as error:
        report["reason"] = str(error) if isinstance(error, Refusal) else "PREPARATION_STOPPED_PRESERVE_OUTPUT"
    return report

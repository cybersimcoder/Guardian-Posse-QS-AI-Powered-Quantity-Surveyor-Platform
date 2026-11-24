#!/usr/bin/env python3
"""Bound one unsigned candidate self-test; retain private local evidence, never install."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import selectors
import signal
import stat
import subprocess
import time

EXPECTED_RESULT = {
    "schema": "gp.rtos.mac.host-service.v1",
    "readiness": "NOT_READY",
    "mode": "idle-host-candidate",
    "codecSelfTest": "passed",
    "hubAdapter": "not_connected",
    "governedActions": False,
    "targetRtosReady": False,
}
OUTPUT_LIMIT = 16384
BINARY_LIMIT = 20_000_000


def exclusive_file(path, data, mode=0o600):
    fd = os.open(str(path), os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, mode)
    with os.fdopen(fd, "wb") as stream:
        stream.write(data)
        stream.flush()
        os.fsync(stream.fileno())


def group_members(pgid):
    """Read only PID/group/state, not commands, environment or unrelated identities."""
    result = subprocess.run(
        ["/bin/ps", "-axo", "pid=,pgid=,stat="],
        stdin=subprocess.DEVNULL, capture_output=True, timeout=0.5,
        env={"PATH": "/usr/bin:/bin", "LC_ALL": "C"}, check=True,
    )
    if len(result.stdout) > 2_000_000:
        raise ValueError("process_observation_limit")
    members = []
    for line in result.stdout.decode("ascii").splitlines():
        fields = line.split()
        if len(fields) != 3:
            raise ValueError("process_observation_invalid")
        pid, group = int(fields[0]), int(fields[1])
        if group == pgid:
            members.append({"pid": pid, "state": fields[2]})
    return members


def live_members(members):
    return [row for row in members if not row["state"].startswith("Z")]


def parse_result(raw):
    if not raw or len(raw) > OUTPUT_LIMIT:
        raise ValueError("self_test_result_size_invalid")

    def unique_pairs(pairs):
        result = {}
        for key, value in pairs:
            if key in result:
                raise ValueError("duplicate_result_key")
            result[key] = value
        return result

    try:
        value = json.loads(raw.decode("utf8"), object_pairs_hook=unique_pairs)
    except RecursionError as error:
        # Bounded bytes can still contain enough nesting to exhaust the JSON
        # decoder. Retain a terminal rejection rather than losing the report.
        raise ValueError("self_test_result_nesting_invalid") from error
    if (type(value) is not dict or set(value) != set(EXPECTED_RESULT) or
            any(type(value[key]) is not type(expected) or value[key] != expected
                for key, expected in EXPECTED_RESULT.items())):
        raise ValueError("self_test_result_invalid")
    return value


def failure_diagnostic(stage, error):
    """Fixed-size metadata only: never retain messages, commands or tracebacks."""
    number = getattr(error, "errno", None)
    code = getattr(error, "returncode", None)
    timeout = getattr(error, "timeout", None)
    return {
        "stage": stage[:64] if type(stage) is str else "unknown",
        "exceptionType": type(error).__name__[:64],
        "errno": number if type(number) is int and -(2**31) <= number < 2**31 else None,
        "returnCode": code if type(code) is int and -(2**31) <= code < 2**31 else None,
        "timeoutSeconds": timeout if type(timeout) in (int, float) and 0 <= timeout <= 30 else None,
    }


def supervise(binary, evidence, source_commit, timeout_seconds=10.0,
              grace_seconds=0.5, kill_wait_seconds=2.0, observe=group_members):
    """Process-group supervision only; no claim to contain a hostile session escape."""
    if not 0.05 <= timeout_seconds <= 30 or not 0.01 <= grace_seconds <= 2:
        raise ValueError("invalid_supervision_budget")
    if not 0.05 <= kill_wait_seconds <= 3:
        raise ValueError("invalid_termination_budget")
    if len(source_commit) != 40 or any(c not in "0123456789abcdef" for c in source_commit):
        raise ValueError("full_source_commit_required")
    binary, evidence = Path(binary), Path(evidence)
    parent = evidence.parent
    info = parent.lstat()
    if (not evidence.is_absolute() or parent.resolve() != parent or
            not stat.S_ISDIR(info.st_mode) or info.st_uid != os.getuid() or info.st_mode & 0o077):
        raise ValueError("private_canonical_evidence_parent_required")
    original = binary.lstat()
    if not stat.S_ISREG(original.st_mode) or original.st_size > BINARY_LIMIT:
        raise ValueError("regular_bounded_binary_required")
    with binary.open("rb") as stream:
        payload = stream.read(BINARY_LIMIT + 1)
    if not payload or len(payload) > BINARY_LIMIT:
        raise ValueError("binary_size_invalid")
    # mkdir is exclusive; never adopt an old or symlinked evidence destination.
    evidence.mkdir(mode=0o700)
    snapshot = evidence / "worker.snapshot"
    exclusive_file(snapshot, payload, 0o700)
    digest = hashlib.sha256(payload).hexdigest()
    report = {
        "schema": "gp.rtos.mac.build-self-test.v1",
        "sourceCommit": source_commit, "unsignedBinarySha256": digest,
        "timeoutSeconds": timeout_seconds, "outputLimitPerStream": OUTPUT_LIMIT,
        "workerStarted": False, "passed": False, "reason": "not_started",
        "terminationVerified": False, "terminationScope": "owned-process-group",
        "escapedSessionContainment": "NOT_ESTABLISHED",
        "groupState": "unknown", "exitCode": None, "outputTruncated": False,
        "resultValidated": False, "readiness": "NOT_READY",
        "signing": "NOT_PERFORMED", "installation": "NOT_PERFORMED",
        "physicalQualification": "NOT_ESTABLISHED",
    }
    diagnostics = {
        "schema": "gp.rtos.mac.build-self-test-diagnostics.v1",
        "identityScope": "historical-child-only-not-current-process-authority",
        "workerPid": None, "expectedOwnedPgid": None,
        "supervisionOutcomeBeforeCleanup": None, "reasonBeforeFinalGate": None,
        "supervisionFailure": None, "cleanupFailure": None,
        "cleanupWaitFailure": None, "fallbackFailure": None,
        "cleanupObservationFailures": {"count": 0, "first": None, "last": None},
    }
    report["diagnostics"] = diagnostics
    buffers = {"stdout": bytearray(), "stderr": bytearray()}
    exclusive_file(evidence / "intent.json", (json.dumps({
        "schema": "gp.rtos.mac.build-self-test-intent.v1",
        "sourceCommit": source_commit, "unsignedBinarySha256": digest,
        "status": "PREPARED_NOT_TERMINAL", "readiness": "NOT_READY",
        "timeoutSeconds": timeout_seconds,
    }, sort_keys=True) + "\n").encode())
    raw_streams = {}
    for name in buffers:
        fd = os.open(str(evidence / (name + ".bin")),
                     os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
        raw_streams[name] = os.fdopen(fd, "wb", buffering=0)
    selector = selectors.DefaultSelector()
    child = None
    started = time.monotonic()
    saved_handlers = {}
    interruption_requested = [False]

    def interrupted(signum, _frame):
        # Defer cancellation until Popen has returned its owned child handle.
        # Raising InterruptedError here can also be consumed by selectors as EINTR.
        interruption_requested[0] = True

    def pump(wait=0.02):
        overflow = False
        for key, _ in selector.select(wait):
            chunk = os.read(key.fileobj.fileno(), 4096)
            if not chunk:
                selector.unregister(key.fileobj)
                key.fileobj.close()
                continue
            target = buffers[key.data]
            remaining = OUTPUT_LIMIT - len(target)
            retained = chunk[:remaining]
            target.extend(retained)
            view = memoryview(retained)
            while view:
                written = raw_streams[key.data].write(view)
                if not written:
                    raise OSError("retained_stream_write_failed")
                view = view[written:]
            if len(chunk) > remaining:
                overflow = True
                report["outputTruncated"] = True
        return overflow

    def signal_group(sig):
        # The direct child is never polled/reaped before cleanup. Its PID remains
        # reserved (live or zombie), preventing reuse of the owned PGID.
        # Once wait() has reaped it, that reservation no longer exists. In
        # particular, a later drain/wait failure must not signal a reused PGID.
        # Inspect the cached returncode only: poll() itself would reap the child.
        if child.returncode is not None:
            return
        try:
            os.killpg(child.pid, sig)
        except ProcessLookupError:
            pass

    stage = "install_signal_handlers"
    try:
        for sig in (signal.SIGINT, signal.SIGTERM):
            saved_handlers[sig] = signal.signal(sig, interrupted)
        stage = "spawn_worker"
        child = subprocess.Popen(
            [str(snapshot), "--once"], start_new_session=True,
            stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            cwd=str(evidence), close_fds=True,
            env={"HOME": str(evidence), "TMPDIR": str(evidence),
                 "PATH": "/usr/bin:/bin:/usr/sbin:/sbin", "LC_ALL": "C"},
        )
        report["workerStarted"] = True
        diagnostics["workerPid"] = child.pid
        # start_new_session=True requests PGID=PID. This is a historical binding,
        # not a fresh OS identity observation or permission to signal that ID later.
        diagnostics["expectedOwnedPgid"] = child.pid
        for name in ("stdout", "stderr"):
            stage = "configure_" + name + "_pipe"
            stream = getattr(child, name)
            os.set_blocking(stream.fileno(), False)
            selector.register(stream, selectors.EVENT_READ, name)
        while True:
            if interruption_requested[0]:
                report["reason"] = "supervisor_interrupted"
                break
            if time.monotonic() - started >= timeout_seconds:
                report["reason"] = "self_test_timeout"
                break
            stage = "drain_worker_output"
            if pump():
                report["reason"] = "self_test_output_limit"
                break
            stage = "observe_owned_group"
            members = observe(child.pid)
            live = live_members(members)
            if not live:
                report["reason"] = "worker_exited"
                break
            if not any(row["pid"] == child.pid for row in live):
                report["reason"] = "descendants_survived_leader"
                break
    except KeyboardInterrupt as error:
        diagnostics["supervisionFailure"] = failure_diagnostic(stage, error)
        report["reason"] = "supervisor_interrupted"
    except Exception as error:
        diagnostics["supervisionFailure"] = failure_diagnostic(stage, error)
        report["reason"] = "spawn_or_observation_failed"
    finally:
        diagnostics["supervisionOutcomeBeforeCleanup"] = report["reason"]
        # Repeated interrupts cannot interrupt bounded cleanup. SIGKILL or host
        # loss remains outside this local supervisor's evidence guarantee.
        for sig in saved_handlers:
            signal.signal(sig, signal.SIG_IGN)
        if child is not None:
            cleanup_stage = "signal_term"
            try:
                signal_group(signal.SIGTERM)
                term_sent = time.monotonic()
                cleanup_deadline = term_sent + grace_seconds + kill_wait_seconds
                killed = False
                last_members = None
                while time.monotonic() < cleanup_deadline:
                    cleanup_stage = "drain_cleanup_output"
                    pump()
                    try:
                        cleanup_stage = "observe_cleanup_group"
                        last_members = observe(child.pid)
                    except Exception as error:
                        observations = diagnostics["cleanupObservationFailures"]
                        detail = failure_diagnostic(cleanup_stage, error)
                        observations["count"] += 1
                        if observations["first"] is None:
                            observations["first"] = detail
                        observations["last"] = detail
                        last_members = None
                    if last_members is not None and not live_members(last_members):
                        break
                    if not killed and time.monotonic() - term_sent >= grace_seconds:
                        cleanup_stage = "signal_kill_escalation"
                        signal_group(signal.SIGKILL)
                        killed = True
                report["killEscalated"] = killed
                if last_members is not None and not live_members(last_members):
                    report["groupState"] = "zombies_only" if last_members else "absent"
                    cleanup_stage = "wait_direct_child"
                    child.wait(timeout=0.2)
                    report["exitCode"] = child.returncode
                    drain_deadline = time.monotonic() + 0.2
                    while selector.get_map() and time.monotonic() < drain_deadline:
                        cleanup_stage = "drain_after_wait"
                        pump()
                    # Open pipes after the owned group stopped can mean an
                    # escaped writer; never call that verified termination.
                    report["terminationVerified"] = not bool(selector.get_map())
                else:
                    report["groupState"] = "live_or_unobservable"
                    # Final bounded kill attempt; do not silently report stopped.
                    cleanup_stage = "signal_kill_final"
                    signal_group(signal.SIGKILL)
                    try:
                        cleanup_stage = "wait_final"
                        child.wait(timeout=0.2)
                        report["exitCode"] = child.returncode
                    except subprocess.TimeoutExpired as error:
                        diagnostics["cleanupWaitFailure"] = failure_diagnostic(cleanup_stage, error)
            except Exception as error:
                diagnostics["cleanupFailure"] = failure_diagnostic(cleanup_stage, error)
                report["groupState"] = "cleanup_failed"
                report["terminationVerified"] = False
                fallback_stage = "signal_kill_fallback"
                try:
                    signal_group(signal.SIGKILL)
                    fallback_stage = "wait_fallback"
                    child.wait(timeout=0.2)
                    report["exitCode"] = child.returncode
                except (OSError, subprocess.TimeoutExpired) as error:
                    diagnostics["fallbackFailure"] = failure_diagnostic(fallback_stage, error)
        for key in list(selector.get_map().values()):
            key.fileobj.close()
        selector.close()
        for sig, handler in saved_handlers.items():
            signal.signal(sig, handler)
    report["durationMs"] = round((time.monotonic() - started) * 1000, 3)
    try:
        fd = os.open(str(snapshot), os.O_RDONLY | os.O_NOFOLLOW)
        with os.fdopen(fd, "rb") as stream:
            current = stream.read(BINARY_LIMIT + 1)
        report["binaryUnchanged"] = hashlib.sha256(current).hexdigest() == digest
    except OSError:
        report["binaryUnchanged"] = False
    if report["reason"] == "worker_exited":
        try:
            parse_result(bytes(buffers["stdout"]))
            report["resultValidated"] = True
        except (ValueError, UnicodeError):
            report["reason"] = "self_test_result_invalid"
        if report["exitCode"] != 0:
            report["reason"] = "self_test_nonzero_exit"
    diagnostics["reasonBeforeFinalGate"] = report["reason"]
    if not report["terminationVerified"]:
        report["reason"] = "process_termination_unknown"
    elif report["outputTruncated"]:
        report["reason"] = "self_test_output_limit"
    elif not report["binaryUnchanged"]:
        report["reason"] = "snapshot_changed"
    report["passed"] = (
        report["reason"] == "worker_exited" and report["exitCode"] == 0 and
        report["terminationVerified"] and report["resultValidated"] and
        report["binaryUnchanged"] and not report["outputTruncated"]
    )
    if report["passed"]:
        report["reason"] = "self_test_passed"
    for name, raw in buffers.items():
        raw_streams[name].flush()
        os.fsync(raw_streams[name].fileno())
        raw_streams[name].close()
        report[name + "Sha256"] = hashlib.sha256(raw).hexdigest()
        report[name + "Bytes"] = len(raw)
    exclusive_file(
        evidence / "result.json",
        (json.dumps(report, sort_keys=True, indent=2) + "\n").encode(),
    )
    directory_fd = os.open(str(evidence), os.O_RDONLY)
    try:
        os.fsync(directory_fd)
    finally:
        os.close(directory_fd)
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--binary", required=True)
    parser.add_argument("--evidence", required=True)
    parser.add_argument("--source-commit", required=True)
    args = parser.parse_args()
    try:
        report = supervise(args.binary, args.evidence, args.source_commit)
    except (ValueError, OSError, subprocess.SubprocessError):
        parser.exit(1, "Self-test blocked or evidence write failed; preserve any evidence folder.\n")
    print(json.dumps({"passed": report["passed"], "reason": report["reason"],
                      "terminationVerified": report["terminationVerified"],
                      "evidence": args.evidence, "readiness": "NOT_READY",
                      "diagnostics": report["diagnostics"]}))
    return 0 if report["passed"] else 2


if __name__ == "__main__":
    raise SystemExit(main())

#!/usr/bin/env python3
"""Operator-approved, unsigned six-minute native observation; never active testing."""
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import shlex
import signal
import subprocess
import time
import uuid

UNIT = "gp-pentest-pi.service"
PIN = "f9b4755e9e782f75f03da8c94b045aca8256f466ff9a122379a5fbe0ca3b9655"
SOURCE = Path("/opt/gp-pentest-pi/agent.js")
CAPTURES = Path("/var/gp/pcap")
SECONDS = 360


def run(*args):
    result = subprocess.run(args, capture_output=True, text=True, timeout=20)
    if result.returncode:
        raise RuntimeError("Local command failed; raw diagnostics withheld")
    return result.stdout


def state():
    text = run("/usr/bin/systemctl", "show", UNIT, "--no-pager",
               "--property=ActiveState,SubState,MainPID,NRestarts,ExecStart,KillMode,ControlGroup")
    return dict(line.split("=", 1) for line in text.splitlines() if "=" in line)


def source_pin():
    if SOURCE.is_symlink() or not SOURCE.is_file() or SOURCE.stat().st_size > 2_097_152:
        raise ValueError("Unexpected agent source")
    if hashlib.sha256(SOURCE.read_bytes()).hexdigest() != PIN:
        raise ValueError("Installed source pin mismatch")


def capture_processes():
    result = subprocess.run(["/usr/bin/pgrep", "-x", "tcpdump|dumpcap|tshark"],
                            capture_output=True, text=True, timeout=5)
    if result.returncode == 1 and not result.stdout.strip():
        return False
    if result.returncode == 0:
        return True
    raise RuntimeError("Capture-process observation unavailable")


def snapshot():
    if CAPTURES.is_symlink():
        raise ValueError("Capture directory is a symlink; manual scope review required")
    if not CAPTURES.exists():
        return None
    if not CAPTURES.is_dir():
        raise ValueError("Unexpected capture path")
    entries = {}
    def walk_error(_error):
        raise RuntimeError("Capture metadata observation unavailable")
    for root, dirs, files in os.walk(CAPTURES, followlinks=False, onerror=walk_error):
        for name in dirs + files:
            path = Path(root) / name
            item = path.lstat()
            entries[str(path)] = (item.st_dev, item.st_ino, item.st_mode,
                                  item.st_size, item.st_mtime_ns, item.st_ctime_ns)
            if len(entries) > 5000:
                raise ValueError("Capture metadata scope exceeds 5000 entries")
    return entries


def group_empty(group):
    if not group or not group.startswith("/") or ".." in group.split("/"):
        return False
    root = Path("/sys/fs/cgroup" + group)
    try:
        events = dict(line.split() for line in (root / "cgroup.events").read_text().splitlines())
        return events.get("populated") == "0"
    except FileNotFoundError:
        return not root.exists()


def unified_cgroups():
    return Path("/sys/fs/cgroup/cgroup.controllers").is_file()


def observe():
    if os.geteuid() != 0 or platform.system() != "Linux" or platform.machine() not in ("aarch64", "arm64"):
        raise ValueError("Run with approved administrator access on Linux ARM64 Pi2")
    if not unified_cgroups():
        raise ValueError("Unified cgroup observation unavailable; no service started")
    source_pin()
    before = state()
    args = re.search(r"argv\[\]=(.*?) ;", before.get("ExecStart", ""))
    executable = re.search(r"\bpath=([^ ;]+)", before.get("ExecStart", ""))
    if not args or shlex.split(args.group(1)) != ["/usr/bin/node", str(SOURCE)] or not executable or executable.group(1) != "/usr/bin/node":
        raise ValueError("Unexpected service entrypoint")
    if (before.get("ActiveState"), before.get("SubState"), before.get("MainPID"), before.get("KillMode")) != ("inactive", "dead", "0", "control-group"):
        raise ValueError("Expected a stopped control-group-supervised pentest service")
    baseline = snapshot()
    if capture_processes():
        raise ValueError("Capture process already present; no service started")
    watchdog = "gp-pi2-readiness-stop-" + uuid.uuid4().hex[:12]
    report = {"status": "INCOMPLETE", "activePentestReady": False,
              "signature": "NOT_PROVIDED", "captureScope": str(CAPTURES),
              "captureDirectoryInitiallyPresent": baseline is not None,
              "hubReporting": "NOT_VERIFIED_BY_THIS_RUN",
              "limits": "Sampled observations; other capture paths/tools and watchdog firing are not verified."}
    report["watchdogUnit"] = watchdog + ".timer"
    armed = False
    attempted = False
    started = None
    group = None
    try:
        # Independent of this console/process; do not disarm until stop is verified.
        armed = True
        run("/usr/bin/systemd-run", "--quiet", "--unit=" + watchdog,
            "--on-active=360s", "--timer-property=AccuracySec=1s",
            "/usr/bin/systemctl", "stop", UNIT)
        run("/usr/bin/systemctl", "is-active", "--quiet", watchdog + ".timer")
        deadline = time.monotonic() + SECONDS
        attempted = True
        started = time.monotonic()
        run("/usr/bin/systemctl", "start", UNIT)
        initial = state()
        group = initial.get("ControlGroup")
        if initial.get("ActiveState") != "active" or initial.get("MainPID", "0") == "0":
            raise ValueError("Readiness agent did not remain active")
        print("Readiness observation started; independent stop timer armed.", flush=True)
        samples = 0
        last_sample = started
        # Leave a five-second margin for the independent stop timer.
        while time.monotonic() < deadline - 5:
            current = state()
            if (current.get("ActiveState"), current.get("MainPID"), current.get("NRestarts")) != ("active", initial.get("MainPID"), initial.get("NRestarts")):
                raise ValueError("Agent exited, restarted or changed process")
            source_pin()
            if capture_processes() or snapshot() != baseline:
                raise ValueError("Capture process or capture metadata change observed")
            current = state()
            if (current.get("ActiveState"), current.get("MainPID"), current.get("NRestarts")) != ("active", initial.get("MainPID"), initial.get("NRestarts")):
                raise ValueError("Agent exited, restarted or changed process")
            last_sample = time.monotonic()
            if last_sample >= deadline:
                raise ValueError("Observation overran its supervised budget")
            samples += 1
            if samples % 12 == 0:
                print("Observed %d seconds." % (time.monotonic() - started), flush=True)
            time.sleep(min(5, max(0, deadline - 5 - time.monotonic())))
        observed = last_sample - started
        if observed < 300:
            raise ValueError("Observation did not cover former five-minute capture interval")
        report.update(status="READINESS_OBSERVATION_PASSED",
                      observedSeconds=round(observed, 1), samples=samples)
    except BaseException as error:
        report["status"] = "BLOCKED_OR_INTERRUPTED"
        report["reason"] = str(error) if isinstance(error, ValueError) else type(error).__name__
    finally:
        if attempted:
            try:
                group = group or state().get("ControlGroup")
            except Exception:
                pass
            try:
                run("/usr/bin/systemctl", "stop", UNIT)
            except Exception:
                report["stopCommand"] = "FAILED_OR_TIMED_OUT"
        try:
            after = state()
            stopped = (after.get("ActiveState"), after.get("SubState"), after.get("MainPID")) == ("inactive", "dead", "0")
            empty = group_empty(group) if attempted else True
        except Exception:
            stopped = False
            empty = False
        report["serviceStopped"] = stopped
        report["observedProcessGroupEmpty"] = empty
        report["watchdog"] = watchdog + ".timer" if armed else "NOT_ARMED"
        if stopped and empty and armed:
            try:
                run("/usr/bin/systemctl", "stop", watchdog + ".timer")
                report["watchdog"] = "DISARMED_AFTER_CONFIRMED_STOP"
            except Exception:
                report["watchdog"] = "CLEANUP_UNVERIFIED"
                report["status"] = "WATCHDOG_CLEANUP_UNVERIFIED"
        try:
            report["finalCaptureMetadataUnchanged"] = snapshot() == baseline
            report["finalKnownCaptureProcessPresent"] = capture_processes()
            if not report["finalCaptureMetadataUnchanged"] or report["finalKnownCaptureProcessPresent"]:
                report["status"] = "CAPTURE_OBSERVATION_REQUIRES_REVIEW"
        except Exception:
            report["status"] = "FINAL_CAPTURE_OBSERVATION_UNAVAILABLE"
        try:
            source_pin()
            report["finalSourcePinVerified"] = True
        except Exception:
            report["finalSourcePinVerified"] = False
            report["status"] = "FINAL_SOURCE_PIN_UNVERIFIED"
        if not stopped or not empty:
            report["status"] = "STOP_UNVERIFIED_KEEP_WATCHDOG_ARMED"
    print(json.dumps(report, indent=2), flush=True)
    return 0 if report["status"] == "READINESS_OBSERVATION_PASSED" else 1


if __name__ == "__main__":
    def interrupted(_signal, _frame):
        raise InterruptedError("Console interrupted")
    for signum in (signal.SIGHUP, signal.SIGTERM):
        signal.signal(signum, interrupted)
    try:
        raise SystemExit(observe())
    except Exception as error:
        print(json.dumps({"status": "NOT_STARTED",
                          "reason": str(error) if isinstance(error, ValueError)
                          else type(error).__name__}))
        raise SystemExit(1)

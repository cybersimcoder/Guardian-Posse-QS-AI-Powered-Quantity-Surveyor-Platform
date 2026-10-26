#!/usr/bin/env python3
"""Operator-approved source repair. Never starts/stops units or reads credentials.

Default is read-only verification. --apply changes only the pinned agent source.
This is NOT a signed customer release or active-test admission.
"""
import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import shlex
import stat
import subprocess
import tempfile

UNIT = "gp-pentest-pi.service"
TARGET = Path("/opt/gp-pentest-pi/agent.js")
OLD_SHA256 = "45d74c2cbc5ae3f08e085aed8d94fe611ebb22301b7e2475fdd3cf3f85da0467"
MAX_BYTES = 2 * 1024 * 1024


def digest(data):
    return hashlib.sha256(data).hexdigest()


def read_regular(path):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    try:
        info = os.fstat(fd)
        if not stat.S_ISREG(info.st_mode) or info.st_size > MAX_BYTES:
            raise ValueError("Expected a bounded regular file")
        stream = os.fdopen(fd, "rb")
        fd = None
        with stream:
            data = stream.read(MAX_BYTES + 1)
        if len(data) > MAX_BYTES:
            raise ValueError("File exceeds size limit")
        return data, info
    finally:
        if fd is not None:
            os.close(fd)


def checked(command, **kwargs):
    result = subprocess.run(command, capture_output=True, timeout=15, **kwargs)
    if result.returncode:
        # Never forward subprocess output: config/preload errors can expose secrets.
        raise RuntimeError("Required local command failed")
    return result.stdout


def assert_stopped():
    raw = checked(["/usr/bin/systemctl", "show", UNIT, "--no-pager",
                   "--property=ActiveState,SubState,MainPID,ExecStart"]).decode()
    props = dict(line.split("=", 1) for line in raw.splitlines() if "=" in line)
    if any(props.get(k) != v for k, v in
           (("ActiveState", "inactive"), ("SubState", "dead"), ("MainPID", "0"))):
        raise ValueError("Pentest unit is not confirmed stopped")
    value = props.get("ExecStart", "")
    match = re.search(r"argv\[\]=(.*?) ;", value)
    if not match or shlex.split(match.group(1)) != ["/usr/bin/node", str(TARGET)]:
        raise ValueError("Unexpected unit entrypoint; manual review required")
    executable = re.search(r"\bpath=([^ ;]+)", value)
    if not executable or executable.group(1) != "/usr/bin/node":
        raise ValueError("Unexpected Node executable")


def validate_candidate(data, expected):
    if not re.fullmatch(r"[a-f0-9]{64}", expected) or digest(data) != expected:
        raise ValueError("Candidate digest mismatch")
    # Sanitized environment: no inherited Node preload or service credentials.
    checked(["/usr/bin/node", "--input-type=module", "--check"], input=data, env={})
    output = checked(["/usr/bin/node", "--input-type=module", "-",
                      "--readiness-self-test"], input=data, env={})
    report = json.loads(output)
    if report != {"profile": "readiness-only", "selfTest": "PASS",
                  "activeExecution": False, "automaticCapture": False,
                  "networkRequests": 0}:
        raise ValueError("Unexpected self-test report")


def install_bytes(data, original, info, target=TARGET, backup_root=Path("/var/backups")):
    """Called only after CLI checks. Backup is private and never auto-restored."""
    backup_dir = Path(tempfile.mkdtemp(prefix="gp-pi2-readiness-", dir=backup_root))
    backup = backup_dir / "agent.js.before"
    with backup.open("xb") as stream:
        os.chmod(backup, 0o600)
        stream.write(original)
        stream.flush()
        os.fsync(stream.fileno())
    staged = None
    try:
        fd, staged = tempfile.mkstemp(prefix=".gp-readiness-", suffix=".js", dir=target.parent)
        with os.fdopen(fd, "wb") as stream:
            stream.write(data)
            os.fchown(stream.fileno(), info.st_uid, info.st_gid)
            # Do not preserve setuid/setgid bits on a JavaScript source file.
            os.fchmod(stream.fileno(), stat.S_IMODE(info.st_mode) & 0o777)
            stream.flush()
            os.fsync(stream.fileno())
        # Parse in the target's actual package context as well as module-mode self-test.
        checked(["/usr/bin/node", "--check", staged], env={})
        current, current_info = read_regular(target)
        if digest(current) != digest(original) or current_info.st_ino != info.st_ino:
            raise ValueError("Installed source changed during repair")
        if target == TARGET:
            assert_stopped()
        os.replace(staged, target)
        staged = None
        directory = os.open(target.parent, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(directory)
        finally:
            os.close(directory)
        if digest(read_regular(target)[0]) != digest(data):
            raise RuntimeError("Installed readback mismatch; keep service stopped")
        return str(backup)
    finally:
        if staged is not None:
            os.unlink(staged)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--candidate", type=Path, required=True)
    parser.add_argument("--expected-sha256", required=True)
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    if platform.system() != "Linux" or platform.machine() not in ("aarch64", "arm64"):
        raise ValueError("Run on the intended Linux ARM64 Pi2")
    # Refuse symlinked fixed installation directories.
    if any(path.is_symlink() for path in (TARGET.parent, TARGET.parent.parent)):
        raise ValueError("Symlinked installation directory requires manual review")
    assert_stopped()
    candidate, _ = read_regular(args.candidate)
    original, info = read_regular(TARGET)
    if digest(original) != OLD_SHA256:
        raise ValueError("Installed source differs from the operator-observed baseline")
    if args.apply and os.geteuid() != 0:
        raise ValueError("--apply requires administrator approval")
    validate_candidate(candidate, args.expected_sha256)
    report = {"status": "CHECKED_NOT_APPLIED", "profile": "readiness-only",
              "candidateSha256": digest(candidate), "serviceStarted": False,
              "activePentestReady": False, "signature": "NOT_PROVIDED"}
    if args.apply:
        lock = os.open("/run/lock/gp-pi2-readiness.lock",
                       os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
        try:
            lock_info = os.fstat(lock)
            if not stat.S_ISREG(lock_info.st_mode) or lock_info.st_uid != 0:
                raise ValueError("Unsafe update lock")
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            assert_stopped()
            report["backup"] = install_bytes(candidate, original, info)
            assert_stopped()
            report["status"] = "APPLIED_SERVICE_STILL_STOPPED"
        finally:
            os.close(lock)
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(json.dumps({"status": "BLOCKED", "reason": type(error).__name__,
                          "message": str(error) if isinstance(error, ValueError)
                          else "Local verification failed; keep the service stopped."}))
        raise SystemExit(1)

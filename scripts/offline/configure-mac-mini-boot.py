#!/usr/bin/env python3
"""Review/prepare existing enrolled Edge services for OS boot; never restart them.

This is a next-boot configuration change, not a cold-boot/security acceptance.
The GUI Hub is deliberately out of scope. FileVault may require disk unlock.
"""
import argparse
import contextlib
import fcntl
import hashlib
import json
import os
import pathlib
import plistlib
import pwd
import re
import stat
import subprocess
import sys
import tempfile

LABELS = ("com.guardianposse.edge-heartbeat", "homebrew.mxcl.nginx")
DISCOVERY = "com.guardianposse.edge-discovery"


def digest(data):
    return hashlib.sha256(data).hexdigest()


def regular_bytes(path, owner):
    s = path.lstat()
    if not stat.S_ISREG(s.st_mode) or s.st_uid != owner or s.st_mode & 0o022:
        raise ValueError("unsafe owned service file")
    if s.st_size > 1024 * 1024:
        raise ValueError("oversized service file")
    return path.read_bytes()


def make_plan(home, username, uid, port):
    home = pathlib.Path(home)
    if home.is_symlink() or home.resolve() != home or home.stat().st_uid != uid:
        raise ValueError("unsafe target home")
    if uid == 0 or not 1 <= port <= 65535:
        raise ValueError("non-root owner and reviewed service port required")
    directory = home / "Library/LaunchAgents"
    if directory.is_symlink() or directory.resolve() != directory:
        raise ValueError("unsafe LaunchAgents directory")
    jobs, sources = {}, {}
    for label in LABELS:
        source = directory / (label + ".plist")
        raw = regular_bytes(source, uid)
        job = plistlib.loads(raw)
        allowed = {"Label", "ProgramArguments", "RunAtLoad", "KeepAlive",
                   "EnvironmentVariables", "WorkingDirectory", "StandardOutPath",
                   "StandardErrorPath", "ThrottleInterval", "ProcessType",
                   "ExitTimeOut", "LimitLoadToSessionType"}
        if not isinstance(job, dict) or set(job) - allowed:
            raise ValueError("service options need separate review")
        if job.get("Label") != label:
            raise ValueError("conflicting service label")
        args = job.get("ProgramArguments")
        if not isinstance(args, list) or not args or not all(isinstance(a, str) for a in args):
            raise ValueError("unsupported program arguments")
        program = pathlib.Path(args[0])
        if not program.is_absolute() or program.name not in ("node", "nginx"):
            raise ValueError("unsupported service executable")
        executable = program.resolve(strict=True)
        executable_stat = executable.stat()
        if not executable.is_file() or executable_stat.st_uid not in (0, uid) or executable_stat.st_mode & 0o022:
            raise ValueError("unsafe service executable")
        if label == LABELS[0]:
            script = home / ".guardian-posse-edge/heartbeat.js"
            if script.parent.resolve() != script.parent:
                raise ValueError("symlinked Edge runtime directory")
            if program.name != "node" or args != [str(program), str(script)]:
                raise ValueError("only the existing signed-heartbeat companion is supported")
            sources[str(script)] = digest(regular_bytes(script, uid))
        elif program.name != "nginx":
            raise ValueError("nginx executable mismatch")
        env = job.get("EnvironmentVariables", {})
        if not isinstance(env, dict) or any(k not in ("HOME", "PATH") for k in env):
            raise ValueError("service environment needs separate review; credentials are not copied")
        if job.get("UserName") not in (None, username):
            raise ValueError("foreign service owner")
        if job.get("LimitLoadToSessionType") not in (None, "Aqua"):
            raise ValueError("unsupported session restriction")
        job.pop("LimitLoadToSessionType", None)
        job.update(UserName=username, RunAtLoad=True, KeepAlive=True, ThrottleInterval=10)
        job["EnvironmentVariables"] = {**env, "HOME": str(home)}
        sources[str(source)] = digest(raw)
        jobs[label] = plistlib.dumps(job)
    jobs[DISCOVERY] = plistlib.dumps({
        "Label": DISCOVERY, "UserName": username,
        "ProgramArguments": ["/usr/bin/dns-sd", "-R", "Guardian Posse Mac mini",
                             "_gp-edge._tcp", "local.", str(port), "version=1", "role=edge"],
        "RunAtLoad": True, "KeepAlive": True, "ThrottleInterval": 10,
        "StandardOutPath": "/dev/null", "StandardErrorPath": "/dev/null",
    })
    material = {"uid": uid, "owner": username, "port": port, "sources": sources,
                "jobs": {k: digest(v) for k, v in jobs.items()}}
    return {"uid": uid, "sources": sources, "jobs": jobs,
            "reviewDigest": digest(json.dumps(material, sort_keys=True).encode())}


def disabled_states(run, uid, system=False):
    labels = LABELS + (DISCOVERY,) if system else LABELS
    domain = "system" if system else "gui/" + str(uid)
    result = run(["/bin/launchctl", "print-disabled", domain])
    if result.returncode:
        raise ValueError("cannot inspect GUI disabled states")
    found = re.findall(r'"([^"]+)"\s*=>\s*(true|false)', result.stdout)
    states = dict(found)
    # Absent keys mean the default enabled state, but unknown formats fail closed.
    if "disabled services" not in result.stdout or "{" not in result.stdout:
        raise ValueError("unrecognized launchctl disabled-state format")
    return {label: states.get(label, "false") == "true" for label in labels}


@contextlib.contextmanager
def exclusive_lock(directory):
    directory = pathlib.Path(directory)
    s = directory.lstat()
    if directory.resolve() != directory or not stat.S_ISDIR(s.st_mode) or s.st_uid != os.geteuid() or s.st_mode & 0o077:
        raise ValueError("unsafe private recovery directory")
    fd = os.open(directory / "apply.lock", os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
    try:
        s = os.fstat(fd)
        if not stat.S_ISREG(s.st_mode) or s.st_uid != os.geteuid() or s.st_mode & 0o077:
            raise ValueError("unsafe recovery lock")
        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield
    finally:
        os.close(fd)


def apply_plan(plan, review_digest, root_dir, recovery_dir, run):
    with exclusive_lock(recovery_dir):
        return _apply_plan(plan, review_digest, root_dir, recovery_dir, run)


def _apply_plan(plan, review_digest, root_dir, recovery_dir, run):
    if plan["reviewDigest"] != review_digest:
        raise ValueError("review digest changed; no configuration applied")
    root_dir, recovery_dir = pathlib.Path(root_dir), pathlib.Path(recovery_dir)
    for directory in (root_dir, recovery_dir):
        s = directory.lstat()
        if not stat.S_ISDIR(s.st_mode) or directory.resolve() != directory or s.st_uid != os.geteuid() or s.st_mode & 0o022:
            raise ValueError("unsafe system or recovery directory")
    for label in plan["jobs"]:
        target = root_dir / (label + ".plist")
        if target.exists() or target.is_symlink():
            raise ValueError("occupied system service; migration needs separate review")
        existing = run(["/bin/launchctl", "print", "system/" + label])
        if existing.returncode == 0 or "Could not find service" not in (existing.stderr or ""):
            raise ValueError("system service exists or its absence cannot be established")
    for name, expected in plan["sources"].items():
        if digest(regular_bytes(pathlib.Path(name), plan["uid"])) != expected:
            raise ValueError("source changed during review")
    before = disabled_states(run, plan["uid"])
    before_system = disabled_states(run, plan["uid"], system=True)
    record = recovery_dir / (plan["reviewDigest"] + ".json")
    created, attempted, system_attempted = [], [], []
    recovery = {"uid": plan["uid"], "priorDisabled": before,
                "priorSystemDisabled": before_system,
                "systemFiles": {label: digest(raw) for label, raw in plan["jobs"].items()},
                "state": "preparing"}
    # Exclusive recovery claim prevents two applies using the same reviewed plan.
    with record.open("xb") as stream:
        os.chmod(record, 0o600)
        stream.write(json.dumps(recovery).encode())
        stream.flush()
        os.fsync(stream.fileno())
    try:
        for label, raw in plan["jobs"].items():
            target = root_dir / (label + ".plist")
            # Never leave partially written .plist bytes in launchd's include
            # directory. A hard link publishes complete bytes without overwrite.
            with tempfile.NamedTemporaryFile(dir=root_dir, prefix=".gp-boot-", suffix=".tmp", delete=False) as stream:
                draft = pathlib.Path(stream.name)
                try:
                    stream.write(raw)
                    stream.flush()
                    os.fsync(stream.fileno())
                    os.chmod(draft, 0o644)
                    os.link(draft, target)
                    created.append((target, digest(raw)))
                finally:
                    draft.unlink()
        for label in LABELS:
            attempted.append(label)
            if run(["/bin/launchctl", "disable", f'gui/{plan["uid"]}/{label}']).returncode:
                raise ValueError("next-login suppression failed")
        if not all(disabled_states(run, plan["uid"]).values()):
            raise ValueError("next-login suppression not verified")
        for label in plan["jobs"]:
            system_attempted.append(label)
            if run(["/bin/launchctl", "enable", "system/" + label]).returncode:
                raise ValueError("OS-boot service enable failed")
        if any(disabled_states(run, plan["uid"], system=True).values()):
            raise ValueError("OS-boot enable not verified")
        for name, expected in plan["sources"].items():
            if digest(regular_bytes(pathlib.Path(name), plan["uid"])) != expected:
                raise ValueError("source changed during configuration")
        recovery["state"] = "configured_for_next_os_boot"
    except Exception:
        recovered = True
        for label in system_attempted:
            op = "disable" if before_system[label] else "enable"
            if run(["/bin/launchctl", op, "system/" + label]).returncode:
                recovered = False
        for label in attempted:
            op = "disable" if before[label] else "enable"
            if run(["/bin/launchctl", op, f'gui/{plan["uid"]}/{label}']).returncode:
                recovered = False
        for target, expected in created:
            if target.is_symlink() or not target.is_file() or digest(target.read_bytes()) != expected:
                recovered = False
            else:
                target.unlink()
        try:
            recovered = (recovered and disabled_states(run, plan["uid"]) == before
                         and disabled_states(run, plan["uid"], system=True) == before_system)
        except Exception:
            recovered = False
        recovery["state"] = "recovery_verified" if recovered else "RECOVERY_INCOMPLETE"
        raise
    finally:
        record.write_text(json.dumps(recovery, indent=2) + "\n")
    return {"status": "CONFIGURED_FOR_NEXT_OS_BOOT", "nativeAcceptance": "NOT_VERIFIED",
            "recoveryRecord": str(record), "restartedServices": False}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--owner", default=os.environ.get("SUDO_USER") or pwd.getpwuid(os.getuid()).pw_name)
    parser.add_argument("--port", type=int, required=True, help="reviewed nginx Edge listener port")
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--approve-review-digest", default="")
    args = parser.parse_args()
    if sys.platform != "darwin":
        raise ValueError("native macOS required")
    account = pwd.getpwnam(args.owner)
    if not args.apply and os.geteuid() not in (0, account.pw_uid):
        raise ValueError("inspect only your own service configuration")
    plan = make_plan(account.pw_dir, args.owner, account.pw_uid, args.port)
    if not args.apply:
        print(json.dumps({"status": "REVIEW_ONLY", "reviewDigest": plan["reviewDigest"],
                          "services": list(plan["jobs"]), "changesApplied": False}, indent=2))
        return
    if os.geteuid() != 0 or not args.approve_review_digest:
        raise ValueError("root and explicit approval of the exact review digest required")
    # /var is a standard macOS alias to /private/var; use the canonical path.
    recovery = pathlib.Path("/private/var/db/guardianposse-boot-recovery")
    if not recovery.exists():
        recovery.mkdir(mode=0o700)
    run = lambda argv: subprocess.run(argv, capture_output=True, text=True, timeout=15, check=False)
    print(json.dumps(apply_plan(plan, args.approve_review_digest,
                               "/Library/LaunchDaemons", recovery, run), indent=2))


if __name__ == "__main__":
    try:
        main()
    except Exception:
        print("Boot configuration failed. Review any recovery record in /private/var/db/guardianposse-boot-recovery; no service restart was requested.", file=sys.stderr)
        sys.exit(1)
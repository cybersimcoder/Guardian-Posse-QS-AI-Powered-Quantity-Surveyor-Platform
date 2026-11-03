#!/usr/bin/env python3
"""Native Pi2 upgrade: one managed drop-in, existing telemetry identity preserved."""
import argparse
import fcntl
import grp
import hashlib
import json
import os
from pathlib import Path
import platform
import pwd
import re
import shlex
import stat
import subprocess
import sys

BASE = Path("/opt/gp-pi2-continuous")
STATE = Path("/var/lib/gp-pi2-continuous")
CONFIG = Path("/etc/gp-pi2-continuous")
DROP = Path("/etc/systemd/system/gp-pentest-pi.service.d/90-gp-continuous-capture.conf")
CLI = BASE / "gp-pi2-capture"
UNIT = "gp-pentest-pi.service"
LEGACY = Path("/opt/gp-pentest-pi/agent.js")
PIN = "f9b4755e9e782f75f03da8c94b045aca8256f466ff9a122379a5fbe0ca3b9655"
NAMES = {"agent.py", "policy.py", "capture.py", "writer.py", "verify.py",
         "l2scope.py", "l2frames.py", "l2inventory.py", "l2report.py"}
PHASE = "NO_ACTION"


def checked(args, timeout=30):
    result = subprocess.run(args, capture_output=True, text=True, timeout=timeout,
                            env={"PATH": "/usr/sbin:/usr/bin:/sbin:/bin"})
    if result.returncode:
        raise RuntimeError("LOCAL_COMMAND_FAILED")
    return result.stdout


def directory(path, mode):
    if not path.exists():
        path.mkdir(mode=mode)
    info = path.lstat()
    if (not stat.S_ISDIR(info.st_mode) or info.st_uid != 0 or
            info.st_mode & (0o077 if mode == 0o700 else 0o022)):
        raise ValueError("UNSAFE_INSTALL_DIRECTORY")


def read(path, limit=2 * 1024 * 1024):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as stream:
        info = os.fstat(stream.fileno())
        if (not stat.S_ISREG(info.st_mode) or info.st_uid != 0 or
                info.st_mode & 0o022 or info.st_size > limit):
            raise ValueError("UNSAFE_INSTALL_FILE")
        value = stream.read(limit + 1)
    if len(value) > limit:
        raise ValueError("OVERSIZED_INSTALL_FILE")
    return value


def exclusive(path, data, mode=0o644):
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, mode)
    with os.fdopen(fd, "wb") as stream:
        stream.write(data)
        stream.flush()
        os.fsync(stream.fileno())


def show(unit):
    raw = checked(["/usr/bin/systemctl", "show", unit, "--no-pager",
                   "--property=LoadState,ActiveState,SubState,MainPID,UnitFileState,User,Group,ExecStart,WorkingDirectory,FragmentPath,ExecStartPre,ExecStartPost,ExecStop,ExecStopPost,ExecReload"])
    return dict(line.split("=", 1) for line in raw.splitlines() if "=" in line)


def arguments(state):
    entry = state.get("ExecStart", "")
    executable = re.search(r"\bpath=([^ ;]+)", entry)
    argv = re.search(r"argv\[\]=(.*?) ;", entry)
    if not executable or not argv:
        raise ValueError("UNKNOWN_SERVICE_ENTRYPOINT")
    return executable[1], shlex.split(argv[1])


def dropin(program):
    return (
        "# Guardian Posse managed local passive capture supervisor\n"
        "[Service]\nType=notify\nNotifyAccess=main\nWatchdogSec=20\n"
        "User=root\nGroup=root\nSupplementaryGroups=\n"
        f"ExecStart=\nExecStart=/usr/bin/python3 -I {program}/agent.py run\n"
        "Restart=on-failure\nRestartSec=5\nKillMode=control-group\n"
        "TimeoutStopSec=12\nUMask=0077\nNoNewPrivileges=yes\n").encode()


def wrapper(program):
    return ("#!/bin/sh\n# Guardian Posse managed capture CLI\n"
            f'exec /usr/bin/python3 -I "{program}/agent.py" "$@"\n').encode()


def install(sources):
    global PHASE
    PHASE = "NATIVE_HOST_PREFLIGHT"
    if os.geteuid() != 0 or sys.platform != "linux" or platform.machine() not in ("arm64", "aarch64"):
        raise ValueError("NATIVE_ROOT_ARM64_REQUIRED")
    if set(sources) != NAMES:
        raise ValueError("UNEXPECTED_PACKAGE")
    # Validate every source before any host changes.
    import ast
    for source in sources.values():
        ast.parse(source)
    PHASE = "REVIEWED_SOURCE_PREFLIGHT"
    if hashlib.sha256(read(LEGACY)).hexdigest() != PIN:
        raise ValueError("REVIEWED_TELEMETRY_PIN_MISMATCH")
    before = {unit: show(unit) for unit in ("pi-fleet-agent.service", "gp-pi2-agent.service", UNIT)}
    current = before[UNIT]
    PHASE = "EXISTING_SERVICE_PREFLIGHT"
    if current.get("LoadState") != "loaded" or current.get("UnitFileState") == "masked":
        raise ValueError("EXISTING_PENTEST_SERVICE_REQUIRED")
    if any(current.get(key) for key in ("ExecStartPre", "ExecStartPost", "ExecStop", "ExecStopPost", "ExecReload")):
        raise ValueError("CUSTOM_SERVICE_HOOKS_REQUIRE_REVIEW")
    fragment = Path(current["FragmentPath"])
    if not fragment.is_absolute():
        raise ValueError("INVALID_UNIT_PATH")
    info = fragment.lstat()
    if not stat.S_ISREG(info.st_mode) or info.st_uid != 0 or info.st_mode & 0o022:
        raise ValueError("UNSAFE_EXISTING_UNIT")
    environment_info = Path("/etc/gp/pentest.env").lstat()
    if (not stat.S_ISREG(environment_info.st_mode) or environment_info.st_uid != 0 or
            environment_info.st_mode & 0o022):
        raise ValueError("UNSAFE_EXISTING_ENVIRONMENT_FILE")
    existing = (read(CONFIG / "runtime.json") if (CONFIG / "runtime.json").exists() else None)
    PHASE = "MANAGED_PATH_PREFLIGHT"
    old = json.loads(existing) if existing else None
    if old:
        previous = old["program"]
        if not re.fullmatch(re.escape(str(BASE)) + r"/releases/[a-f0-9]{16}", previous):
            raise ValueError("UNKNOWN_MANAGED_RELEASE")
        expected = ("/usr/bin/python3", ["/usr/bin/python3", "-I", previous + "/agent.py", "run"])
        if arguments(current) != expected or read(DROP) != dropin(previous) or read(CLI) != wrapper(previous):
            raise ValueError("OCCUPIED_MANAGED_PATH_CHANGED")
        config = old
    else:
        if DROP.exists() or DROP.is_symlink() or CLI.exists() or CLI.is_symlink():
            raise ValueError("OCCUPIED_INSTALL_PATH")
        if arguments(current) != ("/usr/bin/node", ["/usr/bin/node", str(LEGACY)]):
            raise ValueError("UNKNOWN_LEGACY_ENTRYPOINT")
        if current.get("WorkingDirectory") != str(LEGACY.parent):
            raise ValueError("UNKNOWN_LEGACY_WORKING_DIRECTORY")
        user = pwd.getpwnam(current.get("User") or "root")
        group_name = current.get("Group") or user.pw_gid
        gid = grp.getgrnam(group_name).gr_gid if isinstance(group_name, str) else group_name
        config = {"telemetryUid": user.pw_uid, "telemetryGid": gid,
                  "telemetryGroups": os.getgrouplist(user.pw_name, gid)}
    # Only missing standard capture dependencies, never a distribution upgrade.
    required = {"tcpdump": "/usr/bin/tcpdump", "iproute2": "/usr/sbin/ip", "iw": "/usr/sbin/iw"}
    PHASE = "CAPTURE_DEPENDENCIES"
    missing = [name for name, path in required.items() if not Path(path).is_file()]
    if missing:
        checked(["/usr/bin/apt-get", "update"], timeout=180)
        checked(["/usr/bin/apt-get", "install", "-y", "--no-install-recommends", *missing], timeout=300)
    for path in required.values():
        info = Path(path).stat()
        if info.st_uid != 0 or info.st_mode & 0o022:
            raise ValueError("UNSAFE_CAPTURE_BINARY")
    for parent in (Path("/opt"), Path("/etc"), Path("/var"), Path("/var/lib"),
                   Path("/etc/systemd"), Path("/etc/systemd/system")):
        directory(parent, 0o755)
    PHASE = "IMMUTABLE_PROGRAM_INSTALLATION"
    for path, mode in ((BASE, 0o755), (BASE / "releases", 0o755),
                       (STATE, 0o700), (CONFIG, 0o700), (DROP.parent, 0o755)):
        directory(path, mode)
    identity = hashlib.sha256(b"".join(name.encode() + b"\0" + sources[name]
                                      for name in sorted(sources))).hexdigest()[:16]
    program = BASE / "releases" / identity
    directory(program, 0o755)
    for name, data in sources.items():
        target = program / name
        if target.exists() or target.is_symlink():
            if read(target) != data:
                raise ValueError("IMMUTABLE_RELEASE_COLLISION")
        else:
            exclusive(target, data)
    # Use the delivered IO helper, not environment/PYTHONPATH module resolution.
    sys.path.insert(0, str(program))
    from policy import atomic_json, audit, fsync_dir
    if not (STATE / "active-policy.json").exists():
        atomic_json(STATE / "active-policy.json", None)
    if not (STATE / "engagements").exists():
        directory(STATE / "engagements", 0o700)
    new_drop, new_cli = dropin(program), wrapper(program)
    old_drop = read(DROP) if old else None
    old_cli = read(CLI) if old else None
    config["program"] = str(program)
    try:
        PHASE = "MANAGED_SERVICE_CONFIGURATION"
        atomic_json(CONFIG / "runtime.json", config)
        # Same-directory staging and replacement; unknown existing files refused above.
        for target, data, mode in ((DROP, new_drop, 0o644), (CLI, new_cli, 0o755)):
            staging = target.with_name(target.name + ".new")
            exclusive(staging, data, mode)
            os.replace(staging, target)
            fsync_dir(target.parent)
        audit("UPGRADE_INSTALLED", {"release": identity, "telemetryIdentityPreserved": True}, STATE)
        checked(["/usr/bin/systemctl", "daemon-reload"])
        checked(["/usr/bin/systemctl", "enable", UNIT])
        PHASE = "PENTEST_SERVICE_STARTUP"
        checked(["/usr/bin/systemctl", "restart", UNIT], timeout=45)
        after = {unit: show(unit) for unit in before}
        PHASE = "NATIVE_SERVICE_READBACK"
        if after[UNIT].get("ActiveState") != "active":
            raise ValueError("NEW_AGENT_NOT_ACTIVE")
        return {"status": "INSTALLED_NATIVE_ACCEPTANCE_PENDING", "profile": "governed-local-passive-continuous-capture",
                "release": identity, "cli": str(CLI), "captureScope": "AWAITING_LOCAL_APPROVAL",
                "retention": "operator-administered-no-automatic-deletion",
                "companionsNotRestarted": all(after[unit].get("MainPID") == before[unit].get("MainPID")
                    for unit in before if unit != UNIT),
                "companionServices": {unit: {key: after[unit].get(key) for key in
                    ("ActiveState", "SubState", "UnitFileState", "MainPID")} for unit in before if unit != UNIT},
                "pentestService": {key: after[UNIT].get(key) for key in
                                   ("ActiveState", "SubState", "UnitFileState", "MainPID")}}
    except BaseException:
        # Restore the service configuration, never roll back or delete captured bytes.
        for target, previous_data, installed_data, mode in (
                (DROP, old_drop, new_drop, 0o644), (CLI, old_cli, new_cli, 0o755)):
            if target.exists() and read(target) == installed_data:
                if previous_data is None:
                    target.unlink()
                else:
                    staging = target.with_name(target.name + ".restore")
                    exclusive(staging, previous_data, mode)
                    os.replace(staging, target)
        if existing:
            atomic_json(CONFIG / "runtime.json", json.loads(existing))
        elif (CONFIG / "runtime.json").exists():
            (CONFIG / "runtime.json").unlink()
        checked(["/usr/bin/systemctl", "daemon-reload"])
        checked(["/usr/bin/systemctl", "restart", UNIT], timeout=35)
        raise


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--install", action="store_true")
    args = parser.parse_args()
    try:
        if args.install:
            if os.geteuid() != 0 or platform.machine() not in ("arm64", "aarch64") or sys.platform != "linux":
                raise ValueError("NATIVE_ROOT_ARM64_REQUIRED")
            fd = os.open("/run/gp-pi2-continuous-install.lock",
                         os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
            try:
                info = os.fstat(fd)
                if not stat.S_ISREG(info.st_mode) or info.st_uid != 0 or info.st_mode & 0o077:
                    raise ValueError("UNSAFE_INSTALL_LOCK")
                fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
                result = install(GP_CAPTURE_SOURCES)
            finally:
                os.close(fd)
        else:
            result = {"status": "NO_ACTION"}
        print(json.dumps(result, indent=2))
    except Exception as error:
        code = str(error) if re.fullmatch(r"[A-Z][A-Z0-9_]{0,80}", str(error)) else None
        print(json.dumps({"status": "INSTALL_FAILED", "failedCheck": PHASE,
                          "errorCode": code, "errorClass": type(error).__name__,
                          "note": "No raw commands, keys or journal output disclosed"}))
        sys.exit(1)

#!/usr/bin/env python3
"""Wire binding into a disabled API unit; qualify with inert units only."""
import fcntl
import hashlib
import ipaddress
import json
import os
from pathlib import Path
import socket
import stat
import subprocess
import sys
import time

BINDER = Path("/usr/local/libexec/guardian-posse-cloud/bind-pilot-runtime.py")
BINDER_SHA256 = "1580ae556161c1c973eccb072cafc1a8d4d4283d9ad63afc59da7dd0f0cc3be7"
INSTALL = Path("/usr/local/libexec/guardian-posse-cloud/connect-pilot-startup.py")
MANIFEST = "2f429c2a97f4e36c5934f8ae5a4f927959db12590d9c8c9c7e403c9bd177919c"
RUNTIME = Path("/srv/guardian-posse/cloud-runtimes") / MANIFEST
NODE = "/opt/guardian-posse/runtime/node-v24.22.3-linux-x64/bin/node"
SERVICE = "gp-cloud-pilot-api.service"
UNIT_FILE = Path("/etc/systemd/system") / SERVICE
UID, GID = 999, 994
BOUND = "PILOT_STARTUP_BINDING_VERIFIED"
BLOCKED = "PILOT_ACTIVATION_BLOCKED"
EXECUTED = "GP_HARMLESS_EXEC_REACHED"
FORBIDDEN = "GP_DENIED_EXEC_MUST_NOT_RUN"
PREVIOUS_STARTUP_SHA256 = "424b4b846407637fa8c2605edb1a52f7309a6d805f635e96aff1efa790691f40"


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def secure_path(path):
    path = Path(path)
    require(path.is_absolute() and ".." not in path.parts, "unsafe absolute path")
    for entry in reversed([path] + list(path.parents)):
        s = entry.lstat()
        directory = entry != path
        require((stat.S_ISDIR(s.st_mode) if directory else stat.S_ISREG(s.st_mode))
                and s.st_uid == 0 and not s.st_mode & 0o7022,
                "unsafe trusted file or parent: " + str(entry))
        if not directory:
            require(s.st_nlink == 1, "hardlinked trusted file")


def context():
    require(os.geteuid() == 0 and socket.gethostname() == "gp-cloud-pilot-1",
            "root on gp-cloud-pilot-1 is required")
    secure_path(BINDER)
    fd = os.open(BINDER, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as source:
        raw = source.read(65537)
    require(len(raw) <= 65536 and hashlib.sha256(raw).hexdigest() == BINDER_SHA256,
            "binding verifier does not match the independent pin")
    binding = {"__name__": "pinned_binding_control"}
    exec(compile(raw, str(BINDER), "exec"), binding)
    archive = binding["load_archive_verifier"]()
    archive["require_target"]()
    return binding, archive


def run(command, *, timeout=30, check=True):
    result = subprocess.run(command, capture_output=True, text=True, timeout=timeout,
                            stdin=subprocess.DEVNULL, cwd="/",
                            env={"PATH": "/usr/sbin:/usr/bin:/sbin:/bin", "LANG": "C.UTF-8"})
    if check:
        require(result.returncode == 0,
                "command failed: " + command[0] + ": " + result.stderr[-4000:])
    return result


def verify_binding():
    context()
    result = run(["/usr/bin/python3", "-I", str(BINDER)], timeout=240)
    checked = json.loads(result.stdout)
    require(checked.get("status") == "PILOT_EXTRACTED_RUNTIME_BINDING_VERIFIED"
            and checked.get("manifestSha256") == MANIFEST
            and checked.get("runtimePath") == str(RUNTIME)
            and checked.get("publisherSignatureVerified") is True
            and checked.get("extractedRuntimeVerified") is True
            and checked.get("applicationStarted") is False
            and checked.get("components") == 11
            and checked.get("regularFilesVerified") == 41123
            and checked.get("symlinksVerified") == 1550,
            "installed binding verifier returned an unexpected result")
    return checked


def block_activation():
    # No file, environment variable or command-line flag grants activation.
    # A later, separately qualified promotion must replace this fixed barrier.
    print(BLOCKED, file=sys.stderr, flush=True)
    print("Native-runtime, authentication and application-database qualification are incomplete.",
          file=sys.stderr, flush=True)
    raise SystemExit(78)


def render_unit(*, probe=False, activation=True, marker=EXECUTED):
    require(marker in (EXECUTED, FORBIDDEN), "unsupported harmless probe marker")
    start = "/usr/bin/echo " + marker if probe else NODE + " " + str(RUNTIME / "api-server/dist/index.mjs")
    pre = "ExecStartPre=+/usr/bin/python3 -I " + str(INSTALL) + " --verify-binding\n"
    if activation:
        pre += "ExecStartPre=+/usr/bin/python3 -I " + str(INSTALL) + " --activation-blocked\n"
    return (
        "[Unit]\nDescription=Guardian Posse private pilot " + ("harmless startup control" if probe else "API — activation blocked") +
        "\nAfter=network.target\n\n[Service]\nType=" + ("oneshot" if probe else "exec") +
        "\nUser=" + str(UID) + "\nGroup=" + str(GID) +
        "\nSupplementaryGroups=\nWorkingDirectory=" + str(RUNTIME / "api-server") +
        "\nEnvironment=NODE_ENV=production\nUnsetEnvironment=NODE_OPTIONS NODE_PATH PYTHONPATH PYTHONHOME"
        "\nNoNewPrivileges=yes\nPrivateTmp=yes\nProtectSystem=strict\nProtectHome=yes"
        "\nIPAddressDeny=any\nIPAddressAllow=localhost\nRestrictAddressFamilies=AF_UNIX AF_INET"
        "\nUMask=0077\nStandardOutput=journal\nStandardError=journal\n"
        "TimeoutStartSec=300s\nTimeoutStopSec=20s\nRestart=no\nKillMode=control-group\n" +
        pre + "ExecStart=" + start + "\n" +
        ("" if probe else "\n[Install]\nWantedBy=multi-user.target\n")
    ).encode()


def validate_account():
    def rows(path):
        return [line.split(":") for line in Path(path).read_text().splitlines() if line]
    users, groups = rows("/etc/passwd"), rows("/etc/group")
    own = [u for u in users if u[0] == "gp-cloud-runtime"]
    require(len(own) == 1 and own[0][2:4] == [str(UID), str(GID)]
            and own[0][5:] == ["/nonexistent", "/usr/sbin/nologin"],
            "dedicated account differs from its qualified identity")
    require(sum(u[2] == str(UID) for u in users) == 1
            and sum(u[3] == str(GID) for u in users) == 1, "shared runtime identity")
    own_group = [g for g in groups if g[2] == str(GID)]
    require(len(own_group) == 1 and own_group[0][0] == "gp-cloud-runtime"
            and not own_group[0][3]
            and not any("gp-cloud-runtime" in g[3].split(",") for g in groups),
            "runtime group configuration differs")
    locks = [s[1] for s in rows("/etc/shadow") if s[0] == "gp-cloud-runtime"]
    require(len(locks) == 1 and locks[0].startswith(("!", "*")),
            "dedicated account password is not locked")


def state(unit):
    result = run(["/usr/bin/systemctl", "show", unit, "--no-pager", "--all",
                  "-p", "LoadState", "-p", "ActiveState", "-p", "UnitFileState",
                  "-p", "FragmentPath", "-p", "DropInPaths", "-p", "NeedDaemonReload",
                  "-p", "User", "-p", "Group", "-p", "DynamicUser",
                  "-p", "NoNewPrivileges", "-p", "PrivateTmp", "-p", "ProtectSystem",
                  "-p", "ProtectHome", "-p", "ExecStartPre", "-p", "ExecStart",
                  "-p", "IPAddressDeny", "-p", "IPAddressAllow", "-p", "RestrictAddressFamilies",
                  "-p", "SupplementaryGroups", "-p", "WorkingDirectory", "-p", "Restart",
                  "-p", "Type", "-p", "TimeoutStartUSec",
                  "-p", "Result", "-p", "ExecMainStartTimestampMonotonic",
                  "-p", "ExecMainStatus"], check=False)
    values = {}
    for line in result.stdout.splitlines():
        if "=" not in line:
            continue
        key, value = line.split("=", 1)
        if key in values:
            require(key in ("ExecStartPre", "ExecStart"), "duplicate scalar service property: " + key)
            values[key] += "\n" + value
        else:
            values[key] = value
    require(values.get("LoadState") in ("loaded", "not-found"),
            "cannot establish service state: " + result.stderr[-1000:])
    require(result.returncode == 0 or values.get("LoadState") == "not-found",
            "service readback command failed: " + result.stderr[-1000:])
    if unit == SERVICE and values["LoadState"] == "loaded" and not values.get("UnitFileState"):
        # Some show readbacks omit this property; absence never implies disabled.
        enabled = run(["/usr/bin/systemctl", "is-enabled", unit], check=False)
        require(enabled.returncode == 1 and enabled.stdout.strip() == "disabled",
                "cannot independently confirm API unit is disabled: " +
                (enabled.stdout + enabled.stderr)[-1000:])
        values["UnitFileState"] = "disabled"
    return values


def check_loaded(unit, path, *, activation=True, production=False):
    values = state(unit)
    require(values.get("LoadState") == "loaded" and values.get("FragmentPath") == str(path)
            and values.get("DropInPaths", "") == ""
            and values.get("NeedDaemonReload") == "no", "unit source or drop-in conflict")
    for key, value in {"User": str(UID), "Group": str(GID), "DynamicUser": "no",
                       "NoNewPrivileges": "yes", "PrivateTmp": "yes",
                       "ProtectSystem": "strict", "ProtectHome": "yes",
                       "SupplementaryGroups": "", "WorkingDirectory": str(RUNTIME / "api-server"),
                       "Restart": "no", "Type": "exec" if production else "oneshot"}.items():
        require(values.get(key) == value, "loaded unit lost restriction: " + key)
    for key, expected in {"IPAddressDeny": {"0.0.0.0/0", "::/0"},
                          "IPAddressAllow": {"127.0.0.0/8", "::1/128"}}.items():
        actual = {str(ipaddress.ip_network(item)) for item in values.get(key, "").split()}
        require(actual == expected, "loaded unit lost network restriction: " + key)
    require(set(values.get("RestrictAddressFamilies", "").split()) == {"AF_UNIX", "AF_INET"},
            "loaded address-family restriction differs")
    require(values.get("TimeoutStartUSec") in ("5min", "300s"), "startup timeout differs")
    pre = values.get("ExecStartPre", "")
    require(str(INSTALL) in pre and "--verify-binding" in pre, "binding startup check is not loaded")
    require(("--activation-blocked" in pre) == activation, "activation barrier differs")
    require(pre.count("ignore_errors=no") >= (2 if activation else 1),
            "pre-start failure is not enforced")
    if production:
        require(values.get("UnitFileState") == "disabled"
                and values.get("ActiveState") == "inactive",
                "API must remain disabled and inactive")
        require(NODE in values.get("ExecStart", "")
                and str(RUNTIME / "api-server/dist/index.mjs") in values.get("ExecStart", ""),
                "API command differs")
    else:
        require("path=/usr/bin/echo" in values.get("ExecStart", "")
                and values["ExecStart"].count("path=") == 1, "probe is not harmless echo")
    return values


def check_probe(unit, path, *, activation):
    check_loaded(unit, path, activation=activation)
    result = run(["/usr/bin/systemctl", "start", unit], timeout=330, check=False)
    run(["/usr/bin/journalctl", "--sync"], timeout=30)
    journal = run(["/usr/bin/journalctl", "--unit=" + unit, "--no-pager",
                   "--lines=100", "--output=cat"]).stdout.splitlines()
    observed = state(unit)
    require(BOUND in journal, "probe never completed the installed binding check")
    if activation:
        require(result.returncode != 0 and BLOCKED in journal
                and FORBIDDEN not in journal
                and observed.get("ExecMainStartTimestampMonotonic") == "0",
                "activation denial did not prevent harmless ExecStart")
    else:
        require(result.returncode == 0 and EXECUTED in journal
                and observed.get("Result") == "success"
                and observed.get("ExecMainStatus") == "0", "binding-success probe failed")


def require_existing_matches(archive, path, expected):
    if os.path.lexists(path):
        archive["secure_chain"](path)
        _, _, actual = archive["read_checked"](path, 0, len(expected), True)
        require(actual == expected, "different existing file; nothing overwritten: " + str(path))


def existing_startup_source(archive, source):
    if not os.path.lexists(INSTALL):
        return None
    archive["secure_chain"](INSTALL)
    _, _, previous = archive["read_checked"](INSTALL, 0, 65536, True)
    require(previous == source or hashlib.sha256(previous).hexdigest() == PREVIOUS_STARTUP_SHA256,
            "unknown existing startup helper; nothing overwritten")
    return previous


def publish_startup_source(archive, source, previous):
    if previous is None or previous == source:
        archive["publish_verifier"](source, destination=INSTALL)
        return False
    require(hashlib.sha256(previous).hexdigest() == PREVIOUS_STARTUP_SHA256,
            "startup repair predecessor does not match its independent pin")
    require_existing_matches(archive, UNIT_FILE, render_unit())
    require(os.path.lexists(UNIT_FILE), "startup repair requires the existing identical API unit")
    check_loaded(SERVICE, UNIT_FILE, production=True)
    require_existing_matches(archive, INSTALL, previous)
    backup = INSTALL.with_name(INSTALL.name + ".previous-" + PREVIOUS_STARTUP_SHA256)
    archive["publish_verifier"](previous, destination=backup)
    candidate = INSTALL.with_name(".startup-repair-" + str(os.getpid()) + "-" +
                                  str(time.monotonic_ns()) + ".py")
    require(not os.path.lexists(candidate), "startup repair candidate collision")
    archive["publish_verifier"](source, destination=candidate)
    try:
        require_existing_matches(archive, INSTALL, previous)
        require_existing_matches(archive, candidate, source)
        check_loaded(SERVICE, UNIT_FILE, production=True)
        os.replace(candidate, INSTALL)
        directory_fd = os.open(INSTALL.parent, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(directory_fd)
        finally:
            os.close(directory_fd)
    finally:
        if os.path.lexists(candidate):
            require_existing_matches(archive, candidate, source)
            candidate.unlink()
    print("STARTUP_WIRING_STEP=known_previous_helper_repaired", file=sys.stderr, flush=True)
    return True


def install_from_source(source):
    require(isinstance(source, bytes) and 0 < len(source) <= 65536, "invalid startup helper source")
    binding, archive = context()
    lock_directory = binding["private_lock_directory"]()
    fd = os.open(lock_directory / "service-startup.lock",
                 os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW | os.O_NONBLOCK, 0o600)
    with os.fdopen(fd, "r+b") as lock:
        s = os.fstat(lock.fileno())
        require(stat.S_ISREG(s.st_mode) and s.st_uid == 0 and s.st_nlink == 1
                and not s.st_mode & 0o077, "unsafe startup lock")
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        validate_account()
        before = state(SERVICE)
        require(before.get("LoadState") == "not-found"
                or (before.get("ActiveState") == "inactive"
                    and before.get("UnitFileState") == "disabled"),
                "existing API unit is active, enabled or conflicting; nothing stopped")
        permanent = render_unit()
        previous = existing_startup_source(archive, source)
        require_existing_matches(archive, UNIT_FILE, permanent)
        print("STARTUP_WIRING_STEP=verify_existing_binding", file=sys.stderr, flush=True)
        verify_binding()
        repaired = publish_startup_source(archive, source, previous)
        archive["publish_verifier"](permanent, destination=UNIT_FILE)
        # Only these uniquely named inert controls may be started or stopped.
        suffix = str(os.getpid()) + "-" + str(time.monotonic_ns())
        controls = [
            (Path("/run/systemd/system") / ("gp-cloud-binding-control-" + suffix + ".service"),
             render_unit(probe=True, activation=False)),
            (Path("/run/systemd/system") / ("gp-cloud-denial-control-" + suffix + ".service"),
             render_unit(probe=True, activation=True, marker=FORBIDDEN)),
        ]
        created = []
        try:
            for path, content in controls:
                require(not os.path.lexists(path), "temporary control name collision")
                archive["publish_verifier"](content, destination=path)
                created.append((path, content))
            run(["/usr/bin/systemd-analyze", "verify", str(UNIT_FILE)] +
                [str(p) for p, _ in controls], timeout=60)
            run(["/usr/bin/systemctl", "daemon-reload"])
            check_loaded(SERVICE, UNIT_FILE, production=True)
            print("STARTUP_WIRING_STEP=harmless_binding_success_control", file=sys.stderr, flush=True)
            check_probe(controls[0][0].name, controls[0][0], activation=False)
            print("STARTUP_WIRING_STEP=harmless_activation_denial_control", file=sys.stderr, flush=True)
            check_probe(controls[1][0].name, controls[1][0], activation=True)
        finally:
            for path, content in created:
                run(["/usr/bin/systemctl", "stop", path.name], timeout=30, check=False)
                run(["/usr/bin/systemctl", "reset-failed", path.name], check=False)
                require_existing_matches(archive, path, content)
                path.unlink()
            run(["/usr/bin/systemctl", "daemon-reload"])
        observed = check_loaded(SERVICE, UNIT_FILE, production=True)
        print(json.dumps({
            "status": "PILOT_STARTUP_ENFORCEMENT_INSTALLED_NOT_ACTIVATED",
            "service": SERVICE, "unitPath": str(UNIT_FILE),
            "serviceGateWired": True, "serviceEnabled": False,
            "applicationStarted": False, "activationBlocked": True,
            "bindingSuccessControlPassed": True, "activationDenialControlPassed": True,
            "activeState": observed["ActiveState"],
            "startupGateSha256": hashlib.sha256(source).hexdigest(),
            "startupGatePath": str(INSTALL),
            "knownPreviousHelperRepaired": repaired,
        }, indent=2))


if __name__ == "__main__":
    try:
        secure_path(Path(__file__).absolute())
        require(len(sys.argv) == 2, "pass --verify-binding or --activation-blocked")
        if sys.argv[1] == "--verify-binding":
            checked = verify_binding()
            print(BOUND, flush=True)
            print(json.dumps({"bindingVerified": True, "manifestSha256": MANIFEST,
                              "bindingVerificationSeconds": checked.get("verificationElapsedSeconds")}))
        elif sys.argv[1] == "--activation-blocked":
            context()
            block_activation()
        else:
            raise RuntimeError("unsupported startup-gate operation")
    except Exception as error:
        sys.exit("STARTUP_ENFORCEMENT_REJECTED: " + str(error))

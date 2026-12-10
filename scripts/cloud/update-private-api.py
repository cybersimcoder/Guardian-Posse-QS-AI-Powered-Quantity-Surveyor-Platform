#!/usr/bin/env python3
"""Account-preserving, operator-admitted API promotion; never first-install setup."""
import fcntl
import hashlib
import json
import os
from pathlib import Path
import shutil
import signal
import socket
import stat
import subprocess
import sys
import time
import urllib.error
import urllib.request

OLD_MANIFEST = "BUILDER_BINDS_OLD_API"
MANIFEST = "BUILDER_BINDS_NEW_API"
WEB_MANIFEST = "BUILDER_BINDS_PRESERVED_WEB"
OLD_ACTIVATION_SHA = "BUILDER_BINDS_OLD_ACTIVATION"
WEB_CONTROLLER_SHA = "BUILDER_BINDS_WEB_CONTROLLER"
SOURCE_PINS = {}
ROOT = Path("/usr/local/libexec/guardian-posse-cloud/releases") / MANIFEST
INSTALL = ROOT / "update-private-api.py"
UNIT = "gp-cloud-app-" + MANIFEST[:12] + ".service"
ADMISSION = ROOT / "api-update-admission.json"
BACKUPS = Path("/srv/guardian-posse/cloud-api-backups")
SECURITY_KEYS = (
    "User", "Group", "DynamicUser", "SupplementaryGroups", "NoNewPrivileges",
    "PrivateTmp", "ProtectSystem", "ProtectHome", "IPAddressDeny",
    "IPAddressAllow", "RestrictAddressFamilies", "Restart",
)


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def trusted(path, expected):
    path = Path(path)
    for part in [*reversed(path.parents), path]:
        info = part.lstat()
        require(not stat.S_ISLNK(info.st_mode) and info.st_uid == 0
                and not info.st_mode & 0o022, "unsafe installed control path")
    info = path.stat()
    require(stat.S_ISREG(info.st_mode) and info.st_nlink == 1
            and info.st_size <= 1024 * 1024, "unsafe installed control file")
    raw = path.read_bytes()
    require(sha(raw) == expected, "installed control differs")
    return raw


def existing():
    require(os.geteuid() == 0 and socket.gethostname() == "gp-cloud-pilot-1"
            and os.path.ismount("/srv/guardian-posse"), "wrong target or privilege")
    path = ROOT.parent / OLD_MANIFEST / "activate-canonical.py"
    old = {"__name__": "pinned_existing_api_activation"}
    exec(compile(trusted(path, OLD_ACTIVATION_SHA), str(path), "exec"), old)
    require(old["MANIFEST"] == OLD_MANIFEST, "existing API release differs")
    old["verify_config"]()
    controls, binding, archive = old["load_controls"]()
    path = ROOT.parent / WEB_MANIFEST / "update-private-web.py"
    web = {"__name__": "pinned_preserved_browser"}
    exec(compile(trusted(path, WEB_CONTROLLER_SHA), str(path), "exec"), web)
    require(web["MANIFEST"] == WEB_MANIFEST and web["OLD_MANIFEST"] == OLD_MANIFEST,
            "preserved web/API relationship differs")
    web["verify"]()
    return old, web, controls, binding, archive


def modules():
    result = {}
    for name, pin in SOURCE_PINS.items():
        scope = {"__name__": "pinned_api_update_component"}
        exec(compile(trusted(ROOT / name, pin), str(ROOT / name), "exec"), scope)
        result[name] = scope
    return result


def verify_binding():
    new = modules()
    gate = new["verify-canonical-release.py"]
    binding = new["bind-canonical-runtime.py"]
    plans, index, _ = binding["build_plans"](gate)
    binding["verify_runtime"](binding["RUNTIME"], plans, index)
    return new, binding


def api_unit(old, controls, runtime):
    raw = old["unit"](controls)
    before = ("ExecStartPre=+/usr/bin/python3 -I " + str(old["INSTALL"]) + " --verify-config\n").encode()
    require(raw.count(before) == 1, "existing API guard template differs")
    raw = raw.replace(before, ("ExecStartPre=+/usr/bin/python3 -I " + str(INSTALL) + " --verify\n").encode())
    previous = str(controls["RUNTIME"] / "api-server").encode()
    require(raw.count(previous) == 2, "existing API runtime template differs")
    raw = raw.replace(previous, str(runtime / "api-server").encode())
    # EnvironmentFile, private state and every sandbox line stay unchanged.
    return raw


def check_loaded(old, controls, runtime, unit, path, expected, *, probe=False):
    trusted(path, sha(expected))
    state = controls["state"](unit)
    baseline = controls["state"](old["API"])
    require(state.get("LoadState") == "loaded" and state.get("FragmentPath") == str(path)
            and not state.get("DropInPaths") and state.get("NeedDaemonReload") == "no",
            "loaded API control source differs")
    for key in SECURITY_KEYS:
        require(key in baseline and state.get(key) == baseline[key],
                "new API sandbox differs: " + key)
    require(state.get("WorkingDirectory") == str(runtime / "api-server")
            and state.get("Type") == ("oneshot" if probe else "exec"), "new API execution context differs")
    if not probe:
        require(state.get("UnitFileState") == "disabled", "new API host boot unexpectedly enabled")
    pre = state.get("ExecStartPre", "")
    mode = "--verify-binding" if probe else "--verify"
    require(pre.count("path=") == 1 and pre.count("ignore_errors=no") == 1
            and ("argv[]=/usr/bin/python3 -I " + str(INSTALL) + " " + mode + " ;") in pre,
            "new API pre-start guard differs")
    commands = [line[len("ExecStart="):] for line in expected.decode().splitlines() if line.startswith("ExecStart=")]
    require(len(commands) == 1 and state.get("ExecStart", "").count("path=") == 1
            and state["ExecStart"].count("ignore_errors=no") == 1
            and ("argv[]=" + commands[0] + " ;") in state["ExecStart"],
            "new API loaded executable differs")
    return state


def verify():
    old, _, controls, _, _ = existing()
    _, binding = verify_binding()
    admission = json.loads(old["read_private"](ADMISSION))
    require(admission["manifestSha256"] == MANIFEST
            and admission["previousApiManifestSha256"] == OLD_MANIFEST
            and admission["preservedWebManifestSha256"] == WEB_MANIFEST,
            "API update admission differs")
    trusted(INSTALL, admission["controllerSha256"])
    check_loaded(old, controls, binding["RUNTIME"], UNIT,
                 Path("/etc/systemd/system") / UNIT, api_unit(old, controls, binding["RUNTIME"]))
    return old, controls


def web_identity(old, web):
    return old["command"](["/usr/bin/systemctl", "show", web["UNIT"],
        "--property=ActiveState,UnitFileState,MainPID,InvocationID,ExecMainStartTimestampMonotonic"],
        label="read-preserved-web-identity")


def identity_snapshot(old):
    # Nonsecret identity/role digest. No account emails, passwords or token values
    # leave PostgreSQL, and this helper never updates platform_users.
    return old["sql"]("""SELECT md5(COALESCE(string_agg(
      id::text||':'||role||':'||active::text,'|' ORDER BY id),'')) FROM platform_users;""", old["DB"])


def backup_database(old, archive):
    archive["secure_chain"](BACKUPS.parent, directory=True)
    if not BACKUPS.exists():
        BACKUPS.mkdir(mode=0o700)
    archive["secure_chain"](BACKUPS, directory=True)
    require(stat.S_IMODE(BACKUPS.stat().st_mode) == 0o700, "unsafe private backup directory")
    directory = BACKUPS / MANIFEST
    require(not os.path.lexists(directory), "backup already exists; inspect rather than repeat")
    directory.mkdir(mode=0o700)
    path = directory / "pre-upgrade.dump"
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    env = {"PATH": "/usr/sbin:/usr/bin:/sbin:/bin", "LANG": "C.UTF-8", "PGPASSFILE": "/dev/null"}
    with os.fdopen(fd, "wb") as output:
        result = subprocess.run(["/usr/sbin/runuser", "-u", "postgres", "--", "/usr/bin/pg_dump",
            "--format=custom", "--no-owner", "--no-acl", "--host=/var/run/postgresql",
            "--dbname=" + old["DB"]], stdout=output, stderr=subprocess.PIPE,
            env=env, cwd="/", timeout=300)
        output.flush()
        os.fsync(output.fileno())
    require(result.returncode == 0 and 0 < path.stat().st_size <= 512 * 1024 * 1024,
            "private database backup failed; no API switch attempted")
    result = subprocess.run(["/usr/bin/pg_restore", "--list", str(path)],
        stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=env, cwd="/", timeout=60)
    require(result.returncode == 0 and b"platform_users" in result.stdout and b"qs_projects" in result.stdout,
            "private backup archive inventory could not be read")
    with path.open("rb") as source:
        digest = hashlib.file_digest(source, "sha256").hexdigest()
    old["write_private"](directory / "backup-receipt.json", json.dumps({
        "manifestSha256": MANIFEST, "backupSha256": digest,
        "archiveInventoryReadable": True, "restoreRehearsed": False,
        "scope": "private local pre-upgrade backup; not off-host disaster recovery",
    }, sort_keys=True).encode())
    return {"sha256": digest, "archiveInventoryReadable": True, "restoreRehearsed": False}


def native_probe(old, controls, archive, new, binding):
    library = new["native-probe-library.py"]
    runtime = binding["RUNTIME"]
    adapted = dict(controls, MANIFEST=MANIFEST, RUNTIME=runtime)
    raw = library["probe_script"](adapted)
    directory = Path("/run") / ("gp-api-native-" + MANIFEST[:12])
    path = Path("/run/systemd/system") / ("gp-api-native-" + MANIFEST[:12] + ".service")
    require(not os.path.lexists(directory) and not os.path.lexists(path), "native probe path collision")
    directory.mkdir(mode=0o755)
    directory.chmod(0o755)
    script = directory / "native.cjs"
    unit = path.name
    expected = api_unit(old, controls, runtime)
    env_line = ("EnvironmentFile=" + str(old["CONFIG"] / "runtime.env") + "\n").encode()
    state_line = ("ReadWritePaths=" + str(old["STATE"]) + "\n").encode()
    command = ("ExecStart=" + controls["NODE"] + " " + str(runtime / "api-server/dist/index.mjs") + "\n").encode()
    for token in (env_line, state_line, command, b"Type=exec\n"):
        require(expected.count(token) == 1, "native sandbox derivation differs")
    expected = expected.replace(env_line, b"").replace(state_line, b"").replace(b"Type=exec\n", b"Type=oneshot\n")
    expected = expected.replace(command, ("ExecStart=" + controls["NODE"] + " " + str(script) + "\n").encode())
    expected = expected.replace((str(INSTALL) + " --verify\n").encode(),
                                (str(INSTALL) + " --verify-binding\n").encode())
    created = False
    try:
        archive["publish_verifier"](raw, destination=script)
        archive["publish_verifier"](expected, destination=path)
        created = True
        old["command"](["/usr/bin/systemd-analyze", "verify", str(path)], label="verify-native-probe")
        old["systemctl"]("daemon-reload")
        check_loaded(old, controls, runtime, unit, path, expected, probe=True)
        old["systemctl"]("start", unit)
        old["command"](["/usr/bin/journalctl", "--sync"], label="sync-synthetic-probe-journal")
        lines = old["command"](["/usr/bin/journalctl", "--unit=" + unit, "--no-pager",
                               "--lines=100", "--output=cat"], label="read-synthetic-probe").decode().splitlines()
        report = library["validate_report"](lines, adapted)
        observed = controls["state"](unit)
        require(observed.get("Result") == "success" and observed.get("ExecMainStatus") == "0",
                "target native probe did not finish successfully")
        return report
    finally:
        if created:
            old["systemctl"]("stop", unit)
            trusted(path, sha(expected))
            path.unlink()
            old["systemctl"]("daemon-reload")
        if script.exists():
            trusted(script, sha(raw))
            script.unlink()
        directory.rmdir()


def request(path, *, method="GET", body=None):
    req = urllib.request.Request("http://127.0.0.1:8080" + path,
        method=method, data=body, headers={"Content-Type": "application/json"} if body is not None else {})
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        response = opener.open(req, timeout=5)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        return response.status, response.read(65537)


def readiness(old):
    old["await_api"]()
    status, raw = request("/__gp_health")
    require(status == 200 and json.loads(raw).get("manifestSha256") == WEB_MANIFEST,
            "preserved browser readiness differs")
    for path in ("/api/platform/me", "/api/projects"):
        require(request(path)[0] in (401, 403), "anonymous protected API unexpectedly admitted")
    require(request("/api/platform/setup", method="POST", body=b"{}")[0] == 403, "public setup reopened")


def switch_api(old, controls, web, before_web):
    """Always restore the old API on failure, including partial stop failures."""
    stopping_old = False
    try:
        stopping_old = True
        old["systemctl"]("stop", old["API"])
        old["systemctl"]("start", UNIT)
        readiness(old)
        verify()
        # Exercise rollback once before retaining the new API as the active one.
        old["systemctl"]("stop", UNIT)
        old["systemctl"]("start", old["API"])
        readiness(old)
        require(controls["state"](old["API"]).get("ActiveState") == "active",
                "old API rollback readiness unverified")
        print("API_UPDATE_ROLLBACK_REHEARSAL=OLD_API_RESTORED", flush=True)
        old["systemctl"]("stop", old["API"])
        old["systemctl"]("start", UNIT)
        readiness(old)
        verify()
        require(controls["state"](UNIT).get("ActiveState") == "active"
                and controls["state"](old["API"]).get("ActiveState") == "inactive",
                "final API service state differs")
        require(web_identity(old, web) == before_web, "preserved browser process identity changed")
    except BaseException:
        try:
            old["systemctl"]("stop", UNIT)
            if stopping_old:
                old["systemctl"]("start", old["API"])
                readiness(old)
            print("API_UPDATE_ROLLBACK=OLD_API_RESTORED", flush=True)
        except BaseException:
            print("API_UPDATE_ROLLBACK=RESTORATION_NOT_VERIFIED", flush=True)
        raise


def apply(sources, controller):
    require(set(sources) == set(SOURCE_PINS), "unexpected API update sources")
    for name, expected in SOURCE_PINS.items():
        require(sha(sources[name].encode()) == expected, "API update source differs")
    def interrupted(number, _frame):
        raise SystemExit("API update interrupted by signal " + str(number))
    for number in (signal.SIGTERM, signal.SIGHUP):
        signal.signal(number, interrupted)
    old, web, controls, prior_binding, archive = existing()
    lock_path = prior_binding["private_lock_directory"]() / "application-activation.lock"
    fd = os.open(lock_path, os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, "r+b") as lock:
        info = os.fstat(lock.fileno())
        require(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_nlink == 1
                and stat.S_IMODE(info.st_mode) == 0o600, "unsafe activation lock")
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        for unit in (old["API"], web["UNIT"]):
            state = controls["state"](unit)
            require(state.get("ActiveState") == "active" and state.get("UnitFileState") == "disabled",
                    "existing application must be active with boot disabled")
        require(controls["state"](UNIT).get("LoadState") == "not-found",
                "new API unit already exists; inspect rather than overwrite/repeat")
        require(shutil.disk_usage("/srv/guardian-posse").free >= 5 * 1024 ** 3, "insufficient safe staging capacity")
        before_web = web_identity(old, web)
        before_accounts = identity_snapshot(old)
        before_schema = old["schema_snapshot"]()
        readiness(old)
        backup = backup_database(old, archive)
        for name in ("verify-canonical-release.py", "bind-canonical-runtime.py"):
            module = {"__name__": "operator_admitted_api_binding"}
            exec(compile(sources[name], name, "exec"), module)
            module["install_from_source"](sources[name].encode())
        archive["publish_verifier"](sources["native-probe-library.py"].encode(),
                                    destination=ROOT / "native-probe-library.py")
        archive["publish_verifier"](controller.encode(), destination=INSTALL)
        new, binding = verify_binding()
        native = native_probe(old, controls, archive, new, binding)
        archive["publish_verifier"](api_unit(old, controls, binding["RUNTIME"]),
                                    destination=Path("/etc/systemd/system") / UNIT)
        old["write_private"](ADMISSION, json.dumps({
            "manifestSha256": MANIFEST, "previousApiManifestSha256": OLD_MANIFEST,
            "preservedWebManifestSha256": WEB_MANIFEST, "controllerSha256": sha(controller.encode()),
            "nativeProbePassed": True, "privateBackupArchiveReadable": True,
        }, sort_keys=True).encode())
        old["command"](["/usr/bin/systemd-analyze", "verify", "/etc/systemd/system/" + UNIT],
                       label="verify-new-api-unit")
        old["systemctl"]("daemon-reload")
        verify()
        # Keep post-switch custody checks inside the same rollback boundary.
        def final_check():
            require(identity_snapshot(old) == before_accounts, "local account identities or roles changed")
            require(old["schema_snapshot"]() == before_schema, "database schema changed")
        # switch_api calls verify twice; final checks must also restore on failure.
        try:
            switch_api(old, controls, web, before_web)
            final_check()
        except BaseException:
            if controls["state"](old["API"]).get("ActiveState") != "active":
                try:
                    old["systemctl"]("stop", UNIT)
                    old["systemctl"]("start", old["API"])
                    readiness(old)
                    print("API_UPDATE_ROLLBACK=OLD_API_RESTORED", flush=True)
                except BaseException:
                    print("API_UPDATE_ROLLBACK=RESTORATION_NOT_VERIFIED", flush=True)
            raise
        print(json.dumps({
            "status": "SIGNED_PRIVATE_API_UPDATED_BROWSER_ACCEPTANCE_PENDING",
            "manifestSha256": MANIFEST, "previousApiManifestSha256": OLD_MANIFEST,
            "preservedWebManifestSha256": WEB_MANIFEST,
            "accountIdentityAndRolesSnapshotUnchanged": True, "schemaSnapshotUnchanged": True,
            "existingEnvironmentFilePreserved": True, "webProcessUnchanged": True,
            "apiRollbackRehearsed": True, "nativeNodeVersion": native["nodeVersion"],
            "privateBackupArchiveReadable": backup["archiveInventoryReadable"],
            "databaseRestoreRehearsed": False, "offHostRecoveryQualified": False,
            "hostBootEnabled": False, "browserAcceptanceVerified": False,
            "projectDataImported": False, "productionQualified": False,
        }, indent=2), flush=True)


if __name__ == "__main__":
    try:
        if sys.argv[1:] == ["--verify"]:
            verify()
        elif sys.argv[1:] == ["--verify-binding"]:
            verify_binding()
        else:
            raise RuntimeError("only the admitted controller can apply this API upgrade")
    except Exception as error:
        sys.exit("PRIVATE_API_UPDATE_REFUSED: " + str(error))

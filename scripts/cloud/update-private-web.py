#!/usr/bin/env python3
"""Operator-admitted web-only upgrade; never provisions accounts or databases."""
import fcntl
import hashlib
import json
import os
from pathlib import Path
import socket
import stat
import sys
import time
import urllib.error
import urllib.request

# The packet builder binds these values; this template cannot execute as-is.
OLD_MANIFEST = "BUILDER_BINDS_OLD_MANIFEST"
MANIFEST = "BUILDER_BINDS_NEW_MANIFEST"
OLD_ACTIVATION_SHA = "BUILDER_BINDS_OLD_ACTIVATION"
PREVIOUS_WEB_MANIFEST = None
PREVIOUS_WEB_CONTROLLER_SHA = None
SOURCE_PINS = {}
ROOT = Path("/usr/local/libexec/guardian-posse-cloud/releases") / MANIFEST
INSTALL = ROOT / "update-private-web.py"
GATEWAY = ROOT / "serve-cloudshell.py"
UNIT = "gp-cloud-browser-" + MANIFEST[:12] + ".service"
ADMISSION = ROOT / "web-update-admission.json"


def require(value, message):
    if not value:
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
    path = Path("/usr/local/libexec/guardian-posse-cloud/releases") / OLD_MANIFEST / "activate-canonical.py"
    scope = {"__name__": "verified_existing_private_activation"}
    exec(compile(trusted(path, OLD_ACTIVATION_SHA), str(path), "exec"), scope)
    require(scope["MANIFEST"] == OLD_MANIFEST, "existing release differs")
    scope["verify_config"]()
    controls, binder, archive = scope["load_controls"]()
    return scope, controls, binder, archive


def modules():
    result = {}
    for name in ("verify-canonical-release.py", "bind-canonical-runtime.py"):
        scope = {"__name__": "verified_new_browser_binding"}
        exec(compile(trusted(ROOT / name, SOURCE_PINS[name]), str(ROOT / name), "exec"), scope)
        result[name] = scope
    return result


def previous_web(old):
    """Keep the API's base release distinct from its current web successor."""
    if PREVIOUS_WEB_MANIFEST is None:
        require(PREVIOUS_WEB_CONTROLLER_SHA is None, "unexpected previous web pin")
        return old["WEB"], OLD_MANIFEST
    require(isinstance(PREVIOUS_WEB_MANIFEST, str)
            and len(PREVIOUS_WEB_MANIFEST) == 64
            and all(char in "0123456789abcdef" for char in PREVIOUS_WEB_MANIFEST)
            and PREVIOUS_WEB_MANIFEST not in (MANIFEST, OLD_MANIFEST),
            "invalid previous web release identity")
    require(isinstance(PREVIOUS_WEB_CONTROLLER_SHA, str)
            and len(PREVIOUS_WEB_CONTROLLER_SHA) == 64,
            "missing previous web controller pin")
    path = Path("/usr/local/libexec/guardian-posse-cloud/releases") / PREVIOUS_WEB_MANIFEST / "update-private-web.py"
    scope = {"__name__": "verified_previous_private_web"}
    exec(compile(trusted(path, PREVIOUS_WEB_CONTROLLER_SHA), str(path), "exec"), scope)
    require(scope["MANIFEST"] == PREVIOUS_WEB_MANIFEST
            and scope["OLD_MANIFEST"] == OLD_MANIFEST,
            "previous web and preserved API identities differ")
    require(scope["UNIT"] == "gp-cloud-browser-" + PREVIOUS_WEB_MANIFEST[:12] + ".service",
            "unexpected previous web service")
    scope["verify"]()
    return scope["UNIT"], PREVIOUS_WEB_MANIFEST


def gateway_bytes(archive):
    release = Path("/srv/guardian-posse/cloud-releases") / MANIFEST
    _, actual, raw = archive["read_checked"](release / "release-manifest.json", 0, 65536, True)
    require(actual == MANIFEST, "new manifest differs")
    entries = {entry["path"]: entry for entry in json.loads(raw)["files"]}
    name = "controls/cloudshell-gateway-template.py"
    entry = entries[name]
    size, actual, template = archive["read_checked"](release / name, 0, 128 * 1024, True)
    require(size == entry["size"] and actual == entry["sha256"], "signed gateway template differs")
    marker = b"__ADMITTED_RELEASE_MANIFEST_SHA256__"
    require(template.count(marker) == 1, "gateway derivation marker differs")
    return template.replace(marker, MANIFEST.encode())


def web_unit(old, controls):
    raw = old["unit"](controls, gateway=True)
    replacements = {
        ("ExecStartPre=+/usr/bin/python3 -I " + str(old["INSTALL"]) + " --verify-config\n").encode():
            ("ExecStartPre=+/usr/bin/python3 -I " + str(INSTALL) + " --verify\n").encode(),
        ("ExecStart=/usr/bin/python3 -I " + str(old["GATEWAY"]) + "\n").encode():
            ("ExecStart=/usr/bin/python3 -I " + str(GATEWAY) + "\n").encode(),
    }
    for before, after in replacements.items():
        require(raw.count(before) == 1, "existing web unit template differs")
        raw = raw.replace(before, after)
    return raw


def verify():
    old, controls, _, archive = existing()
    new = modules()
    gate = new["verify-canonical-release.py"]
    binding = new["bind-canonical-runtime.py"]
    plans, index, _ = binding["build_plans"](gate)
    binding["verify_runtime"](binding["RUNTIME"], plans, index)
    expected_gateway = gateway_bytes(archive)
    trusted(GATEWAY, sha(expected_gateway))
    unit = Path("/etc/systemd/system") / UNIT
    trusted(unit, sha(web_unit(old, controls)))
    admission = json.loads(old["read_private"](ADMISSION))
    require(admission["manifestSha256"] == MANIFEST
            and admission["preservedApiManifestSha256"] == OLD_MANIFEST,
            "web admission identity differs")
    if PREVIOUS_WEB_MANIFEST is not None:
        require(admission.get("previousWebManifestSha256") == PREVIOUS_WEB_MANIFEST,
                "previous web admission identity differs")
    trusted(INSTALL, admission["controllerSha256"])
    observed = controls["state"](UNIT)
    require(not observed.get("DropInPaths") and observed.get("NeedDaemonReload") == "no",
            "new web service has overrides or stale configuration")
    require(observed.get("UnitFileState") == "disabled", "unexpected boot enablement")
    return old, controls


def http(path, *, method="GET", origin=None, body=None):
    headers = {}
    if origin:
        headers["Origin"] = origin
    if body is not None:
        headers["Content-Type"] = "application/json"
    request = urllib.request.Request("http://127.0.0.1:8080" + path,
                                     data=body, headers=headers, method=method)
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        response = opener.open(request, timeout=5)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        return response.status, response.read(65537)


def await_web(manifest, timeout=90):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            status, raw = http("/__gp_health")
            data = json.loads(raw)
            require(status == 200 and data.get("status") == "private-web-ready"
                    and data.get("manifestSha256") == manifest, "unexpected web identity")
            return
        except (OSError, ValueError):
            time.sleep(0.5)
    raise RuntimeError("private web readiness timed out")


def api_identity(old):
    return old["command"]([
        "/usr/bin/systemctl", "show", old["API"],
        "--property=ActiveState,UnitFileState,MainPID,InvocationID,ExecMainStartTimestampMonotonic",
    ], label="read-preserved-api-identity")


def apply(sources, controller):
    require(set(sources) == set(SOURCE_PINS), "unexpected web update sources")
    for name, expected in SOURCE_PINS.items():
        require(sha(sources[name].encode()) == expected, "web update source differs")
    old, controls, binding, archive = existing()
    require(controls["state"](old["API"]).get("ActiveState") == "active",
            "existing API is not active; no recovery was attempted")
    lock_path = binding["private_lock_directory"]() / "application-activation.lock"
    fd = os.open(lock_path, os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, "r+b") as lock:
        info = os.fstat(lock.fileno())
        require(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and info.st_nlink == 1
                and stat.S_IMODE(info.st_mode) == 0o600, "unsafe activation lock")
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        before_api = api_identity(old)
        previous_unit, previous_manifest = previous_web(old)
        previous = controls["state"](previous_unit)
        require(previous.get("UnitFileState") == "disabled"
                and previous.get("ActiveState") == "active", "existing web is not active and disabled")
        current = controls["state"](UNIT)
        require(current.get("LoadState") == "not-found", "new web unit already exists; do not overwrite or repeat")
        await_web(previous_manifest)
        for name in ("verify-canonical-release.py", "bind-canonical-runtime.py"):
            print("WEB_UPDATE_STEP=" + name, flush=True)
            module = {"__name__": "operator_admitted_browser_control"}
            exec(compile(sources[name], name, "exec"), module)
            module["install_from_source"](sources[name].encode())
        archive["publish_verifier"](controller.encode(), destination=INSTALL)
        archive["publish_verifier"](gateway_bytes(archive), destination=GATEWAY)
        archive["publish_verifier"](web_unit(old, controls),
                                    destination=Path("/etc/systemd/system") / UNIT)
        old["write_private"](ADMISSION, json.dumps({
            "manifestSha256": MANIFEST, "preservedApiManifestSha256": OLD_MANIFEST,
            "previousWebManifestSha256": previous_manifest,
            "controllerSha256": sha(controller.encode()),
        }, sort_keys=True).encode())
        old["command"](["/usr/bin/systemd-analyze", "verify", "/etc/systemd/system/" + UNIT],
                       label="verify-new-web-unit")
        old["systemctl"]("daemon-reload")
        verify()
        stopped_old = False
        try:
            print("WEB_UPDATE_STEP=switch_private_web_only", flush=True)
            stopped_old = True
            old["systemctl"]("stop", previous_unit)
            old["systemctl"]("start", UNIT)
            await_web(MANIFEST)
            verify()
            require(http("/api/platform/me")[0] in (401, 403), "unauthenticated API unexpectedly admitted")
            gateway_scope = {"__name__": "verified_signed_gateway_policy"}
            exec(compile(gateway_bytes(archive), "<signed-gateway>", "exec"), gateway_scope)
            require(http("/api/platform/login", method="POST",
                         origin=gateway_scope["APPROVED_BROWSER_ORIGIN"], body=b"{}")[0] == 400,
                    "admitted browser origin did not reach login validation")
            unapproved_status = http("/api/platform/login", method="POST",
                                     origin="https://unapproved.example", body=b"{}")[0]
            require(unapproved_status >= 400 and unapproved_status != 400,
                    "unapproved origin unexpectedly accepted")
            require(api_identity(old) == before_api, "preserved API process identity changed")
        except Exception:
            try:
                old["systemctl"]("stop", UNIT)
                if stopped_old:
                    old["systemctl"]("start", previous_unit)
                    await_web(previous_manifest)
                print("WEB_UPDATE_ROLLBACK=OLD_WEB_RESTORED", flush=True)
            except Exception:
                print("WEB_UPDATE_ROLLBACK=RESTORATION_NOT_VERIFIED", flush=True)
            raise
        print(json.dumps({
            "status": "SIGNED_PRIVATE_WEB_UPDATED_BROWSER_LOGIN_PENDING",
            "manifestSha256": MANIFEST, "apiManifestSha256": OLD_MANIFEST,
            "previousWebManifestSha256": previous_manifest,
            "apiProcessUnchanged": True, "accountsUnchanged": True, "databaseUnchanged": True,
            "oldInstalledControlsUnchanged": True, "hostBootEnabled": False,
            "browserLoginVerified": False, "projectDataImported": False,
        }, indent=2), flush=True)


if __name__ == "__main__":
    try:
        require(sys.argv[1:] == ["--verify"], "only the admitted controller can apply this update")
        verify()
    except Exception as error:
        sys.exit("PRIVATE_WEB_UPDATE_REFUSED: " + str(error))

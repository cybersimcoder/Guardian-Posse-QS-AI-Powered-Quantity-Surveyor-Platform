#!/usr/bin/env python3
"""Execute an OWNED, unsigned build fixture in a fresh Linux network namespace.

Never a release-signature verifier or target activation helper. Only accepts
the disposable DB identity prepared by cloudColdBoot.qualification.ts.
"""
import fcntl
import errno
import hashlib
import json
import os
from pathlib import Path
import shutil
import signal
import socket
import struct
import subprocess
import sys
import tarfile
import tempfile
import time
import urllib.error
import urllib.request


def request(port, path, body=None, token=None, method=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    req = urllib.request.Request(f"http://127.0.0.1:{port}/api" + path,
                                 data=None if body is None else json.dumps(body).encode(),
                                 headers=headers, method=method)
    try:
        response = urllib.request.urlopen(req, timeout=4)
    except urllib.error.HTTPError as error:
        response = error
    return response.status, json.loads(response.read())


def require_project_readback(status, data, role):
    """Identity readback alone does not qualify protected application access."""
    assert status == 200, (
        f"Protected project readback failed for {role}: HTTP {status}. "
        "A successful platform session check does not qualify application access."
    )
    assert isinstance(data, list), "Protected project readback returned an invalid list."


def configure_private_loopback(parent_namespace_fd):
    # No interface or route of the workspace is modified. Refuse to bring up
    # loopback unless we are in a different namespace with no other interfaces.
    assert os.readlink(f"/proc/self/fd/{parent_namespace_fd}").startswith("net:[")
    assert os.stat("/proc/self/ns/net").st_ino != os.fstat(parent_namespace_fd).st_ino
    # sysfs may retain the parent's mount view; query this namespace via the
    # socket API rather than mistaking the parent's eth0 listing for a route.
    interfaces = {name for _, name in socket.if_nameindex()}
    assert "lo" in interfaces and interfaces <= {"lo", "sit0"}
    routes = [line for line in Path("/proc/net/route").read_text().splitlines()
              if line.strip() and not line.startswith("Iface")]
    assert not routes, "namespace already has IPv4 routes"
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as control:
        # Linux may create a default, down sit0 tunnel in a fresh namespace.
        for name in interfaces - {"lo"}:
            value = fcntl.ioctl(control, 0x8913, struct.pack("16sH14x", name.encode(), 0))
            assert not (struct.unpack("16sH14x", value)[1] & 1), "non-loopback interface is up"
        current = fcntl.ioctl(control, 0x8913, struct.pack("16sH14x", b"lo", 0))
        flags = struct.unpack("16sH14x", current)[1]
        fcntl.ioctl(control, 0x8914, struct.pack("16sH14x", b"lo", flags | 1))
    # Prove a non-loopback destination has no route before executing API code.
    with socket.socket() as probe:
        probe.settimeout(2)
        assert probe.connect_ex(("192.0.2.1", 443)) in (101, 113), "namespace has an external route"
    try:
        probe = socket.socket(socket.AF_INET6)
    except OSError as error:
        assert error.errno == errno.EAFNOSUPPORT, "unexpected IPv6 probe failure"
    else:
        with probe:
            probe.settimeout(2)
            assert probe.connect_ex(("2001:db8::1", 443)) in (101, 113), "namespace has an external IPv6 route"


def inner(runtime, parent_namespace_fd):
    configure_private_loopback(parent_namespace_fd)
    # Do not pass even a read-only reference to the parent namespace into Node.
    os.close(parent_namespace_fd)
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    home = runtime.parent / "home"
    home.mkdir(mode=0o700)
    env = {
        "PATH": os.environ["PATH"], "HOME": str(home), "LANG": "C.UTF-8",
        "NODE_ENV": "production", "PORT": str(port),
        "DATABASE_URL": os.environ["GP_CLOUD_FIXTURE_DATABASE_URL"],
        "SESSION_SECRET": "public-ephemeral-cloud-fixture-session-key-never-use-live",
        "GP_AUTH_MODE": "local",  # Test matrix selection, never a target choice.
        # Deliberately request these: the immutable build must ignore them.
        "GOVERNED_TRAINING_WORKER": "1", "SOVEREIGN_RUNTIME_LANE": "0",
        "TMPDIR": str(home), "NO_PROXY": "127.0.0.1,localhost",
    }
    results = []
    identities = {}
    created_project = None
    for cycle in range(2):
        log = runtime.parent / f"api-cycle-{cycle}.log"
        with log.open("w") as output:
            child = subprocess.Popen([os.environ["GP_CLOUD_FIXTURE_NODE"], "dist/index.mjs"],
                                     cwd=runtime, env=env, stdout=output, stderr=output)
            try:
                deadline = time.monotonic() + 90
                while time.monotonic() < deadline:
                    if child.poll() is not None:
                        raise RuntimeError(f"API exited with {child.returncode}; see {log}")
                    try:
                        status, health = request(port, "/healthz")
                        if health.get("phase") == "failed":
                            raise RuntimeError(f"API application import failed; see {log}")
                        if status == 200 and health.get("status") not in ("starting", "bootstrap"):
                            # The bootstrap health route can return 200 before
                            # real routes; protected /me must also answer now.
                            if request(port, "/platform/me")[0] in (401, 403):
                                break
                    except (OSError, ValueError):
                        pass
                    time.sleep(0.2)
                else:
                    raise RuntimeError(f"API did not load real routes; see {log}")
                for alias in ("/api/platform/setup", "/api-server/api/platform/setup"):
                    req = urllib.request.Request(f"http://127.0.0.1:{port}" + alias,
                        data=b'{"email":"intruder@example.test","password":"Fixture-pass-123!","name":"Fixture"}',
                        headers={"Content-Type": "application/json"})
                    try:
                        reply = urllib.request.urlopen(req, timeout=4)
                    except urllib.error.HTTPError as error:
                        reply = error
                    assert reply.status == 403, ("public setup reopened", reply.status)
                for role in ("viewer", "superAdmin"):
                    status, login = request(port, "/platform/login", {
                        "email": role.lower() + "@example.test", "password": "Fixture-pass-123!"})
                    assert status == 200 and isinstance(login.get("token"), str), ("login", role, status)
                    token = login["token"]
                    status, user = request(port, "/platform/me", token=token)
                    assert status == 200, ("/me", role, status)
                    assert user["user"]["role"] == role and user["user"]["active"] is True
                    assert user["user"]["email"] == role.lower() + "@example.test"
                    if cycle == 0:
                        identities[role] = user["user"]["id"]
                    else:
                        assert user["user"]["id"] == identities[role], "identity changed after restart"
                    status, users = request(port, "/platform/users", token=token)
                    assert status == (200 if role == "superAdmin" else 403), ("role boundary", role, status)
                    status, projects = request(port, "/projects", token=token)
                    require_project_readback(status, projects, role)
                    expected_names = {f"Fixture {role}"}
                    if role == "superAdmin" and cycle == 1:
                        expected_names.add("Fixture persisted local project")
                    assert {p["name"] for p in projects} == expected_names, "local project ownership leaked or lost"
                    owned = next(p for p in projects if p["name"] == f"Fixture {role}")
                    assert request(port, f'/projects/{owned["id"]}', token=token)[0] == 200
                    assert request(port, f'/projects/{owned["id"]}/stats', token=token)[0] == 200
                    if role == "viewer":
                        assert request(port, "/projects", {"name": "must not create"}, token)[0] == 403
                        assert request(port, f'/projects/{owned["id"]}', {"name": "must not edit"},
                                       token, method="PUT")[0] == 403
                        assert request(port, f'/projects/{owned["id"]}', token=token, method="DELETE")[0] == 403
                        viewer_project = owned["id"]
                    else:
                        assert request(port, f"/projects/{viewer_project}", token=token)[0] == 404
                        assert request(port, f"/projects/{viewer_project}/stats", token=token)[0] == 404
                        assert request(port, f"/projects/{viewer_project}", {"name": "cross-owner"},
                                       token, method="PUT")[0] == 404
                        assert request(port, f"/projects/{viewer_project}", token=token, method="DELETE")[0] == 404
                        if cycle == 0:
                            status, project = request(port, "/projects", {"name": "Fixture new local project"}, token)
                            assert status == 201, ("create", status)
                            created_project = project["id"]
                            assert request(port, f"/projects/{created_project}",
                                           {"name": "Fixture persisted local project"}, token, method="PUT")[0] == 200
                        else:
                            assert request(port, f"/projects/{created_project}", token=token)[0] == 200
                            assert request(port, f"/projects/{created_project}", token=token, method="DELETE")[0] == 200
                            assert request(port, f"/projects/{created_project}", token=token)[0] == 404
                    assert request(port, "/projects/1/boq", token=token)[0] == 403, "unaudited route admitted"
                assert request(port, "/projects")[0] in (401, 403), "anonymous project access admitted"
                assert request(port, "/platform/login", {
                    "email": "inactive@example.test", "password": "Fixture-pass-123!"})[0] == 401
                assert request(port, "/platform/login", {
                    "email": "superadmin@example.test", "password": "wrong-fixture-password"})[0] == 401
                results.append({"cycle": cycle + 1, "realRoutesLoaded": True,
                                "publicSetupDenied": True, "loginAndRolesChecked": True,
                                "protectedProjectReadbackChecked": True,
                                 "anonymousProjectAccessDenied": True,
                                 "subjectOwnershipIsolationChecked": True,
                                 "viewerWritesDenied": True,
                                 "localProjectLifecycleChecked": True})
            finally:
                child.terminate()
                try:
                    child.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    child.kill()
                    child.wait(timeout=5)
        assert "cloud pilot: automatic schema/seeds, schedulers and training worker are disabled" in log.read_text()
        text = log.read_text()
        assert "permission denied for schema" not in text, f"import-time DDL still attempted; see {log}"
        assert "[FPE-demo] Guardian Posse Demo auto-seeded" not in text, "demo seed ran in cloud build"
        assert "[EIA] seeded" not in text, "regulatory-alert seed ran in cloud build"
        assert "GP_AUDIT_COLLECTION_FAILED" not in text, "API completion audit could not be retained"
    return {"status": "ISOLATED_CLOUD_API_COLD_BOOT_AND_RESTART_PASSED",
            "cycles": results, "externalRouteAbsent": True,
            "targetIdentityModeSelected": False, "publisherSignatureVerified": False,
            "googleTargetQualified": False, "sameSyntheticIdentitiesAfterRestart": True}


def main():
    if len(sys.argv) == 4 and sys.argv[1] == "--inner":
        print(json.dumps(inner(Path(sys.argv[2]), int(sys.argv[3]))))
        return
    if len(sys.argv) != 3:
        raise RuntimeError("Usage: qualify-cold-api.py CANDIDATE EXPECTED_MANIFEST_SHA256")
    assert os.environ.get("GP_CLOUD_DISPOSABLE_FIXTURE") == "1", "disposable fixture only"
    candidate = Path(sys.argv[1]).resolve(strict=True)
    manifest_bytes = (candidate / "release-manifest.json").read_bytes()
    assert hashlib.sha256(manifest_bytes).hexdigest() == sys.argv[2], "wrong build fixture"
    manifest = json.loads(manifest_bytes)
    api = next(c for c in manifest["components"] if c["directory"] == "artifacts/api-server")
    entry = next(f for f in manifest["files"] if f["path"] == api["payload"])
    archive = candidate / api["payload"]
    with archive.open("rb") as stream:
        assert hashlib.file_digest(stream, "sha256").hexdigest() == entry["sha256"]
    assert archive.stat().st_size == entry["size"]
    generated = Path(__file__).resolve().parents[2] / "generated-artifacts"
    fixture = Path(tempfile.mkdtemp(prefix="cloud-api-cold-", dir=generated))
    passed = False
    process = None
    try:
        runtime = fixture / "runtime"
        runtime.mkdir()
        with tarfile.open(archive) as bundle:
            bundle.extractall(runtime, filter="data")
        policy = json.loads((runtime / "dist/cloud-boot-policy.json").read_text())
        assert policy["cloudPilotBuild"] is True and policy["automaticStartupTasksAllowed"] is False
        unshare = shutil.which("unshare")
        assert unshare, "Linux unshare is required; never run an unisolated fallback"
        parent_namespace_fd = os.open("/proc/self/ns/net", os.O_RDONLY)
        try:
            process = subprocess.Popen([unshare, "--user", "--map-root-user", "--net", "--",
                                        sys.executable, str(Path(__file__).resolve()), "--inner",
                                        str(runtime), str(parent_namespace_fd)],
                                       env=os.environ, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                       text=True, start_new_session=True, pass_fds=(parent_namespace_fd,))
        finally:
            os.close(parent_namespace_fd)
        try:
            stdout, stderr = process.communicate(timeout=220)
        except subprocess.TimeoutExpired:
            os.killpg(process.pid, signal.SIGKILL)
            process.communicate()
            raise RuntimeError(f"isolated API qualification timed out; retained {fixture}")
        if process.returncode:
            # Only sanitized fixture inputs reach this process, never live keys.
            raise RuntimeError(f"isolated qualification failed; retained {fixture}\n{stderr[-2500:]}")
        result = json.loads(stdout)
        result["manifestSha256"] = sys.argv[2]
        print(json.dumps(result))
        passed = True
    finally:
        if process is not None and process.poll() is None:
            os.killpg(process.pid, signal.SIGKILL)
            process.wait(timeout=10)
        if passed:
            shutil.rmtree(fixture)
        else:
            print(f"Fixture retained for diagnosis: {fixture}", file=sys.stderr)


if __name__ == "__main__":
    def stop_on_signal(number, _frame):
        raise SystemExit(128 + number)
    signal.signal(signal.SIGTERM, stop_on_signal)
    signal.signal(signal.SIGINT, stop_on_signal)
    main()

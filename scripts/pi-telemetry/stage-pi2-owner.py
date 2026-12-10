#!/usr/bin/env python3
"""Isolated owner-enrollment staging. No installer, sender, service or old-key edits."""
import argparse
import fcntl
import getpass
import json
import os
from pathlib import Path
import platform
import re
import ssl
import stat
import subprocess
import tempfile
import urllib.request
import uuid
import warnings

ROOT = Path("/var/lib/gp-pi2-owner-staging")
API = "https://guardianposse.com"
LEGACY_API = "https://kojie.works"
CLOUD_APIS = (API, LEGACY_API, "https://kojieai.com")
UNITS = ("gp-pentest-pi.service", "pi-fleet-agent.service", "gp-pi2-agent.service")
NODE_PROGRAM = r"""
import crypto from "node:crypto";
import fs from "node:fs";
const directory = process.argv[2];
const keyPath = directory + "/data/identity-ed25519.pem";
const fresh = process.argv[3] === "fresh";
let privateKey;
if (fresh) {
  privateKey = crypto.generateKeyPairSync("ed25519").privateKey;
  const fd = fs.openSync(keyPath, "wx", 0o600);
  try {
    fs.writeFileSync(fd, privateKey.export({type:"pkcs8",format:"pem"}));
    fs.fsyncSync(fd);
  } finally { fs.closeSync(fd); }
} else {
  const fd = fs.openSync(keyPath, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const s = fs.fstatSync(fd);
    if (!s.isFile() || s.uid !== 0 || (s.mode & 0o777) !== 0o600 || s.size > 8192)
      throw new Error("unsafe staged key");
    privateKey = crypto.createPrivateKey(fs.readFileSync(fd));
  } finally { fs.closeSync(fd); }
}
if (privateKey.asymmetricKeyType !== "ed25519") throw new Error("unexpected key type");
const publicKey = crypto.createPublicKey(privateKey);
console.log(JSON.stringify({
  publicKeyPem: publicKey.export({type:"spki",format:"pem"}).toString(),
  publicKeyFingerprintSha256: crypto.createHash("sha256")
    .update(publicKey.export({type:"spki",format:"der"})).digest("hex")
}));
"""


def private_dir(path):
    if not path.exists():
        path.mkdir(mode=0o700)
    info = path.lstat()
    if not stat.S_ISDIR(info.st_mode) or info.st_uid != 0 or info.st_mode & 0o077:
        raise ValueError("Unsafe staging directory; nothing will be repaired automatically")


def read_json(path):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as stream:
        info = os.fstat(stream.fileno())
        if not stat.S_ISREG(info.st_mode) or info.st_uid != 0 or info.st_size > 65536 or info.st_mode & 0o077:
            raise ValueError("Unsafe staging metadata")
        data = stream.read(65537)
    if len(data) > 65536:
        raise ValueError("Staging metadata exceeds limit")
    return json.loads(data)


def write_json(path, value):
    fd, temporary = tempfile.mkstemp(prefix=".metadata-", dir=path.parent)
    try:
        with os.fdopen(fd, "w") as stream:
            json.dump(value, stream, sort_keys=True)
            stream.write("\n")
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, path)
        directory = os.open(path.parent, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(directory)
        finally:
            os.close(directory)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def service_snapshot():
    result = subprocess.run(
        ["/usr/bin/systemctl", "show", *UNITS, "--no-pager",
         "--property=Id,ActiveState,SubState,MainPID"],
        capture_output=True, text=True, timeout=15)
    if result.returncode:
        raise RuntimeError("Service readback failed")
    records = {}
    for block in result.stdout.strip().split("\n\n"):
        fields = dict(line.split("=", 1) for line in block.splitlines() if "=" in line)
        records[fields.get("Id")] = fields
    return records


def assert_services(records):
    stopped = records.get(UNITS[0], {})
    if (stopped.get("ActiveState"), stopped.get("SubState"), stopped.get("MainPID")) != ("inactive", "dead", "0"):
        raise ValueError("Pentest agent must remain stopped")
    for unit in UNITS[1:]:
        if records.get(unit, {}).get("ActiveState") != "active" or records[unit].get("MainPID", "0") == "0":
            raise ValueError("Existing agent state needs review before staging")


def require_terminal():
    fd = os.open("/dev/tty", os.O_RDWR | os.O_NOCTTY | os.O_CLOEXEC)
    try:
        if not os.isatty(fd):
            raise ValueError("A private interactive Pi2 console is required")
    finally:
        os.close(fd)


def public_identity(stage, fresh):
    result = subprocess.run(
        ["/usr/bin/node", "--input-type=module", "-", str(stage), "fresh" if fresh else "existing"],
        input=NODE_PROGRAM, capture_output=True, text=True, timeout=15,
        env={"PATH": "/usr/bin:/bin"})
    if result.returncode:
        raise RuntimeError("Staged key operation failed; raw diagnostics withheld")
    identity = json.loads(result.stdout)
    if not re.fullmatch("[a-f0-9]{64}", identity.get("publicKeyFingerprintSha256", "")):
        raise ValueError("Unexpected public fingerprint")
    return identity


def ticket_id(ticket):
    match = re.fullmatch(
        r"([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\.[A-Za-z0-9_-]{20,128}",
        ticket)
    if not match:
        raise ValueError("Invalid one-time ticket format; value withheld")
    return match.group(1)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def stage_api(record, config=None):
    """Retained stages stay pinned; the new default never migrates an identity."""
    value = record.get("apiBaseUrl")
    if value is None:
        value = config.get("apiBaseUrl") if config is not None else LEGACY_API
    if value not in CLOUD_APIS:
        raise ValueError("Unrecognized staged API destination; retain files for review")
    if config is not None and config.get("apiBaseUrl") != value:
        raise ValueError("Staged API destination mismatch; no migration performed")
    return value


def enroll(record, identity, ticket):
    context = ssl.create_default_context(cafile="/etc/ssl/certs/ca-certificates.crt")
    opener = urllib.request.build_opener(
        urllib.request.ProxyHandler({}), NoRedirect(),
        urllib.request.HTTPSHandler(context=context))
    body = {"nodeId": record["nodeId"], "keyId": record["keyId"],
            "publicKeyPem": identity["publicKeyPem"]}
    request = urllib.request.Request(
        stage_api(record) + "/api/telemetry/pi2/enroll", data=json.dumps(body).encode(),
        headers={"Authorization": "Bearer " + ticket, "Content-Type": "application/json"},
        method="POST")
    with opener.open(request, timeout=15) as response:
        if response.status not in (200, 201):
            raise ValueError("Unexpected enrollment response")
        raw = response.read(65537)
    if len(raw) > 65536:
        raise ValueError("Enrollment response exceeds limit")
    key = json.loads(raw).get("key")
    expected = {"nodeId": record["nodeId"], "keyId": record["keyId"],
                "algorithm": "Ed25519", "status": "active"}
    if not isinstance(key, dict) or any(key.get(k) != v for k, v in expected.items()):
        raise ValueError("Enrollment response identity mismatch")


def resolve_stage(marker):
    value = read_json(marker).get("directory", "")
    path = Path(value)
    if path.parent != ROOT or not re.fullmatch(r"candidate-[A-Za-z0-9_-]+", path.name):
        raise ValueError("Unexpected stage reference")
    if not path.exists() or not (path / "data").exists():
        raise ValueError("Retained stage is missing; nothing will be recreated")
    private_dir(path)
    private_dir(path / "data")
    return path


def execute(stage_requested=False, resume=False):
    if not stage_requested and not resume:
        return {"status": "READ_ONLY_NO_ACTION", "stageMarkerPresent": (ROOT / "current.json").exists()}
    if os.geteuid() != 0 or platform.system() != "Linux" or platform.machine() not in ("aarch64", "arm64"):
        raise ValueError("Staging requires approved Linux ARM64 Pi2 administrator access")
    if any(p.is_symlink() for p in (Path("/var"), Path("/var/lib"), ROOT)):
        raise ValueError("Symlinked staging parent requires review")
    before = service_snapshot()
    assert_services(before)
    # Require a real private terminal before creating files or asking for a ticket.
    require_terminal()
    private_dir(ROOT)
    fd = os.open(ROOT / "lock", os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW | os.O_NONBLOCK, 0o600)
    with os.fdopen(fd, "r+") as lock:
        info = os.fstat(lock.fileno())
        if not stat.S_ISREG(info.st_mode) or info.st_uid != 0 or info.st_mode & 0o077:
            raise ValueError("Unsafe staging lock")
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        marker = ROOT / "current.json"
        if marker.is_symlink():
            raise ValueError("Symlinked stage reference requires review")
        if marker.exists() and not resume:
            stage = resolve_stage(marker)
            return {"status": "STAGE_ALREADY_EXISTS_NO_ACTION", "stageDirectory": str(stage),
                    "instruction": "Retain this stage; review before explicit same-ticket resume."}
        if resume and not marker.exists():
            raise ValueError("No existing stage to resume; no key will be generated")
        fresh = not marker.exists()
        if fresh:
            stage = Path(tempfile.mkdtemp(prefix="candidate-", dir=ROOT))
            private_dir(stage / "data")
            node = "pi2-pentesting-owner-" + uuid.uuid4().hex[:12]
            record = {"nodeId": node, "keyId": node + "-ed25519",
                      "phase": "KEY_PREPARATION", "apiBaseUrl": API}
            write_json(marker, {"directory": str(stage)})
            write_json(stage / "stage.json", record)
        else:
            stage = resolve_stage(marker)
            record = read_json(stage / "stage.json")
        retained_config = read_json(stage / "agent.json") if (stage / "agent.json").exists() else None
        api = stage_api(record, retained_config)
        record["apiBaseUrl"] = api
        if not re.fullmatch(r"pi2-pentesting-owner-[a-f0-9]{12}", record.get("nodeId", "")):
            raise ValueError("Unexpected staged node identity; existing identities will not be enrolled")
        if record.get("keyId") != record["nodeId"] + "-ed25519":
            raise ValueError("Staged key ID mismatch")
        if record.get("phase") not in ("KEY_PREPARATION", "ENROLLMENT_OUTCOME_PENDING", "ENROLLED_AWAITING_READBACK"):
            raise ValueError("Unknown stage phase requires review")
        report = {"stageDirectory": str(stage), "nodeId": record["nodeId"], "keyId": record["keyId"],
                  "activePentestReady": False, "senderStarted": False,
                  "ownerBindingReceiverReadback": "PENDING", "releaseSignature": "NOT_PROVIDED"}
        try:
            identity = public_identity(stage, fresh)
            fingerprint = identity["publicKeyFingerprintSha256"]
            if not fresh and record.get("publicKeyFingerprintSha256") != fingerprint:
                raise ValueError("Staged identity differs; no regeneration or enrollment permitted")
            record["publicKeyFingerprintSha256"] = fingerprint
            report["publicKeyFingerprintSha256"] = fingerprint
            if record["phase"] == "ENROLLED_AWAITING_READBACK":
                report["status"] = record["phase"]
                report["serviceSnapshotUnchanged"] = service_snapshot() == before
                if not report["serviceSnapshotUnchanged"]:
                    report["status"] = "SERVICE_STATE_CHANGED_REVIEW_REQUIRED"
                return report
            config = {"apiBaseUrl": api, "nodeId": record["nodeId"], "role": "pentest",
                      "label": "Pi2 owner staging (same physical Pi; no sender)",
                      "keyId": record["keyId"], "enrolled": False}
            write_json(stage / "agent.json", config)
            write_json(stage / "stage.json", record)
            print("New staged node ID: " + record["nodeId"], flush=True)
            print("In the production Pi Fleet Add a Pi dialog, choose Pentesting Pi.", flush=True)
            print("Set Actual Pi node ID to the ID above and issue a one-time ticket.", flush=True)
            print("Do NOT run its installer. Enter the ticket only at the hidden prompt.", flush=True)
            with warnings.catch_warnings():
                warnings.simplefilter("error", getpass.GetPassWarning)
                ticket = getpass.getpass("One-time enrollment ticket (hidden): ")
            identifier = ticket_id(ticket)
            if record.get("ticketId") and identifier != record["ticketId"]:
                raise ValueError("Resume requires the original ticket ID; receiver review required before replacing it")
            record.update(ticketId=identifier, phase="ENROLLMENT_OUTCOME_PENDING")
            report["ticketId"] = identifier
            write_json(stage / "stage.json", record)
            enroll(record, identity, ticket)
            del ticket
            config["enrolled"] = True
            write_json(stage / "agent.json", config)
            record["phase"] = "ENROLLED_AWAITING_READBACK"
            write_json(stage / "stage.json", record)
            report["status"] = record["phase"]
        except BaseException as error:
            report["status"] = "STAGE_RETAINED_REVIEW_REQUIRED"
            report["reason"] = str(error) if isinstance(error, ValueError) else type(error).__name__
        try:
            report["serviceSnapshotUnchanged"] = service_snapshot() == before
            if not report["serviceSnapshotUnchanged"]:
                report["status"] = "SERVICE_STATE_CHANGED_REVIEW_REQUIRED"
        except Exception:
            report["serviceSnapshotUnchanged"] = "UNVERIFIED"
            report["status"] = "SERVICE_READBACK_UNVERIFIED"
        return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--stage", action="store_true")
    group.add_argument("--resume", action="store_true")
    arguments = parser.parse_args()
    try:
        outcome = execute(arguments.stage, arguments.resume)
    except Exception as error:
        outcome = {"status": "BLOCKED", "reason":
                   str(error) if isinstance(error, ValueError) else type(error).__name__}
    print(json.dumps(outcome, indent=2), flush=True)
    raise SystemExit(0 if outcome["status"] in ("READ_ONLY_NO_ACTION", "ENROLLED_AWAITING_READBACK") else 1)

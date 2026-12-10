#!/usr/bin/env python3
"""One staged identity, one metadata receipt. Never runs a sender or installer."""
import argparse
import base64
from datetime import datetime, timezone
import fcntl
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import platform
import re
import ssl
import stat
import subprocess
import sys
import urllib.request

if "gp_pi2_owner_stage" not in sys.modules:
    spec = importlib.util.spec_from_file_location(
        "gp_pi2_owner_stage", Path(__file__).with_name("stage-pi2-owner.py"))
    support = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(support)
    sys.modules["gp_pi2_owner_stage"] = support
stage = sys.modules["gp_pi2_owner_stage"]

PAYLOAD = {
    "role": "pentest",
    "label": "Pi2 isolated signing check (same physical Pi; no sender)",
    "purpose": "owner-staging-key-possession-check",
    "mode": "one-shot-metadata-only",
    "activePentestReady": False,
    "serviceSenderStarted": False,
    "captureRequested": False,
    "scanRequested": False,
    "hardwareIdentityAttested": False,
}
SIGNING_FIELDS = ("algorithm", "epochSeq", "formatVersion", "issuedAt",
                  "keyId", "nodeId", "payload", "prevReceiptHash")
NODE_PROGRAM = r"""
import crypto from "node:crypto";
import fs from "node:fs";
const [directory, fingerprint, mode, encoded] = process.argv.slice(2);
const fd = fs.openSync(directory + "/data/identity-ed25519.pem",
  fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
let privateKey;
try {
  const s = fs.fstatSync(fd);
  if (!s.isFile() || s.uid !== 0 || (s.mode & 0o777) !== 0o600 ||
      s.size < 1 || s.size > 8192) throw new Error("unsafe staged key");
  privateKey = crypto.createPrivateKey(fs.readFileSync(fd));
} finally { fs.closeSync(fd); }
if (privateKey.asymmetricKeyType !== "ed25519") throw new Error("wrong key type");
const publicKey = crypto.createPublicKey(privateKey);
const actual = crypto.createHash("sha256")
  .update(publicKey.export({type:"spki",format:"der"})).digest("hex");
if (actual !== fingerprint) throw new Error("wrong staged identity");
const receipt = JSON.parse(encoded);
const canonical = v => v === null || typeof v !== "object" ? JSON.stringify(v)
  : Array.isArray(v) ? "[" + v.map(canonical).join(",") + "]"
  : "{" + Object.keys(v).sort().map(k => JSON.stringify(k)+":"+canonical(v[k])).join(",") + "}";
const keys = ["algorithm","epochSeq","formatVersion","issuedAt",
  "keyId","nodeId","payload","prevReceiptHash"];
const preimage = Buffer.from(canonical(Object.fromEntries(keys.map(k => [k, receipt[k]]))));
if (mode === "sign") receipt.signature = crypto.sign(null, preimage, privateKey).toString("base64");
else if (mode !== "verify") throw new Error("unsupported operation");
if (!crypto.verify(null, preimage, publicKey, Buffer.from(receipt.signature, "base64")))
  throw new Error("invalid retained signature");
console.log(JSON.stringify({receipt, receiptHash: crypto.createHash("sha256")
  .update("GP-PI-RECEIPT-v1\0").update(preimage).digest("hex")}));
"""


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False)


def receipt_hash(receipt):
    preimage = canonical({key: receipt[key] for key in SIGNING_FIELDS})
    return hashlib.sha256(b"GP-PI-RECEIPT-v1\0" + preimage.encode()).hexdigest()


def valid_time(value):
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z", value):
        raise ValueError("Invalid receipt timestamp")
    datetime.fromisoformat(value.replace("Z", "+00:00"))


def validate_receipt(receipt, node):
    if not isinstance(receipt, dict) or set(receipt) != set(SIGNING_FIELDS) | {"signature", "role", "label"}:
        raise ValueError("Unexpected retained receipt fields")
    expected = {"nodeId": node, "keyId": node + "-ed25519", "algorithm": "Ed25519",
                "prevReceiptHash": "GENESIS", "payload": PAYLOAD,
                "role": PAYLOAD["role"], "label": PAYLOAD["label"]}
    if any(canonical(receipt.get(k)) != canonical(v) for k, v in expected.items()):
        raise ValueError("Retained receipt is not the approved metadata-only check")
    if any(type(receipt.get(k)) is not int or receipt[k] != 1 for k in ("formatVersion", "epochSeq")):
        raise ValueError("Only the first staged receipt is allowed")
    valid_time(receipt.get("issuedAt"))
    signature = receipt.get("signature")
    if not isinstance(signature, str) or len(base64.b64decode(signature, validate=True)) != 64:
        raise ValueError("Invalid signature encoding")


def crypto_operation(directory, fingerprint, receipt, mode):
    result = subprocess.run(
        ["/usr/bin/node", "--input-type=module", "-", str(directory), fingerprint, mode, canonical(receipt)],
        input=NODE_PROGRAM, capture_output=True, text=True, timeout=15,
        env={"PATH": "/usr/bin:/bin"})
    if result.returncode:
        raise RuntimeError("Staged signing/verification failed; raw diagnostics withheld")
    if len(result.stdout) > 16384:
        raise ValueError("Signing result exceeds limit")
    value = json.loads(result.stdout)
    if value.get("receiptHash") != receipt_hash(value["receipt"]):
        raise ValueError("Local canonical receipt hash mismatch")
    return value


def send_receipt(wire, api=stage.API):
    context = ssl.create_default_context(cafile="/etc/ssl/certs/ca-certificates.crt")
    opener = urllib.request.build_opener(
        urllib.request.ProxyHandler({}), stage.NoRedirect(),
        urllib.request.HTTPSHandler(context=context))
    request = urllib.request.Request(
        api + "/api/telemetry/ingest", data=wire.encode(),
        headers={"Content-Type": "application/json"}, method="POST")
    with opener.open(request, timeout=15) as response:
        if response.status != 200:
            raise ValueError("Unexpected receipt response status")
        raw = response.read(65537)
    if len(raw) > 65536:
        raise ValueError("Receipt response exceeds limit")
    return json.loads(raw)


def confirm_response(response, receipt, digest):
    if not isinstance(response, dict):
        raise ValueError("Malformed receipt confirmation")
    returned = response.get("receipt")
    verification = returned.get("verification") if isinstance(returned, dict) else None
    if (response.get("ok") is not True or not isinstance(returned, dict) or
            returned.get("accepted") is not True or
            returned.get("nodeId") != receipt["nodeId"] or
            type(returned.get("epochSeq")) is not int or returned["epochSeq"] != 1 or
            not isinstance(verification, dict) or verification.get("status") != "verified" or
            verification.get("method") != "Ed25519" or
            verification.get("keyId") != receipt["keyId"] or
            verification.get("receiptHash") != digest):
        raise ValueError("Receiver did not confirm this exact signed receipt")
    valid_time(verification.get("verifiedAt"))
    return {"receiptHash": digest, "verifiedAt": verification["verifiedAt"]}


def perform(directory, node, fingerprint, retry, api=stage.API):
    journal_path = directory / "one-shot-receipt.json"
    if journal_path.is_symlink():
        raise ValueError("Symlinked receipt journal requires review")
    retained = journal_path.exists()
    if retry and not retained:
        raise ValueError("No retained receipt to retry; nothing will be generated")
    if retained:
        journal = stage.read_json(journal_path)
        wire = journal.get("receiptBytes")
        if not isinstance(wire, str) or len(wire.encode()) > 16384:
            raise ValueError("Invalid retained receipt bytes")
        receipt = json.loads(wire)
        validate_receipt(receipt, node)
        if wire != canonical(receipt) + "\n":
            raise ValueError("Retained wire bytes differ from the original canonical encoding")
        checked = crypto_operation(directory, fingerprint, receipt, "verify")
        digest = checked["receiptHash"]
        if journal.get("receiptHash") != digest:
            raise ValueError("Retained receipt hash mismatch")
        phase = journal.get("phase")
        if phase not in ("PREPARED", "POST_OUTCOME_PENDING", "ACKNOWLEDGED"):
            raise ValueError("Unknown receipt state requires review")
    else:
        issued = datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")
        unsigned = {"formatVersion": 1, "nodeId": node, "keyId": node + "-ed25519",
                    "algorithm": "Ed25519", "epochSeq": 1, "issuedAt": issued,
                    "prevReceiptHash": "GENESIS", "payload": dict(PAYLOAD),
                    "role": PAYLOAD["role"], "label": PAYLOAD["label"]}
        checked = crypto_operation(directory, fingerprint, unsigned, "sign")
        receipt, digest = checked["receipt"], checked["receiptHash"]
        validate_receipt(receipt, node)
        if {k: v for k, v in receipt.items() if k != "signature"} != unsigned:
            raise ValueError("Signing changed the approved receipt")
        wire = canonical(receipt) + "\n"
        journal = {"phase": "PREPARED", "receiptBytes": wire, "receiptHash": digest}
        stage.write_json(journal_path, journal)
        phase = "PREPARED"
    report = {"nodeId": node, "keyId": node + "-ed25519", "epochSeq": 1,
              "receiptHash": digest, "issuedAt": receipt["issuedAt"],
              "publicKeyFingerprintSha256": fingerprint, "senderServiceStarted": False,
              "activePentestReady": False, "hardwareIdentityAttested": False,
              "productionReadback": "PENDING", "releaseSignature": "NOT_PROVIDED",
              "networkAttemptedThisRun": False}
    if phase == "ACKNOWLEDGED":
        ack = journal.get("ack")
        if not isinstance(ack, dict) or ack.get("receiptHash") != digest:
            raise ValueError("Retained acknowledgement mismatch")
        valid_time(ack.get("verifiedAt"))
        return {**report, "status": "ALREADY_ACKNOWLEDGED_NO_POST", "verifiedAt": ack["verifiedAt"]}
    if retained and not retry:
        return {**report, "status": "RETAINED_RECEIPT_REVIEW_REQUIRED",
                "instruction": "No POST repeated. Retain files for receiver readback before explicit exact-byte retry."}
    journal["phase"] = "POST_OUTCOME_PENDING"
    stage.write_json(journal_path, journal)
    report["networkAttemptedThisRun"] = True
    try:
        acknowledgement = confirm_response(send_receipt(wire, api), receipt, digest)
        journal.update(phase="ACKNOWLEDGED", ack=acknowledgement)
        stage.write_json(journal_path, journal)
        return {**report, "status": "ACKNOWLEDGED_AWAITING_READBACK", **acknowledgement}
    except BaseException as error:
        # Never reflect arbitrary HTTP bodies, server text or process diagnostics.
        return {**report, "status": "RETAINED_RECEIPT_REVIEW_REQUIRED",
                "reason": type(error).__name__}


def protected_existing_directory(path):
    info = path.lstat()
    if not stat.S_ISDIR(info.st_mode) or info.st_uid != 0 or info.st_mode & 0o077:
        raise ValueError("Unsafe existing directory")


def inspect_stage(node, fingerprint):
    """Read only public metadata and service state; no key reads or mutations."""
    result = {"status": "INSPECTION_INCOMPLETE", "readOnly": True,
              "signingAttempted": False, "networkAttemptedThisRun": False,
              "filesWritten": False, "senderServiceStarted": False,
              "activePentestReady": False, "checks": {}}
    checks = result["checks"]
    step = "public_pins"
    try:
        checks["publicPinsWellFormed"] = (
            isinstance(node, str) and re.fullmatch(r"pi2-pentesting-owner-[a-f0-9]{12}", node) is not None and
            isinstance(fingerprint, str) and re.fullmatch(r"[a-f0-9]{64}", fingerprint) is not None)
        step = "host"
        checks["approvedLinuxArm64Root"] = (
            os.geteuid() == 0 and platform.system() == "Linux" and
            platform.machine() in ("aarch64", "arm64"))
        if not checks["approvedLinuxArm64Root"]:
            result.update(status="INSPECTION_BLOCKED", failedStep=step)
            return result
        step = "staging_root"
        checks["stagingRootExists"] = stage.ROOT.exists()
        checks["stagingParentsNotSymlinks"] = not any(
            p.is_symlink() for p in (Path("/var"), Path("/var/lib"), stage.ROOT))
        if not checks["stagingRootExists"] or not checks["stagingParentsNotSymlinks"]:
            result.update(status="INSPECTION_BLOCKED", failedStep=step)
            return result
        result["stagingRootMode"] = oct(stage.ROOT.lstat().st_mode & 0o777)
        protected_existing_directory(stage.ROOT)
        checks["stagingRootProtected"] = True
        step = "service_snapshot"
        services = stage.service_snapshot()
        # Only fixed unit IDs, booleans and numeric PIDs are returned.
        result["services"] = {}
        for unit in stage.UNITS:
            fields = services.get(unit, {})
            pid = fields.get("MainPID", "")
            result["services"][unit] = {
                "active": fields.get("ActiveState") == "active",
                "inactiveDead": (fields.get("ActiveState"), fields.get("SubState")) == ("inactive", "dead"),
                "mainPid": int(pid) if re.fullmatch(r"[0-9]{1,12}", pid) else None}
        try:
            stage.assert_services(services)
            checks["requiredServiceStates"] = True
        except ValueError:
            checks["requiredServiceStates"] = False
        step = "staging_lock"
        fd = os.open(stage.ROOT / "lock", os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
        with os.fdopen(fd, "rb") as lock:
            info = os.fstat(lock.fileno())
            checks["lockProtectedRegularFile"] = (
                stat.S_ISREG(info.st_mode) and info.st_uid == 0 and not info.st_mode & 0o077)
            if not checks["lockProtectedRegularFile"]:
                result.update(status="INSPECTION_BLOCKED", failedStep=step)
                return result
            fcntl.flock(lock, fcntl.LOCK_SH | fcntl.LOCK_NB)
            step = "stage_marker_and_directories"
            value = stage.read_json(stage.ROOT / "current.json").get("directory", "")
            directory = Path(value)
            if directory.parent != stage.ROOT or not re.fullmatch(r"candidate-[A-Za-z0-9_-]+", directory.name):
                raise ValueError("Unexpected stage reference")
            protected_existing_directory(directory)
            protected_existing_directory(directory / "data")
            checks["retainedStageProtected"] = True
            step = "stage_metadata"
            record = stage.read_json(directory / "stage.json")
            checks["enrollmentPhaseMatches"] = record.get("phase") == "ENROLLED_AWAITING_READBACK"
            checks["recordNodeMatchesPin"] = record.get("nodeId") == node
            checks["recordKeyMatchesPin"] = record.get("keyId") == node + "-ed25519"
            checks["recordFingerprintMatchesPin"] = record.get("publicKeyFingerprintSha256") == fingerprint
            step = "staged_config"
            config = stage.read_json(directory / "agent.json")
            try:
                stage.stage_api(record, config)
                checks["configApiMatches"] = True
            except ValueError:
                checks["configApiMatches"] = False
            checks["configNodeMatchesPin"] = config.get("nodeId") == node
            checks["configKeyMatchesPin"] = config.get("keyId") == node + "-ed25519"
            checks["configEnrolledTrue"] = config.get("enrolled") is True
            checks["configRolePentest"] = config.get("role") == "pentest"
            journal = directory / "one-shot-receipt.json"
            result["receiptJournalPresent"] = journal.exists() or journal.is_symlink()
            result["receiptJournalSymlink"] = journal.is_symlink()
            checks["receiptJournalNotSymlink"] = not journal.is_symlink()
        result["failedChecks"] = [key for key, value in checks.items() if not value]
        result["status"] = "INSPECTION_PASSED" if not result["failedChecks"] else "INSPECTION_FAILED"
    except Exception as error:
        # Do not echo metadata values, decoder messages, raw peer text or secrets.
        result.update(status="INSPECTION_BLOCKED", failedStep=step, reason=type(error).__name__)
    return result


def execute(send=False, retry=False, node=None, fingerprint=None, inspect=False):
    if inspect:
        return inspect_stage(node, fingerprint)
    if not send and not retry:
        return {"status": "READ_ONLY_NO_ACTION"}
    if (not isinstance(node, str) or not re.fullmatch(r"pi2-pentesting-owner-[a-f0-9]{12}", node) or
            not isinstance(fingerprint, str) or not re.fullmatch(r"[a-f0-9]{64}", fingerprint)):
        raise ValueError("Explicit staged node and public fingerprint pins are required")
    if os.geteuid() != 0 or platform.system() != "Linux" or platform.machine() not in ("aarch64", "arm64"):
        raise ValueError("Run only with approved administrator access on Linux ARM64 Pi2")
    if not stage.ROOT.exists() or any(p.is_symlink() for p in (Path("/var"), Path("/var/lib"), stage.ROOT)):
        raise ValueError("Existing, non-symlinked staging root is required")
    stage.private_dir(stage.ROOT)
    before = stage.service_snapshot()
    stage.assert_services(before)
    fd = os.open(stage.ROOT / "lock", os.O_RDWR | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "r+") as lock:
        info = os.fstat(lock.fileno())
        if not stat.S_ISREG(info.st_mode) or info.st_uid != 0 or info.st_mode & 0o077:
            raise ValueError("Unsafe staging lock")
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        directory = stage.resolve_stage(stage.ROOT / "current.json")
        record = stage.read_json(directory / "stage.json")
        config = stage.read_json(directory / "agent.json")
        if (record.get("phase") != "ENROLLED_AWAITING_READBACK" or
                record.get("nodeId") != node or record.get("keyId") != node + "-ed25519" or
                record.get("publicKeyFingerprintSha256") != fingerprint or
                config.get("nodeId") != node or
                config.get("keyId") != node + "-ed25519" or config.get("enrolled") is not True or
                config.get("role") != "pentest"):
            raise ValueError("Existing stage does not match the explicitly pinned enrollment")
        try:
            result = perform(directory, node, fingerprint, retry, stage.stage_api(record, config))
        except Exception as error:
            result = {"status": "BLOCKED_RETAIN_FILES", "reason": type(error).__name__,
                      "senderServiceStarted": False, "activePentestReady": False}
        try:
            result["serviceSnapshotUnchanged"] = stage.service_snapshot() == before
            if not result["serviceSnapshotUnchanged"]:
                result["status"] = "SERVICE_STATE_CHANGED_REVIEW_REQUIRED"
        except Exception:
            result["status"] = "SERVICE_READBACK_UNVERIFIED"
            result["serviceSnapshotUnchanged"] = "UNVERIFIED"
        return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    action = parser.add_mutually_exclusive_group()
    action.add_argument("--send", action="store_true")
    action.add_argument("--retry", action="store_true")
    action.add_argument("--inspect", action="store_true")
    parser.add_argument("--expected-node-id")
    parser.add_argument("--expected-fingerprint")
    args = parser.parse_args()
    try:
        result = execute(args.send, args.retry, args.expected_node_id, args.expected_fingerprint, args.inspect)
    except Exception as error:
        result = {"status": "BLOCKED", "reason": type(error).__name__}
    print(json.dumps(result, indent=2), flush=True)
    raise SystemExit(0 if result["status"] in (
        "READ_ONLY_NO_ACTION", "ACKNOWLEDGED_AWAITING_READBACK",
        "ALREADY_ACKNOWLEDGED_NO_POST", "INSPECTION_PASSED") else 1)

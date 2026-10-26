"""Read-only closed-segment verification and bounded native acceptance."""
import hashlib
from pathlib import Path
import re
import struct
import time

from policy import STATE, digest, network, read_bytes, read_json, safe_dir, validate
from writer import MAGIC


def source_release_intact():
    directory = Path(__file__).resolve().parent
    if not re.fullmatch(r"[a-f0-9]{16}", directory.name):
        return False
    names = ("agent.py", "capture.py", "policy.py", "verify.py", "writer.py")
    value = b"".join(name.encode() + b"\0" + read_bytes(directory / name, 2 * 1024 * 1024)
                     for name in names)
    return hashlib.sha256(value).hexdigest()[:16] == directory.name


def verify_segment(relative, root=STATE):
    parts = Path(relative).parts
    if (len(parts) != 5 or parts[0] != "engagements" or
            not re.fullmatch(r"[a-zA-Z0-9_-]{1,48}", parts[1]) or
            not re.fullmatch(r"[a-f0-9]{16}", parts[2]) or
            not re.fullmatch(r"[a-f0-9]{32}", parts[3]) or
            not re.fullmatch(r"segment-[0-9]{8}\.pcap", parts[4])):
        raise ValueError("EXPLICIT_ARCHIVE_RELATIVE_PATH_REQUIRED")
    directory = root
    safe_dir(directory)
    for part in parts[:-1]:
        directory /= part
        safe_dir(directory)
    path = directory / parts[-1]
    data = read_bytes(path, 16 * 1024 * 1024)
    receipt = read_json(path.with_suffix(".json"))
    if (receipt["file"] != path.name or receipt["session"] != parts[3] or
            receipt["engagement"] != parts[1] or receipt["networkFingerprint"][:16] != parts[2] or
            receipt["bytes"] != len(data) or receipt["sha256"] != hashlib.sha256(data).hexdigest()):
        raise ValueError("SEGMENT_CHECKSUM_OR_BINDING_MISMATCH")
    if len(data) < 24 or data[:4] not in MAGIC:
        raise ValueError("INVALID_ARCHIVED_PCAP")
    endian = MAGIC[data[:4]]
    major, minor, _, _, snaplen, _ = struct.unpack(endian + "HHIIII", data[4:24])
    if (major, minor) != (2, 4) or snaplen != 256:
        raise ValueError("UNEXPECTED_ARCHIVE_HEADER")
    offset, count = 24, 0
    while offset < len(data):
        if len(data) - offset < 16:
            raise ValueError("INCOMPLETE_ARCHIVED_RECORD")
        _, _, captured, original = struct.unpack(endian + "IIII", data[offset:offset + 16])
        if captured > snaplen or captured > original or offset + 16 + captured > len(data):
            raise ValueError("INVALID_ARCHIVED_RECORD")
        offset += 16 + captured
        count += 1
    if count != receipt["packets"]:
        raise ValueError("ARCHIVED_COUNT_MISMATCH")
    return {"status": "CLOSED_SEGMENT_CHECKSUM_VERIFIED", "packets": count, "bytes": len(data),
            "sha256": receipt["sha256"], "policySha256": receipt["policySha256"],
            "networkFingerprint": receipt["networkFingerprint"],
            "captureRelease": receipt.get("captureRelease"),
            "scope": "local-byte-and-metadata-check-not-signature-or-hardware-attestation"}


def acceptance(service, root=STATE):
    status = read_json(root / "status.json")
    policy = read_json(root / "active-policy.json")
    checks = {"serviceActive": service.get("ActiveState") == "active",
              "bootStartupEnabled": service.get("UnitFileState") == "enabled",
              "mainPidMatches": service.get("MainPID") == str(status.get("supervisorPid")),
              "freshStatus": 0 <= time.time() - status.get("updatedAt", 0) <= 15,
              "captureRunning": status.get("state") == "CAPTURING" and status.get("captureRunning") is True,
              "sourceReleaseIntact": source_release_intact(),
              "telemetryRunning": status.get("telemetry", {}).get("state") == "RUNNING",
              "currentPolicyBound": False, "currentNetworkBound": False,
              "closedSegmentVerified": False, "packetsObserved": False,
              "kernelDropCounterObserved": status.get("tcpdumpCumulativeCounters", {}).get("droppedByKernel") is not None,
              "noKernelDropsReported": status.get("tcpdumpCumulativeCounters", {}).get("droppedByKernel") == 0}
    verified = None
    if policy:
        validate(policy)
        checks["currentPolicyBound"] = status.get("policySha256") == digest(policy)
        checks["currentNetworkBound"] = network(policy["interface"])["fingerprint"] == policy["networkFingerprint"]
        receipt = status.get("lastClosedSegment")
        if receipt:
            verified = verify_segment(str(Path(status["session"]) / receipt["file"]), root)
            checks["closedSegmentVerified"] = verified["policySha256"] == digest(policy)
            checks["packetsObserved"] = verified["packets"] > 0
    return {"status": "BOUNDED_NATIVE_CAPTURE_PATH_ACCEPTED" if all(checks.values())
            else "NATIVE_CAPTURE_ACCEPTANCE_INCOMPLETE", "checks": checks, "segment": verified,
            "fullQualification": "NOT_YET_ESTABLISHED",
            "remainingNativeEvidence": ["reboot recovery", "sustained-load and storage-limit behavior",
                                        "physical network change and stop-bound timing",
                                        "mirror/TAP or Wi-Fi visibility for the selected engagement"],
            "activeScanAuthority": False, "automaticEvidenceDeletion": False}

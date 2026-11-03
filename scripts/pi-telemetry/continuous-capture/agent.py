#!/usr/bin/env python3
"""GP Pi2 local passive-capture controller and operator console."""
import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path
import platform
import signal
import stat
import subprocess
import sys
import time

# -I intentionally ignores PYTHONPATH; admit only this root-managed package.
DIRECTORY = Path(__file__).resolve().parent
if DIRECTORY.stat().st_uid != 0 or DIRECTORY.stat().st_mode & 0o022:
    if __name__ == "__main__":
        raise SystemExit("Root-managed program directory required")
sys.path.insert(0, str(DIRECTORY))
from policy import (STATE, RUNTIME, UNIT, LEGACY, LEGACY_SHA, atomic_json, audit, bpf,
                    command, digest, network, notify, read_bytes, read_json, safe_dir, scopes, validate)
from capture import Capture, kill_process
from writer import interrupted
from verify import acceptance, verify_segment
from l2scope import assert_window, validate_scope

PROFILE = "governed-local-passive-continuous-capture"
STATES = {"READY_AWAITING_SCOPE", "CAPTURING", "PAUSED_NETWORK", "PAUSED_STORAGE",
          "CAPTURE_ERROR", "STOPPED"}


def unit_state():
    raw = command(["/usr/bin/systemctl", "show", UNIT, "--no-pager",
                   "--property=ActiveState,SubState,UnitFileState,MainPID"], timeout=5)
    result = dict(line.split("=", 1) for line in raw.splitlines() if "=" in line)
    return {key: value for key, value in result.items()
            if key in ("ActiveState", "SubState", "UnitFileState", "MainPID")}


def approve(args, root=STATE):
    if not args.ack_authorized:
        raise ValueError("EXPLICIT_LOCAL_AUTHORIZATION_REQUIRED")
    observed = network(args.interface)
    if not observed["anchored"] and not args.isolated_link:
        raise ValueError("NO_NETWORK_ANCHOR_USE_EXPLICIT_ISOLATED_LINK_APPROVAL")
    layer2 = (validate_scope(read_json(Path(args.layer2_scope)))
              if getattr(args, "layer2_scope", None) else None)
    if layer2:
        assert_window(layer2)
    cidrs = [] if layer2 else scopes(args.cidr or (observed["prefixes"] if args.connected_subnets else []))
    value = {
        "schema": "gp.local-passive-policy.v1", "authority": "local-root-attested-until-revoked",
        "engagement": args.engagement, "interface": args.interface, "cidrs": cidrs,
        "networkFingerprint": observed["fingerprint"], "networkObservation": observed,
        "isolatedLink": args.isolated_link,
        "promiscuous": args.promiscuous, "reserveMiB": args.reserve_mib,
        "retention": "operator-administered-no-automatic-deletion", "approvedAt": time.time()}
    if layer2:
        value["layer2Scope"] = layer2
    policy = validate(value)
    # Compile only: tcpdump -d emits BPF instructions, not packets.
    command(["/usr/bin/tcpdump", "-i", args.interface, "-d", bpf(policy)], timeout=5)
    with control_lock(root):
        audit("POLICY_APPROVED", {"policy": policy, "sha256": digest(policy)}, root)
        atomic_json(root / "active-policy.json", policy)
    return {"status": "POLICY_APPROVED", "policy": policy, "filter": bpf(policy),
            "notice": "Root-local attestation, not signed remote campaign authority"}


class control_lock:
    def __init__(self, root):
        safe_dir(root)
        self.path = root / "control.lock"

    def __enter__(self):
        self.fd = os.open(self.path, os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
        info = os.fstat(self.fd)
        if not stat.S_ISREG(info.st_mode) or info.st_uid != 0 or info.st_mode & 0o077:
            os.close(self.fd)
            raise ValueError("UNSAFE_CONTROL_LOCK")
        fcntl.flock(self.fd, fcntl.LOCK_EX)
        return self

    def __exit__(self, *_):
        os.close(self.fd)


def revoke(root=STATE):
    with control_lock(root):
        audit("POLICY_REVOKED", {}, root)
        atomic_json(root / "active-policy.json", None)
    return {"status": "STOP_REQUESTED", "supervisorRemainsEnabled": True,
            "evidenceDeletion": False}


def tools():
    versions = {}
    for name, executable in (("tcpdump", "/usr/bin/tcpdump"), ("ip", "/usr/sbin/ip"), ("iw", "/usr/sbin/iw")):
        info = Path(executable).stat()
        if info.st_uid != 0 or info.st_mode & 0o022:
            raise ValueError("UNSAFE_CAPTURE_TOOL")
        versions[name] = executable
    versions["captureVersions"] = command(["/usr/bin/tcpdump", "--version"]).splitlines()[:2]
    return versions


def run(root=STATE):
    safe_dir(root)
    config = read_json(RUNTIME)
    tool_versions = tools()
    if hashlib.sha256(read_bytes(LEGACY, 2 * 1024 * 1024)).hexdigest() != LEGACY_SHA:
        raise ValueError("LEGACY_TELEMETRY_SOURCE_CHANGED")
    runtime_lock = os.open(root / "supervisor.lock", os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
    fcntl.flock(runtime_lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    alive = [True]
    for event in (signal.SIGTERM, signal.SIGINT):
        signal.signal(event, lambda *_: alive.__setitem__(0, False))
    capture = telemetry = None
    retry, publish = 0, 0
    last_error = None
    status = {"profile": PROFILE, "state": "READY_AWAITING_SCOPE",
              "activeScanAuthority": False, "remoteDispatch": "READINESS_ONLY",
              "rawUpload": False, "retention": "operator-administered-no-automatic-deletion",
              "snapshotBytes": 256, "rotationSeconds": 60, "rotationBytes": 16777216,
              "interruptedFiles": interrupted(root), "toolVersions": tool_versions}
    audit("SUPERVISOR_STARTED", {"profile": PROFILE}, root)
    notify("READY=1")
    try:
        while alive[0]:
            if telemetry is None or telemetry.poll() is not None:
                if time.monotonic() >= retry:
                    telemetry = subprocess.Popen(
                        ["/usr/bin/node", str(LEGACY)], cwd=str(LEGACY.parent),
                        user=config["telemetryUid"], group=config["telemetryGid"],
                        extra_groups=config["telemetryGroups"], start_new_session=True)
                    retry = time.monotonic() + 30
            status["telemetry"] = {"state": "RUNNING" if telemetry and telemetry.poll() is None else "DEGRADED",
                                   "pid": telemetry.pid if telemetry and telemetry.poll() is None else None}
            try:
                if capture:
                    capture.tick()
                    status.update(state="CAPTURING", **capture.status())
                else:
                    policy = read_json(root / "active-policy.json")
                    if policy is None:
                        status.update(state="READY_AWAITING_SCOPE", captureRunning=False)
                    else:
                        capture = Capture(validate(policy), root)
                        status.update(state="CAPTURING", **capture.status())
                last_error = None
                status.pop("reason", None)
            except Exception as error:
                # Only fixed, locally produced codes; never subprocess/journal output.
                known = {"NETWORK_CHANGED", "UNANCHORED_NETWORK", "NETWORK_EVENT_RECHECK_REQUIRED",
                         "POLICY_REVOKED_OR_CHANGED", "STORAGE_RESERVE_REACHED", "TCPDUMP_EXITED",
                         "INTERFACE_NOT_UP", "UNSUPPORTED_PCAP", "INVALID_PCAP_RECORD",
                         "L2_SCOPE_WINDOW_CLOSED"}
                code = str(error) if str(error) in known else type(error).__name__
                if capture:
                    try:
                        capture.close(code)
                    finally:
                        capture = None
                status.update(state="READY_AWAITING_SCOPE" if code in {"POLICY_REVOKED_OR_CHANGED", "L2_SCOPE_WINDOW_CLOSED"} else
                              "PAUSED_STORAGE" if code == "STORAGE_RESERVE_REACHED" else
                              "PAUSED_NETWORK" if code in {"NETWORK_CHANGED", "UNANCHORED_NETWORK",
                                                          "INTERFACE_NOT_UP", "NETWORK_EVENT_RECHECK_REQUIRED"}
                              else "CAPTURE_ERROR",
                              captureRunning=False, reason=code)
                if last_error != code:
                    audit("CAPTURE_PAUSED", {"reason": code}, root)
                    last_error = code
                time.sleep(1)
            if time.monotonic() >= publish:
                status["updatedAt"] = time.time()
                status["supervisorPid"] = os.getpid()
                atomic_json(root / "status.json", status)
                notify("WATCHDOG=1")
                publish = time.monotonic() + 2
            if not capture:
                time.sleep(0.25)
    finally:
        try:
            if capture:
                capture.close("SUPERVISOR_STOPPED")
        finally:
            if telemetry:
                kill_process(telemetry)
            status.update(state="STOPPED", captureRunning=False, updatedAt=time.time())
            atomic_json(root / "status.json", status)
            os.close(runtime_lock)


def status_report(root=STATE):
    value = read_json(root / "status.json")
    service = unit_state()
    fresh = 0 <= time.time() - value.get("updatedAt", 0) <= 15
    return {"service": service, "statusFresh": fresh, "controller": value,
            "qualification": "NATIVE_ACCEPTANCE_PENDING",
            "note": "Running/enabled and a local checksum are not full qualification or compliance"}


def inventory(root=STATE):
    rows, truncated = [], False
    for folder in sorted((root / "engagements").iterdir()):
        if folder.is_symlink() or not folder.is_dir():
            continue
        total = files = partials = 0
        for path in folder.glob("*/*/*"):
            if path.is_symlink() or not path.is_file():
                continue
            total += path.stat().st_size
            files += path.name.endswith(".pcap")
            partials += path.name.endswith(".partial")
        rows.append({"engagement": folder.name, "closedPcaps": files, "partialFiles": partials,
                     "retainedBytes": total, "directory": str(folder)})
        if len(rows) == 1000:
            truncated = True
            break
    return {"engagements": rows, "truncated": truncated, "automaticDeletion": False}


def main():
    if os.geteuid() != 0 or sys.platform != "linux" or platform.machine() not in ("arm64", "aarch64"):
        raise ValueError("ROOT_ON_NATIVE_ARM64_PI_REQUIRED")
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="action", required=True)
    for name in ("run", "status", "stop", "tools", "inventory", "acceptance"):
        sub.add_parser(name)
    verify = sub.add_parser("verify")
    verify.add_argument("--file", required=True)
    analysis = sub.add_parser("analyze", help="Analyze verified retained PCAPs; never capture or probe")
    analysis.add_argument("--scope", required=True)
    analysis.add_argument("--pcap", action="append", required=True)
    analysis.add_argument("--output", required=True)
    analysis.add_argument("--ack-authorized-analysis", action="store_true")
    inspect = sub.add_parser("inspect")
    inspect.add_argument("--interface", required=True)
    grant = sub.add_parser("approve")
    grant.add_argument("--engagement", required=True)
    grant.add_argument("--interface", required=True)
    choice = grant.add_mutually_exclusive_group(required=True)
    choice.add_argument("--cidr", action="append")
    choice.add_argument("--connected-subnets", action="store_true")
    choice.add_argument("--layer2-scope", help="Private reviewed passive L2 scope JSON; no active authority")
    grant.add_argument("--ack-authorized", action="store_true")
    grant.add_argument("--promiscuous", action="store_true")
    grant.add_argument("--isolated-link", action="store_true")
    grant.add_argument("--reserve-mib", type=int, default=512)
    args = parser.parse_args()
    if args.action == "analyze":
        if not args.ack_authorized_analysis:
            raise ValueError("EXPLICIT_ANALYSIS_AUTHORIZATION_REQUIRED")
        from l2inventory import analyze, read_scope
        from l2report import publish
        receipts = {}
        for file in args.pcap:
            receipt = verify_segment(file)
            receipts[file] = {"status": "LOCAL_CHECKSUM_POLICY_BOUND_NOT_DEVICE_SIGNED",
                              "policySha256": receipt["policySha256"]}
        report = analyze(read_scope(args.scope), args.pcap, receipts)
        publish(report, args.output)
        print(json.dumps({"status": "PASSIVE_REPORT_WRITTEN", "assets": len(report["assets"]),
                          "observedLinks": len(report["links"]), "activeEnrichment": "DISABLED"}))
        return
    if args.action == "run":
        run()
        return
    result = (approve(args) if args.action == "approve" else revoke() if args.action == "stop" else
              network(args.interface) if args.action == "inspect" else tools() if args.action == "tools"
              else inventory() if args.action == "inventory"
              else acceptance(unit_state()) if args.action == "acceptance"
              else verify_segment(args.file) if args.action == "verify"
              else status_report())
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        import re
        code = str(error) if re.fullmatch(r"[A-Z][A-Z0-9_]{0,80}", str(error)) else None
        print(json.dumps({"status": "FAILED", "errorCode": code, "errorClass": type(error).__name__}))
        sys.exit(1)

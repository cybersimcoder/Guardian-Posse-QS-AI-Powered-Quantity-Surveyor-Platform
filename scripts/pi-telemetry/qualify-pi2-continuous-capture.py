#!/usr/bin/env python3
"""Opt-in native validation: one owned Mac, one TCP connect, capture stays on."""
import argparse
import errno
import hashlib
import ipaddress
import json
import os
import platform
import re
import socket
import subprocess
import sys
import time

CLI = "/opt/gp-pi2-continuous/gp-pi2-capture"
TARGET = "192.168.1.165"
PORT = 8080


class CheckError(RuntimeError):
    pass


def local(args):
    value = subprocess.run(args, capture_output=True, text=True, timeout=12,
                           env={"PATH": "/usr/sbin:/usr/bin:/sbin:/bin"})
    if value.returncode:
        raise CheckError("LOCAL_OPERATION_FAILED")
    if len(value.stdout) > 65536:
        raise CheckError("LOCAL_OUTPUT_LIMIT")
    return json.loads(value.stdout)


def qualify():
    if os.geteuid() != 0 or sys.platform != "linux" or platform.machine() not in ("arm64", "aarch64"):
        raise CheckError("RUN_ONLY_AS_ROOT_ON_NATIVE_PI2")
    route = local(["/usr/sbin/ip", "-j", "-4", "route", "get", TARGET])[0]
    interface, source = route.get("dev", ""), route.get("prefsrc", route.get("src", ""))
    source_ip = ipaddress.IPv4Address(source)
    if (not re.fullmatch(r"[A-Za-z0-9_.:-]{1,15}", interface) or interface == "lo" or
            route.get("gateway") or source_ip == ipaddress.IPv4Address(TARGET) or
            source_ip not in ipaddress.IPv4Network("192.168.1.0/24")):
        raise CheckError("CURRENT_MACBOOK_DIRECT_LINK_REQUIRES_REVIEW")
    before = local([CLI, "status"])
    controller = before["controller"]
    if (not before.get("statusFresh") or controller.get("state") != "READY_AWAITING_SCOPE" or
            controller.get("captureRunning")):
        raise CheckError("EXISTING_OR_UNREADY_CAPTURE_REQUIRES_REVIEW")
    print(f"Approving ONLY {source} <-> {TARGET} on {interface}; no LAN-wide scope.", flush=True)
    approved = local([CLI, "approve", "--engagement", "owned-macbook", "--interface", interface,
                      "--cidr", source + "/32", "--cidr", TARGET + "/32", "--ack-authorized"])
    if approved.get("status") != "POLICY_APPROVED":
        raise CheckError("LOCAL_SCOPE_APPROVAL_FAILED")
    expected = hashlib.sha256(json.dumps(approved["policy"], sort_keys=True,
                                        separators=(",", ":")).encode()).hexdigest()
    deadline = time.monotonic() + 20
    while True:
        current = local([CLI, "status"])
        active = current["controller"]
        if (current.get("statusFresh") and active.get("state") == "CAPTURING" and
                active.get("captureRunning") and active.get("policySha256") == expected):
            break
        if time.monotonic() >= deadline:
            raise CheckError("POLICY_RETAINED_CAPTURE_START_NOT_CONFIRMED_CHECK_STATUS")
        time.sleep(1)
    time.sleep(1)
    print(f"One TCP connection attempt to {TARGET}:{PORT}; no payload, banner or credentials.", flush=True)
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as connection:
            connection.bind((source, 0))
            connection.settimeout(3)
            code = connection.connect_ex((TARGET, PORT))
        outcome = ("open" if code == 0 else "refused" if code == errno.ECONNREFUSED else
                   "no_response" if code in (errno.ETIMEDOUT, errno.EAGAIN) else "connection_error")
    except TimeoutError:
        outcome = "no_response"
    except OSError:
        outcome = "connection_error"
    print("Waiting 70 seconds for rotation and drop-counter observation; continuous capture stays on.", flush=True)
    time.sleep(70)
    acceptance = local([CLI, "acceptance"])
    after = local([CLI, "status"])
    return {"status": acceptance["status"], "target": TARGET, "source": source, "interface": interface,
            "tcpProbe": {"port": PORT, "attempts": 1, "state": outcome},
            "acceptance": acceptance, "controller": after["controller"],
            "continuousPolicyRetained": True, "rawPacketUpload": False,
            "fullQualification": "NOT_YET_ESTABLISHED"}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run", action="store_true")
    args = parser.parse_args()
    try:
        result = qualify() if args.run else {"status": "NO_ACTION"}
        print(json.dumps(result, indent=2))
    except Exception as error:
        code = str(error) if isinstance(error, CheckError) else type(error).__name__
        print(json.dumps({"status": "NATIVE_CHECK_INCOMPLETE", "reason": code,
                          "note": "No service reinstall or evidence deletion; inspect controller status."}))
        sys.exit(1)

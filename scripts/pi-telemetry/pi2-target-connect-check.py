#!/usr/bin/env python3
"""Operator-run, unsigned TCP connect test of one authorized private IPv4 host."""
import argparse
from datetime import datetime, timezone
import errno
import ipaddress
import json
import platform
import socket
import sys
import time

PORTS = (22, 80, 443, 445, 548, 631, 3000, 3001, 5000, 5001, 5173, 5432,
         5900, 6379, 8000, 8001, 8080, 8081, 8443, 8765, 8787, 8888, 9000, 9090, 11434)
PRIVATE = tuple(ipaddress.IPv4Network(value) for value in
                ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"))


def check(target, progress=True):
    address = ipaddress.IPv4Address(target)
    if not any(address in network for network in PRIVATE):
        raise ValueError("Only one explicitly authorized RFC1918 IPv4 host is supported")
    if sys.platform != "linux" or platform.machine() not in ("aarch64", "arm64"):
        raise ValueError("Run on the operator-selected ARM64 Pi2, not the cloud workspace or Mac")
    target = str(address)
    start = time.monotonic()
    result = {"target": target, "startedAt": datetime.now(timezone.utc).isoformat(),
              "sourceClass": "operator-run-unsigned-tcp-connect-test",
              "scope": "one host; fixed TCP ports; no banners, logins, exploits or capture",
              "ports": [], "status": "INCOMPLETE"}
    if progress:
        print(f"Testing ONLY {target}: {len(PORTS)} TCP ports, one attempt per port, at most 5 attempts/second.", flush=True)
    try:
        for port in PORTS:
            remaining = 60 - (time.monotonic() - start)
            if remaining <= 0:
                result["status"] = "TIME_BUDGET_REACHED"
                break
            try:
                with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as connection:
                    connection.settimeout(min(1.5, remaining))
                    code = connection.connect_ex((target, port))
                state = ("open" if code == 0 else "refused" if code == errno.ECONNREFUSED
                         else "no_response" if code in (errno.ETIMEDOUT, errno.EAGAIN)
                         else "unreachable" if code in (errno.EHOSTUNREACH, errno.ENETUNREACH)
                         else "connection_error")
            except TimeoutError:
                state = "no_response"
            except OSError:
                state = "connection_error"
            result["ports"].append({"port": port, "state": state})
            if progress:
                print(f"{port}/tcp: {state}", flush=True)
            if state == "unreachable":
                result["status"] = "TARGET_UNREACHABLE_STOPPED"
                break
            time.sleep(min(0.2, max(0, 60 - (time.monotonic() - start))))
        else:
            result["status"] = "CONNECT_TEST_COMPLETE"
    except KeyboardInterrupt:
        result["status"] = "OPERATOR_INTERRUPTED"
    result["elapsedSeconds"] = round(time.monotonic() - start, 2)
    result["openPorts"] = [row["port"] for row in result["ports"] if row["state"] == "open"]
    result["untestedPorts"] = list(PORTS[len(result["ports"]):])
    result["limits"] = "Not a full port scan, service identification, vulnerability verdict, packet capture or physical identity proof."
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run", action="store_true")
    parser.add_argument("--target")
    args = parser.parse_args()
    try:
        result = check(args.target) if args.run else {"status": "NO_ACTION"}
    except Exception as error:
        result = {"status": "TEST_NOT_RUN", "reason": type(error).__name__}
    print(json.dumps(result, indent=2), flush=True)

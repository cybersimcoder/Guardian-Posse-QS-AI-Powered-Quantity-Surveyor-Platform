#!/usr/bin/env python3
"""Read-only, unsigned observations. No scanning, enrollment, credentials or jobs."""
import argparse
import datetime as dt
import hashlib
import http.client
import json
import signal
import subprocess
import sys
import time

START = dt.datetime.fromisoformat("2026-10-02T14:50:00+00:00")
END = dt.datetime.fromisoformat("2026-10-02T15:50:00+00:00")
ORIGIN = "192.168.68.62"
TARGET = "192.168.68.54"
PORT = 8080
PATH = "/health"
MAX_BYTES = 16384


def utc_now():
    return dt.datetime.now(dt.timezone.utc)


def remaining(now):
    if now < START or now >= END:
        raise RuntimeError("Outside approved window; do not extend automatically.")
    return (END - now).total_seconds()


def check_origin():
    if sys.platform != "linux":
        raise RuntimeError("Run on the approved Linux Pi2, not this workspace or Mac.")
    result = subprocess.run(
        ["ip", "-j", "-4", "addr", "show"],
        check=True, capture_output=True, text=True, timeout=3,
    )
    addresses = [
        entry.get("local")
        for interface in json.loads(result.stdout)
        for entry in interface.get("addr_info", [])
    ]
    if ORIGIN not in addresses:
        raise RuntimeError("Approved Pi2 source address is not present; no request sent.")


def alarm_timeout(_signum, _frame):
    raise TimeoutError("Probe deadline reached.")


def probe(budget):
    connection = http.client.HTTPConnection(
        TARGET, PORT, timeout=budget, source_address=(ORIGIN, 0),
    )
    started = time.monotonic()
    signal.setitimer(signal.ITIMER_REAL, budget)
    try:
        connection.request("GET", PATH, headers={"Accept": "application/json"})
        response = connection.getresponse()
        payload = response.read(MAX_BYTES + 1)
        if len(payload) > MAX_BYTES:
            raise RuntimeError("Response exceeded baseline size cap.")
        try:
            json_object = isinstance(json.loads(payload), dict)
        except (ValueError, UnicodeDecodeError):
            json_object = False
        return {
            "httpStatus": response.status,
            "jsonObjectReturned": json_object,
            "bodyBytes": len(payload),
            "bodySha256": hashlib.sha256(payload).hexdigest(),
            "elapsedMs": round((time.monotonic() - started) * 1000, 2),
        }
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)
        connection.close()


def emit(event, **fields):
    print(json.dumps({
        "observedAt": utc_now().isoformat(),
        "event": event,
        "sourceClass": "operator_run_unsigned_http_baseline",
        "originAddress": ORIGIN,
        "target": f"http://{TARGET}:{PORT}{PATH}",
        "verification": {
            "enrolledPiKey": "NOT_CHECKED",
            "fleetSignature": "NOT_CHECKED",
            "relayCustody": "NOT_CHECKED",
            "defenseEnforcement": "NOT_CHECKED",
        },
        **fields,
    }, sort_keys=True, allow_nan=False), flush=True)


def run():
    # Check window before local inventory, and again immediately before traffic.
    initial_budget = remaining(utc_now())
    deadline = time.monotonic() + initial_budget
    check_origin()
    signal.signal(signal.SIGALRM, alarm_timeout)
    emit("BASELINE_STARTED", maxRequests=3, windowEnd=END.isoformat())
    for number in range(1, 4):
        budget = min(5.0, remaining(utc_now()), deadline - time.monotonic())
        if budget <= 0:
            raise RuntimeError("Monotonic window budget exhausted.")
        try:
            observation = probe(budget)
        except Exception as error:
            # Do not print remote bodies, headers, environment values or credentials.
            emit("PROBE_FAILED", sample=number, errorClass=type(error).__name__)
            return 1
        if utc_now() >= END or time.monotonic() >= deadline:
            emit("WINDOW_EXPIRED", sample=number)
            return 1
        if observation["httpStatus"] != 200 or not observation["jsonObjectReturned"]:
            emit("BASELINE_PAUSED", sample=number, **observation)
            return 1
        emit("HTTP_OBSERVED", sample=number, **observation)
        if number < 3:
            time.sleep(min(10.0, remaining(utc_now()), deadline - time.monotonic()))
    emit("BASELINE_COMPLETE", requestsObserved=3, outcome="HTTP_ONLY_NOT_DEFENSE_PROOF")
    return 0


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--acknowledge-scope", action="store_true", required=True)
    parser.parse_args()
    try:
        return run()
    except KeyboardInterrupt:
        emit("OPERATOR_STOPPED")
        return 130
    except Exception as error:
        emit("BLOCKED", errorClass=type(error).__name__, reason=str(error))
        return 1


if __name__ == "__main__":
    sys.exit(main())
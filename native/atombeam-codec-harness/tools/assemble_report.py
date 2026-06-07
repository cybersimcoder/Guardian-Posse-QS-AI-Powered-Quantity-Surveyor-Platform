#!/usr/bin/env python3
"""Assemble the final gate report from static portability checks + the harness JSON.

Honest scope is embedded in the report so any consumer (CI, the web surface) carries
the same caveats: this proves the portability BOUNDARY and codec correctness on this
host only; it is NOT execution on, or certification for, any RTOS.
"""
import argparse
import json
import platform
import subprocess
from datetime import datetime, timezone


def boolify(s: str) -> bool:
    return str(s).strip().lower() == "true"


def compiler_version(cxx: str = "g++") -> str:
    try:
        out = subprocess.check_output([cxx, "--version"], text=True)
        return out.splitlines()[0].strip()
    except Exception:
        return "unknown"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--freestanding-ok", required=True)
    ap.add_argument("--freestanding-detail", required=True)
    ap.add_argument("--noheap-ok", required=True)
    ap.add_argument("--noheap-detail", required=True)
    ap.add_argument("--noos-ok", required=True)
    ap.add_argument("--noos-detail", required=True)
    ap.add_argument("--harness-rc", required=True, type=int)
    ap.add_argument("--harness-json", required=True)
    ap.add_argument("--overall", required=True)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()

    try:
        with open(args.harness_json, "r", encoding="utf-8") as fh:
            harness = json.load(fh)
    except Exception as exc:  # pragma: no cover - defensive
        harness = {
            "harness": "abcodec-harness",
            "gates": {
                "correctness": {"total": 0, "failed": 0, "checks": []},
                "portability_runtime": {"total": 0, "failed": 0, "checks": []},
            },
            "harnessOverall": "fail",
            "error": f"could not read harness json: {exc}",
        }

    static_checks = [
        {
            "name": "freestanding_strict_compile",
            "ok": boolify(args.freestanding_ok),
            "detail": args.freestanding_detail,
        },
        {
            "name": "no_heap_no_os_symbols",
            "ok": boolify(args.noheap_ok),
            "detail": args.noheap_detail,
        },
        {
            "name": "no_os_headers_in_core",
            "ok": boolify(args.noos_ok),
            "detail": args.noos_detail,
        },
    ]
    static_failed = sum(0 if c["ok"] else 1 for c in static_checks)

    correctness = harness.get("gates", {}).get("correctness", {})
    runtime = harness.get("gates", {}).get("portability_runtime", {})

    overall = boolify(args.overall) and args.harness_rc == 0

    report = {
        "tool": "abcodec-harness",
        "schema": 1,
        "scope": (
            "Reference codec + verification harness. Demonstrates the verification "
            "methodology for AtomBeam's edge gate against an OS-independent C++ core."
        ),
        "disclaimer": (
            "Proves the portability BOUNDARY (freestanding, no heap, no OS dependency) "
            "and codec correctness ON THIS HOST only. It is NOT execution on, or "
            "certification for, any RTOS (Zephyr/FreeRTOS/VxWorks/QNX/INTEGRITY/"
            "LynxOS/NuttX/RTEMS). The reference codec is not AtomBeam's proprietary "
            "codec; the CRTA tag uses a demonstration key and a non-FIPS software "
            "HMAC-SHA256. Targeting a named customer RTOS may or may not require "
            "updates as the real deployment platform and operational data arrive."
        ),
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "host": {
            "system": platform.system(),
            "machine": platform.machine(),
            "compiler": compiler_version(),
        },
        "gates": {
            "correctness": {
                "title": "Codec correctness",
                "kind": "runtime",
                "total": correctness.get("total", 0),
                "failed": correctness.get("failed", 0),
                "checks": correctness.get("checks", []),
            },
            "portability_static": {
                "title": "RTOS portability — static boundary",
                "kind": "static",
                "total": len(static_checks),
                "failed": static_failed,
                "checks": static_checks,
            },
            "portability_runtime": {
                "title": "RTOS portability — runtime properties",
                "kind": "runtime",
                "total": runtime.get("total", 0),
                "failed": runtime.get("failed", 0),
                "checks": runtime.get("checks", []),
            },
        },
        "overall": "pass" if overall else "fail",
    }

    with open(args.out, "w", encoding="utf-8") as fh:
        json.dump(report, fh, indent=2)
        fh.write("\n")

    total = sum(g["total"] for g in report["gates"].values())
    failed = sum(g["failed"] for g in report["gates"].values())
    print(f"assembled {args.out}: {total - failed}/{total} checks passed, "
          f"overall={report['overall']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

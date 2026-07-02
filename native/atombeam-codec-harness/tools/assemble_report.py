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
    ap.add_argument("--fwdstd-ok", required=True)
    ap.add_argument("--fwdstd-detail", required=True)
    ap.add_argument("--repro-ok", required=True)
    ap.add_argument("--repro-detail", required=True)
    ap.add_argument("--zerogs-ok", required=True)
    ap.add_argument("--zerogs-detail", required=True)
    ap.add_argument("--noinit-ok", required=True)
    ap.add_argument("--noinit-detail", required=True)
    ap.add_argument("--sanitizer-ok", required=True)
    ap.add_argument("--sanitizer-detail", required=True)
    ap.add_argument("--harness-rc", required=True, type=int)
    ap.add_argument("--harness-json", required=True)
    ap.add_argument("--freertos-rc", required=True, type=int)
    ap.add_argument("--freertos-json", required=True)
    ap.add_argument("--freertos-san-ok", required=True)
    ap.add_argument("--freertos-san-detail", required=True)
    ap.add_argument("--safertos-compile-ok", required=True)
    ap.add_argument("--safertos-compile-detail", required=True)
    ap.add_argument("--safertos-json", required=True)
    ap.add_argument("--safertos-run-rc", required=True, type=int)
    ap.add_argument("--safertos-run-json", required=True)
    ap.add_argument("--safertos-san-ok", required=True)
    ap.add_argument("--safertos-san-detail", required=True)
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
        {
            "name": "forward_std_conformance",
            "ok": boolify(args.fwdstd_ok),
            "detail": args.fwdstd_detail,
        },
        {
            "name": "reproducible_build",
            "ok": boolify(args.repro_ok),
            "detail": args.repro_detail,
        },
        {
            "name": "zero_mutable_global_state",
            "ok": boolify(args.zerogs_ok),
            "detail": args.zerogs_detail,
        },
        {
            "name": "no_static_init",
            "ok": boolify(args.noinit_ok),
            "detail": args.noinit_detail,
        },
    ]
    static_failed = sum(0 if c["ok"] else 1 for c in static_checks)

    # FreeRTOS telemetry demonstrator (POSIX/Linux simulator port). Its own runner
    # emits checks[]; we fold them into a DISTINCT gate group so the simulator-port
    # run is never conflated with the freestanding host boundary. The demo's process
    # exit is folded in as an explicit check so a build/run failure is always visible.
    try:
        with open(args.freertos_json, "r", encoding="utf-8") as fh:
            freertos = json.load(fh)
    except Exception as exc:  # pragma: no cover - defensive
        freertos = {"checks": [], "error": f"could not read freertos json: {exc}"}

    freertos_checks = list(freertos.get("checks", []))
    freertos_checks.append(
        {
            "name": "freertos_demo_build_run",
            "ok": args.freertos_rc == 0,
            "detail": (
                "make -C freertos run compiled and ran the demonstrator under the "
                "FreeRTOS GCC/POSIX simulator scheduler on this build host (exit 0)"
                if args.freertos_rc == 0
                else f"FreeRTOS demonstrator build/run FAILED "
                f"(exit {args.freertos_rc}; see build/freertos_make.log)"
            ),
        }
    )
    # Sanitizer-clean run of the demonstrator ITSELF (RTOS integration layer: tasks,
    # queue plumbing, static message buffers) — distinct from the correctness
    # harness's sanitizer_clean check, which only covers the OS-independent cores.
    freertos_checks.append(
        {
            "name": "freertos_sanitizer_clean",
            "ok": boolify(args.freertos_san_ok),
            "detail": args.freertos_san_detail,
        }
    )
    freertos_failed = sum(0 if c.get("ok") else 1 for c in freertos_checks)

    correctness = harness.get("gates", {}).get("correctness", {})
    runtime = harness.get("gates", {}).get("portability_runtime", {})

    # The sanitizer-clean check is a runtime portability property produced by a
    # separate ASan+UBSan instrumented harness build; append it to the runtime gate.
    sanitizer_check = {
        "name": "sanitizer_clean",
        "ok": boolify(args.sanitizer_ok),
        "detail": args.sanitizer_detail,
    }
    runtime_checks = list(runtime.get("checks", [])) + [sanitizer_check]
    runtime_total = runtime.get("total", 0) + 1
    runtime_failed = runtime.get("failed", 0) + (0 if sanitizer_check["ok"] else 1)

    # SafeRTOS-SUBSET conformance (STATIC). A DISTINCT gate group folding two
    # independent enforcements: the compile-check (built with dynamic allocation
    # disabled, so the kernel headers compile out every dynamic/deletion API) and
    # the textual subset scan. This proves the codec+gate RTOS usage stays inside
    # the SafeRTOS-safe API subset — it is NOT SafeRTOS, NOT on-target execution,
    # NOT WCET, NOT certification (SafeRTOS is a licensed, pre-certified kernel that
    # cannot be built against or certified here).
    try:
        with open(args.safertos_json, "r", encoding="utf-8") as fh:
            safertos = json.load(fh)
    except Exception as exc:  # pragma: no cover - defensive
        safertos = {"checks": [], "overall": "fail",
                    "error": f"could not read safertos json: {exc}"}
    safertos_checks = [
        {
            "name": "safertos_subset_compile_dynamic_alloc_disabled",
            "ok": boolify(args.safertos_compile_ok),
            "detail": args.safertos_compile_detail,
        }
    ] + list(safertos.get("checks", []))
    safertos_failed = sum(0 if c.get("ok") else 1 for c in safertos_checks)

    # SafeRTOS-SUBSET STATIC-ALLOCATION RUN. A DISTINCT gate group proving the SAME
    # SafeRTOS-safe source actually RUNS (not merely compiles): built with static
    # tasks/queue and NO kernel heap / NO timers, then executed under the real
    # FreeRTOS scheduler via the GCC/POSIX simulator. Its runner emits checks[]; the
    # process exit is folded in as an explicit check so a build/run failure is always
    # visible. Host-side only — NOT SafeRTOS, NOT on-target, NOT WCET, NOT certification.
    try:
        with open(args.safertos_run_json, "r", encoding="utf-8") as fh:
            safertos_run = json.load(fh)
    except Exception as exc:  # pragma: no cover - defensive
        safertos_run = {"checks": [], "error": f"could not read safertos-run json: {exc}"}
    safertos_run_checks = list(safertos_run.get("checks", []))
    safertos_run_checks.append(
        {
            "name": "safertos_static_alloc_build_run",
            "ok": args.safertos_run_rc == 0,
            "detail": (
                "make -C freertos safertos-run compiled the SafeRTOS-safe source with "
                "static allocation (no kernel heap, no timers) and ran it under the "
                "FreeRTOS GCC/POSIX simulator scheduler on this build host (exit 0)"
                if args.safertos_run_rc == 0
                else f"SafeRTOS-subset static-allocation build/run FAILED "
                f"(exit {args.safertos_run_rc}; see build/safertos_run_make.log)"
            ),
        }
    )
    # Sanitizer-clean run of the SAME static-allocation source (no kernel heap, no
    # timers) — proves the static task/queue plumbing itself is memory/UB-clean, not
    # merely that it round-trips.
    safertos_run_checks.append(
        {
            "name": "safertos_sanitizer_clean",
            "ok": boolify(args.safertos_san_ok),
            "detail": args.safertos_san_detail,
        }
    )
    safertos_run_failed = sum(0 if c.get("ok") else 1 for c in safertos_run_checks)

    overall = (
        boolify(args.overall)
        and args.harness_rc == 0
        and args.freertos_rc == 0
        and boolify(args.freertos_san_ok)
        and safertos_failed == 0
        and args.safertos_run_rc == 0
        and safertos_run_failed == 0
        and boolify(args.safertos_san_ok)
    )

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
                "total": runtime_total,
                "failed": runtime_failed,
                "checks": runtime_checks,
            },
            "freertos_sim": {
                "title": "FreeRTOS telemetry demonstrator (POSIX simulator)",
                "kind": "runtime-sim",
                "total": len(freertos_checks),
                "failed": freertos_failed,
                "checks": freertos_checks,
            },
            "safertos_conformance": {
                "title": "SafeRTOS-subset conformance (static)",
                "kind": "static",
                "total": len(safertos_checks),
                "failed": safertos_failed,
                "checks": safertos_checks,
            },
            "safertos_run": {
                "title": "SafeRTOS-subset static-allocation run (POSIX simulator)",
                "kind": "runtime-sim",
                "total": len(safertos_run_checks),
                "failed": safertos_run_failed,
                "checks": safertos_run_checks,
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

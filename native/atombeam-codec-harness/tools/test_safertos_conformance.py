#!/usr/bin/env python3
"""Regression harness for the SafeRTOS-SUBSET conformance scanner.

WHY THIS EXISTS
---------------
tools/safertos_conformance.py is the second, independent gate that keeps the
codec+edge-gate RTOS integration inside the SafeRTOS-safe API subset. Its value
rests entirely on two claims:

  (1) the REAL integration source passes every check (no false positives), and
  (2) any non-subset API used by a future revision is CAUGHT — whether it is an
      API we explicitly enumerated as forbidden, or one we never listed but that
      is still a FreeRTOS-style call (caught structurally by FREERTOS_CALL_RE).

As the RTOS layer grows (more tasks, semaphores, timers) it would be easy for a
regression to silently erode claim (2): drop a token from the forbidden list, or
weaken the structural detector, and a non-subset call sails through. This harness
pins both claims down. It:

  * runs the scanner against the REAL source + config and asserts a clean 7/7 pass
    (positive control), and
  * takes the REAL source, injects a single non-subset call/construct, runs the
    scanner, and asserts the EXACT check(s) that must fail do fail, the scan exits
    nonzero, and nothing else regresses (negative controls).

The negative fixtures are derived FROM the real source at runtime (a one-line
injection), so they can never drift away from what the integration actually looks
like. Covers BOTH detector paths the completeness claim depends on:
  * enumerated-forbidden tokens (FORBIDDEN_APIS / FORBIDDEN_HEAP), and
  * structurally-detected-but-unenumerated FreeRTOS-style calls (FREERTOS_CALL_RE).
Config-tamper fixtures additionally prove the config asserts that make the
compile-check enforcing cannot silently flip.

Exit code is 0 iff every case matches expectation. Wired into tools/run_gate.sh
(step 4e) so drift is caught automatically.
"""
import json
import os
import re
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SCANNER = os.path.join(HERE, "safertos_conformance.py")
REAL_SRC = os.path.join(ROOT, "freertos", "safertos", "telemetry_safertos.cpp")
REAL_CFG = os.path.join(ROOT, "freertos", "safertos", "FreeRTOSConfig.h")

# Anchor after which injected source lines are spliced into a copy of the real
# source. `namespace {` appears exactly once and opens the translation unit's
# internal-linkage region; an injected reference here is seen by the (textual)
# scanner just as a real call would be.
INJECT_ANCHOR = "namespace {\n"


def run_scanner(source_path: str, config_path: str):
    """Run the scanner; return (returncode, parsed_report_or_None)."""
    out_fd, out_path = tempfile.mkstemp(suffix=".json")
    os.close(out_fd)
    try:
        proc = subprocess.run(
            [sys.executable, SCANNER,
             "--source", source_path, "--config", config_path, "--out", out_path],
            capture_output=True, text=True,
        )
        report = None
        try:
            with open(out_path, "r", encoding="utf-8") as fh:
                report = json.load(fh)
        except Exception:
            report = None
        return proc.returncode, report, proc.stdout + proc.stderr
    finally:
        try:
            os.remove(out_path)
        except OSError:
            pass


def write_temp(text: str, suffix: str) -> str:
    fd, path = tempfile.mkstemp(suffix=suffix)
    with os.fdopen(fd, "w", encoding="utf-8") as fh:
        fh.write(text)
    return path


def make_source_with_injection(snippet: str) -> str:
    """Return a temp .cpp path: the real source with `snippet` spliced in."""
    with open(REAL_SRC, "r", encoding="utf-8") as fh:
        src = fh.read()
    assert INJECT_ANCHOR in src, "inject anchor missing from real source"
    injected = src.replace(INJECT_ANCHOR, INJECT_ANCHOR + snippet + "\n", 1)
    return write_temp(injected, ".cpp")


def make_config_with_override(macro: str, value: int) -> str:
    """Return a temp config path: real config with one #define macro re-set."""
    with open(REAL_CFG, "r", encoding="utf-8") as fh:
        cfg = fh.read()
    # [^\S\n] = horizontal whitespace only, so the match never crosses the newline
    # and re-sets ONLY this macro's value (leaving the following #define intact).
    pat = re.compile(
        r"(#\s*define\s+" + re.escape(macro) + r"[^\S\n]+)\(?[^\S\n]*\d+[^\S\n]*\)?",
        flags=re.MULTILINE,
    )
    new_cfg, n = pat.subn(r"\g<1>" + str(value), cfg)
    assert n >= 1, f"macro {macro} not found in real config"
    return write_temp(new_cfg, ".h")


def check_map(report):
    return {c["name"]: c["ok"] for c in report["checks"]}


# --- Positive control -----------------------------------------------------------
def test_real_source_passes(failures):
    rc, report, log = run_scanner(REAL_SRC, REAL_CFG)
    if rc != 0:
        failures.append(f"[positive] real source scan exited {rc}, expected 0\n{log}")
        return
    if report is None:
        failures.append("[positive] no report written for real source")
        return
    if report["overall"] != "pass":
        failures.append(f"[positive] real source overall={report['overall']}, expected pass")
    cm = check_map(report)
    if len(cm) != 7:
        failures.append(f"[positive] expected 7 checks, got {len(cm)}: {sorted(cm)}")
    bad = sorted(n for n, ok in cm.items() if not ok)
    if bad:
        failures.append(f"[positive] real source failed check(s): {bad}")


# --- Negative controls: injected non-subset source ------------------------------
# Each case: (label, injected snippet, {exact set of check names that must fail}).
# The injected snippet is textual only (the scanner never compiles it).
SOURCE_CASES = [
    # ENUMERATED-FORBIDDEN detector path (FORBIDDEN_APIS): a listed dynamic/create
    # /deletion FreeRTOS API. Trips both the forbidden-token check AND the
    # structural subset check (it is also a FreeRTOS-style call).
    ("enumerated: xQueueCreate (dynamic queue create)",
     "void _inj_qc(){ xQueueCreate(1, 1); }",
     {"no_forbidden_rtos_or_heap_api", "rtos_api_within_safe_subset"}),
    ("enumerated: vTaskDelete (task deletion)",
     "void _inj_vd(){ vTaskDelete(nullptr); }",
     {"no_forbidden_rtos_or_heap_api", "rtos_api_within_safe_subset"}),
    ("enumerated: pvPortMalloc (kernel heap)",
     "void _inj_pm(){ (void)pvPortMalloc(8); }",
     {"no_forbidden_rtos_or_heap_api", "rtos_api_within_safe_subset"}),

    # STRUCTURALLY-DETECTED-BUT-UNENUMERATED detector path (FREERTOS_CALL_RE):
    # real FreeRTOS APIs that are in NEITHER the allowlist NOR the forbidden list.
    # These must NOT trip the enumerated-forbidden check — only the structural
    # subset check — proving the "API we forgot to list" bypass is closed.
    ("structural/unenumerated: xTaskGetTickCount",
     "void _inj_tc(){ (void)xTaskGetTickCount(); }",
     {"rtos_api_within_safe_subset"}),
    ("structural/unenumerated: xTimerStart",
     "void _inj_ts(){ (void)xTimerStart(nullptr, 0); }",
     {"rtos_api_within_safe_subset"}),
    ("structural/unenumerated: xSemaphoreTake",
     "void _inj_st(){ (void)xSemaphoreTake(nullptr, 0); }",
     {"rtos_api_within_safe_subset"}),
    ("structural/unenumerated: xQueueCreateStaticFromISR",
     "void _inj_ci(){ (void)xQueueCreateStaticFromISR(); }",
     {"rtos_api_within_safe_subset"}),

    # C/C++ HEAP detector paths: FORBIDDEN_HEAP token (not a FreeRTOS call, so only
    # the forbidden check trips) and a C++ dynamic-lifetime operator.
    ("heap: C malloc",
     "void _inj_ma(){ volatile void* p = malloc(8); (void)p; }",
     {"no_forbidden_rtos_or_heap_api"}),
    ("heap: C++ operator new",
     "void _inj_nw(){ volatile int* p = new int; (void)p; }",
     {"no_cpp_dynamic_lifetime"}),
]


def test_injected_sources(failures):
    for label, snippet, expected_fail in SOURCE_CASES:
        src_path = make_source_with_injection(snippet)
        try:
            rc, report, log = run_scanner(src_path, REAL_CFG)
        finally:
            try:
                os.remove(src_path)
            except OSError:
                pass
        if report is None:
            failures.append(f"[{label}] no report written")
            continue
        if rc == 0:
            failures.append(f"[{label}] scan exited 0, expected nonzero (violation not caught)")
        if report["overall"] != "fail":
            failures.append(f"[{label}] overall={report['overall']}, expected fail")
        cm = check_map(report)
        actual_fail = {n for n, ok in cm.items() if not ok}
        if actual_fail != expected_fail:
            failures.append(
                f"[{label}] failing checks {sorted(actual_fail)} "
                f"!= expected {sorted(expected_fail)}"
            )


# --- Negative controls: tampered config (the compile-check's honesty asserts) ----
CONFIG_CASES = [
    ("config: dynamic allocation turned ON", "configSUPPORT_DYNAMIC_ALLOCATION", 1,
     {"config_dynamic_allocation_off"}),
    ("config: static allocation turned OFF", "configSUPPORT_STATIC_ALLOCATION", 0,
     {"config_static_allocation_on"}),
    ("config: task deletion re-enabled", "INCLUDE_vTaskDelete", 1,
     {"config_task_deletion_off"}),
]


def test_tampered_configs(failures):
    for label, macro, value, expected_fail in CONFIG_CASES:
        cfg_path = make_config_with_override(macro, value)
        try:
            rc, report, log = run_scanner(REAL_SRC, cfg_path)
        finally:
            try:
                os.remove(cfg_path)
            except OSError:
                pass
        if report is None:
            failures.append(f"[{label}] no report written")
            continue
        if rc == 0:
            failures.append(f"[{label}] scan exited 0, expected nonzero (config drift not caught)")
        if report["overall"] != "fail":
            failures.append(f"[{label}] overall={report['overall']}, expected fail")
        cm = check_map(report)
        actual_fail = {n for n, ok in cm.items() if not ok}
        if actual_fail != expected_fail:
            failures.append(
                f"[{label}] failing checks {sorted(actual_fail)} "
                f"!= expected {sorted(expected_fail)}"
            )


def main() -> int:
    for path in (SCANNER, REAL_SRC, REAL_CFG):
        if not os.path.isfile(path):
            print(f"FATAL: required file missing: {path}", file=sys.stderr)
            return 2

    failures = []
    test_real_source_passes(failures)
    test_injected_sources(failures)
    test_tampered_configs(failures)

    total = 1 + len(SOURCE_CASES) + len(CONFIG_CASES)
    if failures:
        print(f"safertos-conformance-selftest: {total - len(failures)}/{total} "
              f"cases OK, {len(failures)} FAILED")
        for f in failures:
            print("  FAIL " + f)
        return 1
    print(f"safertos-conformance-selftest: {total}/{total} cases passed "
          f"(1 positive, {len(SOURCE_CASES)} injected-source, "
          f"{len(CONFIG_CASES)} tampered-config)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

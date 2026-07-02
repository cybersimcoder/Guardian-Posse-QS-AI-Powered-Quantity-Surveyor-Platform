#!/usr/bin/env python3
"""Regression harness for the SafeRTOS-SUBSET COMPILE-CHECK (run_gate.sh step 4d(i)).

WHY THIS EXISTS
---------------
The SafeRTOS-subset gate has TWO independent enforcements (see
freertos/safertos/telemetry_safertos.cpp header comment and
tools/safertos_conformance.py). tools/test_safertos_conformance.py already pins
down enforcement (ii), the TEXTUAL scanner. This harness pins down enforcement
(i): compiling the reference source against freertos/safertos/FreeRTOSConfig.h
(configSUPPORT_DYNAMIC_ALLOCATION 0 / configSUPPORT_STATIC_ALLOCATION 1 /
INCLUDE_vTaskDelete 0), under which the kernel headers do not even DECLARE the
dynamic-CREATION family (xTaskCreate/xQueueCreate/xSemaphoreCreate*/
xTimerCreate/...) — the compiler itself is the enforcement for THOSE tokens.

Without a test, that claim could silently rot: if the config macro were flipped,
or an upstream kernel-header change stopped gating the declarations behind
configSUPPORT_DYNAMIC_ALLOCATION, a dynamic-creation API would compile clean and
nothing would say so.

HONEST SCOPE (discovered while writing this harness — do not "fix" the
expectations below without re-verifying against the in-repo kernel headers):
the compile-check only excludes the dynamic-CREATION family
(xTaskCreate/xQueueCreate/xSemaphoreCreate*/xTimerCreate/...) by declaration.
vTaskDelete and pvPortMalloc/pvPortCalloc/vPortFree are declared
UNCONDITIONALLY by this kernel version: INCLUDE_vTaskDelete only guards the .c
IMPLEMENTATION in tasks.c (not the task.h declaration), and portable.h has no
config guard on the heap functions at all. So those four tokens compile clean
regardless of config — the compiler does NOT enforce their exclusion; the
allowlist scanner (tools/safertos_conformance.py, pinned by
tools/test_safertos_conformance.py) is their SOLE enforcement. This harness
locks in both halves of that split so neither claim can silently drift:
creation APIs must keep failing to compile, and vTaskDelete/pvPortMalloc must
be recognized as the scanner's responsibility, not re-claimed as
compiler-enforced without evidence.

This harness:
  * compiles the REAL subset source and asserts it compiles clean (positive
    control — mirrors what run_gate.sh step 4d already does, kept independent so
    this test also catches a config/header regression that runs BEFORE the gate
    is wired up, e.g. in isolation or CI),
  * takes the real source, splices in one dynamic-CREATION API call at a time
    (xTaskCreate/xQueueCreate/xSemaphoreCreateMutex/xSemaphoreCreateBinary/
    xSemaphoreCreateCounting/xTimerCreate), and asserts the compile FAILS
    (nonzero exit) specifically because the API is UNDECLARED under this
    config (not some unrelated syntax error) — proving the headers still gate
    the whole creation family behind configSUPPORT_DYNAMIC_ALLOCATION (the
    xTimerCreate declaration in timers.h is gated the same way), not just the
    two APIs originally covered. semphr.h/timers.h are not transitively
    included by the real source, so those two cases splice in their own
    #include so the failure proves config-gating, not a missing header,
  * takes the real source, splices in vTaskDelete/pvPortMalloc, and asserts the
    compile SUCCEEDS — pinning down the documented gap so a future change that
    silently starts declaration-gating (or un-gating) these doesn't go
    unnoticed, and so nobody re-adds an overclaiming comment that the compiler
    excludes them.

Exit code is 0 iff every case matches expectation. Wired into tools/run_gate.sh
(step 4f, immediately after the scanner self-test) so drift is caught
automatically.
"""
import os
import re
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SAFERTOS_DIR = os.path.join(ROOT, "freertos", "safertos")
REAL_SRC = os.path.join(SAFERTOS_DIR, "telemetry_safertos.cpp")
REAL_CFG = os.path.join(SAFERTOS_DIR, "FreeRTOSConfig.h")
KPORT = os.path.join(ROOT, "freertos", "kernel", "portable", "ThirdParty", "GCC", "Posix")

CXX = os.environ.get("CXX", "g++")
INCLUDES = [
    SAFERTOS_DIR,
    os.path.join(ROOT, "freertos", "kernel", "include"),
    KPORT,
    os.path.join(KPORT, "utils"),
    os.path.join(ROOT, "freertos", "include"),
    os.path.join(ROOT, "include"),
]

# Anchor to splice an injected call into a copy of the real source (same anchor
# convention as test_safertos_conformance.py).
INJECT_ANCHOR = "namespace {\n"


def compile_source(src_path: str):
    """Compile src_path -c under the subset config; return (rc, stderr_text)."""
    fd, obj_path = tempfile.mkstemp(suffix=".o")
    os.close(fd)
    cmd = [CXX, "-std=gnu++17"]
    for inc in INCLUDES:
        cmd += ["-I" + inc]
    cmd += ["-O2", "-Wall", "-Wextra", "-c", src_path, "-o", obj_path]
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True)
        return proc.returncode, proc.stderr
    finally:
        try:
            os.remove(obj_path)
        except OSError:
            pass


def make_source_with_injection(snippet: str) -> str:
    with open(REAL_SRC, "r", encoding="utf-8") as fh:
        src = fh.read()
    assert INJECT_ANCHOR in src, "inject anchor missing from real source"
    injected = src.replace(INJECT_ANCHOR, INJECT_ANCHOR + snippet + "\n", 1)
    fd, path = tempfile.mkstemp(suffix=".cpp")
    with os.fdopen(fd, "w", encoding="utf-8") as fh:
        fh.write(injected)
    return path


def test_real_source_compiles_clean(failures):
    rc, err = compile_source(REAL_SRC)
    if rc != 0:
        failures.append(
            f"[positive] real subset source FAILED to compile under the subset "
            f"config (rc={rc}); the compile-check would be a false negative:\n{err}"
        )


# Dynamic-CREATION family: declaration-gated by configSUPPORT_DYNAMIC_ALLOCATION
# in this kernel — MUST fail to compile. Each case: (label, injected snippet,
# regex(es) that must appear in stderr, proving the failure is "identifier not
# declared", not an unrelated mistake).
CREATION_API_CASES = [
    ("xQueueCreate (dynamic queue create)",
     "void _inj_qc(){ (void)xQueueCreate(1, 1); }",
     [r"xQueueCreate"]),
    ("xTaskCreate (dynamic task create)",
     "void _inj_tc(){ (void)xTaskCreate(nullptr, \"n\", 128, nullptr, 1, nullptr); }",
     [r"xTaskCreate"]),
    # semphr.h / timers.h are NOT transitively included by the real source
    # (it only includes FreeRTOS.h/task.h/queue.h), so each snippet below
    # includes its own header — otherwise the "undeclared" failure would be a
    # false positive from a missing #include, not proof of config-gating.
    ("xSemaphoreCreateMutex (dynamic mutex create)",
     "#include \"semphr.h\"\n"
     "void _inj_smx(){ (void)xSemaphoreCreateMutex(); }",
     [r"xSemaphoreCreateMutex"]),
    ("xSemaphoreCreateBinary (dynamic binary semaphore create)",
     "#include \"semphr.h\"\n"
     "void _inj_sbn(){ (void)xSemaphoreCreateBinary(); }",
     [r"xSemaphoreCreateBinary"]),
    ("xSemaphoreCreateCounting (dynamic counting semaphore create)",
     "#include \"semphr.h\"\n"
     "void _inj_scnt(){ (void)xSemaphoreCreateCounting(1, 0); }",
     [r"xSemaphoreCreateCounting"]),
    ("xTimerCreate (dynamic timer create)",
     "#include \"timers.h\"\n"
     "void _inj_tmc(){ (void)xTimerCreate(\"t\", 1, 0, nullptr, nullptr); }",
     [r"xTimerCreate"]),
]

# vTaskDelete / heap family: declared UNCONDITIONALLY by this kernel version
# (INCLUDE_vTaskDelete only gates the .c implementation in tasks.c, not the
# task.h declaration; portable.h has no guard on the heap functions at all).
# These MUST compile clean under the subset config — that is the documented gap:
# the compiler does NOT exclude them, only the allowlist scanner does (see
# tools/test_safertos_conformance.py). If either of these starts FAILING to
# compile, the kernel headers changed and the "solely scanner-enforced" claim in
# the docs above is now stale and must be re-verified before being changed.
NOT_COMPILER_EXCLUDED_CASES = [
    ("vTaskDelete (task deletion — scanner-only, NOT compiler-excluded)",
     "void _inj_vd(){ vTaskDelete(nullptr); }"),
    ("pvPortMalloc (kernel heap — scanner-only, NOT compiler-excluded)",
     "void _inj_pm(){ (void)pvPortMalloc(8); }"),
]


def test_creation_apis_fail_to_compile(failures):
    for label, snippet, must_mention in CREATION_API_CASES:
        src_path = make_source_with_injection(snippet)
        try:
            rc, err = compile_source(src_path)
        finally:
            try:
                os.remove(src_path)
            except OSError:
                pass
        if rc == 0:
            failures.append(
                f"[{label}] compiled successfully (rc=0) — the SafeRTOS-safe "
                f"config no longer excludes this dynamic-creation API; the "
                f"compiler is NOT enforcing the subset for it"
            )
            continue
        missing = [pat for pat in must_mention if not re.search(pat, err)]
        if missing:
            failures.append(
                f"[{label}] compile failed (rc={rc}) as expected, but stderr did "
                f"not mention the injected API {missing} — failure may be for the "
                f"wrong reason, not proof the symbol is undeclared:\n{err}"
            )


def test_not_compiler_excluded_apis_compile_clean(failures):
    for label, snippet in NOT_COMPILER_EXCLUDED_CASES:
        src_path = make_source_with_injection(snippet)
        try:
            rc, err = compile_source(src_path)
        finally:
            try:
                os.remove(src_path)
            except OSError:
                pass
        if rc != 0:
            failures.append(
                f"[{label}] FAILED to compile (rc={rc}) — the documented gap has "
                f"closed: this kernel now declaration-gates this symbol too. "
                f"Before changing this test's expectation, re-verify against the "
                f"in-repo kernel headers, then update the docs in "
                f"freertos/safertos/README.md, freertos/safertos/"
                f"telemetry_safertos.cpp, freertos/safertos/FreeRTOSConfig.h, "
                f"freertos/PORT_NOTES.md, tools/run_gate.sh, and "
                f"tools/safertos_conformance.py to claim compiler enforcement "
                f"for it:\n{err}"
            )


def main() -> int:
    for tool in (CXX,):
        if shutil.which(tool) is None:
            print(f"FATAL: required tool '{tool}' not found; cannot run compile-check self-test.",
                  file=sys.stderr)
            return 2
    for path in (REAL_SRC, REAL_CFG):
        if not os.path.isfile(path):
            print(f"FATAL: required file missing: {path}", file=sys.stderr)
            return 2

    failures = []
    test_real_source_compiles_clean(failures)
    test_creation_apis_fail_to_compile(failures)
    test_not_compiler_excluded_apis_compile_clean(failures)

    total = 1 + len(CREATION_API_CASES) + len(NOT_COMPILER_EXCLUDED_CASES)
    if failures:
        print(f"safertos-compile-check-selftest: {total - len(failures)}/{total} "
              f"cases OK, {len(failures)} FAILED")
        for f in failures:
            print("  FAIL " + f)
        return 1
    print(f"safertos-compile-check-selftest: {total}/{total} cases passed "
          f"(1 positive, {len(CREATION_API_CASES)} creation-API rejection, "
          f"{len(NOT_COMPILER_EXCLUDED_CASES)} documented-gap compile-clean)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

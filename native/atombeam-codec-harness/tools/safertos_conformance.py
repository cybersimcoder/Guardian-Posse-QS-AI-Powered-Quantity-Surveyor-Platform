#!/usr/bin/env python3
"""SafeRTOS-SUBSET conformance scanner.

SOURCE OF TRUTH for the SafeRTOS-safe API subset and coding constraints. The
companion compile-check (tools/run_gate.sh builds the same source -c against
freertos/safertos/FreeRTOSConfig.h with dynamic allocation disabled) is a
*stronger, compiler-enforced* check for the dynamic-CREATION family specifically
(xTaskCreate/xQueueCreate/xSemaphoreCreate*/xTimerCreate/...; this kernel's
headers genuinely do not declare those when configSUPPORT_DYNAMIC_ALLOCATION is
0). It is NOT compiler-enforced for everything the subset forbids: vTaskDelete
and the pvPortMalloc/pvPortCalloc/vPortFree heap family are declared
UNCONDITIONALLY by this kernel version (INCLUDE_vTaskDelete only gates the .c
IMPLEMENTATION in tasks.c, not the task.h declaration; portable.h has no config
guard on the heap functions at all) — see
tools/test_safertos_compile_check.py, which pins this exact scope down. THIS
scanner is therefore the ONLY enforcement for those four tokens, and the second,
independent gate for everything else: it textually proves the integration
source stays inside the allowlisted subset and asserts the config values that
make the compile-check meaningful.

HONESTY (do not weaken):
  * This is NOT SafeRTOS and does NOT prove SafeRTOS conformance. SafeRTOS
    (WITTENSTEIN high integrity systems) is a licensed, pre-certified kernel; it
    cannot be built against or certified here. This gate proves the codec+gate
    RTOS *usage* stays inside the static-only, no-deletion, bounded API subset
    that a SafeRTOS / DO-178C port must live within — a portability precondition,
    NOT on-target execution, NOT WCET, NOT certification.
  * The scan is over STRIPPED source (comments removed) so honest prose that
    names a forbidden API in a comment never trips the gate, and never masks one.
"""
import argparse
import json
import re
import sys

# The SafeRTOS-safe API subset the integration is allowed to use. Static creation
# only; blocking primitives; scheduler control; no deletion, no dynamic creation.
SAFE_ALLOWLIST = {
    "xTaskCreateStatic",
    "xQueueCreateStatic",
    "xQueueSend",
    "xQueueSendToBack",
    "xQueueReceive",
    "vTaskStartScheduler",
    "vTaskSuspend",
    "vTaskResume",
    "vTaskDelay",
    "xTaskDelayUntil",
    "vTaskGetIdleTaskMemory",  # provided BY the app (static idle memory), not called
    "vApplicationGetIdleTaskMemory",
    "vApplicationStackOverflowHook",
}

# Dynamic-allocation / task-deletion / timer-service APIs the subset FORBIDS. These
# are the ones the compile-check config also compiles out; listing them here makes
# the violation legible even before a compiler would reject it.
FORBIDDEN_APIS = {
    "xTaskCreate": "dynamic task creation (subset requires xTaskCreateStatic)",
    "xTaskCreateRestricted": "MPU dynamic task creation (outside static subset)",
    "vTaskDelete": "task deletion is forbidden in the subset (suspend instead)",
    "xQueueCreate": "dynamic queue creation (subset requires xQueueCreateStatic)",
    "xQueueGenericCreate": "dynamic queue creation primitive",
    "xSemaphoreCreateMutex": "dynamic mutex creation (use *Static)",
    "xSemaphoreCreateBinary": "dynamic semaphore creation (use *Static)",
    "xSemaphoreCreateCounting": "dynamic semaphore creation (use *Static)",
    "xEventGroupCreate": "dynamic event group creation (use *Static)",
    "xTimerCreate": "software timer service is outside the minimal subset",
    "xStreamBufferCreate": "dynamic stream buffer creation (use *Static)",
    "xMessageBufferCreate": "dynamic message buffer creation (use *Static)",
    "pvPortMalloc": "kernel heap allocation is forbidden (static allocation only)",
    "vPortFree": "kernel heap free is forbidden (no heap in the subset)",
    "pvPortCalloc": "kernel heap allocation is forbidden",
}

# Structural detector for ANY FreeRTOS-style API *call*: a Hungarian prefix
# (x/v/ux/pv/pd) + a kernel-object family + '('. This catches non-subset APIs that
# are neither in SAFE_ALLOWLIST nor explicitly enumerated in FORBIDDEN_APIS, so the
# "within the safe subset" claim cannot be bypassed by an API we forgot to list.
FREERTOS_CALL_RE = re.compile(
    r"\b((?:x|v|ux|pv|pd)"
    r"(?:Task|Queue|Semaphore|Mutex|Timer|EventGroup|StreamBuffer|MessageBuffer)"
    r"[A-Za-z0-9_]*)\s*\("
)

# C/C++ heap + dynamic-lifetime constructs forbidden anywhere in the source.
FORBIDDEN_HEAP = {
    "malloc": "C heap allocation",
    "calloc": "C heap allocation",
    "realloc": "C heap allocation",
    "free": "C heap free",
    "aligned_alloc": "C heap allocation",
    "strdup": "C heap-allocating string duplication",
}


def strip_comments(text: str) -> str:
    """Remove // line and /* */ block comments (string-literal-naive but adequate:
    the source is our own and contains no forbidden tokens inside string literals)."""
    text = re.sub(r"/\*.*?\*/", " ", text, flags=re.DOTALL)
    text = re.sub(r"//[^\n]*", " ", text)
    return text


def has_token(code: str, token: str) -> bool:
    return re.search(r"\b" + re.escape(token) + r"\b", code) is not None


def read_config_macro(cfg_text: str, macro: str):
    """Return the integer value of `#define <macro> <int>` (last definition wins),
    or None if not a plain integer define."""
    val = None
    for m in re.finditer(
        r"^\s*#\s*define\s+" + re.escape(macro) + r"\s+\(?\s*(\d+)\s*\)?\s*$",
        cfg_text,
        flags=re.MULTILINE,
    ):
        val = int(m.group(1))
    return val


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--source", required=True)
    ap.add_argument("--config", required=True)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()

    try:
        with open(args.source, "r", encoding="utf-8") as fh:
            raw = fh.read()
    except Exception as exc:
        print(f"FATAL: cannot read source {args.source}: {exc}", file=sys.stderr)
        return 2
    try:
        with open(args.config, "r", encoding="utf-8") as fh:
            cfg_text = fh.read()
    except Exception as exc:
        print(f"FATAL: cannot read config {args.config}: {exc}", file=sys.stderr)
        return 2

    code = strip_comments(raw)
    checks = []

    # 1) Config asserts — these are what make the compile-check enforcing.
    static_on = read_config_macro(cfg_text, "configSUPPORT_STATIC_ALLOCATION")
    dyn_off = read_config_macro(cfg_text, "configSUPPORT_DYNAMIC_ALLOCATION")
    del_off = read_config_macro(cfg_text, "INCLUDE_vTaskDelete")
    checks.append({
        "name": "config_static_allocation_on",
        "ok": static_on == 1,
        "detail": f"configSUPPORT_STATIC_ALLOCATION == {static_on} (subset requires 1)",
    })
    checks.append({
        "name": "config_dynamic_allocation_off",
        "ok": dyn_off == 0,
        "detail": (
            f"configSUPPORT_DYNAMIC_ALLOCATION == {dyn_off} (subset requires 0; with "
            "0 the kernel headers compile out xTaskCreate/xQueueCreate/pvPortMalloc)"
        ),
    })
    checks.append({
        "name": "config_task_deletion_off",
        "ok": del_off == 0,
        "detail": f"INCLUDE_vTaskDelete == {del_off} (subset forbids task deletion; requires 0)",
    })

    # 2) Forbidden RTOS APIs — none may appear in code. \b keeps xTaskCreate from
    #    matching inside xTaskCreateStatic, xQueueCreate inside xQueueCreateStatic, etc.
    forbidden_hits = []
    for tok, why in {**FORBIDDEN_APIS, **FORBIDDEN_HEAP}.items():
        if has_token(code, tok):
            forbidden_hits.append(f"{tok} ({why})")
    checks.append({
        "name": "no_forbidden_rtos_or_heap_api",
        "ok": len(forbidden_hits) == 0,
        "detail": (
            "no dynamic-allocation, task-deletion, timer-service, or C/C++ heap API "
            "referenced in source"
            if not forbidden_hits
            else "forbidden API(s): " + "; ".join(sorted(forbidden_hits))
        ),
    })

    # 3) No C++ dynamic-lifetime operators.
    cpp_dyn = []
    if re.search(r"\bnew\b", code):
        cpp_dyn.append("operator new")
    if re.search(r"\bdelete\b", code):
        cpp_dyn.append("operator delete")
    checks.append({
        "name": "no_cpp_dynamic_lifetime",
        "ok": len(cpp_dyn) == 0,
        "detail": (
            "no C++ new/delete in source (all objects have static or automatic storage)"
            if not cpp_dyn
            else "forbidden C++ operator(s): " + ", ".join(cpp_dyn)
        ),
    })

    # 4) Allowlist over ALL detected FreeRTOS API invocations. Two detectors, unioned
    #    so the "within the safe subset" claim cannot be bypassed by an API we did not
    #    explicitly enumerate: (a) our KNOWN api universe (allowlist ∪ forbidden), and
    #    (b) a STRUCTURAL match of any FreeRTOS-style call token (Hungarian prefix +
    #    kernel-object family + '('). Anything used that is not in the safe subset is a
    #    violation — including a non-subset API that appears in neither list above.
    known_universe = SAFE_ALLOWLIST | set(FORBIDDEN_APIS)
    used_known = {t for t in known_universe if has_token(code, t)}
    called_pattern = set(FREERTOS_CALL_RE.findall(code))
    used_any = used_known | called_pattern
    non_subset = sorted(used_any - SAFE_ALLOWLIST)
    used_safe = sorted(used_any & SAFE_ALLOWLIST)
    checks.append({
        "name": "rtos_api_within_safe_subset",
        "ok": len(non_subset) == 0,
        "detail": (
            f"every FreeRTOS API invoked (known-universe + structural prefix/family "
            f"detection) is inside the SafeRTOS-safe subset "
            f"(used: {', '.join(used_safe) if used_safe else 'none'})"
            if not non_subset
            else "RTOS API(s) outside the safe subset: " + ", ".join(non_subset)
        ),
    })

    # 5) Static creation actually used + bounded, statically-owned resources present.
    uses_static_task = has_token(code, "xTaskCreateStatic")
    uses_static_queue = has_token(code, "xQueueCreateStatic")
    declares_static_tcb = has_token(code, "StaticTask_t")
    declares_static_queue = has_token(code, "StaticQueue_t")
    declares_stack = has_token(code, "StackType_t")
    bounded_ok = all([
        uses_static_task, uses_static_queue,
        declares_static_tcb, declares_static_queue, declares_stack,
    ])
    checks.append({
        "name": "bounded_static_resources",
        "ok": bounded_ok,
        "detail": (
            "tasks + queue created statically over caller-owned StaticTask_t / "
            "StaticQueue_t / StackType_t storage (fixed-size, no dynamic growth)"
            if bounded_ok
            else "missing static-creation/storage evidence: "
            + ", ".join(
                n for n, ok in [
                    ("xTaskCreateStatic", uses_static_task),
                    ("xQueueCreateStatic", uses_static_queue),
                    ("StaticTask_t", declares_static_tcb),
                    ("StaticQueue_t", declares_static_queue),
                    ("StackType_t", declares_stack),
                ] if not ok
            )
        ),
    })

    failed = sum(0 if c["ok"] else 1 for c in checks)
    overall = "pass" if failed == 0 else "fail"
    report = {
        "tool": "safertos-conformance",
        "schema": 1,
        "scope": (
            "STATIC conformance of the codec+gate RTOS integration to the "
            "SafeRTOS-safe API subset (static-only allocation, no task deletion, no "
            "dynamic task/queue/timer creation, bounded resources). NOT SafeRTOS, "
            "NOT on-target execution, NOT WCET, NOT certification."
        ),
        "source": args.source,
        "config": args.config,
        "checks": checks,
        "overall": overall,
    }
    with open(args.out, "w", encoding="utf-8") as fh:
        json.dump(report, fh, indent=2)
        fh.write("\n")

    print(f"safertos-conformance: {len(checks) - failed}/{len(checks)} checks passed, "
          f"overall={overall}")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())

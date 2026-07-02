---
name: SafeRTOS-subset conformance gate + static-alloc run
description: How the SafeRTOS-safe API subset gate is enforced (static scan + compile) AND how the same subset source is actually RUN under static allocation in atombeam-codec-harness, plus the completeness rule for its allowlist scanner.
---

# SafeRTOS-subset conformance (static gate) + static-allocation run

The atombeam-codec-harness proves the codec + edge-gate RTOS integration stays
inside the **SafeRTOS-safe API subset** (static-only allocation, no `vTaskDelete`,
no dynamic task/queue/timer create, bounded resources). Lives in
`freertos/safertos/` (a SECOND copy of the telemetry integration + a
dynamic-alloc-disabled `FreeRTOSConfig.h`); scanner is `tools/safertos_conformance.py`;
wired in `tools/run_gate.sh` step 4d + `tools/assemble_report.py` group
`safertos_conformance` (kind static).

**The subset source now RUNS, not just compiles (distinct gate group).** The SAME
`telemetry_safertos.cpp` was made runnable while staying in-subset and is built +
executed under static allocation via `make safertos-run` (Makefile target, separate
`build/safertos/` obj tree, kernel = tasks/queue/list/port/wait_for_event; **NO
heap_*.c, NO timers.c**). It round-trips telemetry through a static queue and
exercises the edge gate incl. a tampered-frame negative control, emits
`build/safertos-run.json`, then `std::exit`s. `run_gate.sh` step 4d-iii runs it,
passes `--safertos-run-rc/--safertos-run-json` to `assemble_report.py`, which folds
it as a DISTINCT group `safertos_run` (kind `runtime-sim`, reuses the "FreeRTOS
POSIX simulator" label) with its checks[] + an explicit `safertos_static_alloc_build_run`
check; rc AND-ed into overall. Web: `rtosGateReport.ts` gates type + `RtosGate.tsx`
6th `<GateColumn>` (grid now `lg:grid-cols-3`, wraps to 2 rows).
**Gotcha (already hit):** the scanner strips comments but NOT string literals —
a forbidden token (`vTaskDelete`, `malloc`, `xTaskCreate`…) inside a `printf` STRING
trips it; reword. Makefile recipes need real TABs (edit tool converts TAB→spaces;
fix with `sed -i -E 's/^        /\t/'`).

**Two independent enforcements — keep both:**
1. Compile-check (strong, but narrower than the docs used to claim): compile
   `telemetry_safertos.cpp -c` against the subset config
   (`configSUPPORT_DYNAMIC_ALLOCATION 0`, `configSUPPORT_STATIC_ALLOCATION 1`,
   `INCLUDE_vTaskDelete 0`). In THIS kernel version, only the dynamic-**creation**
   family (`xTaskCreate`/`xQueueCreate`/`xSemaphoreCreate*`/`xTimerCreate`/...) is
   actually declaration-gated by `configSUPPORT_DYNAMIC_ALLOCATION` — referencing
   one fails to compile. `vTaskDelete` and `pvPortMalloc`/`pvPortCalloc`/`vPortFree`
   are declared **UNCONDITIONALLY**: `INCLUDE_vTaskDelete` only guards the `.c`
   *implementation* in `tasks.c` (not the `task.h` declaration), and `portable.h`
   has no config guard on the heap functions at all — those four compile clean
   regardless of config and are excluded from the subset SOLELY by enforcement
   (2). Don't re-claim compiler enforcement for them without re-verifying against
   the in-repo kernel headers.
2. Allowlist scanner (legible, and the ONLY enforcement for vTaskDelete/heap
   family): must judge EVERY FreeRTOS call, not just a known universe.

**Completeness rule (why the scanner nearly shipped broken):** an allowlist scanner
that only judges tokens in `allowlist ∪ forbidden` silently PASSES any non-subset
API you forgot to enumerate (e.g. `xTaskGetTickCount`, `uxQueueMessagesWaiting` —
in neither list). Fix = ALSO structurally detect any FreeRTOS-style call via
`FREERTOS_CALL_RE` (Hungarian prefix x/v/ux/pv/pd + kernel-object family
Task|Queue|Semaphore|Mutex|Timer|EventGroup|StreamBuffer|MessageBuffer + `(`) and
fail anything used that isn't in `SAFE_ALLOWLIST`. `vApplication*` hooks are
allowlisted defs (matched by has_token, not the call regex) — fine.
**How to apply:** any time you gate "usage stays inside subset X", detect the full
universe structurally; never trust an enumerated blacklist for a completeness claim.

**Scanner self-test (`tools/test_safertos_conformance.py`, run_gate step 4e):** pins
the completeness claim — positive control (real source passes 7/7) + negative
controls that DERIVE fixtures from the real source at runtime (one-line injection,
never separate drift-prone .cpp) and assert the EXACT failing check-set. Covers both
detector paths (enumerated FORBIDDEN_APIS/HEAP vs structural-but-unenumerated) plus
config-tamper. Gotcha: a config-override regex must use `[^\S\n]` (horizontal ws),
not `\s*`, or it eats the newline and merges the next `#define`.

**Compile-check self-test (`tools/test_safertos_compile_check.py`, run_gate step
4f):** pins the compiler-enforcement claim itself down to its true scope —
positive control (real source compiles clean) + creation-family injections
(xTaskCreate/xQueueCreate) MUST fail to compile + vTaskDelete/pvPortMalloc
injections MUST compile clean (locks in the documented gap so nobody silently
re-widens the claim). Gotcha: writing `xSemaphoreCreate*/xTimerCreate` inside a
C `/* ... */` block comment self-terminates the comment early (`*/` is read as
the closer) and corrupts every following line — use a word-boundary style like
`xSemaphoreCreate-family` or spaced slashes in comments instead.

**STRICT-HONESTY (do not weaken):** NOT SafeRTOS (licensed/pre-certified — cannot
build against or certify here), NOT on-target exec, NOT WCET/timing, NOT certification.
The subset run is a host-side FUNCTIONAL / PORTABILITY signal only (portability
precondition for a flight-critical DO-178C + SafeRTOS port). The subset run allocates
NOTHING dynamically (unlike the `freertos/` demonstrator one dir up, which uses the
kernel heap and is OUTSIDE the subset by design); only the POSIX port's own thread
plumbing still uses host libc — a real target port would not. On the web, /rtos
flight-critical tier + drone vertical must stay labeled target/precondition.

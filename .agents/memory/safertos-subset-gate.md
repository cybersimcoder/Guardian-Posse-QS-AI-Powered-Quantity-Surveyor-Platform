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
1. Compile-check (strong): compile `telemetry_safertos.cpp -c` against the subset
   config (`configSUPPORT_DYNAMIC_ALLOCATION 0`, `configSUPPORT_STATIC_ALLOCATION 1`,
   `INCLUDE_vTaskDelete 0`). The kernel headers then don't even DECLARE the dynamic
   create / delete APIs, so any use fails to compile. This only covers
   dynamic-create/delete APIs though.
2. Allowlist scanner (legible): must judge EVERY FreeRTOS call, not just a known
   universe.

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

**STRICT-HONESTY (do not weaken):** NOT SafeRTOS (licensed/pre-certified — cannot
build against or certify here), NOT on-target exec, NOT WCET/timing, NOT certification.
The subset run is a host-side FUNCTIONAL / PORTABILITY signal only (portability
precondition for a flight-critical DO-178C + SafeRTOS port). The subset run allocates
NOTHING dynamically (unlike the `freertos/` demonstrator one dir up, which uses the
kernel heap and is OUTSIDE the subset by design); only the POSIX port's own thread
plumbing still uses host libc — a real target port would not. On the web, /rtos
flight-critical tier + drone vertical must stay labeled target/precondition.

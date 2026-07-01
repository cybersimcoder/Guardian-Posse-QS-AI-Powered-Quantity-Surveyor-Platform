---
name: SafeRTOS-subset conformance gate
description: How the static SafeRTOS-safe API subset gate is enforced in atombeam-codec-harness, and the completeness rule for its allowlist scanner.
---

# SafeRTOS-subset conformance (static gate)

The atombeam-codec-harness proves the codec + edge-gate RTOS integration stays
inside the **SafeRTOS-safe API subset** (static-only allocation, no `vTaskDelete`,
no dynamic task/queue/timer create, bounded resources). Lives in
`freertos/safertos/` (a SECOND copy of the telemetry integration + a
dynamic-alloc-disabled `FreeRTOSConfig.h`); scanner is `tools/safertos_conformance.py`;
wired in `tools/run_gate.sh` step 4d + `tools/assemble_report.py` group
`safertos_conformance` (kind static).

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
build against or certify here), NOT on-target exec, NOT WCET, NOT certification.
Only a static PORTABILITY PRECONDITION for a flight-critical DO-178C + SafeRTOS
port. The pipeline that actually RUNS is the FreeRTOS GCC/POSIX simulator
demonstrator one dir up (`freertos/`), which uses the kernel heap and is therefore
OUTSIDE this subset by design. On the web, /rtos flight-critical tier + drone
vertical must stay labeled target/precondition (today "command-adjacent").

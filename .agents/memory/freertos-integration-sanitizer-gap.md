---
name: FreeRTOS/SafeRTOS integration sanitizer coverage
description: Why the correctness-harness ASan/UBSan check didn't cover the RTOS demos, and the gotcha in checking sanitizer cleanliness against a program that always prints to stderr.
---

The gate's original sanitizer check (`sanitizer_clean`, step 4b) only ever instruments the hosted `abharness` — i.e. the OS-independent codec/gate cores. It never touched the RTOS integration layer (FreeRTOS tasks, queue, static buffers) added by the `telemetry_demo.cpp` (dynamic) and `telemetry_safertos.cpp` (SafeRTOS-subset static-alloc) demonstrators. Closed by adding separate ASan+UBSan builds/runs for both, in their own object trees, folded into the existing `freertos_sim`/`safertos_run` groups as `freertos_sanitizer_clean` / `safertos_sanitizer_clean`.

**Why:** `make run`/`make safertos-run` build the demo without sanitizers; a clean correctness run says nothing about memory-safety/UB in the task/queue plumbing itself.

**Gotcha — don't gate on "stderr non-empty".** Unlike `abharness` (silent stderr on a clean run), both telemetry demos always print a human-readable summary to stderr regardless of pass/fail. A non-empty log is NOT evidence of a sanitizer failure. Must grep the log for actual ASan/UBSan markers (`ERROR: AddressSanitizer|LeakSanitizer`, `runtime error:`, `SUMMARY: (Address|UndefinedBehavior)Sanitizer`) and separately check the JSON's `"overall": "pass"`, rather than treating any stderr output as failure.

**How to apply:** when adding a new sanitizer/diagnostic check for any program that also emits routine human-readable output on its normal (non-error) path, never use "log file non-empty" as the fail condition — grep for the specific tool's error signature instead.

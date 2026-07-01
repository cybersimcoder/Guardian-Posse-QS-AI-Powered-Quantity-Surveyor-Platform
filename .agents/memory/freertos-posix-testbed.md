---
name: FreeRTOS POSIX simulator testbed
description: How the runnable FreeRTOS layer in the codec harness builds/runs and its honesty boundary
---
# FreeRTOS POSIX/Linux simulator testbed (native/atombeam-codec-harness/freertos)

A REAL runnable FreeRTOS layer: encoder task → FreeRTOS queue → decoder task runs
abgate edge gate + abcodec decode, verifies round-trip, prints summary + emits JSON
run record. Built with plain Makefile, gcc + pthreads, NO cmake/clang.

**Honesty boundary (do not weaken):** "runs under the FreeRTOS POSIX/Linux simulator
port on the build host" via pthreads — NEVER on-target hardware, NOT WCET/footprint,
NOT certification. Reference codec ≠ AtomBeam proprietary codec. CRTA/edge keys are
non-FIPS demo keys. Codec core stays freestanding + unmodified; ALL OS interaction
(tasks, queues, static buffers, key custody) lives in the freertos/ layer only.

## POSIX-port gotchas that took >1 attempt (V11.1.0 kernel, gcc 14.2.1)
(Kernel source list + include dirs are in the committed Makefile — read it, don't memorize.)
- **Task stacks must be generous** (use configMINIMAL_STACK_SIZE ~8192 words): signal
  handlers + printf run on the task's pthread stack; small stacks (1024w) segfault.
- **configASSERT must NOT call printf** (heap_4.c compiled without stdio → implicit-decl
  build fail); use `do{ if(!(x)) for(;;){} }while(0)`.
- **End the run with exit(code), NOT vTaskEndScheduler()**: the POSIX port's scheduler
  teardown segfaults on exit; a clean exit() from the decoder task after it prints the
  summary gives a deterministic process exit code for the gate. Functional pipeline is
  100% correct; only teardown is unclean.
- ASan needs ASAN_OPTIONS=detect_leaks=0 (sandbox can't ptrace).

## Gate wiring
Additive: run_gate.sh builds+runs the demo, folds an honest FreeRTOS result into
gate-report.json as a distinct section labeled simulator-port execution (never
on-target/WCET/cert). UI imports gate-report.generated.json — never hand-copy results.

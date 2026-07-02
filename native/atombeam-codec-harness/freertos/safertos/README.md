# SafeRTOS-subset conformance (static) + static-allocation run

A second copy of the telemetry `encode → queue → decode` integration
(`telemetry_safertos.cpp`) written to stay inside the **SafeRTOS-safe API subset**,
plus the config (`FreeRTOSConfig.h`) that makes that subset **compiler-enforced**.
This directory is the **source of truth for the allowlist**; the scanner
(`../../tools/safertos_conformance.py`) and the gate wiring
(`../../tools/run_gate.sh`, step 4d) read against it. The **same source is also
built and run** under static allocation (see *Static-allocation run* below).

> **Honesty boundary — do not weaken.** This is **NOT SafeRTOS**. SafeRTOS
> (WITTENSTEIN high integrity systems) is a **licensed, pre-certified** kernel; it
> **cannot be built against or certified** in this repo. These gates prove that the
> codec + edge-gate **RTOS usage** stays inside a static-only, no-deletion, bounded
> API subset that a SafeRTOS / DO-178C port must live within, **and** that the subset
> version actually **runs and round-trips telemetry** under a real scheduler — a
> **portability precondition** and a **functional signal**. It is **NOT** on-target
> execution, **NOT** a WCET/timing or footprint proof, and **NOT** certification. The
> run is host-side under the FreeRTOS GCC/POSIX simulator: the integration allocates
> nothing dynamically, but the POSIX port's own thread plumbing still uses host libc,
> which a real target port would not.

## Four independent enforcements

1. **Compile-check (the strong one).** `telemetry_safertos.cpp` is compiled `-c`
   against `FreeRTOSConfig.h`, which sets:
   - `configSUPPORT_STATIC_ALLOCATION 1`
   - `configSUPPORT_DYNAMIC_ALLOCATION 0`
   - `INCLUDE_vTaskDelete 0`

   With dynamic allocation off, the FreeRTOS-Kernel headers **do not even declare**
   the dynamic-**creation** family — `xTaskCreate`, `xQueueCreate`,
   `xSemaphoreCreate*`, `xTimerCreate`, `xEventGroupCreate`,
   `xStreamBufferCreate`, `xMessageBufferCreate`, etc. Referencing any of them
   **fails to compile** — the compiler is the enforcement, not a promise.
   (Verify: swap an `xTaskCreateStatic` for `xTaskCreate` and the build breaks
   with *"was not declared in this scope"*.)

   **Honest scope — do not overclaim:** `vTaskDelete` and the
   `pvPortMalloc`/`pvPortCalloc`/`vPortFree` heap family are declared
   **UNCONDITIONALLY** by this kernel version. `INCLUDE_vTaskDelete` only gates
   the `.c` *implementation* in `tasks.c`, not the `task.h` *declaration*, and
   `portable.h` has no config guard on the heap functions at all. Those four
   tokens compile clean under this config regardless of value — they are
   excluded from the subset **solely by the allowlist scanner** below, never by
   the compiler. `tools/test_safertos_compile_check.py` is a committed
   regression test that pins this exact split down (asserts the creation family
   fails to compile, and documents that these four do not).

2. **Allowlist scanner (the legible one).** `safertos_conformance.py` strips
   comments, then proves the source uses **only** the allowlisted subset and asserts
   the three config values above. It emits `build/safertos-conformance.json`.

3. **Static-allocation run (the functional one).** The *same* source is compiled
   with static allocation (static tasks + a static queue, **no `heap_*.c` linked**,
   no software timers, no task deletion) and run under the real FreeRTOS scheduler
   via the GCC/POSIX simulator (`make safertos-run`). It round-trips telemetry and
   exercises the edge gate — including a tampered-frame negative control — then emits
   `build/safertos-run.json`. This proves the subset version actually *runs*, not
   merely that it compiles. It is a functional / portability signal only — still
   **NOT** SafeRTOS, on-target, WCET, or certified.

4. **Sanitizer run (the memory-safety one).** The *same* static-allocation source
   is separately built with `-fsanitize=address,undefined -fno-sanitize-recover=all`
   in its own object tree (`build/safertos-san/`) and run (`make safertos-run-san`).
   This catches memory errors and undefined behavior in the RTOS integration layer
   itself (tasks/queue/static buffers) — a gap the correctness harness's own
   sanitizer coverage never reached, since that harness only ever exercised the
   OS-independent codec/gate cores. Leak detection is disabled (sandbox cannot
   `ptrace`); still **NOT** on-target, WCET, or certified.

## Static-allocation run

`../Makefile`'s `safertos-run` target builds the subset source into a separate
`build/safertos/` object tree with a static-allocation kernel — `tasks.c`, `queue.c`,
`list.c`, `port.c`, `wait_for_event.c`, and **no** `heap_*.c` or `timers.c` — so the
kernel heap simply does not exist. The program creates its tasks and queue over
caller-owned `StaticTask_t` / `StaticQueue_t` / `StackType_t` storage, runs the
`encode → static queue → decode` pipeline plus the edge gate under the scheduler,
prints a JSON report (layer `safertos-subset-static-posix-sim`) and a stderr summary,
then exits. `make gate` (step 4d) runs it, folds its checks[] plus an explicit
build/run check into `build/gate-report.json` as a distinct `safertos_run` group, and
fails the gate on any error.

## The SafeRTOS-safe subset (allowlist)

**Allowed** — static creation, blocking primitives, scheduler + task-state control:

```
xTaskCreateStatic   xQueueCreateStatic   xQueueSend   xQueueSendToBack
xQueueReceive       vTaskStartScheduler  vTaskSuspend vTaskResume
vTaskDelay          xTaskDelayUntil
vApplicationGetIdleTaskMemory   vApplicationStackOverflowHook
```

**Forbidden** — dynamic allocation, dynamic create, task deletion, timer service,
and any C/C++ heap or dynamic-lifetime construct:

```
xTaskCreate  xTaskCreateRestricted  vTaskDelete
xQueueCreate xQueueGenericCreate    xSemaphoreCreate{Mutex,Binary,Counting}
xEventGroupCreate  xTimerCreate  xStreamBufferCreate  xMessageBufferCreate
pvPortMalloc vPortFree pvPortCalloc
malloc calloc realloc free aligned_alloc strdup
operator new / operator delete
```

The scanner judges only tokens it **knows** to be FreeRTOS APIs against the subset;
unknown identifiers are not treated as RTOS calls. The forbidden C/C++ heap tokens
are matched on word boundaries across the whole (comment-stripped) source.

## Coding constraints the source holds

- **Static allocation only.** Tasks and the queue are created over caller-owned
  `StaticTask_t` / `StaticQueue_t` / `StackType_t` storage; the app supplies the
  idle task's memory via `vApplicationGetIdleTaskMemory` (no heap exists).
- **No task deletion.** A finished task ends with `vTaskSuspend(nullptr)`.
- **Bounded resources.** Every stack, the queue depth, and its storage are
  fixed-size, compile-time constants.
- **A stack-overflow hook** (`vApplicationStackOverflowHook`) traps loudly rather
  than continuing silently.

## Run it

From `native/atombeam-codec-harness`:

```bash
make gate    # step 4d compiles this source under the subset config, runs the
             # scanner, AND builds+runs it under static allocation, folding all three
             # into build/gate-report.json (published to web)
```

Or the static-allocation run alone, from `native/atombeam-codec-harness/freertos`:

```bash
make safertos-run   # static tasks/queue, no kernel heap, no timers; emits
                    # build/safertos-run.json
```

Or the scanner alone:

```bash
python3 tools/safertos_conformance.py \
  --source freertos/safertos/telemetry_safertos.cpp \
  --config freertos/safertos/FreeRTOSConfig.h \
  --out    build/safertos-conformance.json
```

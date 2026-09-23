# FreeRTOS port — honest constraint list

What the FreeRTOS integration of the codec core rests on, what the runnable
**GCC/POSIX simulator** demonstrator already exercises, and what a **real MCU
target** port must still add. The host gate (`make gate` in `../..`) proves the
build-host preconditions marked ✓; the simulator demonstrator (`make run` here)
proves the items marked ▶. Nothing here is verified on target MCU hardware.

## Boundary the core already holds (build-host, ✓)

- ✓ Freestanding: `src/abcodec.cpp` + `src/abgate.cpp` compile
  `-ffreestanding -fno-exceptions -fno-rtti` with no OS headers (only `<cstdint>`,
  `<cstddef>`).
- ✓ No dynamic memory: the core calls no `malloc`/`new`; the symbol allowlist scan
  confirms only `mem*` helpers are referenced.
- ✓ Deterministic: same input + codebook → bit-identical frame; output bounded by
  `abcodec::frameBound()` (surfaced as `reference_codec_frame_bound()` on the seam).

## What the simulator demonstrator exercises (build-host, ▶)

- ▶ Real FreeRTOS **tasks + queue**: an encoder task and a decoder task exchange
  frames over an `xQueue` under the actual FreeRTOS scheduler (GCC/POSIX port).
- ▶ End-to-end **integration + scheduling model**: encode → queue → edge gate →
  decode → round-trip check, driven entirely through the `reference_codec.h` seam.
- ▶ **Negative controls**: tampered frames fail the decode integrity check; out-of-
  range/inconsistent telemetry produces the correct edge-gate verdict.
- ▶ OS interaction lives **outside** the verified core: tasks, the queue, static
  buffers, the demo codebook, and the CRTA key are all in the `freertos/` layer, not
  in `abcodec`/`abgate`. The codec core is unmodified.

## What a real MCU-target port must add (not done here)

- Static buffers sized from `reference_codec_frame_bound()` — no allocation after init (an
  IEC 61508 / DO-178C expectation). The simulator uses the port's `heap_4` for
  kernel objects; a target build pins task/queue memory statically.
- A real CRTA key delivered out-of-band; the in-repo key is a **non-FIPS demo key**.
- Build under the target's SDK/toolchain and port headers (e.g. an ARM Cortex-M
  FreeRTOS port), and confirm the freestanding boundary holds against that libc/ABI.
- Real delivered backend behind the seam (`src/reference_codec_sdk.c`) instead of the
  reference codec.

## What stays honestly ahead (on-target, not started)

- On-target compile and **execution from the RTOS scheduler on MCU hardware**.
- Conformance test from the scheduler; **WCET + footprint** on representative
  hardware. The simulator's host wall-clock latency is **not** a timing proof.
- Per-framework certification evidence (IEC 61508 / IEC 62304 / ISO 26262 via the
  separate **SafeRTOS** product; base FreeRTOS is not safety-certified).

## SafeRTOS-safe API subset (static precondition + run, `safertos/`, ✓)

- ✓ A second copy of the integration (`safertos/telemetry_safertos.cpp`) stays
  inside the **SafeRTOS-safe API subset**: static creation only
  (`xTaskCreateStatic`/`xQueueCreateStatic` over caller-owned storage), **no**
  `vTaskDelete` (a finished task `vTaskSuspend`s), **no** dynamic task/queue/timer
  creation, and bounded stacks/queue.
- ✓ Enforced **by the compiler** for the dynamic-CREATION family specifically:
  built against `safertos/FreeRTOSConfig.h` (`configSUPPORT_DYNAMIC_ALLOCATION
  0`, `configSUPPORT_STATIC_ALLOCATION 1`, `INCLUDE_vTaskDelete 0`), so the
  kernel headers do not declare `xTaskCreate`/`xQueueCreate`/`xSemaphoreCreate*`/
  `xTimerCreate`/... and referencing one fails to compile. **Honest scope:**
  `vTaskDelete` and `pvPortMalloc`/`pvPortCalloc`/`vPortFree` are declared
  UNCONDITIONALLY by this kernel (`INCLUDE_vTaskDelete` only gates the `.c`
  implementation, not the header declaration; `portable.h` has no guard on the
  heap functions) — those four tokens compile clean regardless of config and
  are excluded from the subset SOLELY by the allowlist scanner
  (`tools/safertos_conformance.py`), never by the compiler. See
  `tools/test_safertos_compile_check.py`, which pins this exact split down.
- ✓ **Runs, not just compiles:** `make safertos-run` links the same source with a
  static-allocation kernel (`tasks.c`/`queue.c`/`list.c`/`port.c`/`wait_for_event.c`,
  **no** `heap_*.c`, **no** `timers.c`) and runs it under the real FreeRTOS scheduler
  via the GCC/POSIX simulator. It round-trips telemetry through a static queue and
  exercises the edge gate (incl. a tampered-frame negative control), emitting
  `build/safertos-run.json`; `make gate` folds it in as a distinct `safertos_run`
  group. The integration allocates nothing dynamically — only the POSIX port's own
  thread plumbing uses host libc.
- **Still ahead (NOT held):** this is **NOT SafeRTOS** (a licensed, pre-certified
  kernel that cannot be built against or certified here), **NOT** on-target
  execution, **NOT** a WCET/timing/footprint proof, and **NOT** DO-178C
  certification. The run is a host-side functional / portability signal only.

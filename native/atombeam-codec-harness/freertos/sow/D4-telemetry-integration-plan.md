# D4 — Telemetry integration plan (filled)

The concrete single-use-case plan the runnable demonstrator (**D5**) implements:
Neurpac-style codec integrated into a **telemetry** pipeline running under a real
FreeRTOS scheduler.

> **Scope boundary.** Single-use-case integration under the **FreeRTOS GCC/POSIX
> (Linux) simulator port on the build host** — not on-target execution, not a
> WCET/footprint proof, not certification. The codec behind the seam is an in-repo
> **reference** codec (not AtomBeam Neurpac); the CRTA tag uses a **non-FIPS demo
> key**. Both swap out at the seam without a rewrite when the real SDK/keys arrive.

## Use case

A telemetry producer emits fixed-shape binary records (sequence number + a handful
of physical fields). Each record is **encoded** into a compact, integrity-tagged
frame, handed across an OS **queue** to a consumer, which runs the **edge gate**
(integrity + schema + consistency checks) and **decodes**, verifying the decode is
**bit-identical** to the source record.

## Pipeline (as implemented)

```
[encoder task] --frame--> [FreeRTOS queue] --frame--> [decoder task]
   generate                                              edge gate
   encode (seam)                                         decode (seam)
                                                         round-trip check + verdict
```

- **Encoder FreeRTOS task**: builds a binary telemetry record, calls
  `neurpac_encode()` through the seam, enqueues the frame.
- **FreeRTOS queue**: real `xQueue`; back-pressure is the scheduler's, not the app's.
- **Decoder FreeRTOS task**: dequeues, runs the edge gate (CRTA integrity, field
  schema/range, a consistency rule), calls `neurpac_decode()`, compares to source.

## Adapter seam (the swap point)

All encode/decode goes through **one** C ABI: `../include/neurpac_codec.h`. Today it
resolves to `../src/neurpac_codec_ref.cpp` (reference backend). When AtomBeam ships
the SDK, add `neurpac_codec_sdk.c` implementing the same functions and relink — the
tasks, queue, and demonstrator are unchanged. `neurpac_backend_name()` records which
backend actually ran, so no run record can misrepresent it.

## Verdicts & negative controls

| Class | Input | Expected outcome |
|-------|-------|------------------|
| clean | in-range, self-consistent telemetry | `verified`, valid CRTA, round-trip identical |
| consistency | physically implausible combo (e.g. supersonic at low altitude) | `caveated` (soft flag), still decodes |
| range | field out of allowed range | `rejected` (hard) |
| tamper | bit-flipped frame (negative control) | decode integrity check **fails** |

## What is measured vs. not

- **Measured (functional):** correct verdict per class, bit-identical round-trip on
  every gated frame, tamper rejection, and clean end-to-end delivery under the real
  FreeRTOS scheduler.
- **Reported but NOT a proof:** host wall-clock latency under the simulator — an
  ordering/functional signal only. **Not** WCET, **not** on-target timing.
- **Out of scope:** MCU footprint, on-target timing, certification evidence.

## Acceptance for D4/D5

`make run` (or `make gate` from `../..`) builds and runs the demonstrator to a
**PASS**, emits `build/freertos-run.json` with all `checks[]` green, and the folded
`freertos_sim` gate appears in `build/gate-report.json` and on `/rtos`. Re-derivable
from a clean checkout with `make` + `gcc`/`g++` + pthreads.

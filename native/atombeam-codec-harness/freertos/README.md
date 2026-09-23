# FreeRTOS reference-codec telemetry demonstrator (D5)

A **real, runnable** telemetry `encode → queue → decode` demonstrator that runs
under the **actual FreeRTOS scheduler** via the FreeRTOS-Kernel **GCC/POSIX
("Linux simulator") port** on the build host, using plain `make` + `gcc`/`g++` +
pthreads.

> **Honesty boundary (do not weaken).** The GCC/POSIX port runs a *real* FreeRTOS
> scheduler, but **on the host via pthreads** — it is **NOT** execution on target
> MCU hardware, **NOT** a WCET/footprint proof, and **NOT** certification. It is a
> **portability + functional** proof only. The codec behind the seam is an in-repo
> **reference** codec — it is a demonstration codec, not a delivered production codec — and the
> CRTA tag uses a **non-FIPS demonstration key**. Latency figures are host
> wall-clock under the simulator: an ordering/functional signal, never a timing
> guarantee.

## Run it

```bash
# from native/atombeam-codec-harness/freertos
make run          # builds + runs; writes build/freertos-run.json, prints a summary
make run-san      # separate ASan+UBSan build; writes build/freertos-run-san.json
make clean        # remove build/
```

Or as part of the full verification gate (recommended):

```bash
# from native/atombeam-codec-harness
make gate         # runs the host boundary gate AND this demonstrator, folds the
                  # result into build/gate-report.json (published to the web app)
```

`make gate` fails hard if `make`, `gcc`/`g++`, or the demonstrator itself fails —
a skipped demonstrator never reads as a pass.

## What runs

| Piece | Role |
|-------|------|
| `demo/telemetry_demo.cpp` | The single use case. An **encoder FreeRTOS task** generates binary telemetry records, encodes each through the seam, and pushes frames onto a **FreeRTOS queue**. A **decoder FreeRTOS task** dequeues, runs the **edge gate** (CRTA + schema + consistency rules) and **decodes**, then checks round-trip identity and records a verdict + host latency. |
| `include/reference_codec.h` | The **reference codec adapter seam** — one stable C ABI the demonstrator drives. |
| `src/reference_codec.cpp` | The **reference backend** behind the seam (wraps `abcodec`; holds the demo codebook + non-FIPS demo CRTA key). |
| `kernel/` | Vendored **FreeRTOS-Kernel V11.1.0** subset + its GCC/POSIX port (unmodified upstream; `CMakeLists.txt` removed — we build with plain `make`). |
| `FreeRTOSConfig.h` | Minimal kernel configuration for the simulator port. |
| `Makefile` | Plain `make` build. Vendored kernel is `-Wall` (upstream code we do not modify); our own layer is `-Wall -Wextra`. |

## Run record

`make run` writes `build/freertos-run.json` — a machine-readable record with a
`checks[]` array and `overall`. `make gate` folds these checks into the
`freertos_sim` gate group of `build/gate-report.json`, which is published verbatim
to the web surface (`/rtos`). The web page therefore cannot drift from what the
demonstrator actually emitted.

### Sanitizer coverage (ASan + UBSan)

Correctness-harness sanitizer coverage (`make gate` step 4b, hosted `abharness`)
only ever exercised the OS-independent codec/gate cores. It never touched the
**RTOS integration layer** this demonstrator adds — the FreeRTOS tasks, queue,
and static buffers that actually drive `abcodec`/`abgate` in a scheduler context.
`make gate` step "4c-ii" closes that gap: it builds this same demonstrator into a
**separate object tree** (`build/san/`) with `-fsanitize=address,undefined
-fno-sanitize-recover=all`, runs it, and fails the gate on any diagnostic (the
demonstrator always prints a human-readable summary to stderr regardless of
outcome, so the gate greps for actual ASan/UBSan markers rather than treating a
non-empty log as failure). Leak detection is disabled (`detect_leaks=0`) because
the sandbox cannot `ptrace` — scope is memory-safety + undefined behavior in the
task/queue plumbing, not leaks, and still **not** on-target execution or WCET.

Representative run (host, illustrative — re-derive with `make run`):

```
frames gated   : 60/60 roundtrip-identical
verdicts       : verified=56 caveated=2 rejected=2
neg. controls  : tamper rejected 2/2
host latency   : sim wall-clock only (NOT WCET)
RESULT         : PASS
```

## Swapping in the delivered codec SDK

The demonstrator, the FreeRTOS tasks, and the queue plumbing drive encode/decode
**only** through `include/reference_codec.h`. When AtomBeam supplies the real SDK,
add a second implementation of those same functions (e.g. `src/reference_codec_sdk.c`)
and relink — **no rewrite** of the demonstrator or OS layer. `reference_codec_backend_name()`
reports which backend is compiled in, so the run record can never misrepresent what
actually ran. See `PORT_NOTES.md` for the boundary the codec core already holds and
what a real target port must still add.

## SafeRTOS-subset conformance + static-allocation run (sibling gates)

`safertos/` holds a **second** copy of this integration written to stay inside the
**SafeRTOS-safe API subset** (static-only allocation, no `vTaskDelete`, no dynamic
task/queue/timer creation, bounded resources), plus a `FreeRTOSConfig.h` that
compiles the dynamic APIs **out** so any violation fails to compile. `make gate`
(step 4d) compiles it under that config, runs `tools/safertos_conformance.py`, **and
builds+runs it** (`make safertos-run`) under static allocation — static tasks + a
static queue, **no `heap_*.c` linked**, no timers — under the real FreeRTOS scheduler
via the GCC/POSIX simulator, folding all three into the report (the run as a distinct
`safertos_run` group).

This is a **portability precondition + functional signal** for a flight-critical
DO-178C + SafeRTOS port — **NOT SafeRTOS** (licensed/pre-certified; cannot build
against or certify here), **NOT** on-target execution, **NOT** WCET/timing, **NOT**
certification. Unlike the demonstrator in *this* directory (which uses the kernel
heap and is deliberately **outside** the subset), the subset run allocates nothing
dynamically; only the POSIX port's own thread plumbing still uses host libc. See
`safertos/README.md` for the allowlist source-of-truth.

`make gate` step "4d-iv" (`make safertos-run-san`) applies the same ASan+UBSan
treatment to this static-allocation source, in its own object tree
(`build/safertos-san/`) — closing the same RTOS-integration sanitizer gap for the
subset-constrained path, independently of the dynamic demonstrator above.

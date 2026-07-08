# Embedded-Linux (maritime AIS) harness — honest constraint list

What the real pthread build already exercises, and what a real maritime
board port must still add. This harness is new (added alongside the
maritime pipeline evidencing pass) and sits next to the existing
`../vxworks-harness/` and `../integrity-178c-harness/` structural harnesses.
Unlike those two, this one runs against a **real, unmodified glibc pthread
implementation** — there is no stub kernel here — because embedded Linux is
not a closed toolchain.

---

## Boundary this harness already holds (`make run`, ✓)

- ✓ **Harness layer compiles and links against real pthread** —
  `src/ab_maritime_harness.cpp` compiles with `-pthread` against the
  standard glibc `pthread_create`/`pthread_mutex_*`/`pthread_cond_*` APIs.
  No stub headers, no licensed toolchain.

- ✓ **Freestanding core unmodified** — `abcodec.cpp` and `abgate.cpp` (the
  same sources used in the FreeRTOS, SafeRTOS, VxWorks, and INTEGRITY-178C
  gates) compile with `-ffreestanding -fno-exceptions -fno-rtti
  -fno-stack-protector` and pass the symbol allowlist scan (`make
  freestanding`, and the shared `run_gate.sh` in `../atombeam-codec-harness`).
  The portability boundary holds regardless of the RTOS/OS layer.

- ✓ **Ingest -> ring buffer -> codec thread hand-off runs under real
  preemptive scheduling** — two real pthreads, a bounded static ring
  buffer, and a mutex + condition-variable hand-off, executed by the
  Linux kernel scheduler on this build host (not a stub, not a
  single-threaded synchronous simulation).

- ✓ **No dynamic allocation after start-up** — the ring buffer, frame
  buffers, and decode buffer are all statically sized via
  `abcodec::frameBound()`; no `malloc`/`new` anywhere in the harness or
  the core. A necessary (not sufficient) condition IACS UR E22 and IEC
  61508 both expect.

- ✓ **Round-trip identity on synthetic AIS position-report frames** —
  encode → decode produces bit-identical output from three representative
  AIS Class A JSON-shaped payloads, run to completion across both threads.

---

## What a real maritime embedded-Linux port must add (not done here)

### The actual shipboard board and BSP

- A specific board support package (kernel, device tree, drivers) for the
  target shipboard, USV/UUV, or tactical-terminal compute module.
- A real-time kernel configuration (e.g., PREEMPT_RT) if the platform's
  scheduling requirements demand it — not evaluated here.

### A real AIS/NMEA-0183 ingest path

- The ingest thread here reads synthetic frames from a static array. A
  real port replaces it with the shipboard AIS/NMEA-0183 serial receiver
  driver (or a socket from an NMEA gateway), still handing frames to the
  same bounded ring buffer.

### Timing and footprint characterization

- Worst-case execution time (WCET) and memory footprint must be measured
  on representative maritime compute hardware — not measured here.

### A real provisioned CRTA key

- The in-repository key is a non-FIPS synthetic key for the prototype. A
  production deployment receives the CRTA key via an out-of-band
  provisioning channel (e.g., secure boot + a hardware key store).

### Per-regime evidence

- IACS UR E22 software-quality review, IACS UR E27 / IMO MSC.428(98)
  cyber-resilience assessment, IEC 61508 SIL assignment (only if a
  function is safety-related), classification-society type approval
  (IEC 60945, equipment-scope), and a DoD RMF/ATO package for a Navy
  afloat baseline are all honestly still ahead — see the maritime
  certification matrix on `/maritime`.

---

## Evidence summary

| Claim | Status |
|---|---|
| Harness layer compiles + links against real pthread | ✓ Build-host evidenced |
| Freestanding portability boundary | ✓ Build-host evidenced (same as FreeRTOS/SafeRTOS/VxWorks/INTEGRITY-178C) |
| Ingest/codec thread hand-off under real OS scheduling | ✓ Build-host evidenced |
| Round-trip correctness on AIS frames | ✓ Real pthread run (not a stub) |
| Real AIS/NMEA-0183 receiver driver | ✗ Not started (synthetic frames only) |
| Target board / BSP integration | ✗ Not started (requires target hardware) |
| Stack / WCET / footprint characterization | ✗ Not started (requires target hardware) |
| IACS UR E22 / E27, IMO MSC.428(98), IEC 61508, IEC 60945, DoD RMF/ATO evidence | ✗ Not started (requires the relevant owner) |

_Posture: embedded Linux is one of two named target families for the
maritime vertical (the other, VxWorks/INTEGRITY, remains gated on a
licensed toolchain exactly as in the drones vertical). This harness
establishes the integration layer one precondition further than a
structural stub — it is a real POSIX run — but it is still a build-host
proof on synthetic data, not an on-target run, and it earns no type
approval, cyber-resilience finding, SIL, or accreditation._

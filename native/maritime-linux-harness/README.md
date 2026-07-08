# Embedded-Linux (maritime AIS) pthread harness

A real, build-host **compile-and-run** check for the freestanding AtomBeam
reference codec core (`../atombeam-codec-harness/src/abcodec.cpp`,
`../atombeam-codec-harness/include/abcodec/`) integrated through a two-
thread POSIX pthread model shaped like a shipboard AIS ingest pipeline —
the artifact behind the "Maritime RTOS / embedded-edge integration layer"
stage of the maritime pipeline shown on the site's `/maritime` page.

## What this is — and what it is NOT

**It IS:** a real, compiling, runnable harness — an ingest thread that
stands in for a shipboard AIS/NMEA-0183 receiver, a bounded static ring
buffer (no heap allocation), and a codec thread that drains the ring buffer
and drives the freestanding core through encode → decode → round-trip
verification — all using **real glibc pthread APIs**, verified with
`make run` on a standard hosted GCC toolchain.

Unlike the VxWorks and INTEGRITY-178C harnesses in this repo, there is no
`_STUB_MODE` here. "Embedded Linux" is not a closed, licensed platform —
it is Linux — so a hosted GCC/glibc build on this build host exercises the
same pthread implementation a shipboard embedded-Linux board would run.
That makes this harness a genuine POSIX integration run, not a structural
type-check against stub headers.

**It is NOT** an on-target run, a certification, or type approval:

- No specific shipboard board, BSP, or kernel configuration (e.g.,
  PREEMPT_RT) has been targeted or measured.
- There is no real AIS/NMEA-0183 serial receiver driver here — the ingest
  thread reads synthetic frames from a static array.
- IACS UR E22 software-quality review, IACS UR E27 / IMO MSC.428(98)
  cyber-resilience assessment, IEC 61508 SIL assignment, classification-
  society type approval, and DoD RMF/ATO accreditation have not been
  initiated.
- No timing (WCET) or footprint measurement has been performed.

See `PORT_NOTES.md` for the full evidence boundary.

## Running it

```sh
make run          # real GCC + glibc pthread build and run — no stub headers, no licensed toolchain
make freestanding # freestanding portability gate for the maritime target profile
```

## Files

| File | Purpose |
| --- | --- |
| `src/ab_maritime_harness.cpp` | The harness: an ingest thread, a static ring buffer, and a codec thread driving the freestanding core through a round trip on synthetic AIS frames. |
| `Makefile` | `run` (real pthread build + execute), `freestanding` targets. |
| `PORT_NOTES.md` | The honest constraint list — what this proves, and what a real maritime board port must still add. |

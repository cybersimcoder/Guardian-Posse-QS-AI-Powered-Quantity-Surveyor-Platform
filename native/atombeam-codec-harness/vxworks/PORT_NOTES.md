# VxWorks port — honest constraint list

What a real VxWorks port of the codec core must satisfy. None of this is verified
on-target in this repo; it is the checklist the port works against. The host gate
(`make gate` in `../..`) already proves the build-host preconditions marked ✓.

## Boundary the core already holds (build-host, ✓)

- ✓ Freestanding: compiles `-ffreestanding -fno-exceptions -fno-rtti` with no OS
  headers (only `<cstdint>`, `<cstddef>`).
- ✓ No dynamic memory: the core calls no `malloc`/`new`; symbol allowlist scan
  confirms only `mem*` helpers are referenced.
- ✓ Deterministic: same input + codebook → bit-identical frame; output bounded by
  `abcodec::frameBound()`.

## What the VxWorks integration layer must add (not done here)

- Static buffers sized from `frameBound()` — no allocation after init (an
  IEC 61508 / DO-178C expectation).
- A real CRTA key delivered out-of-band; the in-repo key is a non-FIPS demo key.
- Task model: drive `encodeFrame`/`decodeFrame` from a VxWorks task; the core is
  reentrant given caller-owned buffers, so no locks are required inside it.
- Build under a VxWorks Cert Edition VSB if a safety configuration is required.

## What stays honestly ahead (on-target, not started)

- On-target compile with `wr-cc` and execution from the RTOS scheduler.
- Conformance test from the scheduler; WCET + footprint on representative drone
  avionics hardware.
- Per-framework certification evidence (DO-178C, DO-326A/356A, IEC 61508);
  DO-254 is the hardware partner's regime; CMMC is the operating org's.

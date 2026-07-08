---
name: Maritime embedded-Linux harness honesty tier
description: Why the maritime vertical got a "scaffolded" real-pthread harness instead of a "structural" stub like VxWorks/INTEGRITY-178C.
---

Embedded Linux is not a closed/licensed toolchain (unlike VxWorks or INTEGRITY-178C), so a
maritime integration-layer harness for it can be a genuine build-host RUN — not just a
structural stub-header compile. `native/maritime-linux-harness/` uses real glibc pthread APIs
(two threads: AIS/NMEA-0183 ingest stand-in → static no-allocation ring buffer → codec), reusing
the synthetic AIS Class A codebook that already existed unused in
`native/integrity-178c-harness/src/ab_integrity_harness.cpp`.

**Why:** STRICT-HONESTY requires the pipeline-stage status word to match exactly what was
executed. "Scaffolded" here means a real, re-derivable run on the build host — still short of
an on-target board build (no real driver, no WCET/footprint, no cert). The naval-grade RTOS path
(VxWorks/INTEGRITY) stays "not-started" because those toolchains remain licensed-gated, same as
the drones vertical's own VxWorks stage.

**How to apply:** When a new vertical needs a "not-started" → "scaffolded" pipeline stage, first
check whether the target's toolchain is open (any POSIX/Linux target) or licensed/closed
(VxWorks, INTEGRITY-178C, SafeRTOS binary). Open toolchains earn a real pthread/POSIX run;
closed ones only earn a structural stub-header compile until a license is obtained. Don't blur
the two in status text — the artifact's honesty contract comment block at the top of each
`*Cert.ts` file should spell out which is which.

# VxWorks SDK integration kit — TEMPLATES ONLY

This directory is a **build-integration scaffold** for porting the freestanding
AtomBeam reference codec core (`../src/abcodec.cpp`, `../include/abcodec/`) onto
**Wind River VxWorks**, the primary commercial avionics RTOS. It is the artifact
behind the "VxWorks build profile + SDK integration kit" stage of the drones
pipeline shown on the site's `/rtos` page.

## What this is — and what it is NOT

**It IS:** real, reviewable templates — a Downloadable Kernel Module (DKM) build
profile, a Real-Time Process (RTP) build profile, and a thin VxWorks integration
header — that reference the existing freestanding core.

**It is NOT** a built artifact and not a certification:

- Nothing here has been compiled with a VxWorks toolchain. There is **no licensed
  Wind River Workbench / VxWorks Source Build (VSB) in this repo**, so these
  templates cannot be built here.
- A VxWorks build, on-target run, timing measurement, or any certification
  (DO-178C, DO-326A/356A, IEC 61508, …) is **honestly still ahead**. See the
  drones certification matrix on `/rtos`.

## The precondition this kit stands on (re-derivable today)

The codec core is the **OS-independent portability boundary**. Run, from the
harness root (`..`):

```sh
make gate
```

This proves — on the build host only — that the core compiles strict-freestanding
(`-ffreestanding -fno-exceptions -fno-rtti`), links **no** heap / OS / libc
symbols outside a tiny `mem*` allowlist, includes no OS headers, and is
deterministic and correct. That boundary is the precondition a VxWorks port needs;
it is not VxWorks execution.

## How a real port would proceed (requires a licensed toolchain)

1. Install Wind River Workbench and create a VxWorks Source Build (VSB) / Build
   Specification (VIP) for the target BSP (the drone avionics board).
2. Point `WIND_BASE` / `WIND_CC_SYSROOT` at that installation.
3. Build the core as either a **DKM** (`dkm/Makefile`) or an **RTP**
   (`rtp/Makefile`) using `wr-cc`.
4. Drive the codec from a VxWorks task; provide static buffers (the core never
   allocates) and a real CRTA key out-of-band (the demo key is non-FIPS).
5. Validate on-target: conformance from the RTOS scheduler, then WCET / footprint
   on representative hardware, then per-framework certification evidence.

Steps 3–5 are outside what this repo establishes today.

## Files

| File | Purpose |
| --- | --- |
| `dkm/Makefile` | DKM (kernel module) build profile template — `wr-cc` against the freestanding core. |
| `rtp/Makefile` | RTP (real-time process) build profile template — same core, user-space. |
| `include/abcodec_vxworks.h` | Thin integration header: a task-entry wrapper sketch over the freestanding C++ API. No OS calls are added to the core. |
| `PORT_NOTES.md` | The honest constraint list a VxWorks port must satisfy. |

## A structural compile check now exists (build-host, GCC only)

`../../vxworks-harness/` (sibling to this directory's parent) adds what the
INTEGRITY-178C port already had: a **structural compile + run check** using
stub `vxWorks.h`/`taskLib.h`/`msgQLib.h` headers modelled on the public
VxWorks 7 API, compiled with hosted GCC (`make structural` there). This is a
step beyond what this directory alone proves — it type-checks the
integration layer (task spawn + message-queue hand-off) against the real
kernel API shape, on the build host, with no Wind River toolchain installed.

It is still **not** a `wr-cc` compile, not on-target execution, and not a
certification. The `dkm/`/`rtp/` templates in this directory remain the only
path to a real VxWorks image, and they still fail loudly without a licensed
`WIND_BASE`. See `../../vxworks-harness/PORT_NOTES.md` for the full evidence
boundary of the new structural check.

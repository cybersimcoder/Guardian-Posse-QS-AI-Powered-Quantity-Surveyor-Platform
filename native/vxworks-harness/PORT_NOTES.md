# VxWorks 7 Structural Harness — Honest Constraint List

What the VxWorks structural compile check already exercises, and what a real
on-target VxWorks build must still add. This harness is new (added alongside
the drones/maritime regulatory sweep) and sits next to the existing
`../atombeam-codec-harness/vxworks/` build-integration templates (DKM/RTP
`wr-cc` profiles, honestly gated on a licensed `WIND_BASE`). The host gate
(`make structural` here) proves the items marked ✓; a real Wind River VSB
build and on-target run prove items marked ▶.

---

## Boundary the structural check already holds (`make structural`, ✓)

- ✓ **Harness layer compiles** — `src/ab_vxworks_harness.cpp` compiles and
  links against stub VxWorks headers (`include/vxWorks.h`,
  `include/vxWorks_types.h`) modelled on the public VxWorks 7 Kernel
  Programmer's Guide `taskLib`/`msgQLib` API, using a standard GCC/Clang
  toolchain. No Wind River Workbench or VxWorks Source Build (VSB) required.

- ✓ **Freestanding core unmodified** — `abcodec.cpp` and `abgate.cpp` (the
  same sources used in the FreeRTOS, SafeRTOS, and INTEGRITY-178C gates)
  compile with `-ffreestanding -fno-exceptions -fno-rtti -fno-stack-protector`
  and pass the symbol allowlist scan (`make freestanding`, and the shared
  `run_gate.sh` in `../atombeam-codec-harness`). The portability boundary
  holds regardless of the RTOS layer.

- ✓ **Task / message-queue execution model type-checks** — the
  `abcodecTaskEntry` ten-argument `FUNCPTR` signature, the `taskSpawn` call,
  and the `msgQCreate` / `msgQSend` calls all match the publicly disclosed
  VxWorks `taskLib`/`msgQLib` API. The compiler accepts the code structure as
  correct against that API shape.

- ✓ **No dynamic allocation in the codec path** — static buffers sized via
  `abcodec::frameBound()` at init; no `malloc`/`new` after startup. This is a
  necessary (not sufficient) condition for IEC 61508 SIL 3 and DO-178C
  Level B compliance.

- ✓ **Round-trip identity on synthetic drone telemetry frames** — encode →
  decode produces bit-identical output from three representative MAVLink-
  shaped telemetry payloads (in stub mode).

---

## What a real VxWorks 7 target build must add (not done here)

### Wind River Workbench and VxWorks Source Build (commercial)

The real `vxWorks.h` / `taskLib.h` / `msgQLib.h` are part of a licensed Wind
River VSB (not redistributable here). A production build requires:
- Wind River Workbench license
- VxWorks Source Build (VSB) + Build Specification (VIP) for the target BSP
- The existing `../atombeam-codec-harness/vxworks/{dkm,rtp}/Makefile`
  `wr-cc` profiles, pointed at `WIND_BASE` / `WIND_CC_SYSROOT`
- A DO-178C Level B or IEC 61508 SIL 3 qualified toolchain if certification
  evidence is required

### On-target execution and timing characterization

- **Real VxWorks scheduling** — priority-based preemptive scheduling on
  actual hardware; worst-case execution time (WCET) must be measured on
  target with a representative avionics or maritime equipment board.
- **Stack sizing** — the `abcodecTaskEntry` stack must be proven sufficient
  at max input size via static analysis on the real toolchain.
- **A real message-queue consumer** — the stub `msgQSend`/`msgQReceive` are
  no-ops; a real port wires this to the link-layer driver task.

### DO-178C Level B tool qualification

DO-178C Level B (the ceiling for VxWorks 7 in this posture — Level A requires
VxWorks Cert Edition, a separate certified kernel variant not scaffolded
here) requires Decision Coverage, traceability, and independent verification.
**AtomBeam's current posture**: the freestanding boundary isolates the
certifiable perimeter and this harness proves the integration layer
type-checks against the real kernel API shape. Formal tool qualification has
not been initiated.

### IEC 61508 SIL 3 assessment

Requires a certified toolchain, a documented safety lifecycle (IEC 61508-3),
and independent functional safety assessment. This harness establishes a
necessary precondition (no dynamic allocation, deterministic bounded output)
but is not itself a SIL 3 assessment artifact.

### A real provisioned CRTA key

The in-repository key is a non-FIPS synthetic key for the prototype. A
production VxWorks deployment receives the CRTA key via an out-of-band
provisioning channel (e.g. secure boot + a hardware key store).

---

## Evidence summary

| Claim | Status |
|---|---|
| Harness layer compiles (GCC + stubs) | ✓ Build-host evidenced |
| Freestanding portability boundary | ✓ Build-host evidenced (same as FreeRTOS/SafeRTOS/INTEGRITY-178C) |
| Round-trip correctness on telemetry frames | ✓ Stub-mode structural run |
| Wind River `wr-cc` DKM/RTP compile | ✗ Not started (requires WIND_BASE / licensed VSB) |
| Real VxWorks 7 kernel execution | ✗ Not started (requires target hardware) |
| DO-178C Level B tool qualification | ✗ Not started (requires formal program) |
| IEC 61508 SIL 3 assessment | ✗ Not started (requires certified toolchain + safety lifecycle) |
| Stack / WCET characterization | ✗ Not started (requires target + Wind River tools) |

_Posture: VxWorks 7 is a **target RTOS** for the drones and IACS/DoD RMF
paths. This scaffold establishes the integration boundary — one precondition
level up from the pre-existing DKM/RTP build templates, which still fail
loudly without a licensed toolchain. Closing the remaining gaps requires a
Wind River Workbench license and target hardware._

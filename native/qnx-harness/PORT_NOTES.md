# QNX Neutrino Structural Harness — Honest Constraint List

Before this harness, QNX had **zero** build scaffold anywhere in this repo —
only a "target"/feasibility-stage entry in the regulatory matrix data. This
adds the same class of evidence the INTEGRITY-178C and VxWorks 7 ports
already have: a structural compile + run check on the build host, with no
licensed target toolchain. The host gate (`make structural` here) proves the
items marked ✓; a real QNX SDP (`qcc`) build and on-target run prove items
marked ▶.

---

## Boundary the structural check already holds (`make structural`, ✓)

- ✓ **Harness layer compiles** — `src/ab_qnx_harness.cpp` compiles and links
  against stub Neutrino headers (`include/neutrino.h`,
  `include/neutrino_types.h`) modelled on the public QNX Neutrino
  message-passing API (`ChannelCreate` / `ConnectAttach` / `MsgSend` /
  `MsgReceive` / `MsgReply`), using a standard GCC/Clang toolchain. No QNX
  Software Development Platform (SDP) or `qcc` toolchain required.

- ✓ **Freestanding core unmodified** — `abcodec.cpp` and `abgate.cpp` (the
  same sources used in the FreeRTOS, SafeRTOS, INTEGRITY-178C, and VxWorks
  gates) compile with `-ffreestanding -fno-exceptions -fno-rtti
  -fno-stack-protector` and pass the symbol allowlist scan (`make
  freestanding`, and the shared `run_gate.sh` in
  `../atombeam-codec-harness`). The portability boundary holds regardless of
  the RTOS layer.

- ✓ **Message-passing call sequence type-checks** — the
  `ChannelCreate`/`ConnectAttach`/`MsgSend`/`MsgReceive`/`MsgReply` call
  sequence and argument types match the publicly disclosed QNX Neutrino IPC
  API. The compiler accepts the code structure as correct against that API
  shape.

- ✓ **No dynamic allocation in the codec path** — static buffers sized via
  `abcodec::frameBound()` at init; no `malloc`/`new` after startup.

- ✓ **Round-trip identity on synthetic industrial-telemetry frames** —
  encode → (stub) MsgSend → MsgReceive → decode → MsgReply produces
  bit-identical output from three representative payloads (in stub mode).

---

## What the stub does NOT prove (read carefully — QNX-specific caveats)

- **The IPC transport is simulated, not real.** The real QNX microkernel
  performs a zero-copy, blocking rendezvous between sender and receiver
  threads/processes across address spaces. The stub `MsgSend`/`MsgReceive`/
  `MsgReply` in `include/neutrino.h` run in a single thread against one
  static buffer — they exist to type-check the call sequence and argument
  shapes, not to demonstrate QNX's actual IPC behaviour, blocking semantics,
  or priority inheritance.
- **No QNX SDP exists in this repo.** Unlike the VxWorks port (which has real
  `wr-cc` DKM/RTP Makefile templates that fail loudly without `WIND_BASE`),
  there is no `qcc`-based build target here at all — this repo has never had
  a QNX toolchain to fail loudly against. A real port's first step is
  installing the QNX SDP and writing that build profile.
- **QNX OS for Safety's own certification (IEC 61508 SIL 3 / ISO 26262
  ASIL D / IEC 62304) is QNX's kernel certification, not AtomBeam's.** This
  harness contributes to the *AtomBeam application layer's* precondition
  evidence; it says nothing about whether a given QNX kernel variant is
  itself certified for a target safety integrity level.

## What a real QNX target build must add (not done here)

### QNX Software Development Platform (commercial)

- QNX SDP license and `qcc` toolchain
- A real resource-manager or channel-based IPC design reviewed against the
  target's actual concurrency model (this stub is single-threaded)
- Target BSP for the chosen hardware

### On-target execution and timing characterization

- Real QNX priority-inheriting message-passing scheduling on target hardware
- WCET and footprint measurement under the real IPC transport
- A real provisioned CRTA key (the in-repo key is a non-FIPS demo key)

### Certification-relevant evidence

- IEC 61508 SIL 3 / DO-178C / IACS UR E22-E27 application-layer evidence
  (traceability, independent verification) — not started.

---

## Evidence summary

| Claim | Status |
|---|---|
| Harness layer compiles (GCC + stubs) | ✓ Build-host evidenced |
| Freestanding portability boundary | ✓ Build-host evidenced (same as FreeRTOS/SafeRTOS/INTEGRITY-178C/VxWorks) |
| Round-trip correctness on industrial-telemetry frames | ✓ Stub-mode structural run (simulated IPC, not real kernel transport) |
| QNX SDP `qcc` compile | ✗ Not started (no QNX SDP license in this repo) |
| Real QNX Neutrino microkernel execution | ✗ Not started (requires target hardware + SDP) |
| Application-layer certification evidence (IEC 61508 / DO-178C / IACS) | ✗ Not started |
| Stack / WCET characterization | ✗ Not started (requires target + QNX tools) |

_Posture: QNX Neutrino moves from a **feasibility-stage data-file entry with
zero code** to a **build-host structural precondition**, the same evidence
class VxWorks and INTEGRITY-178C already hold. It remains one full toolchain
tier behind VxWorks, which additionally has real (if unbuildable-here)
`wr-cc` DKM/RTP templates. Closing the remaining gaps requires a QNX SDP
license and target hardware._

---
name: AtomBeam VxWorks + QNX structural harnesses
description: How VxWorks and QNX moved from unproven/feasibility-stage to `partial` posture on the regulatory×RTOS accreditation matrix, and what the harnesses do/don't prove.
---

Added `native/vxworks-harness/` and `native/qnx-harness/` — real, compiling structural
harnesses following the same pattern as the pre-existing `native/integrity-178c-harness/`:
stub kernel headers modeled on the public API (VxWorks taskLib/msgQLib; QNX Neutrino
ChannelCreate/MsgSend/MsgReceive/MsgReply), a `.cpp` harness that spawns a task/channel
loop and round-trips the freestanding codec core through it, a Makefile with
`structural`/`freestanding`/`run` targets (hosted GCC, no vendor toolchain), and a
PORT_NOTES.md stating the evidence boundary explicitly.

**Why:** the accreditation matrix (`artifacts/atombeam-grid/src/data/regulatoryRtosMatrix.ts`)
previously listed VxWorks as `target` (no evidence beyond vendor claims) and QNX as
`target` with a postureNote literally saying "feasibility stage, zero evidence" — both
overstated readiness relative to what existed and, per STRICT-HONESTY, needed either real
evidence behind the `partial` bump or to stay at `target`.

**What the harnesses prove:** the codec's freestanding core compiles unmodified against
each RTOS's real kernel API shape and round-trips bit-identical (3/3) via that API's
task/message-passing model, using hosted GCC. QNX's harness IPC is a simulated
single-thread loopback (not the kernel's real zero-copy transport) — call this out
explicitly wherever QNX evidence is described.

**What they do NOT prove:** no wr-cc build against a licensed VxWorks VSB, no qcc build
against a licensed QNX SDP, no on-target execution, no formal cert program evidence
(MC/DC, compiler qualification, independent assessor). Do not bump `do178c-a`,
`iec-60945`, or `imo-msc428` cells off these harnesses — those still require an
on-target/certified-toolchain evidence class this doesn't reach.

**How to apply / extend:** when adding a similar structural-scaffold harness for another
RTOS, update in lockstep: (1) `rtosTargets.ts` atomBeamStatus, (2) `regulatoryRtosMatrix.ts`
PLATFORMS postureNote, (3) every relevant MATRIX[reg][platform] cell (evidence+gap text,
stage bump only where the harness genuinely narrows that regulation's gap), (4)
`AccreditationMatrix.tsx` — the page uses a generic `RtosScaffoldPanel({ spec })` component
fed by per-RTOS `ScaffoldPanelSpec` data objects (INTEGRITY_SCAFFOLD/VXWORKS_SCAFFOLD/
QNX_SCAFFOLD) — add a new spec + a new render block rather than duplicating the panel JSX.
Do NOT touch `native/atombeam-codec-harness/vxworks/{dkm,rtp}/Makefile` — those are real
wr-cc templates that correctly fail loudly without `WIND_BASE`, a different (deeper,
still-unmet) evidence tier than the structural harness.

# INTEGRITY-178C Port — Honest Constraint List

What the INTEGRITY-178C harness scaffold rests on, what the **structural
compile check** already exercises, and what a real **DO-178C Level A target
build** must still add. The host gate (`make structural` here) proves the items
marked ✓; running on a real INTEGRITY kernel proves items marked ▶.

---

## Boundary the structural check already holds (`make structural`, ✓)

- ✓ **Harness layer compiles** — `ab_integrity_harness.cpp` compiles and links
  against the stub INTEGRITY headers (`include/INTEGRITY.h`, `include/INTEGRITY_types.h`)
  using a standard GCC/Clang toolchain. No GHS toolchain required.

- ✓ **Freestanding core unmodified** — `abcodec.cpp` and `abgate.cpp` (the
  same sources used in the FreeRTOS, SafeRTOS, and VxWorks gates) compile with
  `-ffreestanding -fno-exceptions -fno-rtti` and pass the symbol allowlist scan.
  The portability boundary holds regardless of the RTOS layer.

- ✓ **Activity execution model type-checks** — the `ab_codec_activity()` entry
  point signature, the `WaitForAnyEvent` / `SetGHSNamedEvents` calls, and the
  `MemoryObject` allocation pattern all match the publicly disclosed INTEGRITY
  kernel API. The compiler accepts the code structure as correct.

- ✓ **No dynamic allocation in the codec path** — static buffers sized via
  `reference_codec_frame_bound()` at init; no `malloc`/`new` after startup. This is a
  necessary (not sufficient) condition for IEC 61508 and DO-178C compliance.

- ✓ **Round-trip identity on synthetic AIS frames** — encode → gate → decode
  produces bit-identical output from three representative maritime AIS Class A
  payloads (in stub mode).

---

## What a real INTEGRITY-178C target build must add (not done here)

### GHS toolchain and MULTI IDE (commercial)

The real `INTEGRITY.h` is part of the GHS toolchain (not redistributable
here). A production build requires:
- GHS MULTI IDE license
- Target BSP for the chosen hardware (ARM Cortex-A, x86, PowerPC)
- INTEGRITY-178C kernel project file (`.ldf` linker descriptor)
- GHS compiler qualification kit for DO-178C Level A

### On-target execution and timing characterization

- **Real INTEGRITY scheduling model** — the kernel schedules Activities at
  fixed priority with preemption; worst-case execution time (WCET) must be
  measured on target hardware with the DO-178C compliant test harness.
- **Stack sizing** — the `ab_codec_activity` stack must be proven sufficient
  at max input size via static analysis (e.g., GHS StackAnalyzer).
- **MemoryObject locking** — the static codec buffers should be placed in a
  named MemoryObject (pinned, no paging) for determinism.

### DO-178C Level A tool qualification (DAL A)

DO-178C Level A requires:
- Modified Condition/Decision Coverage (MC/DC) for all Level A code, including
  the codec core.
- GHS DO-178C compiler qualification kit (proves the compiler does not introduce
  untraceable code transformations).
- Traceability: every requirement ↔ every line of code ↔ every test case.
- Independence of testing: verification team separate from development team.

**AtomBeam's current posture**: the codec and gate cores are designed to support
MC/DC-level coverage, and the freestanding boundary isolates the certifiable
perimeter. Formal tool qualification has not been initiated.

### INTEGRITY-178C RTOS certification evidence

Green Hills Software's INTEGRITY-178C kernel is DO-178C Level A certified by a
DAL organization. This is **GHS's certification** of the kernel — it is not
AtomBeam's certification of the application software running on that kernel.
The application software (the codec + gate layer) requires its own DO-178C
certification activities.

### A real provisioned CRTA key

The in-repository key (`DEMO_CODEWORD_KEY`) is a non-FIPS synthetic key for the
prototype. A production INTEGRITY deployment receives the CRTA key via an
out-of-band provisioning channel (e.g., INTEGRITY-178C secure boot + key store).

---

## Customer SDK integration (VeriGate BYO-CRTA)

If the customer already has a CRTA implementation provisioned into their
INTEGRITY Address Space, the `verigate-sdk-kit` layer respects it:

```typescript
// Customer supplies their existing CRTA — VeriGate does NOT overwrite it
const result = verifyWithCustomerSdk(payload, {
  codebook: { id: "customer-nrp-ais", versions: ["2.1.0"] },
  crta: {
    providerName: "Customer-CRTA-v2",
    keyId: "cust-key-2025-001",
    verifyTag({ tag, bits, sequence, prevTag, codebookId, codebookVersion }) {
      return customerCrtaVerify(tag, bits, sequence, prevTag,
                                codebookId, codebookVersion);
    },
  },
});
// result.customerCrta.passed — customer's own CRTA result
// result.receipt              — VeriGate checks (schema, range, drift, corruption)
// result.customerCrta.combinedVerdict — worst of both
```

See `lib/verigate-sdk-kit/src/index.ts` for the full interface.

---

## Evidence summary

| Claim | Status |
|---|---|
| Harness layer compiles (GCC + stubs) | ✓ Build-host evidenced |
| Freestanding portability boundary | ✓ Build-host evidenced (same as FreeRTOS/VxWorks) |
| Round-trip correctness on AIS frames | ✓ Stub-mode structural run |
| GHS MULTI toolchain compile | ✗ Not started (requires GHS license) |
| Real INTEGRITY-178C kernel execution | ✗ Not started (requires target hardware) |
| DO-178C Level A tool qualification | ✗ Not started (requires formal program) |
| Stack / WCET characterization | ✗ Not started (requires target + GHS tools) |

_Posture: INTEGRITY-178C is the **target RTOS** for the DO-178C Level A maritime
path. This scaffold establishes the integration boundary. Closing the remaining
gaps requires a GHS toolchain license and a PMW 160-sponsored formal certification
program._

# Invention Disclosure #37 — Rotor CRTA: Extension of CRTA Chain Binding to Include Geometric State (Unit Quaternion / Rotor) in Every HMAC Link

> Source-of-truth disclosure. Filing packet in `applications/37-rotor-crta.md`.
> Honesty rules: Rotor CRTA EXTENDS #01 (CRTA); claim the specific geometric-state
> binding, not the underlying HMAC construction.

## Inventor / assignee
- Inventor: James Michael Collins
- Assignee: Guardian Posse, LLC
- Conception: 2026-07-07; reduction to practice: live in `lib/verigate-contract/src/rotorCrta.ts`
- Status: submitted (filed 2026-07-07)

## Field
Extension of the CRTA (Codeword Round-Trip Attestation, #01) chain protocol to bind
geometric orientation state — specifically a unit quaternion (rotor) R_n ∈ G_k^+ — into
every HMAC link, closing the replay gap for rotation-invariant codecs.

## The problem
The CRTA chain (#01) binds: codebook identity, codebook version, compressed-payload hash,
sequence number, and the previous chain tag. It does not bind the geometric orientation
state of the encoding node. For codecs that apply a rotation-invariant transform (geodesic
quantization, orientation-relative compression), two encoding runs that differ only in the
absolute orientation of the sensor produce the same CRTA chain head. An adversary can
replay a frame sequence captured at one orientation as if it were captured at a different
orientation, passing the VeriGate gateway without detection.

**Concrete attack vector:** An unmanned aerial system transmitting attitude-relative NeurPac
telemetry can have its frame sequence replayed with a spoofed 90° roll rotation. The existing
CRTA chain does not detect the orientation change because the rotation state R_n is not in
the HMAC material.

## The construction

### Rotor CRTA protocol ("rotor-crta-f32le-v1")
Each chain link in the Rotor CRTA protocol includes the orientation state as an explicit
HMAC input. The tag for frame n is:

    rotorCrtaTag_n = HMAC-SHA256(key, {
      protocol:           "rotor-crta-f32le-v1",
      prevRotorCrtaTag:   rotorCrtaTag_{n-1},   // undefined for n=0
      codebookId:         <codebook identifier>,
      codebookVersion:    <sha256 of codebook>,
      bits:               sha256(compressedPayload_n),
      sequence:           n,
      rotorBytes:         R_n serialized as 4×f32le  // 16 bytes
    })

The serialization is **f32le** (IEEE 754 single precision, little-endian), making the byte
layout deterministic across all platforms. The quaternion is normalized before serialization
(‖R_n‖ = 1) and the double-cover is canonicalized (first non-zero component positive).

### Formal properties (proved, Isabelle/HOL, no sorrys)
**RotorCRTA.1:** Changing R_n at any frame index n produces a different rotorCrtaTag_n,
and by chain propagation a different rotorCrtaTag_m for all m ≥ n. (Proof: HMAC
preimage resistance axiom applied to the rotorBytes field.)

**RotorCRTA.2:** The Rotor CRTA tag is a strict superset of the standard CRTA tag's
binding: every standard CRTA break (codebook change, payload change, sequence gap) also
breaks the Rotor CRTA tag. (Proof: inclusion of all standard CRTA fields in the Rotor
CRTA HMAC material.)

### Integration with NeurPac C2 encode path
The `rotorCrtaTag` is emitted alongside `normCrtaTag` in the NeurPac C2 `EncodeResult`.
The previous tag is tracked in `prevRotorCrtaTag` across frames. VeriGate verifies both
chains; a mismatch in either produces a CAVEATED verdict with the specific chain ID that
broke.

### Embodiments
- **Reduced-precision rotor.** f16 (half-precision) serialization for bandwidth-constrained
  links; precision tradeoff documented in the CRTA receipt.
- **Dual-quaternion extension.** Include both the rotation and translation components of a
  dual quaternion for full rigid-body state binding.
- **Rotor CRTA with GBC.** Combine Rotor CRTA with GOP Boundary Commitment (#41) for
  video streams that also encode orientation data.

## What is claimed
(1) A CRTA chain protocol that includes the geometric orientation state (unit quaternion,
serialized as f32le) as an explicit HMAC input in every chain link. (2) The RotorCRTA.1/2
formal properties (proved). (3) A VeriGate verifier extension that checks the Rotor CRTA
chain alongside the standard CRTA chain and produces a per-chain CAVEATED verdict on
mismatch. Not claimed: HMAC-SHA256, the standard CRTA chain (#01), or quaternion
serialization formats in the abstract.

## Honesty / scope note
RotorCRTA.1 and RotorCRTA.2 are proved in `formal/LeapB/RotorCRTA_Properties.thy`
(Isabelle/HOL, no sorrys). This invention EXTENDS #01 and does not replace it; overlap
with #01 must be resolved in claims — claim the geometric-state binding specifically.
Live in `lib/verigate-contract/src/rotorCrta.ts`.

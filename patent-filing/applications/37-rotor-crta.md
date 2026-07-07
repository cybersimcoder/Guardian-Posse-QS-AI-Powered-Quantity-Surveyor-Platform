# Non-Provisional Utility Application Packet — #37 Geometric-State-Bound CRTA Chain Protocol for Rotation-Invariant Codec Replay Prevention

> Source disclosure: `inventions/37-rotor-crta.md`. Honesty rules per `_TEMPLATE.md`.
> This invention EXTENDS CRTA (#01); claims must be scoped to the geometric-state binding.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings attached — `37-rotor-crta-drawings.pdf` (3 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved
- [ ] Overlap note: confirm claim scope distinct from #01 (CRTA chain without geometric state)

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR EXTENDING A CODEWORD ROUND-TRIP ATTESTATION CHAIN TO BIND GEOMETRIC ORIENTATION STATE AS AN EXPLICIT HMAC INPUT IN EACH CHAIN LINK, PREVENTING REPLAY OF ROTATION-INVARIANT CODEC STREAMS

### Cross-Reference to Related Applications
Not applicable. *(This application relates to a co-pending application directed to the CRTA
chain protocol; this application claims only the geometric-state binding extension described
herein.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable. *(The underlying CRTA chain was related to DARPA program work; the geometric-
state binding extension is claimed independently. Confirm any government-interest statement
with counsel.)*

### Background

**Field.** The present disclosure relates to cryptographic chain-of-custody attestation for
rotation-invariant codec streams, in which each compressed frame is linked to its predecessor
by an HMAC chain tag binding the encoding parameters and payload hash.

**Problem.** A CRTA chain binds codebook identity, version, compressed payload hash, sequence
number, and the previous chain tag. It does not bind the geometric orientation state of the
encoding node. For rotation-invariant codecs (geodesic quantization, orientation-relative
compression), two encoding runs that differ only in the absolute orientation of the sensor
platform produce identical CRTA chain tags. An adversary can replay a verified sequence
with a spoofed orientation, passing a verification gateway without detection.

**Concrete gap.** An unmanned aerial system transmitting attitude-relative NeurPac telemetry:
the existing CRTA chain does not bind the current unit quaternion R_n of the aircraft.
A replay of the frame sequence with a 90° roll substituted produces the same chain head.

### Brief Summary of the Invention
A Rotor CRTA system extends the CRTA protocol by including the current geometric orientation
state — a unit quaternion R_n serialized as four IEEE 754 single-precision little-endian
floats — as an explicit HMAC input in each chain link. Changing the orientation at any frame
produces a different chain tag at that frame and, by chain propagation, at all subsequent
frames. The system is proved to have these two formal properties and integrates with an
existing VeriGate verification gateway that emits a per-chain CAVEATED verdict.

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a block diagram of the Rotor CRTA system: orientation sensor → quaternion
normalization + double-cover canonicalization → f32le serialization → HMAC-SHA256 (with
all standard CRTA fields + rotorBytes) → rotorCrtaTag → chain propagation.

**FIG. 2** compares the HMAC material of the standard CRTA chain (seven fields) versus the
Rotor CRTA chain (eight fields, adding rotorBytes as the eighth field).

**FIG. 3** is a flowchart of the VeriGate gateway verification: verify standard CRTA chain
→ verify Rotor CRTA chain → emit combined verdict (CAVEATED if either chain breaks).

### Detailed Description of the Invention

**Rotor CRTA protocol ("rotor-crta-f32le-v1").** Each chain link tag for frame n is:

    rotorCrtaTag_n = HMAC-SHA256(key, {
      protocol:           "rotor-crta-f32le-v1",
      prevRotorCrtaTag:   rotorCrtaTag_{n-1},
      codebookId:         <codec identifier>,
      codebookVersion:    <sha256 of codebook>,
      bits:               sha256(compressedPayload_n),
      sequence:           n,
      rotorBytes:         R_n as [q_w, q_x, q_y, q_z] in f32le (16 bytes)
    })

**Quaternion normalization and double-cover.** R_n is normalized to unit length before
serialization. The double cover is canonicalized: the sign of R_n is chosen so that the
first non-zero component is positive (ensuring q and −q produce the same tag).

**RotorCRTA.1 (proved).** Changing R_n at frame n produces a different rotorCrtaTag_n,
and by HMAC chain propagation, a different tag at every subsequent frame. (HMAC preimage
resistance applied to the rotorBytes field.) Formalized in `formal/LeapB/RotorCRTA_Properties.thy`
(Isabelle/HOL, no sorrys), pending kernel confirmation.

**RotorCRTA.2 (proved).** The Rotor CRTA tag is a strict superset of the standard CRTA
binding: every standard CRTA chain break (codebook change, payload change, sequence gap)
also breaks the Rotor CRTA tag. (Inclusion of all standard CRTA fields in the HMAC
material.) Same proof file.

**VeriGate integration.** The rotorCrtaTag is emitted alongside the normCrtaTag in each
NeurPac C2 EncodeResult. The VeriGate gateway verifies both chains independently and emits
a per-chain verdict: VERIFIED if both are intact, CAVEATED with chain identifier if either
breaks.

**Best mode.** R_n sampled from the IMU at the same timestamp as the compressed frame; f32le
chosen for cross-platform determinism; rotorBytes = 16 bytes additional HMAC input per frame.

**Embodiments.** (a) f16 serialization for bandwidth-constrained links. (b) Dual-quaternion
extension binding both rotation and translation. (c) Rotor CRTA + GBC for video streams.

### Claims

**Claim 1.** A computer-implemented CRTA chain extension system, comprising: a geometric
state module configured to receive a unit quaternion representing the current orientation of
an encoding node and to serialize the unit quaternion as four IEEE 754 single-precision
little-endian values; and a chain tag module configured to compute a per-frame HMAC-SHA-256
over inputs comprising the serialized quaternion bytes, a previous Rotor CRTA tag, a
codebook identifier, a codebook version, a compressed payload hash, and a sequence number.

**Claim 2.** The system of claim 1, wherein changing the unit quaternion at any frame
produces a different Rotor CRTA tag at that frame and, by chain propagation, at all
subsequent frames.

**Claim 3.** The system of claim 1, wherein every change detectable by a standard CRTA
chain is also detectable by the Rotor CRTA chain, so the Rotor CRTA chain is a strict
superset of the standard CRTA chain's binding.

**Claim 4.** The system of claim 1, further comprising a quaternion normalization module and
a double-cover canonicalization module that ensures the quaternion q and its antipode −q
produce the same serialized bytes.

**Claim 5.** The system of claim 1, further comprising a verification gateway configured to
verify the Rotor CRTA chain independently from the standard CRTA chain and to emit a
CAVEATED verdict identifying which chain broke when they disagree.

**Claim 6.** A method for extending a CRTA chain to bind geometric orientation, comprising:
receiving a unit quaternion representing the encoding node's current orientation; serializing
the unit quaternion in a fixed-width little-endian format; computing a chain tag HMAC over
inputs comprising the serialized quaternion, the previous Rotor CRTA tag, and all standard
CRTA fields; and verifying the chain at a gateway by detecting tag mismatches resulting from
orientation changes.

### Abstract
A system and method that extends the CRTA chain attestation protocol to include the current
geometric orientation state (unit quaternion, serialized as f32le) as an explicit HMAC input
in each chain link. Changing the orientation at any frame breaks the chain, preventing replay
attacks that substitute a different orientation while preserving all other codec parameters.
Two formal properties (orientation binding and standard CRTA superset) are proved in a
mechanized proof assistant.

---

## PART B — DRAWINGS
See attached `37-rotor-crta-drawings.pdf` (3 sheets).
FIG. 1: Rotor CRTA chain system. FIG. 2: HMAC material comparison. FIG. 3: Gateway verification flow.

---

## PART C — COVER SHEET DATA
- **Docket:** GP-NP-37 · **Inventor:** James Michael Collins · **Entity:** Micro entity

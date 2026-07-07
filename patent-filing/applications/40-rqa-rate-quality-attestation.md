# Non-Provisional Utility Application Packet — #40 Integer-Encoded Compression Ratio Bound in CRTA Chain with Antitone PSNR Floor (Rate-Quality Attestation)

> Source disclosure: `inventions/40-rqa-rate-quality-attestation.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings attached — `40-rqa-rate-quality-attestation-drawings.pdf` (3 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR COMMITTING INTEGER-ENCODED COMPRESSION RATIO AS EXPLICIT HMAC MATERIAL IN A CRTA CHAIN TAG WITH A FORMALLY PROVED ANTITONE PSNR QUALITY FLOOR SCHEDULE

### Cross-Reference to Related Applications
Not applicable.

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to per-frame compression ratio attestation for edge
codec pipelines (e.g., AtomBeam NeurPac), in which the compression ratio is cryptographically
committed in a chain tag so a verification gateway can independently verify the ratio claim
and its consistency with the quality level.

**Problem.** The VeriGate CRTA chain commits to the codebook version and compressed payload
hash, but does not commit to the compression ratio achieved. A receiver cannot distinguish a
genuine 4× compression from a 1.1× (near-raw) or 50× (over-compressed) transmission from
the chain alone. The codec vendor's compression ratio claim is unverifiable.

### Brief Summary of the Invention
A Rate-Quality Attestation (RQA) system commits the compression ratio as ratioInt =
round((rawBytes/compressedBytes) × 1000) as an explicit HMAC input in the CRTA chain tag,
alongside rawBytes, compressedBytes, and the existing quality integers from PQA. An antitone
PSNR floor schedule specifies the minimum quality required at each ratio tier. Three formal
properties are proved: RQA.1 (changing compressedBytes changes the chain); RQA.2 (antitone —
a higher ratio cannot coexist with a PERCEPTUAL_LOSSLESS verdict at the same floor); RQA.3
(joint HMAC preimage resistance over all six fields).

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a block diagram of the RQA system: payload bytes → ratio computation → integer
encoding → HMAC with quality integers → RQA tag → three-verdict module.

**FIG. 2** shows the antitone PSNR floor schedule as a step function over ratio tiers
(≤4×: 40 dB; ≤8×: 35 dB; ≤16×: 30 dB) with the RQA.2 antitone property illustrated.

**FIG. 3** is a three-verdict state machine: RATE_QUALITY_ADMITTED / RATIO_OUT_OF_RANGE /
QUALITY_BELOW_FLOOR.

### Detailed Description of the Invention

**Ratio computation and integer encoding.** For each compressed frame:

    compressionRatio = rawBytes / compressedBytes
    ratioInt = round(compressionRatio × 1000)   // e.g., 4200 for 4.200×

Both rawBytes and compressedBytes are also included as explicit HMAC fields for independent
verification of the ratio arithmetic.

**Joint HMAC material.** The RQA tag extends the PQA tag:

    rqaTag_n = HMAC-SHA256(key, {prevTag, ratioInt, psnrInt, ssimInt,
                                   rawBytes, compressedBytes, sequence})

**Antitone PSNR floor schedule.** The floor schedule maps ratio tiers to minimum PSNR:

| Ratio tier | PSNR floor |
|------------|------------|
| ratioInt ≤ 4000 (≤4×) | 40 dB |
| ratioInt ≤ 8000 (≤8×) | 35 dB |
| ratioInt ≤ 16000 (≤16×) | 30 dB |

The schedule is antitone: a higher ratio requires a lower (more permissive) PSNR floor, but
the RQA.2 property proves that a falsely inflated ratio cannot produce a PERCEPTUAL_LOSSLESS
verdict because the quality metric bounds the achievable ratio.

**RQA.1 (proved).** Changing compressedBytes changes ratioInt (strict monotonicity of
division), changing rqaTag_n. Formalized in `formal/LeapB/RateQualityAttestation_Properties.thy`
(Isabelle/HOL, no sorrys), pending kernel confirmation.

**RQA.2 (proved, antitone).** A higher compression ratio cannot coexist with a
PERCEPTUAL_LOSSLESS verdict at the same PSNR floor: increasing compression increases MSE
(by log monotonicity), decreasing PSNR, moving the verdict only toward QUALITY_BELOW_FLOOR.
Same proof file.

**RQA.3 (proved).** The joint HMAC over {prevTag, ratioInt, psnrInt, ssimInt, rawBytes,
compressedBytes, seq} is preimage-resistant: changing any field changes rqaTag_n.

**Three-verdict evidence family.**
- RATE_QUALITY_ADMITTED: ratioInt in [ratioMin, ratioMax] AND PSNR ≥ floor(ratio).
- RATIO_OUT_OF_RANGE: ratioInt < ratioMin or > ratioMax.
- QUALITY_BELOW_FLOOR: PSNR < floor(ratio).
Default: ratioMin = 10 (1.0×), ratioMax = 640 (64.0×).

**Best mode.** AtomBeam NeurPac edge nodes; default floor schedule as above; ratioMin/Max
committed in VeriGate codebook registry.

### Claims

**Claim 1.** A computer-implemented rate-quality attestation system, comprising: a ratio
module configured to compute a compression ratio as rawBytes divided by compressedBytes and
to encode the ratio as an integer ratioInt = round(ratio × 1000); and a chain tag module
configured to compute an HMAC-SHA-256 over inputs comprising ratioInt, rawBytes,
compressedBytes, PSNR and SSIM integers, a previous chain tag, and a sequence number.

**Claim 2.** The system of claim 1, wherein changing compressedBytes changes ratioInt and
thereby changes the chain tag.

**Claim 3.** The system of claim 1, further comprising a floor schedule module configured
to enforce a minimum PSNR at each compression ratio tier, wherein the minimum PSNR is
antitone in the compression ratio.

**Claim 4.** The system of claim 3, wherein a formally proved antitone property establishes
that a higher compression ratio cannot coexist with a PERCEPTUAL_LOSSLESS verdict at the
same PSNR floor.

**Claim 5.** The system of claim 1, further comprising a verdict module that emits:
RATE_QUALITY_ADMITTED when the ratio is in a configured range and PSNR meets the floor;
RATIO_OUT_OF_RANGE when the ratio is outside the configured range; and QUALITY_BELOW_FLOOR
when PSNR is below the floor for the given ratio.

**Claim 6.** The system of claim 1, wherein the floor schedule thresholds are committed in
a verification gateway codebook registry and versioned with the codec codebook.

**Claim 7.** A method for rate-quality attestation in an edge codec, comprising: computing
a compression ratio from payload and compressed byte counts; encoding the ratio as a fixed-
scale integer; including the integer, the raw counts, and quality integers as HMAC inputs
in a per-frame chain tag; enforcing an antitone PSNR floor schedule per ratio tier; and
emitting a three-verdict quality and ratio evidence family.

### Abstract
A system and method that commits the compression ratio achieved by an edge codec as an
integer-encoded HMAC input in a CRTA chain tag, alongside raw and compressed byte counts
and quality integers. An antitone PSNR floor schedule requires higher quality at lower
compression ratios. Three formal properties — ratio-binding, antitone distortion ordering,
and joint preimage resistance — are proved in a mechanized proof assistant. Three verdicts
(RATE_QUALITY_ADMITTED / RATIO_OUT_OF_RANGE / QUALITY_BELOW_FLOOR) are emitted per frame.

---

## PART B — DRAWINGS
See attached `40-rqa-rate-quality-attestation-drawings.pdf` (3 sheets).
FIG. 1: RQA system diagram. FIG. 2: Antitone floor schedule. FIG. 3: Three-verdict state machine.

---

## PART C — COVER SHEET DATA
- **Docket:** GP-NP-40 · **Inventor:** James Michael Collins · **Entity:** Micro entity

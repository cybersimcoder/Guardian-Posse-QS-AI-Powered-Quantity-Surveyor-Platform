# Non-Provisional Utility Application Packet — #39 PSNR and Block-SSIM Bound in CRTA Chain with Three-Verdict Perceptual Quality Evidence Family

> Source disclosure: `inventions/39-pqa-perceptual-quality-attestation.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings attached — `39-pqa-perceptual-quality-attestation-drawings.pdf` (3 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR CRYPTOGRAPHICALLY COMMITTING INTEGER-ENCODED PSNR AND BLOCK-SSIM QUALITY METRICS IN A CRTA CHAIN TAG TO PRODUCE A THREE-VERDICT PERCEPTUAL QUALITY ATTESTATION EVIDENCE FAMILY

### Cross-Reference to Related Applications
Not applicable. *(This application relates to co-pending CRTA chain applications; claims only
the perceptual-quality-metric binding and three-verdict evidence family described herein.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to per-frame perceptual quality attestation for
video codec pipelines, in which quality metrics are cryptographically committed in a chain
tag so a downstream verification gateway can independently verify the quality claim.

**Problem.** Existing CRTA chain attestation (evidence family A) provides a binary verdict:
a codec is either on the lossless allowlist or not. For intentionally-lossy video telemetry,
the binary gate provides no information about the degree of quality loss. A receiver cannot
distinguish high-quality lossy coding (PSNR 45 dB, SSIM 0.99) from low-quality lossy coding
(PSNR 25 dB, SSIM 0.70) from the existing chain. There is no cryptographic commitment to
the quality at the point of encoding.

### Brief Summary of the Invention
A Perceptual Quality Attestation (PQA) system extends VeriGate evidence family A by binding
integer-encoded PSNR (psnrInt = round(PSNR_dB × 100)) and block-SSIM (ssimInt = round(SSIM ×
10000)) as explicit HMAC inputs in every CRTA chain tag. Three verdicts are defined:
PERCEPTUAL_LOSSLESS, QUALITY_BOUNDED_LOSSY, and REJECTED, based on configurable thresholds
committed in the codebook registry. Two formal properties are proved: PQA.1 (binding — changing
a quality metric changes the chain) and PQA.2 (antitone — increasing distortion cannot improve
the verdict).

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a block diagram of the PQA system: frame pair (reference + compressed-decoded)
→ PSNR/block-SSIM computation → integer encoding → HMAC-SHA256 with quality integers → PQA tag.

**FIG. 2** shows the integer encoding scheme: psnrInt = round(PSNR×100) and ssimInt = round(SSIM×10000),
with example values for three quality tiers.

**FIG. 3** is a three-verdict state machine: PERCEPTUAL_LOSSLESS (PSNR ≥ 40 dB, SSIM ≥ 0.97)
→ QUALITY_BOUNDED_LOSSY (PSNR ≥ 32 dB, SSIM ≥ 0.90) → REJECTED.

### Detailed Description of the Invention

**Integer encoding.** Floating-point PSNR and SSIM are platform-dependent. The PQA system
encodes them as integers: psnrInt = round(PSNR_dB × 100); ssimInt = round(SSIM × 10000).
Block-SSIM is computed as the mean SSIM over non-overlapping 8×8 pixel blocks, reducing
computation from O(WH) to O(WH/64) while retaining sensitivity to local quality loss.

**HMAC material.** Both integers enter the CRTA HMAC alongside all existing fields
(codebookId, codebookVersion, payload hash, sequence, prevTag):

    pqaTag_n = HMAC-SHA256(key, {prevTag, codebookId, codebookVersion, bits,
                                   sequence, psnrInt, ssimInt})

**Three-verdict evidence family.** Thresholds (psnrFloorLossless, ssimFloorLossless,
psnrFloorBounded, ssimFloorBounded) are configured per codec instance, committed in the
VeriGate codebook registry, and versioned with the codebook:

- PERCEPTUAL_LOSSLESS: PSNR ≥ psnrFloorLossless AND SSIM ≥ ssimFloorLossless.
- QUALITY_BOUNDED_LOSSY: PSNR ≥ psnrFloorBounded AND SSIM ≥ ssimFloorBounded (not lossless).
- REJECTED: below both floors.

Default floors: PERCEPTUAL_LOSSLESS at 40 dB / 0.97; QUALITY_BOUNDED_LOSSY at 32 dB / 0.90.

**PQA.1 (proved).** Changing psnrInt or ssimInt at any frame changes pqaTag_n and, by chain
propagation, all subsequent tags. Proved via HMAC preimage resistance. Formalized in
`formal/LeapB/PerceptualQualityAttestation_Properties.thy` (Isabelle/HOL, no sorrys).

**PQA.2 (proved).** PERCEPTUAL_LOSSLESS is antitone in distortion: increasing pixel-level
distortion strictly decreases PSNR (by monotonicity of log), moving the verdict only toward
QUALITY_BOUNDED_LOSSY or REJECTED. Same proof file.

**Best mode.** Block-SSIM with 8×8 non-overlapping blocks; thresholds committed in codebook
registry as a versioned JSON object; floor changes require a codebook version increment.

**Embodiments.** (a) PQA + TRP (#38): L∞ bound and continuous quality attestation in chain.
(b) Adaptive floors: per-telemetry-type floors configured in registry.

### Claims

**Claim 1.** A computer-implemented quality attestation system for a video codec pipeline,
comprising: a quality computation module configured to compute PSNR and block-SSIM between
a reference frame and a codec-reconstructed frame; an integer encoding module configured to
encode PSNR as round(PSNR_dB × 100) and block-SSIM as round(SSIM × 10000); and a chain tag
module configured to compute an HMAC-SHA-256 over inputs comprising the encoded quality
integers and all fields of an existing CRTA chain tag.

**Claim 2.** The system of claim 1, wherein changing either encoded quality integer at any
frame produces a different chain tag at that frame and at all subsequent frames by chain propagation.

**Claim 3.** The system of claim 1, further comprising a verdict module configured to emit:
PERCEPTUAL_LOSSLESS when both metrics exceed a lossless floor; QUALITY_BOUNDED_LOSSY when
both exceed a bounded floor but not the lossless floor; and REJECTED otherwise.

**Claim 4.** The system of claim 3, wherein the verdict is antitone in distortion: increasing
pixel-level distortion cannot improve the verdict from QUALITY_BOUNDED_LOSSY to PERCEPTUAL_LOSSLESS.

**Claim 5.** The system of claim 3, wherein the floor thresholds are committed in a
verification gateway codebook registry and versioned with the codec codebook.

**Claim 6.** The system of claim 1, wherein block-SSIM is computed as the mean structural
similarity over non-overlapping 8×8 pixel blocks.

**Claim 7.** A method for perceptual quality attestation in a video codec, comprising:
computing PSNR and block-SSIM between a reference frame and a decoded frame; encoding each
metric as a fixed-scale integer; including both integers as HMAC inputs in a CRTA chain tag;
emitting a three-verdict quality verdict based on configurable threshold floors; and
committing the floors in a versioned codebook registry.

### Abstract
A system and method that extends CRTA chain attestation to include integer-encoded PSNR and
block-SSIM quality metrics as explicit HMAC inputs, binding the perceptual quality of each
frame to its chain tag. A three-verdict evidence family (PERCEPTUAL_LOSSLESS / QUALITY_BOUNDED_LOSSY /
REJECTED) is defined by configurable, versioned thresholds. Two formal properties — quality-
metric binding and antitone distortion ordering — are proved in a mechanized proof assistant.

---

## PART B — DRAWINGS
See attached `39-pqa-perceptual-quality-attestation-drawings.pdf` (3 sheets).
FIG. 1: PQA system block diagram. FIG. 2: Integer encoding scheme. FIG. 3: Three-verdict state machine.

---

## PART C — COVER SHEET DATA
- **Docket:** GP-NP-39 · **Inventor:** James Michael Collins · **Entity:** Micro entity

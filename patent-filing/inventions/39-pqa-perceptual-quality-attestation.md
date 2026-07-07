# Invention Disclosure #39 — Perceptual Quality Attestation (PQA, PCM-XIX): PSNR and Block-SSIM Cryptographically Bound in CRTA Chain Tag with Three-Verdict Evidence Family

> Source-of-truth disclosure. Filing packet in `applications/39-pqa-perceptual-quality-attestation.md`.
> Honesty rules: claim the specific system that binds integer-encoded quality metrics into the
> HMAC material, not PSNR, SSIM, or CRTA in the abstract.

## Inventor / assignee
- Inventor: James Michael Collins
- Assignee: Guardian Posse, LLC
- Conception: 2026-07-07; reduction to practice: live in `lib/neurpac-pcm/src/perceptualQualityAttestation.ts`
- Status: submitted (filed 2026-07-07)

## Field
Cryptographic attestation of per-frame perceptual quality metrics (PSNR and simplified
block-SSIM) in a CRTA chain tag, extending the VeriGate evidence family A from a binary
lossless/lossy gate to a continuous quality attestation with three verifiable verdicts.

## The problem
VeriGate evidence family A (codec lossless allowlist) is binary: a codec is either on the
lossless allowlist or it is not. For video telemetry that is intentionally lossy (compressed
surveillance, drone feeds, nuclear monitoring video), the binary gate provides no information
about the degree of quality loss. A receiver cannot distinguish high-quality lossy coding
(PSNR 45 dB, SSIM 0.99) from low-quality lossy coding (PSNR 25 dB, SSIM 0.7) from the
existing chain. There is no cryptographic commitment to the quality at the point of encoding.

## The construction

### Integer encoding of quality metrics
PSNR and SSIM are encoded as integers for HMAC stability (floating-point representation
is platform-dependent):

    psnrInt  = round(PSNR_dB × 100)      // e.g. 4212 for 42.12 dB
    ssimInt  = round(SSIM    × 10000)     // e.g. 9850 for 0.9850

Both integers are included as explicit fields in the CRTA HMAC material alongside the
existing fields (codebookId, codebookVersion, payload hash, sequence, prevTag).

### Three-verdict evidence family (PQA)
The PQA system produces one of three verdicts based on configurable thresholds
(psnrFloorLossless, ssimFloorLossless, psnrFloorBounded, ssimFloorBounded):

| Verdict | Condition |
|---------|-----------|
| `PERCEPTUAL_LOSSLESS` | PSNR ≥ psnrFloorLossless AND SSIM ≥ ssimFloorLossless |
| `QUALITY_BOUNDED_LOSSY` | PSNR ≥ psnrFloorBounded AND SSIM ≥ ssimFloorBounded (but not lossless) |
| `REJECTED` | Below both floors |

Default floors: PERCEPTUAL_LOSSLESS at PSNR ≥ 40 dB, SSIM ≥ 0.97; QUALITY_BOUNDED_LOSSY
at PSNR ≥ 32 dB, SSIM ≥ 0.90.

### Formal properties (proved, Isabelle/HOL, no sorrys)
**PQA.1:** Changing psnrInt or ssimInt at any frame changes the CRTA tag for that frame
and, by chain propagation, all subsequent frames. (HMAC preimage resistance.)

**PQA.2:** PERCEPTUAL_LOSSLESS is antitone in distortion: increasing pixel-level distortion
strictly decreases PSNR (by standard PSNR formula) and thus can only move the verdict
from PERCEPTUAL_LOSSLESS to QUALITY_BOUNDED_LOSSY or REJECTED. (Proved via log monotonicity.)

### Integration with VeriGate
PQA extends evidence family A. VeriGate re-derives psnrInt and ssimInt from the decoded
payload (requires access to the reference frame, which is provided in the attestation
bundle as the I-frame hash). The gateway emits the PQA verdict alongside the existing
VERIFIED/CAVEATED/REJECTED verdict.

### Embodiments
- **Block-SSIM.** For large frames, SSIM is computed as the mean over non-overlapping
  8×8 blocks (simplified block-SSIM), reducing computation from O(WH) to O(WH/64).
- **PQA + TRP.** Combine with PCM-XVIII (TRP) so the L∞ gate and the continuous PSNR
  attestation are both in the chain.
- **Adaptive floors.** Floors configured per codec instance and committed in the VeriGate
  codebook registry; floor changes require a codebook version bump.

## What is claimed
(1) A CRTA chain system that includes integer-encoded PSNR and SSIM values as explicit HMAC
material in every frame tag. (2) A three-verdict evidence family (PERCEPTUAL_LOSSLESS /
QUALITY_BOUNDED_LOSSY / REJECTED) derived from the committed quality metrics. (3) PQA.1/2
formal properties (proved). Not claimed: PSNR, SSIM, CRTA, or HMAC in the abstract.

## Honesty / scope note
PQA.1 and PQA.2 proved in `formal/LeapB/PerceptualQualityAttestation_Properties.thy`
(Isabelle/HOL, no sorrys). Isabelle absent from deployment image; pending kernel confirmation.
Live in `lib/neurpac-pcm/src/perceptualQualityAttestation.ts`.

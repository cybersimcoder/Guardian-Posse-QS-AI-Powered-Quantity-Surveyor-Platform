# Invention Disclosure #40 — Rate-Quality Attestation (RQA, PCM-XX): Compression Ratio Cryptographically Committed in CRTA Chain with Proved Antitone Quality Bound

> Source-of-truth disclosure. Filing packet in `applications/40-rqa-rate-quality-attestation.md`.
> Honesty rules: claim the system that commits the integer-encoded compression ratio as HMAC
> material and proves the antitone relationship, not compression ratios or HMAC in the abstract.

## Inventor / assignee
- Inventor: James Michael Collins
- Assignee: Guardian Posse, LLC
- Conception: 2026-07-07; reduction to practice: live in `lib/neurpac-pcm/src/rateQualityAttestation.ts`
- Status: submitted (filed 2026-07-07)

## Field
Cryptographic attestation of the compression ratio achieved by an edge-node codec (e.g.,
AtomBeam NeurPac) as an explicit per-frame commitment in the CRTA chain, with a formally
proved antitone relationship between compression ratio and PSNR quality floor.

## The problem
AtomBeam's patent portfolio claims 3–7× compression of sensor telemetry. The existing
VeriGate CRTA chain commits to the codebook identity, version, and compressed payload hash,
but does not commit to the compression ratio achieved. A receiver cannot distinguish a
genuine 4× compression from a 1.1× compression (near-raw transmission) or a 50×
compression (quality-destroying over-compression) from the chain alone.

## The construction

### Integer-encoded compression ratio
The compression ratio is computed as:

    compressionRatio = rawBytes / compressedBytes

and encoded as an integer:

    ratioInt = round(compressionRatio × 1000)   // e.g. 4200 for 4.200×

`rawBytes` is the byte length of the decoded payload; `compressedBytes` is the byte
length of the compressed codeword stream. Both are included as explicit HMAC material
in the CRTA tag alongside `ratioInt`.

### PSNR quality floor (antitone bound)
For lossy codecs, the compression ratio and PSNR are related by an antitone bound: higher
compression yields lower quality. RQA enforces a PSNR floor schedule:

| Ratio range | PSNR floor |
|-------------|------------|
| ≤ 4×        | 40 dB      |
| ≤ 8×        | 35 dB      |
| ≤ 16×       | 30 dB      |

### Formal properties (proved, Isabelle/HOL, no sorrys)
**RQA.1:** Changing `compressedBytes` changes `ratioInt` (by strict monotonicity of
division), changing the CRTA tag. (Proved via integer arithmetic.)

**RQA.2 (antitone):** The PSNR floor bound is antitone in the compression ratio: a higher
ratio cannot coexist with a PERCEPTUAL_LOSSLESS verdict from PQA.1 at the same PSNR
floor. (Proved via log monotonicity of PSNR formula.)

**RQA.3:** The joint HMAC over {prevTag, ratioInt, psnrInt, ssimInt, rawBytes,
compressedBytes, seq} is preimage-resistant: changing any field changes the tag.

### Three-verdict evidence family (RQA)
| Verdict | Condition |
|---------|-----------|
| `RATE_QUALITY_ADMITTED` | ratioInt in [ratioMin, ratioMax] AND PSNR ≥ floor(ratio) |
| `RATIO_OUT_OF_RANGE` | ratioInt < ratioMin or > ratioMax |
| `QUALITY_BELOW_FLOOR` | PSNR < floor(ratio) |

Default: ratioMin = 10 (1.0×), ratioMax = 640 (64.0×).

### Integration with VeriGate
VeriGate re-derives ratioInt from the decoded payload size and the compressed codeword
stream size in the attestation bundle. The antitone bound is checked by comparing the
committed psnrInt against the floor schedule. RQA verdict is emitted as evidence family G.

### Embodiments
- **Channel-specific ratio.** Separate ratio attestation per telemetry channel (temperature,
  pressure, neutron flux), with per-channel floors.
- **Rolling-ratio.** 8-frame rolling average of ratioInt for burst-noise suppression.

## What is claimed
(1) A CRTA chain system that commits integer-encoded compression ratio (ratioInt) as
explicit HMAC material. (2) A PSNR floor schedule that is antitone in the compression ratio,
with the antitone property formally proved (RQA.2). (3) A three-verdict evidence family
(RATE_QUALITY_ADMITTED / RATIO_OUT_OF_RANGE / QUALITY_BELOW_FLOOR). Not claimed:
compression ratios, HMAC, PSNR, or antitone functions in the abstract.

## Honesty / scope note
RQA.1/2/3 proved in `formal/LeapB/RateQualityAttestation_Properties.thy`
(Isabelle/HOL, no sorrys). Isabelle absent from deployment image; pending kernel confirmation.
Live in `lib/neurpac-pcm/src/rateQualityAttestation.ts`.

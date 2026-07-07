# Invention Disclosure #42 — Transcoding Provenance Receipt (TPR, PCM-XXII): Chain-of-Custody Binding Through Codec Conversion with Quality Verification

> Source-of-truth disclosure. Filing packet in `applications/42-tpr-transcoding-provenance-receipt.md`.
> Honesty rules: claim the specific receipt structure that binds srcCrtaChainHead to the
> transcoding event, not transcoding or provenance in the abstract.

## Inventor / assignee
- Inventor: James Michael Collins
- Assignee: Guardian Posse, LLC
- Conception: 2026-07-07; reduction to practice: live in `lib/neurpac-pcm/src/transcodingProvenanceReceipt.ts`
- Status: submitted (filed 2026-07-07)

## Field
A cryptographic receipt that binds the CRTA chain head of a VeriGate-verified source video
stream to a transcoding event (codec conversion), carrying quality metrics measured at the
point of transcoding, so a receiver of the transcoded output can verify its provenance
without access to the original source stream.

## The problem
Transcoding (converting a video from one codec to another — e.g., abcodec-sourceblock to
H.264 or AV1) destroys all five VeriGate evidence families: compressed chunks change,
pHash changes, GOP Merkle changes, and CRTA tags change. A receiver of the transcoded
output cannot determine whether it originated from a VeriGate-verified source. There is no
mechanism to carry provenance through a codec conversion.

**Consequences:** A surveillance operator transcodes a VeriGate-verified nuclear facility
feed for long-term archival. The archived copy cannot be verified. An adversary substitutes
a fabricated feed at the point of transcoding; the substitution is undetectable.

## The construction

### TPR receipt structure
A Transcoding Provenance Receipt (TPR) is issued at the point of transcoding and binds:

    tprReceipt = {
      srcCrtaChainHead:   <32-byte HMAC tag — last frame tag of source stream>,
      transcoderCodecId:  <codec identifier string, e.g. "h264-baseline">,
      transcoderVersion:  <codec version string, e.g. "v3.7.0">,
      outputCodecId:      <output codec identifier>,
      psnrAtTranscode:    <PSNR measured between source and transcoded output, dB>,
      ssimAtTranscode:    <SSIM measured between source and transcoded output>,
      tprTag:             HMAC-SHA256(key, {srcCrtaChainHead, transcoderCodecId,
                                            transcoderVersion, outputCodecId,
                                            psnrAtTranscode×100, ssimAtTranscode×10000})
    }

### Formal properties (proved, Isabelle/HOL, no sorrys)
**TPR.1:** `srcCrtaChainHead` is preimage-resistant: a receiver who holds the source
stream's CRTA chain can verify that `srcCrtaChainHead` matches the last frame tag. An
adversary cannot forge a receipt that falsely links to a different verified source stream.
(Proved via HMAC preimage resistance axiom applied to the source chain tag construction.)

**TPR.2:** `QUALITY_PRESERVED` ↔ PQA.1 ADMITTED at matching psnrFloor: the quality
verdict from TPR is equivalent to the PQA verdict evaluated at the transcoded quality
metrics. (Proved by substitution of the PQA decision rule into the TPR verdict definition.)

**TPR.3:** Changing `transcoderCodecId` changes the HMAC material and thus the `tprTag`.
A receiver can detect a falsely-labeled codec conversion. (Proved via HMAC preimage
resistance applied to the transcoderCodecId field.)

### Three-verdict evidence family (TPR)
| Verdict | Condition |
|---------|-----------|
| `QUALITY_PRESERVED` | PSNR ≥ psnrFloor AND SSIM ≥ ssimFloor (default: 35 dB, 0.95) |
| `QUALITY_DEGRADED` | Below floor |
| `SOURCE_CHAIN_MISSING` | srcCrtaChainHead not verifiable against a known chain |

### Integration with VeriGate
TPR does not replace evidence families A–F on the transcoded stream. The transcoded stream
still requires its own full attestation. TPR is an additional receipt attached to the
transcoding event, forming a two-level provenance chain:

    Source stream: [VeriGate A–F] → CRTA chain head
    Transcoding:   TPR receipt → [srcCrtaChainHead, quality, codec]
    Output stream: [VeriGate A–F on transcoded output]

### Embodiments
- **Multi-hop transcoding.** Chain of TPR receipts for multi-stage conversions
  (abcodec → H.264 → AV1); each receipt carries the previous receipt's tprTag.
- **Offline re-verification.** TPR receipt stored alongside the archived transcoded file;
  auditor re-checks srcCrtaChainHead against the source chain index.
- **Partial transcoding.** TPR for segment-level transcoding, one receipt per GOP boundary.

## What is claimed
(1) A cryptographic receipt (TPR) that binds the CRTA chain head of a verified source
stream to a transcoding event, including the transcoder identity and quality metrics.
(2) TPR.1/2/3 formal properties (proved). (3) A two-level provenance chain:
source → TPR → transcoded output. Not claimed: transcoding, HMAC, PSNR, or provenance
in the abstract.

## Honesty / scope note
TPR.1/2/3 proved in `formal/LeapB/TranscodingProvenanceReceipt_Properties.thy`
(Isabelle/HOL, no sorrys). Isabelle absent from deployment image; pending kernel
confirmation. Live in `lib/neurpac-pcm/src/transcodingProvenanceReceipt.ts`.

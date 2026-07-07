# Non-Provisional Utility Application Packet — #42 Cryptographic Provenance Receipt Binding CRTA Chain Head Through Codec Transcoding Events

> Source disclosure: `inventions/42-tpr-transcoding-provenance-receipt.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings attached — `42-tpr-transcoding-provenance-receipt-drawings.pdf` (3 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR ISSUING A CRYPTOGRAPHIC TRANSCODING PROVENANCE RECEIPT THAT BINDS THE CRTA CHAIN HEAD OF A VERIFIED SOURCE VIDEO STREAM TO A CODEC CONVERSION EVENT WITH QUALITY METRICS, FORMING A TWO-LEVEL CHAIN-OF-CUSTODY

### Cross-Reference to Related Applications
Not applicable. *(This application relates to co-pending CRTA chain and PQA applications.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to chain-of-custody attestation for video streams
that undergo codec conversion (transcoding), in which the provenance of the transcoded output
must be traceable to a previously-verified source stream.

**Problem.** Transcoding (converting a video from one codec to another — H.264, AV1, H.265,
or a proprietary codec such as AtomBeam abcodec) changes all compressed bytes, pHash values,
GOP Merkle roots, and CRTA tags. The transcoded output cannot be linked to the verified source
by any existing attestation mechanism. An adversary who intercepts the transcoding step can
substitute a fabricated feed; the substitution is undetectable at the transcoded output.

### Brief Summary of the Invention
A Transcoding Provenance Receipt (TPR) system issues a cryptographic receipt at the point of
transcoding that binds: the CRTA chain head of the verified source stream; the transcoder
codec identity and version; quality metrics (PSNR, SSIM) measured between source and
transcoded output; and an HMAC tag over all fields. Three formal properties are proved:
TPR.1 (source chain head preimage resistance — a forged link to a different verified source
is computationally infeasible); TPR.2 (quality equivalence with PQA); TPR.3 (transcoder
identity binding). A two-level provenance chain is formed: source stream attestation →
TPR receipt → transcoded output attestation.

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a block diagram of the two-level provenance chain: verified source stream (with
CRTA chain head) → transcoder (issuing TPR receipt) → transcoded output stream (with its own
CRTA chain); the TPR receipt links the two streams.

**FIG. 2** shows the TPR receipt structure: all six fields and the HMAC computation.

**FIG. 3** is a three-verdict decision tree: QUALITY_PRESERVED (PSNR ≥ floor, SSIM ≥ floor)
/ QUALITY_DEGRADED / SOURCE_CHAIN_MISSING.

### Detailed Description of the Invention

**TPR receipt structure.** A Transcoding Provenance Receipt is issued at the point of
transcoding and contains:

    tprReceipt = {
      srcCrtaChainHead:  <32-byte HMAC — last frame tag of verified source stream>,
      transcoderCodecId: <codec identifier, e.g. "h264-baseline">,
      transcoderVersion: <codec version, e.g. "v3.7.0">,
      outputCodecId:     <output codec identifier>,
      psnrAtTranscode:   <PSNR between source and transcoded, dB × 100 as integer>,
      ssimAtTranscode:   <SSIM between source and transcoded × 10000 as integer>,
      tprTag:            HMAC-SHA256(key, {srcCrtaChainHead, transcoderCodecId,
                                           transcoderVersion, outputCodecId,
                                           psnrAtTranscode, ssimAtTranscode})
    }

**TPR.1 (proved).** srcCrtaChainHead is preimage-resistant: given the TPR receipt, an
adversary cannot compute a different source stream whose CRTA chain head collides with
srcCrtaChainHead (HMAC preimage resistance). A receiver holding the source stream's CRTA chain
can verify the link by comparing the chain head. Formalized in
`formal/LeapB/TranscodingProvenanceReceipt_Properties.thy` (Isabelle/HOL, no sorrys).

**TPR.2 (proved).** QUALITY_PRESERVED ↔ PQA QUALITY_BOUNDED_LOSSY or PERCEPTUAL_LOSSLESS at
matching floors: the TPR quality verdict is equivalent to the PQA verdict evaluated at the
transcoded quality metrics. Proved by substitution of the PQA decision rule.

**TPR.3 (proved).** Changing transcoderCodecId changes the HMAC material and thus tprTag. A
receiver can detect a falsely-labeled codec identity.

**Two-level provenance chain.** The transcoded stream has its own full CRTA chain (evidence
families A–F). The TPR receipt links that chain to the source stream's chain head. A receiver
can verify both levels independently.

**Best mode.** Quality measured on 10 representative frames sampled at GOP boundaries;
psnrFloor = 35 dB, ssimFloor = 0.95; receipt stored as JSON alongside the transcoded archive.

**Embodiments.** (a) Multi-hop TPR: chain of receipts for multi-stage conversions.
(b) Offline re-verification: TPR stored with archived file; auditor re-checks chain head.
(c) Partial transcoding: one TPR per GOP boundary.

### Claims

**Claim 1.** A computer-implemented transcoding provenance system, comprising: a receipt
module configured to issue a cryptographic receipt binding the CRTA chain head of a verified
source video stream to a transcoding event, the receipt including the source chain head, a
codec identifier, a codec version, PSNR and SSIM quality metrics, and an HMAC tag computed
over all fields; and a verification module configured to verify the receipt by checking the
source chain head against a known source stream CRTA chain.

**Claim 2.** The system of claim 1, wherein the source chain head is preimage-resistant, such
that a forged link to a different verified source stream is computationally infeasible.

**Claim 3.** The system of claim 1, wherein changing the codec identifier changes the HMAC
tag, binding the transcoder identity to the receipt.

**Claim 4.** The system of claim 1, wherein the quality verdict QUALITY_PRESERVED is emitted
when the PSNR and SSIM meet configurable floors, and the quality verdict QUALITY_DEGRADED is
emitted otherwise.

**Claim 5.** The system of claim 1, further comprising a two-level provenance chain in which
the transcoded output stream has its own CRTA chain and the receipt links that chain to the
source stream's CRTA chain head.

**Claim 6.** The system of claim 1, wherein the receipt further supports multi-hop
transcoding by including a previous receipt's HMAC tag as a binding field.

**Claim 7.** A method for video transcoding provenance, comprising: recording the CRTA chain
head of a verified source stream before transcoding; measuring PSNR and SSIM between the
source and transcoded frames; computing an HMAC over the source chain head, transcoder
identity, transcoder version, output codec identity, and quality metrics; issuing the receipt
at the point of transcoding; and storing the receipt alongside the transcoded output to
support offline re-verification.

### Abstract
A system and method for issuing a cryptographic receipt that binds the CRTA chain head of a
VeriGate-verified source video stream to a transcoding event. The receipt includes the
transcoder codec identity, version, and quality metrics (PSNR, SSIM) measured at the point
of conversion, bound by an HMAC tag. Three formal properties — source chain binding, quality
equivalence with PQA, and codec identity binding — are proved in a mechanized proof assistant.
A two-level chain-of-custody links the transcoded output to the verified source.

---

## PART B — DRAWINGS
See attached `42-tpr-transcoding-provenance-receipt-drawings.pdf` (3 sheets).
FIG. 1: Two-level provenance chain. FIG. 2: TPR receipt structure. FIG. 3: Three-verdict decision tree.

---

## PART C — COVER SHEET DATA
- **Docket:** GP-NP-42 · **Inventor:** James Michael Collins · **Entity:** Micro entity

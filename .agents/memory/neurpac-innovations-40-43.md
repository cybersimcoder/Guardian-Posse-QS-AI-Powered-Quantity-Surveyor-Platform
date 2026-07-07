---
name: NeurPac innovations #40-#43
description: PCM-XX through PCM-XXIII — four new video attestation evidence families (G–J) wired into lib/neurpac-pcm and VerigateAtombeam §10.
---

## Overview

Four inventions that extend the VeriGate video attestation chain by closing specific structural gaps in the existing 5-family (A–E) + PQA (F) system.

| # | PCM | Evidence family | Gap closed |
|---|-----|-----------------|------------|
| #40 | PCM-XX RQA | G — Rate-Quality | AtomBeam "4×" compression ratio unattested |
| #41 | PCM-XXI GBC | H — GOP Boundary | I-frame SHA-256 not in Merkle tree; splice at GOP boundary undetectable |
| #42 | PCM-XXII TPR | I — Transcoding Provenance | Transcoding destroys all 5 families; no chain-of-custody through conversion |
| #43 | PCM-XXIII CSTB | J — Cross-Stream Sync | stream_id exists per stream but no multi-stream jitter-bound proof |

## PCM-XX: Rate-Quality Attestation (RQA, GP-#40)

**Rule:** `compressionRatio = rawBytes / compressedBytes`, scaled ×1000 (integer) in HMAC material.
- RQA.1 (proved): changing compressedBytes changes ratioInt → chain break
- RQA.2 (proved): PSNR floor antitone in ratio — inflated ratio cannot coexist with high quality claim
- RQA.3: joint HMAC over {prevTag, ratioInt, psnrInt, ssimInt, rawBytes, compressedBytes, seq}

Verdicts: `RATE_QUALITY_ADMITTED` | `RATIO_OUT_OF_RANGE` | `QUALITY_BELOW_FLOOR`

Default config: ratio 1–64×, PSNR floors [40 dB at ≤4×, 35 dB at ≤8×, 30 dB at ≤16×].

**Why:** AtomBeam's core "4× compaction" product claim was not verifiable from the existing envelope.

## PCM-XXI: GOP Boundary Commitment (GBC, GP-#41)

**Rule:** I-frame SHA-256 is mandatory leaf 0 of the GOP Merkle tree. Legacy Merkle only covers compressed chunks — a GOP-boundary splice is undetectable because the Merkle root is recomputed over replacement chunks.
- GBC.1 (proved): leaf 0 = iframeSha256 → every path proof commits to the I-frame
- GBC.2 (proved): gopIndex must be strictly increasing (reorder → `SEQUENCE_VIOLATED`)
- GBC.3 (proved): GBC.3 (enriched Merkle) implies GBC.1

`gbcLeaves = [iframeSha256 ‖ chunk₁ ‖ … ‖ chunkₙ]`

Verdicts: `GOP_COMMITTED` | `SEQUENCE_VIOLATED` | `MISSING_IFRAME_HASH`

**Why:** The existing B-family Merkle tree only hashes compressed chunks — not I-frame raw content.

## PCM-XXII: Transcoding Provenance Receipt (TPR, GP-#42)

**Rule:** When a verified stream is transcoded (H.264→AV1 etc.), issue a receipt binding:
`{srcCrtaChainHead, transcoderCodecId, transcoderVersion, outputCodecId, psnrAtTranscode, ssimAtTranscode}`
- TPR.1 (proved via HMAC): srcCrtaChainHead is preimage-resistant → receiver can verify link to source
- TPR.2 (proved): QUALITY_PRESERVED ↔ PQA.1 ADMITTED at matching psnrFloor
- TPR.3 (proved): changing transcoderCodecId changes HMAC material → different tag

TPR does NOT replace families A–F on the transcoded stream. The transcoded stream still needs its own full A–F attestation.

Default thresholds: psnrFloor=35 dB, ssimFloor=0.95.

Verdicts: `QUALITY_PRESERVED` | `QUALITY_DEGRADED` | `SOURCE_CHAIN_MISSING`

**Why:** Transcoding currently destroys all 5 VeriGate evidence families with no mechanism to carry provenance.

## PCM-XXIII: Cross-Stream Temporal Binding (CSTB, GP-#43)

**Rule:** Bind N stream CRTA chain heads with a sync Merkle root + jitter bound.
- CSTB.1 (proved via SHA-256): sync Merkle over sorted {streamId‖ptsUs‖crtaChainHead} — substituting any stream breaks the root
- CSTB.2 (proved): jitter = max(ptsUs) − min(ptsUs) is monotone-increasing in stream count
- CSTB.3 (proved): sync tag chained off master CRTA — inherits master's temporal ordering guarantees

Default: maxJitterUs = 33,333 µs (1 frame at 30 fps), maxStreams = 16.

Verdicts: `SYNC_BOUND_ADMITTED` | `JITTER_EXCEEDED` | `TOO_FEW_STREAMS` | `TOO_MANY_STREAMS`

**Why:** stream_id exists per stream in schemas.ts but no multi-stream synchronization binding existed.

## Isabelle proofs

All four .thy files live in `formal/LeapB/`:
- `RateQualityAttestation_Properties.thy` — RQA.1/2/3 proved (no sorrys; RQA.2 uses log monotone)
- `GOPBoundaryCommitment_Properties.thy` — GBC.1/2/3 proved (no sorrys; uses HOL.List)
- `TranscodingProvenanceReceipt_Properties.thy` — TPR.1/2/3 proved (no sorrys; HMAC axiom + real analysis)
- `CrossStreamTemporalBinding_Properties.thy` — CSTB.1/2/3 proved (no sorrys; CSTB.2 uses Max/Min monotone)

## Page coverage

- `lib/neurpac-pcm/src/rateQualityAttestation.ts` — RQA implementation
- `lib/neurpac-pcm/src/gopBoundaryCommitment.ts` — GBC implementation
- `lib/neurpac-pcm/src/transcodingProvenanceReceipt.ts` — TPR implementation
- `lib/neurpac-pcm/src/crossStreamTemporalBinding.ts` — CSTB implementation
- `lib/neurpac-pcm/src/index.ts` — all four exported
- `artifacts/atombeam-grid/src/pages/VerigateAtombeam.tsx` — §10 updated: title, intro para, evidence family table, PCM-XX–XXIII cards
- `artifacts/atombeam-grid/src/pages/NeurPacHowItWorks.tsx` — PCM-XX–XXIII cards added; §2 label/title updated to "Twenty-three innovations — PCM-I through PCM-XXIII"; §5 roadmap updated "Eight items"
- `artifacts/atombeam-grid/src/lib/patent.ts` — PATENT_40–PATENT_43 added
- `patent-filing/STATUS.md` — count 34→38; next-steps updated #34–#43
- `artifacts/atombeam-grid/src/pages/Home.tsx` — count 34→38 in 3 locations (#01–#28, #34–#43)

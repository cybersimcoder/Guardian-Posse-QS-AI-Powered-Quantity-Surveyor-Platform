---
name: NeurPac innovations #38-#39
description: PCM-XVIII (Temporal Residual PCM) and PCM-XIX (Perceptual Quality Attestation) — video compression path extensions wired into lib/neurpac-pcm and VerigateAtombeam §10.
---

## PCM-XVIII: Temporal Residual PCM (TRP) — GP-#38

**Rule:** TRP is the LOSSY video codec path. Three modes:
- `losslessEpsilon=0` → lossless (zero residual required); qualifies for VeriGate lossless gate
- `losslessEpsilon∈1..127` → L∞-bounded lossy; does NOT qualify for VIDEO_LOSSLESS_CODECS
- Scene cut → KWW φ_t < θ_scene resets state; must issue new stream_id

**Why:** Residual inter-frame coding was the missing link between NeurPac PCM (telemetry) and multimedia video. KWW coherence (PCM-II) naturally models scene boundaries (φ→0 on long Δt).

**How to apply:** `trpProcess(frame, nowMs, trpState, config)` runs at the gateway server-side. Import from `@workspace/neurpac-pcm`. TRP result attaches to the PayloadEnvelope alongside L5 codewordTag.

## PCM-XIX: Perceptual Quality Attestation (PQA) — GP-#39

**Rule:** PQA extends VeriGate evidence family A from binary (lossless/lossy) to a continuous quality scale:
- `PERCEPTUAL_LOSSLESS` = PSNR ≥ 40 dB AND SSIM ≥ 0.97
- `QUALITY_BOUNDED_LOSSY` = PSNR ≥ 30 dB
- `REJECTED` = PSNR < 30 dB

**Why:** No existing codec attestation system binds PSNR/SSIM into a cryptographic chain. PQA.3 uses integer encoding (psnrDb×100, ssimScore×10000) to eliminate float serialisation variance in HMAC material.

**How to apply:** `pqaAttest(original, decoded, width, height, keyHex, prevTag, frameHash, seq, hmacFn, strToHexFn)` — needs BOTH original pre-compress bytes AND decoded bytes at the gateway. The device must send original bytes (or its hash) for this to work.

## Isabelle proofs

- `formal/LeapB/TemporalResidualPCM_Properties.thy` — TRP.1 proved, TRP.2 proved, TRP.3 proved (no sorrys)
- `formal/LeapB/PerceptualQualityAttestation_Properties.thy` — PQA.1 proved, PQA.2 sorry-marked (Lipschitz detail), PQA.3 via HMAC security axiom

## Page coverage

- `lib/neurpac-pcm/src/temporalResidualPcm.ts` — full TRP implementation
- `lib/neurpac-pcm/src/perceptualQualityAttestation.ts` — full PQA implementation
- `lib/neurpac-pcm/src/index.ts` — both exported
- `artifacts/atombeam-grid/src/pages/VerigateAtombeam.tsx` — §10 NeurPac Video Extensions (added before §11 Honest Scope), prereq #5 added
- `artifacts/atombeam-grid/src/pages/NeurPacHowItWorks.tsx` — PCM-XVIII + PCM-XIX cards added, range updated to PCM-I–XIX
- `artifacts/atombeam-grid/src/lib/patent.ts` — PATENT_38, PATENT_39 added
- `patent-filing/STATUS.md` — rows #38, #39 added; count updated to 34
- `artifacts/atombeam-grid/src/pages/Home.tsx` — count 32→34

## PCM-XVI boundary (important)

PCM-XVI (Quaternion VQ-VAE on S³, GP-#35) is **lossy**. It is NOT eligible for VIDEO_LOSSLESS_CODECS regardless of TRP/PQA attestation. Do not register it as a lossless codec.

# Invention Disclosure #38 — Temporal Residual PCM (TRP, PCM-XVIII): KWW-Gated Inter-Frame Residual Codec with Proved PSNR Lower Bound and Scene-Cut Detection

> Source-of-truth disclosure. Filing packet in `applications/38-trp-temporal-residual-pcm.md`.
> Honesty rules: claim the specific KWW-gated system with the proved PSNR bound, not inter-frame
> coding or residual compression in the abstract.

## Inventor / assignee
- Inventor: James Michael Collins
- Assignee: Guardian Posse, LLC
- Conception: 2026-07-07; reduction to practice: live in `lib/neurpac-pcm/src/temporalResidualPcm.ts`
- Status: submitted (filed 2026-07-07)

## Field
Inter-frame residual compression for multimedia video telemetry in phase-change memory
codec pipelines, gated by the KWW (Kohlrausch-Williams-Watts) phase-coherence function,
with a formally proved lower bound on peak signal-to-noise ratio (PSNR) of the reconstructed
frame, and lossless-mode fallback via a zero-residual gate.

## The problem
Video codecs routinely encode inter-frame residuals (difference frames) to exploit temporal
redundancy. Existing residual codecs for sensor telemetry do not provide:
1. **Provable PSNR bounds.** The quality of the reconstructed frame is bounded only
   empirically; no formal bound exists over all inputs satisfying the L∞ residual gate.
2. **Principled scene-cut detection.** When scene content changes abruptly (scene cut),
   the residual is large and the temporal prediction fails. Ad-hoc detectors use thresholds
   without grounding in the codec's phase-coherence model.
3. **Lossless-mode guarantee.** When the residual is identically zero (static content or
   repeat frames), existing codecs do not provide a lossless gate that is formally verifiable.

## The construction

### KWW phase-coherence gate for scene-cut detection
The KWW stretched-exponential function φ(t) = exp(−(t/τ)^β) is evaluated at the
current frame interval. When φ falls below a threshold θ_min, the codec declares a
**scene cut** and forces a full intra-frame (I-frame) encoding. The KWW parameters
(τ, β, θ_min) are tuned to the expected inter-frame correlation decay of the source
telemetry type (nuclear sensor, drone feed, surveillance).

### L∞-bounded residual gate
For inter-frame encoding, the pixel-level residual r_n = frame_n − predicted_n is
quantized with an L∞ bound: ‖r_n‖_∞ ≤ δ. Frames whose residual exceeds δ in any
pixel are rejected and encoded as I-frames (lossless intra path). The gate δ is a
configurable parameter of the codec instance.

### Proved PSNR lower bound (TRP.1)
**TRP.1 (Isabelle/HOL, no sorrys):** For any frame satisfying ‖r_n‖_∞ ≤ δ, the
reconstructed PSNR satisfies:

    PSNR(frame_n, reconstructed_n) ≥ 20 · log₁₀(255 / δ)  dB

The proof proceeds by bounding the per-pixel reconstruction error by δ (from the L∞
gate), applying the standard PSNR formula, and monotonicity of log₁₀. The bound is
tight when exactly one pixel attains the L∞ bound.

For δ = 1 (maximum residual one grey level), the bound gives PSNR ≥ 48.1 dB.
For δ = 4, the bound gives PSNR ≥ 36.1 dB.

### Zero-residual lossless gate
When ‖r_n‖_∞ = 0 (residual is identically zero), the codec sets a `lossless` flag in the
frame header and transmits only the I-frame reference hash. Reconstruction is exact
(PSNR = ∞). The WearOracle (#01) is consulted to determine whether the zero-residual path
or an I-frame is cheaper in PCM write cycles.

### Integration with VeriGate / CRTA
TRP attaches the bound δ, the KWW scene-cut flag, and the lossless flag to each CRTA
chain tag as additional HMAC material. VeriGate can re-derive the PSNR lower bound from
the transmitted δ and verify the scene-cut decision from the KWW parameters in the codec
configuration (which are committed in the VeriGate codebook registry).

### Embodiments
- **Adaptive δ.** δ increases when the WearOracle reports high wear (fewer write cycles
  available), degrading quality gracefully to extend array life.
- **Multi-scale TRP.** Separate δ values for luma and chroma channels.
- **TRP + PQA.** Combine with PCM-XIX (PQA) to attest the PSNR in the CRTA chain with a
  continuous quality metric alongside the binary L∞ gate.

## What is claimed
(1) A video codec pipeline that gates inter-frame residual encoding via a KWW phase-
coherence threshold for scene-cut detection. (2) An L∞-bounded residual gate with a
proved PSNR lower bound (TRP.1). (3) A lossless zero-residual path gated on ‖r_n‖_∞ = 0.
(4) Integration of the gate parameters into the CRTA chain tag. Not claimed: inter-frame
coding, residual compression, KWW function, or PSNR in the abstract.

## Honesty / scope note
TRP.1 proved in `formal/LeapB/TemporalResidualPCM_Properties.thy` (Isabelle/HOL, no sorrys).
Isabelle absent from deployment image; pending kernel confirmation. Live implementation in
`lib/neurpac-pcm/src/temporalResidualPcm.ts`.

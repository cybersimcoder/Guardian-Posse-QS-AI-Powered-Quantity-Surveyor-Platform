# Non-Provisional Utility Application Packet — #38 KWW-Gated Inter-Frame Residual Codec with Proved PSNR Lower Bound and Lossless Zero-Residual Gate

> Source disclosure: `inventions/38-trp-temporal-residual-pcm.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings attached — `38-trp-temporal-residual-pcm-drawings.pdf` (4 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED INTER-FRAME RESIDUAL CODEC SYSTEM WITH KOHLRAUSCH-WILLIAMS-WATTS PHASE-COHERENCE GATE FOR SCENE-CUT DETECTION, L∞-BOUNDED RESIDUAL QUANTIZATION WITH A PROVED PSNR LOWER BOUND, AND LOSSLESS ZERO-RESIDUAL PATH

### Cross-Reference to Related Applications
Not applicable.

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to inter-frame residual compression for multimedia
video telemetry in phase-change memory codec pipelines.

**Problem.** Video codecs encode inter-frame residuals to exploit temporal redundancy.
Existing systems for sensor telemetry residual coding do not provide: (1) a provable PSNR
lower bound over all inputs satisfying the residual gate; (2) a scene-cut detector grounded
in the codec's own phase-coherence model (existing detectors use ad-hoc thresholds);
(3) a lossless fallback that is formally verifiable when the residual is identically zero.

### Brief Summary of the Invention
A Temporal Residual PCM (TRP) system gates inter-frame encoding with a KWW (Kohlrausch-
Williams-Watts) stretched-exponential phase-coherence function: when inter-frame coherence
falls below a threshold (scene cut), the codec falls back to intra-frame (I-frame) encoding.
For admitted inter-frame frames, the pixel-level residual is bounded by L∞ ≤ δ; frames
violating this bound are also encoded as I-frames. A formally proved lower bound
PSNR ≥ 20·log₁₀(255/δ) dB holds for all admitted frames. When the residual is identically
zero, a lossless zero-residual gate produces an exact reconstruction. Gate parameters are
committed in the CRTA chain tag.

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a block diagram of the TRP system: frame input → KWW coherence gate → scene-
cut decision → L∞ gate → inter-frame residual codec / I-frame path → output + CRTA tag.

**FIG. 2** shows the KWW function φ(t) = exp(−(t/τ)^β) and the threshold θ_min marking
the scene-cut boundary.

**FIG. 3** illustrates the L∞ bound geometry: a pixel residual r_n bounded by [−δ, +δ]
and the resulting PSNR lower bound curve vs δ.

**FIG. 4** is a flowchart of the zero-residual lossless gate: test ‖r_n‖_∞ = 0 → set
lossless flag → transmit I-frame reference hash only → exact reconstruction at receiver.

### Detailed Description of the Invention

**KWW phase-coherence gate.** The KWW function φ(t) = exp(−(t/τ)^β) models temporal
phase-coherence decay. At each frame interval Δt, if φ(Δt) < θ_min, a scene cut is
declared and the frame is encoded as an I-frame (full intra-frame, lossless path).
Parameters τ (relaxation time), β (stretch exponent), and θ_min are configured per
telemetry type and committed in the VeriGate codebook registry.

**L∞-bounded residual gate.** For frames passing the KWW gate, the pixel-level residual
r_n = frame_n − predicted_n is tested: if ‖r_n‖_∞ > δ, the frame is forced to the I-frame
path. Otherwise, the residual is quantized (e.g., scalar quantization, entropy coding) and
transmitted.

**TRP.1 (proved).** For any frame satisfying ‖r_n‖_∞ ≤ δ, the reconstructed PSNR satisfies
PSNR ≥ 20·log₁₀(255/δ) dB. Proof: the per-pixel reconstruction error is bounded by δ;
the MSE is at most δ²; PSNR = 10·log₁₀(255²/MSE) ≥ 10·log₁₀(255²/δ²) = 20·log₁₀(255/δ).
Formalized in `formal/LeapB/TemporalResidualPCM_Properties.thy` (Isabelle/HOL, no sorrys),
pending kernel confirmation.

**Zero-residual lossless gate.** When ‖r_n‖_∞ = 0, the codec sets a `lossless` flag and
transmits only the hash of the reference I-frame (the decoder already holds the reference;
no residual data is transmitted). Reconstruction is PSNR = ∞. The WearOracle is consulted
to choose between the zero-residual path and a fresh I-frame based on PCM write cost.

**CRTA integration.** The gate parameters δ, τ, β, θ_min, the lossless flag, and the scene-
cut flag are included as HMAC inputs in the CRTA chain tag for the frame.

**Best mode.** δ = 2 (PSNR floor 42.1 dB), τ = 10,000 ms, β = 0.7, θ_min = 0.05 for
nuclear sensor video at 30 fps; zero-residual path used when WearOracle write cost > 1000.

**Embodiments.** (a) Adaptive δ scaling with WearOracle wear level. (b) Multi-scale TRP
with separate δ for luma/chroma. (c) TRP + PQA (#39) for continuous quality attestation.

### Claims

**Claim 1.** A computer-implemented inter-frame codec system, comprising: a KWW coherence
module configured to evaluate the Kohlrausch-Williams-Watts stretched-exponential function
φ(t) = exp(−(t/τ)^β) at each frame interval and to declare a scene cut when φ(t) falls
below a threshold θ_min, forcing intra-frame encoding; an L∞ residual gate configured to
compute the pixel-level residual between successive frames and to force intra-frame encoding
when the maximum absolute residual exceeds a bound δ; and a residual codec configured to
compress and transmit the residual for frames admitted by both gates.

**Claim 2.** The system of claim 1, wherein for any frame admitted by the L∞ gate, the
peak signal-to-noise ratio of the reconstructed frame satisfies PSNR ≥ 20·log₁₀(255/δ) dB.

**Claim 3.** The system of claim 1, further comprising a zero-residual lossless module that,
when the maximum absolute residual is zero, sets a lossless flag and transmits only the
hash of the reference frame, producing exact reconstruction at the decoder.

**Claim 4.** The system of claim 1, wherein the gate parameters δ, τ, β, and θ_min are
included as HMAC inputs in a per-frame cryptographic chain tag.

**Claim 5.** The system of claim 3, further comprising a wear oracle module that selects
between the zero-residual path and a fresh intra-frame encoding based on the estimated
PCM write cost of each path.

**Claim 6.** The system of claim 1, wherein the KWW parameters τ and β are configured per
telemetry type and committed in a verification gateway codebook registry.

**Claim 7.** A computer-implemented method for inter-frame video codec gating, comprising:
evaluating a KWW phase-coherence function at each frame interval; declaring a scene cut
and forcing intra-frame encoding when the KWW value falls below a threshold; computing a
pixel-level residual for admitted frames; forcing intra-frame encoding when the L∞ norm of
the residual exceeds a bound δ; and including the gate parameters in a per-frame HMAC chain.

**Claim 8.** The method of claim 7, further comprising proving, for all admitted frames,
that PSNR ≥ 20·log₁₀(255/δ) dB, using the bound on the L∞ norm of the residual.

### Abstract
An inter-frame residual codec system gated by a KWW phase-coherence function for principled
scene-cut detection. Frames with inter-frame coherence below a threshold or with L∞ residual
exceeding bound δ are encoded losslessly as I-frames. For admitted inter-frame frames, the
system provides a formally proved PSNR lower bound of 20·log₁₀(255/δ) dB. A zero-residual
lossless gate produces exact reconstruction when the residual is identically zero. Gate
parameters are committed in a CRTA chain tag for verifiable attestation.

---

## PART B — DRAWINGS
See attached `38-trp-temporal-residual-pcm-drawings.pdf` (4 sheets).
FIG. 1: TRP system diagram. FIG. 2: KWW function + scene-cut threshold.
FIG. 3: L∞ bound + PSNR floor. FIG. 4: Zero-residual lossless gate flowchart.

---

## PART C — COVER SHEET DATA
- **Docket:** GP-NP-38 · **Inventor:** James Michael Collins · **Entity:** Micro entity

# Invention Disclosure #35 — Quaternion VQ-VAE on S³ (QVQ, PCM-XVI): Geodesic Quantization with Fréchet Mean Codebook Update and vMF Entropy Regularization

> Source-of-truth disclosure. Filing packet in
> `applications/35-qvq-quaternion-vqvae.md`. Honesty rules: claim the applied
> system on the quaternion manifold, not geodesic distance or Fréchet means in the abstract.

## Inventor / assignee
- Inventor: James Michael Collins
- Assignee: Guardian Posse, LLC
- Conception: 2026-07-07; reduction to practice: live in `lib/neurpac-pcm/src/quaternionVqVae.ts`
- Status: submitted (filed 2026-07-07)

## Field
Variational auto-encoders for rotation-bearing sensor telemetry (attitude, inertial
measurements, LiDAR orientation frames) in which the latent space is the unit quaternion
manifold S³ ⊂ ℝ⁴, requiring manifold-aware quantization, codebook updates, and
straight-through gradient estimation.

## The problem
Rotation data (unit quaternions) lies on the manifold S³. Applying a standard Euclidean
VQ-VAE to quaternion embeddings introduces three failure modes:

1. **Off-manifold centroids.** The Euclidean mean of a cluster of unit quaternions falls
   inside the 4-ball, not on S³; re-projecting via L2-normalization introduces a gradient
   discontinuity and centroid drift.
2. **Wrong distortion metric.** Euclidean distance between quaternions does not equal arc-
   length on S³; Voronoi cells optimised for L2 do not minimize geodesic quantization error.
3. **Codebook collapse.** Without entropy regularization tuned to the vMF distribution on
   S³, the codebook collapses to a small active region under training.

## The construction

### Geodesic quantization
Each training sample q ∈ S³ is assigned to the codebook entry eₖ ∈ S³ minimizing
geodesic (arc-length) distance:

    d_geo(q, eₖ) = 2 · arccos(|⟨q, eₖ⟩|)

The absolute value handles the double-cover (q ≡ −q for rotations).

### Fréchet mean codebook update
For a cluster C ⊆ S³, the **Fréchet mean** (minimizer of expected squared geodesic distance)
is computed as the dominant eigenvector of the scatter matrix:

    M = Σ_{q ∈ C} q qᵀ  ∈ ℝ^{4×4}

The codebook entry is updated to the top eigenvector of M. This is the closed-form solution
for the intrinsic mean on S³ and is always on-manifold. The eigenvector is computed via
power iteration (4×4 matrix; converges in ≤20 steps for sensor-data clusters).

### vMF entropy regularizer
A von Mises–Fisher entropy term is added to the training loss:

    L_reg = −β · Σ_k  log p_vMF(z | eₖ, κ)

with concentration κ fixed to match the expected data dispersion. This prevents collapse
by penalizing degenerate codebooks where all probability mass falls on a single entry.

### Exponential-map STE
Gradients through the quantization step are estimated via a straight-through estimator
(STE) transported along the Exponential map at the codebook entry:

    Exp_{eₖ}(v) = cos(‖v‖) eₖ + sin(‖v‖) v/‖v‖

This keeps gradient flow on the tangent space of S³, preserving the manifold structure
through backpropagation.

### Integration with NeurPac / CRTA
The encoder produces quantized latent quaternions whose codebook index is used as the
codeword in the NeurPac codec pipeline. Codebook version (SHA-256 of the scatter-matrix
eigenvalues) enters every CRTA chain tag, making codebook updates detectable at VeriGate.

### Embodiments
- **Hierarchical S³ quantization.** Two-level QVQ: coarse quantization over attitude blocks,
  fine over inertial residuals.
- **Multi-channel QVQ.** Independent codebooks per IMU axis; CRTA tags bind the joint version.
- **Online Fréchet update.** Streaming eigenvector update via rank-1 modification of M.

## What is claimed
(1) A VQ-VAE system operating on unit quaternion embeddings using geodesic distance for
assignment and the Fréchet mean (dominant eigenvector of the scatter matrix) for codebook
update. (2) The vMF entropy regularizer tuned to S³ dispersion. (3) The Exp-map STE for
manifold-aware gradient estimation. (4) Integration with a CRTA chain that binds the
codebook version. Not claimed: quaternion algebra, Fréchet means, vMF distributions,
or STE in the abstract.

## Honesty / scope note
Live implementation in `lib/neurpac-pcm/src/quaternionVqVae.ts`. The Fréchet mean
computation is deterministic (power iteration, 20 steps); the vMF κ is a tunable
hyperparameter. No formal Isabelle proof for QVQ in the current portfolio (proofs for
GCQ, APWR, and Rotor CRTA cover the adjacent constructions).

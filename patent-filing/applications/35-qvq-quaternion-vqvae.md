# Non-Provisional Utility Application Packet — #35 Geodesic Vector Quantization Variational Autoencoder for Rotation-Bearing Sensor Telemetry on the Unit Quaternion Manifold

> Source disclosure: `inventions/35-qvq-quaternion-vqvae.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings attached — `35-qvq-quaternion-vqvae-drawings.pdf` (3 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
GEODESIC VECTOR-QUANTIZATION VARIATIONAL AUTOENCODER FOR UNIT-QUATERNION ROTATION DATA WITH FRÉCHET-MEAN CODEBOOK UPDATE, VON MISES–FISHER ENTROPY REGULARIZATION, AND EXPONENTIAL-MAP STRAIGHT-THROUGH GRADIENT ESTIMATION

### Cross-Reference to Related Applications
Not applicable.

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to variational autoencoders for rotation-bearing
sensor telemetry (attitude, inertial measurement units, LiDAR orientation frames) in which
the latent space is the unit quaternion manifold S³ ⊂ ℝ⁴.

**Problem.** Applying a standard Euclidean VQ-VAE to unit quaternion embeddings introduces
three failure modes: (1) off-manifold centroids — the Euclidean mean of a cluster of unit
quaternions falls inside the 4-ball, requiring a normalization step that introduces a gradient
discontinuity and centroid drift; (2) wrong distortion metric — Euclidean distance between
quaternions does not equal arc-length on S³, so Voronoi cells optimized for L2 distance do
not minimize geodesic quantization error; (3) codebook collapse — entropy regularization
tuned for Euclidean spaces does not account for the von Mises–Fisher (vMF) distribution
on S³, leading to collapse of the active codebook region under training.

### Brief Summary of the Invention
A VQ-VAE system operating on unit quaternion embeddings assigns each training sample to the
nearest codebook entry by geodesic (arc-length) distance on S³, updates codebook entries
as the Fréchet mean (the dominant eigenvector of the within-cluster scatter matrix) which
is always on-manifold, regularizes the training loss with a vMF entropy term tuned to S³
dispersion, and estimates gradients through the quantization step via a straight-through
estimator transported along the Exponential map at the codebook entry. The codebook version
is committed in the CRTA chain tag for VeriGate detectability.

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a block diagram of the QVQ system: encoder → geodesic assignment → codebook
entry → Exp-map STE → decoder, with the vMF regularizer and Fréchet mean update shown.

**FIG. 2** illustrates the S³ manifold with a Voronoi partition under geodesic distance and
the Fréchet mean computation: scatter matrix M = Σ qqᵀ, top eigenvector via power iteration.

**FIG. 3** is a flowchart of the Exp-map STE: forward pass uses the codebook entry; backward
pass computes the gradient in the tangent space at the codebook entry via Exp_{eₖ} and
transports it to the input quaternion.

### Detailed Description of the Invention

**Geodesic distance and assignment.** Given an encoded quaternion q ∈ S³ and codebook
entries e₁…eₖ ∈ S³, the geodesic distance is d_geo(q, eₖ) = 2·arccos(|⟨q, eₖ⟩|). The
absolute value handles the double cover (q and −q represent the same rotation). Each input
is assigned to the nearest centroid by geodesic distance.

**Fréchet mean update.** For each cluster C, the within-cluster scatter matrix is:
M = Σ_{q ∈ C} q qᵀ ∈ ℝ^{4×4}. The codebook entry is updated to the dominant eigenvector
of M, computed by power iteration (4×4 matrix, converges in ≤20 steps). The dominant
eigenvector of the scatter matrix is the Fréchet mean on S³ — the minimizer of expected
squared geodesic distance — and lies on S³ by construction.

**vMF entropy regularizer.** The training loss includes a von Mises–Fisher entropy term:
L_reg = −β · Σ_k log p_vMF(z|eₖ, κ), where κ is a concentration parameter matched to the
expected data dispersion. This prevents collapse by penalizing degenerate codebooks.

**Exponential-map STE.** Forward pass: output the assigned codebook entry eₖ. Backward
pass: compute the gradient g in the tangent space T_{eₖ}S³ = {v ∈ ℝ⁴ : ⟨v, eₖ⟩ = 0},
and transport it to the input quaternion via the Exponential map: Exp_{eₖ}(v) =
cos(‖v‖)eₖ + sin(‖v‖)v/‖v‖. This maintains gradient flow on the manifold.

**Codebook versioning and CRTA integration.** The codebook version is SHA-256 of the
scatter-matrix eigenvalues, committed in every CRTA chain tag.

**Best mode.** K = 128 codebook entries; quaternion dimension 4; β = 0.25; κ = 10.0;
power iteration 20 steps; training corpus of 50,000 IMU frames at 100 Hz.

### Claims

**Claim 1.** A computer-implemented VQ-VAE system for rotation-bearing sensor telemetry,
comprising: an encoder that maps input rotation data to unit quaternion embeddings in S³;
a codebook of K centroid vectors each on S³; a geodesic assignment module that assigns each
embedding to the nearest centroid by arc-length distance on S³; a Fréchet mean update module
that replaces each centroid with the dominant eigenvector of the within-cluster scatter
matrix; and a training loss that includes a von Mises–Fisher entropy regularization term.

**Claim 2.** The system of claim 1, further comprising a straight-through gradient estimator
that transports gradients through the quantization step via the Exponential map at the
assigned codebook entry, maintaining gradient flow on the tangent space of S³.

**Claim 3.** The system of claim 1, wherein the Fréchet mean update is computed by power
iteration on the 4×4 scatter matrix M = Σ_{q ∈ C} q qᵀ, converging in at most twenty steps.

**Claim 4.** The system of claim 1, wherein the codebook version is a cryptographic hash of
the scatter-matrix dominant eigenvalues, embedded in a CRTA chain tag bound to each
compressed frame.

**Claim 5.** The system of claim 1, wherein the geodesic distance accounts for the double
cover of S³ by taking the absolute value of the quaternion inner product before applying
arccos.

**Claim 6.** A computer-implemented method for training a rotation-data codebook, comprising:
assigning unit quaternion embeddings to nearest codebook entries by geodesic distance;
updating each codebook entry as the dominant eigenvector of the within-cluster scatter matrix;
regularizing training with a vMF entropy term; estimating quantization gradients via the
Exponential map; and committing the codebook version hash to a per-frame attestation chain.

### Abstract
A VQ-VAE system for unit quaternion rotation data that assigns embeddings by geodesic
distance on S³, updates codebook entries as Fréchet means (dominant eigenvectors of within-
cluster scatter matrices), regularizes with a vMF entropy term, and estimates gradients
via an Exponential-map straight-through estimator. The codebook version is committed in a
CRTA chain tag for verifiable attestation of the quantization state.

---

## PART B — DRAWINGS
See attached `35-qvq-quaternion-vqvae-drawings.pdf` (3 sheets).
FIG. 1: QVQ system block diagram. FIG. 2: S³ Voronoi + Fréchet mean. FIG. 3: Exp-map STE.

---

## PART C — COVER SHEET DATA
- **Docket:** GP-NP-35 · **Inventor:** James Michael Collins · **Entity:** Micro entity

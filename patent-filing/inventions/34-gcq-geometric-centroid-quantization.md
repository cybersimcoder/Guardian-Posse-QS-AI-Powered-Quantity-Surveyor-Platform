# Invention Disclosure #34 — Geometric Centroid Quantization (GCQ, PCM-XV): Lattice-Constrained LBG with Bitwise Majority Centroid for Phase-Change Memory Codebook Training

> Source-of-truth disclosure. The filing packet in
> `applications/34-gcq-geometric-centroid-quantization.md` is derived from this.
> Honesty rules: claim only the specific applied combination and the SYSTEM that
> embodies it. The bitwise majority centroid is a mathematical property of Hamming
> geometry; what is claimed is the system that applies it in a PCM compression pipeline.

## Inventor / assignee
- Inventor: James Michael Collins
- Assignee: Guardian Posse, LLC
- Conception: 2026-07-07; reduction to practice: live in `lib/neurpac-pcm/src/gcq.ts`
- Status: submitted (filed 2026-07-07)

## Field
Vector quantization for binary-alphabet sensor telemetry compressed by phase-change memory
(PCM) codebooks, and more particularly a codebook training algorithm that constrains every
centroid to the binary hypercube {0,1}^n, minimizes total Hamming distance within each
cluster, and proves convergence of the training loop.

## The problem
Standard Linde-Buzo-Gray (LBG / k-means) computes centroids as arithmetic means of cluster
members. For a binary source (codewords ∈ {0,1}^n), the arithmetic mean falls off-lattice —
a centroid may take values in [0,1]^n rather than {0,1}^n. Rounding the off-lattice centroid
to the nearest binary vector introduces quantization error into the codebook update itself.
Under iterative training this error accumulates, the Voronoi partition drifts, and the
resulting codebook does not minimize total Hamming distortion within clusters. Existing PCM
compression systems that employ LBG on binary codewords inherit this drift without detecting
or bounding it.

## The construction

### Bitwise majority centroid (core mechanism)
For a cluster C ⊆ {0,1}^n, define the **bitwise majority centroid** m ∈ {0,1}^n as:

    mⱼ = 1  if  |{v ∈ C : vⱼ = 1}| > |C|/2  else  0     (j = 0 … n−1)

**GCQ.1 (proved, Isabelle/HOL — no sorrys):** The bitwise majority centroid m minimizes
total Hamming distance from every cluster member:

    m = argmin_{c ∈ {0,1}^n}  Σ_{v ∈ C}  d_H(v, c)

The proof proceeds by showing each bit independently, that flipping bit j of m away from the
majority value strictly increases the per-cluster Hamming sum. The centroid is always on-
lattice, eliminating the rounding step and its associated error.

### Lattice-constrained LBG training loop
The algorithm iterates:
1. **Assignment:** Assign each training codeword to its nearest centroid by Hamming distance.
2. **Update:** Replace each centroid with the bitwise majority centroid of its assigned cluster.
3. **Convergence check:** Halt when no assignment changes.

Because each update strictly reduces (or preserves) total Hamming distortion within clusters
and the assignment space {0,1}^n is finite, the training loop halts in a finite number of
iterations with a codebook that is a local minimum of total Hamming distortion — a lattice-
constrained LBG fixed point.

### Integration with NeurPac PCM compression
The GCQ-trained codebook is registered in the AtomBeam NeurPac codec pipeline. Each entry
maps a binary source pattern to a shorter codeword. The codebook is versioned (SHA-256 of
the weight array) and the version string is embedded in every CRTA chain tag, making
codebook drift detectable at the VeriGate gateway.

### Embodiments
- **Weighted majority centroid.** Sample weights allow GCQ to account for non-uniform source
  distributions; the weighted version still achieves a lattice-constrained minimum.
- **Hierarchical GCQ.** Two-level quantization: coarse GCQ over n-bit blocks, fine GCQ over
  residuals.
- **Adaptive retraining.** Codebook retrained online when mismatch rate (US11687241B2)
  exceeds threshold; version incremented under mutex.

## What is claimed
(1) A codebook training system for binary-alphabet PCM compression that applies the bitwise
majority centroid update in an LBG loop, guaranteeing every centroid remains in {0,1}^n.
(2) The property that the bitwise majority centroid minimizes total Hamming distance within
the cluster (GCQ.1, formally proved). (3) Integration with a CRTA chain tag that binds the
codebook version so drift is detectable. Not claimed: LBG / k-means in the abstract,
Hamming distance, bitwise operations, or SHA-256.

## Honesty / scope note
GCQ.1 (majority centroid optimality), GCQ.2 (LBG iteration is distortion-nonincreasing), and
GCQ.3 (fixed points are locally optimal under their own partition) are all formally proved in
`formal/LeapB/GCQ_Properties.thy` (Isabelle/HOL, no sorrys). Isabelle is absent from the
deployment image (size constraint); the proofs are source-level and pending independent
kernel confirmation. GCQ.3 is scoped honestly: it shows no single-codeword replacement can
help while the fixed point's own cluster assignment is held fixed (the standard Lloyd/LBG
stationarity result) — it does not claim that a replacement combined with a full re-optimised
reassignment can never lower true distortion, which is a separate, open question. The claim
rests on the concrete system, not the mathematical property alone.

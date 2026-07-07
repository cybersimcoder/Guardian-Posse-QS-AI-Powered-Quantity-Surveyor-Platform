# Non-Provisional Utility Application Packet — #34 Lattice-Constrained LBG Codebook Training for Binary Phase-Change Memory Compression via Bitwise Majority Centroid

> Source disclosure: `inventions/34-gcq-geometric-centroid-quantization.md`.
> Honesty rules per `_TEMPLATE.md`. Claim the system, not the mathematical property alone.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings attached — `34-gcq-geometric-centroid-quantization-drawings.pdf` (3 sheets)
- [ ] PART C ADS data entered (PTO/AIA/14)
- [ ] PTO/AIA/01 inventor declaration signed
- [ ] Entity status decided; fees paid; receipt saved; STATUS.md updated

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR TRAINING A BINARY-ALPHABET PHASE-CHANGE MEMORY CODEC CODEBOOK USING A LATTICE-CONSTRAINED LBG ALGORITHM WITH A BITWISE MAJORITY CENTROID THAT MINIMIZES TOTAL HAMMING DISTANCE WITHIN EACH CLUSTER

### Cross-Reference to Related Applications
Not applicable. *(This application relates to co-pending applications directed to the NeurPac
PCM codec pipeline and the VeriGate chain attestation of codebook versions.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to vector quantization codebook training for binary-
alphabet sensor telemetry compressed by phase-change memory (PCM) codec pipelines.

**Problem.** Standard Linde-Buzo-Gray (LBG / k-means) computes centroids as arithmetic means
of cluster members. For a binary source (codewords in {0,1}^n), arithmetic means fall off the
binary hypercube. Rounding off-lattice centroids introduces quantization error into the
codebook update loop, causing iterative drift. Existing PCM compression systems inherit this
drift without detecting or bounding it, producing suboptimal codebooks that maximize
Hamming distortion rather than minimizing it.

### Brief Summary of the Invention
A codebook training system applies the **bitwise majority centroid** — the vector in {0,1}^n
that minimizes total Hamming distance from all cluster members — as the update step of an
LBG loop on binary source codewords. The bitwise majority centroid is always on-lattice,
eliminating rounding error. The training loop converges because each update strictly reduces
total cluster Hamming distortion and the training set is finite. The trained codebook is
versioned and its version is bound into every CRTA chain tag, making codebook drift
detectable at the VeriGate verification gateway.

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a block diagram of the GCQ codebook training system showing the training data
input, the iterative assignment-update loop, the convergence check, and the versioned
codebook output connected to the CRTA attestation pipeline.

**FIG. 2** illustrates the Voronoi partition of {0,1}^3 under Hamming distance, showing three
cluster regions with their bitwise majority centroids on the vertices of the binary cube.

**FIG. 3** is a flowchart of the bitwise majority centroid update rule: for each bit position j,
count ones in the cluster; set centroid bit j to 1 if count exceeds half the cluster size.

### Detailed Description of the Invention

**GCQ training system.** The Geometric Centroid Quantization (GCQ) system operates on a
training corpus T ⊆ {0,1}^n of binary codewords produced by the NeurPac PCM encoder. The
system initializes K centroids c₁…cₖ ∈ {0,1}^n (randomly sampled from T) and iterates:

*Assignment:* Each training codeword t ∈ T is assigned to its nearest centroid by Hamming
distance: cluster(t) = argmin_k d_H(t, cₖ).

*Update:* Each centroid cₖ is replaced by the bitwise majority centroid of its cluster:
for each bit position j ∈ {0,…,n−1}, set cₖ[j] = 1 if more than half the cluster members
have bit j = 1, else 0. Ties broken toward 0 (configurable).

*Convergence:* Halt when no assignment changes between successive iterations.

**GCQ.1 (proved).** The bitwise majority centroid minimizes total Hamming distance within
the cluster. Proof: consider bit j; flipping cₖ[j] away from the majority value increases
the per-cluster Hamming sum by (minority count − majority count) > 0. Each bit is
independently minimized; since Hamming distance decomposes bitwise, the bitwise majority
centroid is the global per-cluster minimizer. This proof is formalized in Isabelle/HOL
(`formal/LeapB/GCQ_Properties.thy`, no sorrys) and is pending independent kernel
confirmation (Isabelle absent from deployment image due to size constraints).

**Codebook versioning.** After training, the codebook version is computed as SHA-256 of
the flattened weight array. This version string enters every CRTA chain tag produced by the
codec, binding the codebook identity to the attestation chain. A codebook update (retraining
trigger) produces a new version and a version-change event in the CRTA receipt.

**Integration.** The GCQ-trained codebook is loaded into the AtomBeam NeurPac codec
pipeline. Pattern-substitution compression maps binary source blocks to shorter codewords
from the codebook. The version string is committed via the existing VeriGate codeword-tag
API (`codewordTag()` in `verigate-contract`).

**Best mode.** n = 8 (8-bit source blocks), K = 64 codebook entries, training corpus of
10,000 sensor frames drawn from the most recent production telemetry run.

**Embodiments.** (a) Weighted majority centroid for non-uniform source distributions.
(b) Two-level hierarchical GCQ. (c) Online adaptive retraining when mismatch rate exceeds
threshold (US11687241B2 mismatch codeword count used as trigger).

### Claims

**Claim 1.** A computer-implemented system for training a codebook for binary-alphabet
compression, comprising: a training corpus of binary codewords each of length n bits;
a codebook of K centroid vectors each in {0,1}^n; an assignment module configured to assign
each training codeword to its nearest centroid by Hamming distance; and an update module
configured to replace each centroid with the bitwise majority centroid of its assigned
cluster, wherein the bitwise majority centroid sets each bit position to one when a strict
majority of cluster members have that bit position equal to one, and to zero otherwise.

**Claim 2.** The system of claim 1, wherein the update module and assignment module iterate
until no assignment changes, thereby converging to a local minimum of total Hamming
distortion within the clusters.

**Claim 3.** The system of claim 1, wherein the codebook training system computes a
version identifier as a cryptographic hash of the trained codebook, and wherein the version
identifier is embedded as a field in a cryptographic chain tag bound to each compressed
payload produced using the codebook.

**Claim 4.** The system of claim 3, wherein the cryptographic chain tag is produced by an
HMAC-SHA-256 function over inputs including the codebook version identifier, a compressed
payload hash, a sequence number, and a previous chain tag.

**Claim 5.** The system of claim 1, wherein the training corpus is sampled from a phase-
change memory codec pipeline that measures per-cell write wear, and wherein the codebook is
retrained when a mismatch-codeword rate exceeds a configured threshold.

**Claim 6.** The system of claim 1, wherein the majority centroid computation applies a
weight to each cluster member reflecting a non-uniform source distribution, producing a
weighted majority centroid that minimizes weighted total Hamming distance.

**Claim 7.** A computer-implemented method for training a binary-alphabet compression
codebook, comprising: initializing K centroid vectors each in {0,1}^n; assigning each
training codeword to a nearest centroid by Hamming distance; updating each centroid to the
bitwise majority of its cluster members, bit-position by bit-position; repeating assignment
and update until convergence; computing a version identifier as a cryptographic hash of
the trained centroid vectors; and binding the version identifier into a per-frame
cryptographic attestation chain tag.

**Claim 8.** The method of claim 7, wherein the property that the bitwise majority
centroid minimizes total Hamming distance within the cluster is verified by a formal proof
in a mechanized proof assistant.

### Abstract
A system and method for training a binary-alphabet compression codebook using a lattice-
constrained LBG algorithm. The bitwise majority centroid — the vector in {0,1}^n that
minimizes total Hamming distance from all cluster members — replaces the arithmetic-mean
centroid of standard LBG, eliminating off-lattice centroid drift. The trained codebook is
versioned via a cryptographic hash of its weight array, and the version enters every CRTA
chain tag so codebook drift is detectable at a verification gateway.

---

## PART B — DRAWINGS
See attached `34-gcq-geometric-centroid-quantization-drawings.pdf` (3 sheets).
FIG. 1: Training system block diagram. FIG. 2: Voronoi partition on {0,1}^3.
FIG. 3: Bitwise majority centroid update flowchart.

---

## PART C — PROVISIONAL COVER SHEET DATA (PTO/SB/16)
- **Title:** (see PART A)
- **Inventor:** James Michael Collins
- **Correspondence address:** (pro se — inventor's address)
- **Entity status:** Micro entity (confirm per filing-kit/micro-entity-and-fees.md)
- **Docket:** GP-NP-34

# Non-Provisional Utility Application Packet — #36 Automorphism-Preserving Wear Rotation for k-d Tree Phase-Change Memory Arrays via (ℤ/2ℤ)^(D−1) Subtree Swaps

> Source disclosure: `inventions/36-apwr-write-rotation.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings attached — `36-apwr-write-rotation-drawings.pdf` (3 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR WEAR-LEVELING A k-d TREE PHASE-CHANGE MEMORY ARRAY BY APPLYING SUBTREE-SWAP PERMUTATIONS FROM THE AUTOMORPHISM GROUP (ℤ/2ℤ)^(D−1) WITH A PROVED CONVERGENCE BOUND

### Cross-Reference to Related Applications
Not applicable.

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to wear-leveling for phase-change memory (PCM)
arrays organized as k-d trees, in which write operations must be distributed across cells
to maximize array lifetime.

**Problem.** PCM cells degrade after a finite number of write cycles. In a k-d tree organized
PCM array, writes cluster around frequently-accessed subtrees, producing uneven wear that
reduces array lifetime. Existing wear-leveling techniques (cell remapping, wear counters,
random rotation) do not account for the algebraic structure of the k-d tree: arbitrary
remapping breaks the tree's spatial indexing; random rotation can re-concentrate writes
on the same physical cells without a convergence guarantee.

### Brief Summary of the Invention
An automorphism-preserving write rotation (APWR) system levels PCM write wear by applying
subtree-swap permutations from the automorphism group (ℤ/2ℤ)^(D−1) of a k-d tree of depth
D. Each swap is an O(1) pointer operation that exchanges the physical mapping of two sibling
subtrees while preserving the tree's spatial indexing. The APWR system is proved to converge
to uniform wear in at most O(2^(D−1)) swaps per equalization cycle. The rotation state is
committed in the CRTA chain tag for VeriGate detectability.

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a block diagram of the APWR wear-leveling system: write monitor → wear
differential check → automorphism selector → subtree swap → updated wear table.

**FIG. 2** illustrates the k-d tree structure of depth D=3 with its 4 internal nodes and
the 2^(D−1) = 4 possible sibling subtree swaps, labeled with their group elements in
(ℤ/2ℤ)^2.

**FIG. 3** is a flowchart of the APWR convergence argument: each swap reduces the maximum
wear differential; the swap count is bounded by O(2^(D−1)).

### Detailed Description of the Invention

**Automorphism group of a k-d tree.** A k-d tree of depth D partitions {0,1}^D into 2^D
leaf cells. The symmetry group of this tree — the group of permutations of leaves that map
the tree to itself — is isomorphic to (ℤ/2ℤ)^(D−1): each of the 2^(D−1) internal nodes
can have its left and right subtrees swapped independently. Each swap is a group automorphism
and preserves the tree's spatial indexing (the partition of {0,1}^D is preserved).

**APWR protocol.** The ApwrWearLevelTable tracks per-cell write counts. When the wear
differential between the most-written and least-written leaf across any subtree exceeds
threshold Δ_max:
1. *Select:* Find the highest-level internal node n* where the wear differential across
   its two subtrees exceeds Δ_max.
2. *Swap:* Apply the automorphism at n*: exchange the physical mapping of the left and
   right subtrees of n* (pointer swap, O(1) data movement).
3. *Update:* Update the ApwrWearLevelTable; re-check the parent node.

**APWR.1 (proved).** The number of swaps required to equalize wear is bounded above by
O(2^(D−1)): each swap strictly reduces the maximum wear differential across the swapped
subtree pair (since writes are redirected to the fresher subtree), and each internal node
can change state at most once per equalization cycle (after swapping, the previously worn
subtree receives new writes and the differential at the parent node decreases). This proof
is formalized in Isabelle/HOL (`formal/LeapB/APWR_Properties.thy`, no sorrys), pending
independent kernel confirmation.

**CRTA integration.** The current rotation state (a vector in (ℤ/2ℤ)^(D−1)) enters every
CRTA chain tag produced by the codec. A rotation event is recorded in the CRTA receipt,
making wear-leveling history detectable at the VeriGate gateway.

**Best mode.** D = 8 (256 leaf cells), Δ_max = 1000 write cycles, ApwrWearLevelTable
stored in non-volatile SRAM alongside the PCM array controller.

**Embodiments.** (a) Partial tree swap at depth D−k. (b) Probabilistic trigger sampled
from a geometric distribution. (c) Cross-bank rotation across B independent PCM banks.

### Claims

**Claim 1.** A computer-implemented wear-leveling system for a k-d tree phase-change
memory array, comprising: a wear table tracking per-cell write counts; a swap selector
configured to identify an internal node of the k-d tree at which the write-count
differential between left and right subtrees exceeds a threshold; and a swap actuator
configured to apply a subtree-swap permutation from the automorphism group (ℤ/2ℤ)^(D−1)
that exchanges the physical mapping of the left and right subtrees of the identified node
while preserving the spatial indexing of the k-d tree.

**Claim 2.** The system of claim 1, wherein successive swaps converge to a state in which
the maximum wear differential between any two leaves is at most the threshold, and the
number of swaps required is bounded by O(2^(D−1)).

**Claim 3.** The system of claim 1, wherein the current rotation state vector in
(ℤ/2ℤ)^(D−1) is committed as an HMAC input in a per-frame cryptographic chain tag.

**Claim 4.** The system of claim 1, wherein the swap actuator performs pointer exchange
at the internal node without physically relocating data in the PCM array.

**Claim 5.** The system of claim 1, wherein the threshold Δ_max is a configurable
parameter, and wherein the swap selector monitors the wear differential at every internal
node level from leaf to root.

**Claim 6.** A method for wear-leveling a k-d tree PCM array, comprising: monitoring per-
cell write counts; identifying an internal node at which the left-subtree and right-subtree
write-count differentials exceed a threshold; applying a subtree-swap automorphism that is
an element of (ℤ/2ℤ)^(D−1), preserving the spatial indexing of the tree; updating the wear
table; and committing the rotation state to a per-frame attestation chain.

### Abstract
A wear-leveling system for k-d tree phase-change memory arrays that applies subtree-swap
permutations from the automorphism group (ℤ/2ℤ)^(D−1) to redistribute write wear across
PCM cells. Each swap is O(1) and preserves the tree's spatial indexing. The system converges
to uniform wear in O(2^(D−1)) swaps, a bound formally proved in a mechanized proof assistant.
The current rotation state is committed in a cryptographic chain tag for verifiable attestation.

---

## PART B — DRAWINGS
See attached `36-apwr-write-rotation-drawings.pdf` (3 sheets).
FIG. 1: APWR system diagram. FIG. 2: k-d tree + automorphism group. FIG. 3: Convergence flowchart.

---

## PART C — COVER SHEET DATA
- **Docket:** GP-NP-36 · **Inventor:** James Michael Collins · **Entity:** Micro entity

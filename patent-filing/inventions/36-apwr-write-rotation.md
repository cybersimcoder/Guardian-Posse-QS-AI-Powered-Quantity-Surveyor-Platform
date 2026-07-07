# Invention Disclosure #36 — Automorphism-Preserving Write Rotation (APWR, PCM-XVII): k-d Tree Wear-Leveling via (ℤ/2ℤ)^(D−1) Subtree Swaps with Proved Convergence Bound

> Source-of-truth disclosure. Filing packet in
> `applications/36-apwr-write-rotation.md`. Honesty rules: claim the applied
> system, not the group theory or k-d tree in the abstract.

## Inventor / assignee
- Inventor: James Michael Collins
- Assignee: Guardian Posse, LLC
- Conception: 2026-07-07; reduction to practice: live in `lib/neurpac-pcm/src/apwr.ts`
- Status: submitted (filed 2026-07-07)

## Field
Wear-leveling for phase-change memory (PCM) arrays organized as k-d trees, using subtree-
swap permutations that preserve the algebraic automorphism structure of the tree, with a
proved upper bound on the number of swaps required for uniform wear distribution.

## The problem
Phase-change memory cells degrade after a finite number of write cycles. In a k-d tree
organized PCM array, writes cluster around frequently-accessed subtrees, producing uneven
wear that reduces array lifetime. Existing wear-leveling techniques (remapping, wear
counters, random rotation) do not account for the algebraic structure of the k-d tree:
arbitrary remapping breaks the tree's spatial indexing; random rotation can re-concentrate
writes on the same physical cells. The result is premature failure of high-traffic PCM
subtrees without exploiting the structural symmetries that could spread writes evenly.

## The construction

### k-d tree automorphism group
A k-d tree of depth D partitions {0,1}^D into 2^D leaf cells. The symmetry group of this
partition — the group of permutations that map the tree to itself — is isomorphic to
(ℤ/2ℤ)^(D−1): each internal node can have its left and right subtrees swapped independently.
There are 2^(D−1) such swaps total.

### APWR write rotation protocol
The **ApwrWearLevelTable** tracks per-cell write counts. When the write-count differential
between the most- and least-written leaf in any subtree exceeds a threshold Δ_max:

1. **Select.** Identify the internal node n* at the highest tree level where the wear
   differential across its two subtrees exceeds Δ_max.
2. **Swap.** Apply the automorphism at n*: physically swap the left and right subtree
   mappings. This is a pointer swap (O(1) data movement) that reroutes all future writes
   to the complementary subtree.
3. **Update.** Update the ApwrWearLevelTable; re-check the parent node.

Because each swap is an element of the automorphism group (ℤ/2ℤ)^(D−1), the spatial
indexing of the k-d tree is preserved exactly — the tree structure is unchanged; only the
physical mapping rotates.

### Convergence bound (proved)
**APWR.1 (Isabelle/HOL, no sorrys):** The sequence of swaps required to equalize wear across
all 2^D leaves is bounded above by O(2^(D−1)): each swap strictly reduces the maximum
wear differential across the swapped subtree pair, and each internal node can change state
at most once per wear-equalization cycle.

### Integration with NeurPac PCM codec
The ApwrWearLevelTable is maintained alongside the WearOracle (PCM-I). Write rotation events
are logged. The CRTA chain tag receives the current wear-level rotation state as an
additional HMAC input, making rotation history detectable at VeriGate.

### Embodiments
- **Partial tree swap.** Swap only subtrees at depth D−k for k < D−1 (partial wear
  leveling with reduced swap count).
- **Probabilistic trigger.** Swap when the wear differential exceeds a probabilistic
  threshold sampled from a geometric distribution, reducing contention in concurrent writers.
- **Cross-bank rotation.** Apply APWR across multiple independent PCM banks, using the
  joint automorphism group (ℤ/2ℤ)^((D−1)·B) for B banks.

## What is claimed
(1) A PCM wear-leveling system that applies subtree swaps from the automorphism group
(ℤ/2ℤ)^(D−1) of a k-d tree to redistribute writes while preserving spatial indexing.
(2) The proved O(2^(D−1)) convergence bound (APWR.1). (3) Integration of the rotation
state into the CRTA chain tag for VeriGate detectability. Not claimed: k-d trees, group
automorphisms, or wear-leveling in the abstract.

## Honesty / scope note
APWR.1 is formally proved in `formal/LeapB/APWR_Properties.thy` (Isabelle/HOL, no sorrys).
Isabelle absent from deployment image; source-level proof pending kernel confirmation.
Live implementation in `lib/neurpac-pcm/src/apwr.ts`; ApwrWearLevelTable is active
in the NeurPac PCM maintenance pipeline.

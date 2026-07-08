# Non-Provisional Utility Application Packet — #54 Vetoing Codebook Evolution Candidates Whose Pattern Index Is Not Uniquely Owned by an Existing Geodesic Tile

> Source disclosure: `inventions/54-ggev-geodesic-gated-evolution-veto.md`. Honesty rules
> per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings attached — `54-ggev-geodesic-gated-evolution-veto-drawings.pdf` (2 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR CLASSIFYING A STORAGE LOCATION'S OWNERSHIP AMONG A SET
OF GEOMETRICALLY-PARTITIONED STORAGE TILES AND GATING A PROPOSED MODIFICATION TO THAT LOCATION
BASED ON THE CLASSIFICATION

### Cross-Reference to Related Applications
Not applicable. *(This application relates to co-pending applications directed to the base
wear-driven modification proposal process and the geometric tile-partitioning scheme this
construction composes.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to write admission control for a storage medium whose
address space is independently partitioned by a geometric proximity criterion into a set of
storage tiles, where a proposed modification to a single storage location is generated without
reference to that partitioning.

**Problem.** When a storage medium's address space is partitioned by a geometric proximity
criterion into a plurality of storage tiles, each tile associated with an independently-assembled
subset of the address space's indices with no guarantee that the subsets are disjoint or that every
index belongs to at least one subset, and a separate process proposes a modification to a single
storage location identified only by its index, the proposed modification carries no indication of
whether that index belongs to zero of the storage tiles, exactly one storage tile, or two or more
storage tiles. Committing a modification to an index belonging to zero tiles escapes the
partitioning scheme entirely; committing a modification to an index belonging to two or more tiles
corrupts every tile whose subset includes that index with a single write.

### Brief Summary of the Invention
For a proposed modification identifying a storage location by its index, the index is classified,
against a set of storage tiles each associated with an index subset, into one of three classes: an
unowned class when the index belongs to none of the tiles' subsets, a singly-owned class when the
index belongs to exactly one tile's subset, and a multiply-owned class when the index belongs to
two or more tiles' subsets. The proposed modification is admitted only when the classification is
the singly-owned class; it is rejected when the classification is the unowned class or the
multiply-owned class. A plurality of proposed modifications may be classified and partitioned into
an admitted subset and a rejected subset in a single operation. Three properties are established:
the classification is total and mutually exclusive across the three classes, an unowned or
multiply-owned classification is never admitted, and a singly-owned classification is always
admitted.

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a block diagram showing a proposed modification's storage-location index and a set of
storage tiles' index subsets feeding a classification module producing one of three ownership
classes, the class then feeding a gating module producing an admit-or-reject determination.

**FIG. 2** is a flow diagram showing batch processing of a plurality of proposed modifications into
an admitted subset and a rejected subset, with each rejected entry annotated with the identifiers
of any storage tiles found to own its index.

### Detailed Description of the Invention

**Ownership classification.** For a storage-location index `i` and a set of storage tiles, each
associated with an index subset, let `n` be the count of tiles whose index subset contains `i`:

    class(i) = unowned          if n = 0
    class(i) = singly-owned     if n = 1
    class(i) = multiply-owned   if n >= 2

**GGEV.1 (proved, classification exhaustiveness).** For any index and any configuration of storage
tiles, the classification produced is exactly one of the unowned class, the singly-owned class, or
the multiply-owned class. Formalized in
`formal/LeapB/GeodesicGatedEvolutionVeto_Properties.thy` (Isabelle/HOL, no sorrys).

**Modification gating.** For a proposed modification identifying a storage-location index whose
classification has been determined:

    gate(class) = admit   if class = singly-owned
    gate(class) = reject  otherwise

**GGEV.2 (proved, unsafe-ownership rejection).** A proposed modification whose storage-location
index classifies as unowned or as multiply-owned is never admitted, for any configuration of
storage tiles.

**GGEV.3 (proved, singly-owned admission).** A proposed modification whose storage-location index
classifies as singly-owned is always admitted.

**Batch processing.** A plurality of proposed modifications is processed by classifying and gating
each modification's storage-location index independently and partitioning the plurality into an
admitted subset, containing every modification whose index classified as singly-owned, and a
rejected subset, containing every remaining modification, each annotated with the identifiers of
any storage tiles found to own its index.

**Best mode.** The rejected subset's annotations name every storage tile that was found to own a
rejected modification's index, distinguishing an unowned rejection (naming no tiles) from a
multiply-owned rejection (naming two or more tiles) for downstream audit or repair.

**Embodiments.** (a) Applying the classification and gating to a full plurality of proposed
modifications prior to committing any of them, rather than after generation of each individual
proposal. (b) Combining the admitted subset produced by this gating with an admitted subset
produced by an independent gating criterion, such as a wear-based criterion, by intersection, to
enforce both criteria simultaneously. (c) Surfacing a rejected modification's tile annotations to a
tile-repair workflow.

### Claims

**Claim 1.** A computer-implemented method for gating a proposed modification to a storage medium,
comprising: classifying a storage-location index associated with the proposed modification, against
a set of storage tiles each associated with a respective index subset of the storage medium's
address space, into one of an unowned classification, a singly-owned classification, or a
multiply-owned classification, based on a count of storage tiles whose respective index subset
contains the storage-location index; and admitting the proposed modification when the
classification is the singly-owned classification, and rejecting the proposed modification when the
classification is the unowned classification or the multiply-owned classification.

**Claim 2.** The method of claim 1, wherein rejecting the proposed modification comprises
recording an identifier of each storage tile whose respective index subset contains the
storage-location index.

**Claim 3.** The method of claim 1, further comprising: classifying and gating a plurality of
proposed modifications, and partitioning the plurality into an admitted subset comprising every
proposed modification classified as singly-owned and a rejected subset comprising every remaining
proposed modification.

**Claim 4.** The method of claim 1, wherein the storage-location index is classified as the unowned
classification when no storage tile's index subset contains the storage-location index.

**Claim 5.** The method of claim 1, wherein the storage-location index is classified as the
multiply-owned classification when two or more storage tiles' index subsets contain the
storage-location index.

**Claim 6.** A system comprising one or more processors and memory storing instructions that, when
executed, cause the system to perform the method of claim 1.

**Claim 7.** The method of claim 3, further comprising: admitting a proposed modification from the
admitted subset for commitment to the storage medium only if the proposed modification also
satisfies an independent, wear-based admission criterion.

### Abstract
A storage-location index associated with a proposed modification to a storage medium is classified,
against a set of geometrically-partitioned storage tiles each associated with an index subset, into
an unowned, singly-owned, or multiply-owned classification, based on how many of the storage tiles'
index subsets contain the index. The proposed modification is admitted only when the classification
is singly-owned; it is rejected, with the identifiers of any owning storage tiles recorded, when the
classification is unowned or multiply-owned — closing a gap in which a proposed modification could
silently escape a geometric partitioning scheme or corrupt multiple storage tiles with a single
write.

---

## PART B — DRAWINGS
See attached `54-ggev-geodesic-gated-evolution-veto-drawings.pdf` (2 sheets).
FIG. 1: ownership classification and gating block diagram. FIG. 2: batch processing flow diagram.

---

## PART C — COVER SHEET DATA
- **Docket:** GP-NP-54 · **Inventor:** James Michael Collins · **Entity:** Micro entity

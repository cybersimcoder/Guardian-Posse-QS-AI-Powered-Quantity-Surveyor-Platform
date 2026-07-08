# Non-Provisional Utility Application Packet — #52 Classifying Geodesically-Partitioned Storage Tiles Against an Index-Based Port Split to Gate Ambiguous Routed Accesses

> Source disclosure: `inventions/52-gpbta-geodesic-port-bound-tile-attestation.md`. Honesty rules
> per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings attached — `52-gpbta-geodesic-port-bound-tile-attestation-drawings.pdf` (2 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR CLASSIFYING GEOMETRICALLY-PARTITIONED STORAGE TILES AGAINST AN INDEX-BASED ACCESS-PORT SPLIT AND GATING ROUTED ACCESSES TO AMBIGUOUSLY-CLASSIFIED TILES

### Cross-Reference to Related Applications
Not applicable. *(This application relates to co-pending applications directed to the base
index-based dual-port access classifier and the geometric tile-routing scheme this construction
composes.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to access control for a storage medium whose address
space is independently partitioned in two ways: by a contiguous index-range split into two
logical access ports, and by a geometric proximity criterion into a set of storage tiles used for
locality-based routing.

**Problem.** When a storage medium's address space is partitioned by an index-range split into
two logical access ports for the purpose of authenticating a caller's declared access mode, and
that same address space is separately partitioned, by an unrelated geometric proximity criterion,
into storage tiles used to route an access request to a physical or logical storage unit, a given
tile's constituent indices are not guaranteed to fall entirely within one port's index range.
A tile whose indices span both port ranges provides no assurance, when selected as the routing
target for an access, that performing the access is confined to the access's declared port,
because the geometric partitioning scheme has no awareness of the index-range split.

### Brief Summary of the Invention
Each storage tile's constituent index subset is classified against the port-defining index-range
split into one of three classes: entirely within the first port's range, entirely within the
second port's range, or spanning both ranges. A routed access, identified by the tile it was
routed to and a declared access mode corresponding to one of the two ports, is denied when the
routed tile's classification spans both ranges, and is also denied when the tile's classification
falls entirely within the range of the port not corresponding to the declared mode; the access is
permitted only when the tile's classification falls entirely within the range of the port
corresponding to the declared mode. Three properties are established: the classification always
faithfully reflects the underlying index membership of the tile, a tile whose classification spans
both ranges is never permitted for any declared mode, and a tile whose classification matches the
declared mode's port is always permitted.

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a block diagram showing a storage tile's index subset and an index-range split
threshold feeding a classification module producing one of three tile classes, the class then
feeding a gating module together with a declared access mode to produce an allow or deny
determination.

**FIG. 2** is a decision-flow diagram showing the gating module's determination path: deny for a
spanning classification regardless of declared mode, deny for a mismatched single-range
classification, and allow for a matching single-range classification.

### Detailed Description of the Invention

**Tile classification.** For a storage tile having an index subset `S` and an index-range split
threshold `t` partitioning the address space into a first range (indices less than `t`) and a
second range (indices at or above `t`):

    class(S, t) = first-range   if every index in S is less than t (including S empty)
    class(S, t) = second-range  if every index in S is at or above t
    class(S, t) = spanning      otherwise

**GPBTA.1 (proved, classification soundness).** The classification produced for any index subset
and split threshold faithfully reflects the subset's actual index membership relative to the
threshold: a first-range classification implies every constituent index is below the threshold (or
the subset is empty), a second-range classification implies every constituent index is at or
above the threshold, and a spanning classification implies the subset contains at least one index
below the threshold and at least one index at or above it. Formalized in
`formal/LeapB/GeodesicPortBoundTileAttestation_Properties.thy` (Isabelle/HOL, no sorrys).

**Route gating.** For a routed access identifying a tile and a declared access mode corresponding
to one of the two logical ports:

    gate(class, mode) = deny   if class = spanning
    gate(class, mode) = allow  if class matches the port corresponding to mode
    gate(class, mode) = deny   otherwise

**GPBTA.2 (proved, spanning-classification denial).** For any declared access mode, a tile
classified as spanning is always denied by the gating rule.

**GPBTA.3 (proved, matching-classification permission).** A tile classified as first-range under
a declared mode corresponding to the first port, or classified as second-range under a declared
mode corresponding to the second port, is always allowed by the gating rule.

**Best mode.** The index-range split threshold is computed identically to the threshold already
used by the address space's independent dual-port classifier, so that tile classification and
per-index port classification remain consistent with one another.

**Embodiments.** (a) Pre-filtering a routing candidate set to exclude spanning-classified tiles
before a route is selected, rather than gating after route selection. (b) Recording a
denial reason identifying the offending tile and the split threshold for audit purposes.
(c) Extension of the two-class-plus-spanning scheme to more than two logical ports by classifying
against multiple thresholds.

### Claims

**Claim 1.** A computer-implemented method for gating access to a storage medium, comprising:
classifying an index subset associated with a storage tile against an index-range split threshold
that separates a first port's index range from a second port's index range, the classifying
producing one of a first-range classification, a second-range classification, or a spanning
classification depending on whether the index subset's constituent indices fall entirely below
the threshold, entirely at or above the threshold, or include indices on both sides of the
threshold, respectively; and denying a routed access to the storage tile, for a declared access
mode corresponding to either the first port or the second port, when the classification is the
spanning classification.

**Claim 2.** The method of claim 1, further comprising: permitting the routed access when the
classification matches the port corresponding to the declared access mode, and denying the routed
access when the classification does not match the port corresponding to the declared access mode
and is not the spanning classification.

**Claim 3.** The method of claim 1, wherein the index-range split threshold is computed
identically to a threshold used by an access classifier that separately gates individual index
accesses against the first port and the second port.

**Claim 4.** The method of claim 1, wherein an index subset containing no indices is classified as
the first-range classification.

**Claim 5.** A system comprising one or more processors and memory storing instructions that, when
executed, cause the system to perform the method of claim 1.

**Claim 6.** The method of claim 1, further comprising: recording, responsive to a denial, a
denial reason identifying the storage tile and the index-range split threshold.

### Abstract
An index subset associated with a geometrically-defined storage tile is classified against an
index-range split threshold that separates two logical access ports, producing a first-range,
second-range, or spanning classification depending on which side or sides of the threshold the
subset's indices fall on. A routed access to the tile is denied whenever the classification spans
both ranges, denied when the classification does not match the declared access mode's
corresponding port, and permitted only when the classification matches that port — closing a gap
in which a geometrically-routed tile could silently span both access ports without any indication
to the caller.

---

## PART B — DRAWINGS
See attached `52-gpbta-geodesic-port-bound-tile-attestation-drawings.pdf` (2 sheets).
FIG. 1: tile classification and gating block diagram. FIG. 2: gate decision-flow diagram.

---

## PART C — COVER SHEET DATA
- **Docket:** GP-NP-52 · **Inventor:** James Michael Collins · **Entity:** Micro entity

# Invention Disclosure #52 — Geodesic Port-Bound Tile Attestation (GPBTA, PCM-XXIX): Classifying Geodesically-Partitioned Storage Tiles Against an Existing Index-Based Port Split to Gate Ambiguous Routed Accesses

> Source-of-truth disclosure. Filing packet in `applications/52-gpbta-geodesic-port-bound-tile-attestation.md`.
> Honesty rules: claim the specific tile-vs-port classification and the mixed-tile veto rule, not
> geodesic tile routing or dual-port isolation in the abstract.

## Inventor / assignee
- Inventor: James Michael Collins
- Assignee: Guardian Posse, LLC
- Conception: 2026-07-08; reduction to practice: live in
  `lib/neurpac-pcm/src/geodesicPortBoundTileAttestation.ts`
- Status: preparing (not yet filed)

## Field
PCM (phase-change-memory) codebook access authentication: composing an existing index-based
dual-port classifier with an existing geodesic (quaternion-proximity) tile partitioning scheme.

## The problem — tile membership is blind to the port split
Two PCM innovations in this portfolio already exist and never talk to each other:
- **PCM-III DualPortIsolation** partitions the flat codebook array into two contiguous index
  ranges — Port A (decode, indices below a split threshold) and Port B (encode, indices at or
  above it) — and flags a per-access mismatch against a caller's declared mode.
- **PCM-VIII GeodesicTileNetwork** partitions the same codebook into tiles by geodesic
  (quaternion) proximity on a humanoid kinematic chain, with each tile owning an arbitrary
  subset of codebook indices assigned purely by geometric proximity, with no reference
  whatsoever to the port-split threshold.

Because a tile's index subset is built from geometric proximity alone, nothing prevents that
subset from straddling the port-split boundary — a tile can legitimately own indices from both
Port A and Port B. When such a tile is returned as the routing result for an access, the caller
has no way to know, from the route result alone, whether performing the access on that tile stays
within a single port: the dual-port checker was designed to gate one flat index, not a tile whose
membership spans both ranges, so routing through such a tile silently bypasses port isolation.

## The construction
### Tile classification against the existing split
    classify(tile, codebookSize) =
      pure-A  if every index in the tile's subset is below the split
      pure-B  if every index in the tile's subset is at or above the split
      mixed   otherwise
      (empty subset classifies as pure-A by convention)

### Route gating
A routed access, given its resolved tile and the caller's declared mode, is vetoed if the tile
classifies as mixed, or if the tile's pure classification does not match the port expected for
that mode; otherwise the access is allowed. This is a pure read-only composition layer: GPBTA
modifies neither DualPortIsolation's counting logic nor GeodesicTileNetwork's routing algorithm —
the same non-invasive-composition pattern as WRCG (#44) and PKPI (#48).

### Formal properties (proved, Isabelle/HOL, no sorrys)
**GPBTA.1 (classification soundness):** a tile's classification always correctly reflects the
port membership of its own index subset — pure-A implies every index is below the split (or the
subset is empty), pure-B implies every index is at or above the split, and mixed implies the
subset contains at least one index from each range.

**GPBTA.2 (mixed-tile veto soundness):** a route to a mixed tile is never allowed, for any
declared mode — an ambiguous tile can never satisfy the single-port guarantee the gate exists to
provide.

**GPBTA.3 (non-interference on matching pure tiles):** a route to a pure-A tile under decode mode,
or a pure-B tile under encode mode, is always allowed — the gate never second-guesses a tile
whose entire index subset already agrees with the declared mode.

## Embodiments
- **Route pre-filtering.** A caller can classify every configured tile once at network-build time
  and reject mixed tiles from the routing candidate set entirely, rather than gating post-route.
- **Audit trail.** The gate's veto reason string names the offending tile and the split index,
  suitable for inclusion in an access-denial audit log.
- **Extension to N-way splits.** The same classification generalizes to more than two port ranges
  by classifying against multiple thresholds, though this disclosure claims the two-port
  (read/write) construction as reduced to practice.

## What is claimed
(1) A classification of a geometrically-partitioned storage tile's index subset against an
independently defined index-range port split, into a pure-first-port, pure-second-port, or mixed
class. (2) A gating rule that vetoes a routed access to a mixed-classified tile for any declared
access mode, and vetoes a pure-classified tile whose port does not match the declared mode.
(3) GPBTA.1/2/3 formal properties (proved). Not claimed: geodesic tile routing itself, or
index-based dual-port isolation in the abstract — only this specific tile-classification-and-gate
composition of PCM-III and PCM-VIII.

## Honesty / scope note
GPBTA.1/2/3 proved in `formal/LeapB/GeodesicPortBoundTileAttestation_Properties.thy`
(Isabelle/HOL, no sorrys). Isabelle absent from the deployment image; source-audited via
`proofs:check` (see `formal-proofs-honesty-gate` convention), pending kernel confirmation. Live
in `lib/neurpac-pcm/src/geodesicPortBoundTileAttestation.ts`. This composes two existing
primitives; it does not claim new hardware access, on-target execution, or RTOS certification.
The port split and tile geometry are exactly `DualPortIsolation` and `GeodesicTileNetwork`'s own,
unmodified. This module is browser-safe (no node:crypto — it performs no cryptographic operation
itself).

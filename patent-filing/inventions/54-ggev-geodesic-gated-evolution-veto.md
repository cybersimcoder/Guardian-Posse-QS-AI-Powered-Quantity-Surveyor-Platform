# Invention Disclosure #54 — Geodesic-Gated Evolution Veto (GGEV, PCM-XXXI): Vetoing Codebook Evolution Candidates Whose Pattern Index Is Not Uniquely Owned by an Existing Geodesic Tile

> Source-of-truth disclosure. Filing packet in `applications/54-ggev-geodesic-gated-evolution-veto.md`.
> Honesty rules: claim the specific tile-ownership classification and veto rule for evolution
> candidates, not codebook evolution or geodesic tile partitioning in the abstract.

## Inventor / assignee
- Inventor: James Michael Collins
- Assignee: Guardian Posse, LLC
- Conception: 2026-07-08; reduction to practice: live in
  `lib/neurpac-pcm/src/geodesicGatedEvolutionVeto.ts`
- Status: preparing (not yet filed)

## Field
PCM (phase-change-memory) codebook maintenance: composing an existing wear-driven evolution
proposer with an existing geodesic tile-partitioning scheme.

## The problem — evolution is blind to tile ownership
Two PCM innovations in this portfolio already exist and never talk to each other:
- **PCM-V EvolutionEngine** proposes `EvolutionCandidate`s — replacement patterns for a codebook
  entry — keyed only by a flat `patternIndex`, and commits them to the card (directly, or through
  the wear-only filter of PCM-IX `WearGatedEvolution`) with no awareness of tile membership.
- **PCM-VIII GeodesicTileNetwork** partitions the same codebook into `JointTile`s, each an
  arbitrary, caller-assembled `codebookSubsetIndices` array, with no uniqueness check across tiles.

Because tile index subsets are assembled independently per tile with no cross-tile uniqueness
guarantee, a given `patternIndex` can end up owned by zero tiles (an "orphan" index the geodesic
scheme never assigned to any joint) or by two or more tiles at once (an "ambiguous" index two
joints both claim). Evolving an orphan index silently escapes the geodesic partitioning scheme; the
evolution engine has no way of knowing, and nothing today prevents it. Evolving an ambiguous index
corrupts every tile that claims it with a single write, since all claiming tiles' index subsets
still point at the same now-changed pattern. Neither failure is detectable from the evolution
result alone.

## The construction
### Ownership classification against the existing tile set
    classify(patternIndex, tiles) =
      orphan        if zero tiles' index subsets contain patternIndex
      owned-single  if exactly one tile's index subset contains patternIndex
      owned-multi   if two or more tiles' index subsets contain patternIndex

### Evolution gate
A pending evolution candidate, identified by its `patternIndex`, is admitted only if its
classification is owned-single; it is vetoed if orphan or owned-multi, with the veto reason naming
the owning tile(s) (if any) so a caller can repair the tile assignment before retrying. A batch
form partitions a full pending-candidate list into admitted and rejected sets, mirroring
`WearGatedEvolution.gate()`'s shape so GGEV can be composed alongside the existing wear dimension
rather than in place of it. This is a pure read-only composition layer: GGEV modifies neither
`EvolutionEngine`'s candidate generation nor `GeodesicTileNetwork`'s tile storage — the same
non-invasive-composition pattern as WRCG (#44), PKPI (#48), and GPBTA (#52).

### Formal properties (proved, Isabelle/HOL, no sorrys)
**GGEV.1 (classification exhaustiveness):** every pattern index classifies as exactly one of
orphan, owned-single, or owned-multi for any tile-index configuration — counting owning tiles is a
total function and the three cases exhaustively and exclusively partition every possible count.

**GGEV.2 (unsafe-ownership veto soundness):** a candidate classified orphan or owned-multi is never
admitted — an index the geodesic scheme cannot uniquely attribute to one tile can never satisfy the
single-owner guarantee the gate exists to provide.

**GGEV.3 (non-interference on unambiguous ownership):** a candidate classified owned-single is
always admitted — the gate never second-guesses a pattern index the tile set already attributes to
exactly one joint.

## Embodiments
- **Pre-commit filtering.** A caller can gate a full batch of pending candidates before invoking
  the evolution engine's commit path, rather than after.
- **Tile-repair audit trail.** A veto's reason string names the offending pattern index and every
  owning tile ID, suitable for surfacing a tile-assignment repair workflow.
- **Composition with wear gating.** GGEV's admitted set can be intersected with
  `WearGatedEvolution.gate()`'s admitted set to enforce both the wear dimension and the geodesic
  ownership dimension simultaneously.

## What is claimed
(1) A classification of a codebook pattern index against a set of geometrically-partitioned storage
tiles' index subsets, into an unowned class, a single-owner class, or a multiple-owner class,
based on a count of tiles whose subset contains the index. (2) A gating rule that vetoes an
evolution candidate for a pattern index classified unowned or multiple-owner, and admits an
evolution candidate for a pattern index classified single-owner. (3) A batch form partitioning a
candidate list into admitted and rejected sets. (4) GGEV.1/2/3 formal properties (proved). Not
claimed: codebook evolution itself, or geodesic tile partitioning in the abstract — only this
specific ownership-classification-and-gate composition of PCM-V and PCM-VIII.

## Honesty / scope note
GGEV.1/2/3 proved in `formal/LeapB/GeodesicGatedEvolutionVeto_Properties.thy` (Isabelle/HOL, no
sorrys). Isabelle absent from the deployment image; source-audited via `proofs:check` (see
`formal-proofs-honesty-gate` convention), pending kernel confirmation. Live in
`lib/neurpac-pcm/src/geodesicGatedEvolutionVeto.ts`. This composes two existing primitives; it does
not claim new hardware access, on-target execution, or RTOS certification, and it does not itself
repair an orphan or ambiguous tile assignment — it only detects and vetoes the unsafe cases so a
caller can. The tile geometry is exactly `GeodesicTileNetwork`'s own, unmodified. This module is
browser-safe (no node:crypto — it performs no cryptographic operation itself).

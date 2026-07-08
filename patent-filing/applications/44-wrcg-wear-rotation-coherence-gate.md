# Non-Provisional Utility Application Packet — #44 Coherence Gate for Cross-Checking Wear-Leveling Rotation Against Physical Wear Classification

> Source disclosure: `inventions/44-wrcg-wear-rotation-coherence-gate.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings attached — `44-wrcg-wear-rotation-coherence-gate-drawings.pdf` (2 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR GATING A WRITE-COUNT-DRIVEN CODEBOOK SWAP SCHEDULE AGAINST AN INDEPENDENTLY COMPUTED PHYSICAL WEAR CLASSIFICATION

### Cross-Reference to Related Applications
Not applicable. *(This application relates to co-pending applications for the wear-leveling
swap scheduler and the physical wear classifier it gates; claims the specific coherence gate
described herein.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to coordination between two independently operating
subsystems of a phase-change-memory (PCM) codebook maintenance pipeline: a write-count-driven
wear-leveling swap scheduler and a physical-wear cell classifier.

**Problem.** A wear-leveling scheduler that reorganizes codebook content between structurally
paired storage slots to relieve a logical write-count imbalance has no visibility into which of
the two slots in a given swap is a physically degraded cell, as separately determined by an
independent physical wear classifier reading the storage medium's own resistance-drift
telemetry. Without cross-checking, the scheduler can direct additional write pressure onto a
slot already past its safe physical wear threshold, compounding stress on a cell that should be
receiving less traffic, not more — a coordination gap between two otherwise sound subsystems.

### Brief Summary of the Invention
A coherence gate accepts a scheduled swap between two storage slots, together with a
designation of which slot carries the heavier write mass and a set of slots the physical wear
classifier has flagged as over threshold. The gate approves the swap unless the heavier slot
is in the over-threshold set, in which case it defers the swap without mutating any
scheduler state, allowing the same swap to be re-evaluated once the flag clears. Two formal
properties are proved: veto soundness (no swap with an over-threshold heavier slot is ever
approved) and non-interference (a swap with no over-threshold slot passes through unchanged).

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a block diagram: swap-schedule input (pair + heavier-slot designation) and
wear-classifier input (over-threshold slot set) → coherence gate → ALLOW / VETO decision.

**FIG. 2** is a decision table / state diagram over the four possible combinations of
(heavier slot over-threshold?, lighter slot over-threshold?) and the resulting ALLOW/VETO
outcome, together with the deferred-swap retry path.

### Detailed Description of the Invention

**Inputs.** For each scheduled swap pair `{a, b}`: a `heavier` designation (`a` or `b`)
supplied directly by the scheduler's own per-swap accounting (no independent recomputation);
and `wornSet`, the set of slot indices the physical wear classifier has flagged over threshold
at decision time.

**Gate rule.**

    gate({a,b}) = VETO   if heavier-slot ∈ wornSet
    gate({a,b}) = ALLOW  otherwise

**Non-invasive composition.** The gate consumes the scheduler's and classifier's outputs
without modifying either. Only `ALLOW`ed swaps are applied to the underlying storage array;
`VETO`ed swaps are held for re-evaluation once the classifier's flag set changes.

**WRCG.1 (proved, veto soundness).** If the heavier slot of a pair is in `wornSet`, the gate's
decision is `VETO`. Formalized in
`formal/LeapB/WearRotationCoherenceGate_Properties.thy` (Isabelle/HOL, no sorrys).

**WRCG.2 (proved, non-interference).** If neither slot of a pair is in `wornSet`, the gate's
decision is `ALLOW` — the gate makes no decision beyond the worn-heavier check, so it never
overrides the scheduler on swaps that carry no physical-wear risk.

**WRCG.3 (proved, deferral not loss).** The gate performs no mutation of scheduler state on a
veto; re-gating the same pair against an updated `wornSet` in which the heavier slot is no
longer flagged yields `ALLOW`.

**Best mode.** `wornSet` sourced from a per-epoch physical wear classification run
(`normalizedWear > θ_high`); `heavier` sourced directly from the scheduler's own per-epoch
subtree write-count comparison, avoiding a redundant recomputation that could drift from the
scheduler's own accounting.

**Embodiments.** (a) Symmetric handling when both slots of a pair are worn (veto regardless of
which side is nominally heavier). (b) Epoch-carryover retry of a vetoed pair once a fresh
`wornSet` is available. (c) Multiple concurrently gated swap schedules sharing one `wornSet`
snapshot.

### Claims

**Claim 1.** A computer-implemented coherence gate system, comprising: an input module
configured to receive a scheduled swap pair comprising two storage slot identifiers and a
designation of which of the two slots carries a heavier write mass, and a set of slot
identifiers independently classified as exceeding a physical wear threshold; and a decision
module configured to output a veto decision for the swap pair when the designated heavier slot
is a member of the set of over-threshold slot identifiers, and an allow decision otherwise.

**Claim 2.** The system of claim 1, wherein the decision module produces no state mutation of
any component that generated the swap pair or the over-threshold set when it outputs a veto
decision.

**Claim 3.** The system of claim 1, wherein an allow decision is produced whenever neither
slot identifier of the swap pair is a member of the over-threshold set, independent of any
other property of the swap pair.

**Claim 4.** The system of claim 2, wherein a previously vetoed swap pair is re-submitted to
the decision module together with an updated over-threshold set, and the decision module
outputs an allow decision when the designated heavier slot is no longer a member of the
updated set.

**Claim 5.** A method for gating a codebook wear-leveling swap schedule, comprising:
receiving, for each of a plurality of scheduled swap pairs, an identification of which slot of
the pair carries a heavier write mass; receiving a set of slot identifiers classified as
exceeding a physical wear threshold by a classifier independent of the swap scheduler; vetoing
a swap pair when its designated heavier slot is a member of the set; allowing a swap pair
otherwise; and applying only the allowed swap pairs to an underlying storage array.

**Claim 6.** The method of claim 5, wherein a vetoed swap pair's underlying write-count
imbalance is preserved for re-evaluation in a subsequent gating cycle.

### Abstract
A coherence gate that cross-checks a write-count-driven codebook swap schedule against an
independently computed physical wear classification. For each scheduled swap between two
storage slots, the gate vetoes the swap when the slot designated as carrying the heavier write
mass is independently classified as exceeding a physical wear threshold, and allows the swap
otherwise, without mutating the state of either the scheduler or the classifier. Two formal
properties — veto soundness and non-interference on the safe subset — are proved in a
mechanized proof assistant.

---

## PART B — DRAWINGS
See attached `44-wrcg-wear-rotation-coherence-gate-drawings.pdf` (2 sheets).
FIG. 1: coherence gate block diagram. FIG. 2: decision table + deferred-retry path.

---

## PART C — COVER SHEET DATA
- **Docket:** GP-NP-44 · **Inventor:** James Michael Collins · **Entity:** Micro entity

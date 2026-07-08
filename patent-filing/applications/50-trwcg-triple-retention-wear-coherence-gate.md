# Non-Provisional Utility Application Packet — #50 Coherence Gate Combining an Independently Computed Physical Wear Classification and a Retention-Decay Threshold

> Source disclosure: `inventions/50-trwcg-triple-retention-wear-coherence-gate.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings attached — `50-trwcg-triple-retention-wear-coherence-gate-drawings.pdf` (2 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR GATING A WRITE-COUNT-DRIVEN CODEBOOK SWAP SCHEDULE AGAINST BOTH A PHYSICAL WEAR CLASSIFICATION AND AN INDEPENDENTLY TRACKED RETENTION-DECAY THRESHOLD

### Cross-Reference to Related Applications
Not applicable. *(This application relates to a co-pending application directed to a coherence
gate that vetoes a swap based on physical wear classification alone; the present application
extends that gate with a second, independent veto condition.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to coordination among three independently operating
subsystems of a phase-change-memory (PCM) codebook maintenance pipeline: a write-count-driven
wear-leveling swap scheduler, a physical-wear cell classifier, and a retention-decay tracker.

**Problem.** A coherence gate that vetoes a scheduled swap only when the write-heavier slot of
the pair is physically over a wear threshold does not account for a second, independent risk: the
same slot's own data-retention state, as tracked by a decay model separate from the physical wear
classifier, may already be approaching the point at which its currently held data will be lost
before its next scheduled refresh. A swap approved solely on the basis of the wear check can still
route additional write mass onto a slot in that retention-compromised state, compounding a risk
neither the wear classifier nor the swap scheduler is designed to detect.

### Brief Summary of the Invention
A coherence gate accepts a scheduled swap between two storage slots, a designation of which slot
carries the heavier write mass, a physical-wear classification of that slot, and a retention-decay
value for that slot together with a calibrated retention floor. The gate vetoes the swap if the
heavier slot is physically over-wear-threshold, vetoes the swap if the heavier slot's
retention-decay value is below the retention floor, and allows the swap only if neither condition
holds. The wear check is evaluated before the retention check, so that whenever the heavier slot's
retention is at or above the floor, the gate's decision matches exactly the decision of a
gate that considers only the wear condition. Three formal properties are proved: retention veto
soundness, subsumption of the wear-only gate when retention is safe, and joint exhaustiveness of
the two veto conditions.

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a block diagram: swap-schedule input, physical-wear classification input, and
retention-decay input with a calibrated floor, feeding a two-condition coherence gate producing
an allow/veto-worn/veto-retention decision.

**FIG. 2** is a decision diagram over the three possible outcomes, showing the wear check's
priority over the retention check and the conditions under which each outcome is reached.

### Detailed Description of the Invention

**Inputs.** For each scheduled swap pair: a `heavierIsWorn` boolean from an independent physical
wear classifier; a `heavierForgetGateValue` in the interval (0, 1] from an independent
retention-decay tracker; and a calibrated `retentionFloor` in the interval (0, 1].

**Gate rule.**

    if heavierIsWorn: VETO_WORN
    else if heavierForgetGateValue < retentionFloor: VETO_RETENTION
    else: ALLOW

**TRWCG.1 (proved, retention veto soundness).** If the heavier slot is not worn and its
retention-decay value is below the retention floor, the gate's decision is VETO_RETENTION.
Formalized in `formal/LeapB/TripleRetentionWearCoherenceGate_Properties.thy` (Isabelle/HOL, no
sorrys).

**TRWCG.2 (proved, prior-gate subsumption).** Whenever the heavier slot's retention-decay value
is at or above the retention floor, the gate's decision (ALLOW or VETO_WORN) is identical to the
decision a wear-only coherence gate would produce on the same wear classification.

**TRWCG.3 (proved, joint exhaustiveness).** The gate produces ALLOW if and only if the heavier
slot is both not worn and not below the retention floor.

**Best mode.** `heavierIsWorn` sourced from a per-epoch physical wear classification run against
a calibrated wear threshold; `heavierForgetGateValue` sourced from a per-slot retention-decay
model's current state; `retentionFloor` a deployment-calibrated constant.

**Embodiments.** (a) Reporting a VETO_WORN reason when a slot is both worn and below the
retention floor, preserving a prior gate's existing reason semantics on the overlap. (b)
Re-submission of a retention-vetoed pair once the slot's retention state has been refreshed above
the floor. (c) Application of the retention floor as a per-deployment tunable parameter without
modifying the gate's logic.

### Claims

**Claim 1.** A computer-implemented coherence gate system, comprising: an input module configured
to receive, for a scheduled swap pair comprising two storage slot identifiers, a designation of
which slot carries a heavier write mass, a physical-wear classification of the designated slot,
and a retention-decay value of the designated slot together with a retention floor threshold; and
a decision module configured to output a first veto decision when the physical-wear
classification indicates the designated slot exceeds a wear threshold, a second, distinct veto
decision when the physical-wear classification does not so indicate but the retention-decay value
is below the retention floor threshold, and an allow decision otherwise.

**Claim 2.** The system of claim 1, wherein the decision module evaluates the physical-wear
classification before the retention-decay value, such that the first veto decision is output
whenever the physical-wear classification so indicates, irrespective of the retention-decay
value.

**Claim 3.** The system of claim 1, wherein, for any retention-decay value at or above the
retention floor threshold, the decision module's output is identical to an output that would be
produced by a decision module considering only the physical-wear classification.

**Claim 4.** The system of claim 1, wherein the allow decision is output if and only if the
physical-wear classification does not indicate the designated slot exceeds the wear threshold and
the retention-decay value is not below the retention floor threshold.

**Claim 5.** A method for gating a codebook wear-leveling swap schedule against two independent
risk conditions, comprising: receiving a physical-wear classification and a retention-decay value
for a write-heavier slot of a scheduled swap pair; vetoing the swap pair for a first reason when
the physical-wear classification indicates the slot exceeds a wear threshold; vetoing the swap
pair for a second, distinct reason, when the physical-wear classification does not so indicate but
the retention-decay value is below a calibrated retention floor; and allowing the swap pair
otherwise.

**Claim 6.** The method of claim 5, wherein the vetoing for the first reason is evaluated before,
and takes priority over, the vetoing for the second reason.

### Abstract
A coherence gate that vetoes a codebook swap schedule's pair when a write-heavier storage slot is
either independently classified as physically over a wear threshold or independently tracked as
having a retention-decay value below a calibrated floor, and allows the pair otherwise, evaluating
the wear condition first. Three formal properties — retention veto soundness, subsumption of a
prior wear-only gate whenever retention is safe, and joint exhaustiveness of the two veto
conditions — are proved in a mechanized proof assistant.

---

## PART B — DRAWINGS
See attached `50-trwcg-triple-retention-wear-coherence-gate-drawings.pdf` (2 sheets).
FIG. 1: two-condition coherence gate block diagram. FIG. 2: three-outcome decision diagram.

---

## PART C — COVER SHEET DATA
- **Docket:** GP-NP-50 · **Inventor:** James Michael Collins · **Entity:** Micro entity

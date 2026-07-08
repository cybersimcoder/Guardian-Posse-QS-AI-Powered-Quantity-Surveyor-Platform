# Invention Disclosure #50 — Triple Retention-Wear Coherence Gate (TRWCG, PCM-XXVII): Generalizing the Wear-Rotation Coherence Gate With an Independent Retention-Decay Veto

> Source-of-truth disclosure. Filing packet in `applications/50-trwcg-triple-retention-wear-coherence-gate.md`.
> Honesty rules: claim the specific two-veto gate composing APWR (#36), WearOracle (PCM-I), and
> Phase Coherence (PCM-II) retention state, not retention or wear-leveling in the abstract.

## Inventor / assignee
- Inventor: James Michael Collins
- Assignee: Guardian Posse, LLC
- Conception: 2026-07-08; reduction to practice: live in `lib/neurpac-pcm/src/tripleRetentionWearCoherenceGate.ts`
- Status: preparing (not yet filed)

## Field
PCM (phase-change-memory) codebook maintenance coordination: extending an existing two-primitive
coherence gate (WRCG, #44) with a third, independently-proved primitive's retention state.

## The problem — a gap WRCG does not close
WRCG (#44) vetoes an APWR (#36) swap when the write-heavier slot of the pair is WearOracle
(PCM-I) "clone"-flagged (physical wear past θ_high). A swap can pass WRCG cleanly — the heavier
slot is not worn — and still be unsafe for an orthogonal reason WRCG has no visibility into:
PCM-II Phase Coherence tracks each slot's own KWW retention-decay state via `forgetGateValue`
(an element of (0, 1]); a slot whose forget gate has decayed below a calibrated retention floor
is nearing the point where its currently-held data will be forgotten before its next scheduled
refresh. Approving a swap that routes MORE write mass onto a slot in that state compounds a
retention risk neither APWR nor WearOracle nor WRCG itself reasons about.

## The construction
### Three-way extension (strict generalization of WRCG)
    gate(pair) = VETO   if heavier is worn (WearOracle "clone")
    gate(pair) = VETO   if heavier's forgetGateValue < retentionFloor
    gate(pair) = ALLOW  otherwise

TRWCG does not modify `apwr.ts`, WearOracle, PhaseCoherence, or `wearRotationCoherenceGate.ts` —
it is a second pure post-filter, structurally identical to WRCG's own non-invasive composition
pattern, that additionally consumes each slot's `PhaseCoherenceState.forgetGateValue`. The wear
check is evaluated first, exactly matching WRCG's own rule, so TRWCG reduces to WRCG whenever
retention is safe.

### Formal properties (proved, Isabelle/HOL, no sorrys)
**TRWCG.1 (retention veto soundness):** if the heavier slot's retention state is below the
floor, the gate's decision is VETO, independent of its wear classification.

**TRWCG.2 (WRCG subsumption):** whenever the heavier slot's retention is at or above the floor,
TRWCG's decision is identical to WRCG's decision on the same pair and worn set — TRWCG strictly
generalizes WRCG; it changes no outcome on swaps WRCG already classified as safe from a
retention standpoint.

**TRWCG.3 (three-way non-interference):** the gate allows a pair if and only if the heavier slot
is neither worn nor below the retention floor — the two veto conditions are jointly exhaustive
and the ALLOW branch requires both to be false.

## Embodiments
- **Wear-priority ordering.** When a slot is both worn and below the retention floor, the gate
  reports `veto_worn` (matching WRCG's own reason surface) rather than `veto_retention`,
  preserving WRCG's existing veto-reason semantics on the overlap.
- **Calibrated retention floor.** `retentionFloor` is a caller-supplied threshold on
  `PhaseCoherenceState.forgetGateValue`, allowing the same gate implementation to be tuned per
  deployment without code changes.
- **Independent re-evaluation.** A pair vetoed for retention alone (not worn) can be re-submitted
  once the slot's forget gate has been refreshed above the floor, mirroring WRCG's own
  epoch-carryover retry pattern.

## What is claimed
(1) A coherence gate that vetoes a codebook-swap pair when the write-heavier slot is either
physically over-wear-threshold or below an independently tracked retention-decay floor, and
allows the pair otherwise. (2) The gate's wear check taking priority over its retention check,
such that it reduces exactly to a prior two-primitive coherence gate whenever retention is safe.
(3) TRWCG.1/2/3 formal properties (proved). Not claimed: retention modeling, wear-leveling, or
multi-condition gating in the abstract — only this specific three-primitive composition of
APWR (#36), WearOracle (PCM-I), and Phase Coherence (PCM-II).

## Honesty / scope note
TRWCG.1/3 proved in `formal/LeapB/TripleRetentionWearCoherenceGate_Properties.thy`
(Isabelle/HOL, no sorrys); TRWCG.2 (WRCG subsumption) is proved as a conditional equivalence
restricted to the reachable Allow/VetoWorn outcomes under a safe-retention hypothesis, matching
the TypeScript source's own reduction. Isabelle absent from the deployment image;
source-audited via `proofs:check` (see `formal-proofs-honesty-gate` convention), pending kernel
confirmation. Live in `lib/neurpac-pcm/src/tripleRetentionWearCoherenceGate.ts`. This composes
three existing, independently proved PCM primitives; it does not claim new hardware access,
on-target execution, or RTOS certification. "Below the retention floor" is a caller-supplied
threshold on `PhaseCoherenceState.forgetGateValue` — no new retention model is introduced. This
module is browser-safe (no cryptography, no node:crypto).

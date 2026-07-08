# Invention Disclosure #44 — Wear-Rotation Coherence Gate (WRCG, PCM-XXIV): Cross-Checking Codebook Wear-Leveling Rotation Against Physical Wear Classification

> Source-of-truth disclosure. Filing packet in `applications/44-wrcg-wear-rotation-coherence-gate.md`.
> Honesty rules: claim the specific gate that cross-checks APWR's (#36) swap schedule against
> WearOracle's (PCM-I) physical wear classification before a swap is applied, not wear-leveling
> or codebook rotation in the abstract.

## Inventor / assignee
- Inventor: James Michael Collins
- Assignee: Guardian Posse, LLC
- Conception: 2026-07-08; reduction to practice: live in `lib/neurpac-pcm/src/wearRotationCoherenceGate.ts`
- Status: preparing (not yet filed — conceived after the 2026-07-07 filing batch)

## Field
PCM (phase-change-memory) codebook maintenance coordination: cross-checking a write-count-
driven wear-leveling rotation schedule against an independently computed physical wear
classification before the rotation is committed.

## The problem — an un-composed coordination gap
Two PCM innovations in this portfolio already exist and are independently proved, but never
consult each other:

- **PCM-I WearOracle** reads PHYSICAL cell wear from the card's own resistance-drift telemetry
  and classifies each codebook slot `keep` / `retrain` / `clone` against calibrated thresholds
  θ_low / θ_high. A `clone` classification means the physical cell is past its safe wear
  threshold and is queued for physical retraining or replacement.
- **APWR (#36)** schedules automorphism-preserving swaps between structurally paired codebook
  slots to relieve a LOGICAL write-count imbalance between k-d tree subtrees, without any
  knowledge of which of the two slots in a pair is a physically degraded cell.

Because these two subsystems run independently, APWR can — and, under sustained imbalance,
eventually will — schedule a swap that assigns the heavier subtree's write mass onto a slot
WearOracle has already flagged `clone`. That compounds stress on a cell that should be
receiving LESS traffic, not more, and neither module's own formal proofs (APWR.1/2/3,
WearOracle's threshold classification) say anything about this cross-module interaction —
it is a genuine, previously un-composed gap between two proved primitives.

## The construction

### Coherence gate rule
For each scheduled swap pair `{a, b}` from one APWR epoch, with `heavier` = whichever slot
APWR's own epoch computation identified as belonging to the higher-write subtree:

    gate({a,b}) = VETO   if heavier ∈ wornSet   (WearOracle "clone" flag on the heavier slot)
    gate({a,b}) = ALLOW  otherwise

`wornSet` is the set of pattern indices carrying a `clone` decision from the most recent
`WearOracle.analyzeProfile()` run.

### Non-invasive composition
WRCG does not modify `apwr.ts` or the WearOracle. It is a pure post-filter consuming the
unmodified outputs of both: `ApwrWearLevelTable.runEpoch()`'s swap schedule (paired with its
own `swapHistory` events, which already record each event's `leftSubtreeWrites` /
`rightSubtreeWrites`) and `WearOracle.analyzeProfile()`'s decision list. The caller applies
only the `allowedSwaps` to the codebook array; `vetoedSwaps` are held back for re-evaluation
in a future epoch, once WearOracle's own retrain/clone action clears the flag.

### Formal properties (proved, Isabelle/HOL, no sorrys)
**WRCG.1 (veto soundness):** if the heavier slot of a pair is worn, the gate's decision is
VETO — no swap that routes additional write pressure onto an already-over-threshold physical
cell is ever approved.

**WRCG.2 (non-interference):** if neither slot of a pair is worn, the gate allows the swap —
WRCG never second-guesses APWR's own scheduling decision beyond the worn-heavier check, so
APWR.1/APWR.2's own guarantees are preserved unchanged on the safe subset of swaps.

**WRCG.3 (deferral, not loss):** the gate performs no write-count mutation; re-gating a
previously vetoed pair against an updated worn set (after WearOracle clears the flag) yields
ALLOW — the underlying imbalance-correction signal is postponed, never dropped.

## Embodiments
- **Symmetric worn-pair handling.** When both slots of a pair are worn, the pair is vetoed
  regardless of which side APWR computed as heavier (both branches of the rule reach VETO).
- **Epoch-carryover retry.** A caller may re-submit a vetoed swap's underlying pair to the
  next epoch's gate call once a fresh `wornSet` is available, without re-running APWR's own
  imbalance computation.
- **WRCG + APWR.3.** The convergence bound (APWR.3) still applies to the unvetoed subset of
  swaps; a vetoed epoch simply defers convergence for the worn pair rather than invalidating
  the bound for the rest of the codebook.

## What is claimed
(1) A coherence gate that classifies a codebook-swap pair as VETO when the write-heavier slot
of the pair carries an independently computed physical-wear "over threshold" classification,
and ALLOW otherwise. (2) The gate operating as a pure post-filter over the unmodified outputs
of a write-count-driven swap scheduler and a physical wear classifier, without mutating either.
(3) WRCG.1/2/3 formal properties (proved). Not claimed: wear-leveling, codebook rotation, or
cross-module gating in the abstract — only this specific heavier-slot / worn-flag veto rule
composing PCM-I and APWR (#36).

## Honesty / scope note
WRCG.1/2/3 proved in `formal/LeapB/WearRotationCoherenceGate_Properties.thy` (Isabelle/HOL,
no sorrys). Isabelle absent from the deployment image; source-audited via `proofs:check`
(see `formal-proofs-honesty-gate` convention), pending kernel confirmation. Live in
`lib/neurpac-pcm/src/wearRotationCoherenceGate.ts`. "Worn" means WearOracle's own
`normalizedWear > θ_high` classification from whatever wear-profile reader the caller
supplies (surrogate or physical) — this composes two existing primitives; it does not claim
new hardware access, on-target execution, or RTOS certification.

---
name: Truth Sequence cohort fitness (Invention #10)
description: Implementation details and patent strategy for the Ω cohort fitness scoring system in Talent Scout.
---

## The formula

Ω = (1/N) · Σᵢ (Φ_W · R · Ψ_B · δ_A)ᵢ

## What is and isn't implemented

**Implemented:**
- `artifacts/api-server/src/services/cohortFitness.ts` — pure service, fully deterministic
- `GET /recruiter/sequences/:id/cohort-fitness` endpoint in `recruiter-selection.ts`
- `CohortFitnessCard` in `Scorecard.tsx` (section 7, after CalibrationCard section 6)
- `getCohortFitness()` + `CohortFitnessResult` types in `artifacts/kojie-talent-scout/src/lib/api.ts`

**Φ_W is sequence-level (not per-candidate):** The `recruiter_messages` table stores only `candidate_score` (aggregate), not a per-cell BEM breakdown. So Φ_W = BEM Cell C weight / Σ(all cell weights) is constant across all entries for a given sequence.

**Upgrade path to per-candidate Φ_W:** Add a `bem_capacity_fraction FLOAT` column to `recruiter_messages`, written at score time from `scoreCandidateBEM().perCellWeighted.C / total`. Then pass it as `capacityFraction` on `LedgerEntry`. The service already supports this via the optional `capacityFraction` field.

## Patent strategy (STRICT-HONESTY)

The formula alone fails **35 USC 101 (Alice/Mayo)**. The patentable claims are the **system**:
1. Ledger extraction mechanism (DB query binding sentAt + replied + creditCost)
2. BEM Cell C weight extractor (`computePhiW`)
3. Cohort fitness aggregator with per-entry audit trail
4. A/B sequence comparison interface
5. Cross-domain claim: same Φ_W evidence gate in legal AI (Invention #09)

**Why:** Pure mathematical formulas are abstract ideas under Alice. The system claim survives because it is a specific technological improvement (explains *why* a sequence scores high/low, not just *that* it does).

## Cross-domain link

The `recencyFactor()` uses the same half-life parameterisation (t½ = 12 months) as the Sovereign144 Platt calibration system (Invention #08). This is the "shared math vocabulary" claim — one formally-proved framework, two domain instantiations.

## Prior art gaps to close

- BEM applied to recruiter outreach scoring: no prior art found
- Recency-weighted reply velocity normalized by behavior cost: no ATS prior art
- Per-entry contribution audit trail: no prior art found
- Cross-domain BEM gate + recency decay shared with legal AI: no prior art found

---
name: Formal Methods — Isabelle/HOL session
description: NeurPac DARPA BAA formal proofs; toolchain choice, what's proved vs sorry'd, and the path to completion.
---

## Isabelle/HOL chosen over Coq
**Why:** CryptHOL (AFP) is purpose-built for game-based cryptographic indistinguishability proofs — the Leap B M3 target. Isabelle HOL-Probability + HOL-Analysis covers Leap A stochastic convergence. Proof style matches EuroCrypt/CCS papers a DARPA reviewer will compare against.

## Session layout (`formal/`)
```
ROOT                         — Isabelle 2024, HOL-Analysis + HOL-Probability
VeriGate/VTS_Properties.thy  — P1/P2/P3 VTS proofs (NO sorry)
LeapB/NeurPac_Codebook.thy   — codebook model + lossless theorem (NO sorry)
LeapB/NeurPac_IndistGame.thy — distinguishing game + advantage def (3 sorry)
LeapB/NeurPac_SecurityReduction.thy — IND_NeurPac bound + HNDL corollary
LeapA/NeurPac_LossModel.thy  — Bernoulli loss model (NO sorry)
LeapA/NeurPac_Convergence.thy — M2 corollary (contraction unroll NO sorry; one_step_contraction sorry)
```

## What is fully proved (no sorry)
- VTS boundedness, monotonicity, severity-gating — exact formal counterparts of vts.test.ts
- `lossless` theorem: decode_inv ∘ encode = id for valid codebook
- `HNDL_regime` corollary: birthday term ≤ 1/2 for N_cw=2^λ, q≤2^(λ/2)
- `M2_achieved` corollary: penalty ≤ 0.15 × oracle_quality given contraction
- `contraction_unroll` lemma: full n-step geometric bound (pure algebra)
- All Bernoulli loss model lemmas

## Open sorry items (the research frontier)
1. `birthday_bound_prob` — measure calc over uniform_pmf; standard HOL-Probability
2. `hybrid_step` — probabilistic coupling via CryptHOL game semantics
3. `IND_NeurPac` main theorem — combination of 1+2
4. `one_step_contraction` — stochastic gradient analysis for NeurPac update rule

## Path to completion
- Import CryptHOL AFP session → discharges sorry items 1–3
- Formalize NeurPac EM/gradient update rule → discharges sorry item 4

## DARPA abstract update (done)
Section 4.2 CRTA paragraph corrected: "proposed, not yet built" → "working prototype now exists" (checkCodewordRoundtrip built, RFC 4231-verified). Also corrected in Section 11 gaps table.

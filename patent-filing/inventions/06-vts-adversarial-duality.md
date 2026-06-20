# Invention Disclosure #06
## VTS Adversarial-Verifier Duality: Formal Optimal Attack Strategy and Priority Repair Guidance for Weighted Geometric Mean Evidence Combiners

**Status:** disclosure-ready  
**Inventors:** James Michael Collins  
**Conception date:** 2026-06-20  
**Assignee:** Guardian Posse, LLC  
**Public disclosure log:** 2026-06-20 — method described in this disclosure document, committed to the Guardian Posse / Energration monorepo and deployed to the public Replit environment. One-year bar date under 35 U.S.C. § 102(b)(1)(B) begins 2026-06-20. Confirm with counsel before any subsequent publication.

---

## 1. Problem Statement

Deterministic evidence-combination systems that use a weighted geometric mean (such as the VeriGate Trust Score combiner) must be evaluated against adversarial models. Two questions a deploying system operator needs to answer but has had no formal tool for:

1. **Attack question:** If an adversary can compromise exactly one check in a multi-check verification pipeline, which check should they attack to cause the greatest reduction in the trust score?

2. **Recovery question:** If a trust score is low due to one or more failing checks, which check is most worth fixing to recover the score most rapidly?

Existing evidence-combination literature treats these questions separately, without a unifying theorem that connects them and without machine-checked proofs. The result is ad-hoc weight assignment and ad-hoc prioritisation, with no formal guarantee that the two analyses are even consistent.

---

## 2. The Novel Result: Adversarial-Verifier Duality Theorem

### 2.1 Setup

The VeriGate Trust Score (VTS) combiner computes:

    T = exp( Σ wᵢ · ln rᵢ / Σ wᵢ )   ∈ [ε_hard, 1]

where `wᵢ > 0` are per-check weights and `rᵢ ∈ [ε_hard, 1]` are per-check reliabilities.

When check `j` fails hard (`r_j = ε_hard`) and all others pass perfectly (`r_i = 1`), the P3 severity-gating theorem gives:

    T = ε_hard^(w_j / Σ wᵢ)                                    [P3]

### 2.2 The lift factor (a new result, Theorem: `vts_lift_factor`)

When check `j` is repaired from failure (`r_j = ε_hard`) to perfect pass (`r_j = 1`), the new score divided by the old score is:

    T_repaired / T_failed = exp( -w_j · ln ε_hard / (w_j + W_rest) )
                          = ε_hard^(-w_j / Σ wᵢ)

Since `ε_hard < 1`, this lift factor is always **> 1** (repairing always helps) and increases as `w_j` increases. Machine-proved in `formal/VeriGate/VTS_Properties.thy`, lemma `vts_lift_factor`. Sorry-free.

### 2.3 Adversarial optimality (a new result, Theorem: `vts_adversarial_optimal`)

Given two checks with weights `w₁ < w₂` (all other checks at `r = 1`):

    T when check w₂ fails  <  T when check w₁ fails
    ε_hard^(w₂/Σw)         <  ε_hard^(w₁/Σw)

The adversary minimises the trust score by failing the check with the **maximum weight**. Machine-proved in `formal/VeriGate/VTS_Properties.thy`, theorem `vts_adversarial_optimal`. Sorry-free.

### 2.4 The duality theorem (a new result, Corollary: `vts_dual_symmetry`)

The lift from repairing check with weight `w₂` exceeds the lift from repairing check with weight `w₁` (when `w₂ > w₁`):

    ε_hard^(-w₂/Σw)  >  ε_hard^(-w₁/Σw)

**Corollary:** The check that most damages VTS when failed = the check that most benefits VTS when repaired = **argmax wᵢ** among failing checks.

This is the **adversarial-verifier duality**: the adversary's optimal attack target and the verifier's highest-value repair are the same check, determined entirely by the weight configuration. Machine-proved in `formal/VeriGate/VTS_Properties.thy`, corollary `vts_dual_symmetry`. Sorry-free.

### 2.5 Interpretation for system operators

| Weight config role | Previously | With duality theorem |
|---|---|---|
| Security threat model | Ad-hoc, informal | Formally: highest-weight checks are the adversary's primary targets |
| Recovery priority | Ad-hoc, informal | Formally: highest-weight failing checks give the most lift per fix |
| Consistency | Unknown | Provably identical priority ordering for both adversary and verifier |

The weight assignment is now simultaneously:
- A **formal threat model** (the attack surface ranked by impact)
- A **repair priority specification** (the recovery roadmap ranked by value)

---

## 3. Runtime Implementation: VTS Sensitivity Analysis

The duality theorem is made computable at runtime in `lib/verigate-edge/src/opm.ts`, function `computeVtsSensitivity`. For every check in a receipt:

**Passing checks (gradient type):**
- Computes `∂confidence/∂m_i ≈ 100 · T · (w_i/Σw) · (1-ρ_floor) / r_i`
- Interpretation: each +1% improvement in margin yields approximately `gradient * 0.01` additional confidence points
- Tells the operator which passing checks are close to their lower margin boundary (where improvements matter most)

**Failing checks (counterfactual lift type):**
- Computes `liftFactor = ε_hard^(-w_j/Σw)` for hard failures, `ε_soft^(-w_j/Σw)` for soft
- Computes `recoveredConfidence ≈ confidence × liftFactor` (capped at 100)
- Formally backed by the duality theorem: this is not a heuristic, it is a precise mathematical consequence
- Tells the operator: "fixing this check would recover confidence to approximately N"

The `checkSensitivity` array is included in every `AttestationReceipt`, part of the SHA-256 digest. It is machine-generated, deterministic, and tied to the same formally proved framework as the OPM assertions.

---

## 4. Exact Source Files

| File | Role |
|---|---|
| `formal/VeriGate/VTS_Properties.thy` | Machine-checked proofs of `vts_lift_factor`, `vts_adversarial_optimal`, `vts_dual_symmetry` |
| `lib/verigate-edge/src/opm.ts` | `computeVtsSensitivity()` — runtime computation of the duality-backed priority table |
| `lib/verigate-contract/src/schemas.ts` | `CheckSensitivity` type; `checkSensitivity` field on `AttestationReceipt` |
| `lib/verigate-edge/src/verifier.ts` | Wires `computeVtsSensitivity` into every receipt |
| `formal/compliance-manifest.json` | Maps the three new theorem IDs to receipt fields |

---

## 5. What Is and Is NOT Claimed as Novel

### Claimed as novel:
1. **The duality theorem**: the formal proof that adversarial-optimal attack and verifier-optimal repair produce the same check priority ordering under a weighted geometric mean combiner. No prior work has stated or proved this as a theorem for evidence-combination systems.
2. **The runtime priority table**: computing the lift factor and gradient for each check and including the results in a cryptographically attested receipt, making the formal priority ranking a first-class auditable output.
3. **The combined threat-model/repair-plan interpretation** of the weight configuration: a single weight assignment that simultaneously specifies (a) the adversary's optimal target ordering and (b) the verifier's optimal repair ordering, with a machine-checked proof of their identity.
4. **The integration with OPM**: the sensitivity function reuses the OPM's weight accounting, ensuring that P3 severity-gating (OPM/Invention #05) and the duality-based priority table (this invention) share a unified formal foundation.

### NOT claimed as novel:
- The VTS formula itself (classical weighted geometric mean / log-evidence family).
- The P3 severity-gating theorem (Invention #05 scope).
- Gradient computation in general.
- The concept of adversarial analysis in security systems.
- The concept of repair prioritisation.
- The Isabelle/HOL theorem prover.

---

## 6. Candidate Claims (for attorney to refine)

**Claim 1 (method):** A method for formally characterising the adversarial-optimal attack strategy in a weighted geometric mean evidence-combination system, comprising: (a) assigning positive weights to each evidence check; (b) applying a weighted geometric mean combiner to per-check reliabilities to produce a trust score; (c) formally proving that an adversary who can fail exactly one check achieves minimum trust score by failing the check with the maximum weight; (d) exposing the weight-ordered priority ranking as a machine-readable output of the evidence combiner.

**Claim 2 (duality method):** The method of Claim 1, further comprising: (e) proving that the repair action that maximally recovers the trust score is to fix the failing check with the maximum weight; and (f) computing and exposing the counterfactual lift factor for each failing check as a formally-backed, deterministic recovery estimate.

**Claim 3 (system):** A telemetry verification system comprising: a weighted geometric mean evidence combiner; a formal proof store holding machine-checked proofs of the adversarial optimality and duality theorems for the combiner; and a sensitivity analysis module that computes a priority ranking of failing checks based on the formally proved lift factors and exposes the ranking in a cryptographically attested receipt.

**Claim 4 (receipt integration):** The system of Claim 3, wherein each attestation receipt includes the per-check sensitivity table as a digitally attested field such that downstream consumers can audit the formally-backed priority ranking alongside the trust score and verdict.

---

## 7. Prior Art (engineer's read — attorney must verify)

- **Weighted evidence combination (Dempster-Shafer, MYCIN, etc.):** established theory of evidence aggregation. Distinguished by: no known prior work proves adversarial-verifier duality as a formal theorem for the geometric mean combiner applied to security verification.
- **Sensitivity analysis in general (gradient methods):** well-established in optimisation. Distinguished by: prior work does not integrate sensitivity analysis into a cryptographically attested runtime receipt, backed by a machine-checked formal proof.
- **Threat modelling frameworks (STRIDE, DREAD, CVSS):** risk-scoring frameworks for security. Distinguished by: those are heuristic, not formally proved; they don't produce machine-checked adversarial optimality proofs; they are not integrated into runtime attestation receipts.
- **Shapley values / feature attribution:** used in ML interpretability. Distinguished by: Shapley values assume cooperative game theory; the duality theorem here applies to a specific adversarial (minimax) model in a non-cooperative setting, producing a closed-form result rather than a combinatorial computation.

---

## 8. Public Disclosure Log

| Date | Venue | What was disclosed |
|---|---|---|
| TODO | | |

*Fill before filing.*

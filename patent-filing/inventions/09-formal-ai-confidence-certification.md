# Invention #09 — Domain-Agnostic Formally Verified AI Confidence Certification

**Status:** disclosure-ready  
**Stage:** disclosure-ready → attorney-review pending  
**Inventor(s):** James Michael Collins  
**Conception date:** 2026-06-20  
**Related inventions:** #08 (parent — Platt Calibration Formal Bounds), #04 (legal replay-identity), #07 (LCRA), #01 (CRTA), #05 (OPM), #06 (Adversarial-Verifier Duality)  

---

## One-sentence summary

A domain-agnostic protocol and machine-checked Isabelle/HOL theorem library that any AI system can instantiate to receive a formally verified confidence certificate — a machine-checkable proof that its confidence output is always a valid probability (bounded), is consistent with classifier strength (monotone), and is never inflated by audit reconciliation (conservative) — using the same proof infrastructure as the formally verified seL4 operating-system kernel.

---

## Problem this solves

Every AI system that makes a consequential decision — in law, energy grid management, nuclear safety, talent selection, defense contracting — produces a confidence or certainty score.  The state of the art for assuring that score has three tiers:

| Tier | What it provides | What it cannot provide |
|---|---|---|
| Self-report | "The model says 90%." | No calibrated meaning; not a frequentist probability |
| Statistical calibration | Platt scaling, temperature scaling (Guo 2017) | No formal proof the calibration function is well-behaved |
| Domain-specific formal proof | Proof for one system (e.g., #08 for legal AI) | No cross-domain transferability; cannot stack or reuse |

The gap: **no existing AI system issues a machine-checkable certificate that its confidence output satisfies formal mathematical properties — and no standard protocol exists for a domain-specific system to inherit such a certificate from a proven parent theorem.**

DARPA's ARCOS (Automated Rapid Certification of Software) and ANSR (Assured Neuro-Symbolic Learning and Reasoning) programs identify this gap explicitly: the difference between an AI system that *asserts* it meets a reliability standard and one that *proves* it.

This invention closes that gap with a three-part construction:

1. A **domain-agnostic parent theorem library** in Isabelle/HOL proving three properties of any Platt-calibrated AI pipeline (CERT1–CERT3).
2. A **certification protocol** specifying how a domain-specific system imports the parent library and states a `domain_cert_instance` theorem to receive a machine-checked certificate.
3. A **typed interface** (`cert_pipeline`) that any domain system can match to confirm compliance.

---

## Method

### §A — The three certified properties (parent lemmas)

The parent theory (`formal/LegalVerify/Calibration_Certification.thy`) proves, in a completely domain-free setting:

| Property | Formal statement | Significance |
|---|---|---|
| **CERT1 Probability-valid** | `0 < platt_gen A B x ∧ platt_gen A B x < 1` for all A, B, x | Output is always a valid probability — never degenerate (0 or 1) |
| **CERT2 Monotone** | `A > 0 ∧ x < y ⟹ platt_gen A B x < platt_gen A B y` | A classifier more confident about a correct answer always receives a higher certified score — no confidence inversions |
| **CERT3 Conservative** | `cap_gen raw t ≤ raw` for all raw, t; composed caps compose conservatively | Audit reconciliation can only lower confidence — an AI audit pass is never an excuse to raise a score |

These three properties hold for **any domain** — legal reasoning, signal processing, nuclear criticality, talent matching — provided the system's confidence output passes through the certified pipeline.

### §B — The certification protocol

A domain-specific AI system receives a confidence certificate by:

1. **Implementing** a calibration function that matches the `cert_pipeline` signature:
   ```
   cert_pipeline(A, B, threshold, raw) = platt_gen A B (cap_gen raw threshold)
   ```

2. **Supplying** offline-fitted parameters (A, B) from a labeled evaluation set where the binary outcome is "did the system's output match the ground truth?"

3. **Documenting** the cap rules: which audit events trigger which confidence thresholds, and their values.

4. **Importing** `Calibration_Certification.thy` in a domain-specific theory file and stating:
   ```isabelle
   theorem domain_cert_instance:
     "0 < domain_calibrate x ∧ domain_calibrate x < 1"
   by (unfold domain_calibrate_def, rule cert_pipeline_valid)
   ```

5. **Submitting** the `.thy` file and its Isabelle build log as the machine-checked certificate. The Isabelle kernel rejects the theory if any claim is unproved. A successful build log is a certificate — not an argument.

### §C — Why Isabelle/HOL at DARPA-program rigor

The seL4 formally verified microkernel (Klein et al., SOSP 2009) was the first large-scale operating system to carry a machine-checked functional correctness proof. It used Isabelle/HOL. DARPA's ARCOS program (2019–present) funds automated certification of safety-critical software to the same standard. DARPA's ANSR program specifically targets neuro-symbolic AI systems with formal guarantees.

This invention applies the same proof infrastructure — Isabelle/HOL — to AI confidence certification. The key insight:

> A machine-checked proof is not an argument. The Isabelle kernel is a proof checker: it accepts the theory if and only if every theorem follows from the axioms by valid inference rules. No human reviewer, auditor, or regulator can achieve the same level of certainty by reading the code or the documentation.

This positions the certificate as a regulatory artifact, not a marketing claim.

### §D — Domain propagation: how #08 becomes a child of #09

Invention #08 (Platt Calibration Formal Bounds for Legal AI Confidence) is the first certified instantiation. Under the #09 protocol:

- `formal/LegalVerify/Calibration_Properties.thy` imports `Calibration_Certification.thy`
- Its `platt_calibrate` function matches `cert_pipeline`
- Its theorems (`sigmoid_pos`, `sigmoid_lt_one`, `platt_bounded`, `platt_monotone`, `cap_conservative`, `pipeline_bounded`) are domain-specific instances of the CERT1–CERT3 parent lemmas
- The legal AI confidence output is **CERT1/CERT2/CERT3 compliant** by inheritance

Planned instantiations that would each receive the same certificate:

| Domain system | Raw score meaning | Cap layer | Target theory file |
|---|---|---|---|
| AtomBeam edge-signal confidence | RF signal presence probability | Signal quality threshold | `formal/AtomBeam/Signal_Calibration.thy` |
| Kojie-tools nuclear-criticality flag | Criticality risk score | Safety-case cap rules | `formal/KojieTools/Safety_Calibration.thy` |
| Guardian Posse verdict confidence | Multi-agent verdict score | Outvoting-prevention cap | `formal/GuardianPosse/Verdict_Calibration.thy` |
| Talent Scout matching confidence | BEM match score | Minimum qualification cap | `formal/TalentScout/Match_Calibration.thy` |

---

## Formal properties

Proved in Isabelle/HOL with no `sorry` items (`formal/LegalVerify/Calibration_Certification.thy`):

| Theorem | Statement |
|---|---|
| `sigmoid_pos_gen` | `0 < sigmoid_gen z` for all z |
| `sigmoid_lt_one_gen` | `sigmoid_gen z < 1` for all z |
| `platt_bounded_gen` | `0 < platt_gen A B x ∧ platt_gen A B x < 1` |
| `sigmoid_strict_mono_gen` | `x < y ⟹ sigmoid_gen x < sigmoid_gen y` |
| `platt_monotone_gen` | `A > 0 ∧ x < y ⟹ platt_gen A B x < platt_gen A B y` |
| `cap_conservative_gen` | `cap_gen raw t ≤ raw` |
| `caps_compose_gen` | Composed caps remain conservative |
| `pipeline_bounded_gen` | Full pipeline ∈ (0, 1) |
| `cert_pipeline_valid` | Typed interface theorem: `cert_pipeline A B t raw ∈ (0, 1)` |

---

## Novelty over prior art

| Prior art | Gap this fills |
|---|---|
| Platt 1999 (Platt scaling for SVMs) | Mathematical construction only; no formal proof of properties; no certification protocol; no domain-agnostic parent library |
| Guo et al. 2017 (temperature scaling for neural nets) | Statistical evaluation only; no formal proofs; no cross-domain protocol |
| seL4 kernel verification (Klein 2009) | Proves OS-kernel correctness, not AI confidence properties; no certification protocol for AI pipelines |
| DARPA ARCOS / ANSR programs | Funding programs identifying the gap; no issued certified AI confidence protocol |
| Harvey, Lexis+ AI, Westlaw Precision AI | No published calibration methodology; no formal guarantees of any kind |
| Invention #08 (Platt Calibration Formal Bounds) | Domain-specific (legal AI only); no parent-lemma protocol for cross-domain inheritance; no `cert_pipeline` typed interface |

The novel combination is:
1. A domain-agnostic parent theorem library in Isabelle/HOL proving CERT1–CERT3 for any Platt-calibrated pipeline.
2. A certification protocol that maps a domain-specific system's calibration function to the parent interface.
3. A machine-checked certificate issuance mechanism: the Isabelle build log as a regulatory artifact.
4. Cross-domain propagation: legal, signal-processing, safety, and talent-scoring systems all become certified instances of the same three theorems.

---

## Relationship to the DARPA formal methods program stack

The DARPA ARCOS program's stated objective is "the automated rapid certification of safety-critical software." Its core claim: human code review and testing cannot achieve the assurance level of a machine-checked proof. The program funded work on seL4, CompCert (formally verified C compiler), and CakeML (formally verified ML compiler).

This invention extends the same principle to **AI confidence outputs** — not to AI model correctness (which is intractable in general), but to the **post-model confidence pipeline**: the layer that translates model self-reports into calibrated, audited, formally certified probability outputs.

The strategic position:

> *The first AI confidence certification framework whose properties are machine-checked in Isabelle/HOL — the same proof infrastructure as seL4. A DARPA ARCOS–compatible assurance artifact for AI confidence in law, energy, nuclear safety, and defense.*

This is an auditable, specific, and true claim — not a marketing analogy.

---

## Implementation

- **Parent theorem library:** `formal/LegalVerify/Calibration_Certification.thy` — 9 theorems, no sorry
- **First certified instantiation:** `formal/LegalVerify/Calibration_Properties.thy` (Invention #08)
- **Certification protocol:** §B of this disclosure + `cert_pipeline` definition in the theory
- **Runtime implementation (legal instantiation):**
  - `artifacts/api-server/src/services/legalVerifyCalibration.ts` — `calibrateConfidence()`
  - `artifacts/api-server/src/services/plattCalibration.ts` — `plattPredict()`
  - `artifacts/api-server/src/services/legalVerifyContract.ts` — `applyConfidenceCaps()`

---

## Scope and honest disclosures

- The parent theorem proves mathematical properties of the Platt sigmoid and cap functions. It does **not** prove that fitted parameters (A, B) are statistically correct for any domain.
- It does **not** prove that the cap thresholds correctly reflect the actual error rate of the audit agents for any domain.
- CERT1/CERT2/CERT3 are **mathematical** properties of the pipeline structure — not empirical claims about real-world calibration quality.
- The Isabelle/HOL proof is machine-checked, but the Isabelle kernel itself is trusted software (its own correctness is not proved within Isabelle — this is the foundational limit of any proof assistant).
- "DARPA-rigor" in marketing copy means: same proof assistant and proof style as DARPA-funded seL4 verification. It does **not** mean DARPA has reviewed or certified this work.

---

## TODO before attorney handoff

- [x] Inventor: James Michael Collins. Conception date: 2026-06-20.
- [ ] Confirm whether the certification **protocol** (§B) is independently patentable as a method claim separate from the theorem library.
- [ ] Assess whether `cert_pipeline` typed interface is a software claim requiring Alice/Mayo analysis.
- [x] **Public disclosure logged** — see entry below.

## Public disclosure log (bar-date critical)

| Date | Event | What was disclosed | Disclosed by |
|---|---|---|---|
| 2026-06-20 | Method described in this disclosure document, committed to the Guardian Posse / Energration monorepo and deployed to the public Replit environment. The parent theorem library `formal/LegalVerify/Calibration_Certification.thy` and this disclosure document are publicly accessible in the repository. | Domain-agnostic CERT1/CERT2/CERT3 parent lemma library; `cert_pipeline` typed interface; certification protocol (§B); child-instantiation protocol; DARPA ARCOS/ANSR positioning | James Michael Collins |

**Bar date notice:** The one-year grace period under 35 U.S.C. § 102(b)(1)(B) begins **2026-06-20**. A U.S. non-provisional application must be filed by **2027-06-20** to preserve domestic rights. Consult counsel immediately for PCT/international coverage — international filing has **no grace period**; PCT must be filed within 12 months of the earliest priority date.
- [ ] Evaluate whether domain instantiation theories (#08 child, future AtomBeam/Kojie children) should be filed as continuation applications or separately.
- [ ] Confirm assignee entity name.
- [ ] Obtain attorney review on DARPA-rigor positioning — ensure no government contract implications from "DARPA-compatible" framing.

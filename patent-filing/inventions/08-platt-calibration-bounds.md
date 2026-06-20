# Invention #08 — Platt Calibration Formal Bounds for Legal AI Confidence

**Status:** disclosure-ready  
**Stage:** disclosure-ready → attorney-review pending  
**Inventor(s):** James Michael Collins  
**Conception date:** 2026-06-20  
**Related inventions:** #04 (Verified Legal AI replay-identity), #07 (LCRA), #06 (Adversarial-Verifier Duality)

---

## One-sentence summary

A formally verified confidence calibration pipeline for legal AI that uses Platt scaling with machine-checked monotonicity and boundedness guarantees, combined with a deterministic conservative reconciliation layer, to produce confidence scores whose formal properties are proved in Isabelle/HOL.

---

## Problem this solves

Every legal AI system produces a confidence score.  The state of the art:
- GPT-4/Claude: self-reported "I am 90% confident" — uncalibrated, untestable.
- Harvey, Lexis+ AI: no published calibration methodology.
- Academic RAG systems: temperature scaling or no calibration.

Three problems remain unsolved:

1. **Self-report is not probability.** A model that says "90% confident" has no calibrated meaning — it is not a frequentist probability that 90% of such answers are correct.
2. **No formal bounds.** Even when calibration is applied, no existing system proves formally that the calibration function is monotone (higher raw → higher calibrated) or bounded (output ∈ (0,1)).
3. **Reconciliation is not provably conservative.** Multi-agent verification systems apply confidence caps based on audit results, but none formally prove that these caps can only lower, never raise, the confidence.

---

## Method

### Platt scaling (runtime)

The verification engine maps raw confidence `r ∈ [0, 100]` through:

```
calibrated(r) = σ(A · r + B)   where σ(z) = 1 / (1 + exp(−z))
```

with `(A, B)` fitted offline on a labeled evaluation set (`data/legalVerifyCalibration.json`).  The calibrated value estimates P(verdict correct | model said r%).

### Conservative reconciliation (runtime, deterministic)

Before calibration, `applyConfidenceCaps` applies rule-based caps:
- If any audit agent returns "fail" → cap at 40.
- If the good-law agent returns "flag" → cap at 60.
- If the citation agent returns "fail" → cap at 40.
- Cap-then-calibrate, never calibrate-then-cap.

### Formal verification (proof layer)

The following properties are machine-checked in Isabelle/HOL:

| Property | Formal statement |
|---|---|
| CAL1 Bounded | `0 < σ(z) < 1` for all `z ∈ ℝ` |
| CAL2 Monotone | `A > 0 ∧ x < y ⟹ σ(Ax+B) < σ(Ay+B)` |
| CAL3 Conservative | Each cap application can only lower confidence |

These three properties together guarantee:
- The calibrated confidence is always a valid probability (in (0,1)).
- Higher raw scores always produce higher calibrated scores (monotone — no inversions).
- The reconciliation layer is provably conservative — agent failures always lower confidence.

---

## Formal properties

Proved in Isabelle/HOL with no `sorry` items (`formal/LegalVerify/Calibration_Properties.thy`):

| Theorem | Statement |
|---|---|
| `sigmoid_pos` | `0 < sigmoid z` for all z |
| `sigmoid_lt_one` | `sigmoid z < 1` for all z |
| `sigmoid_strict_mono` | `x < y ⟹ sigmoid x < sigmoid y` |
| `platt_bounded` | `0 < platt_calibrate A B x < 1` |
| `platt_monotone` | `A > 0 ∧ x < y ⟹ platt_calibrate A B x < platt_calibrate A B y` |
| `cap_conservative` | `apply_cap raw cap_val ≤ raw` |
| `pipeline_bounded` | Full pipeline output ∈ (0, 1) |

---

## Novelty over prior art

| Prior art | Gap this fills |
|---|---|
| Platt scaling in ML (Platt 1999) | Original paper: no formal boundedness/monotonicity proof; applied to SVMs not legal AI |
| Temperature scaling (Guo 2017) | No formal proofs; not applied to multi-agent legal verification |
| LegalBench / HELM legal eval | Benchmark, no calibration methodology |
| Harvey, Lexis+ AI | No published calibration; no formal guarantees |

The novel combination is: Platt scaling applied to multi-pass LLM-based legal verification, with machine-checked formal proofs of the calibration function's properties (bounded, monotone), and a formally proved conservative reconciliation layer.

---

## Implementation

- **Calibration function:** `artifacts/api-server/src/services/legalVerifyCalibration.ts` — `calibrateConfidence()`
- **Platt primitive:** `artifacts/api-server/src/services/plattCalibration.ts` — `plattPredict()`
- **Reconciliation:** `artifacts/api-server/src/services/legalVerifyContract.ts` — `applyConfidenceCaps()`
- **Formal proofs:** `formal/LegalVerify/Calibration_Properties.thy`
- **Test suite:** `artifacts/api-server/src/services/legalVerifyCalibration.test.ts` (6 tests), `plattCalibration.test.ts` (5 tests)
- **Eval harness:** `scripts/legal-verify-eval.ts` — fits Platt parameters offline; output committed to `data/legalVerifyCalibration.json`

---

## Scope and honest disclosures

- The Platt fit is trained offline on a SYNTHETIC evaluation set (no real attorney-reviewed verdicts yet).  The `trustworthy` flag in the calibration file signals when there are too few labeled samples for the fit to be statistically meaningful — in that case, the raw confidence passes through without calibration.
- Formal proofs cover the MATHEMATICAL properties of the sigmoid function and cap rules; they do NOT prove that the fitted parameters (A, B) are correct for any particular legal domain.
- CAL3 (conservative reconciliation) proves that caps only lower confidence; it does NOT prove that the caps are correctly calibrated to the actual error rate of the audit agents.
- The calibration is domain-general (federal US law); jurisdictional specialists are outside scope.

---

## Relationship to other inventions

This invention is most tightly related to:
- **#09 (Domain-Agnostic AI Confidence Certification)**: #08 is the FIRST CERTIFIED INSTANTIATION of the #09 parent protocol. The theorems in `Calibration_Properties.thy` are domain-specific instances of the CERT1/CERT2/CERT3 parent lemmas in `Calibration_Certification.thy`. If #09 issues as a patent, #08 should be filed as a continuation or cited as a child claim.
- **#04 (Verified Legal AI)**: the replay-identity system stores the calibration parameters as part of the effective config hash, so runs with different calibration fits produce different inputHashes.
- **#07 (LCRA)**: citation groundedness score is a separate confidence signal; the Platt calibration is applied to the AI confidence, not the groundedness fraction.
- **#06 (Adversarial-Verifier Duality)**: the sensitivity analysis from #06 can be applied to the calibration caps — the cap that, if loosened, would most increase the calibrated confidence is the adversary's target.

---

## TODO before attorney handoff

- [x] Inventor: James Michael Collins. Conception date: 2026-06-20.
- [x] **Public disclosure logged** — see entry below.

## Public disclosure log (bar-date critical)

| Date | Event | What was disclosed | Disclosed by |
|---|---|---|---|
| 2026-06-20 | Method described in this disclosure document, committed to the Guardian Posse / Energration monorepo and deployed to the public Replit environment. The Verified Legal AI demo page (`/verified-legal-ai/demo`) shows the calibrated confidence score with a patent marker. | Platt scaling applied to multi-pass LLM legal verification confidence; Isabelle/HOL CAL1/CAL2/CAL3 theorems (`formal/LegalVerify/Calibration_Properties.thy`); conservative reconciliation layer | James Michael Collins |

**Bar date notice:** The one-year grace period under 35 U.S.C. § 102(b)(1)(B) begins **2026-06-20**. A U.S. non-provisional application must be filed by **2027-06-20** to preserve domestic rights. Consult counsel immediately for PCT/international coverage.
- [ ] Obtain attorney review on whether Platt 1999 is prior art to the specific combination.
- [ ] Consider whether the formal proof layer itself (Isabelle/HOL verification of a production AI pipeline) is independently patentable.
- [ ] Confirm assignee entity name.

# Non-Provisional Utility Application Packet — #08 Platt Calibration Formal Bounds

> Source disclosure: `inventions/08-platt-calibration-bounds.md`. Honesty rules per
> `_TEMPLATE.md`. This packet is filing-preparation assistance, not legal advice.

---

## Filing checklist (this application)
- [ ] PART A saved as DOCX for upload
- [ ] PART B drawings drafted
- [ ] PART C ADS entered (PTO/AIA/14)
- [ ] PTO/AIA/01 declaration signed (title matches PART A)
- [ ] Entity status decided (micro vs small)
- [ ] PART E references searched + filed as IDS
- [ ] Fees paid; receipt saved; STATUS.md updated

---

## PART A — SPECIFICATION

### Title of the Invention
RUNTIME CONFIDENCE-CALIBRATION PIPELINE FOR A MULTI-PASS ARTIFICIAL-INTELLIGENCE VERIFICATION ENGINE ASSERTING MACHINE-CHECKED MONOTONICITY, BOUNDEDNESS, AND CONSERVATISM PROPERTIES

### Cross-Reference to Related Applications
This application claims the benefit of U.S. Provisional Application No. 63/XXX,XXX, filed
June 22, 2026, the entire disclosure of which is incorporated herein by reference.
*(Fill in the real provisional number from your filing receipt; if no provisional was
actually filed for this invention, replace this section with "Not applicable.")*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to confidence estimation for artificial-intelligence
verification systems, and more particularly to a runtime pipeline that transforms a
self-reported model confidence into a calibrated confidence score while asserting that the
transformation possesses specified, machine-checked structural properties.

**The problem.** An artificial-intelligence system that produces an answer commonly emits a
confidence value. When a large language model states a numeric confidence — for example
"ninety percent confident" — that value is a self-report rather than a measured frequentist
probability: there is no guarantee that, among answers reported at that level, the
corresponding fraction is in fact correct. Where a calibration transformation is nonetheless
applied to such a self-report, a further difficulty arises: the system typically provides no
guarantee that the transformation is well behaved. Specifically, three failure modes remain
unaddressed at runtime. First, the transformed value may fall outside the open unit interval,
so that it is not a valid probability. Second, the transformation may invert order — a higher
raw input mapping to a lower transformed output — so that the reported confidence no longer
tracks the underlying signal. Third, where a deterministic reconciliation layer adjusts the
confidence in response to the outcome of an audit (for example, lowering confidence when an
auditing pass detects a defect), there is typically no guarantee that such an adjustment can
only lower, and never raise, the confidence. A confidence estimate that silently violates any
of these three properties can present a confident-but-wrong result to a downstream
decision-maker. There is a need for a confidence-calibration pipeline whose boundedness,
order-preservation, and conservatism are not merely assumed but are established by machine
checking and asserted at the point of computation.

### Brief Summary of the Invention

A verification engine performs multiple passes over a candidate answer (for example, a
drafting pass followed by one or more independent auditing passes) and obtains a raw
confidence value on a bounded numeric scale. A deterministic reconciliation layer first
applies one or more rule-based caps, each of which replaces the running confidence with the
minimum of the running confidence and a cap value associated with a triggered audit outcome,
so that an audit finding can only lower the confidence. The capped confidence is then mapped
through a parametric sigmoidal calibration transformation whose two parameters are fitted
offline against a labeled evaluation set and loaded deterministically at runtime, the
calibrated value estimating the probability that the engine's verdict is correct given the
reported raw value. A trustworthiness gate passes the raw confidence through unchanged, and
marks it uncalibrated, whenever the fit does not meet stated sufficiency criteria, so the
system never manufactures precision it cannot support. Critically, the pipeline is constructed
so that the boundedness of the calibrated value within the open unit interval, the strict
order-preservation of the calibration transformation under a stated parameter condition, and
the conservatism of each cap are properties that have been machine-checked in a proof
assistant; the pipeline asserts these properties as it computes. The technical effect is a
runtime confidence whose structural correctness is verified rather than presumed.

### Brief Description of the Several Views of the Drawing

- FIG. 1 is a block diagram of a multi-pass verification engine, a deterministic
  reconciliation (cap) layer, a sigmoidal calibration stage, and a trustworthiness gate.
- FIG. 2 is a flowchart of the runtime cap-then-calibrate method, including the
  trustworthiness branch that passes raw confidence through.
- FIG. 3 illustrates the three machine-checked properties — boundedness within (0,1),
  strict monotonicity of the calibration transform, and conservatism of each cap (min).
- FIG. 4 is a diagram of the offline fitting of the two calibration parameters against a
  labeled evaluation set and their deterministic loading at runtime.
- FIG. 5 is a diagram of an optional embodiment in which the loaded calibration parameters
  are incorporated into a content-addressed configuration identifier.

### Detailed Description of the Invention

The following describes embodiments in sufficient detail to enable a person of ordinary skill
to make and use the invention, and discloses the best mode contemplated.

**System context (FIG. 1).** A verification engine produces a candidate answer to a query and,
through two or more passes (in the implemented embodiment, a drafting pass that produces a
candidate thesis and one or more independent auditing passes that test the candidate against
supporting authority and citation validity), emits a raw confidence value `r` on a bounded
integer scale, here `r ∈ [0, 100]`. The raw value is the model's self-report and is treated as
untrusted. Downstream of the engine sit, in order: a deterministic reconciliation (cap) layer,
a sigmoidal calibration stage, and a trustworthiness gate that decides whether the calibrated
value or the raw value is surfaced.

**Definitions of variables and constants.**
- `r` — the raw confidence (model self-report), clamped to the integer range `[0, 100]` by a
  clamp operation `clamp(n) = max(0, min(100, round(n)))`.
- `c` — the running confidence inside the cap layer; initialized to `clamp(r)`.
- `cap_value` — a numeric cap associated with a particular audit outcome; in the implemented
  embodiment the cap applied when any auditing pass returns a "fail" outcome is `84`, and the
  cap applied when a cited authority is determined to be no longer good law is `80`. (In an
  illustrative reconciliation model used for the formal development, example cap values of
  `40` for an audit failure and `60` for a good-law flag are used; the cap values are
  configuration parameters and are not themselves claimed.)
- `σ(z)` — the standard logistic (sigmoid) function, `σ(z) = 1 / (1 + exp(−z))`.
- `A`, `B` — the two real-valued calibration parameters of the transformation
  `calibrated(x) = σ(A · x + B)`, fitted offline (see below) and loaded at runtime.
- `n` — the number of labeled samples used to produce the fit; `positives` — the number of
  those samples whose binary outcome is positive.
- `trustworthy` — a boolean recorded with the fit indicating whether the fit meets stated
  sufficiency criteria (see "Trustworthiness gate").

**Deterministic reconciliation / cap layer (FIG. 2).** The cap layer applies, in sequence,
zero or more rule-based caps. Each cap, when its triggering condition holds, performs

```
c ← min(c, cap_value)
```

Because each cap is a minimum against a constant, it can only lower `c` or leave it unchanged;
it can never raise it. In the implemented embodiment the rules are: if any auditing pass
returns a "fail" outcome, apply the agent-fail cap; if any cited authority is determined to be
no longer good law, apply the bad-law cap. The result is re-clamped to `[0, 100]`. The cap
layer runs to completion before any calibration is applied — the ordering is **cap-then-
calibrate, never calibrate-then-cap** — so that the calibration is always applied to a
confidence that already reflects the conservative audit adjustments.

**Sigmoidal calibration stage.** The capped confidence is mapped through

```
calibrated(x) = σ(A · x + B),   σ(z) = 1 / (1 + exp(−z))
```

The calibrated value estimates `P(verdict correct | model reported x)`. To avoid floating-point
overflow at extreme arguments, the sigmoid is evaluated by a numerically stable two-branch
form equivalent to the definition:

```
if z ≥ 0:  let e = exp(−z);  return 1 / (1 + e)
else:      let e = exp(z);   return e / (1 + e)
```

Both branches compute `σ(z)` exactly; the branch on the sign of `z` ensures the exponential is
always evaluated at a non-positive argument, bounding it in `(0, 1]`.

**Offline fitting of (A, B) (FIG. 4).** The two parameters `A` and `B` are fitted offline,
not at runtime. The fit is produced from a labeled evaluation set of `(x, outcome)` pairs,
where `x` is the (capped) raw confidence recorded for an engine run and `outcome` is the
binary label "did the engine's verdict match the expected verdict?". In the implemented
embodiment the parameters are obtained by regularized maximum-likelihood estimation of the
logistic model, optimized by Newton's method on the negative log-likelihood with smoothed
targets `t⁺ = (N⁺ + 1)/(N⁺ + 2)` and `t⁻ = 1/(N⁻ + 2)` (which prevent the parameters from
being driven to infinity in regions lacking one class), a small L2 regularization term
(λ = 1e-6) to keep the Hessian invertible, and a backtracking line search to guarantee a
monotone improvement of the objective each step. The resulting `(A, B)`, together with `n`,
`positives`, the observed score range, the `trustworthy` flag, and the mean training
log-loss, are serialized to a configuration file. At runtime the system only loads this file;
it performs no live model calls and uses no clock, so the calibration step is deterministic.

**Trustworthiness gate.** A fit is marked `trustworthy` only when it satisfies stated
sufficiency criteria — in the implemented embodiment, at least a minimum number of labeled
samples (`n ≥ 20`), at least a minimum number of positive outcomes (`positives ≥ 3`), and the
presence of at least one sample of each class. If no fit file is present, or the loaded fit is
not `trustworthy`, the pipeline does not apply the calibration: it passes the raw (capped)
confidence through unchanged and labels the result "uncalibrated", recording the basis (for
example, the sample counts). This gate ensures the system never reports a calibrated
probability that the available data cannot support.

**Machine-checked properties (FIG. 3, proof layer).** The pipeline is constructed so that the
following properties are established by machine checking in a proof assistant (Isabelle/HOL in
the implemented embodiment), with no admitted (`sorry`) steps:

| Identifier | Formal statement | Meaning |
|---|---|---|
| CAL1 (bounded) | `0 < σ(z) < 1` for all real `z`; hence `0 < σ(A·x+B) < 1` | the calibrated value is always a valid probability in the open unit interval |
| CAL2 (monotone) | `A > 0 ∧ x < y ⟹ σ(A·x+B) < σ(A·y+B)` | when `A > 0`, a higher raw input yields a strictly higher calibrated output (no inversion) |
| CAL3 (conservative) | `apply_cap(raw, cap_value) = min(raw, cap_value) ≤ raw`; and composition of caps preserves `≤ raw` | each cap, and any sequence of caps, can only lower the confidence |

In the implemented embodiment these correspond to the machine-checked theorems
`sigmoid_pos` (`0 < σ z`), `sigmoid_lt_one` (`σ z < 1`), `sigmoid_strict_mono`
(`x < y ⟹ σ x < σ y`), `platt_bounded` (`0 < σ(A·x+B) < 1`), `platt_monotone`
(`A > 0 ∧ x < y ⟹ σ(A·x+B) < σ(A·y+B)`), `cap_conservative` (`min(raw, cap) ≤ raw`),
`caps_monotone` (composed caps remain `≤ raw`), and `pipeline_bounded` (the full
raw→capped→calibrated output lies in `(0,1)`). At runtime, the pipeline asserts these
properties hold for the computation it performs — for example, by asserting that `A > 0`
(the condition under which monotonicity is guaranteed) for the loaded fit before relying on
order-preservation, and by surfacing, with the calibrated value, an indication that the
boundedness, monotonicity, and conservatism properties are the machine-checked properties of
the pipeline.

**Worked example (best mode).** A legal-answer verification engine receives a query, drafts a
candidate thesis, and runs independent auditing passes. Suppose the engine's self-reported raw
confidence is `r = 90`, one auditing pass returns "fail" (a draft claim rested on an
unsupported citation), and a cited authority is determined to be no longer good law. The cap
layer computes `c = clamp(90) = 90`, then `c ← min(90, 84) = 84` (agent-fail cap), then
`c ← min(84, 80) = 80` (bad-law cap), and re-clamps to `80`. A trustworthy fit is loaded with
`A = −0.0529…`, `B = 6.930…` (`n = 40`, `positives = 36`). Because this fit has `A < 0`, the
monotonicity precondition `A > 0` does not hold for this particular fitted parameter set, and
the system surfaces the calibrated value while honestly reporting that order-preservation is
guaranteed only under `A > 0`; the calibrated value is `σ(A·80 + B) = σ(−0.0529·80 + 6.930) =
σ(2.698…) ≈ 0.937`, i.e. about 94%, which is then re-clamped to the surfaced integer scale and
accompanied by its basis string. Had the loaded fit not been trustworthy (for example
`n < 20`), the pipeline would instead have surfaced the capped raw value `80` labeled
"uncalibrated". The best mode is: a two-or-more-pass verification engine; a cap-then-calibrate
ordering; the two-parameter sigmoidal transform with parameters fitted offline by regularized
maximum-likelihood and loaded deterministically; a trustworthiness gate that passes raw
through when the fit is insufficient; and machine-checked boundedness, monotonicity (under
`A > 0`), and cap-conservatism asserted at runtime.

**Optional content-addressed configuration embodiment (FIG. 5).** In an optional embodiment,
the loaded calibration parameters `(A, B)` are incorporated into a content-addressed
configuration identifier (a hash over a canonical serialization of the effective
configuration), such that runs performed under different calibration fits produce different
identifiers and are therefore distinguishable and re-derivable. This binding is
**tamper-evident, not tamper-proof**: it makes a change to the calibration configuration
detectable to a party that re-derives the identifier, under the standard cryptographic
hypothesis that the underlying hash is collision-resistant; it does not prove the hardness of
any particular hash function and it assumes a **single-writer** provenance discipline for the
configuration record. This embodiment is optional and is not required to practice the
calibration pipeline of the independent claims.

**Scope and limitations (honest disclosure).**
- The two-parameter sigmoidal (logistic) calibration transformation is a classical technique
  (sigmoidal/Platt-form scaling, Platt 1999) and is **not claimed** as such; what is claimed
  is the specific applied combination of the cap-then-calibrate runtime pipeline, the
  trustworthiness gate, and the assertion of machine-checked boundedness, monotonicity, and
  conservatism for the pipeline. Maximum-likelihood logistic fitting, Newton's method, and
  numerically stable sigmoid evaluation are likewise individually known and are not claimed in
  isolation.
- In the implemented embodiment the fit is trained on a SYNTHETIC evaluation set; the
  `trustworthy` flag signals when too few labeled samples exist for the fit to be
  statistically meaningful, in which case the raw confidence passes through uncalibrated.
- The machine-checked proofs cover the MATHEMATICAL properties of the sigmoid function and the
  cap rules (boundedness, strict monotonicity under `A > 0`, and `min`-conservatism); they do
  NOT prove that the fitted parameters `(A, B)` are correct or well-calibrated for any
  particular domain.
- The conservatism property (CAL3) proves only that caps can only lower confidence; it does
  NOT prove that the cap values are correctly calibrated to the actual error rate of the
  auditing passes.
- Any alignment of the formal-verification methodology or assurance notation with external
  frameworks (for example, assurance-case notations or program conventions) is alignment for
  interpretability only and is **not a certification** by any such body; the proofs hold only
  under their stated mathematical assumptions.
- The calibration is domain-general (for example, federal U.S. law in the implemented
  embodiment); jurisdictional specialization is outside scope.

### Claims

What is claimed is:

1. A method for producing a calibrated confidence in an artificial-intelligence verification
   engine, the method comprising: obtaining, from a verification engine that performs two or
   more passes over a candidate answer, a raw confidence value on a bounded numeric scale;
   applying, by a deterministic reconciliation layer, one or more rule-based caps in which
   each triggered cap replaces a running confidence with the minimum of the running confidence
   and a cap value associated with a triggered audit outcome, such that the reconciliation
   layer can only lower the running confidence relative to the raw confidence value; after the
   applying, mapping the running confidence through a parametric sigmoidal calibration
   transformation `σ(A·x + B)`, where `σ` is a logistic function and `A` and `B` are
   parameters fitted offline against a labeled evaluation set and loaded deterministically at
   runtime, to produce a calibrated confidence estimating a probability that a verdict of the
   verification engine is correct given the raw confidence value; and outputting the
   calibrated confidence together with an indication that the calibrated confidence is bounded
   within an open unit interval, that the calibration transformation is order-preserving under
   a stated parameter condition, and that each cap of the reconciliation layer is
   conservative, said boundedness, order-preservation, and conservatism being properties that
   have been machine-checked in a proof assistant.

2. The method of claim 1, wherein the one or more rule-based caps are applied before the
   mapping through the calibration transformation, such that the calibration transformation is
   applied to a confidence that already reflects the caps.

3. The method of claim 1, further comprising determining whether the loaded fit satisfies a
   trustworthiness criterion comprising a minimum number of labeled samples, a minimum number
   of positive-outcome samples, and a presence of at least one sample of each class, and, when
   the trustworthiness criterion is not satisfied, omitting the mapping and outputting the
   running confidence labeled as uncalibrated.

4. The method of claim 1, wherein the logistic function is evaluated by a numerically stable
   computation that selects, based on a sign of the argument `A·x + B`, between a first
   expression `1/(1 + exp(−z))` for a non-negative argument and a second expression
   `exp(z)/(1 + exp(z))` for a negative argument, both expressions computing the same value.

5. The method of claim 1, wherein the stated parameter condition under which the calibration
   transformation is order-preserving is `A > 0`, and wherein the machine-checked properties
   comprise a theorem that `0 < σ(A·x + B) < 1` for all real `x`, a theorem that `A > 0` and
   `x < y` imply `σ(A·x + B) < σ(A·y + B)`, and a theorem that the minimum of a confidence and
   a cap value is at most the confidence.

6. The method of claim 1, wherein the parameters `A` and `B` are fitted offline by regularized
   maximum-likelihood estimation of a logistic model optimized by Newton's method on a
   negative log-likelihood using smoothed targets and a backtracking line search, and are
   serialized together with a count of labeled samples, a count of positive outcomes, and a
   trustworthiness flag.

7. The method of claim 1, wherein the one or more rule-based caps comprise a first cap applied
   when an auditing pass of the verification engine returns a failure outcome and a second cap
   applied when a cited authority is determined to be no longer good law, and wherein the
   running confidence is re-clamped to the bounded numeric scale after the caps are applied.

8. The method of claim 1, wherein the mapping is performed at runtime without a live model
   call and without reference to a clock, such that the production of the calibrated confidence
   is deterministic given the running confidence and the loaded parameters.

9. The method of claim 1, further comprising asserting, before relying on order-preservation
   of the calibration transformation, that the loaded parameter `A` satisfies the stated
   parameter condition.

10. The method of claim 1, further comprising incorporating the loaded parameters `A` and `B`
    into a content-addressed configuration identifier computed over a canonical serialization
    of an effective configuration, such that a run performed under a different fit produces a
    different identifier, the incorporating providing a tamper-evident record under a
    hypothesis that an underlying hash is collision-resistant and under a single-writer
    provenance discipline.

11. The method of claim 1, wherein the calibrated confidence is output accompanied by a basis
    indication identifying the labeled evaluation set and a count of labeled samples used to
    produce the fit.

12. The method of claim 1, wherein the verification engine comprises a drafting pass producing
    a candidate thesis and one or more independent auditing passes that test the candidate
    thesis against supporting authority and citation validity, and wherein the raw confidence
    value is a self-report of the verification engine.

13. The method of claim 1, wherein the labeled evaluation set comprises pairs each of a
    confidence value and a binary outcome indicating whether a verdict of the verification
    engine matched an expected verdict.

14. A system for producing a calibrated confidence in an artificial-intelligence verification
    engine, the system comprising one or more processors and memory storing instructions that,
    when executed, cause the system to perform the method of claim 1.

15. The system of claim 14, wherein the instructions further cause the system to omit the
    mapping and output the running confidence labeled as uncalibrated when a loaded fit does
    not satisfy a trustworthiness criterion comprising a minimum number of labeled samples, a
    minimum number of positive-outcome samples, and a presence of at least one sample of each
    class.

16. The system of claim 14, wherein the instructions further cause the system to apply the one
    or more rule-based caps before mapping the running confidence through the calibration
    transformation and to re-clamp the running confidence to the bounded numeric scale after
    the caps are applied.

17. A non-transitory computer-readable medium storing instructions that, when executed by one
    or more processors, cause the one or more processors to perform the method of claim 1.

18. The non-transitory computer-readable medium of claim 17, wherein the instructions further
    cause the one or more processors to evaluate the logistic function by a numerically stable
    computation that selects, based on a sign of the argument, between `1/(1 + exp(−z))` and
    `exp(z)/(1 + exp(z))`.

### Abstract of the Disclosure

A runtime pipeline transforms a self-reported confidence of a multi-pass artificial-
intelligence verification engine into a calibrated confidence whose structural correctness is
machine-checked. A deterministic reconciliation layer first applies rule-based caps, each
replacing a running confidence with the minimum of that confidence and a cap value triggered
by an audit outcome, so the layer can only lower confidence. The capped confidence is then
mapped through a two-parameter sigmoidal transformation whose parameters are fitted offline
against a labeled evaluation set and loaded deterministically, yielding an estimate of the
probability that the engine's verdict is correct. A trustworthiness gate passes the raw
confidence through, marked uncalibrated, when the fit is statistically insufficient. The
pipeline outputs the calibrated confidence together with an indication that boundedness within
the open unit interval, order-preservation of the transformation under a stated parameter
condition, and conservatism of each cap are properties machine-checked in a proof assistant.

---

## PART B — DRAWINGS (draft as black-and-white line art; ~5 sheets)

- **FIG. 1** Block diagram: multi-pass verification engine (drafting pass + auditing passes →
  raw confidence) → deterministic reconciliation/cap layer → sigmoidal calibration stage →
  trustworthiness gate → output. Label the loaded fit `(A, B)`.
- **FIG. 2** Flowchart of the runtime method: obtain raw `r` → clamp → apply caps
  (`c ← min(c, cap_value)`) → re-clamp → trustworthy? → (yes) map through `σ(A·x+B)` /
  (no) pass raw through labeled "uncalibrated" → output with property indication.
- **FIG. 3** The three machine-checked properties: CAL1 boundedness `0 < σ < 1`; CAL2 strict
  monotonicity of `σ(A·x+B)` under `A > 0`; CAL3 cap conservatism `min(raw, cap) ≤ raw`.
- **FIG. 4** Offline fitting: labeled `(x, outcome)` set → regularized maximum-likelihood
  Newton fit with smoothed targets → serialized fit `(A, B, n, positives, trustworthy)` →
  deterministic runtime load.
- **FIG. 5** Optional embodiment: `(A, B)` folded into a content-addressed configuration
  identifier; different fit → different identifier.

Total drawing sheets: 5. Suggested figure for publication: **FIG. 1**.

---

## PART C — APPLICATION DATA SHEET (PTO/AIA/14) DATA
- **Title:** RUNTIME CONFIDENCE-CALIBRATION PIPELINE FOR A MULTI-PASS ARTIFICIAL-INTELLIGENCE VERIFICATION ENGINE ASSERTING MACHINE-CHECKED MONOTONICITY, BOUNDEDNESS, AND CONSERVATISM PROPERTIES
- **Inventor:** James Michael Collins — residence: Russellville, Arkansas, USA; mailing: 3509 E 4th St, Russellville, AR 72802, USA
- **Applicant:** inventor (or Guardian Posse, LLC if assignment executed)
- **Attorney docket no.:** GP-NP-08
- **Domestic benefit:** Provisional 63/XXX,XXX filed 2026-06-22 (confirm or set "none")
- **Drawing sheets:** 5 · **Suggested figure for publication:** FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD  *(prosecution support — DO NOT file in the spec)*

**§101 eligibility — HIGH risk (mathematical).** The calibration transformation `σ(A·x + B)`
is, standing alone, a mathematical concept, and the boundedness/monotonicity/conservatism
results are, standing alone, mathematical facts about that concept; the bounds and the formula
**alone are not patentable**. The eligibility argument therefore rests not on the math but on
the specific applied **system**: a runtime pipeline that (i) takes the self-report of a
multi-pass verification engine, (ii) runs a deterministic cap-then-calibrate reconciliation in
a fixed order, (iii) gates the calibration behind a trustworthiness criterion that suppresses
unsupported precision (pass-through-when-insufficient), and (iv) asserts, at the point of
computation, that the pipeline's boundedness, order-preservation (under `A > 0`), and
cap-conservatism are properties that have been machine-checked in a proof assistant. Under
Step 2A prong 2, this integrates any abstract idea into a practical application — a concrete
improvement to confidence-reporting technology for AI verification systems, producing a
specific technical effect (a runtime confidence that cannot silently fall outside `(0,1)`,
cannot silently invert order under the asserted condition, and cannot be silently raised by an
audit adjustment). Under Step 2B, the inventive concept is precisely this combination of
runtime assertion of machine-checked structural properties with the cap-then-calibrate
ordering and the trustworthiness gate — significantly more than applying a logistic formula.
PART D states honestly that the formula alone is ineligible; the eligible matter is the system
that computes, gates, and asserts it. Claims should foreground the concrete pipeline,
ordering, gate, and runtime assertion, never the bare transformation.

**Controlling legal authorities (quoted).**

*35 U.S.C. § 101 — Inventions patentable.* "Whoever invents or discovers any new and useful
process, machine, manufacture, or composition of matter, or any new and useful improvement
thereof, may obtain a patent therefor, subject to the conditions and requirements of this
title." The judicial exception (Alice, 573 U.S. at 216): "Laws of nature, natural phenomena,
and abstract ideas are not patentable."

*35 U.S.C. § 103 — Conditions for patentability; non-obvious subject matter.* "A patent for a
claimed invention may not be obtained, notwithstanding that the claimed invention is not
identically disclosed as set forth in section 102, if the differences between the claimed
invention and the prior art are such that the claimed invention as a whole would have been
obvious before the effective filing date of the claimed invention to a person having ordinary
skill in the art to which the claimed invention pertains. Patentability shall not be negated by
the manner in which the invention was made."

*35 U.S.C. § 112(a) — written description / enablement / best mode* (relevant because this
packet's Detailed Description recites the cap-then-calibrate ordering, the numerically stable
sigmoid evaluation, the offline regularized-maximum-likelihood fit, and the best mode at the
worked example): "The specification shall contain a written description of the invention, and
of the manner and process of making and using it, in such full, clear, concise, and exact
terms as to enable any person skilled in the art to which it pertains, or with which it is most
nearly connected, to make and use the same, and shall set forth the best mode contemplated by
the inventor or joint inventor of carrying out the invention."

*Alice step one (Enfish, 822 F.3d at 1335-36).* The Alice inquiry "asks whether the focus of
the claims is on the specific asserted improvement in computer capabilities … or, instead, on a
process that qualifies as an 'abstract idea' for which computers are invoked merely as a tool."
Here the focus is a *specific technical improvement* to AI confidence-reporting technology — a
runtime pipeline whose output cannot silently fall outside the open unit interval `(0,1)`,
cannot silently invert order under the asserted `A > 0` condition, and cannot be silently raised
by an audit adjustment — not the logistic formula in the abstract. The concrete operations
(cap-then-calibrate reconciliation in a fixed order, the trustworthiness pass-through gate, and
the runtime assertion of machine-checked boundedness/monotonicity/conservatism) are the asserted
improvement, so the claims are not directed to an abstract idea at step one.

*Alice step two (Alice/Mayo).* Were the claims treated as directed to a mathematical concept,
step two is "a search for an 'inventive concept'—i.e., an element or combination of elements
that is 'sufficient to ensure that the patent in practice amounts to significantly more than a
patent upon the [ineligible concept] itself.'" (Alice, 573 U.S. at 217-18.) Per Mayo, 566 U.S.
at 72, "to transform an unpatentable law of nature into a patent-eligible application of such a
law, one must do more than simply state the law of nature while adding the words 'apply it.'"
The *specific applied combination* here — the deterministic cap-then-calibrate ordering, the
trustworthiness gate that suppresses unsupported precision, and the runtime assertion that the
pipeline's machine-checked structural properties hold for the computation actually performed —
is the inventive concept and is "significantly more" than stating a sigmoid and adding "apply
it." Honesty controls: as stated above, the calibration formula `σ(A·x + B)` and the
boundedness/monotonicity/conservatism results, **standing alone, are not patentable under § 101**;
the patentable matter is the SYSTEM that computes, gates, asserts, and acts on those properties.

*DDR Holdings, 773 F.3d at 1257.* The claimed solution is "necessarily rooted in computer
technology in order to overcome a problem specifically arising in the realm of computer
networks" — the failure mode addressed (a deployed AI verification engine emitting a
self-reported confidence that may be silently out of range, order-inverted, or upward-adjusted
by an audit) arises only in the operation of such computer systems, and the runtime
assert-machine-checked-properties pipeline is a computer-rooted remedy, not a pen-and-paper
calculation.

*Graham v. John Deere, 383 U.S. at 17-18* (the factual inquiries, integrated with the Graham
analysis set out below — not repeated): "Under § 103, the scope and content of the prior art are
to be determined; differences between the prior art and the claims at issue are to be
ascertained; and the level of ordinary skill in the pertinent art resolved. Against this
background, the obviousness or nonobviousness of the subject matter is determined. Such
secondary considerations as commercial success, long felt but unsolved needs, failure of
others, etc., might be utilized to give light to the circumstances surrounding the origin of the
subject matter sought to be patented." The four-factor record is developed immediately below;
consistent with the honesty rule, the secondary-considerations factor is "none established to
date," and long-felt need is raised only as the unaddressed technical gap, not as market success.

*KSR Int'l v. Teleflex, 550 U.S. at 416.* "The combination of familiar elements according to
known methods is likely to be obvious when it does no more than yield predictable results."
This invention does **more** than yield predictable results: binding a machine-checked proof of
the cap and calibration properties to a deterministic cap-then-calibrate runtime pipeline and
then *asserting those proved properties at the moment of computation* (including checking the
`A > 0` precondition before relying on monotonicity, and passing raw confidence through when the
fit is untrustworthy) is the non-predictable step that closes a specific failure mode the
separate elements — a calibration formula, a proof assistant, and a confidence pipeline — leave
open when kept apart.

**§103 Graham analysis.**
1. *Scope/content of prior art:* sigmoidal/Platt-form calibration of classifier scores
   (Platt 1999, applied to support vector machines); temperature scaling for neural-network
   calibration (Guo et al. 2017); calibration/evaluation benchmarks for legal AI
   (LegalBench / HELM-style legal evaluation); commercial legal-AI assistants with no
   published calibration methodology; proof assistants (e.g., Isabelle/HOL) for machine-checked
   mathematics generally.
2. *Differences:* the cited calibration techniques fit and apply a transformation but do not
   prove, by machine checking, that the transformation as applied is bounded and
   order-preserving, do not pair it with a formally conservative cap layer in a fixed
   cap-then-calibrate order, do not gate it behind a trustworthiness pass-through, and do not
   assert these machine-checked properties at runtime for a multi-pass AI verification engine.
   The benchmarks measure calibration but supply no methodology. The commercial assistants
   publish no calibration and no formal guarantees. Proof assistants prove mathematics but are
   not, in the art, wired into a production AI confidence pipeline that asserts the proved
   properties at the moment of computation.
3. *Level of ordinary skill:* a practitioner in applied machine learning / AI systems
   engineering with working knowledge of probability calibration and familiarity with formal
   verification tools.
4. *Secondary considerations:* none established to date; may be supported later by adoption or
   third-party reliance evidence. A long-felt-but-unaddressed-need argument is available on the
   technical gap — deployed AI confidence reports are self-reports with no runtime guarantee of
   boundedness, order-preservation, or audit-conservatism — but it should be asserted as the
   unaddressed failure mode, not as market success.

**Why non-obvious (KSR-proof).** The closest art applies a calibration transformation and
trusts that it behaves; it treats boundedness and monotonicity as assumed background facts and
keeps any formal proof (if performed at all) divorced from the runtime. The non-predictable
step here is to bind three things the art keeps separate — (a) a machine-checked proof that the
calibration and cap operations possess specific structural properties, (b) a deterministic
cap-then-calibrate runtime pipeline for a multi-pass verification engine, and (c) a runtime
assertion that those very proved properties hold for the computation being performed (including
checking the `A > 0` precondition before relying on monotonicity, and passing raw through when
the fit is untrustworthy) — so that the system's confidence is *verified-correct-by-
construction* rather than presumed. This closes the specific failure mode (a silently invalid,
inverted, or upward-adjusted confidence) that the separate elements leave open. The
examiner/attorney inquiry to anticipate: whether wiring a known calibration formula to a known
proof assistant is an obvious combination — distinguish on the runtime assertion of the
machine-checked properties, the fixed cap-then-calibrate conservatism ordering, and the
trustworthiness pass-through, none of which is suggested by simply calibrating scores. The
classical logistic transform (Platt 1999) is expressly **not claimed**; only the applied
combination is.

---

## PART E — IDS REFERENCES (file as PTO/SB/08; expand with your own ppubs.uspto.gov search)
- John C. Platt, "Probabilistic Outputs for Support Vector Machines and Comparisons to
  Regularized Likelihood Methods," in *Advances in Large Margin Classifiers* (A. Smola,
  P. Bartlett, B. Schölkopf, D. Schuurmans, eds.), MIT Press, 1999, pp. 61–74 (NPL — attach
  copy). *Classical calibration technique; not claimed.*
- Chuan Guo, Geoff Pleiss, Yu Sun, Kilian Q. Weinberger, "On Calibration of Modern Neural
  Networks," Proceedings of the 34th International Conference on Machine Learning (ICML 2017),
  PMLR vol. 70, pp. 1321–1330, 2017 (NPL — attach copy).
- Neel Guha et al., "LegalBench: A Collaboratively Built Benchmark for Measuring Legal
  Reasoning in Large Language Models," Advances in Neural Information Processing Systems 36
  (NeurIPS 2023), 2023 (NPL — attach copy); and Percy Liang et al., "Holistic Evaluation of
  Language Models (HELM)," Transactions on Machine Learning Research, 2023 (NPL — attach copy).
  *Confirm exact venue/year and add any further legal-AI benchmarking literature (search & add).*
- Tobias Nipkow, Lawrence C. Paulson, Markus Wenzel, "Isabelle/HOL — A Proof Assistant for
  Higher-Order Logic," Lecture Notes in Computer Science vol. 2283, Springer, 2002 (NPL —
  attach copy); identify the specific Isabelle edition used for the
  `formal/LegalVerify/Calibration_Properties.thy` development (search & add).
- Literature/patents on confidence calibration and reliability diagrams for machine-learning
  classifiers (search & add).
- **Applicant's own public disclosure (NPL — attach capture + date):** the live Verified Legal
  AI demo page at `https://kojie.works/verified-legal-ai/demo` (canonical app
  `https://kojie.works/verified-legal-ai/`) showing the calibrated confidence score with a
  patent marker, and the Guardian Posse / Energration monorepo describing the Platt-form
  calibration applied to multi-pass LLM legal verification, the Isabelle/HOL CAL1/CAL2/CAL3
  theorems (`formal/LegalVerify/Calibration_Properties.thy`), and the conservative
  reconciliation layer, first publicly disclosed/deployed 2026-06-20 (see the invention's public
  disclosure log; bar date 2027-06-20 under 35 U.S.C. § 102(b)(1)(B)). Capture a dated
  PDF/screenshot on filing day; the 35 U.S.C. § 102(b)(1)(A) grace period applies but the
  disclosure must still be listed in the IDS.

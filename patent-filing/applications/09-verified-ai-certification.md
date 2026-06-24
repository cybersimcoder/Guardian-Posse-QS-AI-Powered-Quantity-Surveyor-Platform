# Non-Provisional Utility Application Packet — #09 Verified AI Confidence Certification

> Source disclosure: `inventions/09-formal-ai-confidence-certification.md`. Honesty rules
> per `_TEMPLATE.md`. This packet is filing-preparation assistance, not legal advice.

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
DOMAIN-AGNOSTIC PROTOCOL AND MACHINE-CHECKED PARENT-THEOREM LIBRARY FOR ISSUING A FORMALLY VERIFIED CONFIDENCE CERTIFICATE BINDING AN AI CONFIDENCE PIPELINE TO PROVED BOUNDEDNESS, MONOTONICITY, AND CONSERVATISM PROPERTIES

### Cross-Reference to Related Applications
This application claims the benefit of U.S. Provisional Application No. 63/XXX,XXX, filed
June 22, 2026, the entire disclosure of which is incorporated herein by reference.
*(Fill in the real provisional number from your filing receipt; if no provisional was
actually filed for this invention, replace this section with "Not applicable.")*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to assurance of artificial-intelligence confidence
outputs, and more particularly to a domain-agnostic protocol by which an AI system's
post-model confidence pipeline is bound to a machine-checked formal proof that the confidence
output satisfies stated mathematical properties, and to a parent-theorem library and typed
interface that a domain-specific system instantiates to obtain a machine-checkable
certificate.

**The problem.** An AI system that makes a consequential decision — for example in legal
reasoning, energy-grid management, nuclear-safety screening, talent selection, or defense
contracting — produces a confidence or certainty score. A score may be self-reported by the
model, or post-processed by a statistical calibration function fitted on evaluation data, or
accompanied by a proof written for one particular system. Each of these leaves a specific
gap. A self-reported score carries no guarantee that it is a valid probability or that it
behaves consistently as the underlying classifier becomes more or less confident. A
statistically calibrated score has been evaluated empirically but is not accompanied by a
mathematical demonstration that the calibration transform is well-behaved — for instance, that
it can never emit a degenerate value of exactly zero or one, that it never inverts (so that a
classifier more confident about a correct answer can paradoxically receive a lower score), or
that a downstream reconciliation or audit step can only lower and never silently raise the
score. A proof written for one system, even if rigorous, does not transfer to another domain
and cannot be reused or stacked. There is consequently a need for a mechanism by which a
confidence pipeline in any domain can carry a machine-checkable artifact — one that a checker,
rather than a human reviewer, validates — establishing that the pipeline's output is always a
valid probability, is order-preserving in the underlying score, and is never inflated by a
reconciliation step, and by which a domain-specific system can inherit such an artifact from a
single proved parent construction rather than re-proving everything from scratch.

### Brief Summary of the Invention

A confidence pipeline is structured as the composition of a conservative cap function and a
calibration transform, and is bound to a parent-theorem library, machine-checked in a proof
assistant, that proves three properties of that composition in a completely domain-free
setting: that the calibrated output always lies strictly between zero and one
(probability-validity), that the output strictly increases with the underlying score when the
calibration slope is positive (monotonicity), and that the cap function can only lower, never
raise, the value it receives, with composed caps remaining conservative (conservatism). A
certification protocol specifies how a domain-specific system obtains a certificate: it
implements a calibration function matching a typed interface signature, supplies offline-fitted
parameters, documents its cap rules, imports the parent library into a domain theory, states a
domain instantiation theorem discharged by reference to the parent's typed-interface theorem,
and submits the resulting theory file and its successful checker build log as the
machine-checked certificate. Because the build log is accepted by the proof checker only when
every claimed property follows from the axioms by valid inference, the certificate is a checked
artifact rather than an asserted argument, and a domain system inherits the three properties by
instantiation rather than by re-derivation.

### Brief Description of the Several Views of the Drawing

- FIG. 1 is a block diagram of the confidence pipeline (raw score → conservative cap →
  calibration transform → certified confidence) and the parent-theorem library and typed
  interface to which it is bound.
- FIG. 2 is a flowchart of the certification protocol by which a domain-specific system obtains
  a machine-checked certificate.
- FIG. 3 illustrates the parent–child instantiation relationship, showing how a domain theory
  imports the parent library and discharges its domain instantiation theorem from the parent's
  typed-interface theorem.
- FIG. 4 illustrates the three certified properties: a probability-valid output strictly inside
  (0, 1), a monotone (non-inverting) mapping from score to certified confidence, and a cap step
  that only lowers confidence.

### Detailed Description of the Invention

The following describes embodiments in sufficient detail to enable a person of ordinary skill
to make and use the invention, and discloses the best mode contemplated.

**Notation and methodology note (honest disclosure).** Throughout, references to formal-methods
program rigor and to specific assurance-case or program conventions are used to describe
methodology and aspiration only. The construction is *aligned with*, and is **not certified
by**, any government program, agency, or assurance-case standard. In particular, the phrase
"the same proof infrastructure as a formally verified operating-system kernel" means that the
embodiment uses the Isabelle/HOL proof assistant — the proof assistant used to machine-check
the seL4 microkernel functional-correctness proof — and does **not** mean that any agency
(including DARPA) has reviewed, funded, or certified the present work. "DARPA-rigor" describes
the proof style and assistant, not a certification.

**Definitions of variables and constants.** The following symbols are used:

- `z` — a real-valued argument to the calibration transfer function.
- `sigmoid_gen(z)` — the logistic transfer function, defined as `1 / (1 + exp(-z))`.
- `A` — a real-valued calibration slope parameter, fitted offline.
- `B` — a real-valued calibration intercept parameter, fitted offline.
- `x` (also `raw`) — the raw classifier score input to the pipeline; its real-world meaning
  (legal-verdict confidence, radio-frequency signal-presence probability, criticality risk,
  match strength, etc.) is outside the scope of the proved properties.
- `threshold` (also `t`) — a real-valued cap threshold corresponding to a documented audit or
  reconciliation rule.
- `platt_gen(A, B, x)` — the calibration transform, defined as `sigmoid_gen(A * x + B)`.
- `cap_gen(raw, threshold)` — the conservative cap, defined as `min(raw, threshold)`.
- `cert_pipeline(A, B, threshold, raw)` — the typed interface for the certified pipeline,
  defined as `platt_gen(A, B, cap_gen(raw, threshold))`.

**System context (FIG. 1).** A domain AI system emits a raw score `x`. The confidence pipeline
applies, in order, the conservative cap `cap_gen(raw, threshold)` and then the calibration
transform `platt_gen(A, B, ·)`, producing a certified confidence value `c`. The exact
composition is fixed and is captured by the typed interface

```
cert_pipeline(A, B, threshold, raw) = platt_gen(A, B, cap_gen(raw, threshold))
                                    = sigmoid_gen(A * cap_gen(raw, threshold) + B)
```

The pipeline is bound to a parent-theorem library — in the implemented embodiment the
Isabelle/HOL theory `formal/LegalVerify/Calibration_Certification.thy` — which defines
`sigmoid_gen`, `platt_gen`, `cap_gen`, and `cert_pipeline` exactly as above and proves the
three properties below.

**The three certified properties (parent lemmas).** The parent library proves, in a domain-free
setting:

- *CERT1 — Probability-valid.* `0 < platt_gen(A, B, x) AND platt_gen(A, B, x) < 1` for all
  `A`, `B`, `x`. The calibrated output is always a strict probability and is never degenerate
  (never exactly 0 or 1). This is established by first proving the denominator `1 + exp(-z)` is
  strictly positive (since `exp(-z) > 0`), hence `sigmoid_gen(z) > 0`; and that the denominator
  exceeds 1, hence `sigmoid_gen(z) < 1`; the two combine to bound `platt_gen` in the open
  interval `(0, 1)`.
- *CERT2 — Monotone.* `A > 0 AND x < y ⟹ platt_gen(A, B, x) < platt_gen(A, B, y)`. A classifier
  more confident about a correct answer always receives a strictly higher certified score — no
  confidence inversions. This is established by proving `sigmoid_gen` is strictly increasing
  (`x < y ⟹ -x > -y ⟹ exp(-x) > exp(-y) ⟹ 1 + exp(-x) > 1 + exp(-y) ⟹` reciprocals invert the
  inequality), then composing with the strictly increasing linear map `x ↦ A*x + B` for
  `A > 0`.
- *CERT3 — Conservative.* `cap_gen(raw, threshold) ≤ raw` for all `raw`, `threshold`, since the
  cap is a minimum; and composed caps remain conservative: if `cap_gen(raw, t1) ≤ raw` and
  `cap_gen(cap_gen(raw, t1), t2) ≤ cap_gen(raw, t1)` then
  `cap_gen(cap_gen(raw, t1), t2) ≤ raw`. A reconciliation or audit step can therefore only
  lower confidence; an audit pass is never an excuse to raise a score.

**Master certification theorem and typed interface.** From CERT1 applied to the capped input,
the parent library proves the existence form
`∃ c. 0 < c AND c < 1 AND c = platt_gen(A, B, cap_gen(raw, threshold))`, and proves the
typed-interface theorem `0 < cert_pipeline(A, B, threshold, raw) AND
cert_pipeline(A, B, threshold, raw) < 1`. The typed-interface theorem is the theorem a domain
system cites to obtain its certificate.

**The certification protocol (FIG. 2 and FIG. 3).** A domain-specific AI system obtains a
machine-checked confidence certificate by performing the following steps:

1. *Implement* a calibration function matching the `cert_pipeline` signature, i.e.,
   `domain_calibrate(x) = platt_gen(A, B, cap_gen(x, threshold))` for the domain's fitted
   parameters and documented threshold.
2. *Supply* offline-fitted parameters `A`, `B` from a labeled evaluation set in which the
   binary outcome is "did the system's output match the ground truth?"
3. *Document* the cap rules: which audit or reconciliation events trigger which confidence
   thresholds, and the threshold values.
4. *Import* the parent library into a domain-specific theory and state a domain instantiation
   theorem of the form:
   ```isabelle
   theorem domain_cert_instance:
     "0 < domain_calibrate x ∧ domain_calibrate x < 1"
     by (unfold domain_calibrate_def, rule cert_pipeline_valid)
   ```
   The instantiation theorem is discharged by unfolding the domain function to the typed
   interface and applying the parent's typed-interface theorem; no new mathematical content is
   re-proved in the domain theory.
5. *Submit* the resulting theory file and its proof-assistant build log as the machine-checked
   certificate. The proof checker accepts the theory if and only if every theorem follows from
   the axioms by valid inference rules; a successful build log is a checked artifact, not an
   argument.

**Worked example and best mode (FIG. 3, FIG. 4).** In the implemented embodiment, a legal
verification engine produces a raw self-reported confidence `x` and a documented set of cap
rules (for example, capping confidence when an audit agent reports a failure). The runtime
calibration function `calibrateConfidence()`
(`artifacts/api-server/src/services/legalVerifyCalibration.ts`), the Platt prediction
`plattPredict()` (`artifacts/api-server/src/services/plattCalibration.ts`), and the cap
application `applyConfidenceCaps()`
(`artifacts/api-server/src/services/legalVerifyContract.ts`) together implement
`platt_gen(A, B, cap_gen(x, threshold))`. The domain theory
`formal/LegalVerify/Calibration_Properties.thy` imports the parent library; its
`platt_calibrate` function matches the `cert_pipeline` signature; and its domain theorems
(`sigmoid_pos`, `sigmoid_lt_one`, `platt_bounded`, `platt_monotone`, `cap_conservative`,
`pipeline_bounded`) are instances of the parent CERT1–CERT3 lemmas, so the legal confidence
output is CERT1/CERT2/CERT3 compliant by inheritance. The best mode uses the Isabelle/HOL proof
assistant, the parent theory `Calibration_Certification.thy` with the definitions and theorems
recited above and containing no unproved (`sorry`) obligations, and the submission of the
domain theory file together with its successful build log as the certificate. The same parent
library can be instantiated by other domains — for example an edge-signal-confidence theory, a
nuclear-criticality-flag theory, a multi-agent verdict-confidence theory, or a talent-match
theory — each receiving the identical three-property certificate by importing the parent and
discharging its own `domain_cert_instance`.

**Scope and limitations (honest disclosure).** The parent theorem proves mathematical
properties of the calibration transfer function and the cap function as composed in the
pipeline; it does **not** prove that the fitted parameters `A`, `B` are statistically correct
for any domain, nor that the cap thresholds correctly reflect the actual error rate of any
audit agent. CERT1/CERT2/CERT3 are mathematical properties of the pipeline structure and are
**not** empirical claims about real-world calibration quality. The proof is machine-checked,
but the proof assistant's own kernel is trusted software whose correctness is not itself proved
within the assistant — the foundational limit of any proof assistant. The certified properties
hold only under their stated mathematical hypotheses (for monotonicity, that the slope
parameter `A` is positive). The logistic transfer function, statistical calibration by
fitting, the minimum-based cap, and assurance-case notation are individually known; the matter
disclosed here as the invention is the specific combination of (i) the fixed
cap-then-calibrate pipeline composition, (ii) a domain-agnostic parent-theorem library that
machine-checks the three properties of that composition, (iii) a typed interface that a domain
calibration function matches, and (iv) the certification protocol whereby a domain system
imports the parent, discharges a domain instantiation theorem from the parent's typed-interface
theorem, and submits the theory file and its checker build log as a machine-checked
certificate. The classical primitives standing alone (the logistic function, Platt-style
statistical scaling, a minimum cap, assurance-case notation) are expressly not claimed.

### Claims

What is claimed is:

1. A method for issuing a machine-checked confidence certificate for an artificial-intelligence
   system, the method comprising:
   structuring a confidence pipeline of the artificial-intelligence system as a composition in
   which a conservative cap function computes a capped value as a minimum of a raw classifier
   score and a documented threshold, and a calibration transform thereafter maps the capped
   value through a logistic transfer function of a linear transformation of the capped value by
   a fitted slope parameter and a fitted intercept parameter;
   binding the confidence pipeline to a domain-agnostic parent-theorem library, machine-checked
   by a proof assistant, that defines the calibration transform, the conservative cap function,
   and a typed interface equal to the calibration transform applied to the conservative cap
   function, and that proves a probability-validity property that the composition lies strictly
   between zero and one, a monotonicity property that the composition strictly increases with
   the raw classifier score when the fitted slope parameter is positive, and a conservatism
   property that the cap function does not increase the value it receives and that composed cap
   functions remain conservative;
   importing the parent-theorem library into a domain-specific theory and stating a domain
   instantiation theorem that the artificial-intelligence system's calibration function lies
   strictly between zero and one, the domain instantiation theorem being discharged by unfolding
   the calibration function to the typed interface and applying a typed-interface theorem of the
   parent-theorem library; and
   submitting the domain-specific theory and a build log produced by the proof assistant as the
   machine-checked confidence certificate, the certificate being accepted only when the proof
   assistant validates every stated theorem.

2. The method of claim 1, wherein the logistic transfer function of an argument is one divided
   by a sum of one and an exponential of a negation of the argument, and the calibration
   transform of the raw classifier score is the logistic transfer function evaluated at the
   fitted slope parameter multiplied by the capped value plus the fitted intercept parameter.

3. The method of claim 1, wherein the conservative cap function returns a minimum of the raw
   classifier score and the documented threshold, and wherein the conservatism property
   establishes that, for first and second thresholds, capping the raw classifier score by the
   first threshold and then by the second threshold yields a value not exceeding the raw
   classifier score.

4. The method of claim 1, wherein the probability-validity property is established by proving
   that a denominator of the logistic transfer function is strictly greater than one, so that
   the calibration transform is strictly positive and strictly less than one for all values of
   the fitted parameters and the capped value.

5. The method of claim 1, wherein the monotonicity property is established by proving that the
   logistic transfer function is strictly increasing and composing the logistic transfer
   function with the linear transformation by the fitted slope parameter when the fitted slope
   parameter is positive, such that a higher raw classifier score yields a strictly higher
   certified confidence and no confidence inversion occurs.

6. The method of claim 1, further comprising fitting the slope parameter and the intercept
   parameter offline on a labeled evaluation set in which a binary outcome indicates whether an
   output of the artificial-intelligence system matched a ground truth, and documenting which
   audit events trigger which threshold values of the conservative cap function.

7. The method of claim 1, wherein the parent-theorem library contains no unproved proof
   obligation, such that the build log produced by the proof assistant constitutes a checked
   artifact rather than an asserted argument.

8. The method of claim 1, wherein the artificial-intelligence system is a first domain system
   and the parent-theorem library is further imported into a second domain-specific theory of a
   second artificial-intelligence system having a different raw classifier score meaning and a
   different documented cap rule, the second domain-specific theory discharging a second domain
   instantiation theorem from the same typed-interface theorem of the parent-theorem library so
   that the first and second domain systems inherit the probability-validity, monotonicity, and
   conservatism properties from a single proved parent construction.

9. The method of claim 1, wherein the proof assistant is a higher-order-logic proof assistant
   used to machine-check a functional-correctness proof of an operating-system kernel, and
   wherein the machine-checked confidence certificate is aligned with, and is not certified by,
   any external assurance program or agency.

10. The method of claim 1, wherein the calibration transform, the conservative cap function,
    and a runtime implementation of the typed interface are executed by the
    artificial-intelligence system at runtime to produce the certified confidence as a strict
    probability for a consequential decision.

11. The method of claim 1, wherein the certified confidence is provided as a regulatory or
    contractual assurance artifact accompanied by the machine-checked confidence certificate
    rather than by a human-reviewed argument.

12. The method of claim 1, wherein the proved properties hold only under their stated
    mathematical hypotheses and do not establish that the fitted slope parameter, the fitted
    intercept parameter, or the documented threshold are statistically correct for any domain.

13. A system for issuing a machine-checked confidence certificate, comprising one or more
    processors and memory storing instructions that, when executed, cause the system to perform
    the method of claim 1.

14. The system of claim 13, wherein the instructions further cause the system to execute, at
    runtime, the conservative cap function and the calibration transform of the typed interface
    to produce a certified confidence lying strictly between zero and one for a consequential
    decision.

15. The system of claim 13, wherein the parent-theorem library is imported by a plurality of
    domain-specific theories of respective artificial-intelligence systems having different raw
    classifier score meanings, each domain-specific theory discharging a respective domain
    instantiation theorem from the typed-interface theorem of the parent-theorem library.

16. A non-transitory computer-readable medium storing instructions that, when executed by one
    or more processors, cause the one or more processors to perform the method of claim 1.

17. The non-transitory computer-readable medium of claim 16, wherein the instructions further
    cause the one or more processors to compute the conservative cap function as a minimum of
    the raw classifier score and the documented threshold and the calibration transform as a
    logistic transfer function of a linear transformation of the capped value.

### Abstract of the Disclosure

A confidence pipeline of an artificial-intelligence system is structured as a fixed composition
of a conservative cap function, which returns a minimum of a raw score and a documented
threshold, followed by a calibration transform that maps the capped value through a logistic
transfer function of a linear transformation. The pipeline is bound to a domain-agnostic
parent-theorem library, machine-checked by a proof assistant, that proves the composition is
always a strict probability, strictly increases with the raw score when the slope is positive,
and is never raised by the cap. A domain-specific system obtains a certificate by implementing a
calibration function matching a typed interface, supplying offline-fitted parameters,
documenting cap rules, importing the parent library, discharging a domain instantiation theorem
from the parent's typed-interface theorem, and submitting the theory and the proof-assistant
build log as the certificate. Multiple domains inherit the same three properties from one proved
parent construction.

---

## PART B — DRAWINGS (draft as black-and-white line art; ~4 sheets)

- **FIG. 1** Block diagram: raw score `x` → conservative cap `min(x, threshold)` → calibration
  transform `sigmoid(A·(capped)+B)` → certified confidence `c ∈ (0,1)`; alongside, the
  parent-theorem library defining `sigmoid_gen`, `platt_gen`, `cap_gen`, `cert_pipeline` and the
  typed-interface theorem to which the pipeline is bound.
- **FIG. 2** Flowchart of the certification protocol: implement function matching the typed
  interface → supply fitted (A, B) → document cap rules → import parent library → state and
  discharge `domain_cert_instance` → submit theory file + build log → certificate accepted only
  if checker validates.
- **FIG. 3** Parent–child instantiation: parent `Calibration_Certification.thy`
  (CERT1/CERT2/CERT3 + `cert_pipeline_valid`) imported by child domain theories (legal,
  edge-signal, safety/criticality, verdict, talent-match), each discharging its own instance
  from the parent typed-interface theorem.
- **FIG. 4** The three certified properties: (a) output point strictly inside the open interval
  (0,1); (b) a non-inverting monotone curve from raw score to certified confidence; (c) a cap
  step shown only ever moving a value downward.

Total drawing sheets: 4. Suggested figure for publication: **FIG. 1**.

---

## PART C — APPLICATION DATA SHEET (PTO/AIA/14) DATA
- **Title:** DOMAIN-AGNOSTIC PROTOCOL AND MACHINE-CHECKED PARENT-THEOREM LIBRARY FOR ISSUING A FORMALLY VERIFIED CONFIDENCE CERTIFICATE BINDING AN AI CONFIDENCE PIPELINE TO PROVED BOUNDEDNESS, MONOTONICITY, AND CONSERVATISM PROPERTIES
- **Inventor:** James Michael Collins — residence: Russellville, Arkansas, USA; mailing: 3509 E 4th St, Russellville, AR 72802, USA
- **Applicant:** inventor (or Guardian Posse, LLC if assignment executed)
- **Attorney docket no.:** GP-NP-09
- **Domestic benefit:** Provisional 63/XXX,XXX filed 2026-06-22 (confirm or set "none")
- **Drawing sheets:** 4 · **Suggested figure for publication:** FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD  *(prosecution support — DO NOT file in the spec)*

**§101 eligibility — MEDIUM risk (mathematical / software flavor).** The properties proved are
mathematical, so a §101 challenge under Step 2A prong 1 (mathematical concept) is foreseeable,
and prosecution must foreground the concrete, non-abstract elements. The claims do not seek the
bare logistic formula, the bare statistical-calibration idea, or the bare notion of
"certification." They recite a specific *applied combination*: a fixed cap-then-calibrate
pipeline composition; a machine-checked parent-theorem library with a defined typed interface;
a protocol that imports the library, discharges a domain instantiation theorem from the
parent's typed-interface theorem, and *submits a proof-assistant build log as a checked
artifact*; and runtime computation of a certified confidence for a consequential decision.
Under Step 2A prong 2, this integrates any abstract idea into a practical application — the
production of a checked certificate by a proof assistant that is accepted only if every theorem
is validated, and the inheritance of the three properties across domains from one proved
construction, is a concrete improvement to AI-assurance technology. Under Step 2B, the
inventive concept is the specific binding of a confidence pipeline to a machine-checkable
parent-lemma/typed-interface construction plus the certificate-issuance protocol — significantly
more than the formula. PART D states honestly: the logistic/Platt formula *alone* is not
patentable; the parent-library + typed-interface + import-and-discharge protocol + build-log
certificate is the invention.

**Controlling legal authorities (quoted).** Quoted verbatim from `filing-kit/legal-authorities.md`
(re-verify each quote and pin-cite against the official source before filing).

*35 U.S.C. § 101 — Inventions patentable.* "Whoever invents or discovers any new and useful
process, machine, manufacture, or composition of matter, or any new and useful improvement
thereof, may obtain a patent therefor, subject to the conditions and requirements of this title."
The judicial exception (Alice, 573 U.S. at 216): "Laws of nature, natural phenomena, and abstract
ideas are not patentable."

*35 U.S.C. § 103 — Conditions for patentability; non-obvious subject matter.* "A patent for a
claimed invention may not be obtained, notwithstanding that the claimed invention is not
identically disclosed as set forth in section 102, if the differences between the claimed
invention and the prior art are such that the claimed invention as a whole would have been obvious
before the effective filing date of the claimed invention to a person having ordinary skill in the
art to which the claimed invention pertains. Patentability shall not be negated by the manner in
which the invention was made."

*35 U.S.C. § 112(a) — Written description / enablement / best mode* (relevant here because the
Detailed Description discloses the best mode contemplated — the Isabelle/HOL parent theory
`Calibration_Certification.thy` with the recited definitions and theorems and no unproved
(`sorry`) obligations, the typed interface a domain function matches, and the import-and-discharge
protocol — in enabling detail): "The specification shall contain a written description of the
invention, and of the manner and process of making and using it, in such full, clear, concise,
and exact terms as to enable any person skilled in the art to which it pertains, or with which it
is most nearly connected, to make and use the same, and shall set forth the best mode contemplated
by the inventor or joint inventor of carrying out the invention."

*Alice step one (Enfish, 822 F.3d at 1335-36).* The first step "asks whether the focus of the
claims is on the specific asserted improvement in computer capabilities … or, instead, on a
process that qualifies as an 'abstract idea' for which computers are invoked merely as a tool."
Here the focus is a specific technical improvement, not the logistic/Platt mathematics: binding a
confidence pipeline to a machine-checked parent-theorem library and typed interface, and issuing a
proof-assistant build log that a checker — not a human reviewer — validates only when every claimed
theorem follows from the axioms by valid inference, so that a domain AI system *inherits* a
checker-validated certificate (probability-valid, non-inverting, never silently raised) by import
and discharge rather than by re-proof. The math is not invoked "merely as a tool"; the claimed
focus is the certificate-issuance and cross-domain-inheritance architecture.

*Alice/Mayo step two (Alice, 573 U.S. at 217-18, quoting Mayo).* "First, we determine whether the
claims at issue are directed to one of those patent-ineligible concepts. … If so, we then ask,
'[w]hat else is there in the claims before us?' … We have described step two of this analysis as a
search for an 'inventive concept'—i.e., an element or combination of elements that is 'sufficient
to ensure that the patent in practice amounts to significantly more than a patent upon the
[ineligible concept] itself.'" And Mayo, 566 U.S. at 72: "to transform an unpatentable law of
nature into a patent-eligible application of such a law, one must do more than simply state the law
of nature while adding the words 'apply it.'" The specific applied combination — (i) the fixed
cap-then-calibrate composition, (ii) the domain-agnostic parent-theorem library machine-checking
the three properties, (iii) the typed interface a domain function matches, and (iv) the protocol
issuing the proof-assistant build log as a checked, cross-domain-inheritable certificate — is the
inventive concept that is "significantly more" than the formula; it does far more than state the
calibration math and add "apply it."

*DDR Holdings, 773 F.3d at 1257.* The claimed solution is "necessarily rooted in computer
technology in order to overcome a problem specifically arising in the realm of computer networks"
— here, the problem that an AI confidence pipeline's output is *asserted* rather than *proved*, and
that a proof written for one system cannot transfer: the solution exists only because a proof
assistant can mechanically check a theory file and emit a build log accepted only when every
theorem is validated, an artifact with no off-computer analogue. Consistent with the existing risk
rating, the formula *alone* is not patentable under § 101 — the system that computes, asserts,
attests, and acts on the certified confidence (the parent library, typed interface, import-and-
discharge protocol, and build-log-as-certificate) is the claimed invention.

*Graham v. John Deere Co., 383 U.S. 1 (1966) (at 17-18) — the factual inquiries.* "Under § 103,
the scope and content of the prior art are to be determined; differences between the prior art and
the claims at issue are to be ascertained; and the level of ordinary skill in the pertinent art
resolved. Against this background, the obviousness or nonobviousness of the subject matter is
determined. Such secondary considerations as commercial success, long felt but unsolved needs,
failure of others, etc., might be utilized to give light to the circumstances surrounding the
origin of the subject matter sought to be patented." These four inquiries are worked through in the
**§103 Graham analysis** immediately below (scope/content; differences; level of ordinary skill;
secondary considerations — "none established to date") and are not repeated here.

*KSR Int'l Co. v. Teleflex Inc., 550 U.S. 398 (2007) (at 416).* "The combination of familiar
elements according to known methods is likely to be obvious when it does no more than yield
predictable results." Applied here, the statistical-calibration art and the formal-verification
art were developed for separate purposes and their combination does *not* yield the predictable
result of a cross-domain certificate-issuance protocol: the non-predictable step is binding a
domain calibration function to a *typed interface* whose single typed-interface theorem discharges
each domain's instantiation theorem by unfolding rather than re-proof, so the proof assistant's
build log becomes a transferable, checked assurance artifact — closing the specific failure mode
(an asserted, non-transferable confidence guarantee) the separate elements leave open.

**§103 Graham analysis.**
1. *Scope/content of prior art:* statistical confidence calibration (Platt scaling for SVMs,
   Platt 1999; temperature scaling for neural nets, Guo et al. 2017); machine-checked formal
   verification of systems software in a proof assistant (seL4 kernel verification, Klein et
   al. 2009; verified compilers CompCert, CakeML); program objectives identifying the
   assurance gap (DARPA ARCOS, ANSR); commercial domain AI offerings with no published
   calibration methodology or formal guarantees; and applicant's own prior invention #08
   (domain-specific Platt calibration bounds for legal AI).
2. *Differences:* the cited statistical calibration work supplies a transform evaluated
   empirically with no formal proof of boundedness, monotonicity, or conservatism and no
   certification protocol; the cited formal-verification work proves correctness of systems
   software, not properties of an AI confidence pipeline, and provides no protocol for a domain
   AI system to inherit a certificate; the program objectives identify the gap but do not
   supply an issued certified protocol; #08 is domain-specific to legal AI with no
   domain-agnostic parent-lemma library, no `cert_pipeline` typed interface, and no
   cross-domain inheritance mechanism. None of the references provides the claimed combination
   of (i) a fixed cap-then-calibrate composition, (ii) a domain-agnostic parent-theorem library
   machine-checking the three properties, (iii) a typed interface a domain function matches, and
   (iv) a protocol issuing the proof-assistant build log as a checked certificate inheritable
   across domains from one parent.
3. *Level of ordinary skill:* a practitioner in machine-learning confidence calibration with
   working knowledge of a higher-order-logic proof assistant and formal-methods assurance
   practice.
4. *Secondary considerations:* none established to date; may be supported later by adoption or
   third-party reliance evidence. A long-felt-but-unsolved-need argument is available on the
   genuine technical gap — no AI confidence pipeline previously carried a machine-checkable
   certificate inheritable across domains from a single proved parent — but it should be
   asserted as the unaddressed technical gap, not as market success, industry praise, or
   licensing, none of which is claimed.

**Why non-obvious (KSR-proof).** The statistical-calibration art and the formal-verification
art were developed for *separate* purposes — the former to fit a transform empirically, the
latter to prove correctness of systems software — and neither addresses the failure mode the
claimed combination closes: a confidence pipeline that can *inherit*, across arbitrary domains
from one proved parent, a checker-validated certificate that its output is a strict probability,
is non-inverting, and is never silently raised by reconciliation. The non-predictable technical
step is binding a domain calibration function to a *typed interface* whose single
typed-interface theorem discharges each domain's instantiation theorem by unfolding rather than
re-proof, so that the build log of the proof assistant — accepted only if every theorem is
validated — becomes a transferable, checked assurance artifact. Combining the known transform
and the known proof assistant does not predictably yield a cross-domain certificate-issuance
protocol; that result requires the specific parent-lemma/typed-interface/import-and-discharge
construction disclosed here. The examiner inquiry to anticipate is whether stating an AI
calibration property in a proof assistant is obvious over applying a proof assistant to
software generally — distinguished by the domain-agnostic parent library, the typed interface,
the import-and-discharge inheritance protocol, and the build-log-as-certificate issuance. The
disclaimers preserved: the proof holds only under its stated mathematical hypotheses (e.g.,
positive slope for monotonicity); it proves structure, not statistical correctness of fitted
parameters or thresholds; the proof assistant kernel is itself trusted software; and the work
is aligned with, not certified by, any external program or agency.

---

## PART E — IDS REFERENCES (file as PTO/SB/08; expand with your own ppubs.uspto.gov search)
- J. C. Platt, "Probabilistic Outputs for Support Vector Machines and Comparisons to Regularized
  Likelihood Methods," in Advances in Large Margin Classifiers (A. J. Smola, P. Bartlett, B.
  Schölkopf, D. Schuurmans, eds.), MIT Press, 1999, pp. 61–74 (NPL — attach copy).
- C. Guo, G. Pleiss, Y. Sun, K. Q. Weinberger, "On Calibration of Modern Neural Networks,"
  Proceedings of the 34th International Conference on Machine Learning (ICML 2017), PMLR vol. 70,
  pp. 1321–1330, 2017 (NPL — attach copy).
- G. Klein, K. Elphinstone, G. Heiser, J. Andronick, D. Cock, P. Derrin, D. Elkaduwe, K.
  Engelhardt, R. Kolanski, M. Norrish, T. Sewell, H. Tuch, S. Winwood, "seL4: Formal Verification
  of an OS Kernel," Proceedings of the 22nd ACM SIGOPS Symposium on Operating Systems Principles
  (SOSP '09), pp. 207–220, 2009 (NPL — attach copy).
- DARPA Information Innovation Office, "Automated Rapid Certification Of Software (ARCOS)" program
  description, program solicitation HR001119S0089, 2019 (NPL — attach capture + date).
- DARPA Information Innovation Office, "Assured Neuro Symbolic Learning and Reasoning (ANSR)"
  program description, program solicitation HR001122S0031, 2022 (NPL — attach capture + date).
- T. Nipkow, L. C. Paulson, M. Wenzel, "Isabelle/HOL: A Proof Assistant for Higher-Order Logic,"
  Lecture Notes in Computer Science vol. 2283, Springer, 2002 (and the current Isabelle/HOL
  reference manual) (NPL — attach copy).
- Literature/patents on confidence calibration, conformal prediction, and machine-checked
  assurance cases (search & add).
- **Applicant's own prior invention #08 disclosure (NPL — attach copy):** Platt Calibration
  Formal Bounds for Legal AI Confidence (`inventions/08-*`), the domain-specific predecessor.
- **Applicant's own public disclosure (NPL — attach capture + date):** the Verified Legal AI
  public application at https://kojie.works/certification (the "Verified AI Confidence
  Certification" page), backed by the Guardian Posse / Energration monorepo containing the parent
  theorem library `formal/LegalVerify/Calibration_Certification.thy`, the child theory
  `formal/LegalVerify/Calibration_Properties.thy`, and the invention #09 disclosure document,
  publicly committed and deployed to the public Replit environment on 2026-06-20 (see the
  invention's public disclosure log; bar date 2027-06-20). Capture a dated PDF/screenshot on
  filing day; the 35 U.S.C. § 102(b)(1)(A) grace period applies but the disclosure must still be
  listed in the IDS.

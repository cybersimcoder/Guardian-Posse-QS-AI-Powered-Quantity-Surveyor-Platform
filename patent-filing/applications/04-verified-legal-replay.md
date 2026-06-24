# Non-Provisional Utility Application Packet — #04 Verified Legal Replay (Replay-Identity & Grounded Verdict)

> Source disclosure: `inventions/04-verified-legal-replay-verdict.md`. Honesty rules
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
REPLAY-IDENTITY VERIFICATION OF AI ANALYSIS RUNS VIA CONFIGURATION-PINNED CONTENT-ADDRESSABLE RECEIPTS AND A GROUNDING-GATED VERDICT DERIVED FROM CALIBRATED, CAPPED CONFIDENCE

### Cross-Reference to Related Applications
This application claims the benefit of U.S. Provisional Application No. 63/XXX,XXX, filed
June 22, 2026, the entire disclosure of which is incorporated herein by reference.
*(Fill in the real provisional number from your filing receipt; if no provisional was
actually filed for this invention, replace this section with "Not applicable.")*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to verification, reproducibility, and confidence
calibration of large-language-model (LLM) answers in regulated domains, such as
jurisdiction-specific legal question answering, where an answer and its cited authorities must
be auditable and recognizable across repeated executions.

**The problem.** An LLM that generates an answer and supporting citations is non-deterministic
and difficult to audit. Two distinct technical failure modes arise. First, a given run lacks a
stable, reproducible identity. If a run is identified by a content hash that draws on a
module's *current global default* prompt templates or sampling temperatures, then a later
change to those defaults silently changes the identity computed for the same logical run; the
same question executed under the same settings can no longer be recognized as the same run, and
a later attempt to replay the run cannot be matched against the stored original. Second, a
verdict that simply trusts the model's self-reported confidence is unreliable: a model can
report high confidence while resting an answer on an authority that has been overruled,
reversed, vacated, superseded, or repealed, or while citing authority that is not actually
present in the retrieved source passages. There is a need to (1) pin a run's identity to the
specific effective configuration actually used at execution time so the run remains
recognizable and replayable regardless of subsequent default drift, and (2) derive the verdict
from objective signals — whether the verification stages passed, whether cited authority is
still good law, and whether each cited authority is grounded in retrieved passages — rather
than from the model's own confidence claim.

### Brief Summary of the Invention

A run that generates an answer and citations under a configuration is assigned a reproducible
identifier computed as a content hash over a canonical serialization of the question, the
jurisdiction, and the **effective** configuration actually used for that run — including the
engine version, the model identifier, the specific draft and verify prompt versions, and the
effective draft and verify sampling temperatures — rather than over module-default values. The
effective configuration is read from the stored run record, so the identifier is immune to
later changes in global defaults and a subsequent replay of the same logical run reproduces the
same identifier. The model's raw self-reported confidence is deterministically **capped** when
a verification stage is unresolved or when a cited authority matches a disfavored-treatment
pattern, then **recalibrated** to an estimated probability-of-correctness through a fitted
logistic transform that is applied only when the fit satisfies minimum-sample thresholds and is
otherwise passed through unchanged and labeled uncalibrated. A **verdict** (verified, caveated,
or abstained) is then derived from the calibrated, capped confidence together with verification
stage status and a grounding determination between cited authorities and retrieved passages —
not from confidence alone. The technical effect is a run whose identity is reproducible across
default drift and whose verdict reflects objective grounding and good-law signals.

### Brief Description of the Several Views of the Drawing

- FIG. 1 is a block diagram of a verification system embodying the invention: a generation
  stage, a stored run record carrying the effective configuration, a replay-identity hasher, a
  cap/calibration/verdict pipeline, and a content-addressable receipt.
- FIG. 2 is a flowchart of the end-to-end method: draft → verification stages → citation
  grounding and disfavored-treatment detection → confidence caps → calibration → verdict
  derivation → identity hashing and receipt emission.
- FIG. 3 is a diagram contrasting the input-hash field set bound to the *effective* stored
  configuration against the module-default values that are deliberately excluded, illustrating
  immunity to default drift.
- FIG. 4 is a flowchart of the verdict-derivation decision tree from calibrated/capped
  confidence, stage status, and the disfavored-treatment signal.

### Detailed Description of the Invention

The following describes embodiments in sufficient detail to enable a person of ordinary skill
to make and use the invention, and discloses the best mode contemplated.

**System context (FIG. 1).** A generation stage receives a question and a jurisdiction and
produces a draft answer and candidate citations using a configuration. The configuration
comprises an engine version, a model identifier, a draft prompt version, a verify prompt
version, a draft sampling temperature, and a verify sampling temperature. One or more
verification stages (agents) examine the draft and its citations; in one embodiment the stages
are a citation stage, a good-law stage, an adversarial stage, and a provenance stage, each
returning a status of "pass," "flag," or "fail." A retrieval step returns a set of source
passages, each having a title and/or citation. The run's effective configuration values — the
values actually used for that execution — are written to a stored run record. Downstream
pipeline elements read the effective configuration from that stored record, not from the
module's current global defaults.

**(a) Replay-identity input hash.** The run identifier is a content hash over a canonical
serialization of the question, the jurisdiction, and the effective configuration:

```
inputHash = SHA-256( Canonical({
        question,            // trimmed question text actually submitted
        jurisdiction,        // trimmed jurisdiction string actually used
        engineVersion,       // effective engine/reconciliation version of the run
        modelId,             // effective model identifier of the run
        draftPromptVersion,  // effective draft prompt-template version of the run
        verifyPromptVersion, // effective verify prompt-template version of the run
        draftTemperature,    // effective draft sampling temperature (or null)
        verifyTemperature    // effective verify sampling temperature (or null)
}) )
```

where:
- `Canonical(...)` is a canonical serialization with deterministic field ordering — in the
  implemented embodiment a JSON serialization in which object keys are recursively sorted — so
  that the byte string subjected to the hash is reproducible identically by any party computing
  it from the same field values.
- `SHA-256` denotes a cryptographic hash function; in the implemented embodiment the hash is
  computed over the UTF-8 encoding of the canonical serialization and rendered as a hexadecimal
  digest. Any collision-resistant hash function may be substituted.
- `question` and `jurisdiction` are the trimmed input strings actually submitted for the run.
- `engineVersion`, `modelId`, `draftPromptVersion`, `verifyPromptVersion`, `draftTemperature`,
  and `verifyTemperature` are the **effective** values for that run as recorded in the stored
  run record. A temperature that was not set is serialized as an explicit null rather than
  omitted, so the absence of a temperature is itself part of the identity.

Crucially, every configuration field in the hash is the value the run actually used, read from
the stored run record. Module-default values that the run did not use are not part of the
serialized object and therefore never affect the identifier. Consequently, if a global default
prompt version or temperature is later changed in the codebase, the identifier computed for a
previously stored run — and the identifier recomputed during a replay that pins to that stored
configuration — remains unchanged. This pins the run's identity to its real settings rather
than to drifting defaults, which is the property that makes deterministic replay recognition
possible.

**(b) Confidence caps (deterministic, pre-calibration).** Before calibration, the model's raw
self-reported confidence `rawConfidence` (an integer clamped to the range 0–100) is reduced by
deterministic caps reflecting objective defects caught during verification:

```
c = clamp(rawConfidence, 0, 100)
if (any verification stage status == "fail")  c = min(c, CAP_AGENT_FAIL)   // CAP_AGENT_FAIL = 84
if (any cited authority matches BAD_LAW)       c = min(c, CAP_BAD_LAW)      // CAP_BAD_LAW   = 80
cappedConfidence = clamp(c, 0, 100)
```

where `BAD_LAW` is a disfavored-treatment pattern applied to a citation's treatment text. In
the implemented embodiment the pattern is the case-insensitive regular expression:

```
/overrul|reversed|vacat|set aside|superseded|inoperative|repealed|abrogat|depublish/i
```

matching treatment language such as "overruled," "reversed," "vacated," "set aside,"
"superseded," "inoperative," "repealed," "abrogated," and "depublished." The caps express that
a caught defect — a stage failure indicates a draft claim rested on unsupported citation, and a
bad-law match indicates reliance on authority no longer good law — is the system working, but
is not grounds to present the answer as near-certain.

**(c) Confidence calibration (gated logistic transform).** The capped confidence is then mapped
to an estimated probability that the verdict is correct, using a fitted logistic (Platt)
transform whose two parameters `A` and `B` are fit offline against a golden evaluation set in
which the binary outcome is "did the engine's verdict match the expected verdict?". At runtime
the committed fit is only loaded — no live model calls, no clock — so the mapping is
deterministic:

```
calibrated = clamp( 100 · σ(A·x + B), 0, 100 )
```

where `x` is the capped confidence, and `σ` is a numerically-stable sigmoid evaluated as
`σ(z) = 1/(1 + e^(−z))` for `z ≥ 0` and `σ(z) = e^z/(1 + e^z)` for `z < 0` to avoid overflow at
extreme arguments. The transform is applied **only when the fit is trustworthy**: in the
implemented embodiment the fit is deemed trustworthy when it was trained on at least
`MIN_SAMPLES = 20` labeled samples with at least `MIN_POSITIVES = 3` positive outcomes and at
least one sample of each class. The fit is produced by maximum-likelihood estimation with
Platt's smoothed targets `t+ = (N_pos + 1)/(N_pos + 2)` and `t− = 1/(N_neg + 2)`, optimized by
Newton's method on the negative log-likelihood with light L2 regularization and a backtracking
line search. When the committed fit is absent or not trustworthy, the capped confidence is
passed through unchanged and the result is labeled "uncalibrated" together with a basis string
recording the source, the sample count `n`, and the positive count — so the system never
asserts false precision. The output of this stage is the final confidence together with a
calibration-basis string (e.g., "Platt fit (golden set, n=24, positives=…)" or
"uncalibrated — fit not yet trustworthy (n=…, positives=…)").

**(d) Grounding determination.** A cited authority is determined to be "grounded" when its
normalized authority string matches a retrieved passage's normalized title or citation. In the
implemented embodiment normalization lowercases and strips formatting, a citation shorter than a
minimum length is not treated as grounded, and a match is found when the normalized citation is
contained in, or contains, a normalized candidate drawn from the passage's citation or title.
The set of grounded citations and the grounded-citation count are recorded with the run.

**(e) Verdict derivation (FIG. 4).** The verdict is derived from the final (capped, calibrated)
confidence together with verification stage status and the disfavored-treatment signal, by the
following deterministic rule:

```
deriveVerdict(confidence, stages, citations):
   if confidence < ABSTAIN_BELOW (= 50)            → "abstained"
   if confidence < CAVEAT_BELOW  (= 85)            → "caveated"
   unresolved = any stage.status != "pass"
   badLaw     = any citation.treatment matches BAD_LAW
   return (unresolved OR badLaw) ? "caveated" : "verified"
```

Thus an answer reaches "verified" only when the final confidence is at least 85, every
verification stage passed, and no cited authority matches the disfavored-treatment pattern;
otherwise it is "caveated," and below confidence 50 it is "abstained." The verdict is therefore
gated by objective stage status, good-law treatment, and (through grounding-aware confidence and
the recorded grounded set) citation grounding — not by the model's self-reported confidence.

**(f) Content-addressable receipt and replay (best mode).** The run identifier `inputHash`,
together with an output hash over the verdict, final confidence, answer, citation treatments and
grounded flags, and stage statuses, and an optional grounding hash over the retrieved passages,
are recorded with the run as a content-addressable receipt. A later replay re-executes the
stored question under the stored effective configuration, recomputes `inputHash` from that same
stored configuration, and compares the replayed run to the stored original on objective signals
— in one embodiment the verdict, the grounded-citation *set*, and whether the confidence drifted
within a bounded tolerance, together with engine-version, model, and prompt-version agreement —
to decide whether the replay reproduced the original within tolerance. Because the model is
stochastic, the replay is not required to be byte-identical; the meaningful stability signals are
the verdict, the grounded-citation set, and bounded confidence drift.

**Worked example (FIG. 2, best mode).** A user submits a jurisdiction-specific legal question.
The engine drafts an answer and candidate citations using the effective configuration (for
example, engine version "1.0.0", a model identifier, draft prompt version "draft-v1", verify
prompt version "verify-v1", draft temperature 0.7, verify temperature 0.3). The verification
stages run; the good-law stage flags a cited case whose treatment text reads "reversed." Because
that treatment matches the `BAD_LAW` pattern, the bad-law cap applies and the confidence is
reduced to at most 80, even though the model reported 95% confidence. The verdict-derivation rule
sees a bad-law citation and returns "caveated" rather than "verified." The committed Platt fit,
trustworthy at n ≥ 20 and positives ≥ 3, maps the capped confidence to a calibrated
probability-of-correctness; had no trustworthy fit been committed, the capped value would be
passed through and labeled "uncalibrated." The run's `inputHash` is computed over the canonical
serialization of the question, jurisdiction, and the eight effective-configuration fields read
from the stored run record. Months later, after a maintainer changes the global default verify
temperature, the same logical run is replayed: because the replay pins to the stored effective
configuration (verify temperature 0.3), the recomputed `inputHash` is identical to the stored
one, the run is recognized as the same run, and the replay is compared on verdict,
grounded-citation set, and bounded confidence drift.

**Scope and limitations (honest disclosure).** The classical primitives invoked by the
embodiments — a cryptographic hash function (SHA-256), canonical JSON serialization,
content-addressable hashing/memoization, logistic (Platt) calibration, retrieval-augmented
citation grounding, and self-consistency/verifier-model verification patterns — are individually
known and are **not claimed alone**; Platt scaling in particular is acknowledged prior art and is
not claimed by itself. The claimed subject matter is the specific applied combination: pinning a
generated-answer run's identity to its **stored effective configuration** (prompt versions and
sampling temperatures actually used, to the exclusion of module defaults) by content hash, and
deriving the verdict from a calibrated-and-capped confidence together with verification-stage
status and a citation-grounding determination. The recited integrity properties are
**structural binding** under explicit cryptographic hypotheses: the identifier's invariance and
distinctness hold under the **collision-resistance** of the chosen hash function, and any keyed
chaining used to bind a receipt to evidence holds under the assumed pseudorandomness of the keyed
function (HMAC-PRF); these hypotheses establish that the receipt is **tamper-evident, not
tamper-proof**, and the proofs concern structural binding, not the absolute cryptographic
hardness of SHA-256. The recordkeeping is **single-writer**. The engine answers general questions
of law; mapping a general answer to specific facts is authored, not derived. Any associated
hash-chain / keyed-attestation / external-anchor subsystem is largely standard tamper-evidence
and is documented and, where applicable, claimed separately; it is not relied upon here as the
point of novelty. In a prototype, the calibration fit may be absent (in which case the system
honestly passes confidence through uncalibrated) and demonstration keys may be co-located; a
production deployment commits a trustworthy fit and provisions any keys out of band.

### Claims

What is claimed is:

1. A method for verifying a generated answer, the method comprising:
   generating, using a configuration, an answer and one or more citations for a question and a
   jurisdiction, the configuration comprising an engine version, a model identifier, a draft
   prompt version, a verify prompt version, a draft sampling temperature, and a verify sampling
   temperature actually used for a run, and storing, in a run record, effective values of the
   configuration actually used for the run;
   computing a reproducible identifier for the run as a content hash over a canonical
   serialization, having a deterministic field ordering, of the question, the jurisdiction, and
   the effective values of the engine version, the model identifier, the draft prompt version,
   the verify prompt version, the draft sampling temperature, and the verify sampling
   temperature read from the run record, to the exclusion of module-default configuration values
   not used by the run, such that a subsequent change to a module-default configuration value
   does not alter the identifier;
   reducing a raw confidence of the run to a capped confidence by applying a first cap upon a
   verification stage of the run being unresolved and a second cap upon a cited authority of the
   run having a treatment matching a disfavored-treatment pattern;
   mapping the capped confidence to a calibrated confidence by a fitted logistic transform when a
   committed fit of the logistic transform satisfies a minimum-sample threshold, and otherwise
   passing the capped confidence through as the calibrated confidence and labeling it
   uncalibrated;
   determining a grounding between each cited authority and a set of retrieved passages; and
   deriving a verdict for the run from the calibrated confidence together with a status of the
   verification stage and the grounding, the verdict being abstained when the calibrated
   confidence is below an abstain threshold, caveated when the calibrated confidence is below a
   caveat threshold or the verification stage is unresolved or a cited authority matches the
   disfavored-treatment pattern, and otherwise verified.

2. The method of claim 1, wherein the content hash is computed by a cryptographic hash function
   over a UTF-8 encoding of the canonical serialization, and wherein the canonical serialization
   is a JSON serialization in which object keys are recursively sorted into a deterministic
   order.

3. The method of claim 1, wherein a sampling temperature that was not set for the run is
   serialized in the canonical serialization as an explicit null value, such that an absence of
   the sampling temperature is part of the identifier.

4. The method of claim 1, further comprising replaying the run by re-executing the stored
   question under the effective values of the configuration read from the run record,
   recomputing the identifier from said effective values, and recognizing the replayed run as
   the run when the recomputed identifier equals the stored identifier, notwithstanding a change
   to a module-default configuration value occurring after the run record was stored.

5. The method of claim 4, further comprising determining whether the replayed run reproduces the
   run within a tolerance by comparing the verdict, a set of grounded citations, and a confidence
   drift bounded by a tolerance, and treating a byte-non-identical output of a stochastic model
   as reproduced when the verdict matches, the set of grounded citations matches, and the
   confidence drift is within the tolerance.

6. The method of claim 1, wherein the disfavored-treatment pattern is a case-insensitive
   pattern matching treatment language indicating that a cited authority has been overruled,
   reversed, vacated, set aside, superseded, inoperative, repealed, abrogated, or depublished.

7. The method of claim 1, wherein the first cap caps the confidence at a first value upon a
   verification stage returning a fail status, and the second cap caps the confidence at a
   second value lower than the first value upon a cited authority matching the
   disfavored-treatment pattern, the caps being applied before the mapping to the calibrated
   confidence.

8. The method of claim 1, wherein the fitted logistic transform is a two-parameter logistic
   transform evaluated with a numerically-stable sigmoid, and wherein the minimum-sample
   threshold requires at least a minimum number of labeled samples, at least a minimum number of
   positive outcomes, and at least one sample of each class in the committed fit.

9. The method of claim 8, wherein the committed fit is fit offline against a golden evaluation
   set in which a binary outcome is whether a verdict of the run matched an expected verdict, and
   is loaded at runtime without a live model call.

10. The method of claim 1, wherein the determining of the grounding comprises normalizing a
    cited authority and determining the cited authority to be grounded when its normalized form
    matches a normalized title or normalized citation of a retrieved passage, and recording a set
    of grounded citations and a grounded-citation count with the run.

11. The method of claim 1, wherein the verification stage is one of a plurality of required
    verification stages comprising a citation stage, a good-law stage, an adversarial stage, and
    a provenance stage, each returning a status of pass, flag, or fail, and wherein the verdict
    is caveated when any of the plurality of verification stages returns a status other than
    pass.

12. The method of claim 1, further comprising emitting a content-addressable receipt for the run
    comprising the identifier and an output hash over the verdict, the calibrated confidence, the
    answer, a treatment and grounded flag of each cited citation, and a status of each
    verification stage.

13. The method of claim 1, wherein the abstain threshold is a calibrated confidence below which
    the verdict is abstained and the caveat threshold is a higher calibrated confidence at or
    above which the verdict may be verified, the abstain and caveat thresholds being fixed
    constants of a pinned engine version recorded with the run.

14. The method of claim 1, wherein the raw confidence, the capped confidence, the calibrated
    confidence, and a calibration-basis string identifying a source of a fit, a sample count, and
    a positive count are recorded with the run.

15. A system for verifying a generated answer, comprising one or more processors and memory
    storing instructions that, when executed by the one or more processors, cause the system to
    perform the method of claim 1.

16. The system of claim 15, wherein the instructions further cause the system to replay the run
    by re-executing the stored question under the effective values of the configuration read from
    the run record, to recompute the identifier from said effective values, and to recognize the
    replayed run as the run when the recomputed identifier equals the stored identifier
    notwithstanding a change to a module-default configuration value occurring after the run
    record was stored.

17. A non-transitory computer-readable medium storing instructions that, when executed by one or
    more processors, cause the one or more processors to perform the method of claim 1.

18. The non-transitory computer-readable medium of claim 17, wherein the instructions cause the
    capped confidence to be passed through as the calibrated confidence and labeled uncalibrated
    when no committed fit of the logistic transform satisfies the minimum-sample threshold, such
    that the calibrated confidence is not asserted as a probability when the fit is not
    trustworthy.

### Abstract of the Disclosure

A run that generates an answer and citations under a configuration is assigned a reproducible
identifier computed as a content hash over a canonical serialization of the question, the
jurisdiction, and the effective configuration actually used — the engine version,
model identifier, draft and verify prompt versions, and draft and verify sampling temperatures
read from a stored run record, excluding module defaults — so the identifier is immune
to later default drift and a replay pinned to the stored configuration reproduces the same
identifier. The run's raw confidence is capped when a verification stage is unresolved or a cited
authority matches a disfavored-treatment pattern, then mapped to a calibrated confidence by a
fitted logistic transform only when the fit is trustworthy, otherwise passed through and labeled
uncalibrated. A verdict of verified, caveated, or abstained is derived from the calibrated
confidence together with verification-stage status and a citation-grounding determination.

---

## PART B — DRAWINGS (draft as black-and-white line art; ~4 sheets)

- **FIG. 1** Block diagram: generation stage (question + jurisdiction + configuration →
  answer + citations) → stored run record carrying effective configuration → replay-identity
  hasher → caps → calibration → grounding/verdict → content-addressable receipt. Label that the
  pipeline reads the *effective* configuration from the stored record, not module defaults.
- **FIG. 2** End-to-end flowchart: draft → verification stages → grounding +
  disfavored-treatment detection → confidence caps (84 on stage fail, 80 on bad law) →
  calibration (gated on trustworthy fit, else uncalibrated pass-through) → verdict derivation →
  identity hash + receipt emission.
- **FIG. 3** Field-set diagram: the eight fields bound into `inputHash` (question, jurisdiction,
  engineVersion, modelId, draftPromptVersion, verifyPromptVersion, draftTemperature,
  verifyTemperature) drawn from the stored effective configuration, contrasted with
  module-default values shown excluded; arrow showing a later default change leaving the
  identifier unchanged.
- **FIG. 4** Verdict decision tree: confidence < 50 → abstained; confidence < 85 → caveated;
  else unresolved stage OR bad-law → caveated; else verified.

Total drawing sheets: 4. Suggested figure for publication: **FIG. 1**.

---

## PART C — APPLICATION DATA SHEET (PTO/AIA/14) DATA
- **Title:** REPLAY-IDENTITY VERIFICATION OF AI ANALYSIS RUNS VIA CONFIGURATION-PINNED CONTENT-ADDRESSABLE RECEIPTS AND A GROUNDING-GATED VERDICT DERIVED FROM CALIBRATED, CAPPED CONFIDENCE
- **Inventor:** James Michael Collins — residence: Russellville, Arkansas, USA; mailing: 3509 E 4th St, Russellville, AR 72802, USA
- **Applicant:** inventor (or Guardian Posse, LLC if assignment executed)
- **Attorney docket no.:** GP-NP-04
- **Domestic benefit:** Provisional 63/XXX,XXX filed 2026-06-22 (confirm or set "none")
- **Drawing sheets:** 4 · **Suggested figure for publication:** FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD  *(prosecution support — DO NOT file in the spec)*

**§101 eligibility — LOW–MODERATE risk.** The claims recite concrete operations on a machine:
computing a content hash over a canonically-serialized, specifically-enumerated set of effective
configuration fields read from a stored run record; deterministic confidence caps keyed to
objective verification-stage and disfavored-treatment signals; a gated logistic mapping that is
applied only when a committed fit is trustworthy and is otherwise honestly withheld; a grounding
determination between cited authorities and retrieved passages; and a deterministic verdict
derivation — producing a concrete technical effect: a run identity that is reproducible across
default drift (enabling deterministic replay recognition) and a verdict driven by objective
grounding and good-law signals rather than a model self-report. The logistic-calibration
component carries the higher §101 exposure (a mathematical concept). The drafting response is to
foreground the concrete system and effect under Step 2A prong 2 (practical application) and Step
2B (inventive concept): the inventive concept is the configuration-pinned identity and the
grounding-gated verdict, not the calibration formula. PART D states honestly that the logistic
(Platt) transform *alone* is not patentable — the claimed matter is the specific applied
combination.

**Controlling legal authorities (quoted).** Quoted verbatim from `filing-kit/legal-authorities.md`
(re-verify each quote and pin-cite against the official source before filing).

*35 U.S.C. § 101 — Inventions patentable:* "Whoever invents or discovers any new and useful
process, machine, manufacture, or composition of matter, or any new and useful improvement
thereof, may obtain a patent therefor, subject to the conditions and requirements of this title."
The judicial exception (Alice, 573 U.S. at 216): "Laws of nature, natural phenomena, and abstract
ideas are not patentable."

*35 U.S.C. § 103 — Conditions for patentability; non-obvious subject matter:* "A patent for a
claimed invention may not be obtained, notwithstanding that the claimed invention is not
identically disclosed as set forth in section 102, if the differences between the claimed
invention and the prior art are such that the claimed invention as a whole would have been obvious
before the effective filing date of the claimed invention to a person having ordinary skill in the
art to which the claimed invention pertains. Patentability shall not be negated by the manner in
which the invention was made."

*35 U.S.C. § 112(a) — Written description / enablement / best mode* (relevant because the
Detailed Description recites the best mode contemplated — the canonically-serialized eight-field
`inputHash`, the deterministic caps, the gated Platt fit with its sample thresholds, and the
verdict tree): "The specification shall contain a written description of the invention, and of the
manner and process of making and using it, in such full, clear, concise, and exact terms as to
enable any person skilled in the art to which it pertains, or with which it is most nearly
connected, to make and use the same, and shall set forth the best mode contemplated by the
inventor or joint inventor of carrying out the invention."

*Alice step one (Enfish).* Under Enfish, LLC v. Microsoft Corp., 822 F.3d 1327, 1335-36 (Fed. Cir.
2016), "the first step in the Alice inquiry … asks whether the focus of the claims is on the
specific asserted improvement in computer capabilities … or, instead, on a process that qualifies
as an 'abstract idea' for which computers are invoked merely as a tool." The claims here are
directed to a *specific technical improvement* — pinning a generated-answer run's identity to the
**stored effective configuration actually used** (prompt versions and sampling temperatures, to
the deliberate exclusion of module defaults) by content hash so the identity is invariant under
later default drift and supports deterministic replay recognition, and deriving a verdict gated by
objective verification-stage status, good-law treatment, and citation grounding — not to the
abstract idea of "scoring an answer" or to the calibration math.

*Alice step two (Alice/Mayo).* Under Alice Corp. v. CLS Bank Int'l, 573 U.S. 208, 217-18 (2014),
step two is "a search for an 'inventive concept'—i.e., an element or combination of elements that
is 'sufficient to ensure that the patent in practice amounts to significantly more than a patent
upon the [ineligible concept] itself.'" Per Mayo Collaborative Servs. v. Prometheus Labs., Inc.,
566 U.S. 66, 72 (2012), "to transform an unpatentable law of nature into a patent-eligible
application of such a law, one must do more than simply state the law of nature while adding the
words 'apply it.'" The inventive concept here is not the logistic transform stated abstractly but
the specific applied combination: an effective-configuration-bound content-addressable identity
joined to a confidence that is deterministically capped on objective defects, calibrated only
when a committed fit meets minimum-sample thresholds (and otherwise honestly labeled
uncalibrated), and a verdict gated by grounding and good-law signals — significantly more than the
calibration formula itself.

*DDR "rooted in computer technology."* Under DDR Holdings, LLC v. Hotels.com, L.P., 773 F.3d 1245,
1257 (Fed. Cir. 2014), the claimed solution is "necessarily rooted in computer technology in order
to overcome a problem specifically arising in the realm of computer networks." The problems
solved — a run identity that silently changes when a module's global default prompt version or
sampling temperature later drifts, and a non-deterministic LLM whose self-reported confidence does
not reflect ungrounded or no-longer-good-law citations — arise specifically from
configuration-driven, stochastic LLM software systems, and the configuration-pinned
content-addressable receipt and grounding-gated verdict are computing-rooted solutions to them.

*Graham factual inquiries.* Under Graham v. John Deere Co., 383 U.S. 1, 17-18 (1966): "Under §
103, the scope and content of the prior art are to be determined; differences between the prior
art and the claims at issue are to be ascertained; and the level of ordinary skill in the
pertinent art resolved. Against this background, the obviousness or nonobviousness of the subject
matter is determined. Such secondary considerations as commercial success, long felt but unsolved
needs, failure of others, etc., might be utilized to give light to the circumstances surrounding
the origin of the subject matter sought to be patented." The four factual inquiries are worked
through in the **§103 Graham analysis** below (scope/content, differences, level of ordinary
skill, and secondary considerations — for which **none is established to date**); this subsection
supplies the controlling text rather than repeating that analysis.

*KSR "predictable results."* Under KSR Int'l Co. v. Teleflex Inc., 550 U.S. 398, 416 (2007), "the
combination of familiar elements according to known methods is likely to be obvious when it does
no more than yield predictable results." The combination here yields a *non-predictable* result:
hashing the **stored effective** configuration (rather than the live/default configuration) yields
an identifier that is invariant under subsequent default changes — the precise property that makes
deterministic replay recognition possible — whereas the seemingly natural choice of hashing the
current configuration silently changes the identity and defeats replay; binding that
drift-invariant identity to a verdict gated by stage status, good-law treatment, and grounding
closes two failure modes the separate known elements leave open, as developed in **Why
non-obvious (KSR-proof)** below.

**Disclaimer of classical primitives (consistent with the specification).** The applicant does
not claim, and disclaims any construction of the claims that would reach, the classical
primitives standing alone: the cryptographic hash function (SHA-256), canonical JSON
serialization, content-addressable hashing/memoization, logistic (Platt) calibration,
retrieval-augmented citation grounding, and verifier-model/self-consistency patterns. The
recited integrity properties are structural binding under explicit cryptographic hypotheses
(collision-resistance of the hash; HMAC-PRF for any keyed chaining), are tamper-evident and not
tamper-proof, and concern structural binding rather than the absolute hardness of SHA-256; the
recordkeeping is single-writer; any assurance/notation methodology is aligned, not certified.

**§103 Graham analysis.**
1. *Scope/content of prior art:* content-addressed hashing and memoization; prompt/version
   pinning; logistic (Platt) probability calibration (Platt 1999); retrieval-augmented
   generation (RAG) citation grounding and attribution; LLM self-consistency and verifier-model
   patterns; deterministic canonical serialization.
2. *Differences:* the prior art hashes inputs or content generally and pins versions generally;
   none binds a generated-answer run's identity specifically to the **stored effective
   configuration actually used** (effective prompt versions and sampling temperatures, to the
   explicit exclusion of module defaults) so that the identity is invariant to later default
   drift and supports deterministic replay recognition; and none derives the verdict from a
   calibrated-and-capped confidence **gated by verification-stage status and citation grounding /
   good-law treatment** rather than by the model's self-report, with calibration applied only
   above trust thresholds and honestly withheld otherwise.
3. *Level of ordinary skill:* a practitioner in applied machine learning / LLM systems with
   working knowledge of content hashing, probability calibration, and retrieval-augmented
   generation.
4. *Secondary considerations:* none established to date; a long-felt-need argument is available
   on the technical gap — that an identity drawn from drifting module defaults silently
   mis-identifies the same logical run, and that a model self-report does not reflect bad-law or
   ungrounded citations — but it should be asserted as the unaddressed failure mode, not as
   market success.

**Why non-obvious (KSR-proof).** The non-predictable technical reason is that pinning the run
identity to the *stored effective* configuration (rather than to current module defaults)
produces an identifier that is invariant under subsequent default changes — the precise property
that makes deterministic replay recognition possible — whereas the seemingly natural choice of
hashing the live configuration yields an identifier that silently changes when a default drifts,
defeating replay. Combining that effective-config-bound identity with a verdict that is gated by
objective stage status, good-law treatment, and citation grounding (and a calibration that is
withheld unless trustworthy) closes two failure modes — silent run mis-identification and
confident-but-ungrounded/bad-law answers — that the separate known elements leave open; the
combination yields more than the predictable sum of hashing, version pinning, calibration, and
RAG grounding. The examiner inquiry to anticipate: whether hashing an effective configuration is
an obvious design choice over hashing inputs/version pins — distinguish on the deliberate
exclusion of module defaults, the resulting drift-invariance, and the replay-recognition effect.

---

## PART E — IDS REFERENCES (file as PTO/SB/08; expand with your own ppubs.uspto.gov search)
- John C. Platt, "Probabilistic Outputs for Support Vector Machines and Comparisons to
  Regularized Likelihood Methods," in Advances in Large Margin Classifiers (A. J. Smola, P.
  Bartlett, B. Schölkopf & D. Schuurmans, eds.), MIT Press, 1999, pp. 61–74 (NPL — attach copy).
- National Institute of Standards and Technology, FIPS PUB 180-4, "Secure Hash Standard (SHS),"
  U.S. Department of Commerce, August 2015 (defining SHA-256) (NPL — attach copy).
- Literature/patents on content-addressable storage and memoization by content hash (search & add).
- Literature/patents on retrieval-augmented generation (RAG) and citation grounding/attribution
  for language models (search & add).
- Literature on LLM self-consistency and verifier-model / chain-of-verification patterns
  (search & add).
- Literature on probability calibration of classifier scores (Platt scaling, isotonic
  regression) (search & add).
- **Applicant's own public disclosure (NPL — attach capture + date):** the Verified Legal AI
  public page at `https://kojie.works/verified-legal-ai/` and this Guardian Posse / Energration
  monorepo describing the replay-identity `inputHash` construction over effective configuration,
  the multi-agent dual-pass verification, the confidence caps and gated calibration, and the
  grounded-verdict contract, first publicly disclosed 2026-06-20 (see the invention's public
  disclosure log). Capture a dated PDF/screenshot on filing day; the 35 U.S.C. § 102(b)(1)(A)
  grace period applies but the disclosure must still be listed in the IDS.

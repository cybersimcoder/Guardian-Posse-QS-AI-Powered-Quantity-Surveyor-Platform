# Non-Provisional Utility Application Packet — #05 OPM (Outvoting-Prevention Monitor)

> Source disclosure: `inventions/05-opm-formal-monitor.md`. Honesty rules per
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
RUNTIME ASSERTION OF A MACHINE-PROVED SEVERITY-GATING THEOREM EMBEDDED IN A CRYPTOGRAPHICALLY ATTESTED PER-COMPUTATION RECEIPT

### Cross-Reference to Related Applications
This application claims the benefit of U.S. Provisional Application No. 63/XXX,XXX, filed
June 22, 2026, the entire disclosure of which is incorporated herein by reference.
*(Fill in the real provisional number from your filing receipt; if no provisional was
actually filed for this invention, replace this section with "Not applicable.")*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to runtime integrity and assurance for real-time
telemetry verification systems, and more particularly to detecting, at production time, when a
deterministic evidence-combination computation has diverged from a machine-checked formal
specification, and to recording that detection in a content-addressable attestation record.

**The problem.** A deterministic evidence-combination algorithm used in real-time telemetry
verification — for example, a combiner that maps a set of per-check reliability scores to a
single trust score — can be formally specified and machine-checked in an interactive theorem
prover. In typical practice, however, the formal proof and the deployed runtime implementation
remain two separate artifacts: the proof resides in a theorem-prover source file, while the
implementation resides in a separately written program in another language. Two failure modes
follow from this separation. First, there is no mechanism that carries the formal guarantee
into the live runtime data stream, so a downstream consumer of a verification result cannot
determine which formal properties, if any, actually backed the computation that produced it.
Second, and more critically, there is no mechanism that detects, at the moment of computation,
when the runtime has produced a result that violates a machine-proved invariant. If numerical
divergence (for example, floating-point instability), a poisoned input value, or a subtle
implementation defect causes the runtime to emit a result that exceeds a proved upper bound,
existing arrangements have no way to detect or record that condition at the computation site,
and no way to distinguish such a divergence from an ordinary, expected verification outcome.
There is therefore a need to assert a machine-checked property at each individual runtime
computation, to classify a violation of that property distinctly from an ordinary verification
failure, and to bind the assertion outcome into an auditable record associated with the exact
computation that produced it.

### Brief Summary of the Invention

A runtime monitor evaluates, immediately after each execution of a deterministic
evidence combiner, a bound that has been independently proved by a machine-checked theorem
about that combiner, and asserts that the combiner's integer output does not exceed the proved
bound for each high-severity (hard-failed) input. The combiner maps a list of per-check
(weight, reliability) pairs to a trust score equal to the weighted geometric mean of the
reliabilities; a sorry-free theorem proves that a single hard failure of weight w_j bounds the
score by ε_hard^(w_j / Σ w_i) regardless of how many other checks pass at maximum confidence.
The monitor computes the integer form of that bound and asserts that the produced integer
confidence does not exceed it plus a principled one-unit tolerance that accounts for symmetric
IEEE-754 double-rounding on both sides of the comparison. The per-assertion outcome is written
into a structured field of a per-computation attestation receipt, the receipt is reduced to a
SHA-256 content digest, and a failed assertion — meaning the runtime confidence strictly
exceeds the machine-proved upper bound by more than the tolerance — is classified as a security
event distinct from an ordinary business-logic verification failure, so that it can be
separately logged, alerted, and audited independently of the telemetry verdict. The result is a
proof-annotated attestation receipt that carries machine-readable provenance of which formal
guarantees backed the computation and whether the runtime assertions of those guarantees
passed.

### Brief Description of the Several Views of the Drawing

- FIG. 1 is a block diagram of a real-time telemetry verifier embodying the runtime monitor,
  showing the evidence combiner, the runtime assertion module, and the attestation-receipt
  generator that produces a digested, proof-annotated record.
- FIG. 2 is a flowchart of the per-computation assertion method: combine evidence, identify
  hard-failed checks, compute the machine-proved bound for each, assert with tolerance, and
  emit results into the receipt.
- FIG. 3 illustrates the divergence-detection semantics: a passing assertion (confidence within
  the proved bound) versus a failing assertion (confidence strictly above the bound plus
  tolerance) classified as a security event.
- FIG. 4 is a diagram of the propagation manifest mapping each proved-property identifier to its
  theorem-prover source file, theorem name, proof status, runtime check family, and receipt
  field name, enabling a downstream consumer of a receipt to resolve provenance back to the
  machine-checked proof.

### Detailed Description of the Invention

The following describes embodiments in sufficient detail to enable a person of ordinary skill
to make and use the invention, and discloses the best mode contemplated.

**System context (FIG. 1).** A real-time telemetry verifier receives a decoded payload and runs
a set of deterministic checks over it, each check producing a result comprising a check
identifier (`checkId`), a pass/fail flag (`passed`), a severity classification (`severity` ∈
{`info`, `soft`, `hard`}), and, for checks having a continuous pass-comfort margin, a margin
value m ∈ [0,1]. An evidence combiner maps the check results to a single integer confidence in
[0,100]. A runtime assertion module evaluates a machine-proved bound after the combiner runs.
An attestation-receipt generator assembles a per-computation record and reduces it to a content
digest.

**The evidence combiner and its variables.** Each check result is mapped to a reliability
r_i ∈ [ε_hard, 1] and to a per-family weight w_i, then combined as a weighted geometric mean in
the log domain:

```
T = exp( Σ w_i · ln(r_i) / Σ w_i )   ∈ [ε_hard, 1]
confidence C = round(100 · T)        ∈ [0, 100]
```

where:
- `r_i` is the reliability of check i, assigned as follows: a failed hard check is assigned
  `ε_hard`; a failed soft check is assigned `ε_soft` (with ε_hard ≪ ε_soft); a passing check
  having a continuous margin m is assigned `ρ_floor + (1 − ρ_floor) · m`; and a passing
  structural/binary check having no margin is assigned the identity reliability 1. A non-finite
  reliability is clamped fail-closed to ε_hard so it can never inflate the score.
- `w_i` is the weight of the check family to which check i belongs, identified by the prefix of
  `checkId` preceding the first ".". A non-positive or non-finite weight falls back to a unit
  weight 1.
- `ε_hard` is a reliability floor assigned to a hard failure (in the best mode, 1e-4);
  `ε_soft` is the reliability assigned to a soft failure (in the best mode, 0.5); `ρ_floor` is
  the reliability of a passing margin-bearing check at zero margin (in the best mode, 0.85).
- `Σ w_i` is the total weight over all checks in the list.
- `round(·)` denotes round-half-to-nearest to the nearest integer.

The combiner formula is the classical weighted geometric mean / log-evidence (weighted
noisy-AND) family and is **not claimed** as the invention; it is recited only to define the
quantity the monitor asserts upon.

**The machine-proved severity-gating bound.** A theorem, proved in an interactive theorem
prover (in the implemented embodiment, Isabelle/HOL; session `VeriGate_Trust`; file
`formal/VeriGate/VTS_Properties.thy`; theorem `vts_severity_gate`), establishes the following
under its stated hypotheses (each weight w > 0, each reliability r ∈ [ε, 1], and 0 < ε ≤ 1):

> For any hard-failed check j with reliability r_j = ε_hard and any other checks with
> r_i ∈ [ε_hard, 1]:
>
>     T ≤ ε_hard ^ (w_j / Σ w_i)
>
> A single hard failure bounds T regardless of how many other checks pass at maximum
> confidence — no number of passing checks can outvote a single hard failure.

The proof proceeds from the fact that ln(r_i) ≤ 0 for every r_i ≤ 1, so the weighted log-sum is
at most the hard-failure term w_j · ln(ε_hard) alone, which after division by Σ w_i and
exponentiation yields the stated bound. The theorem is machine-checked with no `sorry` and no
`oops` in its gated session — it is a discharged theorem, not a hand-written assertion. The
proof establishes a mathematical bound on the real-valued combiner under its explicit
arithmetic hypotheses; it does not assert anything about the floating-point implementation
beyond what the runtime tolerance below accounts for.

**The runtime assertion (FIG. 2), best mode.** Immediately after the combiner returns the
integer confidence C, a runtime monitor module (in the implemented embodiment,
`lib/verigate-edge/src/opm.ts`, function `runOpm`) performs the following for the same check
list and policy passed to the combiner:

1. Identify the set H of hard-failed checks: those with `passed === false` and
   `severity === "hard"`. If H is empty, the severity-gating property holds vacuously and the
   monitor returns an empty result set.
2. Compute the total weight Σ w_i over all checks; if it is zero, return an empty result set.
3. For each hard-failed check j ∈ H:
   a. compute the real-valued bound `B_real = ε_hard ^ (w_j / Σ w_i)`;
   b. compute the integer bound `B_j = round(100 · B_real)`;
   c. **assert** that the integer confidence satisfies `C ≤ B_j + 1`; and
   d. emit a structured assertion result.

The structured assertion result (type `FormalAssertionResult`) comprises: the theorem
identifier asserted (`theorem`, e.g. `"VTS_Properties.vts_severity_gate"`); a formal
specification version (`specVersion`, bumped whenever the asserted theorem's definition
changes); the triggering check identifier (`checkId`); the integer proved bound
(`assertedBound = B_j`); the observed confidence (`observedValue = C`); the boolean assertion
outcome (`passed`); and a human-readable `detail` string describing the pass or the violation.

**The +1 tolerance (principled, not arbitrary).** The asserted relation is `C ≤ B_j + 1`. The
single integer unit of tolerance is a conservative, symmetric allowance for IEEE-754
double-precision rounding occurring on both sides of the comparison: the runtime confidence C is
itself the result of `round(100 · T)`, and the bound B_j is the result of `round(100 · B_real)`,
where both T and B_real are computed by finite-precision exponential and logarithm routines.
A one-unit allowance absorbs the worst-case opposite-direction rounding of the two independently
rounded quantities without admitting any false positive on a correct implementation. A genuine
divergence, by contrast, produces a gap `C − B_j > 1`, which is unambiguously real and cannot be
attributed to rounding.

**Divergence semantics and security-event classification (FIG. 3).** A passing assertion
(`C ≤ B_j + 1`) confirms that the runtime stayed within its machine-proved specification for
the hard-failed check j. A failing assertion (`C > B_j + 1`) means the runtime produced a
confidence strictly greater than the machine-proved upper bound by more than the rounding
tolerance. This is treated not as a business-logic verification failure (in which confidence is
merely higher or lower than a human expectation) but as a distinct security event indicating
numerical instability, a poisoned or tampered input margin, or an implementation that no longer
matches the formally verified specification. The security-event classification is separate from
the telemetry verdict: it is separately recordable, separately alertable, and auditable
independently of whether the payload itself was accepted or rejected.

**Cryptographic receipt integration.** The array of assertion results is written into the
`formalAssertions` field of a per-computation attestation receipt
(type `AttestationReceipt`), alongside a `provedProperties` field listing the theorem
identifiers that apply unconditionally to every computation (in the implemented embodiment:
`VTS_Properties.vts_bounded` (bounded), `VTS_Properties.vts_cons_mono_second` (monotone), and
`NeurPac_Codebook.lossless` (lossless reconstruction)). The completed receipt body — all fields
except the digest — is canonicalized and reduced to a SHA-256 content digest stored in the
`digest` field, so that the formal-compliance status is part of the content-addressable record.

This produces a **proof-annotated attestation receipt**: a per-computation record carrying not
only the verdict and confidence but also machine-readable provenance of which formal guarantees
backed the computation and whether the runtime assertions of those guarantees passed.

**Honest scope of the digest.** The `digest` is a non-keyed SHA-256 over the canonicalized
receipt body. It is tamper-EVIDENT for transport — it detects accidental corruption and binds
the assertion outcome to the rest of the receipt content — but it is NOT tamper-PROOF and NOT an
authentication mechanism: because it is non-keyed, any party can recompute it, so it is
forgeable by a party that also rewrites the body. The structural binding it provides holds under
the stated cryptographic hypothesis of collision resistance of the underlying hash; the
invention does not assert, and does not depend on a claim of, the computational hardness of
SHA-256 itself. Per-record authenticity (for example, a per-node digital signature) is future
work and is not claimed here. In the prototype the receipt is produced by a single writer.

**Propagation via the compliance manifest (FIG. 4).** A machine-readable propagation manifest
(in the implemented embodiment, `formal/compliance-manifest.json`) maps each proved-property
identifier to: the theorem-prover source file, the theorem name, the proof status (sorry-free or
not), the runtime check families to which it applies, a flag indicating whether it is asserted
at runtime, the runtime module that asserts it, and the receipt field name carrying its result.
Any tool consuming a receipt can resolve an entry of `provedProperties` or `formalAssertions`
back to the specific source file, theorem name, and proof status. The manifest's metric
identifiers and assurance-methodology notation are ALIGNED with external assurance frameworks
(for example, ARCOS-program metric identifiers and GSN/SACM-style assurance-case notation) but
are NOT certified by, and imply no endorsement by, any such program or standards body.

**Worked example (best mode).** A real-time edge verifier evaluates a decoded Link-16-class
track payload under the best-mode policy: ε_hard = 1e-4, ε_soft = 0.5, ρ_floor = 0.85, and
per-family weights including codebook = schema = range = corruption = codeword = 2.5,
consistency = 1.5, drift = 0.8, with a default weight of 1.0. Suppose the corruption check
hard-fails (so r_corruption = ε_hard = 1e-4, w_corruption = 2.5) while five other checks pass at
identity reliability with weights summing to a total of, for instance, Σ w_i = 12.5. The
combiner returns T = exp((2.5 · ln(1e-4)) / 12.5) = (1e-4)^(0.2) ≈ 0.1585, so the integer
confidence is C = round(100 · 0.1585) = 16. The monitor computes for the hard-failed corruption
check B_real = (1e-4)^(2.5/12.5) = (1e-4)^(0.2) ≈ 0.1585 and B_j = round(100 · 0.1585) = 16, and
asserts C ≤ B_j + 1, i.e. 16 ≤ 17, which passes. The receipt records a `FormalAssertionResult`
with `theorem = "VTS_Properties.vts_severity_gate"`, `assertedBound = 16`, `observedValue = 16`,
and `passed = true`. Now suppose a numerical defect or a poisoned margin instead caused the
combiner to emit C = 42 while the same hard failure was present; the monitor would compute the
same B_j = 16, find 42 > 17, set `passed = false`, classify the result as a security event, and
embed that outcome in the SHA-256-digested receipt — surfacing a divergence that an ordinary
range or schema check would not detect because the value 42 is itself a structurally valid
confidence in [0,100].

**Implementation notes.** In the best mode the combiner, the monitor, and the receipt generator
execute synchronously on the deterministic edge hot path so that the assertion is evaluated at
every individual computation rather than in a separate offline audit. The monitor is a pure
function of the same check list, integer confidence, and policy used by the combiner, so it adds
no additional input dependencies and is itself deterministic and replayable from the receipt.

**Scope and limitations (honest disclosure).** The classical building blocks are individually
known and are NOT claimed: the weighted geometric mean / log-evidence combiner (documented in
the implementation as not invented by the applicant); the severity-gating property as a
mathematical fact (it follows from the convexity/sign of the logarithm — the contribution is the
machine-checked proof and its runtime assertion, not the underlying math); interactive theorem
provers such as Isabelle/HOL as tools; SHA-256 as a hash; and general runtime-assertion
frameworks (for example, design-by-contract pre/postconditions or annotation-derived runtime
monitors). The invention resides in the specific applied combination: asserting a MACHINE-PROVED
(sorry-free) theorem at EACH individual runtime computation of a real-time evidence combiner,
embedding the per-assertion outcome in a SHA-256-digested per-computation attestation receipt
alongside resolvable proved-property identifiers, and classifying an assertion violation as a
distinct security-event category. The machine-checked theorem holds only under its explicit
arithmetic hypotheses (positive weights; reliabilities in [ε, 1]; 0 < ε ≤ 1); the receipt digest
provides structural tamper-evidence under the collision-resistance hypothesis of the hash and is
not an authentication or tamper-proofing mechanism; the assurance-methodology notation is aligned
with but not certified by external assurance frameworks; and the prototype operates as a single
writer with synthetic, non-fielded policy parameters and demonstration data.

### Claims

What is claimed is:

1. A method for detecting computational divergence from a machine-checked formal specification
   in a real-time telemetry verification system, the method comprising:
   executing a deterministic evidence combiner that maps a list of per-check results, each
   per-check result having a check identifier, a pass/fail flag, a severity classification, and
   a weight, to an integer confidence by computing a weighted geometric mean of per-check
   reliabilities;
   after said executing, and for each hard-failed check having a hard severity classification
   and a failed flag, computing an integer bound equal to a rounding of one hundred times a
   reliability floor raised to a power equal to the weight of that hard-failed check divided by
   a total weight over the list, wherein said integer bound is a machine-checked theorem-proved
   upper bound on the integer confidence under a single hard failure;
   asserting that the integer confidence does not exceed said integer bound plus a single-unit
   tolerance accounting for symmetric double-precision rounding on both sides of the comparison;
   recording, for each hard-failed check, a structured assertion result comprising an identifier
   of the machine-checked theorem, the integer bound, the integer confidence, and a boolean
   assertion outcome, into a formal-assertions field of a per-computation attestation receipt;
   reducing a canonicalized body of the per-computation attestation receipt to a content digest
   such that the assertion result is bound into a content-addressable record; and
   classifying an assertion outcome in which the integer confidence exceeds said integer bound
   plus the single-unit tolerance as a security event distinct from a business-logic
   verification failure.

2. The method of claim 1, wherein the machine-checked theorem is a sorry-free interactive
   theorem-prover theorem establishing that, for any hard-failed check of weight w_j among
   checks each having a reliability in a closed interval bounded below by the reliability floor
   and above by one, the weighted geometric mean does not exceed the reliability floor raised to
   the power of w_j divided by the total weight.

3. The method of claim 1, wherein the content digest is a non-keyed SHA-256 digest over the
   canonicalized body that provides tamper-evidence under a collision-resistance hypothesis of
   the underlying hash and is not relied upon as an authentication of the per-computation
   attestation receipt.

4. The method of claim 1, wherein the single-unit tolerance is exactly one integer unit and the
   integer confidence and the integer bound are each computed as a rounding of one hundred times
   a respective real-valued exponential quantity, such that a difference greater than one between
   the integer confidence and the integer bound is unattributable to said rounding.

5. The method of claim 1, wherein, when no check in the list has both a hard severity
   classification and a failed flag, no assertion result is recorded and the machine-checked
   upper bound is treated as holding vacuously.

6. The method of claim 1, further comprising recording into a proved-properties field of the
   per-computation attestation receipt a set of theorem identifiers that apply unconditionally
   to the executing of the deterministic evidence combiner, the proved-properties field being
   bound into the content digest together with the formal-assertions field.

7. The method of claim 6, further comprising resolving, by a downstream consumer of the
   per-computation attestation receipt and via a machine-readable propagation manifest, each
   theorem identifier in the proved-properties field or the formal-assertions field to a
   theorem-prover source file, a theorem name, and a proof status.

8. The method of claim 7, wherein the machine-readable propagation manifest further maps each
   theorem identifier to one or more runtime check families and to a receipt field name carrying
   a result of the corresponding theorem.

9. The method of claim 1, wherein the reliability of a failed hard check is a hard reliability
   floor, the reliability of a failed soft check is a soft reliability greater than the hard
   reliability floor, the reliability of a passing check having a continuous margin is a
   per-check floor plus a complement of the per-check floor times the margin, and the
   reliability of a passing check having no margin is one.

10. The method of claim 9, wherein a non-finite reliability is clamped to the hard reliability
    floor and a non-positive or non-finite weight is replaced by a unit weight, such that the
    integer confidence cannot exceed the machine-checked upper bound by reason of a poisoned
    reliability or weight.

11. The method of claim 1, wherein the asserting is performed synchronously on a deterministic
    edge hot path at each individual execution of the deterministic evidence combiner, the
    asserting being a pure function of the same list of per-check results, integer confidence,
    and policy used by said executing.

12. The method of claim 1, wherein the security event is logged, alerted, and audited
    independently of a telemetry verdict derived from the list of per-check results.

13. The method of claim 1, wherein the structured assertion result further comprises a formal
    specification version that is changed whenever a definition of the machine-checked theorem
    changes.

14. The method of claim 1, wherein the weight of a check is determined by a check family
    identified by a prefix of the check identifier preceding a first delimiter, and the total
    weight is a sum of the weights of all checks in the list.

15. A system for real-time telemetry verification, comprising one or more processors and memory
    storing instructions that, when executed, cause the system to: apply a deterministic
    evidence combiner that computes a weighted geometric mean of per-check reliabilities to
    produce an integer confidence; store an identifier of a sorry-free machine-checked theorem
    proving an upper bound on the combiner output conditioned on a hard failure; after each
    execution of the combiner, evaluate for each hard-failed check the machine-checked upper
    bound and assert that the integer confidence does not exceed the bound plus a single-unit
    rounding tolerance; classify an assertion in which the integer confidence exceeds the bound
    plus the tolerance as a security event distinct from a business-logic verification failure;
    and generate a per-computation attestation receipt that includes the assertion result and is
    reduced to a content digest.

16. The system of claim 15, wherein the instructions further cause the system to write into the
    per-computation attestation receipt a set of theorem identifiers applying unconditionally to
    the combiner output and to bind both the assertion result and the set of theorem identifiers
    into the content digest.

17. The system of claim 15, wherein the content digest is a non-keyed SHA-256 digest providing
    tamper-evidence under a collision-resistance hypothesis and not relied upon as an
    authentication of the per-computation attestation receipt.

18. The system of claim 15, wherein the instructions further cause the system to expose a
    machine-readable propagation manifest that maps each said theorem identifier to a
    theorem-prover source file, a theorem name, a proof status, a runtime check family, and a
    receipt field name.

19. A non-transitory computer-readable medium storing instructions that, when executed by one or
    more processors, cause the one or more processors to: execute a deterministic evidence
    combiner that maps a list of per-check results to an integer confidence by a weighted
    geometric mean of per-check reliabilities; after said executing, compute for each hard-failed
    check an integer bound equal to a rounding of one hundred times a reliability floor raised to
    a power equal to that check's weight divided by a total weight, the integer bound being a
    machine-checked theorem-proved upper bound on the integer confidence under a single hard
    failure; assert that the integer confidence does not exceed the integer bound plus a
    single-unit rounding tolerance; record the assertion result into a formal-assertions field of
    a per-computation attestation receipt that is reduced to a content digest; and classify an
    assertion in which the integer confidence exceeds the integer bound plus the tolerance as a
    security event distinct from a business-logic verification failure.

20. The non-transitory computer-readable medium of claim 19, wherein the instructions further
    cause the one or more processors to record, into a proved-properties field bound into the
    content digest, a set of theorem identifiers resolvable via a machine-readable propagation
    manifest to a theorem-prover source file, a theorem name, and a proof status.

### Abstract of the Disclosure

A runtime monitor evaluates, after each execution of a deterministic evidence combiner that
computes a weighted geometric mean of per-check reliabilities to produce an integer confidence,
a bound established by a sorry-free machine-checked theorem stating that a single hard failure of
weight w bounds the score by a reliability floor raised to the power w divided by total weight.
For each hard-failed check the monitor computes the integer bound and asserts that the integer
confidence does not exceed it plus one unit, a tolerance for symmetric double-rounding. The
per-assertion outcome is written into a per-computation attestation receipt that is reduced to a
SHA-256 content digest, and a violation is classified as a security event distinct from an
ordinary verification failure. A machine-readable manifest maps proved-property identifiers to
their theorem-prover source, name, and proof status, yielding a proof-annotated, auditable
record of which formal guarantees backed each computation.

---

## PART B — DRAWINGS (draft as black-and-white line art; ~4 sheets)

- **FIG. 1** Block diagram: decoded payload → deterministic checks → evidence combiner
  (weighted geometric mean → integer confidence) → runtime assertion module (machine-proved
  bound per hard-failed check) → attestation-receipt generator (formalAssertions +
  provedProperties → SHA-256 digest). Label the digest "tamper-evident, non-keyed, not
  authentication."
- **FIG. 2** Flowchart of the per-computation method: execute combiner → identify hard-failed
  checks → (none ⇒ vacuous, empty results) → for each, compute B_j = round(100·ε_hard^(w_j/Σw))
  → assert C ≤ B_j + 1 → emit FormalAssertionResult into receipt → digest.
- **FIG. 3** Divergence semantics: left, passing assertion (C ≤ B_j + 1 → "within proved
  spec"); right, failing assertion (C > B_j + 1 → "security event: runtime diverged from
  machine-checked proof"), shown as a distinct category from the telemetry verdict.
- **FIG. 4** Propagation manifest: a row mapping a theorem identifier → source file → theorem
  name → proof status (sorry-free) → runtime check family → receipt field name, with an arrow
  from a receipt's `provedProperties` / `formalAssertions` entry back to the proof.

Total drawing sheets: 4. Suggested figure for publication: **FIG. 1**.

---

## PART C — APPLICATION DATA SHEET (PTO/AIA/14) DATA
- **Title:** RUNTIME ASSERTION OF A MACHINE-PROVED SEVERITY-GATING THEOREM EMBEDDED IN A CRYPTOGRAPHICALLY ATTESTED PER-COMPUTATION RECEIPT
- **Inventor:** James Michael Collins — residence: Russellville, Arkansas, USA; mailing: 3509 E 4th St, Russellville, AR 72802, USA
- **Applicant:** inventor (or Guardian Posse, LLC if assignment executed)
- **Attorney docket no.:** GP-NP-05
- **Domestic benefit:** Provisional 63/XXX,XXX filed 2026-06-22 (confirm or set "none")
- **Drawing sheets:** 4 · **Suggested figure for publication:** FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD  *(prosecution support — DO NOT file in the spec)*

**§101 eligibility — LOW risk.** The claims recite concrete technical operations performed in a
real-time telemetry verification system: executing a deterministic evidence combiner, computing
a machine-checked theorem-proved bound at each computation, asserting a bounded relation with a
principled rounding tolerance, embedding the assertion outcome in a SHA-256-digested
per-computation record, and classifying a violation as a distinct security event. These produce
a concrete technical effect — detecting, at the computation site, a runtime divergence from a
machine-checked specification that is otherwise undetectable because the diverged value is itself
a structurally valid confidence — and improve the integrity/assurance of a computing system, not
an abstract idea. Argue Step 2A prong 2 (practical application: the security-event detection and
the content-addressable proof-annotated receipt) and Step 2B (inventive concept: the specific
combination of machine-proved bound + per-computation runtime assertion + cryptographic receipt
embedding + security-event classification). Honesty note for the file: the underlying weighted
geometric mean and the severity-gating inequality are mathematical facts and are NOT, standing
alone, patentable; the eligible invention is the system that asserts the machine-proved bound at
each runtime computation and attests the outcome. Disclaim the classical primitives (weighted
geometric mean / log-evidence combiner, SHA-256, interactive theorem provers, generic
design-by-contract runtime assertions) in prosecution exactly as in the specification.

**Controlling legal authorities (quoted).** The statutory text governing eligibility,
non-obviousness, and the written-description/enablement/best-mode requirement is reproduced
verbatim below (re-verify each quote and pin-cite against the official source before filing):

- *35 U.S.C. § 101 — Inventions patentable:* "Whoever invents or discovers any new and useful
  process, machine, manufacture, or composition of matter, or any new and useful improvement
  thereof, may obtain a patent therefor, subject to the conditions and requirements of this
  title." The judicial exception (Alice, 573 U.S. at 216): "Laws of nature, natural phenomena,
  and abstract ideas are not patentable."
- *35 U.S.C. § 103 — Conditions for patentability; non-obvious subject matter:* "A patent for a
  claimed invention may not be obtained, notwithstanding that the claimed invention is not
  identically disclosed as set forth in section 102, if the differences between the claimed
  invention and the prior art are such that the claimed invention as a whole would have been
  obvious before the effective filing date of the claimed invention to a person having ordinary
  skill in the art to which the claimed invention pertains. Patentability shall not be negated by
  the manner in which the invention was made."
- *35 U.S.C. § 112(a) — Written description / enablement / best mode* (relevant because PART A
  expressly enables the construction and discloses the best mode — the Isabelle/HOL session and
  theorem, the `runOpm` module, the policy constants, and the worked numerical example): "The
  specification shall contain a written description of the invention, and of the manner and
  process of making and using it, in such full, clear, concise, and exact terms as to enable any
  person skilled in the art to which it pertains, or with which it is most nearly connected, to
  make and use the same, and shall set forth the best mode contemplated by the inventor or joint
  inventor of carrying out the invention."

*Alice step one (Enfish).* Under Enfish, LLC v. Microsoft Corp., 822 F.3d 1327, 1335-36 (Fed.
Cir. 2016), "the first step in the Alice inquiry … asks whether the focus of the claims is on the
specific asserted improvement in computer capabilities … or, instead, on a process that qualifies
as an 'abstract idea' for which computers are invoked merely as a tool." The focus of these
claims is a specific improvement in computing-system integrity: asserting a sorry-free
machine-checked theorem-proved bound at each individual runtime computation of a deterministic
evidence combiner, classifying a violation as a security event distinct from a business-logic
verification failure, and binding the per-assertion outcome into a content-addressable receipt.
That is a concrete technical improvement — detecting, at the computation site, a runtime
divergence from a machine-checked specification whose diverged value is itself a structurally
valid confidence and therefore invisible to schema/range/checksum checks — not the abstract math
the combiner uses as an input.

*Alice step two (Alice/Mayo).* Under Alice Corp. v. CLS Bank Int'l, 573 U.S. 208, 217-18 (2014),
step two is "a search for an 'inventive concept'—i.e., an element or combination of elements that
is 'sufficient to ensure that the patent in practice amounts to significantly more than a patent
upon the [ineligible concept] itself.'" Per Mayo Collaborative Servs. v. Prometheus Labs., Inc.,
566 U.S. 66, 72 (2012), "to transform an unpatentable law of nature into a patent-eligible
application of such a law, one must do more than simply state the law of nature while adding the
words 'apply it.'" The claims do far more than recite the severity-gating inequality: the
inventive concept is the *specific applied combination* — per-computation runtime assertion of
the machine-proved bound with a principled symmetric double-rounding tolerance, embedding of the
assertion outcome in a SHA-256-digested per-computation attestation receipt alongside
manifest-resolvable proved-property identifiers, and distinct security-event classification of a
violation — which is "significantly more" than the underlying weighted-geometric-mean bound.
Consistent with DDR Holdings, LLC v. Hotels.com, L.P., 773 F.3d 1245, 1257 (Fed. Cir. 2014), the
claimed solution is "necessarily rooted in computer technology in order to overcome a problem
specifically arising in the realm of computer networks" — the problem of a deployed real-time
verifier silently diverging from its machine-checked specification on a live telemetry hot path,
a problem that has no analog outside the runtime computing environment. (Honesty note, consistent
with the LOW §101 rating above: the weighted geometric mean and the severity-gating inequality
are mathematical facts and are NOT, standing alone, patentable; the eligible invention is the
system that asserts the machine-proved bound at each runtime computation and attests the
outcome.)

*Graham / KSR (integrated with the Graham analysis below).* Under Graham v. John Deere Co., 383
U.S. 1, 17-18 (1966): "Under § 103, the scope and content of the prior art are to be determined;
differences between the prior art and the claims at issue are to be ascertained; and the level of
ordinary skill in the pertinent art resolved. Against this background, the obviousness or
nonobviousness of the subject matter is determined. Such secondary considerations as commercial
success, long felt but unsolved needs, failure of others, etc., might be utilized to give light
to the circumstances surrounding the origin of the subject matter sought to be patented." The
four Graham factual inquiries are applied in the **§103 Graham analysis** that follows (scope and
content of the art; differences; level of ordinary skill; secondary considerations — none
established to date, with long-felt need raised solely as the unaddressed technical gap). Under
KSR Int'l Co. v. Teleflex Inc., 550 U.S. 398, 416 (2007), "[t]he combination of familiar elements
according to known methods is likely to be obvious when it does no more than yield predictable
results." Here the combination yields a *non-predictable* result: converting a static, once-proved
mathematical bound into a live per-computation divergence detector whose outcome is content-bound
into the same cryptographically digested record as the verdict catches a class of fault (a
structurally valid but proof-violating output caused by numerical instability, a poisoned margin,
or a tampered pipeline) that none of the separate elements — hand-written contracts,
analysis-time annotation monitors, proof-carrying executables, generic content hashing — detect.

**§103 Graham analysis.**
1. *Scope/content of prior art:* design-by-contract runtime assertion of programmer-written
   pre/postconditions (e.g., Eiffel); runtime-monitor generation from formal annotations on
   C/Ada source (e.g., Frama-C E-ACSL, SPARK); proof-carrying code / certificate-carrying
   executables; model-checking-derived temporal runtime monitors (e.g., from TLA+); SHA-256
   content hashing and content-addressable records; weighted geometric mean / log-evidence
   combiners.
2. *Differences:* the cited art either (a) asserts hand-written contracts rather than a
   machine-checked theorem; (b) operates at compile/analysis time on source rather than at
   runtime in a deployed hot path with the result embedded in a live per-computation record; (c)
   carries proofs with executables rather than with per-computation data records; or (d) checks
   temporal properties across steps rather than a pointwise arithmetic bound on a single
   computation output. None asserts a sorry-free machine-checked theorem at EACH individual
   runtime computation of a real-time evidence combiner AND records the per-assertion outcome in
   a SHA-256-digested per-computation attestation receipt AND classifies a violation as a
   distinct security-event category resolvable, via a manifest, back to the proof.
3. *Level of ordinary skill:* a practitioner in real-time verification/assurance engineering
   with working knowledge of interactive theorem provers, runtime monitoring, and cryptographic
   hashing of records.
4. *Secondary considerations:* none established to date; may be supported later by adoption or
   third-party reliance evidence. A long-felt-need argument is available on the technical gap —
   a runtime value that violates a proved invariant but is itself a structurally valid output is
   undetectable by schema/range/checksum checks — but it is asserted as the unaddressed failure
   mode, not as market success.

**Why non-obvious (KSR-proof).** The closest art treats the formal proof and the runtime as
separate artifacts: contracts are hand-written (so a "machine-checked theorem" is not what is
asserted), annotation-derived monitors run at analysis time on source, and proof-carrying code
binds proofs to executables, not to per-computation data. The specific, non-predictable
technical reason this combination is more than the sum of its parts is that it converts a static,
once-proved mathematical bound into a live per-computation tamper/divergence detector whose
outcome is content-bound into the same cryptographically digested record as the verdict, and
classifies a violation as a security event distinct from an ordinary verification failure — which
catches a class of fault (a structurally valid but proof-violating output caused by numerical
instability, a poisoned margin, or a tampered pipeline) that none of the separate elements
detect, and does so with a principled rounding tolerance that admits no false positive on a
correct implementation. The examiner inquiry to anticipate: whether embedding a runtime
assertion outcome in a hashed record is obvious — distinguish on the assertion being of a
sorry-free machine-checked theorem evaluated at every individual computation of a real-time
evidence combiner, the manifest-resolvable proof provenance, and the security-event
classification, none of which the cited runtime-assertion or proof-carrying-code art provides.

---

## PART E — IDS REFERENCES (file as PTO/SB/08; expand with your own ppubs.uspto.gov search)
- B. Meyer, "Applying 'Design by Contract'," IEEE Computer, vol. 25, no. 10, pp. 40-51 (Oct.
  1992) — runtime assertion of pre/postconditions and class invariants in Eiffel (NPL — attach
  copy).
- J. Signoles, N. Kosmatov & K. Vorobyov, "E-ACSL: Executable ANSI/ISO C Specification Language"
  / Frama-C E-ACSL plug-in user manual — runtime monitor generation from ACSL annotations on C
  source (NPL — attach copy).
- SPARK / Ada formal-annotation runtime checking literature (NPL — search & add).
- G. C. Necula, "Proof-Carrying Code," Proc. 24th ACM SIGPLAN-SIGACT Symp. on Principles of
  Programming Languages (POPL '97), pp. 106-119 (1997), and related certificate-carrying-code
  literature (NPL — attach copy).
- L. Lamport, "Specifying Systems: The TLA+ Language and Tools for Hardware and Software
  Engineers," Addison-Wesley (2002), and model-checking-derived runtime-monitor literature (NPL —
  search & add).
- NIST FIPS PUB 180-4, "Secure Hash Standard (SHS)," National Institute of Standards and
  Technology (Aug. 2015) — defines SHA-256 (NPL — attach copy; cited only for the content-digest
  primitive, which is not claimed).
- T. Nipkow, L. C. Paulson & M. Wenzel, "Isabelle/HOL: A Proof Assistant for Higher-Order Logic,"
  Lecture Notes in Computer Science vol. 2283, Springer (2002), and the current Isabelle/HOL
  documentation (NPL — attach copy; cited for the theorem-prover tool, which is not claimed).
- Literature on weighted geometric mean / log-evidence (weighted noisy-AND) combiners (NPL —
  search & add; cited only for the combiner, which is not claimed).
- **Applicant's own public disclosure (NPL — attach capture + date):** the live public VeriGate
  verification page at https://kojie.works/verigate, together with the Guardian Posse /
  Energration monorepo and public Replit deployment, describing the Outvoting-Prevention Monitor
  — the runtime assertion of the sorry-free Isabelle/HOL theorem `vts_severity_gate`, the
  `formalAssertions`/`provedProperties` receipt fields, the SHA-256 receipt digest, and the
  `formal/compliance-manifest.json` propagation manifest — first disclosed/deployed 2026-06-20
  (see the invention's public disclosure log; one-year U.S. bar date runs from 2026-06-20).
  Capture a dated PDF/screenshot on filing day; the 35 U.S.C. § 102(b)(1)(A) grace period applies
  but the disclosure must still be listed in the IDS.

# Non-Provisional Utility Application Packet — #06 Adversarial-Verifier Duality (VTS Sensitivity Analysis)

> Source disclosure: `inventions/06-vts-adversarial-duality.md`. Honesty rules per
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
SYSTEM AND METHOD FOR COMPUTING A MACHINE-PROVED PER-CHECK SENSITIVITY TABLE IMPLEMENTING ADVERSARIAL-VERIFIER DUALITY FOR A WEIGHTED-GEOMETRIC-MEAN EVIDENCE COMBINER AND EMBEDDING THE TABLE IN A CRYPTOGRAPHICALLY ATTESTED VERIFICATION RECEIPT

### Cross-Reference to Related Applications
This application claims the benefit of U.S. Provisional Application No. 63/XXX,XXX, filed
June 22, 2026, the entire disclosure of which is incorporated herein by reference.
*(Fill in the real provisional number from your filing receipt; if no provisional was
actually filed for this invention, replace this section with "Not applicable.")*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to telemetry and evidence verification systems, and
more particularly to runtime sensitivity analysis for an evidence-combination engine that
aggregates a plurality of per-check reliabilities into a single trust score, and to recording
the result of that analysis in a cryptographically attested verification record.

**The problem.** A deterministic verification pipeline may run a plurality of independent
checks over a payload and combine their per-check reliabilities into a single trust score using
a weighted combiner. An operator of such a pipeline confronts two questions for which there has
been no formally grounded, machine-readable answer. First, an *attack question*: if an adversary
can cause exactly one check in the pipeline to fail, which check, when failed, reduces the trust
score the most? Second, a *recovery question*: if the trust score is depressed by one or more
failing checks, which failing check, when repaired, recovers the score the most rapidly? These
two questions have ordinarily been treated as separate concerns and answered by informal, ad-hoc
weight assignment and ad-hoc prioritization, with no guarantee that the answer to one is even
consistent with the answer to the other, and with no auditable, tamper-evident record of the
ranking accompanying the trust score itself. As a result, an operator cannot demonstrate, from
the verification record alone, that the ranking used to prioritize defense and the ranking used
to prioritize repair are the same ranking, nor that either ranking follows necessarily from the
combiner's weight configuration rather than from human judgment. There is a need for a
verification system that computes, for each check, a deterministic sensitivity quantity tied to
a machine-checked formal result, that exposes the resulting priority ordering as a first-class
output, and that binds that output into the same attested record as the trust score so a
downstream consumer can audit the ranking together with the verdict.

### Brief Summary of the Invention

A verification system applies a weighted combiner to a plurality of per-check reliabilities to
produce a trust score and, in the same computation, produces a per-check sensitivity table. For
each passing check the system computes a gradient quantity expressing how many additional
confidence points a unit improvement of that check's margin would yield; for each failing check
the system computes a counterfactual lift factor equal to a per-check epsilon raised to the
negative of that check's weight share, together with an estimated recovered confidence. The
system holds a formal proof store containing machine-checked, sorry-free theorems establishing
that (i) repairing a failing check multiplies the trust score by a lift factor that grows with
the check's weight, (ii) an adversary able to fail exactly one check minimizes the trust score
by failing the maximum-weight check, and (iii) the lift from repairing a higher-weight check
exceeds the lift from repairing a lower-weight check — so that, as a corollary, the adversary's
optimal attack target, the verifier's highest-value repair, and the maximum-weight failing check
coincide. This adversarial-verifier duality makes one weight configuration simultaneously a
threat model and a repair-priority specification. The sensitivity table is embedded in a
content-addressable attestation receipt and covered by the receipt's digest, so the
formally-backed priority ranking is auditable and tamper-evident alongside the trust score and
verdict.

### Brief Description of the Several Views of the Drawing

- FIG. 1 is a block diagram of a verification system having an evidence combiner, a sensitivity
  analysis module, a formal proof store, and a receipt generator.
- FIG. 2 is a flowchart of the per-check sensitivity computation, branching between the gradient
  path for passing checks and the counterfactual-lift path for failing checks.
- FIG. 3 illustrates the adversarial-verifier duality: two failing checks of differing weight,
  the resulting two trust scores, and the coincidence of the adversary's optimal target with the
  verifier's highest-value repair at the maximum-weight check.
- FIG. 4 is a diagram of an attestation receipt showing the per-check sensitivity table embedded
  as a digest-covered field alongside the trust score, verdict, and proved-property identifiers.

### Detailed Description of the Invention

The following describes embodiments in sufficient detail to enable a person of ordinary skill to
make and use the invention, and discloses the best mode contemplated.

**Definitions and notation.** A verification pipeline evaluates a plurality of checks
`i = 1 … n` over a payload. Each check produces a per-check reliability `r_i ∈ [ε_hard, 1]` and
is assigned a positive weight `w_i > 0`. The constants used are:
- `ε_hard` — a hard-failure floor reliability, `0 < ε_hard ≤ 1`; a check that fails hard takes
  reliability `r_i = ε_hard`.
- `ε_soft` — a soft-failure floor reliability used for checks marked soft, with
  `0 < ε_hard ≤ ε_soft ≤ 1`.
- `ρ_floor` (`rhoFloor`) — a reliability floor mapping a passing check's normalized margin
  `m ∈ [0,1]` to a reliability `r = ρ_floor + (1 − ρ_floor)·m`; a passing binary check (no
  margin) is treated as `m = 1`, i.e. `r = 1`.
- `W = Σ w_i` — the total weight summed over all checks.
- `w_i / W` — the weight share of check `i` (the field `weightShare`).
- `T` — the trust score in `[ε_hard, 1]`.
- `confidence` — an integer in `[0,100]` equal to `round(100·T)`.

**The combiner (context, not claimed alone).** The trust score is the weighted geometric mean of
the per-check reliabilities, computed in the log domain:

```
T = exp( Σ wᵢ · ln rᵢ / Σ wᵢ )   ∈ [ε_hard, 1]
```

The weighted geometric mean / log-evidence combiner is a classical construction and is not
claimed in isolation; it is recited only as the environment in which the claimed sensitivity
table and duality result operate. As a property of this combiner, when one check `j` fails hard
(`r_j = ε_hard`) while every other check passes perfectly (`r_i = 1`), the trust score reduces
to the closed form

```
T = ε_hard^( w_j / Σ wᵢ ).                                          [severity-gating]
```

**Per-check sensitivity table (FIG. 2).** For each check the system emits a sensitivity record
having fields `{ checkId, passed, weight, weightShare, sensitivityType, sensitivityValue,
recoveredConfidence (failing only), detail }`. The computation branches on whether the check
passed.

*Passing check — gradient type.* The system computes the local sensitivity of the integer
confidence to that check's margin:

```
r = ρ_floor + (1 − ρ_floor)·m          (m = 1 for binary checks)
∂confidence/∂m ≈ 100 · T · (wᵢ/Σw) · (1 − ρ_floor) / r
```

The reported `sensitivityValue` is this gradient (rounded), and `detail` reports that each +1%
improvement in margin yields approximately `gradient × 0.01` additional confidence points,
identifying which passing checks are nearest their lower margin boundary, where improvements
matter most. In an implemented embodiment `r` is clamped from below by `ε_hard` to avoid division
by an arbitrarily small value.

*Failing check — counterfactual-lift type.* The system computes a counterfactual lift factor and
an estimated recovered confidence:

```
ε = (severity == "soft") ? ε_soft : ε_hard
liftFactor = ε^( − wⱼ / Σw )
recoveredConfidence ≈ min( 100, round( confidence × liftFactor ) )
```

Because `ε < 1`, the lift factor is strictly greater than 1 (repairing always helps) and
increases with the check's weight `wⱼ`. The reported `sensitivityValue` is `liftFactor`, and
`recoveredConfidence` is the estimate of the confidence that would result if the failing check
were repaired to a perfect pass. The `detail` annotates the failing check having the maximum lift
as the adversarial dual, i.e. the adversary's optimal attack target.

The table is sorted so that failing checks appear first in descending `sensitivityValue`, placing
the highest-lift (and therefore highest-priority) repair — which is also the adversary's optimal
target — at the head of the list, followed by passing checks in descending `sensitivityValue`.

**The formal results that back the table (FIG. 3).** Three machine-checked theorems, expressed in
the Isabelle/HOL theorem prover and residing in a formal proof store
(`formal/VeriGate/VTS_Properties.thy`), back the table. Each theorem holds under the stated
hypotheses — namely a non-empty list of `(weight, reliability)` pairs with every `w_i > 0`,
`0 < ε ≤ 1`, and `ε ≤ r_i ≤ 1` (the validity predicate `wr_valid`) — and each is sorry-free
(discharged with no `sorry`/`oops`).

1. *Lift factor* (`vts_lift_factor`): replacing a hard-failed check `(w_h, ε)` with a perfect
   pass `(w_h, 1)`, while all other checks are at `r = 1`, multiplies the trust score by

   ```
   T_repaired / T_failed = exp( − w_h · ln ε / (w_h + W_rest) ) = ε^( − w_h / Σw ),
   ```

   which is `> 1` because `ε < 1`, and grows with `w_h`.

2. *Adversarial optimality* (`vts_adversarial_optimal`): for two checks with `0 < w₁ < w₂` and the
   other check at `r = 1`,

   ```
   vts[(w₂, ε),(w₁, 1)] < vts[(w₁, ε),(w₂, 1)],
   ```

   i.e. failing the higher-weight check yields the strictly lower trust score; the adversary
   minimizes the trust score by failing the maximum-weight check.

3. *Dual symmetry* (`vts_dual_symmetry`): for `0 < w₁ < w₂`,

   ```
   ε^( − w₁ / (w₁+w₂) ) < ε^( − w₂ / (w₁+w₂) ),
   ```

   i.e. the lift from repairing the higher-weight check exceeds the lift from repairing the
   lower-weight check.

**The duality corollary.** Combining (2) and (3): among failing checks, the check that most
damages the trust score when failed is the same check that most benefits the trust score when
repaired, and both are the failing check with the maximum weight (`argmax wᵢ`). The adversary's
optimal attack target, the verifier's highest-value repair, and the maximum-weight failing check
coincide. Consequently a single weight configuration serves simultaneously as a formal threat
model (the attack surface ranked by impact) and as a repair-priority specification (the recovery
roadmap ranked by value), with a machine-checked proof that the two orderings are identical.

**Receipt integration (FIG. 4).** The sensitivity table is included as a `checkSensitivity` field
in a content-addressable attestation receipt. The receipt body, including the sensitivity table,
the trust score, the verdict, and identifiers of the proved properties, is canonically serialized
and a digest is computed over the canonicalized body; the receipt thereby covers the sensitivity
table under its digest so the formally-backed priority ranking is auditable and tamper-evident
alongside the verdict. The table is machine-generated and deterministic from the same check list,
confidence, and weight policy used to compute the trust score.

**Worked example (best mode).** Consider a pipeline of three checks with weights `w₁ = 1`,
`w₂ = 2`, `w₃ = 5`, so `W = 8`, and `ε_hard = 0.02`. Suppose check 3 (weight 5) fails hard while
checks 1 and 2 pass perfectly. By the severity-gating form, `T = 0.02^(5/8) ≈ 0.02^0.625`.
Numerically `ln 0.02 ≈ −3.912`, so `T = exp(0.625 × −3.912) ≈ exp(−2.445) ≈ 0.0867`, giving
`confidence = round(100·T) ≈ 9`. The counterfactual lift factor for check 3 is
`liftFactor = 0.02^(−5/8) ≈ exp(2.445) ≈ 11.53`, and the estimated recovered confidence is
`min(100, round(9 × 11.53)) = 100`. Had check 1 (weight 1) failed instead, its lift factor would
be `0.02^(−1/8) ≈ exp(0.489) ≈ 1.63` — far smaller. The table therefore ranks check 3 first as
both the adversary's optimal target and the verifier's highest-value repair, consistent with
`vts_adversarial_optimal` and `vts_dual_symmetry`. The best mode computes the weighted geometric
mean combiner over per-check reliabilities, computes the sensitivity table by the branch above
using `ε_hard`, `ε_soft`, and `ρ_floor` from the weight policy, sorts failing checks first by
descending lift, and embeds the table as a digest-covered field of the attestation receipt; the
three theorems are maintained sorry-free in an isolated, separately auditable formal session and
their identifiers are recorded in the receipt.

**Combination embodiment.** The sensitivity table and the duality-based ranking may be produced in
the same verification pass that asserts a machine-proved severity-gating bound at runtime (an
outvoting-prevention assertion), the two sharing a unified formal foundation and a common weight
accounting, so that the receipt records both the formal compliance status of the runtime
computation and the duality-backed priority table.

**Scope and limitations (honest disclosure).** The weighted geometric mean / log-evidence
combiner itself, gradient computation in general, sensitivity analysis as a concept, the general
concepts of adversarial analysis and of repair prioritization, severity-gating as a property of
the combiner, and the theorem-prover tooling are individually known and are not claimed in
isolation; the invention resides in the specific applied combination of (a) computing the
per-check sensitivity/lift table for the combiner, (b) the duality result that the adversary's
optimal attack target equals the verifier's highest-value repair equals the maximum-weight
failing check, backed by the specific sorry-free theorems `vts_lift_factor`,
`vts_adversarial_optimal`, and `vts_dual_symmetry`, and (c) embedding the resulting priority table
in a cryptographically attested receipt. The formal theorems hold only under their explicitly
stated hypotheses (a valid non-empty weight/reliability list with positive weights and
reliabilities in `[ε, 1]`); they establish properties of the combiner and of the priority
ordering, not the security of any cryptographic primitive. The receipt's digest provides
structural binding under a collision-resistance hypothesis on the underlying hash and renders the
record tamper-evident, not tamper-proof; a single-writer model is assumed. The recovered
confidence and gradient values are deterministic estimates derived from the integer confidence and
the weight policy, with bounded rounding error. Any methodology or assurance-case notation
referenced in a deployment is aligned with, not certified by, the corresponding bodies or
programs. In a prototype the check reliabilities and margins may be synthetic stand-ins; a
production deployment supplies real check results and a real weight policy.

### Claims

What is claimed is:

1. A method, performed by a verification system, of producing a formally-backed per-check
   priority ranking for an evidence-combination computation, the method comprising: assigning a
   respective positive weight to each check of a plurality of checks evaluated over a payload;
   applying a weighted geometric mean combiner, in a log domain, to per-check reliabilities of the
   plurality of checks to produce a trust score and an integer confidence; computing, for each
   failing check of the plurality, a counterfactual lift factor equal to a per-check epsilon
   reliability floor raised to a negative of a weight share of that failing check, the weight
   share being a ratio of that failing check's weight to a total weight of the plurality, and an
   estimated recovered confidence derived from the integer confidence and the lift factor;
   computing, for each passing check of the plurality, a gradient quantity expressing a change in
   the integer confidence per unit change of that passing check's margin; assembling a per-check
   sensitivity table from the computed lift factors, recovered confidences, and gradient
   quantities, the table ranking the failing checks in descending order of lift factor such that a
   maximum-weight failing check, which under machine-checked theorems is both an adversary's
   optimal attack target and a highest-value repair, appears first; and embedding the per-check
   sensitivity table in a content-addressable attestation receipt and computing a digest over a
   canonical serialization of the receipt such that the per-check sensitivity table is covered by
   the digest.

2. The method of claim 1, wherein the verification system holds a formal proof store containing
   machine-checked, sorry-free theorems establishing, under a validity hypothesis that the
   plurality of checks forms a non-empty list of weight-reliability pairs each having a positive
   weight and a reliability in a range from the per-check epsilon to one, that repairing a failing
   check multiplies the trust score by the lift factor equal to said epsilon raised to the negative
   of that check's weight share.

3. The method of claim 2, wherein the machine-checked theorems further establish that, among two
   checks of differing weight with all other checks at maximum reliability, failing the
   higher-weight check yields a strictly lower trust score than failing the lower-weight check,
   whereby an adversary able to fail exactly one check minimizes the trust score by failing the
   maximum-weight check.

4. The method of claim 3, wherein the machine-checked theorems further establish that a lift from
   repairing a higher-weight failing check strictly exceeds a lift from repairing a lower-weight
   failing check, whereby the adversary's optimal attack target, the verification system's
   highest-value repair, and the maximum-weight failing check coincide.

5. The method of claim 1, wherein computing the gradient quantity for a passing check comprises
   evaluating a product of the trust score, the passing check's weight share, and a quantity one
   minus a reliability floor, divided by a reliability of the passing check, the reliability being
   the reliability floor plus one minus the reliability floor multiplied by the passing check's
   normalized margin.

6. The method of claim 5, wherein a passing check lacking a margin is treated as having a maximum
   margin so that its gradient quantity reflects its weight share.

7. The method of claim 1, wherein the per-check epsilon reliability floor is selected, for each
   failing check, between a hard-failure floor and a soft-failure floor according to a severity of
   that failing check.

8. The method of claim 1, wherein each record of the per-check sensitivity table comprises a check
   identifier, a passed indicator, the weight, the weight share, a sensitivity type indicating
   gradient or counterfactual lift, a sensitivity value, and, for failing checks, the estimated
   recovered confidence.

9. The method of claim 1, wherein the estimated recovered confidence is computed as a minimum of
   one hundred and a rounding of the integer confidence multiplied by the lift factor.

10. The method of claim 1, wherein the attestation receipt further comprises the trust score, a
    verdict, and identifiers of proved properties, and wherein the digest renders the per-check
    sensitivity table tamper-evident under a collision-resistance hypothesis on a hash function
    used to compute the digest.

11. The method of claim 1, further comprising asserting, at the evidence-combination computation,
    a machine-proved severity-gating bound that the integer confidence does not exceed a rounding
    of one hundred times the per-check epsilon raised to the weight share of a hard-failed check,
    and recording a result of the asserting in the attestation receipt together with the per-check
    sensitivity table.

12. The method of claim 1, wherein the per-check sensitivity table is deterministic given the
    plurality of checks, the integer confidence, and a weight policy specifying the weights, the
    per-check epsilon reliability floors, and a reliability floor.

13. The method of claim 1, wherein the weight configuration of the plurality of checks
    constitutes simultaneously a threat model ranking the checks by adversarial impact and a repair
    priority specification ranking the checks by recovery value, the two rankings being identical
    by the machine-checked theorems.

14. A system for producing a formally-backed per-check priority ranking, the system comprising one
    or more processors and memory storing instructions that, when executed, cause the system to:
    apply a weighted geometric mean combiner in a log domain to per-check reliabilities of a
    plurality of weighted checks evaluated over a payload to produce a trust score and an integer
    confidence; compute, for each failing check, a counterfactual lift factor equal to a per-check
    epsilon reliability floor raised to a negative of that failing check's weight share and an
    estimated recovered confidence; compute, for each passing check, a gradient quantity expressing
    a change in the integer confidence per unit change of that check's margin; assemble a per-check
    sensitivity table ranking the failing checks in descending order of lift factor; and embed the
    per-check sensitivity table in a content-addressable attestation receipt and compute a digest
    over a canonical serialization of the receipt such that the table is covered by the digest.

15. The system of claim 14, further comprising a formal proof store holding machine-checked,
    sorry-free theorems establishing, under a stated validity hypothesis, that the lift factor
    equals the per-check epsilon raised to the negative weight share, that failing a higher-weight
    check yields a strictly lower trust score, and that repairing a higher-weight failing check
    yields a strictly greater lift, whereby a maximum-weight failing check is simultaneously an
    adversary's optimal attack target and the system's highest-value repair.

16. The system of claim 14, wherein the instructions further cause the system to select, for each
    failing check, the per-check epsilon reliability floor between a hard-failure floor and a
    soft-failure floor according to a severity of that failing check.

17. The system of claim 14, wherein the instructions further cause the system to compute the
    gradient quantity for a passing check as a product of the trust score, the passing check's
    weight share, and one minus a reliability floor, divided by a reliability of the passing check.

18. A non-transitory computer-readable medium storing instructions that, when executed by one or
    more processors, cause the one or more processors to: apply a weighted geometric mean combiner
    in a log domain to per-check reliabilities of a plurality of weighted checks evaluated over a
    payload to produce a trust score and an integer confidence; compute, for each failing check, a
    counterfactual lift factor equal to a per-check epsilon reliability floor raised to a negative
    of that failing check's weight share and an estimated recovered confidence; compute, for each
    passing check, a gradient quantity expressing a change in the integer confidence per unit change
    of that check's margin; assemble a per-check sensitivity table ranking the failing checks in
    descending order of lift factor such that a maximum-weight failing check appears first; and
    embed the per-check sensitivity table in a content-addressable attestation receipt and compute a
    digest over a canonical serialization of the receipt such that the table is covered by the
    digest.

19. The non-transitory computer-readable medium of claim 18, wherein the instructions further
    cause the one or more processors to verify, against a formal proof store of machine-checked
    sorry-free theorems, that under a stated validity hypothesis the failing check having the
    maximum weight is both an adversary's optimal attack target and a highest-value repair, and to
    record an identifier of the theorems in the attestation receipt.

20. The non-transitory computer-readable medium of claim 18, wherein each record of the per-check
    sensitivity table comprises a check identifier, a passed indicator, a weight, a weight share, a
    sensitivity type, a sensitivity value, and, for failing checks, the estimated recovered
    confidence, and wherein the per-check sensitivity table is deterministic given the plurality of
    checks, the integer confidence, and a weight policy.

### Abstract of the Disclosure

A verification system applies a weighted geometric mean combiner to per-check reliabilities to
produce a trust score and, in the same pass, computes a per-check sensitivity table. For each
failing check it computes a counterfactual lift factor equal to a per-check epsilon floor raised
to the negative of the check's weight share and an estimated recovered confidence; for each
passing check it computes a confidence gradient per unit margin. Machine-checked, sorry-free
theorems establish that repairing a failing check multiplies the score by that lift factor, that
failing a higher-weight check lowers the score most, and that repairing a higher-weight check
gives the greatest lift, so the adversary's optimal target, the verifier's highest-value repair,
and the maximum-weight failing check coincide. The table is embedded in a content-addressable
attestation receipt and covered by its digest, making the formally-backed priority ranking
auditable and tamper-evident alongside the trust score and verdict.

---

## PART B — DRAWINGS (draft as black-and-white line art; ~4 sheets)

- **FIG. 1** Block diagram: evidence combiner (weights + per-check reliabilities → trust score +
  confidence) → sensitivity analysis module → receipt generator; a formal proof store feeds
  theorem identifiers into the receipt. Label `ε_hard`, `ε_soft`, `ρ_floor`, `W = Σwᵢ`.
- **FIG. 2** Flowchart of the per-check sensitivity computation: for each check, branch on
  passed/failed → passing path computes gradient `100·T·(wᵢ/Σw)·(1−ρ_floor)/r` → failing path
  computes `liftFactor = ε^(−wⱼ/Σw)` and `recoveredConfidence`; sort failing-first by descending
  lift.
- **FIG. 3** Adversarial-verifier duality: two failing checks (weights w₁ < w₂), two resulting
  scores `ε^(w₂/Σw) < ε^(w₁/Σw)`, with arrows showing the adversary's optimal target and the
  verifier's highest-value repair both landing on the maximum-weight check.
- **FIG. 4** Attestation receipt diagram: `checkSensitivity` table embedded as a digest-covered
  field alongside trust score, verdict, and proved-property identifiers; digest over the canonical
  serialization.

Total drawing sheets: 4. Suggested figure for publication: **FIG. 3**.

---

## PART C — APPLICATION DATA SHEET (PTO/AIA/14) DATA
- **Title:** SYSTEM AND METHOD FOR COMPUTING A MACHINE-PROVED PER-CHECK SENSITIVITY TABLE
  IMPLEMENTING ADVERSARIAL-VERIFIER DUALITY FOR A WEIGHTED-GEOMETRIC-MEAN EVIDENCE COMBINER AND
  EMBEDDING THE TABLE IN A CRYPTOGRAPHICALLY ATTESTED VERIFICATION RECEIPT
- **Inventor:** James Michael Collins — residence: Russellville, Arkansas, USA; mailing: 3509 E 4th St, Russellville, AR 72802, USA
- **Applicant:** inventor (or Guardian Posse, LLC if assignment executed)
- **Attorney docket no.:** GP-NP-06
- **Domestic benefit:** Provisional 63/XXX,XXX filed 2026-06-22 (confirm or set "none")
- **Drawing sheets:** 4 · **Suggested figure for publication:** FIG. 3

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD  *(prosecution support — DO NOT file in the spec)*

**§101 eligibility — LOW-to-MODERATE risk.** The claims recite a mathematical sensitivity
computation, which alone could draw an abstract-idea rejection (Step 2A prong 1: a mathematical
concept). The drafts survive at prong 2 / Step 2B by reciting a concrete technical improvement
rather than the bare math: the per-check sensitivity/lift table is computed deterministically from
a weight policy, the failing-check ranking is produced by a specific construction
(`liftFactor = ε^(−wⱼ/Σw)`, sorted failing-first), the ranking is tied to specific machine-checked
theorems, and the table is embedded in a content-addressable attestation receipt and covered by
the receipt's digest, producing a concrete technical effect — an auditable, tamper-evident
priority ranking bound to the verdict that a downstream consumer can verify. The inventive concept
is this specific applied combination, not the weighted geometric mean, not gradient computation,
and not sensitivity analysis in the abstract; PART A states this disclaimer expressly. Argue
prong 2 on the receipt-embedding and the formal-proof binding, and Step 2B on the specific
construction and effect.

**Controlling legal authorities (quoted).** The statutory text is reproduced verbatim from
`filing-kit/legal-authorities.md`; re-verify each quote against the official source before filing.

*35 U.S.C. § 101 — Inventions patentable:* "Whoever invents or discovers any new and useful
process, machine, manufacture, or composition of matter, or any new and useful improvement
thereof, may obtain a patent therefor, subject to the conditions and requirements of this title."

*35 U.S.C. § 103 — Conditions for patentability; non-obvious subject matter:* "A patent for a
claimed invention may not be obtained, notwithstanding that the claimed invention is not
identically disclosed as set forth in section 102, if the differences between the claimed
invention and the prior art are such that the claimed invention as a whole would have been obvious
before the effective filing date of the claimed invention to a person having ordinary skill in the
art to which the claimed invention pertains. Patentability shall not be negated by the manner in
which the invention was made."

*35 U.S.C. § 112(a) — Written description / enablement / best mode* (relevant here because the
Detailed Description discloses an enabling, best-mode implementation — the closed-form lift and
gradient computations, the `ε_hard`/`ε_soft`/`ρ_floor` weight policy, the three named sorry-free
theorems, and the digest-covered receipt embedding): "The specification shall contain a written
description of the invention, and of the manner and process of making and using it, in such full,
clear, concise, and exact terms as to enable any person skilled in the art to which it pertains, or
with which it is most nearly connected, to make and use the same, and shall set forth the best mode
contemplated by the inventor or joint inventor of carrying out the invention."

*Alice step one (Enfish).* Under *Enfish, LLC v. Microsoft Corp.*, 822 F.3d 1327, 1335-36 (Fed.
Cir. 2016), "the first step in the Alice inquiry … asks whether the focus of the claims is on the
specific asserted improvement in computer capabilities … or, instead, on a process that qualifies
as an 'abstract idea' for which computers are invoked merely as a tool." The claims here focus on a
specific asserted improvement: deterministically computing, for a weighted evidence combiner, a
per-check sensitivity/lift table (`liftFactor = ε^(−wⱼ/Σw)`, gradient
`100·T·(wᵢ/Σw)·(1−ρ_floor)/r`), ranking failing checks failing-first, tying that ranking to
specific machine-checked sorry-free theorems, and embedding the table as a digest-covered field of
a content-addressable attestation receipt — producing an auditable, tamper-evident priority ranking
bound to the verdict. That is an improvement to verification-and-attestation functionality, not the
sensitivity-analysis idea for which a computer is merely a tool.

*Alice/Mayo step two (inventive concept).* Under *Alice Corp. v. CLS Bank Int'l*, 573 U.S. 208,
217-18 (2014): "First, we determine whether the claims at issue are directed to one of those
patent-ineligible concepts. … If so, we then ask, '[w]hat else is there in the claims before us?'
… We have described step two of this analysis as a search for an 'inventive concept'—i.e., an
element or combination of elements that is 'sufficient to ensure that the patent in practice amounts
to significantly more than a patent upon the [ineligible concept] itself.'" And under *Mayo
Collaborative Servs. v. Prometheus Labs., Inc.*, 566 U.S. 66, 72 (2012), one must "do more than
simply state the law of nature while adding the words 'apply it.'" The "significantly more" here is
the specific applied combination — the closed-form lift/gradient table for the combiner, its
binding to the sorry-free theorems `vts_lift_factor`, `vts_adversarial_optimal`, and
`vts_dual_symmetry`, and its embedding in a digest-covered attestation receipt — not the bare
weighted geometric mean, gradient computation, or sensitivity analysis, which PART A expressly
disclaims and which are not claimed in isolation.

*DDR "rooted in computer technology."* Under *DDR Holdings, LLC v. Hotels.com, L.P.*, 773 F.3d
1245, 1257 (Fed. Cir. 2014), eligibility lies where the claimed solution is "necessarily rooted in
computer technology in order to overcome a problem specifically arising in the realm of computer
networks." The claimed solution is rooted in the technology of a deterministic verification
pipeline and its attestation receipts: it overcomes the problem that an operator could not
demonstrate, from the verification record alone, that the defense ranking and the repair ranking
are the same ranking and follow necessarily from the weight configuration — a problem arising only
because the trust score is produced and consumed as machine-attested records.

*Graham (factual inquiries) and KSR (predictable results).* These authorities frame, and do not
duplicate, the **§103 Graham analysis** set out immediately below. Under *Graham v. John Deere
Co.*, 383 U.S. 1, 17-18 (1966): "Under § 103, the scope and content of the prior art are to be
determined; differences between the prior art and the claims at issue are to be ascertained; and
the level of ordinary skill in the pertinent art resolved. Against this background, the obviousness
or nonobviousness of the subject matter is determined. Such secondary considerations as commercial
success, long felt but unsolved needs, failure of others, etc., might be utilized to give light to
the circumstances surrounding the origin of the subject matter sought to be patented." The four
Graham inquiries — prior-art scope/content, differences, level of ordinary skill, and secondary
considerations — are applied to this invention in the numbered analysis below; consistent with the
honesty rule, no secondary consideration is asserted ("none established to date"), and long-felt
need is raised only as the unaddressed technical gap. Under *KSR Int'l Co. v. Teleflex Inc.*, 550
U.S. 398, 416 (2007), "[t]he combination of familiar elements according to known methods is likely
to be obvious when it does no more than yield predictable results." The claimed combination does
*more* than yield a predictable aggregation: it converts one weight configuration into a single
object that is simultaneously a machine-proved threat model and a machine-proved repair-priority
plan — a coincidence that is proved as a sorry-free theorem rather than assumed — which is the
specific, non-predictable technical reason the combination exceeds the sum of its parts (see "Why
non-obvious (KSR-proof)" below).

**§103 Graham analysis.**
1. *Scope/content of prior art:* weighted evidence-combination theories (e.g., Dempster-Shafer,
   MYCIN-style certainty factors); general sensitivity analysis and gradient methods in
   optimization; heuristic threat-modeling/risk-scoring frameworks (STRIDE, DREAD, CVSS);
   Shapley-value / feature-attribution methods from machine-learning interpretability;
   theorem-prover tooling (Isabelle/HOL) generally; content-addressable / hash-digested records
   generally.
2. *Differences:* none of these proves adversarial-verifier duality as a formal theorem for the
   weighted geometric mean combiner (that the adversary's optimal attack target equals the
   verifier's highest-value repair equals the maximum-weight failing check); none integrates a
   sensitivity/lift table into a cryptographically attested runtime receipt backed by
   machine-checked sorry-free proofs; the risk-scoring frameworks are heuristic and not formally
   proved; Shapley values assume a cooperative-game setting and a combinatorial computation,
   whereas the claimed result is a closed-form consequence of a non-cooperative (minimax)
   single-check-failure model.
3. *Level of ordinary skill:* a practitioner in verification/security engineering with working
   knowledge of evidence combiners, basic real analysis (logarithms/exponentials), and
   cryptographic hashing, optionally with exposure to interactive theorem proving.
4. *Secondary considerations:* none established to date; a long-felt-need argument is available on
   the technical gap — operators had no formally grounded, machine-readable, attested ranking that
   is provably identical for defense and repair — but assert it as the unaddressed technical gap,
   not as commercial success, industry praise, or licensing.

**Why non-obvious (KSR-proof).** The closest approaches treat the attack question and the recovery
question separately and heuristically. The non-predictable technical insight is that, for the
weighted geometric mean combiner, the two questions have a single closed-form answer — the
maximum-weight failing check — and that this coincidence is provable as a sorry-free theorem
(`vts_adversarial_optimal` with `vts_dual_symmetry`, supported by `vts_lift_factor`) rather than
asserted heuristically, and that the resulting ranking can be emitted as a deterministic table
bound into an attested receipt. Combining a sensitivity table with an attested receipt does not
merely yield a predictable aggregation; it converts one weight configuration into a single object
that is simultaneously a machine-proved threat model and a machine-proved repair-priority plan,
auditable from the record alone. The attorney/examiner inquiry to anticipate: whether ranking
checks by weight is obvious — distinguish on the formal proof of *coincidence* of the two
orderings under the specific combiner and on the attested-receipt embedding, neither of which the
heuristic frameworks provide.

**Honesty notes for prosecution.** Claim only the specific applied combination; never the weighted
geometric mean, gradient computation, sensitivity analysis, adversarial analysis, repair
prioritization, severity-gating, or the theorem prover in isolation (all expressly NOT claimed in
the disclosure). The theorems hold only under their stated validity hypotheses and prove
properties of the combiner and ordering, not the hardness of any hash. The receipt digest provides
structural binding under a collision-resistance hypothesis and is tamper-evident, not
tamper-proof; single-writer is assumed. Any assurance-case methodology/notation is aligned with,
not certified by, the relevant bodies/programs.

---

## PART E — IDS REFERENCES (file as PTO/SB/08; expand with your own ppubs.uspto.gov search)
- Dempster, A.P., "Upper and Lower Probabilities Induced by a Multivalued Mapping," Annals of
  Mathematical Statistics 38(2):325-339 (1967); Shafer, G., *A Mathematical Theory of Evidence*,
  Princeton University Press (1976) (NPL — attach copies).
- Shortliffe, E.H. & Buchanan, B.G., "A Model of Inexact Reasoning in Medicine," Mathematical
  Biosciences 23(3-4):351-379 (1975) (MYCIN certainty factors) (NPL — attach copy).
- Saltelli, A., Ratto, M., Andres, T., et al., *Global Sensitivity Analysis: The Primer*, John
  Wiley & Sons (2008) (sensitivity analysis and gradient methods) (NPL — attach copy; search & add
  others).
- FIRST.org, "Common Vulnerability Scoring System (CVSS) v3.1: Specification Document" (2019)
  (NPL — attach copy). Microsoft, "The STRIDE Threat Model" and "DREAD" risk-rating documentation
  (search & add copies).
- Shapley, L.S., "A Value for n-Person Games," in *Contributions to the Theory of Games* II,
  Annals of Mathematics Studies 28:307-317, Princeton University Press (1953); Lundberg, S.M. &
  Lee, S.-I., "A Unified Approach to Interpreting Model Predictions" (SHAP), NeurIPS 2017
  (feature attribution) (NPL — attach copies).
- Nipkow, T., Paulson, L.C. & Wenzel, M., *Isabelle/HOL: A Proof Assistant for Higher-Order
  Logic*, Lecture Notes in Computer Science Vol. 2283, Springer (2002) (theorem-prover tooling
  environment) (NPL — attach copy).
- Merkle, R.C., "Protocols for Public Key Cryptosystems," Proc. 1980 IEEE Symposium on Security
  and Privacy, pp. 122-134 (1980) (content-addressable / hash-digested records); NIST FIPS 180-4,
  "Secure Hash Standard (SHS)" (2015) (NPL — attach copies; search & add others).
- **Applicant's own public disclosure (NPL — attach capture + date):** the live public page
  https://kojie.works/trust (the VeriGate trust / formal-methods posture page surfacing the
  Isabelle/HOL machine-checked, sorry-free properties of the trust-score combiner), together with
  the Guardian Posse / Energration monorepo and public Replit deployment describing the VTS
  sensitivity analysis (`computeVtsSensitivity` in `lib/verigate-edge/src/opm.ts`), the
  `CheckSensitivity` / `checkSensitivity` receipt field (`lib/verigate-contract/src/schemas.ts`),
  and the sorry-free Isabelle theorems `vts_lift_factor`, `vts_adversarial_optimal`, and
  `vts_dual_symmetry` (`formal/VeriGate/VTS_Properties.thy`), first publicly disclosed 2026-06-20
  (see the invention's public disclosure log). The one-year bar date under 35 U.S.C. §
  102(b)(1)(B) runs from 2026-06-20. Capture a dated PDF/screenshot on filing day; the 35 U.S.C. §
  102(b)(1)(A) grace period applies but the disclosure must still be listed in the IDS.

# Non-Provisional Utility Application Packet — #02 VeriGate Edge Attestation & Trust Score (VTS)

> Source disclosure: `inventions/02-verigate-edge-attestation-vts.md`. Honesty rules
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
TWO-TIER EDGE ATTESTATION SYSTEM WITH WEIGHTED-RELIABILITY TRUST SCORE AND CONTENT-ADDRESSABLE FORMAL-PROPERTY RECEIPT

### Cross-Reference to Related Applications
This application claims the benefit of U.S. Provisional Application No. 63/XXX,XXX, filed
June 22, 2026, the entire disclosure of which is incorporated herein by reference. This
application is related to the concurrently or previously filed application directed to keyed
round-trip attestation of a codebook-decoded payload (Attorney Docket GP-NP-01), the entire
disclosure of which is incorporated herein by reference.
*(Fill in the real provisional number from your filing receipt; if no provisional was
actually filed for this invention, replace the first sentence with "Not applicable.")*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to real-time integrity verification of decoded data
payloads at the network edge, and more particularly to combining heterogeneous integrity
evidence into a single bounded trust score and emitting a reproducible attestation record
within a constrained latency budget.

**The problem.** An edge device that reconstructs a payload — for example by decoding compact
codewords against a shared codebook, or by reassembling telemetry over a constrained link —
must decide quickly and deterministically whether the reconstructed payload can be relied
upon. Several independent checks each yield partial evidence of differing kinds and differing
severity: a codebook identity/version check, a schema/protocol-structure check, a numeric
value-range check, a silent-corruption self-checksum check, a decoded-size drift check, a
cross-field consistency check, and a keyed codeword round-trip check that authenticates the
binding between the consumed codeword and the codebook actually used. These checks are
heterogeneous: some are binary structural checks, some produce a continuous "how close to the
boundary" margin, and some are critical while others are merely cautionary.

Two naïve ways of fusing such evidence each fail in a characteristic way. Averaging the check
outcomes lets a single critical failure be numerically masked by many passing checks, so a
payload that hard-fails one critical check can still receive a high aggregate score.
Conversely, requiring every check to pass (a logical AND) discards the useful continuous
margin of the continuous checks, collapsing "barely inside the bound" and "comfortably inside
the bound" to the same result and providing no graduated confidence. A further difficulty is
that any override added on top of a fusion rule to force a critical failure to dominate is a
bolted-on clamp that is itself a source of divergence between an intended specification and a
running implementation. There is therefore a need for a verifier that (a) fuses heterogeneous
evidence of differing severity, (b) makes a single critical failure dominate the result by
construction rather than by a post-hoc override, (c) preserves the continuous margins of
continuous checks, (d) emits a reproducible, tamper-evident attestation record fast enough to
sit on the hot path, and (e) records, within that same record, whether the running computation
stayed within its own stated mathematical bounds.

### Brief Summary of the Invention

A two-tier verification system attests a reconstructed payload. In a first (edge) tier, a
configured verifier executes a plurality of bespoke per-domain integrity checks over a
decoded-payload envelope and a local configuration, each check producing an outcome, a
severity, and — for continuous checks — a bounded margin. Each check is mapped to a
reliability value in a bounded interval [ε_hard, 1] according to its outcome and severity: a
failed critical (hard) check maps to a small floor ε_hard, a failed cautionary (soft) check
maps to a higher floor ε_soft, a passing continuous check maps between a configured reliability
floor and one in proportion to its margin, and a passing binary check maps to one; a
non-finite reliability collapses to ε_hard so it can never inflate the result. The reliabilities
are combined, per a configured per-family weighting, into a single bounded trust score, and a
verdict is derived from the worst check severity. One of the checks is a keyed codeword
round-trip check that authenticates the binding between the consumed codeword and the codebook
the decoder used. The edge tier then assembles an attestation receipt comprising the trust
score, the verdict, the per-check results, a content hash of the input, formal-property fields
that record which machine-checked properties apply and whether the running computation stayed
within a machine-proved severity-gating bound, and a content digest computed over a canonical
serialization of the receipt body. In a second (core) tier operating off the hot path, the
receipt and, where supplied, the payload are re-examined by independently re-deriving the
edge verdict from the payload rather than trusting the receipt's self-reported contents. The
technical effect is graduated, severity-dominated trust scoring in which a single critical
failure bounds the score by construction, with a reproducible, tamper-evident record carrying
its own formal-compliance status.

### Brief Description of the Several Views of the Drawing

- FIG. 1 is a block diagram of the two-tier system: an edge verifier (checks → reliability
  mapping → weighted combiner → trust score + verdict → receipt with digest) and a deferred
  core tier that re-derives the verdict from the payload.
- FIG. 2 is a flowchart of the edge-tier verification method from envelope intake through
  receipt emission within a latency budget.
- FIG. 3 illustrates the reliability mapping: hard-fail floor, soft-fail floor,
  continuous-margin reliability, binary identity, and the fail-closed collapse of a non-finite
  reliability.
- FIG. 4 is a graph illustrating intrinsic severity gating: a single hard-failed check
  bounding the trust score despite other passing checks.
- FIG. 5 is a structure diagram of the attestation receipt, including the input hash, per-check
  results, the formal-property fields (applicable proved properties, runtime formal assertions,
  and per-check sensitivity), and the content digest.

### Detailed Description of the Invention

The following describes embodiments in sufficient detail to enable a person of ordinary skill
to make and use the invention, and discloses the best mode contemplated. An exemplary
implementation resides in the packages `verigate-contract` (shared wire schemas, canonical
serialization, hashing, and the keyed codeword tag), `verigate-edge` (the edge verifier, the
checks, the trust-score combiner, and the runtime formal-property monitor), and a core service
(`verigateCore`) implementing the deferred deep-check tier.

**Definitions and constants.** The following symbols are used throughout:
- `ε_hard` (`epsHard`): the reliability assigned to a failed critical (hard) check; default
  `1e-4`.
- `ε_soft` (`epsSoft`): the reliability assigned to a failed cautionary (soft) check; default
  `0.5`, with `ε_hard ≪ ε_soft`.
- `ρ_floor` (`rhoFloor`): the reliability floor for a passing continuous check at zero margin;
  ρ_floor ∈ (0, 1], default `0.85`.
- `m`: a continuous pass-comfort margin in [0, 1] attached to a continuous check (1 =
  comfortably inside, 0 = at the boundary).
- `rᵢ`: the reliability of check i, in [ε_hard, 1].
- `wᵢ`: the weight of the family of check i (a per-family weight keyed by the check identifier's
  prefix), with a configured `defaultWeight` (default `1.0`) used for any family not listed.
- `T`: the bounded trust score in [ε_hard, 1]; `confidence = round(100·T)`, an integer in
  [0, 100].

**Payload envelope (FIG. 1, FIG. 2).** A decoded payload is presented to the edge verifier as
an envelope comprising: a payload identifier; a codebook reference having an identifier, a
version, and a source node; a schema identifier naming the expected protocol/structure of the
decoded fields; a decode timestamp; the decoded fields as a record; optionally the decoded
size in bytes; and optionally a keyed codeword round-trip attestation comprising a key
identifier, the consumed codeword bits, a monotonic sequence number, the encoder's keyed tag,
and optionally a previous block's tag for chain binding.

**The bespoke per-domain checks (FIG. 2).** A configured verifier runs the following checks, in
order, as pure synchronous functions over the envelope and a local configuration (no network,
no machine-learning model on the hot path). Each returns a check result having a check
identifier, a pass/fail outcome, a severity ∈ {info, soft, hard}, an optional detail string,
optional observed/expected values, and an optional margin:
1. *Codebook check* — verifies the envelope's codebook identifier exists in the locally
   provisioned registry (unknown id ⇒ hard fail) and that the version is in the accepted set
   (unaccepted version ⇒ soft fail, flagged as possible drift); otherwise passes.
2. *Schema check* — verifies the schema identifier is known (unknown ⇒ hard), all required
   fields are present (missing ⇒ hard), and each present field has the declared type (type
   mismatch ⇒ hard); otherwise passes.
3. *Range check* — for each numeric field with declared bounds, fails (default hard, or a
   per-field-configured severity) if the value is below the minimum, above the maximum,
   not-a-number, or non-finite; otherwise passes and attaches, as the check margin, the
   worst (closest-to-a-bound) per-field margin computed as `m = 1 − |value − center| /
   half_width` where `center = (min + max)/2` and `half_width = (max − min)/2`, clamped to
   [0, 1] (a one-sided or degenerate window yields no margin).
4. *Drift check* — if the schema declares an expected decoded-size window and a decoded size
   is supplied, fails soft when the size is non-finite or outside the window (flagged as
   possible codebook drift); otherwise passes with a margin computed by the same
   center/half-width formula over the size window.
5. *Corruption check* — if the payload carries a self-checksum string field, recomputes a
   SHA-256 over the canonicalized data with the checksum field omitted and fails hard on
   mismatch (silent corruption or tampering); an absent checksum is informational (integrity
   not independently verifiable), not a failure.
6. *Consistency check* — evaluates the schema's declarative cross-field consistency rules; a
   rule fires (fails, at the rule's configured severity) when its antecedent predicate holds
   for the payload but its consequent predicate does not — an impossible *combination* of
   fields (for example, supersonic speed at ground level, or airborne with zero battery) that
   the per-field range checks accept individually; the first violation is returned.
7. *Codeword round-trip check (CRTA)* — if the envelope carries a keyed codeword attestation,
   recomputes the keyed tag from the codeword the decoder actually consumed and the codebook
   the decoder believes it used, and compares it to the encoder's tag. An absent attestation is
   informational; an attestation referencing a key identifier for which no shared key is
   provisioned is a soft caveat; a tag mismatch is a hard failure indicating a
   substituted/drifted codebook or a tampered codeword that may nonetheless decode to a
   structurally valid payload. When a previous-block tag is supplied, the recomputed tag is
   chain-bound (computed over the codebook identifier, version, consumed bits, sequence, and
   previous tag) and the check is reported as a chain check distinct from the base round-trip
   check. This keyed check is the subject of the related application (Docket GP-NP-01) and is
   incorporated here as one input among the fused checks.

**Reliability mapping (FIG. 3).** Each check result is mapped to a reliability rᵢ as follows:
- a failed hard check → `ε_hard`;
- a failed soft check → `ε_soft`;
- a passing check carrying a continuous margin m → `ρ_floor + (1 − ρ_floor)·m`;
- a passing structural/binary check with no margin → `1` (identity);
- additionally, before combination, each reliability is clamped to [ε_hard, 1] and any
  non-finite reliability (for example, from a poisoned margin) is collapsed to `ε_hard`, so a
  malformed input fails closed and can never inflate the score or violate the bounds.

**The combiner (FIG. 4).** The reliabilities are combined as a weighted geometric mean
evaluated in the log domain:

```
T = exp( Σ wᵢ · ln rᵢ  /  Σ wᵢ )      ∈ [ε_hard, 1]
confidence = round(100 · T)
```

where the weight of each check is the weight of its family (the check-identifier prefix before
the first "."), looked up in a configured weight table with a fallback default weight, and
where a non-positive or non-finite weight is replaced by a unit weight so the convex
combination is well defined. *The weighted geometric mean / log-evidence combiner is a
classical evidence-fusion form and is expressly NOT claimed as new in this disclosure.* What
is provided here is the specific applied combination: the bespoke per-domain checks above, the
particular reliability/severity/margin mapping, the fail-closed collapse, the inclusion of the
keyed codeword round-trip check as one fused input, the two-tier architecture, and the
content-addressable receipt carrying formal-property fields described below.

Because the combiner is multiplicative in the log domain, severity gating is intrinsic to the
mathematics rather than a bolted-on override: since `ln rᵢ ≤ 0` for every `rᵢ ≤ 1`, a single
hard-failed check j (with `rⱼ = ε_hard`) bounds the whole score by

```
T ≤ ε_hard ^ ( wⱼ / Σ wᵢ ) .
```

A single hard failure therefore dominates the score by construction, with no post-hoc clamp.

**Default weights (best mode).** In the best mode the per-family weights are: codebook = 2.5,
schema = 2.5, range = 2.5, corruption = 2.5, codeword = 2.5, drift = 0.8, consistency = 1.5,
with a default weight of 1.0; ρ_floor = 0.85, ε_hard = 1e-4, ε_soft = 0.5; the receipt digest
is a SHA-256 over a canonical (stable-key-order) JSON serialization of the receipt body; and
the hot-path latency is measured against a configured fast-path budget (default 1000
microseconds). These constants are designed heuristics calibrated on synthetic data and are
configured constants, not learned parameters.

**Verdict.** A verdict is derived from the worst check severity rather than from the numeric
score: any hard failure ⇒ `rejected`; otherwise any soft failure ⇒ `caveated`; otherwise
`verified`.

**The attestation receipt (FIG. 5).** The edge verifier assembles an unsigned receipt body
comprising: a receipt identifier; a contract version; an input hash that is a SHA-256 over the
canonicalized payload envelope; the codebook version; the array of per-check results; the
verdict; the integer confidence; the measured hot-path latency in microseconds; an issuance
timestamp; and formal-property fields, namely (i) a list of machine-checked proved-property
identifiers that apply unconditionally to every trust-score computation (for example, a
boundedness property and a monotonicity property, and a lossless-reconstruction property for a
valid codebook), (ii) an array of runtime formal-assertion results, and (iii) a per-check
sensitivity table. A content digest is then computed as a SHA-256 over a canonical
serialization of this body and appended, yielding a content-addressable attestation receipt.
The latency is reported together with the configured budget and a within-budget flag.

**Runtime formal-property assertion.** For every hard-failed check j, a runtime monitor asserts
the machine-proved severity-gating bound by checking that

```
confidence ≤ round( 100 · ε_hard ^ ( wⱼ / Σ wᵢ ) ) + 1 ,
```

where the +1 is a conservative IEEE-754 rounding tolerance applied symmetrically to both sides
of the comparison. Each assertion records the asserted theorem identifier, a formal-spec
version, the triggering check identifier, the asserted bound, the observed confidence, a
pass/fail flag, and a detail string. A passing assertion confirms that the running computation
stayed within its machine-checked specification; a failing assertion indicates that the
runtime diverged from the proved bound (for example, numerical divergence, a poisoned margin,
or a tampered computation pipeline) and is treated as a security event rather than a
business-logic error. The assertion results are part of the digested receipt body, so the
formal-compliance status is itself attested.

**Two-tier architecture (FIG. 1).** The edge tier renders the fast, deterministic hot-path
verdict and receipt. A core tier operates off the hot path on sampled, flagged, or rejected
payloads. The core tier does not trust the uplinked receipt's self-reported verdict or checks
(the digest is a non-keyed checksum and is therefore forgeable); instead, when a payload is
supplied, the core re-derives the ground truth by independently re-running the edge
verification on the payload and judging the re-derived checks, optionally combining several
independent agent assessments through a deterministic reconciliation layer that caps confidence
on failure, a calibration pass, and a replay-stability check. A payload-less uplink fails
closed to `rejected` because the ground truth cannot be re-derived. A forged receipt — for
example, one flipped to `verified` with faked checks — is thereby caught by the independent
re-derivation.

**Worked example (best mode).** A decoded telemetry envelope for a track passes the schema
check and the range check (with worst margins of, e.g., 0.9 and 0.7) but fails the keyed
codeword round-trip check (hard) because a drifted codebook produced a structurally valid but
wrong decode. The reliability of the codeword check is set to ε_hard = 1e-4. In the log-domain
combiner the single hard-failed term drives T toward the bound `ε_hard^(wⱼ/Σw)`, so the trust
score collapses regardless of the passing checks; the confidence rounds to approximately zero
and the verdict is `rejected`. The runtime monitor asserts that the observed confidence is at
or below the proved bound for the codeword check's weight share, and that passing assertion is
recorded in the receipt. A SHA-256 content digest is computed over the canonical receipt body —
which includes the per-check results, the proved-property identifiers, the formal assertions,
and the per-check sensitivity table — and appended, producing a tamper-evident attestation
record explaining which check failed, all within the measured microsecond budget. If the
receipt and payload are later uplinked, the core tier independently re-derives the same
rejection from the payload.

**Scope and limitations (honest disclosure).** The weighted geometric mean combiner is
classical (the weighted noisy-AND / log-evidence family) and is not itself claimed as the
invention; the claimed matter is the specific applied combination set out above. The
per-check margins are designed heuristics calibrated on synthetic data, not field-validated,
and the reliability floors and weights are configured constants, not learned. The receipt
digest is a non-keyed SHA-256 and is tamper-EVIDENT, not tamper-PROOF: it detects accidental
corruption and is content-addressable, but anyone can recompute it, so it is forgeable and is
not authentication; per-node public-key signing for authenticity is future work, and the core
tier's real integrity guarantee comes from re-deriving the verdict from the payload, not from
trusting the digest. The keyed codeword round-trip check authenticates a binding under a shared
secret and requires encoder cooperation and an out-of-band key; in a prototype the codeword
bits may be synthetic stand-ins and a demonstration key may be co-located with the encoder and
verifier. The machine-checked properties referenced by the receipt hold only under their
explicit cryptographic and numerical hypotheses: the structural-binding guarantees of the
keyed tag and of the content digest hold under the standard hypotheses (HMAC behaving as a
pseudorandom function for the keyed tag, and collision resistance of the underlying hash for
the digest) and establish structural binding only — they do not prove, and are not asserted to
prove, the cryptographic hardness of SHA-256 or HMAC themselves. The fast-path budget is a
measured target on the running host, not a fielded hard-real-time guarantee. Any alignment of
the formal-property terminology with external assurance-case methodologies or notations is for
expository alignment only and does not represent certification by any external body. In this
prototype the core tier's agents are deterministic heuristics over the re-derived checks, not
machine-learning-grounded.

### Claims

What is claimed is:

1. A method for attesting a reconstructed payload at an edge verifier, the method comprising:
   executing, over a payload envelope comprising a codebook reference and decoded fields, a
   plurality of per-domain integrity checks including a codebook check, a schema check, a
   numeric value-range check that attaches a continuous margin computed as one minus the
   absolute difference between a field value and a center of a numeric window divided by a
   half-width of the window, a self-checksum corruption check, a decoded-size drift check, a
   cross-field consistency check, and a keyed codeword round-trip check that recomputes a keyed
   tag from a consumed codeword and a codebook identifier and version used by the edge verifier
   and compares the recomputed keyed tag to a received tag, each check producing an outcome, a
   severity, and, for a continuous check, the continuous margin;
   mapping each check to a reliability value within a bounded interval having a lower floor,
   wherein a failed check of a first severity is mapped to the lower floor, a failed check of a
   second severity lower than the first is mapped to an intermediate floor greater than the
   lower floor, a passing check having the continuous margin is mapped to a value between a
   configured reliability floor and one in proportion to the continuous margin, a passing check
   without a margin is mapped to one, and a non-finite reliability is collapsed to the lower
   floor;
   combining the reliability values, weighted by a per-family weight, into a bounded trust
   score such that a single failed check of the first severity bounds the trust score;
   deriving a verdict from a worst check severity; and
   emitting an attestation receipt comprising the trust score, the verdict, the plurality of
   check outcomes, a content hash of the payload envelope, a formal-property field, and a
   content digest computed over a canonical serialization of a body of the attestation receipt.

2. The method of claim 1, wherein the combining computes the bounded trust score as the
   exponential of a sum, over the checks, of the per-family weight of a check times a natural
   logarithm of the reliability value of the check, divided by a sum of the per-family weights,
   and computes an integer confidence as a rounding of one hundred times the bounded trust
   score.

3. The method of claim 2, wherein, for each check failed at the first severity and having a
   weight, the method further comprises asserting at runtime that the integer confidence does
   not exceed a rounding of one hundred times the lower floor raised to a power equal to the
   weight of the failed check divided by the sum of the per-family weights, plus a rounding
   tolerance, and recording a result of the asserting in the formal-property field of the
   attestation receipt.

4. The method of claim 1, wherein the first severity is a hard severity mapped to the lower
   floor having a value of substantially 1e-4, the second severity is a soft severity mapped to
   the intermediate floor having a value of substantially 0.5, and the configured reliability
   floor has a value of substantially 0.85.

5. The method of claim 1, wherein the keyed codeword round-trip check, when a previous-block
   tag is present, recomputes the keyed tag over the codebook identifier, the codebook version,
   the consumed codeword, a sequence number, and the previous-block tag as a chain-bound tag,
   and reports the keyed codeword round-trip check as a chain check distinct from a base
   round-trip check.

6. The method of claim 1, wherein the keyed codeword round-trip check produces an informational
   result when the payload envelope carries no codeword attestation, a result at the second
   severity when the payload envelope carries a codeword attestation referencing a key
   identifier for which no shared key is provisioned, and a result at the first severity when
   the recomputed keyed tag does not equal the received tag.

7. The method of claim 1, wherein the content digest is a non-keyed hash over the canonical
   serialization of the body of the attestation receipt that is tamper-evident and
   content-addressable but not authentication.

8. The method of claim 1, wherein the cross-field consistency check evaluates a declarative
   rule that fails when an antecedent predicate over a first decoded field holds while a
   consequent predicate over a second decoded field does not, the failing combination being one
   that the numeric value-range check accepts for each field individually.

9. The method of claim 1, wherein the value-range check attaches, as the continuous margin of
   the check, a worst margin equal to a minimum of the continuous margins computed across a
   plurality of numeric fields of the payload envelope.

10. The method of claim 1, wherein the formal-property field comprises a plurality of
    machine-checked proved-property identifiers that apply to every computation of the trust
    score, including a boundedness identifier and a monotonicity identifier, and the
    formal-property field is included within the body over which the content digest is computed.

11. The method of claim 1, wherein the emitting occurs within a measured hot-path latency
    budget, and the attestation receipt records a measured latency and a flag indicating whether
    the measured latency is within the budget.

12. The method of claim 1, further comprising, in a second tier operating off a hot path of the
    edge verifier, receiving the attestation receipt and the payload envelope and re-deriving
    the verdict by independently re-executing the plurality of per-domain integrity checks over
    the payload envelope rather than relying on the check outcomes reported in the attestation
    receipt, and failing closed to a rejected verdict when no payload envelope is supplied.

13. The method of claim 1, wherein the corruption check recomputes a hash over a canonical
    serialization of the decoded fields with a self-checksum field omitted and fails at the
    first severity when the recomputed hash does not equal a self-checksum field carried by the
    decoded fields.

14. The method of claim 1, wherein a per-family weight that is non-positive or non-finite is
    replaced by a unit weight prior to the combining.

15. The method of claim 1, wherein the attestation receipt further comprises a per-check
    sensitivity table that, for a failed check, indicates an estimated recovered confidence if
    the failed check were corrected, the per-check sensitivity table being included within the
    body over which the content digest is computed.

16. A system for attesting a reconstructed payload, the system comprising one or more
    processors and memory storing instructions that, when executed, cause the system to perform
    the method of claim 1.

17. The system of claim 16, wherein the instructions further cause the system to assert, for
    each check failed at the first severity, that an integer confidence derived from the trust
    score does not exceed a machine-proved severity-gating bound determined from the lower floor
    and a weight share of the failed check, and to record a result of the assertion in the
    formal-property field of the attestation receipt.

18. The system of claim 16, further comprising a second tier that re-derives the verdict by
    independently re-executing the plurality of per-domain integrity checks over the payload
    envelope and that does not rely on the check outcomes reported in the attestation receipt
    for the re-derived verdict.

19. A non-transitory computer-readable medium storing instructions that, when executed by one
    or more processors, cause the one or more processors to perform the method of claim 1.

20. The non-transitory computer-readable medium of claim 19, wherein the instructions further
    cause the one or more processors to compute the bounded trust score as the exponential of a
    weighted sum of natural logarithms of the reliability values divided by a sum of the
    weights, to derive an integer confidence therefrom, and to record, in the formal-property
    field, a runtime assertion that the integer confidence does not exceed a severity-gating
    bound for each check failed at the first severity.

### Abstract of the Disclosure

A two-tier system attests a reconstructed payload at the network edge. An edge verifier runs
bespoke per-domain checks — codebook, schema, numeric range with a continuous margin,
self-checksum corruption, decoded-size drift, cross-field consistency, and a keyed codeword
round-trip check — each producing an outcome, a severity, and an optional margin. Each check is
mapped to a reliability in a bounded interval: a hard failure to a small floor, a soft failure
to a higher floor, a passing continuous check in proportion to its
margin, and a passing binary check to one, with a non-finite reliability collapsing to the
floor. The reliabilities are combined, weighted by family, into a bounded trust score in which
a single hard failure dominates by construction; a verdict follows the worst severity. A
receipt carries the score, verdict, checks, input hash, formal-property fields, and a content
digest. A deferred core tier re-derives the verdict.

---

## PART B — DRAWINGS (draft as black-and-white line art; ~5 sheets)

- **FIG. 1** Two-tier block diagram: edge verifier (envelope → checks → reliability mapping →
  weighted log-domain combiner → trust score + verdict → receipt with content digest) and a
  deferred core tier that re-derives the verdict from the payload and fails closed without one.
- **FIG. 2** Flowchart of the edge method: intake envelope → run the seven checks in order →
  map to reliabilities → combine → derive verdict → assert formal property → build receipt →
  digest → compare latency to budget.
- **FIG. 3** Reliability mapping chart: hard-fail floor ε_hard, soft-fail floor ε_soft,
  continuous-margin line `ρ_floor + (1−ρ_floor)·m`, binary identity at 1, and the fail-closed
  collapse of a non-finite reliability to ε_hard.
- **FIG. 4** Severity-gating graph: trust score versus other checks' margins, showing a single
  hard-failed check holding T at or below `ε_hard^(wⱼ/Σw)`.
- **FIG. 5** Receipt structure: receiptId, contractVersion, inputHash, codebookVersion,
  checksRun, verdict, confidence, latencyMicros, issuedAt, provedProperties, formalAssertions,
  checkSensitivity, and digest.

Total drawing sheets: 5. Suggested figure for publication: **FIG. 1**.

---

## PART C — APPLICATION DATA SHEET (PTO/AIA/14) DATA
- **Title:** TWO-TIER EDGE ATTESTATION SYSTEM WITH WEIGHTED-RELIABILITY TRUST SCORE AND CONTENT-ADDRESSABLE FORMAL-PROPERTY RECEIPT
- **Inventor:** James Michael Collins — residence: Russellville, Arkansas, USA; mailing: 3509 E 4th St, Russellville, AR 72802, USA
- **Applicant:** inventor (or Guardian Posse, LLC if assignment executed)
- **Attorney docket no.:** GP-NP-02
- **Domestic benefit:** Provisional 63/XXX,XXX filed 2026-06-22 (confirm or set "none"); related
  to GP-NP-01 (keyed codeword round-trip attestation)
- **Drawing sheets:** 5 · **Suggested figure for publication:** FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD  *(prosecution support — DO NOT file in the spec)*

**§101 eligibility — LOW-to-MODERATE risk.** The independent claims recite a concrete
verification machine: a specific set of per-domain checks over a structured envelope, a
specific reliability/severity/margin mapping, a fail-closed collapse, a weighted combiner, a
keyed codeword round-trip check, a content-addressable receipt with formal-property fields and
a content digest, and a second-tier re-derivation. The claimed combination produces a concrete
technical effect — graduated trust scoring in which a single critical failure bounds the score
by construction, a tamper-evident reproducible record carrying its own runtime formal-compliance
status, and detection of a forged receipt by independent re-derivation. This is a practical
application improving data-integrity/verification technology, not the bare combiner math. The
mathematical combiner alone (the weighted geometric mean / log-evidence form) is acknowledged
as classical and is NOT claimed; the eligibility argument rests on Step 2A prong 2 (integration
into a practical application) and Step 2B (inventive concept) grounded in the specific applied
combination and its concrete operations and effect, not on the formula. To reduce risk, every
independent claim foregrounds the concrete checks, the cryptographic codeword round-trip
verification, the content digest, and the receipt structure rather than the formula. Honesty
note for the record: the formula itself is not patentable; the system that computes, gates,
attests, and re-derives is the claimed invention.

**Controlling legal authorities (quoted).** *(Quoted verbatim from `filing-kit/legal-authorities.md`;
re-verify each quote and pin-cite against the official source before filing. These belong in PART D
and office-action responses, not in the filed specification.)*

*35 U.S.C. § 101 — Inventions patentable:* "Whoever invents or discovers any new and useful process,
machine, manufacture, or composition of matter, or any new and useful improvement thereof, may
obtain a patent therefor, subject to the conditions and requirements of this title." The judicial
exception (Alice, 573 U.S. at 216): "Laws of nature, natural phenomena, and abstract ideas are not
patentable."

*35 U.S.C. § 103 — Conditions for patentability; non-obvious subject matter:* "A patent for a claimed
invention may not be obtained, notwithstanding that the claimed invention is not identically disclosed
as set forth in section 102, if the differences between the claimed invention and the prior art are
such that the claimed invention as a whole would have been obvious before the effective filing date of
the claimed invention to a person having ordinary skill in the art to which the claimed invention
pertains. Patentability shall not be negated by the manner in which the invention was made."

*35 U.S.C. § 112(a) — Written description / enablement / best mode* (relevant because the Detailed
Description discloses the best mode and an enabling, source-grounded implementation): "The
specification shall contain a written description of the invention, and of the manner and process of
making and using it, in such full, clear, concise, and exact terms as to enable any person skilled in
the art to which it pertains, or with which it is most nearly connected, to make and use the same, and
shall set forth the best mode contemplated by the inventor or joint inventor of carrying out the
invention." The specification meets § 112(a) by reciting the constants (ε_hard, ε_soft, ρ_floor, the
per-family weights), the reliability/severity/margin mapping, the log-domain combiner, the receipt
structure, and the runtime severity-gating assertion in concrete, reproducible terms, and by
designating the best mode.

*Alice step one (Enfish, 822 F.3d at 1335-36):* "the first step in the Alice inquiry … asks whether
the focus of the claims is on the specific asserted improvement in computer capabilities … or,
instead, on a process that qualifies as an 'abstract idea' for which computers are invoked merely as a
tool." Here the claims are directed to a *specific asserted improvement in computer capabilities* —
graduated, severity-dominated trust scoring in which a single critical failure bounds the score *by
construction* (from the multiplicative log-domain form, not a post-hoc clamp), folding a keyed
codeword round-trip check into the same fused score, emitting a content-addressable receipt that
carries a runtime assertion the live computation stayed within a machine-proved severity-gating
bound, and backstopping the forgeable receipt with an independent second-tier re-derivation. The
combiner math is invoked as one element of a concrete verification machine, not as the focus.

*Alice step two (Alice, 573 U.S. at 217-18, quoting Mayo):* "First, we determine whether the claims at
issue are directed to one of those patent-ineligible concepts. … If so, we then ask, '[w]hat else is
there in the claims before us?' … We have described step two of this analysis as a search for an
'inventive concept'—i.e., an element or combination of elements that is 'sufficient to ensure that the
patent in practice amounts to significantly more than a patent upon the [ineligible concept]
itself.'" And Mayo, 566 U.S. at 72: "to transform an unpatentable law of nature into a patent-eligible
application of such a law, one must do more than simply state the law of nature while adding the words
'apply it.'" The *specific applied combination* here — the bespoke per-domain check suite, the
hard/soft-floor + continuous-margin + fail-closed-collapse reliability mapping, intrinsic severity
gating, the fused keyed codeword round-trip check, the content-addressable formal-property receipt,
and the re-deriving core tier — is the inventive concept that amounts to "significantly more" than the
weighted-geometric-mean formula, which is acknowledged as classical and is expressly NOT claimed.

*DDR Holdings, 773 F.3d at 1257:* the claimed solution is "necessarily rooted in computer technology
in order to overcome a problem specifically arising in the realm of computer networks." The problem
solved — a structurally-valid-but-wrong edge decode, and a self-reporting attestation record that
cannot be trusted on its face — arises specifically in real-time edge verification of decoded
network payloads; the solution (intrinsic gating, keyed-check fusion, an attested runtime
formal-compliance field, content-addressable receipts, and independent re-derivation) is rooted in
that computer-network technology, not a generic business practice.

*Graham v. John Deere Co., 383 U.S. 1, at 17-18 — the factual inquiries:* "Under § 103, the scope and
content of the prior art are to be determined; differences between the prior art and the claims at
issue are to be ascertained; and the level of ordinary skill in the pertinent art resolved. Against
this background, the obviousness or nonobviousness of the subject matter is determined. Such secondary
considerations as commercial success, long felt but unsolved needs, failure of others, etc., might be
utilized to give light to the circumstances surrounding the origin of the subject matter sought to be
patented." These four inquiries are worked through in the **§103 Graham analysis** below (scope and
content of the prior art; the differences; the level of ordinary skill; and secondary considerations,
which are "none established to date").

*KSR Int'l Co. v. Teleflex Inc., 550 U.S. 398, at 416:* "The combination of familiar elements
according to known methods is likely to be obvious when it does no more than yield predictable
results." Applied here, the claimed combination does *not* merely yield predictable results: known
evidence fusion leaves a specific failure mode open — a single critical check can be numerically
masked, and nothing records whether the running computation honored its own bound. Obtaining
critical-failure dominance intrinsically from the multiplicative log-domain form (so no override can
diverge from the spec), folding a keyed binding-authentication check into the same fused score, and
attesting, inside a content-addressable receipt, a runtime assertion that the live confidence
respected the machine-proved severity-gating bound, is a non-predictable binding of elements the art
kept separate; the **Why non-obvious (KSR-proof)** paragraph below develops this.

**§103 Graham analysis.**
1. *Scope/content of prior art:* weighted geometric mean / log-opinion-pool evidence fusion;
   noisy-AND; Dempster–Shafer and Bayesian sensor fusion; trust/reputation scoring; remote
   attestation (e.g., TPM/DICE) and signed measurement receipts; keyed message authentication
   codes (HMAC) and cryptographic hashes (SHA-256); the applicant's own related keyed
   codeword round-trip attestation (GP-NP-01).
2. *Differences:* the prior fusion art combines evidence but does not, in one system, (a) use
   the specific per-domain check suite with the particular hard/soft floor + continuous-margin
   reliability + fail-closed-collapse mapping, (b) obtain severity gating intrinsically from
   the multiplicative form rather than via a post-hoc clamp, (c) fold in a keyed codeword
   round-trip check authenticating the codeword↔codebook binding as one fused input, (d) emit a
   content-addressable receipt that carries formal-property fields including a runtime assertion
   that the live computation stayed within a machine-proved severity-gating bound, and (e) pair
   the fast edge tier with a deferred core tier that re-derives the verdict from the payload and
   fails closed without one. Remote-attestation art signs platform measurements but does not fuse
   heterogeneous payload-decode checks into a bounded, severity-dominated score with an attested
   formal-compliance field.
3. *Level of ordinary skill:* a practitioner in secure/real-time data systems with working
   knowledge of evidence fusion, MACs/hashes, and edge telemetry verification.
4. *Secondary considerations:* none established to date; may be supported later by adoption or
   independent evaluation evidence. A long-felt-but-unsolved-need argument is available on the
   technical gap — averaging masks a single critical failure while strict AND-ing discards
   continuous margins, and neither emits an attested record of its own formal-compliance — but
   it must be asserted as the unaddressed failure mode, not as market success.

**Why non-obvious (KSR-proof).** The closest fusion art yields a predictable aggregate but
leaves a specific failure mode open: a single critical check can be numerically masked, and
nothing records whether the running computation honored its own bound. The claimed combination
makes the critical-failure dominance fall out of the multiplicative log-domain form by
construction (so no override can diverge from the spec), folds a keyed binding-authentication
check into the same fused score, and then attests, inside the content-addressable receipt, a
runtime assertion that the live confidence respected the machine-proved severity-gating bound —
turning a proved property into a tamper-evident, auditable runtime output — and backstops the
forgeable receipt with an independent second-tier re-derivation. That specific binding of
intrinsic gating + keyed-check fusion + attested runtime formal-compliance + re-derivation tier
solves a fault the separate elements leave open and is not a predictable rearrangement. The
examiner inquiry to anticipate: whether fusing known checks with a known combiner is obvious —
distinguish on the intrinsic-gating-by-construction, the attested runtime formal-property
assertion in the digested receipt, and the re-deriving core tier, none of which is supplied by
generic evidence fusion or generic signed-measurement attestation.

---

## PART E — IDS REFERENCES (file as PTO/SB/08; expand with your own ppubs.uspto.gov search)
- Krawczyk, H., Bellare, M., and Canetti, R., "HMAC: Keyed-Hashing for Message Authentication,"
  IETF RFC 2104, February 1997 (NPL — attach copy) — relevant to the keyed codeword round-trip
  check.
- National Institute of Standards and Technology, "Secure Hash Standard (SHS)," FIPS PUB 180-4,
  August 2015 (defining SHA-256) (NPL — attach copy) — relevant to the input hash and content
  digest.
- National Institute of Standards and Technology, "The Keyed-Hash Message Authentication Code
  (HMAC)," FIPS PUB 198-1, July 2008 (NPL — attach copy) — relevant to the keyed codeword
  round-trip check.
- Literature on weighted geometric mean / log-opinion-pool and noisy-AND evidence fusion
  (search & add) — the classical combiner, expressly not claimed.
- Literature on Dempster–Shafer and Bayesian sensor/evidence fusion (search & add).
- Literature/patents on trust and reputation scoring (search & add).
- Literature/specifications on remote attestation and signed measurement receipts (e.g.,
  TPM/DICE) (search & add).
- Applicant's related application — keyed round-trip attestation of a codebook-decoded payload
  (Attorney Docket GP-NP-01) — cite as related.
- **Applicant's own public disclosure (NPL — attach capture + date):** the AtomBeam VeriGate
  public page at https://kojie.works/atombeam-grid/verigate and the Guardian Posse / Energration
  monorepo describing the VeriGate Trust Score weighted geometric-mean combiner and its three
  provable properties, the AttestationReceipt structure, and the Isabelle/HOL theorems
  (`vts_bounded`, `vts_cons_mono_second`, `vts_severity_gate`), first publicly disclosed
  2026-06-20 (see the invention's public disclosure log; bar date 2027-06-20 under 35 U.S.C.
  § 102(b)(1)(B)). Capture a dated PDF/screenshot on filing day; the 35 U.S.C. § 102(b)(1)(A)
  grace period applies but the disclosure must still be listed in the IDS.

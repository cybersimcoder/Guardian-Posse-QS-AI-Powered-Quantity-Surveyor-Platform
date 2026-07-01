# Provisional Application Packet (35 U.S.C. §111(b)) — #28 Deterministic, Order-Independent Composition of Cryptographically-Bound Attestation Receipts with a No-Laundering Severity Floor

> Source disclosure: `inventions/28-attestation-composition-algebra.md`. Honesty rules per
> `_TEMPLATE.md`. This packet is filing-preparation assistance, not legal advice.
>
> **Scope / honesty note (load-bearing).** This is a **synthesis** invention: it composes and
> generalizes portfolio inventions #01–#27 and does not replace them. It **reuses** the
> machine-checked VeriGate Trust Score combiner (#02/#06) as its composition kernel, **lifts** the
> Outvoting-Prevention severity gate (#05) to the composition operator, and depends on the
> input-bound / replay-identity receipt layer (#04/#27) for offline re-derivation; claims must be
> scoped to the **composition layer and the system that embodies it**, distinct from each constituent
> invention. The composition operator and its algebraic properties are **deterministic mathematics**
> and, standing alone, are **not patent-eligible under 35 U.S.C. §101** (Alice/Mayo); eligibility
> rests on the concrete **system** — content-addressed receipt objects, the Merkle carrier, the
> runtime floor monitor, and the offline verifier. The accompanying Isabelle/HOL theory is
> **sorry-free by construction but NOT kernel-checked** in the authoring environment (Isabelle
> absent) and NOT yet in the honesty gate. The **first-order arithmetic core** of properties
> A1–A4 (the ⊕ monoid laws, accumulator-level order/grouping independence, the no-laundering
> bound/sign inequalities, and the duality strict-ordering step) **is machine-checked here by the
> Z3 SMT solver** (`scripts/src/check-smt-proofs.ts`, run `proofs:smt`, unsat-of-negation); the
> transcendental exp/ln facts are assumed background and the inductive list/tree-level theorems
> remain for the Isabelle kernel. The full theory is therefore **"arithmetic core machine-checked
> by SMT (Z3); formalized, pending independent Isabelle kernel confirmation"** — do **not** describe
> it as unqualified "machine-checked." The composite proves
> **integrity/provenance of the aggregation, not correctness** of any constituent AI output; where
> leaves are **unkeyed** it is **tamper-evident, not tamper-proof** (a keyed/signed variant
> strengthens it). Not claimed: SHA-256/Merkle hashing, canonical JSON, log-domain weighted geometric
> mean, monoid/semiring algebra or associative fold in the abstract, or the bare formula.

---

> **FILING VEHICLE — PROVISIONAL (35 U.S.C. §111(b), 37 CFR 1.53(c)).** This application is
> prepared to be filed **today as a provisional**, consistent with the plan of record for #11–#28.
> A provisional requires only (i) a **Provisional Application Cover Sheet, form PTO/SB/16** (see
> PART C), (ii) this **written specification** (PART A) enabling the invention under §112, (iii) the
> **drawings** (PART B), and (iv) the **filing fee**. A provisional needs **no claims, no inventor
> oath/declaration, no ADS, and no IDS** — those attach to the later non-provisional. The **claims
> in PART A are included deliberately** so the provisional's disclosure demonstrably supports the
> broadest matter a follow-on non-provisional may claim (a provisional locks in a priority date only
> for subject matter it **enables**; new matter cannot be added later). A non-provisional claiming
> §119(e) benefit of this provisional must be filed **within 12 months** (by roughly the same date
> next year).

## Filing checklist (provisional, to be filed today)
- [ ] **PART A specification finalized** (this document; enables every embodiment below)
- [ ] **PART B drawings** attached as PDF — generated line art in `28-attestation-composition-algebra-drawings.pdf` (5 sheets)
- [ ] **PART C Provisional Cover Sheet (PTO/SB/16)** data entered
- [ ] **Entity status** decided (micro vs small — see filing-kit/micro-entity-and-fees.md); provisional fee paid
- [ ] Electronic acknowledgement **receipt saved** (carries application number 63/XXXXXX and filing date); record it and set stage `submitted` in `STATUS.md`
- [ ] **Applicant honesty:** file as **inventor-applicant (James Michael Collins)**; do **not** name Guardian Posse, LLC as assignee on the cover sheet unless an assignment is actually executed (assignment may be recorded later via EPAS)
- [ ] **Overlap note:** keep claims scoped to the composition layer vs. #02/#06 (VTS combiner + duality), #05 (OPM severity gate), #04/#27 (replay-identity / input-bound receipts), #11 (compliance bundle); confirm with counsel
- [ ] **Verification note:** the first-order **arithmetic core** of A1–A4 is machine-checked in-environment by the **Z3 SMT solver** (`scripts/src/check-smt-proofs.ts`, `proofs:smt`), so describe the status as **"arithmetic core machine-checked by SMT (Z3); full inductive theory formalized, pending independent Isabelle kernel confirmation"** — do **not** claim the full theory is unqualified "machine-checked" until `VeriGate_Composition` is built by a standard Isabelle/HOL install and promoted into the honesty gate
- [ ] **Marker note:** after the receipt, public surfaces move to "Patent application filed {date}" — **not** "Patent Pending" (that label waits for a non-provisional filing receipt)
- [ ] **§102(b) note:** confirm first public-disclosure date of the composition layer; the 12-month clock to the non-provisional starts at this provisional's filing date

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR DETERMINISTIC, ORDER-INDEPENDENT COMPOSITION OF CRYPTOGRAPHICALLY CONTENT-ADDRESSED ATTESTATION RECEIPTS INTO A SINGLE OFFLINE-RE-DERIVABLE TRUST SCORE HAVING A NO-LAUNDERING SEVERITY FLOOR THAT A HARD FAILURE CANNOT BE OUTVOTED

### Cross-Reference to Related Applications
Not applicable. *(This application relates to co-pending applications #02/#06 (verifiable trust-score
combiner and adversarial-verifier duality), #05 (outvoting-prevention monitor), and #04/#27
(replay-identity / input-bound cryptographic receipts); it claims only the composition-layer system
described herein and not the subject matter of those applications.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable. *(The underlying trust-score combiner was formalized in work related to a DARPA
program; this composition layer is claimed independently. Confirm any government-interest statement
with counsel.)*

### Background

**Field.** The present disclosure relates to verifiable-computing and attestation systems in which
many independent evidence checks, produced across heterogeneous subsystems and machines, are combined
into a single portable, independently-recomputable trust score.

**The problem.** Combining local attestations into one trustworthy verdict is unsolved as a single
architecture. Ad-hoc combiners (averaging, min/max, rule tables) make the result depend on the order
checks arrive in or the shape of the aggregation tree, so two verifiers can disagree on the same
evidence. The aggregate usually cannot be recomputed offline from the leaves — it is trusted because
of who sent it. Additive or averaging combiners let a hard, safety-critical failure be diluted by
piling on passing checks, defeating a safety floor. And the adversarial structure that identifies the
single most damaging failure is not guaranteed to survive once a score is embedded in a larger
composite.

### Brief Summary of the Invention

Each attestation check is represented as a **content-addressed receipt object** carrying a reliability
value, a formal `ε_hard` floor, a non-negative weight, a Merkle-leaf hash binding it to its payload
and protocol version, and a proof-obligation identifier. The composable content of a bundle is reduced
to a two-component **accumulator** `(S, W) = (Σ w·ln r, Σ w)` and receipts are combined by a
**composition operator** `⊕` that adds accumulators componentwise, with identity `(0, 0)` and composite
score `exp(S/W)`. The operator is associative, commutative, and unital (a **commutative monoid**), so
the composite depends only on the multiset of receipts — it is **order- and grouping-independent**. The
reduction is a **monoid homomorphism** (`agg(xs⧺ys)=agg(xs)⊕agg(ys)`), so the accumulator is carried up
a **content-addressed Merkle tree** and the root score is **independent of the fold-tree shape** and
**re-derivable offline** by any party holding the leaves. A single floored receipt provably **caps the
composite** for any number of added passing receipts (**no-laundering**), enforced by a runtime monitor
against the formal specification, and the **adversarial-verifier duality** of the composite is preserved
under any passing context. The technical effect is a portable, offline-recomputable, tamper-evident
composite attestation whose safety floor cannot be outvoted by composition.

### Brief Description of the Several Views of the Drawing
- FIG. 1 — System overview: heterogeneous subsystems emit content-addressed receipt objects → a
  composition service folds their accumulators up a Merkle carrier → a portable composite attestation
  → an offline verifier re-folds the leaves to reproduce the root and score.
- FIG. 2 — Receipt object and accumulator: reliability, `ε_hard` floor, weight, Merkle-leaf hash,
  proof-obligation id → accumulator `(S,W)=(Σ w·ln r, Σ w)`; composition operator `⊕` adds
  componentwise; score `= exp(S/W)`.
- FIG. 3 — Order/grouping independence + fold-shape independence: the same leaves folded in different
  orders and tree shapes yield the identical accumulator and root score (commutative-monoid
  homomorphism), enabling offline recompute-to-trust.
- FIG. 4 — No-laundering floor + duality preservation: a single floored receipt caps the composite
  `≤ exp(w_h·ln ε_hard / ΣW)` for any number of passing receipts; a runtime monitor asserts the floor;
  failing the higher-weight receipt yields the strictly lower composite under any passing context.
- FIG. 5 — Strengthening embodiments: (a) keyed-HMAC leaves and a signed root for tamper-proofing under
  key secrecy; (b) distributed multi-party composition of partial accumulators combined by `⊕` in any
  order to equal a single-party fold; and (c) streaming composition with group-retraction of a revoked
  receipt.

### Detailed Description of the Invention

*Receipt object and accumulator.* Each attestation check emits a receipt object binding a reliability
value `r ∈ (0,1]`, a formal worst-case bound `ε_hard ∈ (0,1]` applied as a floor when the check
hard-fails, a non-negative weight `w`, a content-address (SHA-256 Merkle-leaf hash over the
canonicalized payload and protocol-version token, per the input-bound receipt layer), and a
proof-obligation identifier naming the formal property discharged. The composable content of a bundle
`[(w₁,r₁),…]` is the accumulator `(S, W) = (Σ wᵢ·ln rᵢ, Σ wᵢ)`. The composite score is
`score(S,W) = exp(S/W)` for `W>0` (and `1` for `W=0`); this equals the verifiable trust score of the
same leaves, so the composite inherits its boundedness, monotonicity, and severity-gating.

*Composition operator and its algebra.* Receipts are combined by `(S_a,W_a) ⊕ (S_b,W_b) =
(S_a+S_b, W_a+W_b)` with identity `(0,0)`. The operator is proved associative, commutative, and unital,
making the accumulators a commutative monoid; therefore the composite depends only on the multiset of
receipts and is invariant under reordering (adjacent-transposition invariance generates all
permutations). The reduction `agg` is proved a monoid homomorphism, `agg(xs⧺ys)=agg(xs)⊕agg(ys)`.

*Content-addressed Merkle carrier and offline re-derivation.* The accumulator is folded up a Merkle
tree: each internal node combines its children's accumulators with `⊕` while combining their hashes
with SHA-256, so the root commits to both which leaves were combined and their composite. Because the
homomorphism holds for any bracketing, the root score is independent of the fold-tree shape and any
party holding the leaves can re-fold them to reproduce the root and score offline
(recompute-to-trust), without replaying the producing pipeline.

*No-laundering severity floor.* A single floored receipt `(w_h, ε_hard)` bounds the composite by
`exp(w_h·ln ε_hard / (w_h + Σ w_rest))` for any valid bundle of further receipts, and strictly below
`1` whenever `ε_hard < 1`, regardless of how many passing receipts are added. A runtime monitor
recomputes this floor after each composition; a violation indicates the runtime has diverged from its
formal specification and is raised as a security event rather than silently tolerated.

*Duality preservation.* Embedding two candidate failures with weights `w1 < w2` inside any all-passing
context preserves the strict ordering `score(fail w2) < score(fail w1)`: the highest-weight failing
receipt remains the adversary's optimal target and the verifier's highest-value fix even after
composition.

*Alternative and strengthening embodiments.* The construction admits several embodiments that broaden
coverage and close design-arounds. (a) **Keyed/signed variant.** Each leaf hash is computed as a keyed
HMAC (e.g., HMAC-SHA-256) under a secret verification key, and/or the root is digitally signed, so that
alteration of a stored receipt, weight, or root is detectable without trusting the store that holds the
receipts — upgrading the composite from tamper-evident to tamper-proof under the secrecy of the key.
(b) **Semiring generalization.** In addition to the parallel-aggregation operator `⊕`, a second operator
`⊗` models sequential or conjunctive composition of attestation stages; together `(⊕, ⊗)` make the
accumulator space a commutative semiring, so pipelines that both fan out and chain are composed under one
algebra rather than an ad-hoc mixture. (c) **Threshold action gate.** The composite score is compared to
a policy threshold `τ` and a downstream action is gated — blocked, quarantined, or required to remediate
— when the composite fails `τ`, binding the no-laundering floor to a concrete control action. (d)
**Distributed multi-party composition.** Because `⊕` is associative and commutative, independent parties
compute partial accumulators over disjoint subsets and combine them, in any order and without
coordination, to obtain the identical composite a single-party fold would produce, enabling federated
attestation without a central aggregator. (e) **Streaming/incremental composition with retraction.** The
accumulator is maintained online in an accumulator state space as receipts arrive; because that state
space is closed under componentwise addition and subtraction, a previously composed receipt is retracted
by subtracting its previously recorded contribution (e.g., on revocation) without recomputing the whole
bundle. (The receipt-valid states themselves form a monoid; retraction operates in the enclosing state
space.) (f) **Committed weights.** Each
receipt's weight is itself carried inside the content-addressed receipt and committed by the Merkle root,
so lowering a floored receipt's relative weight to dilute it changes the root and is detectable. (g)
**Proof-obligation binding.** Each proof-obligation identifier is mapped to a formal property in a
compliance manifest, and the composite attestation carries a bundle indicating which property each
composed receipt discharges, tying the composite to the specific formal obligations it evidences. (h)
**Transparency anchoring.** The root is optionally anchored in an append-only transparency log so that
deletion or substitution of a composite is detectable; this anchor is only as strong as the append-only
property of the underlying log and does not by itself prove correctness.

*Formal basis (verification status).* Properties A1–A4 are formalized in Isabelle/HOL
(`AttestationAlgebra_Properties.thy`, session `VeriGate_Composition`) extending the machine-checked
VTS proofs. The theory is sorry-free by construction and mirrors the machine-checked idioms, but was
not kernel-checked in the authoring environment and is not yet in the honesty gate. The first-order
arithmetic core of A1–A4 (the ⊕ commutative-monoid laws, accumulator-level order/grouping
independence, the no-laundering bound/sign inequalities, and the duality strict-ordering step) is
independently machine-checked here by the Z3 SMT solver via unsat-of-negation
(`scripts/src/check-smt-proofs.ts`, `proofs:smt`); the transcendental exp/ln facts are assumed
background and the inductive list/tree-level theorems are left to the Isabelle kernel. Its overall
status is therefore "arithmetic core machine-checked by SMT (Z3); full inductive theory formalized,
pending independent Isabelle kernel confirmation."

*Honesty/scope.* The composite proves the integrity and provenance of the aggregation, not the
semantic correctness of any constituent output; where leaves are unkeyed it assumes a trusted store
and is tamper-evident, not tamper-proof, and a keyed/signed leaf-and-root variant strengthens it.

### Claims

1. A computer-implemented method for producing a verifiable composite attestation from a plurality of
   attestation checks, comprising: for each check, generating a receipt object comprising a reliability
   value, a weight, a content-address computed by a cryptographic hash over a canonicalized
   representation of a payload of the check and a protocol-version token, and a proof-obligation
   identifier; reducing each receipt object to a two-component accumulator comprising a first component
   equal to a sum of the weight times a logarithm of the reliability value and a second component equal
   to the weight; composing the accumulators by an operator that adds the accumulators componentwise
   and has an identity element; computing a composite score as an exponential of a ratio of the first
   component to the second component of the composed accumulator; and emitting a portable composite
   attestation comprising a root hash committing to the content-addresses of the receipt objects, the
   composed accumulator, and the composite score.
2. The method of claim 1, wherein the operator is associative, commutative, and unital, such that the
   composite score depends only on a multiset of the receipt objects and is invariant to an order in
   which the accumulators are composed.
3. The method of claim 1, wherein reducing and composing form a homomorphism such that composing the
   accumulators of two disjoint groups of receipt objects yields an accumulator equal to the
   accumulator of a union of the two groups, whereby the composite score is independent of a shape of a
   fold tree over the receipt objects.
4. The method of claim 1, wherein the content-addresses are leaves of a Merkle tree whose internal
   nodes each combine child accumulators by the operator and combine child hashes by the cryptographic
   hash, such that the root hash simultaneously commits to which receipt objects were composed and to
   the composed accumulator.
5. The method of claim 4, further comprising re-deriving, by a verifier in possession of the receipt
   objects, the root hash and the composite score by re-folding the receipt objects, thereby verifying
   the portable composite attestation offline without replaying a pipeline that produced the checks.
6. The method of claim 1, wherein at least one receipt object is a floored receipt having its
   reliability value set to a formal floor value less than one, and wherein the composite score is
   bounded above by an exponential of a ratio of the weight of the floored receipt times a logarithm of
   the floor value to the second component of the composed accumulator, for any number of further
   receipt objects composed, such that a hard failure cannot be outvoted by passing checks.
7. The method of claim 6, wherein the composite score is strictly less than a maximum score whenever
   the floor value is strictly less than one, independent of a number of passing receipt objects
   composed.
8. The method of claim 6, further comprising asserting, by a runtime monitor after composing, that the
   composite score does not exceed the bound of claim 6, and raising a security event responsive to a
   violation.
9. The method of claim 1, further comprising, for a first candidate failing receipt and a second
   candidate failing receipt having a greater weight than the first, composing each with a common
   context of passing receipt objects and determining that composing the second candidate as failing
   yields a strictly lower composite score than composing the first candidate as failing, thereby
   identifying the greater-weight receipt as a highest-value remediation target under composition.
10. The method of claim 1, wherein the canonicalized representation is produced by sorting object keys,
    normalizing undefined values to null, and serializing to a stable string, such that semantically
    identical payloads produce byte-identical content-addresses.
11. The method of claim 4, wherein the cryptographic hash of each leaf is computed as a keyed hash
    under a secret verification key, or the root hash is digitally signed, such that alteration of a
    stored receipt object, a weight, or the root hash is detectable without trusting a store holding the
    receipt objects.
12. The method of claim 1, further comprising executing a plurality of attestation stages on one or
    more machines in a sequence; within each stage, composing the accumulators of the receipt objects of
    that stage by the operator to produce a per-stage accumulator; composing the per-stage accumulators
    across the stages by a second, sequential-composition operator distinct from the operator; and
    emitting the portable composite attestation as a commitment over both the per-stage accumulators and
    a cross-stage accumulator, wherein the operator and the second operator together define a commutative
    semiring over the accumulators such that fanned-out and chained attestation stages are committed under
    a common structure.
13. The method of claim 6, further comprising comparing the composite score to a policy threshold and
    gating a downstream action responsive to the composite score failing the policy threshold.
14. The method of claim 3, further comprising computing, by a plurality of independent parties, partial
    accumulators over disjoint subsets of the receipt objects, and composing the partial accumulators by
    the operator, in any order and without coordinating the order, to yield a composite score identical
    to a single-party fold over all of the receipt objects.
15. The method of claim 1, further comprising maintaining the composed accumulator in an accumulator
    state space as receipt objects arrive over time, and retracting a previously composed receipt object
    by subtracting, in the accumulator state space, a previously recorded accumulator contribution of that
    receipt object componentwise, the accumulator state space being closed under componentwise addition
    and subtraction.
16. The method of claim 6, wherein the weight of each receipt object is carried within the
    content-addressed receipt object and committed by the root hash, such that reducing the weight of the
    floored receipt object relative to other receipt objects changes the root hash and is detectable.
17. A system comprising one or more processors and memory storing instructions that, when executed,
    cause the system to perform the method of claim 1, and further configured to perform the offline
    re-derivation of claim 5, the runtime floor assertion of claim 8, and the tamper detection of claim 11.
18. A non-transitory computer-readable medium storing instructions that, when executed by one or more
    processors, cause performance of the method of claim 1.

### Abstract of the Disclosure
A verification system combines many independent attestation checks into one portable trust score. Each
check emits a content-addressed receipt object carrying a reliability value, a formal floor, a weight,
a Merkle-leaf hash, and a proof-obligation identifier, and is reduced to a two-component accumulator
(a weighted sum of log-reliabilities and a sum of weights). Receipts are combined by an operator that
adds accumulators componentwise with an identity element, and the composite score is the exponential of
the ratio of the two components. The operator is associative, commutative, and unital and the reduction
is a homomorphism, so the composite is independent of the order and of the shape of the Merkle fold
tree and is re-derivable offline from the leaves. A single floored receipt provably caps the composite
for any number of added passing checks, enforced by a runtime monitor, and the adversarial-verifier
duality of the composite is preserved under any passing context.

---

## PART B — DRAWINGS (descriptions; generated line art accompanies this packet)
FIG. 1 system overview (receipt objects → composition service → Merkle carrier → portable composite →
offline verifier); FIG. 2 receipt object + accumulator + operator ⊕ + score; FIG. 3 order/grouping and
fold-shape independence enabling offline recompute-to-trust; FIG. 4 no-laundering floor + runtime
monitor + duality preservation; FIG. 5 strengthening embodiments (keyed/signed tamper-proofing,
distributed multi-party composition, streaming with retraction). Total sheets: 5. Suggested publication
figure: FIG. 3. *(Black-and-white line art generated to `28-attestation-composition-algebra-drawings.pdf`
via `gen:patent-drawings`.)*

---

## PART C — PROVISIONAL COVER SHEET (PTO/SB/16) DATA  *(for the provisional filed today)*
- Application type: **Provisional application under 35 U.S.C. §111(b)**
- Title of invention: *(= PART A title)*
- Sole inventor: James Michael Collins, residence/mailing TODO *(required on SB/16)*
- Applicant: **inventor** — do **not** name Guardian Posse, LLC as applicant/assignee unless an
  assignment is actually executed; an assignment may be prepared and recorded later via EPAS
- Attorney docket no.: `GP-NP-28`
- Entity status: micro vs. small — decide before paying (see `filing-kit/micro-entity-and-fees.md`)
- Correspondence address: TODO
- Drawing sheets: 5 · Suggested figure for publication: FIG. 3
- *(A provisional requires no claims, no ADS/PTO-AIA-14, no oath/declaration, and no IDS. The claims and
  PART D above are retained to evidence §112 enablement for the follow-on non-provisional, which must be
  filed within 12 months of this provisional to claim §119(e) benefit. When the non-provisional is
  prepared, this PART C is replaced by an ADS (PTO/AIA/14) with the 63/XXXXXX benefit claim.)*

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD  *(prosecution support — DO NOT file in the spec)*
- **§101 eligibility (load-bearing).** Do **not** rest eligibility on the composition formula, the
  log-domain geometric mean, or monoid/semiring algebra — standing alone these are abstract
  mathematics and ineligible under Alice/Mayo. Anchor to the concrete acts and system: emitting
  **content-addressed receipt objects**, folding their accumulators up a **Merkle carrier** so the root
  commits to both membership and composite, **re-deriving the composite offline** from the leaves, and
  a **runtime monitor** that turns the no-laundering floor into a live specification check. The
  improvement is to the **portability, offline verifiability, and tamper-evidence of a machine's
  composite attestation** — a concrete technical effect, not the idea of combining scores. Dependent
  claims add further practical-application anchors that are concrete and technical rather than
  mathematical: **keyed-HMAC / signed tamper detection without trusting a store** (claim 11), **gating a
  downstream control action on the composite** (claim 13), **federated multi-party composition** (claim
  14), and **committing each receipt's weight to the root to defeat weight-dilution** (claim 16). Stated
  honestly for prosecution: the algebra *alone* (the operator, the log-domain geometric mean, the
  monoid/semiring) is **not** patentable; the eligible invention is the **system** that emits, commits,
  re-derives offline, monitors at runtime, and acts on the composite.
- **§103 Graham analysis:** (1) scope/content — trust/reputation aggregation and score-combination
  systems; Merkle trees and content-provenance standards (e.g. C2PA); verifiable-credential and
  attestation aggregation; formally-verified-systems literature (VTS combiner, seL4-style Isabelle/HOL
  proofs); (2) differences — combining heterogeneous attestations via an **associative-commutative-
  unital operator that is a homomorphism onto a content-addressed Merkle carrier**, yielding an
  **order- and fold-shape-independent, offline-re-derivable** composite with a **provable no-laundering
  floor enforced at runtime** and **duality preserved under context**, all backed by formalized
  properties; (3) ordinary skill — a verifiable-computing / applied-cryptography engineer familiar with
  formal methods; (4) secondary considerations — none established yet.
- **Why non-obvious (KSR-proof):** prior aggregators either lose order/topology independence, cannot be
  recomputed offline, or let severity be outvoted; none combines a commutative-monoid homomorphism onto
  a Merkle carrier with a runtime-enforced no-laundering floor and preserved adversarial duality as one
  system. **Honest caveats:** the formal properties have their **first-order arithmetic core
  machine-checked by the Z3 SMT solver** in-environment, but the full inductive theory is **formalized,
  pending independent Isabelle kernel confirmation** (not kernel-checked in the authoring environment,
  not yet gated; transcendental exp/ln facts assumed as background); the composite is
  **tamper-evident, not tamper-proof** where leaves are unkeyed; the composite proves aggregation
  integrity, **not** correctness of any constituent output. **Overlap caution:** keep claims distinct
  from #02/#06, #05, and #04/#27.

---

## PART E — IDS REFERENCES (file as PTO/SB/08; expand with your own search)
- Trust / reputation aggregation and score-combination systems (USPTO classes 706, 726) — patents/NPL.
- Merkle-tree authentication and content-provenance standards (C2PA / content credentials) — NPL.
- Verifiable-credential / attestation aggregation and remote-attestation literature — NPL.
- Formally-verified-systems literature: Isabelle/HOL proof engineering; seL4 (Klein et al. 2009);
  DARPA ARCOS assurance-case tooling — NPL.
- Co-pending applications #02/#06 (verifiable trust-score combiner + adversarial-verifier duality),
  #05 (outvoting-prevention monitor), #04/#27 (replay-identity / input-bound receipts), #11
  (verifiable compliance bundle) — related applications.
- Applicant's own public disclosure of the deployed verification platform (mark §102(b) date; copy
  attached).

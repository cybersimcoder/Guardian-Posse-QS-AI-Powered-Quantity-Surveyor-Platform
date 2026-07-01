# Invention Disclosure #28 — System for Deterministic, Order-Independent Composition of Cryptographically-Bound Attestation Receipts into a Single Re-Derivable Trust Score with a No-Laundering Severity Floor (the "Attestation Composition Algebra" / "Trust Monoid")

> Source-of-truth disclosure. The filing packet in
> `applications/28-attestation-composition-algebra.md` is derived from this. Honesty rules per
> `applications/_TEMPLATE.md`: claim only the specific applied combination and the SYSTEM that
> embodies it, never the classical primitives (SHA-256 / Merkle hashing, canonical-JSON
> serialization, log-domain weighted geometric mean, monoid/semiring algebra, associative fold) —
> all prior art; never fabricate dates or numbers beyond the originating disclosure.

> **CRITICAL HONESTY SCOPE (read before drafting claims).**
> - **§101 / Alice-Mayo.** The composition operator ⊕ and its algebraic properties (commutative
>   monoid laws, homomorphism, floor gate, duality preservation) are **deterministic mathematics**.
>   A claim to the *formula itself* — or to the abstract idea of "combining trust scores" — would be
>   **patent-ineligible** under 35 U.S.C. §101. What is claimed here is the **SYSTEM**: the
>   cryptographically-bound receipt objects, the content-addressed Merkle carrier that transports the
>   accumulator, the runtime enforcement that makes the floor a live detector, and the offline
>   verifier that re-derives the composite from the leaves. The math is the *mechanism of a concrete
>   technical improvement* (portable, offline-recomputable, tamper-evident composite attestation),
>   not the claim.
> - **This is a SYNTHESIS invention.** It composes and generalizes portfolio inventions **#01–#27**;
>   it does **not** replace them. In particular it reuses the machine-checked VeriGate Trust Score
>   (VTS) combiner (**#02/#06**) as its composition kernel, lifts the Outvoting-Prevention Monitor
>   severity gate (**#05**) to the composition operator, and depends on the input-bound / replay-
>   identity receipt layer (**#04/#27**) for offline re-derivation. **Overlap caution:** claims must
>   be scoped to the *composition layer and its system*, distinct from each constituent invention.
>   Confirm scope with counsel.
> - **Verification status — do not overstate.** The accompanying Isabelle/HOL theory
>   (`formal/VeriGate/AttestationAlgebra_Properties.thy`) is written to be **sorry-free** and mirrors
>   the machine-checked VTS proof idioms, but it has **NOT been kernel-checked** in the authoring
>   environment (Isabelle is not installed there — it was removed from the deployment image to stay
>   under the 8 GiB Autoscale limit). It ships in its own Isabelle session (`VeriGate_Composition`)
>   and is **deliberately NOT yet added to the honesty-gate allowlist**. What **is** machine-checked
>   in-environment: the **first-order arithmetic core** of A1–A4 (the ⊕ commutative-monoid laws,
>   accumulator-level order/grouping independence, the no-laundering bound/sign inequalities, and the
>   duality strict-ordering step) is discharged by the **Z3 SMT solver** via unsat-of-negation
>   (`scripts/src/check-smt-proofs.ts`, `pnpm --filter @workspace/scripts proofs:smt`). The
>   transcendental exp/ln monotonicity/sign facts are **assumed background** (not re-proved), and the
>   inductive list-fold homomorphism, `wln_sum_nonpos`, and Merkle fold-tree-shape independence are
>   **left to the Isabelle kernel**. Describe these theorems as **"arithmetic core machine-checked by
>   SMT (Z3); full inductive theory formalized, pending independent Isabelle kernel confirmation"** —
>   never as unqualified "machine-checked" — until a standard Isabelle/HOL install builds the session
>   and it is promoted into the gate.
> - **Integrity, not correctness; tamper-evident, not tamper-proof.** As with the underlying receipts
>   (#27), the composite proves the **provenance and integrity** of the aggregation (which leaves,
>   under which protocol, folded to which root) — it does **not** prove the semantic correctness of
>   any constituent AI output. Where the receipts are **unkeyed** the composite assumes a trusted
>   store and is tamper-evident, not tamper-proof; a keyed (HMAC) or signed leaf/root variant
>   strengthens it.

## Inventor / assignee
- Inventor: James Michael Collins ("Kojie") — same inventor of record as the rest of this portfolio,
  not a separate party.
- Assignee: Guardian Posse, LLC. *(Embodied across the Guardian Posse / Kojie.Works verification
  platform — VeriGate edge attestation, Verified Legal AI, and the AttestationReceipt layer — which
  is publicly deployed. Product/holding branding is kept out of the filing-facing text.)*
- Conception / reduction-to-practice: TODO — corroborate from repository history (do not invent).
- Status: pre-filing draft; `preparing`, not "Patent Pending".

## Field
Verifiable computing and trust/attestation systems in which many independent evidence checks —
produced across heterogeneous subsystems and machines — must be combined into a single portable,
third-party-recomputable trust score, and more particularly a system in which such attestation
receipts compose deterministically and order-independently while a single safety-critical failure
cannot be diluted ("laundered") by any number of passing checks.

## The problem
A verification portfolio accumulates many *local* attestations: a codeword round-trip receipt, a
legal-citation attestation, a calibration certificate, a compliance-bundle root, a per-run assurance
case, and so on. Composing these into one trustworthy, portable verdict raises problems existing
systems do not solve as one architecture:
1. **Order- and topology-dependence.** Naïvely combining scores (averaging, min/max, ad-hoc rules)
   makes the result depend on the *order* checks arrive in or the *shape* of the tree in which they
   are aggregated. Two verifiers folding the same evidence in different orders can disagree, so the
   composite is not a stable, reproducible object.
2. **Non-re-derivability offline.** When the composite is transmitted, a receiver usually cannot
   recompute it from the leaves without replaying the whole pipeline; the aggregate is trusted
   because of *who sent it*, not because it can be *independently recomputed*.
3. **Severity laundering.** Additive or averaging combiners let a hard, safety-critical failure be
   outvoted by piling on passing checks — the composite can be inflated back above a safety floor by
   sheer count, defeating the very gate the constituent inventions enforce locally.
4. **Loss of adversarial structure under composition.** The adversarial-verifier duality that
   identifies the single most damaging failure (#06) is a property of one score; there is no
   guarantee it survives once that score is embedded in a larger composite.

## The construction

### Bound-carrying accumulator and composition operator ⊕ (core mechanism)
Each attestation is represented as a **receipt object** carrying: a reliability value `r ∈ (0,1]`; a
formal worst-case bound (the `ε_hard` floor enforced when a check hard-fails); a non-negative
**weight** `w`; a **content-address** (SHA-256 / Merkle leaf hash) binding the receipt to its
payload and protocol version (per #27); and a **proof-obligation identifier** naming the formal
property the receipt discharges (per the compliance manifest). The composable content of a receipt
bundle is reduced to a two-component **accumulator**

    (S, W) = ( Σ wᵢ · ln rᵢ ,  Σ wᵢ )

— the exact log-domain accumulator of the machine-checked VTS combiner. The **composition operator**
is componentwise addition, `(S_a, W_a) ⊕ (S_b, W_b) = (S_a + S_b, W_a + W_b)`, with identity
`(0, 0)`, and the composite **score** is read off as `score(S, W) = exp(S / W)` (=`1` when `W = 0`).
Because `score(agg(leaves)) = vts(leaves)` exactly, the composite is the same trust score the
constituent invention already proves bounded, monotone, and severity-gated — now made *composable*.

### A1 — deterministic, order- and grouping-independent aggregation
`⊕` is proved associative, commutative, and unital: the receipt accumulators form a **commutative
monoid**. Consequently the composite depends only on the **multiset** of receipts, not the order or
grouping in which they are combined (`agg_swap`, `vts_order_independent`). Any two verifiers reach
the identical composite from the same evidence.

### A2 — content-addressed Merkle carrier + offline re-derivability (homomorphism)
`agg` is proved a **monoid homomorphism** from `(list, concatenate)` to `(accumulator, ⊕)`:
`agg(xs ⧺ ys) = agg(xs) ⊕ agg(ys)` (`agg_append`). The accumulator is therefore carried up a
**content-addressed Merkle tree** whose internal nodes fold child accumulators with `⊕` while the
child hashes fold with SHA-256, so the root simultaneously commits to *which* leaves were combined
and *what* their composite is. Because the homomorphism holds for any bracketing, the root score is
**independent of the fold-tree shape** and **re-derivable offline** by any party holding the leaves
(`merkle_fold_shape_independent`) — recompute-to-trust extended from a single receipt (#27) to the
whole composite.

### A3 — no-laundering severity floor under composition
The Outvoting-Prevention property (#05/#02) is **lifted from a single score to the operator**: a
single floored receipt `(w_h, ε_hard)` caps the composite by `exp(w_h·ln ε_hard / ΣW)` for **any**
valid bundle of further receipts, and strictly below `1` whenever `ε_hard < 1`, no matter how many
passing receipts are added (`no_laundering`, `no_laundering_strict`). A safety-critical failure
cannot be diluted by composition — the floor travels with the accumulator.

### A4 — adversarial-verifier duality preserved under context
The duality of #06 (the highest-weight failing check is simultaneously the adversary's optimal target
and the verifier's highest-value fix) is proved **stable under composition**: embedding two candidate
failures inside any all-passing context preserves the strict ordering, so failing the higher-weight
receipt still yields the strictly lower composite (`dual_stable_under_context`). The adversarial
structure that guides remediation survives aggregation.

### Runtime + verifier system (what makes it patent-eligible)
The algebra is embodied as a running system: (i) receipt objects emitted across heterogeneous
subsystems/machines carry the accumulator, content-address, and proof-obligation id; (ii) a
composition service folds them up the Merkle carrier and emits a single portable **composite
attestation** `{root, score, accumulator (S,W), leafHashes, protocol, proofObligationIds}`; (iii) a
runtime monitor re-checks the A3 floor after each composition so a divergence from the formal
specification is a live security event, not a silent logic error (generalizing the OPM of #05); and
(iv) an **offline verifier** re-folds the leaves to independently reproduce the root and score.

### Alternative and strengthening embodiments (loophole-closing)
Beyond the core, the disclosure enables and the packet claims several variants so a follow-on filing
can capture design-arounds:
- **Keyed / signed variant.** Leaf hashes computed as HMAC-SHA-256 under a secret key and/or a signed
  root make alteration of a stored receipt, weight, or root detectable **without trusting the store** —
  upgrading tamper-**evident** to tamper-**proof under key secrecy** (honesty: security reduces to key
  secrecy; unkeyed still only tamper-evident).
- **Semiring generalization.** A second operator `⊗` for sequential/conjunctive stages makes the
  accumulator space a **commutative semiring**, so pipelines that fan out *and* chain compose under one
  algebra rather than an ad-hoc mix.
- **Threshold action gate.** Comparing the composite to a policy threshold `τ` and gating a downstream
  action binds the no-laundering floor to a concrete control (block / quarantine / require remediation).
- **Distributed multi-party composition.** Associativity + commutativity let independent parties fold
  disjoint subsets and combine partial accumulators, in any order and without coordination, to the
  identical composite — federated attestation with no central aggregator.
- **Streaming + retraction.** The accumulator **state space** is closed under componentwise addition
  and subtraction, so a revoked receipt is retracted by subtracting its previously recorded contribution
  online, without recomputing the bundle (the receipt-valid states themselves form a monoid; retraction
  operates in the enclosing state space).
- **Committed weights.** Carrying each weight inside the content-addressed receipt and root makes
  weight-dilution of a floored receipt change the root and thus detectable.
- **Proof-obligation binding & transparency anchoring.** Mapping each proof-obligation id to a formal
  property in a compliance manifest, and optionally anchoring the root in an append-only log, tie the
  composite to specific obligations and make deletion/substitution detectable (honesty: the anchor is
  only as strong as the log's append-only property; neither proves correctness).

## What is claimed (vs. prior art)
The specific applied combination and the system embodying it: (1) representing heterogeneous
attestation checks as **cryptographically content-addressed receipt objects** each carrying a
log-domain accumulator, an `ε_hard` floor, a weight, and a proof-obligation identifier; (2) composing
them with an **associative, commutative, unital operator** so the composite is **order- and
fold-shape-independent** and **offline re-derivable** from the leaves via a content-addressed Merkle
carrier; (3) a **no-laundering floor**: a single hard-failed receipt provably caps the composite
regardless of the number of passing receipts, enforced by a runtime monitor against the formal
specification; and (4) **preservation of the adversarial-verifier duality** of the composite under an
arbitrary passing context. **Not** claimed: SHA-256 / Merkle hashing, canonical-JSON serialization,
the log-domain weighted geometric mean, monoid/semiring algebra or associative fold in the abstract,
the bare composition formula standing alone, or any assertion that the composite proves an AI output
semantically correct.

## Honesty / scope note
This is a synthesis of #01–#27 scoped to the composition layer; keep claims distinct from each
constituent invention (especially #02/#05/#06/#27) and confirm with counsel. The formal properties
have their **first-order arithmetic core machine-checked by the Z3 SMT solver** in-environment
(`proofs:smt`, unsat-of-negation), while the full inductive theory is **formalized, pending
independent Isabelle kernel confirmation** — the Isabelle theory is sorry-free by construction and
mirrors the machine-checked VTS proofs, but was not kernel-checked in the authoring environment and is
not yet in the honesty gate (transcendental exp/ln facts assumed as background); do not call the whole
theory "machine-checked" until built and promoted. The composite proves integrity/provenance of the
aggregation, not correctness of any
constituent output; where leaves are unkeyed it is tamper-evident, not tamper-proof, and a
keyed/signed leaf-and-root variant strengthens it. Deterministic math alone is §101-ineligible; the
claims rest on the concrete system. A professional prior-art search across content-provenance /
Merkle-attestation, trust-aggregation / reputation-composition, and formally-verified-systems art is
essential.

## Prior public disclosure — time-sensitive
The verification platform embodying the constituent receipt layer and VTS combiner has already been
**publicly deployed**, and this composition layer builds directly on it. In the U.S. a public
disclosure typically begins a one-year grace period within which a filing must be made; many non-U.S.
jurisdictions apply absolute novelty with no grace period. Counsel should determine the exact
first-public-disclosure date for the composition layer and advise on filing urgency. (Do not invent
the date; corroborate it.)

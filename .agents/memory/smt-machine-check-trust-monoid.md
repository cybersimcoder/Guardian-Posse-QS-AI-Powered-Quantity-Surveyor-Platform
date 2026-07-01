---
name: SMT machine-check of Trust Monoid (Attestation Composition Algebra)
description: What the Z3 SMT gate for the Trust Monoid invention actually proves vs. assumes, and the exact honesty phrasing every surface must carry.
---

# SMT machine-check of the Attestation Composition Algebra ("Trust Monoid")

A Z3 SMT gate (`proofs:smt` in `@workspace/scripts`, also a registered `proofs-smt`
validation) machine-checks the **first-order arithmetic core** of the algebra's A1–A4 by
unsat-of-negation, in-environment. It exists because Isabelle (~1.5–2 GB) is deliberately
absent from the deploy image (8 GiB cap), so the full theory can only be "formalized,
pending independent kernel confirmation."

**Rule:** only the arithmetic core may be called "machine-checked" here — the ⊕
commutative-monoid laws over the (S,W) accumulator, accumulator-level order/grouping
independence, the no-laundering bound + strict-sign inequalities, and the duality
strict-ordering step. Everything else stays out of scope and must be labelled:
- transcendental exp/ln facts → **assumed background** (not re-proved by SMT);
- list-fold homomorphism, `wln_sum_nonpos`, Merkle fold-tree-shape independence →
  **inductive, left to the Isabelle kernel**. `Srest ≤ 0` is fed as an assumption
  standing in for `wln_sum_nonpos`, labelled as such.

**Canonical phrase (reuse verbatim):** *"arithmetic core machine-checked by SMT (Z3); full
inductive theory formalized, pending independent Isabelle kernel confirmation."* NEVER emit
unqualified "machine-checked" for this invention.

**Why:** closes the filing honesty caveat without the 2 GB prover; a bare "machine-checked"
would be false (kernel never ran; transcendental + inductive steps unproven by SMT).

**How to apply:** any edit to this invention's status must keep ALL surfaces in lockstep with
the canonical phrase AND leave the Isabelle `verificationStatus`/`gated` flags untouched —
compliance-manifest theorem entries, the `.thy` header, patent applications/inventions docs
(incl. the filing checklist bullet), STATUS.md, ARCHITECTURE.md, and the drawings spec
comment. The gate is fail-closed (non-zero on sat counter-model / unknown / solver error).
SMT is a claims-honesty upgrade, not a filing-status change (a provisional needs no proof).

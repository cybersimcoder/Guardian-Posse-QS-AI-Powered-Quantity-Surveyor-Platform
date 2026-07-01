---
name: SMT machine-check of Trust Monoid (#28)
description: What the Z3 SMT gate for Invention #28 actually proves vs. assumes, and the exact honesty phrasing every #28 surface must carry.
---

# SMT machine-check of the Attestation Composition Algebra (#28)

A Z3 SMT gate (`scripts/src/check-smt-proofs.ts`, npm script `proofs:smt` in
`@workspace/scripts`, dep `z3-solver` WASM via workspace catalog) machine-checks the
**first-order arithmetic core** of #28's A1–A4 in-environment by unsat-of-negation. This
exists because Isabelle (~1.5–2 GB) is absent from the deploy image (8 GiB cap), so the
full theory can only be "formalized, pending independent kernel confirmation."

**What Z3 actually discharges (the ONLY things that may be called machine-checked here):**
⊕ commutative-monoid laws over the (S,W) accumulator; accumulator-level order/grouping
independence; the no-laundering bound + strict-sign inequalities; the duality
strict-ordering step.

**What is NOT SMT-proved — must always be labelled:**
- transcendental exp/ln monotonicity & sign facts → **assumed background** (not re-proved).
- list-fold homomorphism `agg(xs@ys)`, `wln_sum_nonpos`, Merkle fold-tree-shape
  independence → **inductive, left to the Isabelle kernel**. Z3 only covers finite
  accumulator-level instances. `Srest ≤ 0` is fed as an assumption standing in for the
  inductive `wln_sum_nonpos`, and is labelled as such.

**Canonical honest phrase (reuse verbatim; avoid drift):** *"arithmetic core machine-checked
by SMT (Z3); full inductive theory formalized, pending independent Isabelle kernel
confirmation."* NEVER emit unqualified "machine-checked" for #28.

**Why:** closes the filing honesty caveat without the 2 GB prover install; overstating to a
bare "machine-checked" would be false (kernel never ran; transcendental + inductive steps
unproven by SMT).

**How to apply / lockstep surfaces** (all must carry the SMT-scoped phrasing AND keep the
Isabelle `verificationStatus:"pending-machine-check"` / `gated:false` flags untouched):
`formal/compliance-manifest.json` (4 theorem entries + `AttestationCompositionAlgebra` block
gained `smtChecked`/`smtSolver`/`smtScope`), `formal/VeriGate/AttestationAlgebra_Properties.thy`
header, `patent-filing/{applications,inventions}/28-*.md` (incl. the PART-C checklist bullet),
`patent-filing/STATUS.md` (row 28 + guardrails note), `ARCHITECTURE.md` #28 block,
`patent-filing/drawings/specs/28-*.mjs` comment. The gate is fail-closed (non-zero on sat
counter-model / unknown / solver error). #28 stays stage `preparing`/`provisional` — SMT is a
claims-honesty upgrade, not a filing-status change; a provisional needs no proof at all.

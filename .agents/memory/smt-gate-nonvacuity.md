---
name: SMT gate non-vacuity for injective-hash models
description: How to machine-check hash-tree/chain structural properties in Z3 (z3-solver WASM) without the consistency-witness hanging — used by check-smt-bundle.ts (#11) and mirrored from check-smt-proofs.ts (#28).
---

When SMT-checking structural properties of a Merkle/hash-chain construction whose
operators are modeled as UNINTERPRETED functions + quantified INJECTIVITY AXIOMS
(the collision-resistance idealization, same hypotheses as the Isabelle locale):

**Do NOT prove non-vacuity with a global quantified-UF SAT consistency witness.**
Asserting all the quantified injectivity axioms and calling `check()` expecting `sat`
makes Z3 fall into MBQI/finite-model-finding, which returns `unknown` (~8-9s) and can
hang the whole gate to a timeout. The obligations themselves (axioms + negated goal →
expect `unsat`) are fine and FAST via auto-pattern E-matching (single-digit to low-
hundreds of ms) — only the SAT direction with quantifiers is the trap.

**Instead, use a per-obligation VACUITY COUNTER-CHECK:** for each obligation, encode
ONLY the ground negated goal (no axioms) and expect `sat`. This is quantifier-free
(QF_UF), decidable, fast, AND strictly more informative than a bare consistency check:
it proves (a) the encoding is not trivially unsatisfiable and (b) the property genuinely
DEPENDS on collision resistance — drop the idealization and a collision counter-model
exists. An obligation passes iff `positive == unsat` AND `vacuity == sat`. Gate fails
closed on any other verdict, `unknown`, or error.

**Why:** quantified UF is undecidable in general; the unsat obligations only need shallow
E-matching instantiations (decidable in practice), but a SAT model over the same
quantified axioms forces model construction that Z3 cannot complete here.

**How to apply:** structure each obligation as `groundNegation(env, solver)` that adds
only ground equalities/disequalities; run it twice (with axioms for the positive check,
without for the vacuity check). Keep the injectivity axioms quantified (with the terms
in the body as auto-patterns) — do not hand-instantiate.

**Z3 JS datatype dead-end:** modeling the digest as a recursive algebraic datatype
(H = TLeaf | TNode | TChainG | TChainP) would give injective+distinct constructors for
free (the Isabelle `cb_tag` free model), but `Context.Datatype(...).createDatatypes(...)`
does NOT expose the constructors as plain `Hsort.TLeaf(...)` methods in this z3-solver
version, so the datatype route was abandoned. The quantified-axioms + vaciuty-counter-
check approach needs no datatypes.

**Honesty phrasing (never violate):** "structural core machine-checked by SMT (Z3) under
the collision-resistance idealization; full Isabelle theory sorry-free, pending independent
kernel confirmation." NEVER unqualified "machine-checked", NEVER tamper-proof (single-
writer, tamper-EVIDENT). z3-solver test scripts must run from `scripts/` (npx tsx) to
resolve node_modules.

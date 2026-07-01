/**
 * SMT machine-check gate for Invention #28 (Attestation Composition Algebra /
 * Trust Monoid).
 *
 * WHY THIS EXISTS
 * ---------------
 * Invention #28's four properties (A1–A4) are formalized in Isabelle/HOL
 * (formal/VeriGate/AttestationAlgebra_Properties.thy). That theory is sorry-free
 * "by construction" but was NOT kernel-checked in this environment — Isabelle
 * (~1.5–2 GB) was removed to keep the deployment image under the 8 GiB Autoscale
 * limit (see check-formal-proofs.ts). So the Isabelle theory's honest status is
 * "formalized, pending independent kernel confirmation."
 *
 * This gate closes PART of that honesty gap WITHOUT reinstalling Isabelle: it
 * runs the Z3 SMT solver — shipped as the `z3-solver` WebAssembly npm package,
 * no system toolchain, no image bloat — entirely in this environment and
 * machine-checks the FIRST-ORDER ARITHMETIC CORE of A1–A4 by the standard
 * unsat-of-negation method (a property is valid iff its negation is
 * unsatisfiable).
 *
 * HONESTY BOUNDARY (load-bearing — read before quoting this result)
 * ----------------------------------------------------------------
 * Z3 discharges ONLY the first-order arithmetic over the composition
 * accumulator (S, W) = (Σ w·ln r, Σ w), modeled as a pair of reals:
 *   - the ⊕ monoid laws (associativity, commutativity, two-sided identity);
 *   - accumulator-level order/grouping independence (A1/A2);
 *   - the no-laundering inequality core (A3): a non-positive contribution can
 *     only lower the accumulator, and dividing by a positive total weight
 *     preserves the bound / its sign;
 *   - the duality strict-ordering core (A4): dividing a strictly-ordered pair of
 *     negative numerators by a common positive denominator preserves the order.
 *
 * TWO THINGS ARE DELIBERATELY NOT SMT-PROVED and are reported as such:
 *   (1) exp / ln are transcendental. Their monotonicity and sign facts
 *       (eps ≤ 1 ⇒ ln eps ≤ 0; a < b ⇒ exp a < exp b; exp of a negative < 1)
 *       are introduced as EXPLICIT, LABELLED BACKGROUND ASSUMPTIONS, not
 *       re-proved here.
 *   (2) The list-fold homomorphism agg(xs @ ys) = agg xs ⊕ agg ys for ALL lists,
 *       wln_sum_nonpos over arbitrary bundles, and full Merkle fold-tree-shape
 *       independence are INDUCTIVE. Z3 checks them only at the accumulator level
 *       (finite instances). The induction is LEFT TO the Isabelle kernel.
 *
 * Therefore #28 may honestly be described as "structural/arithmetic core
 * machine-checked by SMT (Z3); full inductive theory pending Isabelle kernel
 * confirmation." It must NEVER be described as unqualified "machine-checked."
 *
 * The gate is fail-closed: it exits non-zero if any SMT-checked property's
 * negation is satisfiable (a counter-model exists) or if the solver errors,
 * returns "unknown", or does not run.
 */
import { init } from "z3-solver";

const RED = "\x1b[31m";
const GREEN = "\x1b[32m";
const YELLOW = "\x1b[33m";
const CYAN = "\x1b[36m";
const DIM = "\x1b[2m";
const BOLD = "\x1b[1m";
const RESET = "\x1b[0m";

/** A first-order arithmetic obligation Z3 discharges by unsat-of-negation. */
type Obligation = {
  id: string;
  property: "A1" | "A2" | "A3" | "A4";
  title: string;
  /**
   * Build the solver state whose UNSAT witnesses the property: assert the
   * hypotheses and the NEGATION of the goal. `Z3` and `s` are the context and a
   * fresh solver. Return nothing; just add constraints.
   */
  encodeNegation: (Z3: any, s: any) => void;
};

/**
 * Background facts the SMT core RELIES ON but does NOT prove (transcendental
 * exp/ln). Listed for honesty; never counted as "checked".
 */
const BACKGROUND_ASSUMPTIONS: { property: string; fact: string }[] = [
  { property: "A3", fact: "0 < eps ≤ 1 ⇒ ln eps ≤ 0  (ln sign; transcendental)" },
  { property: "A3", fact: "0 < eps < 1 ⇒ ln eps < 0  (strict ln sign; transcendental)" },
  { property: "A3", fact: "a ≤ b ⇒ exp a ≤ exp b, and x < 0 ⇒ exp x < 1  (exp monotone; transcendental)" },
  { property: "A4", fact: "0 < eps < 1 ⇒ ln eps < 0, and a < b ⇒ exp a < exp b  (ln sign + exp monotone)" },
];

/**
 * Inductive / list-level obligations that remain the Isabelle kernel's job. Z3
 * covers only the finite accumulator-level instances of these.
 */
const LEFT_TO_ISABELLE: { property: string; fact: string }[] = [
  { property: "A2", fact: "agg(xs @ ys) = agg xs ⊕ agg ys for ALL lists (fold homomorphism — list induction)" },
  { property: "A2", fact: "Merkle fold-tree-shape independence over arbitrary binary trees (structural induction)" },
  { property: "A3", fact: "wln_sum_nonpos: Σ wᵢ·ln rᵢ ≤ 0 over an arbitrary valid bundle (list induction + per-element ln sign)" },
];

const OBLIGATIONS: Obligation[] = [
  {
    id: "oplus_assoc",
    property: "A1",
    title: "⊕ is associative:  (a⊕b)⊕c = a⊕(b⊕c)  (componentwise real addition)",
    encodeNegation: (Z3, s) => {
      const [aS, aW, bS, bW, cS, cW] = [
        "aS", "aW", "bS", "bW", "cS", "cW",
      ].map((n) => Z3.Real.const(n));
      // (a⊕b)⊕c and a⊕(b⊕c), componentwise.
      const lS = aS.add(bS).add(cS);
      const lW = aW.add(bW).add(cW);
      const rS = aS.add(bS.add(cS));
      const rW = aW.add(bW.add(cW));
      s.add(Z3.Or(lS.neq(rS), lW.neq(rW)));
    },
  },
  {
    id: "oplus_commute",
    property: "A1",
    title: "⊕ is commutative:  a⊕b = b⊕a",
    encodeNegation: (Z3, s) => {
      const [aS, aW, bS, bW] = ["aS", "aW", "bS", "bW"].map((n) =>
        Z3.Real.const(n),
      );
      s.add(Z3.Or(aS.add(bS).neq(bS.add(aS)), aW.add(bW).neq(bW.add(aW))));
    },
  },
  {
    id: "oplus_identity",
    property: "A1",
    title: "acc_id = (0,0) is a two-sided identity:  (0,0)⊕a = a = a⊕(0,0)",
    encodeNegation: (Z3, s) => {
      const [aS, aW] = ["aS", "aW"].map((n) => Z3.Real.const(n));
      const zero = Z3.Real.val(0);
      const leftS = zero.add(aS), leftW = zero.add(aW);
      const rightS = aS.add(zero), rightW = aW.add(zero);
      s.add(
        Z3.Or(leftS.neq(aS), leftW.neq(aW), rightS.neq(aS), rightW.neq(aW)),
      );
    },
  },
  {
    id: "acc_order_independent",
    property: "A2",
    title:
      "accumulator-level order/grouping independence: every binary combination of 3 accumulators = the flat sum",
    encodeNegation: (Z3, s) => {
      const [aS, aW, bS, bW, cS, cW] = [
        "aS", "aW", "bS", "bW", "cS", "cW",
      ].map((n) => Z3.Real.const(n));
      const flatS = aS.add(bS).add(cS);
      const flatW = aW.add(bW).add(cW);
      // A representative set of fold-tree shapes / orders over {a,b,c}.
      const shapesS = [
        aS.add(bS).add(cS), // (a⊕b)⊕c
        aS.add(bS.add(cS)), // a⊕(b⊕c)
        cS.add(aS.add(bS)), // c⊕(a⊕b)
        bS.add(cS).add(aS), // (b⊕c)⊕a
      ];
      const shapesW = [
        aW.add(bW).add(cW),
        aW.add(bW.add(cW)),
        cW.add(aW.add(bW)),
        bW.add(cW).add(aW),
      ];
      const diffs = shapesS
        .map((x) => x.neq(flatS))
        .concat(shapesW.map((x) => x.neq(flatW)));
      s.add(Z3.Or(...diffs));
    },
  },
  {
    id: "no_laundering_core",
    property: "A3",
    title:
      "no-laundering (bound core): a non-positive rest contribution keeps the composite ≤ the floored bound",
    encodeNegation: (Z3, s) => {
      // Model: floored contribution = w_h·L (L stands for ln eps, L ≤ 0 by
      // background); rest accumulator Srest ≤ 0 (wln_sum_nonpos, left to
      // Isabelle at list level, modeled here as the fact Srest ≤ 0);
      // total weight W > 0. Goal (pre-exp, monotone by background):
      //   (w_h·L + Srest) / W ≤ (w_h·L) / W.
      const wh = Z3.Real.const("wh");
      const L = Z3.Real.const("L");
      const Srest = Z3.Real.const("Srest");
      const W = Z3.Real.const("W");
      s.add(wh.gt(0));
      s.add(L.le(0)); // background: eps ≤ 1 ⇒ ln eps ≤ 0
      s.add(Srest.le(0)); // wln_sum_nonpos (accumulator-level instance)
      s.add(W.gt(0));
      const composite = wh.mul(L).add(Srest).div(W);
      const bound = wh.mul(L).div(W);
      s.add(Z3.Not(composite.le(bound)));
    },
  },
  {
    id: "no_laundering_strict_core",
    property: "A3",
    title:
      "no-laundering (strict core): a real floored failure drives the composite exponent strictly negative",
    encodeNegation: (Z3, s) => {
      // eps < 1 ⇒ L = ln eps < 0 (background); w_h > 0; W > 0 ⇒ w_h·L/W < 0.
      // exp(<0) < 1 (background) then gives the composite < 1.
      const wh = Z3.Real.const("wh");
      const L = Z3.Real.const("L");
      const W = Z3.Real.const("W");
      s.add(wh.gt(0));
      s.add(L.lt(0)); // background: eps < 1 ⇒ ln eps < 0
      s.add(W.gt(0));
      s.add(Z3.Not(wh.mul(L).div(W).lt(0)));
    },
  },
  {
    id: "duality_strict_order_core",
    property: "A4",
    title:
      "duality preservation (ordering core): failing the higher-weight receipt yields the strictly lower composite exponent",
    encodeNegation: (Z3, s) => {
      // Exponents from vts_severity_gate with a common context weight Wc:
      //   V2 = w2·L / D,  V1 = w1·L / D,  D = w1 + w2 + Wc.
      // With w1 < w2, L < 0 (background), D > 0: w2·L < w1·L (mult by negative
      // flips), and dividing by D > 0 preserves strict order ⇒ V2 < V1. exp
      // monotone (background) then gives vts(V2) < vts(V1).
      const w1 = Z3.Real.const("w1");
      const w2 = Z3.Real.const("w2");
      const Wc = Z3.Real.const("Wc");
      const L = Z3.Real.const("L");
      s.add(w1.gt(0));
      s.add(w2.gt(0));
      s.add(w1.lt(w2));
      s.add(Wc.ge(0));
      s.add(L.lt(0)); // background: eps < 1 ⇒ ln eps < 0
      const D = w1.add(w2).add(Wc);
      const V2 = w2.mul(L).div(D);
      const V1 = w1.mul(L).div(D);
      s.add(Z3.Not(V2.lt(V1)));
    },
  },
];

type Result =
  | { id: string; property: string; title: string; status: "checked" }
  | {
      id: string;
      property: string;
      title: string;
      status: "counter-model" | "unknown" | "error";
      detail: string;
    };

async function run(): Promise<void> {
  console.log(`${BOLD}SMT machine-check gate — Invention #28 (Trust Monoid)${RESET}`);
  console.log(
    `${DIM}Solver: Z3 (z3-solver WebAssembly, in-environment). Method: unsat-of-negation.\n` +
      `Scope: first-order arithmetic core of A1–A4 over the (S,W) accumulator.${RESET}\n`,
  );

  let Z3: any;
  try {
    const { Context } = await init();
    Z3 = Context("main");
  } catch (e) {
    console.log(
      `${RED}✗${RESET} Z3 (z3-solver WASM) failed to initialize — cannot machine-check.`,
    );
    console.log(`   ${DIM}${(e as Error).message}${RESET}`);
    process.exit(1);
  }

  const results: Result[] = [];
  for (const ob of OBLIGATIONS) {
    const s = new Z3.Solver();
    try {
      ob.encodeNegation(Z3, s);
      const verdict = await s.check();
      if (verdict === "unsat") {
        results.push({ id: ob.id, property: ob.property, title: ob.title, status: "checked" });
      } else if (verdict === "sat") {
        results.push({
          id: ob.id,
          property: ob.property,
          title: ob.title,
          status: "counter-model",
          detail: s.model().toString().replace(/\s+/g, " ").trim(),
        });
      } else {
        results.push({
          id: ob.id,
          property: ob.property,
          title: ob.title,
          status: "unknown",
          detail: `solver returned "${verdict}"`,
        });
      }
    } catch (e) {
      results.push({
        id: ob.id,
        property: ob.property,
        title: ob.title,
        status: "error",
        detail: (e as Error).message,
      });
    }
  }

  console.log(`${BOLD}1. SMT-checked (valid via unsat-of-negation)${RESET}`);
  for (const r of results) {
    if (r.status === "checked") {
      console.log(`   ${GREEN}✓${RESET} [${r.property}] ${r.id} ${DIM}— ${r.title}${RESET}`);
    } else {
      const label =
        r.status === "counter-model"
          ? "COUNTER-MODEL (property is FALSE as modeled)"
          : r.status === "unknown"
            ? "UNKNOWN (solver could not decide)"
            : "SOLVER ERROR";
      console.log(`   ${RED}✗${RESET} [${r.property}] ${r.id} — ${label}`);
      console.log(`      ${DIM}${r.detail}${RESET}`);
    }
  }

  console.log(
    `\n${BOLD}2. Assumed background (NOT SMT-proved — transcendental exp/ln)${RESET}`,
  );
  for (const a of BACKGROUND_ASSUMPTIONS) {
    console.log(`   ${YELLOW}∴${RESET} [${a.property}] ${DIM}${a.fact}${RESET}`);
  }

  console.log(
    `\n${BOLD}3. Left to Isabelle kernel (inductive / list-level — not covered by SMT)${RESET}`,
  );
  for (const l of LEFT_TO_ISABELLE) {
    console.log(`   ${CYAN}→${RESET} [${l.property}] ${DIM}${l.fact}${RESET}`);
  }

  const failed = results.filter((r) => r.status !== "checked");
  console.log("");
  if (failed.length) {
    console.log(
      `${RED}${BOLD}FAILED${RESET} — ${failed.length} SMT obligation(s) did not discharge. ` +
        `The "arithmetic core machine-checked by SMT" claim is NOT currently honest.`,
    );
    process.exit(1);
  }
  console.log(
    `${GREEN}${BOLD}PASSED${RESET} — the first-order arithmetic core of A1–A4 is machine-checked by ` +
      `Z3 (${results.length}/${results.length}).`,
  );
  console.log(
    `${DIM}HONEST SCOPE: this is the SMT-scoped structural core only. The transcendental exp/ln\n` +
      `facts (section 2) are assumed, and the inductive list/tree-level theorems (section 3) remain\n` +
      `for the Isabelle kernel — Invention #28 stays "formalized, pending independent kernel\n` +
      `confirmation" for the FULL theory. Never describe #28 as unqualified "machine-checked".${RESET}`,
  );
  process.exit(0);
}

run();

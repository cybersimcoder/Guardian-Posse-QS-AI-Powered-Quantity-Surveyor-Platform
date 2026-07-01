/**
 * SMT machine-check gate for Invention #11 (Verifiable Compliance Bundle).
 *
 * WHY THIS EXISTS
 * ---------------
 * Invention #11's structural properties (CB1 binding, CB2 selective-disclosure
 * soundness, CB3 transparency-chain detection) are formalized in Isabelle/HOL
 * (formal/LegalVerify/Compliance_Bundle_Properties.thy) inside a
 * `compliance_bundle` locale. That theory is sorry-free but was NOT kernel-checked
 * in this environment — Isabelle (~1.5-2 GB) was removed to keep the deployment
 * image under the 8 GiB Autoscale limit (see check-formal-proofs.ts). So the
 * Isabelle theory's honest status is "formalized, pending independent kernel
 * confirmation."
 *
 * This gate closes PART of that honesty gap WITHOUT reinstalling Isabelle: it runs
 * the Z3 SMT solver — shipped as the `z3-solver` WebAssembly npm package, no system
 * toolchain, no image bloat — entirely in this environment and machine-checks the
 * STRUCTURAL CORE of CB1-CB3 by the standard unsat-of-negation method (a property
 * is valid iff its negation is unsatisfiable).
 *
 * HOW IT IS MODELED (and why it is honest)
 * ----------------------------------------
 * The three hash operators are UNINTERPRETED functions (leaf_i, node, chain, plus
 * some/none for the option-typed previous root). Collision resistance + the
 * fixed-length, domain-separated encoding are introduced as EXPLICIT, LABELLED
 * INJECTIVITY AXIOMS (leaf_inj, node_inj_l/r, chain_inj_r/p, some_inj/some_distinct)
 * — the SAME hypotheses as the Isabelle `compliance_bundle` locale.
 *
 * Each property is checked TWO ways, and passes only if BOTH agree:
 *   (a) POSITIVE  : axioms + negated goal must be UNSAT  (the property holds under
 *                   the collision-resistance idealization);
 *   (b) VACUITY   : the SAME negated goal WITHOUT the injectivity axioms must be SAT
 *                   (a collision counter-model exists). This proves two things at
 *                   once: the encoding is not trivially unsatisfiable, and the
 *                   property genuinely DEPENDS on collision resistance — drop the
 *                   idealization and it fails, exactly as it should.
 * The vacuity check is quantifier-free (QF_UF, decidable); the positive check
 * discharges via E-matching. Neither hangs.
 *
 * WHAT IS DELIBERATELY NOT PROVED and is reported as such:
 *   (1) The COLLISION-RESISTANCE HYPOTHESIS itself. The injectivity axioms IDEALIZE
 *       SHA-256 collision resistance and the domain-separated encoding; neither Z3
 *       nor Isabelle proves the computational hardness of SHA-256. Background
 *       cryptographic assumption, not an SMT result.
 *   (2) INDEPENDENT KERNEL CONFIRMATION. Z3 is a second, automated tool; it does not
 *       replace an independent Isabelle/HOL kernel re-check of the human-auditable
 *       .thy proof, which remains pending.
 *   (3) Anything OUTSIDE the fixed six-leaf schema (a general N-leaf construction is
 *       neither formalized nor SMT-checked).
 *
 * The construction remains SINGLE-WRITER and tamper-EVIDENT, NOT tamper-PROOF: a
 * writer controlling the store can rewrite the whole chain. SMT changes none of
 * that — it machine-checks the structural binding the tamper-evidence relies on.
 *
 * Therefore #11 may honestly be described as "structural core machine-checked by
 * SMT (Z3) under the collision-resistance idealization; full Isabelle theory
 * sorry-free, pending independent kernel confirmation." It must NEVER be described
 * as unqualified "machine-checked", nor as tamper-proof.
 *
 * The gate is fail-closed: it exits non-zero if any positive check is not UNSAT, if
 * any vacuity check is not SAT, or if the solver errors, returns "unknown", or does
 * not run.
 */
import { init } from "z3-solver";

const RED = "\x1b[31m";
const GREEN = "\x1b[32m";
const YELLOW = "\x1b[33m";
const CYAN = "\x1b[36m";
const DIM = "\x1b[2m";
const BOLD = "\x1b[1m";
const RESET = "\x1b[0m";

/** Shared uninterpreted model + collision-resistance axioms (the locale). */
type Env = {
  Z3: any;
  V: any;
  H: any;
  O: any;
  leaf: any[]; // leaf[0..5] : V -> H  (leaf(label_i, .))
  node: any; // H x H -> H
  chain: any; // O x H -> H
  some: any; // H -> O
  none: any; // O
  axioms: any[]; // the quantified injectivity axioms (the collision-resistance idealization)
  /** bundle_root over six leaf VALUES, matching legalVerifyBundle.ts / root6. */
  bundleRoot: (v: any[]) => any;
};

function buildEnv(Z3: any): Env {
  const V = Z3.Sort.declare("V"); // leaf values (opaque)
  const H = Z3.Sort.declare("H"); // digests
  const O = Z3.Sort.declare("O"); // option<digest> for prevRoot

  const leaf = [0, 1, 2, 3, 4, 5].map((i) => Z3.Function.declare(`leaf${i}`, V, H));
  const node = Z3.Function.declare("node", H, H, H);
  const chain = Z3.Function.declare("chain", O, H, H);
  const some = Z3.Function.declare("some", H, O);
  const none = Z3.Const("none", O);

  const axioms: any[] = [];
  // leaf_inj (per label): same-label leaves collide only on equal values.
  for (const f of leaf) {
    const v = Z3.Const("v", V);
    const w = Z3.Const("w", V);
    axioms.push(Z3.ForAll([v, w], Z3.Implies(f.call(v).eq(f.call(w)), v.eq(w))));
  }
  // node_inj_l / node_inj_r: both children recoverable (fixed-length, no ambiguity).
  {
    const a = Z3.Const("a", H);
    const b = Z3.Const("b", H);
    const a2 = Z3.Const("a2", H);
    const b2 = Z3.Const("b2", H);
    const eq = node.call(a, b).eq(node.call(a2, b2));
    axioms.push(Z3.ForAll([a, b, a2, b2], Z3.Implies(eq, Z3.And(a.eq(a2), b.eq(b2)))));
  }
  // chain_inj_r: the chained head determines the current root.
  {
    const p = Z3.Const("p", O);
    const r = Z3.Const("r", H);
    const r2 = Z3.Const("r2", H);
    axioms.push(Z3.ForAll([p, r, r2], Z3.Implies(chain.call(p, r).eq(chain.call(p, r2)), r.eq(r2))));
  }
  // chain_inj_p: the chained head determines the previous root.
  {
    const p = Z3.Const("p", O);
    const p2 = Z3.Const("p2", O);
    const r = Z3.Const("r", H);
    axioms.push(Z3.ForAll([p, p2, r], Z3.Implies(chain.call(p, r).eq(chain.call(p2, r)), p.eq(p2))));
  }
  // some_inj + some_distinct: Some x is injective and never the genesis (None).
  {
    const x = Z3.Const("x", H);
    const y = Z3.Const("y", H);
    axioms.push(Z3.ForAll([x, y], Z3.Implies(some.call(x).eq(some.call(y)), x.eq(y))));
    axioms.push(Z3.ForAll([x], Z3.Not(some.call(x).eq(none))));
  }

  // root6 h0..h5 = node (node (node h0 h1) (node h2 h3)) (node h4 h5)
  const bundleRoot = (v: any[]) => {
    const h = v.map((vi, i) => leaf[i].call(vi));
    const A = node.call(node.call(h[0], h[1]), node.call(h[2], h[3]));
    const B = node.call(h[4], h[5]);
    return node.call(A, B);
  };

  return { Z3, V, H, O, leaf, node, chain, some, none, axioms, bundleRoot };
}

type Obligation = {
  id: string;
  property: "CB1" | "CB2" | "CB3";
  title: string;
  /**
   * Assert ONLY the ground negation of the goal (no axioms). The runner runs this
   * twice: once WITH the injectivity axioms (must be UNSAT — the property holds) and
   * once WITHOUT them (must be SAT — a collision counter-model exists, proving the
   * property depends on collision resistance and the encoding is not vacuous).
   */
  groundNegation: (env: Env, s: any) => void;
};

/** Background cryptographic fact the SMT core RELIES ON but does NOT prove. */
const BACKGROUND_ASSUMPTIONS: { property: string; fact: string }[] = [
  {
    property: "CB1-3",
    fact: "SHA-256 collision resistance + fixed-length domain-separated encoding, idealized as the injective leaf/node/chain operators (the locale hypotheses). Computational hardness of SHA-256 is NOT proved — the same idealization Isabelle uses.",
  },
];

/** What remains outside this SMT check. */
const LEFT_TO_ISABELLE: { property: string; fact: string }[] = [
  {
    property: "CB1-3",
    fact: "Independent Isabelle/HOL kernel re-confirmation of the human-auditable .thy proof (Z3 is a second automated tool, not a kernel replacement).",
  },
  {
    property: "CB1-3",
    fact: "Any construction beyond the fixed six-leaf schema (a general N-leaf bundle is neither formalized nor SMT-checked).",
  },
];

const OBLIGATIONS: Obligation[] = [
  {
    id: "cb_binding",
    property: "CB1",
    title:
      "bundle root is injective in all six leaf values (any change to any leaf changes the root)",
    groundNegation: (env, s) => {
      const { Z3, V, bundleRoot } = env;
      const v = [0, 1, 2, 3, 4, 5].map((i) => Z3.Const(`v${i}`, V));
      const w = [0, 1, 2, 3, 4, 5].map((i) => Z3.Const(`w${i}`, V));
      s.add(bundleRoot(v).eq(bundleRoot(w)));
      // negation of "all vi = wi": some leaf differs yet the roots collide.
      s.add(Z3.Or(...v.map((vi, i) => Z3.Not(vi.eq(w[i])))));
    },
  },
  {
    id: "cb_cert_disclosure",
    property: "CB2",
    title:
      "confidence-cert selective disclosure is sound: ANY proof (arbitrary siblings) folding to the published root pins the committed value",
    groundNegation: (env, s) => {
      const { Z3, V, H, leaf, node, bundleRoot } = env;
      const v = [0, 1, 2, 3, 4, 5].map((i) => Z3.Const(`v${i}`, V));
      const root = bundleRoot(v);
      const vd = Z3.Const("vd", V); // disclosed (claimed) confidence-cert value
      const sibA = Z3.Const("sibA", H); // attacker-chosen sibling (level-2, left)
      const sibH5 = Z3.Const("sibH5", H); // attacker-chosen sibling (level-1, right)
      // verifyInclusion path for index 4: acc = leaf4 vd;
      //   step1 sibling h5 on the RIGHT -> node(acc, sibH5);
      //   step2 sibling A  on the LEFT  -> node(sibA, .).
      const fold = node.call(sibA, node.call(leaf[4].call(vd), sibH5));
      s.add(fold.eq(root));
      s.add(Z3.Not(vd.eq(v[4])));
    },
  },
  {
    id: "cb_regmap_disclosure",
    property: "CB2",
    title:
      "regulatory-map selective disclosure is sound: ANY proof (arbitrary siblings) folding to the published root pins the committed value",
    groundNegation: (env, s) => {
      const { Z3, V, H, leaf, node, bundleRoot } = env;
      const v = [0, 1, 2, 3, 4, 5].map((i) => Z3.Const(`v${i}`, V));
      const root = bundleRoot(v);
      const vd = Z3.Const("vd", V); // disclosed (claimed) regulatory-map value
      const sibA = Z3.Const("sibA", H); // attacker-chosen sibling (level-2, left)
      const sibH4 = Z3.Const("sibH4", H); // attacker-chosen sibling (level-1, left)
      // verifyInclusion path for index 5: acc = leaf5 vd;
      //   step1 sibling h4 on the LEFT -> node(sibH4, acc);
      //   step2 sibling A  on the LEFT -> node(sibA, .).
      const fold = node.call(sibA, node.call(sibH4, leaf[5].call(vd)));
      s.add(fold.eq(root));
      s.add(Z3.Not(vd.eq(v[5])));
    },
  },
  {
    id: "cb_chain_edit",
    property: "CB3",
    title: "editing a run's root changes its chained head (chain_inj_r)",
    groundNegation: (env, s) => {
      const { Z3, O, H, chain } = env;
      const p = Z3.Const("p", O);
      const r = Z3.Const("r", H);
      const r2 = Z3.Const("r2", H);
      s.add(chain.call(p, r).eq(chain.call(p, r2)));
      s.add(Z3.Not(r.eq(r2)));
    },
  },
  {
    id: "cb_chain_reorder",
    property: "CB3",
    title:
      "changing the previous root (delete/insert/reorder) changes the chained head (chain_inj_p)",
    groundNegation: (env, s) => {
      const { Z3, O, H, chain } = env;
      const p = Z3.Const("p", O);
      const p2 = Z3.Const("p2", O);
      const r = Z3.Const("r", H);
      s.add(chain.call(p, r).eq(chain.call(p2, r)));
      s.add(Z3.Not(p.eq(p2)));
    },
  },
  {
    id: "cb_chain_genesis",
    property: "CB3",
    title:
      "a non-genesis run cannot be silently moved to the front of the chain (genesis distinctness)",
    groundNegation: (env, s) => {
      const { Z3, H, chain, some, none } = env;
      const x = Z3.Const("x", H); // a real previous root
      const r = Z3.Const("r", H);
      // negation of "chain(Some x, r) != chain(None, r)".
      s.add(chain.call(some.call(x), r).eq(chain.call(none, r)));
    },
  },
];

type Result =
  | { id: string; property: string; title: string; status: "checked" }
  | {
      id: string;
      property: string;
      title: string;
      status: "not-valid" | "vacuous" | "unknown" | "error";
      detail: string;
    };

async function run(): Promise<void> {
  console.log(`${BOLD}SMT machine-check gate — Invention #11 (Verifiable Compliance Bundle)${RESET}`);
  console.log(
    `${DIM}Solver: Z3 (z3-solver WebAssembly, in-environment). Method: unsat-of-negation,\n` +
      `each property double-checked (valid WITH the collision-resistance axioms, falsifiable\n` +
      `WITHOUT them). Model: uninterpreted leaf/node/chain operators + the injectivity axioms\n` +
      `of the Isabelle compliance_bundle locale. Scope: structural core CB1-CB3.${RESET}\n`,
  );

  let Z3: any;
  try {
    const { Context } = await init();
    Z3 = Context("main");
  } catch (e) {
    console.log(`${RED}✗${RESET} Z3 (z3-solver WASM) failed to initialize — cannot machine-check.`);
    console.log(`   ${DIM}${(e as Error).message}${RESET}`);
    process.exit(1);
  }

  const env = buildEnv(Z3);
  const results: Result[] = [];

  for (const ob of OBLIGATIONS) {
    try {
      // (a) POSITIVE: axioms + negated goal must be UNSAT.
      const sPos = new Z3.Solver();
      for (const ax of env.axioms) sPos.add(ax);
      ob.groundNegation(env, sPos);
      const posVerdict = await sPos.check();

      // (b) VACUITY: negated goal WITHOUT axioms must be SAT (collision counter-model).
      const sVac = new Z3.Solver();
      ob.groundNegation(env, sVac);
      const vacVerdict = await sVac.check();

      if (posVerdict === "unsat" && vacVerdict === "sat") {
        results.push({ id: ob.id, property: ob.property, title: ob.title, status: "checked" });
      } else if (posVerdict === "sat") {
        results.push({
          id: ob.id,
          property: ob.property,
          title: ob.title,
          status: "not-valid",
          detail: `property FALSE under the axioms — counter-model: ${sPos
            .model()
            .toString()
            .replace(/\s+/g, " ")
            .trim()}`,
        });
      } else if (posVerdict === "unsat" && vacVerdict !== "sat") {
        results.push({
          id: ob.id,
          property: ob.property,
          title: ob.title,
          status: "vacuous",
          detail: `axiom-free vacuity check returned "${vacVerdict}" (expected sat) — the UNSAT may be vacuous`,
        });
      } else {
        results.push({
          id: ob.id,
          property: ob.property,
          title: ob.title,
          status: "unknown",
          detail: `solver returned positive="${posVerdict}", vacuity="${vacVerdict}"`,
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

  console.log(`${BOLD}1. SMT-checked (valid via unsat-of-negation; non-vacuous)${RESET}`);
  for (const r of results) {
    if (r.status === "checked") {
      console.log(`   ${GREEN}✓${RESET} [${r.property}] ${r.id} ${DIM}— ${r.title}${RESET}`);
    } else {
      const label =
        r.status === "not-valid"
          ? "NOT VALID (property is FALSE as modeled)"
          : r.status === "vacuous"
            ? "VACUOUS (axiom-free check was not SAT)"
            : r.status === "unknown"
              ? "UNKNOWN (solver could not decide)"
              : "SOLVER ERROR";
      console.log(`   ${RED}✗${RESET} [${r.property}] ${r.id} — ${label}`);
      console.log(`      ${DIM}${r.detail}${RESET}`);
    }
  }

  console.log(`\n${BOLD}2. Assumed background (NOT SMT-proved — cryptographic hypothesis)${RESET}`);
  for (const a of BACKGROUND_ASSUMPTIONS) {
    console.log(`   ${YELLOW}∴${RESET} [${a.property}] ${DIM}${a.fact}${RESET}`);
  }

  console.log(`\n${BOLD}3. Left to the Isabelle kernel / out of scope${RESET}`);
  for (const l of LEFT_TO_ISABELLE) {
    console.log(`   ${CYAN}→${RESET} [${l.property}] ${DIM}${l.fact}${RESET}`);
  }

  const failed = results.filter((r) => r.status !== "checked");
  console.log("");
  if (failed.length) {
    console.log(
      `${RED}${BOLD}FAILED${RESET} — ${failed.length} obligation(s) did not discharge. ` +
        `The "structural core machine-checked by SMT" claim is NOT currently honest.`,
    );
    process.exit(1);
  }
  console.log(
    `${GREEN}${BOLD}PASSED${RESET} — the structural core CB1-CB3 is machine-checked by Z3 ` +
      `(${results.length}/${results.length}), each valid under the collision-resistance axioms and ` +
      `falsifiable without them.`,
  );
  console.log(
    `${DIM}HONEST SCOPE: SMT machine-checks the STRUCTURAL binding under the SAME injectivity\n` +
      `idealization Isabelle uses; it does NOT prove SHA-256 hardness and does NOT replace an\n` +
      `independent Isabelle kernel re-check (pending). The bundle stays single-writer and\n` +
      `tamper-EVIDENT, not tamper-proof. Never describe #11 as unqualified "machine-checked".${RESET}`,
  );
  process.exit(0);
}

run();

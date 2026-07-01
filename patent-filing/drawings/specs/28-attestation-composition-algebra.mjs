/**
 * Drawing spec — Patent 28: Deterministic, order-independent composition of cryptographically-bound
 * attestation receipts into a single re-derivable trust score with a no-laundering severity floor
 * (the "Attestation Composition Algebra" / "Trust Monoid").
 * Figures match applications/28-attestation-composition-algebra.md (5 sheets).
 * Coordinates normalized 0..100. See drawings/README.md.
 * Honesty: this is a SYNTHESIS of #01-#27; the operator/algebra is deterministic math and, alone,
 * is §101-ineligible (claim the SYSTEM). The composite proves aggregation integrity, NOT correctness;
 * unkeyed leaves => tamper-evident, not tamper-proof. Formal properties: the first-order arithmetic
 * core of A1-A4 is machine-checked in-environment by the Z3 SMT solver (proofs:smt); the full
 * inductive theory is FORMALIZED but pending independent Isabelle kernel confirmation (NOT unqualified
 * machine-checked here; exp/ln facts assumed background). SHA-256/Merkle are classical primitives.
 */
export default {
  slug: "28-attestation-composition-algebra",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR DETERMINISTIC, ORDER-INDEPENDENT COMPOSITION OF CRYPTOGRAPHICALLY CONTENT-ADDRESSED ATTESTATION RECEIPTS INTO A SINGLE OFFLINE-RE-DERIVABLE TRUST SCORE HAVING A NO-LAUNDERING SEVERITY FLOOR THAT A HARD FAILURE CANNOT BE OUTVOTED",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-28",
  figures: [
    // FIG. 1 — system overview: subsystems -> receipts -> composition service -> composite -> verifier
    {
      n: 1,
      nodes: [
        { id: "subs", x: 24, y: 8, w: 40, h: 12, shape: "rect", size: 7.5,
          text: "HETEROGENEOUS SUBSYSTEMS\n(#01 #07 #08 #11 #12 \u2026)" },
        { id: "receipts", x: 74, y: 8, w: 42, h: 12, shape: "rect", size: 7.5,
          text: "CONTENT-ADDRESSED RECEIPTS\n{r, \u03b5_hard, w, hash, obligation}" },
        { id: "compose", x: 50, y: 30, w: 74, h: 12, shape: "rect", bold: true, size: 8,
          text: "COMPOSITION SERVICE \u2014 fold accumulators (S,W) with \u2295 up a Merkle carrier" },
        { id: "composite", x: 50, y: 51, w: 78, h: 13, shape: "rect", bold: true, size: 7.5,
          text: "PORTABLE COMPOSITE ATTESTATION\n{root, score, (S,W), leafHashes, protocol, obligationIds}" },
        { id: "monitor", x: 22, y: 72, w: 34, h: 12, shape: "rect", size: 7.5,
          text: "RUNTIME FLOOR MONITOR\n(no-laundering assert)" },
        { id: "verifier", x: 74, y: 72, w: 42, h: 12, shape: "rect", size: 7.5,
          text: "OFFLINE VERIFIER\nre-fold leaves \u2192 root, score" },
        { id: "cmp", x: 50, y: 91, w: 58, h: 9, shape: "diamond", bold: true, size: 7.5,
          text: "RE-DERIVED == ROOT / SCORE?" },
      ],
      edges: [
        { from: "subs", to: "compose" },
        { from: "receipts", to: "compose" },
        { from: "compose", to: "composite" },
        { from: "composite", to: "monitor", label: "assert floor" },
        { from: "composite", to: "verifier", label: "recompute-to-trust" },
        { from: "verifier", to: "cmp" },
      ],
    },
    // FIG. 2 — receipt object + accumulator + operator + score
    {
      n: 2,
      draw: [
        { op: "text", x: 5, y: 4, w: 90, align: "center", size: 9, bold: true,
          text: "Receipt object \u2192 accumulator (S,W); \u2295 adds componentwise; score = exp(S/W)" },
        { op: "rect", x: 27, y: 13, w: 46, h: 15, size: 7,
          text: "RECEIPT OBJECT\n{ reliability r, floor \u03b5_hard, weight w,\nMerkle-leaf hash, proof-obligation id }" },
        { op: "arrow", x1: 27, y1: 28, x2: 27, y2: 36 },
        { op: "rect", x: 20, y: 36, w: 32, h: 13, size: 7.5,
          text: "REDUCE\n(w\u00b7ln r , w)" },
        { op: "arrow", x1: 73, y1: 28, x2: 73, y2: 36 },
        { op: "rect", x: 68, y: 36, w: 40, h: 13, round: true, bold: true, size: 7.5,
          text: "ACCUMULATOR\n(S,W) = (\u03a3 w\u00b7ln r , \u03a3 w)" },
        { op: "arrow", x1: 36, y1: 49, x2: 52, y2: 58 },
        { op: "arrow", x1: 73, y1: 49, x2: 60, y2: 58 },
        { op: "rect", x: 50, y: 58, w: 66, h: 12, bold: true, size: 8,
          text: "a \u2295 b = (S_a+S_b , W_a+W_b)   identity (0,0)" },
        { op: "arrow", x1: 50, y1: 70, x2: 50, y2: 76 },
        { op: "rect", x: 50, y: 76, w: 52, h: 10, round: true, bold: true, size: 8,
          text: "SCORE = exp(S / W)   ( = VTS of the leaves )" },
        { op: "text", x: 6, y: 91, w: 88, align: "center", size: 7, ital: true,
          text: "Deterministic math (\u00a7101-ineligible alone); the claimed subject matter is the system. SHA-256/Merkle are classical primitives." },
      ],
    },
    // FIG. 3 — order/grouping + fold-shape independence (suggested publication fig)
    {
      n: 3,
      draw: [
        { op: "text", x: 5, y: 4, w: 90, align: "center", size: 9, bold: true,
          text: "Commutative-monoid homomorphism \u2192 order- and fold-shape-independent, offline re-derivable" },
        // left tree: ((a b) c)
        { op: "text", x: 4, y: 13, w: 44, align: "center", size: 8, bold: true, text: "FOLD SHAPE A:  ((a \u2295 b) \u2295 c)" },
        { op: "rect", x: 12, y: 20, w: 12, h: 8, size: 7.5, text: "a" },
        { op: "rect", x: 26, y: 20, w: 12, h: 8, size: 7.5, text: "b" },
        { op: "rect", x: 40, y: 20, w: 12, h: 8, size: 7.5, text: "c" },
        { op: "arrow", x1: 12, y1: 28, x2: 18, y2: 36 },
        { op: "arrow", x1: 26, y1: 28, x2: 20, y2: 36 },
        { op: "rect", x: 19, y: 36, w: 16, h: 8, size: 7, text: "a\u2295b" },
        { op: "arrow", x1: 19, y1: 44, x2: 24, y2: 52 },
        { op: "arrow", x1: 40, y1: 28, x2: 30, y2: 52 },
        { op: "rect", x: 26, y: 52, w: 18, h: 9, round: true, bold: true, size: 7, text: "ROOT" },
        // right tree: (a (b c))
        { op: "text", x: 52, y: 13, w: 44, align: "center", size: 8, bold: true, text: "FOLD SHAPE B:  (a \u2295 (b \u2295 c))" },
        { op: "rect", x: 60, y: 20, w: 12, h: 8, size: 7.5, text: "a" },
        { op: "rect", x: 74, y: 20, w: 12, h: 8, size: 7.5, text: "b" },
        { op: "rect", x: 88, y: 20, w: 12, h: 8, size: 7.5, text: "c" },
        { op: "arrow", x1: 74, y1: 28, x2: 80, y2: 36 },
        { op: "arrow", x1: 88, y1: 28, x2: 82, y2: 36 },
        { op: "rect", x: 81, y: 36, w: 16, h: 8, size: 7, text: "b\u2295c" },
        { op: "arrow", x1: 81, y1: 44, x2: 76, y2: 52 },
        { op: "arrow", x1: 60, y1: 28, x2: 70, y2: 52 },
        { op: "rect", x: 72, y: 52, w: 18, h: 9, round: true, bold: true, size: 7, text: "ROOT" },
        { op: "line", x1: 35, y1: 56, x2: 63, y2: 56, dash: true },
        { op: "text", x: 30, y: 66, w: 40, align: "center", size: 8, bold: true, text: "IDENTICAL (S,W) & SCORE" },
        { op: "text", x: 6, y: 78, w: 88, align: "center", size: 7.5, ital: true,
          text: "agg(xs \u2295 ys) = agg(xs) \u2295 agg(ys)  and  \u2295 associative + commutative + unital \u21d2 result depends only on the multiset of receipts." },
        { op: "text", x: 6, y: 88, w: 88, align: "center", size: 7.5, ital: true,
          text: "Any party holding the leaves re-folds them to reproduce the root and score offline (recompute-to-trust)." },
      ],
    },
    // FIG. 4 — no-laundering floor + runtime monitor + duality preservation
    {
      n: 4,
      draw: [
        { op: "text", x: 5, y: 4, w: 90, align: "center", size: 9, bold: true,
          text: "No-laundering floor + runtime assertion + duality preserved under context" },
        { op: "rect", x: 26, y: 13, w: 40, h: 12, bold: true, size: 7.5,
          text: "FLOORED RECEIPT\n(w_h , \u03b5_hard)" },
        { op: "rect", x: 74, y: 13, w: 42, h: 12, size: 7.5,
          text: "+ ANY NUMBER OF\nPASSING RECEIPTS (r=1)" },
        { op: "arrow", x1: 26, y1: 25, x2: 42, y2: 33 },
        { op: "arrow", x1: 74, y1: 25, x2: 58, y2: 33 },
        { op: "rect", x: 50, y: 33, w: 84, h: 12, round: true, bold: true, size: 7.5,
          text: "COMPOSITE SCORE  \u2264  exp( w_h \u00b7 ln \u03b5_hard / \u03a3W )   ( < 1 when \u03b5_hard < 1 )" },
        { op: "arrow", x1: 50, y1: 45, x2: 50, y2: 51 },
        { op: "rect", x: 50, y: 51, w: 78, h: 10, size: 7.5,
          text: "RUNTIME MONITOR asserts the floor after each composition \u2192 violation = security event" },
        { op: "line", x1: 6, y1: 66, x2: 94, y2: 66, dash: true },
        { op: "text", x: 5, y: 69, w: 90, align: "center", size: 8, bold: true,
          text: "Duality preserved under a passing context (w1 < w2):" },
        { op: "rect", x: 28, y: 76, w: 40, h: 10, size: 7,
          text: "fail w2 (heavier)\n\u2192 STRICTLY LOWER score" },
        { op: "rect", x: 72, y: 76, w: 40, h: 10, size: 7,
          text: "fail w1 (lighter)\n\u2192 higher score" },
        { op: "text", x: 6, y: 90, w: 88, align: "center", size: 7, ital: true,
          text: "Composite proves aggregation integrity, not correctness; unkeyed leaves \u2192 tamper-evident, not tamper-proof." },
      ],
    },
    // FIG. 5 — strengthening embodiments: (a) keyed/signed; (b) distributed multi-party; (c) streaming + retraction
    {
      n: 5,
      draw: [
        { op: "text", x: 5, y: 4, w: 90, align: "center", size: 9, bold: true,
          text: "Strengthening embodiments \u2014 keyed/signed, distributed, and streaming composition" },
        // (a) keyed / signed variant
        { op: "text", x: 5, y: 11, w: 90, size: 8, bold: true,
          text: "(a) KEYED / SIGNED VARIANT \u2014 tamper-proof under key secrecy" },
        { op: "rect", x: 10, y: 17, w: 40, h: 9, size: 7, text: "LEAF = HMAC-SHA256_k(receipt)" },
        { op: "rect", x: 54, y: 17, w: 38, h: 9, size: 7, text: "ROOT digitally signed" },
        { op: "text", x: 6, y: 27, w: 88, align: "center", size: 7, ital: true,
          text: "Detects alteration of a stored receipt, weight, or root without trusting the store." },
        // (b) distributed multi-party
        { op: "line", x1: 6, y1: 32, x2: 94, y2: 32, dash: true },
        { op: "text", x: 5, y: 34, w: 90, size: 8, bold: true,
          text: "(b) DISTRIBUTED MULTI-PARTY \u2014 \u2295 associative + commutative" },
        { op: "rect", x: 10, y: 40, w: 34, h: 9, size: 7, text: "PARTY A subset \u2192 (S,W)_A" },
        { op: "rect", x: 56, y: 40, w: 34, h: 9, size: 7, text: "PARTY B subset \u2192 (S,W)_B" },
        { op: "arrow", x1: 27, y1: 49, x2: 44, y2: 54 },
        { op: "arrow", x1: 73, y1: 49, x2: 56, y2: 54 },
        { op: "rect", x: 25, y: 54, w: 50, h: 9, round: true, bold: true, size: 7,
          text: "(S,W)_A \u2295 (S,W)_B  (any order) = single-party ROOT" },
        // (c) streaming + retraction
        { op: "line", x1: 6, y1: 60, x2: 94, y2: 60, dash: true },
        { op: "text", x: 5, y: 62, w: 90, size: 8, bold: true,
          text: "(c) STREAMING + RETRACTION \u2014 subtract recorded contribution (state closed under +/\u2212)" },
        { op: "rect", x: 8, y: 68, w: 40, h: 10, size: 7, text: "arrive \u2192 (S,W) += (w\u00b7ln r, w)" },
        { op: "arrow", x1: 48, y1: 73, x2: 56, y2: 73 },
        { op: "rect", x: 56, y: 68, w: 38, h: 10, size: 7, text: "revoke \u2192 (S,W) \u2212= recorded" },
        { op: "text", x: 6, y: 82, w: 88, align: "center", size: 7, ital: true,
          text: "Retraction subtracts the recorded contribution; no full recomputation. Composite proves integrity, not correctness." },
      ],
    },
  ],
};

/**
 * Drawing spec — Patent 11: Verifiable Compliance Bundle.
 * Figures match applications/11-compliance-bundle.md "Brief Description" + PART B (5 sheets).
 * Coordinates are normalized 0..100 (x across the sheet, y down). See
 * patent-filing/drawings/README.md for the schema.
 */
export default {
  slug: "11-compliance-bundle",
  title:
    "VERIFIABLE COMPLIANCE BUNDLE BINDING A FIXED SIX-ARTIFACT LEAF SCHEMA OF AN AI VERIFICATION RUN UNDER A DOMAIN-SEPARATED COMMITMENT WITH SELECTIVE DISCLOSURE OF NON-PRIVILEGED LEAVES AND A PER-RUN TRANSPARENCY CHAIN",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-11",
  figures: [
    // FIG. 1 — system block diagram
    {
      n: 1,
      nodes: [
        { id: "engine", x: 50, y: 9, w: 86, h: 12, shape: "roundrect", bold: true,
          text: "VERIFICATION ENGINE\nperforms a verification run; produces six machine-readable compliance artifacts (each a hash or absent-sentinel, never raw privileged content)" },
        { id: "builder", x: 50, y: 33, w: 86, h: 18,
          text: "BUNDLE BUILDER\nleaves → per-run root (merkleRoot, promote-odd)\nprevRoot → chainedHead\ninclusion proofs for {confidence-cert, regulatory-map}" },
        { id: "ledger", x: 50, y: 58, w: 86, h: 14, shape: "cylinder",
          text: "SINGLE-WRITER LEDGER\nper run: bundleRoot · bundlePrevRoot · bundleChainedHead\n(serialized, linear, append-only)" },
        { id: "verifier", x: 50, y: 85, w: 86, h: 18,
          text: "THIRD-PARTY VERIFIER (regulator / opposing counsel; in-browser, trust-no-server)\nrecompute leafHash(label, value) → fold up siblings → compare to published root; re-fold chain" },
      ],
      edges: [
        { from: "engine", to: "builder", label: "six artifacts" },
        { from: "builder", to: "ledger" },
        { from: "ledger", to: "verifier", label: "published root + proofs" },
      ],
    },
    // FIG. 2 — fixed six-leaf schema + domain-separated folding into per-run root
    {
      n: 2,
      draw: [
        { op: "text", x: 1, y: 0, w: 98, size: 8, align: "center",
          text: "leafHash(label, value) = SHA-256(LEAF_PREFIX ‖ label ‖ \"\\0\" ‖ value)        nodeHash(left, right) = SHA-256(NODE_PREFIX ‖ left ‖ right)" },
        // leaf boxes (canonical order)
        { op: "rect", x: 1, y: 10, w: 15, h: 13, size: 7.5, text: "input\nh1" },
        { op: "rect", x: 17, y: 10, w: 15, h: 13, size: 7.5, text: "output\nh2" },
        { op: "rect", x: 33, y: 10, w: 15, h: 13, size: 7.5, text: "grounding\nh3" },
        { op: "rect", x: 49, y: 10, w: 15, h: 13, size: 7.5, text: "lcra-head\nh4" },
        { op: "rect", x: 65, y: 10, w: 15, h: 13, size: 7.5, bold: true, text: "confidence-cert\nh5 ★" },
        { op: "rect", x: 81, y: 10, w: 15, h: 13, size: 7.5, bold: true, text: "regulatory-map\nh6 ★" },
        // level 1 nodes a,b,c
        { op: "rect", x: 5.5, y: 38, w: 22, h: 11, size: 7.5, text: "a =\nnodeHash(h1,h2)" },
        { op: "rect", x: 37.5, y: 38, w: 22, h: 11, size: 7.5, text: "b =\nnodeHash(h3,h4)" },
        { op: "rect", x: 69.5, y: 38, w: 22, h: 11, size: 7.5, text: "c =\nnodeHash(h5,h6)" },
        // level 2 node d
        { op: "rect", x: 21.5, y: 60, w: 22, h: 11, size: 7.5, text: "d =\nnodeHash(a,b)" },
        // root
        { op: "rect", x: 43.5, y: 80, w: 26, h: 11, size: 8, bold: true, text: "per-run root =\nnodeHash(d,c)" },
        // leaf -> level 1
        { op: "line", x1: 8.5, y1: 23, x2: 16.5, y2: 38 },
        { op: "line", x1: 24.5, y1: 23, x2: 16.5, y2: 38 },
        { op: "line", x1: 40.5, y1: 23, x2: 48.5, y2: 38 },
        { op: "line", x1: 56.5, y1: 23, x2: 48.5, y2: 38 },
        { op: "line", x1: 72.5, y1: 23, x2: 80.5, y2: 38 },
        { op: "line", x1: 88.5, y1: 23, x2: 80.5, y2: 38 },
        // level 1 -> level 2 / root
        { op: "line", x1: 16.5, y1: 49, x2: 32.5, y2: 60 },
        { op: "line", x1: 48.5, y1: 49, x2: 32.5, y2: 60 },
        { op: "line", x1: 32.5, y1: 71, x2: 56.5, y2: 80 },
        // c promoted directly to root
        { op: "line", x1: 80.5, y1: 49, x2: 56.5, y2: 80 },
        { op: "text", x: 60, y: 62, w: 38, size: 7.5, ital: true,
          text: "c promoted unchanged (odd node at level 2)" },
        { op: "text", x: 1, y: 93, w: 98, size: 7.5, align: "center", ital: true,
          text: "Canonical leaf order [input, output, grounding, lcra-head, confidence-cert, regulatory-map]. ★ = disclosable leaf {confidence-cert, regulatory-map}; distinct LEAF_PREFIX / NODE_PREFIX make a leaf preimage uncollidable with a node preimage." },
      ],
    },
    // FIG. 3 — selective-disclosure verification flowchart
    {
      n: 3,
      nodes: [
        { id: "s1", x: 50, y: 9, w: 70, h: 10, shape: "roundrect",
          text: "Receive disclosure tuple (label, value, leafHash, proof)" },
        { id: "s2", x: 50, y: 27, w: 78, h: 12,
          text: "Recompute leafHash(label, value) = SHA-256(LEAF_PREFIX ‖ label ‖ \"\\0\" ‖ value)" },
        { id: "s3", x: 50, y: 47, w: 80, h: 13,
          text: "Fold up: acc ← leafHash; for each step, acc ← nodeHash(step.hash, acc) if position=left, else nodeHash(acc, step.hash)" },
        { id: "d", x: 50, y: 68, w: 42, h: 16, shape: "diamond", size: 8.5,
          text: "acc == published root ?" },
        { id: "ok", x: 24, y: 90, w: 34, h: 9, text: "ACCEPT disclosed leaf" },
        { id: "no", x: 76, y: 90, w: 36, h: 9, text: "REJECT (tampered value\nor wrong run)" },
      ],
      edges: [
        { from: "s1", to: "s2" },
        { from: "s2", to: "s3" },
        { from: "s3", to: "d" },
        { from: "d", to: "ok", label: "YES" },
        { from: "d", to: "no", label: "NO" },
      ],
      draw: [
        { op: "text", x: 2, y: 97, w: 96, size: 7.5, align: "center", ital: true,
          text: "Privileged leaves (input, output, grounding, lcra-head) are never revealed; they appear, if at all, only as opaque sibling hashes in the proof path." },
      ],
    },
    // FIG. 4 — promote-odd folding vs duplication
    {
      n: 4,
      draw: [
        { op: "text", x: 1, y: 1, w: 98, size: 9, align: "center", bold: true,
          text: "Promote-odd folding of an odd number of nodes at a tree level" },
        { op: "line", x1: 50, y1: 13, x2: 50, y2: 76, dash: true },
        // -------- left: promote-odd (used) --------
        { op: "text", x: 2, y: 14, w: 46, size: 8.5, align: "center", bold: true,
          text: "Promote-odd (used)" },
        { op: "rect", x: 4, y: 23, w: 11, h: 9, text: "a" },
        { op: "rect", x: 18, y: 23, w: 11, h: 9, text: "b" },
        { op: "rect", x: 32, y: 23, w: 11, h: 9, text: "c" },
        { op: "rect", x: 4, y: 47, w: 22, h: 10, size: 7.5, text: "nodeHash(a,b)" },
        { op: "rect", x: 33, y: 47, w: 11, h: 10, text: "c" },
        { op: "arrow", x1: 9.5, y1: 32, x2: 12, y2: 47 },
        { op: "arrow", x1: 23.5, y1: 32, x2: 13, y2: 47 },
        { op: "arrow", x1: 37.5, y1: 32, x2: 38.5, y2: 47 },
        { op: "text", x: 26, y: 38, w: 22, size: 7.5, ital: true, text: "promoted unchanged" },
        { op: "text", x: 2, y: 62, w: 46, size: 8, align: "center",
          text: "Lone node c is promoted unchanged → level becomes [nodeHash(a,b), c]." },
        // -------- right: duplication (avoided) --------
        { op: "text", x: 52, y: 14, w: 46, size: 8.5, align: "center", bold: true,
          text: "Duplication (avoided)" },
        { op: "rect", x: 54, y: 23, w: 8, h: 9, text: "a" },
        { op: "rect", x: 64, y: 23, w: 8, h: 9, text: "b" },
        { op: "rect", x: 74, y: 23, w: 8, h: 9, text: "c" },
        { op: "rect", x: 84, y: 23, w: 8, h: 9, size: 8, text: "c\ndup" },
        { op: "rect", x: 54, y: 47, w: 18, h: 10, size: 7.5, text: "nodeHash(a,b)" },
        { op: "rect", x: 74, y: 47, w: 18, h: 10, size: 7.5, text: "nodeHash(c,c)" },
        { op: "arrow", x1: 58, y1: 32, x2: 61, y2: 47 },
        { op: "arrow", x1: 68, y1: 32, x2: 65, y2: 47 },
        { op: "arrow", x1: 78, y1: 32, x2: 81, y2: 47 },
        { op: "arrow", x1: 88, y1: 32, x2: 85, y2: 47 },
        { op: "text", x: 52, y: 62, w: 46, size: 8, align: "center",
          text: "Duplicating c to complete a pair creates duplicate-leaf ambiguity." },
        { op: "text", x: 2, y: 82, w: 96, size: 8, align: "center", ital: true,
          text: "Promotion, not duplication, prevents the duplicate-leaf ambiguity that arises when an odd node is duplicated to complete a pair." },
      ],
    },
    // FIG. 5 — per-run transparency chain + tamper detection
    {
      n: 5,
      nodes: [
        { id: "r0", x: 18, y: 30, w: 30, h: 34, size: 7.5,
          text: "run N−1\nroot = R(N−1)\nprevRoot = R(N−2)\nchainedHead =\nSHA-256(CHAIN_PREFIX\n‖ R(N−2) ‖ R(N−1))" },
        { id: "r1", x: 50, y: 30, w: 30, h: 34, size: 7.5,
          text: "run N\nroot = R(N)\nprevRoot = R(N−1)\nchainedHead =\nSHA-256(CHAIN_PREFIX\n‖ R(N−1) ‖ R(N))" },
        { id: "r2", x: 82, y: 30, w: 30, h: 34, size: 7.5,
          text: "run N+1\nroot = R(N+1)\nprevRoot = R(N)\nchainedHead =\nSHA-256(CHAIN_PREFIX\n‖ R(N) ‖ R(N+1))" },
      ],
      edges: [
        { from: "r0", to: "r1", label: "R(N−1)" },
        { from: "r1", to: "r2", label: "R(N)" },
      ],
      draw: [
        { op: "text", x: 2, y: 55, w: 96, size: 8, align: "center", ital: true,
          text: "Genesis run uses prevRoot = \"GENESIS\": chainedHead = SHA-256(CHAIN_PREFIX ‖ \"GENESIS\" ‖ root)." },
        { op: "rect", x: 6, y: 64, w: 88, h: 30, size: 8, text: "" },
        { op: "text", x: 8, y: 66, w: 84, size: 8.5, bold: true,
          text: "Tamper detection (single-writer, tamper-evident):" },
        { op: "text", x: 8, y: 72, w: 84, size: 8,
          text: "• Edit any leaf value → run root changes → its chainedHead changes." },
        { op: "text", x: 8, y: 77, w: 84, size: 8,
          text: "• Delete / insert / reorder a run → the following run's prevRoot changes → its chainedHead changes." },
        { op: "text", x: 8, y: 82, w: 84, size: 8,
          text: "• Front-move: a non-genesis chainedHead computed over a non-null prevRoot will not reproduce under the \"GENESIS\" sentinel." },
        { op: "text", x: 8, y: 88, w: 84, size: 8, ital: true,
          text: "Either way a downstream chainedHead no longer reproduces when the chain is re-folded from the stored roots." },
      ],
    },
  ],
};

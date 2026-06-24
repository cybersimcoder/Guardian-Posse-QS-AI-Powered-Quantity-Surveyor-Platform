/**
 * Drawing spec — Patent 12: Per-run assurance-case graph with a per-node
 * proved/attested/self-asserted grounding ladder folded under domain-separated
 * digests into a case root bound to a compliance-bundle root.
 * Figures match applications/12-arcos-assurance-case.md "Brief Description" +
 * PART B (5 sheets). Coordinates are normalized 0..100 (x across, y down).
 * See patent-filing/drawings/README.md for the schema.
 */
export default {
  slug: "12-arcos-assurance-case",
  title:
    "PER-RUN ASSURANCE-CASE GRAPH WITH A PER-NODE PROVED/ATTESTED/SELF-ASSERTED GROUNDING LADDER FOLDED UNDER DOMAIN-SEPARATED DIGESTS INTO A CASE ROOT CRYPTOGRAPHICALLY BOUND TO A COMPLIANCE-BUNDLE ROOT",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-12",
  figures: [
    // FIG. 1 — system block diagram
    {
      n: 1,
      nodes: [
        { id: "run", x: 50, y: 8, w: 52, h: 10, shape: "roundrect", bold: true,
          text: "COMPUTATIONAL RUN (runId)\nemits evidence artifacts" },
        { id: "art", x: 25, y: 28, w: 36, h: 16,
          text: "EVIDENCE ARTIFACTS\ncitation-integrity chain,\nconfidence certificate,\nregulatory-evidence map" },
        { id: "bun", x: 75, y: 28, w: 40, h: 16,
          text: "COMPLIANCE BUNDLE (#11)\nbundleRoot · prevRoot ·\nchainedHead · labeled leaves\n(lcra-head, confidence-cert,\nregulatory-map)" },
        { id: "bld", x: 50, y: 53, w: 56, h: 15,
          text: "ASSURANCE-CASE BUILDER\nconsumes run source record + bundle;\ntyped nodes → node digests →\nseeded fold → caseRoot" },
        { id: "case", x: 50, y: 74, w: 46, h: 10,
          text: "PUBLISHED CASE\ntyped nodes + caseRoot" },
        { id: "ver", x: 50, y: 92, w: 60, h: 10, shape: "roundrect",
          text: "CLIENT VERIFIER (web browser)\nre-derives caseRoot — no trust in server" },
      ],
      edges: [
        { from: "run", to: "art" },
        { from: "run", to: "bun" },
        { from: "art", to: "bld" },
        { from: "bun", to: "bld" },
        { from: "bld", to: "case" },
        { from: "case", to: "ver" },
        { from: "bun", to: "ver", dash: true, label: "bundleRoot seed", points: [[97, 28], [97, 92]] },
      ],
    },
    // FIG. 2 — typed claim-argument-evidence graph (GSN/SACM-aligned)
    {
      n: 2,
      nodes: [
        { id: "G0", x: 50, y: 10, w: 34, h: 11, bold: true,
          text: "G0 GOAL\nrun is trustworthy\nwithin stated scope" },
        { id: "C0", x: 15, y: 10, w: 24, h: 12, shape: "roundrect", size: 8.5,
          text: "C0 CONTEXT\njurisdiction,\nengine, model" },
        { id: "A0", x: 15, y: 29, w: 26, h: 15, shape: "roundrect", size: 8.5,
          text: "A0 ASSUMPTION\nSHA-256 collision-\nresistant; HMAC\nsecure PRF" },
        { id: "J0", x: 85, y: 11, w: 24, h: 13, shape: "roundrect", size: 8.5,
          text: "J0 JUSTIFICATION\nGSN/SACM notation\nalignment only" },
        { id: "S0", x: 50, y: 31, w: 38, h: 11, shape: "diamond", size: 8.5,
          text: "S0 STRATEGY\nargue over four\nassurance pillars" },
        { id: "G1", x: 17, y: 56, w: 19, h: 15, size: 8.5, text: "G1 GOAL\ncitation\nintegrity" },
        { id: "G2", x: 39, y: 56, w: 19, h: 15, size: 8.5, text: "G2 GOAL\nconfidence\nsoundness" },
        { id: "G3", x: 61, y: 56, w: 19, h: 15, size: 8.5, text: "G3 GOAL\nevidence\nbinding" },
        { id: "G4", x: 83, y: 56, w: 19, h: 15, size: 8.5, text: "G4 GOAL\nregulatory\nmapping" },
        { id: "Sn1", x: 17, y: 81, w: 19, h: 15, size: 8, text: "Sn1\nSOLUTION\nlcra-head" },
        { id: "Sn2", x: 39, y: 81, w: 19, h: 15, size: 8, text: "Sn2\nSOLUTION\nconfidence-\ncert" },
        { id: "Sn3", x: 61, y: 81, w: 19, h: 15, size: 8, text: "Sn3\nSOLUTION\nbundleRoot /\nchainedHead" },
        { id: "Sn4", x: 83, y: 81, w: 19, h: 15, size: 8, text: "Sn4\nSOLUTION\nregulatory-\nmap" },
      ],
      edges: [
        { from: "G0", to: "C0", dash: true, label: "inContextOf" },
        { from: "G0", to: "A0", dash: true },
        { from: "G0", to: "J0", dash: true },
        { from: "G0", to: "S0", label: "supportedBy" },
        { from: "S0", to: "G1" },
        { from: "S0", to: "G2" },
        { from: "S0", to: "G3" },
        { from: "S0", to: "G4" },
        { from: "G1", to: "Sn1" },
        { from: "G2", to: "Sn2" },
        { from: "G3", to: "Sn3" },
        { from: "G4", to: "Sn4" },
      ],
      draw: [
        { op: "text", x: 6, y: 97, w: 88, size: 8, ital: true, align: "center",
          text: "Solid arrows: supportedBy. Dashed arrows: inContextOf. GSN-/SACM-aligned notation only — not a conformance certification." },
      ],
    },
    // FIG. 3 — the three-rung grounding ladder (table/column view)
    {
      n: 3,
      draw: [
        { op: "rect", x: 6, y: 9, w: 18, h: 8, bold: true, size: 9, text: "RUNG" },
        { op: "rect", x: 24, y: 9, w: 22, h: 8, bold: true, size: 9, text: "NODES" },
        { op: "rect", x: 46, y: 9, w: 48, h: 8, bold: true, size: 9, text: "BASIS" },

        { op: "rect", x: 6, y: 17, w: 18, h: 22, bold: true, size: 9, text: "proved" },
        { op: "rect", x: 24, y: 17, w: 22, h: 22, size: 9, text: "G1, Sn1,\nG2, Sn2,\nG3, Sn3" },
        { op: "rect", x: 46, y: 17, w: 48, h: 22, size: 9,
          text: "named sorry-free Isabelle/HOL theorems — citation-chain integrity (#07), calibration monotonicity / boundedness (#08), domain-agnostic certification (#09), bundle binding (#11); each commits to a leaf or root value" },

        { op: "rect", x: 6, y: 39, w: 18, h: 18, bold: true, size: 9, text: "attested" },
        { op: "rect", x: 24, y: 39, w: 22, h: 18, size: 9, text: "S0, Sn4" },
        { op: "rect", x: 46, y: 39, w: 48, h: 18, size: 9,
          text: "a cryptographic artifact the run actually produced — S0 ↔ bundleRoot; Sn4 ↔ regulatory-map hash" },

        { op: "rect", x: 6, y: 57, w: 18, h: 26, bold: true, size: 8.5, text: "self-\nasserted" },
        { op: "rect", x: 24, y: 57, w: 22, h: 26, size: 9, text: "G0, C0,\nA0, J0, G4" },
        { op: "rect", x: 46, y: 57, w: 48, h: 26, size: 9,
          text: "authored process claims with no machine evidence — top argument, context, assumption, justification; G4 regulatory-framework adequacy authored, not certified" },

        { op: "text", x: 6, y: 86, w: 88, size: 8, ital: true, align: "center",
          text: "Each node carries exactly one rung; a self-asserted node is not evidence and is never presented as proved or attested. Calibrated confidence is attached only to the confidence claim (G2) and its solution (Sn2)." },
      ],
    },
    // FIG. 4 — the domain-separated fold
    {
      n: 4,
      nodes: [
        { id: "B", x: 62, y: 7, w: 64, h: 9, shape: "roundrect", bold: true, size: 8.5,
          text: "boundBundleRoot  B  (Merkle root of #11 compliance bundle)" },
        { id: "seed", x: 62, y: 20, w: 64, h: 9, size: 8.5,
          text: "seed = acc₀ = SHA-256( SEED_PREFIX ‖ B )" },
        { id: "acc1", x: 62, y: 35, w: 64, h: 10, size: 8.5,
          text: "acc₁ = SHA-256( FOLD_PREFIX ‖ acc₀ ‖ nodeDigest(G0) )" },
        { id: "acc2", x: 62, y: 51, w: 64, h: 10, size: 8.5,
          text: "acc₂ = SHA-256( FOLD_PREFIX ‖ acc₁ ‖ nodeDigest(C0) )" },
        { id: "accn", x: 62, y: 80, w: 64, h: 10, size: 8.5,
          text: "accₙ = SHA-256( FOLD_PREFIX ‖ accₙ₋₁ ‖ nodeDigest(Sn4) )" },
        { id: "root", x: 62, y: 94, w: 48, h: 8, bold: true, size: 9,
          text: "caseRoot = accₙ" },
        { id: "nd", x: 14, y: 53, w: 22, h: 30, size: 8,
          text: "nodeDigest_i =\nSHA-256(\nNODE_PREFIX ‖\nnodePreimage\n(node_i) )\n\ncanonical node\norder" },
      ],
      edges: [
        { from: "B", to: "seed" },
        { from: "seed", to: "acc1" },
        { from: "acc1", to: "acc2" },
        { from: "acc2", to: "accn" },
        { from: "accn", to: "root" },
        { from: "nd", to: "acc1", dash: true },
        { from: "nd", to: "acc2", dash: true },
        { from: "nd", to: "accn", dash: true },
      ],
      draw: [
        { op: "text", x: 30, y: 64, w: 64, size: 8, ital: true, align: "center",
          text: "⋮  absorb remaining node digests (A0, J0, S0, G1, Sn1, G2, Sn2, G3, Sn3, G4) in canonical order" },
        { op: "text", x: 4, y: 90, w: 30, size: 7.5, ital: true, align: "left",
          text: "seed binds the case to the bundle; edit a node → digest changes; swap bundle → seed changes; either changes caseRoot." },
      ],
    },
    // FIG. 5 — client re-verification flowchart with tamper toggle
    {
      n: 5,
      nodes: [
        { id: "start", x: 40, y: 8, w: 52, h: 10, shape: "roundrect", size: 8.5,
          text: "Receive published case (nodes + caseRoot)\nand boundBundleRoot" },
        { id: "tamper", x: 86, y: 9, w: 28, h: 14, shape: "roundrect", dash: true, size: 8,
          text: "TAMPER TOGGLE\nedit any node OR\nswap bundleRoot" },
        { id: "s1", x: 40, y: 23, w: 62, h: 11, size: 8.5,
          text: "Recompute nodeDigest = SHA-256( NODE_PREFIX ‖ nodePreimage(node) ) for each node" },
        { id: "d1", x: 40, y: 41, w: 48, h: 14, shape: "diamond", size: 8.5,
          text: "every nodeDigest == stored digest ?" },
        { id: "s2", x: 40, y: 58, w: 58, h: 9, size: 8.5,
          text: "Re-seed: seed = SHA-256( SEED_PREFIX ‖ boundBundleRoot )" },
        { id: "s3", x: 40, y: 70, w: 62, h: 10, size: 8.5,
          text: "Re-fold node digests in canonical order → recomputed caseRoot" },
        { id: "d2", x: 40, y: 85, w: 50, h: 14, shape: "diamond", size: 8.5,
          text: "recomputed caseRoot == published caseRoot ?" },
        { id: "rej", x: 85, y: 46, w: 24, h: 11, size: 9, text: "REJECT case" },
        { id: "acc", x: 20, y: 95, w: 32, h: 8, size: 9, text: "ACCEPT case (verified)" },
      ],
      edges: [
        { from: "start", to: "s1" },
        { from: "s1", to: "d1" },
        { from: "d1", to: "s2", label: "YES" },
        { from: "d1", to: "rej", label: "NO", points: [[85, 41]] },
        { from: "s2", to: "s3" },
        { from: "s3", to: "d2" },
        { from: "d2", to: "acc", label: "YES" },
        { from: "d2", to: "rej", label: "NO", points: [[85, 85]] },
        { from: "tamper", to: "s1", dash: true, label: "perturb" },
      ],
      draw: [
        { op: "text", x: 60, y: 90, w: 38, size: 7.5, ital: true, align: "left",
          text: "A node edit changes its digest; a bundle swap changes the seed — either diverges caseRoot → REJECT." },
      ],
    },
  ],
};

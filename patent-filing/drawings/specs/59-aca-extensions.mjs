/**
 * Drawing spec — GP-NP-59 FAM-ACA: Attestation Composition Algebra Extensions
 * 6 sheets | 37 CFR 1.84 compliant line art
 * Coordinates: normalized 0..100 (x=across, y=down). See gen-patent-drawings.mjs.
 */
export default {
  slug: "59-aca-extensions",
  shortTitle: "FAM-ACA \u2014 Attestation Composition Algebra Extensions  \u00b7  GP-NP-59",
  title:
    "ATTESTATION COMPOSITION ALGEBRA EXTENSIONS: TEMPORAL DECAY, CROSS-DOMAIN NORMALIZATION, " +
    "DEPENDENCY-PROPAGATED FLOORS, FORWARD-INTEGRITY REVOCATION, SELECTIVE PARTIAL ACCUMULATOR " +
    "PROOF, MUTUAL JOINT ATTESTATION, POLICY-INDEXED SUB-COMPOSITES, RECEIPT CHAIN COMPRESSION, " +
    "AND REGULATORY MAPPING SUB-COMPOSITES FOR OFFLINE-RE-DERIVABLE TRUST SCORES",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-59",

  figures: [
    // ── FIG. 1: System Overview ───────────────────────────────────────────────
    {
      n: 1,
      caption:
        "FIG. 1 \u2014 FAM-ACA System Architecture: nine extension modules over the GP-NP-28 Composition Core feeding the ACASD-CR Sovereignty Declaration terminal receipt",
      nodes: [
        // Central GP-NP-28 core
        { id: "core", x: 50, y: 45, w: 30, h: 10, bold: true,
          text: "GP-NP-28 Composition Core\n\u2295 operator \u00b7 Merkle carrier\nno-laundering floor" },

        // Left column extensions
        { id: "td",  x: 12, y: 12, w: 22, h: 8, text: "System 1: Temporal Decay\nACATD-CR (GP-#1693)" },
        { id: "xn",  x: 12, y: 23, w: 22, h: 8, text: "System 2: Cross-Domain Norm.\nACAXN-CR (GP-#1694)" },
        { id: "dg",  x: 12, y: 34, w: 22, h: 8, text: "System 3: DAG Dependency\nACADG-CR (GP-#1695)" },
        { id: "fi",  x: 12, y: 45, w: 22, h: 8, text: "System 4: Forward-Integrity\nACAFI-CR (GP-#1696)" },
        { id: "sp",  x: 12, y: 56, w: 22, h: 8, text: "System 5: Selective Partial\nACAsp-CR (GP-#1697)" },

        // Right column extensions
        { id: "mj",  x: 88, y: 12, w: 22, h: 8, text: "System 6: Mutual Joint\nACAMJ-CR (GP-#1698)" },
        { id: "px",  x: 88, y: 23, w: 22, h: 8, text: "System 7: Policy-Indexed\nACAPX-CR (GP-#1699)" },
        { id: "cc",  x: 88, y: 34, w: 22, h: 8, text: "System 8: Chain Compress.\nACACCC-CR (GP-#1700)" },
        { id: "rm",  x: 88, y: 45, w: 22, h: 8, text: "System 9: Reg. Mapping\nACARM-CR (GP-#1701)" },

        // Terminal sovereignty declaration
        { id: "sd",  x: 50, y: 66, w: 32, h: 10, bold: true,
          text: "ACASD-CR (GP-#1702)\nSovereignty Declaration\nSHA-256(all 9 receipts)" },

        // Offline verifier
        { id: "ov",  x: 50, y: 82, w: 28, h: 8,
          text: "Independent Verifier\n(offline re-derivable)" },
      ],
      edges: [
        // Left column -> core
        { from: "td", to: "core" },
        { from: "xn", to: "core" },
        { from: "dg", to: "core" },
        { from: "fi", to: "core" },
        { from: "sp", to: "core" },
        // Right column -> core
        { from: "mj", to: "core" },
        { from: "px", to: "core" },
        { from: "cc", to: "core" },
        { from: "rm", to: "core" },
        // core -> sd -> ov
        { from: "core", to: "sd" },
        { from: "sd",   to: "ov" },
      ],
    },

    // ── FIG. 2: Temporal Decay ────────────────────────────────────────────────
    {
      n: 2,
      caption:
        "FIG. 2 \u2014 System 1: Temporal Decay Composition (ACATD-CR): emission timestamps, decay function \u03c6(\u0394t) = exp(\u2212ln(2)/\u03c4 \u00b7 \u0394t), and effective reliability floor",
      nodes: [
        // Receipt inputs
        { id: "r1", x: 10, y: 10, w: 16, h: 12, text: "Receipt r\u2081\nt_e = T\u221230d\nr = 0.97\n\u0394t = 30 days" },
        { id: "r2", x: 30, y: 10, w: 16, h: 12, text: "Receipt r\u2082\nt_e = T\u22127d\nr = 0.85\n\u0394t = 7 days" },
        { id: "r3", x: 50, y: 10, w: 16, h: 12, text: "Receipt r\u2083\nt_e = T\u22121h\nr = 0.99\n\u0394t = 1 hour" },
        { id: "r4", x: 70, y: 10, w: 16, h: 12, text: "Receipt r\u2084\nt_e = T\nr = \u03b5_hard\n\u0394t = 0 (hard fail)" },
      ],
      edges: [],
      draw: [
        // Decay function label
        { op: "text", x: 10, y: 28, w: 80, text: "Decay Function:  \u03c6(\u0394t, \u03c4) = exp(\u2212ln(2)/\u03c4 \u00b7 \u0394t)", size: 10, bold: true },

        // Axes
        { op: "arrow", x1: 10, y1: 82, x2: 90, y2: 82 },   // x-axis
        { op: "arrow", x1: 10, y1: 82, x2: 10, y2: 35 },   // y-axis
        { op: "text",  x: 2,  y: 34, text: "1.0",          size: 9 },
        { op: "text",  x: 2,  y: 78, text: "\u03b5_hard",  size: 9 },
        { op: "text",  x: 45, y: 87, w: 30, text: "Elapsed time \u0394t \u2192", size: 9, align: "center" },
        { op: "text",  x: 2,  y: 57, text: "\u03c6(\u0394t)", size: 9 },

        // Decay curve (polyline: (x,y) normalized coords)
        { op: "polyline", pts: [[10,35],[18,42],[28,50],[40,58],[55,66],[70,73],[85,78],[90,80]] },
        { op: "text", x: 50, y: 53, text: "\u03c6(\u0394t) decay curve", size: 9 },

        // epsilon hard floor dashed line
        { op: "line", x1: 10, y1: 80, x2: 90, y2: 80, dash: true },
        { op: "text", x: 91, y: 79, text: "\u03b5_hard floor", size: 9 },

        // Effective reliability output boxes
        { op: "rect", x: 2,  y: 88, w: 20, h: 9, text: "r_eff(r\u2081) = 0.82\n(30-day decay)" },
        { op: "rect", x: 26, y: 88, w: 20, h: 9, text: "r_eff(r\u2082) = 0.77\n(7-day decay)" },
        { op: "rect", x: 50, y: 88, w: 20, h: 9, text: "r_eff(r\u2083) = 0.99\n(\u2248no decay)" },
        { op: "rect", x: 74, y: 88, w: 20, h: 9, text: "r_eff(r\u2084) = \u03b5_hard\n(hard floor)" },

        // Constraint note
        { op: "text", x: 5, y: 99, w: 90, text: "Constraint: r_eff = max(\u03b5_hard, r \u00b7 \u03c6(\u0394t)) \u2265 \u03b5_hard \u2014 no-laundering floor preserved at all ages", size: 9 },
      ],
    },

    // ── FIG. 3: Cross-Domain Normalization + DAG Contamination ───────────────
    {
      n: 3,
      caption:
        "FIG. 3 \u2014 System 2: Cross-Domain Normalization (ACAXN-CR) and System 3: DAG Dependency Contamination (ACADG-CR)",
      nodes: [],
      edges: [],
      draw: [
        // ── Left panel: Cross-Domain ────────────────────────────────────────
        { op: "text", x: 2,  y: 3, w: 46, text: "System 2: Cross-Domain Normalization", size: 10, bold: true, align: "center" },

        { op: "rect", x: 2,  y: 9,  w: 20, h: 14, text: "Domain A\n\u03b5_hard_A = 1e-4\nwA = 2.5\nr_A = \u03b5_hard_A\n(hard fail)" },
        { op: "rect", x: 26, y: 9,  w: 20, h: 14, text: "Domain B\n\u03b5_hard_B = 1e-2\nwB = 1.0\nr_B = 0.92" },

        { op: "text", x: 2, y: 25, w: 46, text: "Normalization N_i:", size: 9, bold: true },
        { op: "text", x: 2, y: 30, w: 46, text: "r\u0303 = \u03b5_hard_global ^ (ln r / ln \u03b5_hard_i)", size: 9 },
        { op: "text", x: 2, y: 35, w: 46, text: "w\u0303 = w \u00b7 (ln \u03b5_hard_i / ln \u03b5_hard_global)", size: 9 },

        { op: "rect", x: 2,  y: 41, w: 20, h: 12, text: "Normalized A\nr\u0303_A = \u03b5_hard_global\n(maps to global floor)" },
        { op: "rect", x: 26, y: 41, w: 20, h: 12, text: "Normalized B\nr\u0303_B = 0.88\n(scaled to global)" },

        { op: "arrow", x1: 12, y1: 23, x2: 12, y2: 41 },
        { op: "arrow", x1: 36, y1: 23, x2: 36, y2: 41 },

        { op: "rect", x: 8,  y: 56, w: 30, h: 10, text: "\u2295 Global Composite\nNo-laundering floor preserved" },
        { op: "arrow", x1: 12, y1: 53, x2: 18, y2: 56 },
        { op: "arrow", x1: 36, y1: 53, x2: 30, y2: 56 },

        { op: "rect", x: 2, y: 69, w: 44, h: 9, text: "ACAXN-CR Receipt: domain IDs, normalization params, canonical global floor" },

        // Vertical divider
        { op: "line", x1: 50, y1: 0, x2: 50, y2: 100, dash: true },

        // ── Right panel: DAG Contamination ─────────────────────────────────
        { op: "text", x: 52, y: 3, w: 46, text: "System 3: DAG Dependency Contamination", size: 10, bold: true, align: "center" },

        { op: "rect", x: 52, y: 9,  w: 20, h: 13, text: "Receipt A\nr_A = \u03b5_hard\n(HARD FAIL)\nCodebook check" },
        { op: "rect", x: 77, y: 9,  w: 20, h: 13, text: "Receipt B\nr_B = 0.97\n(PASS)\nSchema check" },

        { op: "rect", x: 52, y: 30, w: 20, h: 13, text: "Receipt C\nr_C(nom)=0.94\ndepends on A\n\u2192 contaminated" },
        { op: "rect", x: 77, y: 30, w: 20, h: 13, text: "Receipt D\nr_D(nom)=0.99\ndepends on A,B\n\u2192 contaminated" },

        { op: "arrow", x1: 62, y1: 22, x2: 62, y2: 30, label: "dep" },
        { op: "arrow", x1: 62, y1: 22, x2: 87, y2: 30, label: "dep" },
        { op: "arrow", x1: 87, y1: 22, x2: 87, y2: 30, label: "dep" },

        { op: "rect", x: 64, y: 50, w: 20, h: 13, text: "Receipt E\nr_E(nom)=0.91\ndepends on C,D\n\u2192 contaminated" },
        { op: "arrow", x1: 62, y1: 43, x2: 70, y2: 50 },
        { op: "arrow", x1: 87, y1: 43, x2: 78, y2: 50 },

        { op: "text", x: 52, y: 67, w: 46, text: "Contamination rule:", size: 9, bold: true },
        { op: "text", x: 52, y: 72, w: 46, text: "r_contaminated = min(r_nominal, \u03b5_hard^(w_A/W_sub))", size: 9 },
        { op: "text", x: 52, y: 77, w: 46, text: "A hard-fails \u2192 C, D, E all bounded by floor", size: 9 },

        { op: "rect", x: 52, y: 84, w: 44, h: 9, text: "ACADG-CR: DAG adjacency + contamination paths + contaminated reliabilities" },
      ],
    },

    // ── FIG. 4: Forward-Integrity + Selective Partial ─────────────────────────
    {
      n: 4,
      caption:
        "FIG. 4 \u2014 System 4: Forward-Integrity with Revocation (ACAFI-CR) and System 5: Selective Partial Accumulator Proof (ACASP-CR)",
      nodes: [],
      edges: [],
      draw: [
        // ── Left panel: Forward Integrity ──────────────────────────────────
        { op: "text", x: 2, y: 3, w: 46, text: "System 4: Forward-Integrity with Revocation", size: 10, bold: true, align: "center" },

        { op: "rect", x: 2,  y: 9, w: 13, h: 14, text: "Root R\u2080\nt\u2080=Jan 1\nprev=0x00\nr\u2081,r\u2082,r\u2083" },
        { op: "rect", x: 18, y: 9, w: 13, h: 14, text: "Root R\u2081\nt\u2081=Feb 1\nprev=H(R\u2080)\nr\u2084,r\u2085,r\u2083" },
        { op: "rect", x: 34, y: 9, w: 13, h: 14, text: "Root R\u2082\nt\u2082=Mar 1\nprev=H(R\u2081)\nr\u2084,r\u2085,r\u2086" },

        { op: "arrow", x1: 15, y1: 16, x2: 18, y2: 16 },
        { op: "arrow", x1: 31, y1: 16, x2: 34, y2: 16 },

        // Revocation
        { op: "rect", x: 18, y: 28, w: 13, h: 10, text: "REVOKE r\u2083\nt_rev=Feb 15\n(compromised key)" },
        { op: "arrow", x1: 24.5, y1: 23, x2: 24.5, y2: 28 },

        // Forward-integrity proof
        { op: "text", x: 3, y: 42, w: 44, text: "Forward-Integrity Proof for R\u2081:", size: 9, bold: true },
        { op: "rect", x: 2, y: 46, w: 45, h: 22, text:
            "(a) Root record R\u2081 including r\u2083 as leaf\n" +
            "(b) Merkle inclusion proof: r\u2083 \u2208 R\u2081\n" +
            "(c) Revocation record: t_rev=Feb 15 > t\u2081=Feb 1\n" +
            "(d) Hash chain: R\u2081 \u2192 R\u2082 intact (H(R\u2081) in R\u2082.prev)" },

        { op: "text", x: 2, y: 71, w: 44, text: "Verifier confirms: R\u2081 was valid at t\u2081 before t_rev", size: 9 },
        { op: "rect", x: 2, y: 77, w: 44, h: 9, text: "ACAFI-CR: root seq position, predecessor hash, known revocation records" },

        // Vertical divider
        { op: "line", x1: 50, y1: 0, x2: 50, y2: 100, dash: true },

        // ── Right panel: Selective Partial ─────────────────────────────────
        { op: "text", x: 52, y: 3, w: 46, text: "System 5: Selective Partial Accumulator Proof", size: 10, bold: true, align: "center" },

        // Leaf set
        { op: "rect", x: 52, y: 9,  w: 10, h: 11, text: "r\u2081\nAcc\u2081" },
        { op: "rect", x: 65, y: 9,  w: 10, h: 11, text: "r\u2082\nAcc\u2082" },
        { op: "rect", x: 78, y: 9,  w: 10, h: 11, text: "r\u2083 \ud83d\udd12\nAcc\u2083" },
        { op: "rect", x: 91, y: 9,  w: 9,  h: 11, text: "r\u2084 \ud83d\udd12\nAcc\u2084" },

        // Merkle tree level 1
        { op: "rect", x: 58, y: 27, w: 11, h: 10, text: "Node L\nH(r\u2081\u2016r\u2082)" },
        { op: "rect", x: 82, y: 27, w: 11, h: 10, text: "Node R\nH(r\u2083\u2016r\u2084)" },
        { op: "rect", x: 70, y: 44, w: 11, h: 10, text: "Root R\nH(L\u2016R)" },

        { op: "arrow", x1: 57, y1: 20,  x2: 61, y2: 27 },
        { op: "arrow", x1: 70, y1: 20,  x2: 66, y2: 27 },
        { op: "arrow", x1: 83, y1: 20,  x2: 85, y2: 27 },
        { op: "arrow", x1: 95.5, y1: 20, x2: 91, y2: 27 },
        { op: "arrow", x1: 63.5, y1: 37, x2: 72, y2: 44 },
        { op: "arrow", x1: 87.5, y1: 37, x2: 79, y2: 44 },

        // Disclosed subset label
        { op: "text", x: 52, y: 58, w: 46, text: "Disclosed subset: {r\u2081, r\u2082} only", size: 9, bold: true, align: "center" },

        // Proof package
        { op: "rect", x: 52, y: 64, w: 46, h: 22, text:
            "Partial Accumulator Proof Package (ACASP-CR):\n" +
            "(a) Acc(L_sub) = Acc\u2081 \u2295 Acc\u2082\n" +
            "(b) Sibling path: H(r\u2081), H(r\u2082) \u2192 Node L \u2192 Root R\n" +
            "    Sibling: H(Node R)  [NOT r\u2083, r\u2084]\n" +
            "Verifier confirms contribution without seeing r\u2083, r\u2084" },
      ],
    },

    // ── FIG. 5: Mutual Joint + Policy-Indexed ────────────────────────────────
    {
      n: 5,
      caption:
        "FIG. 5 \u2014 System 6: Mutual Joint Attestation with Quorum Gate (ACAMJ-CR) and System 7: Policy-Indexed Sub-Composites (ACAPX-CR)",
      nodes: [],
      edges: [],
      draw: [
        // ── Left panel: Joint Attestation ──────────────────────────────────
        { op: "text", x: 2, y: 3, w: 46, text: "System 6: Mutual Joint Attestation", size: 10, bold: true, align: "center" },

        { op: "rect", x: 2,  y: 9, w: 21, h: 14, text: "Party A (GP Pi node)\nL_A = {r\u2081,r\u2082,r\u2083}\nAcc_A = \u2295(L_A)\nC_A = exp(S_A/W_A)" },
        { op: "rect", x: 27, y: 9, w: 21, h: 14, text: "Party B (C3PAO)\nL_B = {r\u2084,r\u2085,r\u2086}\nAcc_B = \u2295(L_B)\nC_B = exp(S_B/W_B)" },

        { op: "rect", x: 2,  y: 27, w: 21, h: 10, text: "Quorum Cert A\nC_A \u2265 \u03c4_A = 0.85\nsigned by Party A" },
        { op: "rect", x: 27, y: 27, w: 21, h: 10, text: "Quorum Cert B\nC_B \u2265 \u03c4_B = 0.90\nsigned by Party B" },

        { op: "arrow", x1: 12.5, y1: 23, x2: 12.5, y2: 27 },
        { op: "arrow", x1: 37.5, y1: 23, x2: 37.5, y2: 27 },

        { op: "rect", x: 9, y: 42, w: 32, h: 11, text: "Quorum Gate\nBOTH certs valid? \u2192 form joint root\nEITHER fails? \u2192 joint root INVALID" },
        { op: "arrow", x1: 12.5, y1: 37, x2: 18, y2: 42 },
        { op: "arrow", x1: 37.5, y1: 37, x2: 32, y2: 42 },

        { op: "rect", x: 9, y: 58, w: 32, h: 13, text: "Joint Root (ACAMJ-CR)\nAcc_AB = Acc_A \u2295 Acc_B\n+ Quorum Cert A leaf\n+ Quorum Cert B leaf" },
        { op: "arrow", x1: 25, y1: 53, x2: 25, y2: 58 },

        // Vertical divider
        { op: "line", x1: 50, y1: 0, x2: 50, y2: 100, dash: true },

        // ── Right panel: Policy-Indexed ─────────────────────────────────────
        { op: "text", x: 52, y: 3, w: 46, text: "System 7: Policy-Indexed Sub-Composites", size: 10, bold: true, align: "center" },

        { op: "rect", x: 52, y: 9,  w: 10, h: 14, text: "r\u2081\nProofOb:\nCMMC-AC.1\nFedR-AC-2" },
        { op: "rect", x: 65, y: 9,  w: 10, h: 14, text: "r\u2082\nProofOb:\nCMMC-AC.1\nNERC-CIP7" },
        { op: "rect", x: 78, y: 9,  w: 10, h: 14, text: "r\u2083\nProofOb:\nFedR-AC-2\nNERC-CIP7" },
        { op: "rect", x: 91, y: 9,  w: 9,  h: 14, text: "r\u2084\nProofOb:\nCMMC-AC.1" },

        { op: "rect", x: 52, y: 28, w: 21, h: 11, text: "Policy \u03c0_CMMC\nmatches CMMC-* IDs\n\u2192 {r\u2081, r\u2082, r\u2084}" },
        { op: "rect", x: 77, y: 28, w: 21, h: 11, text: "Policy \u03c0_NERC\nmatches NERC-CIP* IDs\n\u2192 {r\u2082, r\u2083}" },

        { op: "rect", x: 52, y: 44, w: 21, h: 11, text: "Acc_CMMC = \u2295{r\u2081,r\u2082,r\u2084}\nC_CMMC \u2265 \u03c4_CMMC?" },
        { op: "rect", x: 77, y: 44, w: 21, h: 11, text: "Acc_NERC = \u2295{r\u2082,r\u2083}\nC_NERC \u2265 \u03c4_NERC?" },

        { op: "arrow", x1: 62.5, y1: 39, x2: 62.5, y2: 44 },
        { op: "arrow", x1: 87.5, y1: 39, x2: 87.5, y2: 44 },

        { op: "rect", x: 52, y: 61, w: 46, h: 14, text:
            "Nested Merkle Root (ACAPX-CR)\n" +
            "Leaves: Acc_global \u00b7 Acc_CMMC \u00b7 Acc_NERC\n" +
            "CMMC auditor receives only {r\u2081,r\u2082,r\u2084} \u2014 not r\u2083" },
        { op: "arrow", x1: 62.5, y1: 55, x2: 67, y2: 61 },
        { op: "arrow", x1: 87.5, y1: 55, x2: 83, y2: 61 },
      ],
    },

    // ── FIG. 6: Chain Compression + Regulatory Mapping ───────────────────────
    {
      n: 6,
      caption:
        "FIG. 6 \u2014 System 8: Receipt Chain Compression (ACACC-CR) and System 9: Regulatory Mapping Sub-Composites (ACARM-CR)",
      nodes: [],
      edges: [],
      draw: [
        // ── Left panel: Chain Compression ──────────────────────────────────
        { op: "text", x: 2, y: 3, w: 46, text: "System 8: Receipt Chain Compression", size: 10, bold: true, align: "center" },

        // Window of k receipts
        { op: "rect", x: 2,  y: 9, w: 9, h: 11, text: "r\u2081\nJan 1" },
        { op: "rect", x: 14, y: 9, w: 9, h: 11, text: "r\u2082\nJan 2" },
        { op: "text", x: 26, y: 13, text: "\u2026", size: 14 },
        { op: "rect", x: 30, y: 9, w: 9, h: 11, text: "r_k\nJan k" },
        { op: "rect", x: 2, y: 7.5, w: 39, h: 14, round: false },
        { op: "text", x: 2, y: 4, w: 39, text: "Window W = [r\u2081 \u2026 r_k]  (CLOSED)", size: 9, align: "center" },

        // Compress arrow
        { op: "arrow", x1: 21, y1: 22, x2: 21, y2: 29, label: "compress" },

        // Summary receipt
        { op: "rect", x: 2, y: 29, w: 46, h: 20, text:
            "Summary Receipt r_W  (ACACC-CR)\n" +
            "  Acc(W) = \u2295{r\u2081\u2026r_k}   (window composite accumulator)\n" +
            "  M_W = Merkle root over leaf hashes of {r\u2081\u2026r_k}\n" +
            "  Validity cert: no-laundering floor holds throughout W\n" +
            "  Window: [Jan 1 \u2013 Jan k], k receipts" },

        // Future composition
        { op: "arrow", x1: 21, y1: 49, x2: 21, y2: 56, label: "single leaf" },
        { op: "rect", x: 2,  y: 56, w: 22, h: 10, text: "r_{k+1}, r_{k+2} \u2026 (new)\n+ r_W (summary)" },
        { op: "rect", x: 28, y: 56, w: 20, h: 10, text: "\u2295 composition\nidentical to using\noriginal W" },
        { op: "arrow", x1: 24, y1: 61, x2: 28, y2: 61 },

        // Verification
        { op: "text", x: 2, y: 70, w: 46, text: "Verifier with original {r\u2081\u2026r_k}: recompute Acc(W) + M_W \u2192 confirm match", size: 9 },

        // Vertical divider
        { op: "line", x1: 50, y1: 0, x2: 50, y2: 100, dash: true },

        // ── Right panel: Regulatory Mapping ────────────────────────────────
        { op: "text", x: 52, y: 3, w: 46, text: "System 9: Regulatory Mapping Sub-Composites", size: 10, bold: true, align: "center" },

        // Extended proof-obligation table header
        { op: "text", x: 52, y: 9, w: 46, text: "Extended Proof-Obligation Identifiers:", size: 9, bold: true },
        { op: "rect", x: 52, y: 12, w: 46, h: 26 },
        { op: "text", x: 53, y: 13, w: 44, text: "r\u2081.regulatoryControls = [(CMMC-L2, AC.1.001), (FedRAMP, AC-2)]", size: 8 },
        { op: "text", x: 53, y: 18, w: 44, text: "r\u2082.regulatoryControls = [(CMMC-L2, AC.1.001), (NIST-AIRM, GOVERN-1)]", size: 8 },
        { op: "text", x: 53, y: 23, w: 44, text: "r\u2083.regulatoryControls = [(FedRAMP, AC-2), (NERC-CIP, CIP-007-R2)]", size: 8 },
        { op: "text", x: 53, y: 28, w: 44, text: "r\u2084.regulatoryControls = [(CMMC-L2, IA.3.083), (NERC-CIP, CIP-007-R2)]", size: 8 },
        { op: "text", x: 53, y: 33, w: 44, text: "r\u2085.regulatoryControls = [(FedRAMP, IA-2), (NIST-AIRM, MEASURE-2)]", size: 8 },

        // agg_reg function
        { op: "text", x: 52, y: 42, w: 46, text: "agg_reg(L, F, C) = \u2295{ Acc(r\u1d62) : (F,C) \u2208 r\u1d62.regulatoryControls }", size: 9, bold: true, align: "center" },

        // Compliance manifest table
        { op: "text", x: 52, y: 49, w: 46, text: "Compliance Manifest (ACARM-CR):", size: 9, bold: true },
        { op: "rect", x: 52, y: 52, w: 46, h: 36 },
        { op: "text", x: 53, y: 53, w: 44, text: "Framework   Control       Acc_sub  Threshold  OK?", size: 8, bold: true },
        { op: "line", x1: 53, y1: 58, x2: 97, y2: 58 },
        { op: "text", x: 53, y: 59, w: 44, text: "CMMC-L2     AC.1.001      0.91     0.80       \u2713", size: 8 },
        { op: "text", x: 53, y: 64, w: 44, text: "FedRAMP     AC-2          0.88     0.80       \u2713", size: 8 },
        { op: "text", x: 53, y: 69, w: 44, text: "NERC-CIP    CIP-007-R2    0.73     0.80       \u2717", size: 8 },
        { op: "text", x: 53, y: 74, w: 44, text: "NIST-AIRM   GOVERN-1      0.95     0.85       \u2713", size: 8 },
        { op: "text", x: 53, y: 79, w: 44, text: "FedRAMP     IA-2          0.84     0.80       \u2713", size: 8 },
        { op: "text", x: 53, y: 84, w: 44, text: "CMMC-L2     IA.3.083      0.79     0.80       \u2717", size: 8 },

        // Manifest commitment note
        { op: "text", x: 52, y: 90, w: 46, text: "Manifest committed as Merkle leaf in global composite root", size: 9, bold: true },

        // Auditor note
        { op: "rect", x: 52, y: 93, w: 46, h: 8, text: "CMMC-L2 AC.1.001 auditor receives only {r\u2081,r\u2082} \u2192 verifies Merkle inclusion; confirms OK without seeing r\u2083\u2013r\u2085" },
      ],
    },
  ],
};

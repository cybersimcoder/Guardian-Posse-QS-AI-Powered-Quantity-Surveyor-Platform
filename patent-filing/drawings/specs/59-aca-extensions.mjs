/**
 * Drawing spec — GP-NP-59 FAM-ACA: Attestation Composition Algebra Extensions
 * 6 sheets | 37 CFR 1.84 compliant line art
 */

export const spec = {
  id: "59-aca-extensions",
  title: "Attestation Composition Algebra Extensions (FAM-ACA)",
  sheets: 6,
  suggestedPublicationFigure: "FIG. 1",

  figures: [
    // ── FIG. 1: System Overview ───────────────────────────────────────────────
    {
      id: "fig1",
      label: "FIG. 1",
      caption: "FAM-ACA System Architecture — Nine Extension Modules over the GP-NP-28 Composition Core",
      width: 900,
      height: 640,
      elements: [
        // Title
        { type: "text", x: 450, y: 24, text: "FAM-ACA: ATTESTATION COMPOSITION ALGEBRA EXTENSIONS", fontSize: 12, bold: true, align: "center" },

        // GP-NP-28 Core box
        { type: "rect", x: 330, y: 290, w: 240, h: 50, label: "GP-NP-28 Composition Core\n⊕ operator · Merkle carrier · no-laundering floor" },

        // Nine extension modules (left column)
        { type: "rect", x: 20, y: 60,  w: 200, h: 40, label: "System 1: Temporal Decay\nACATD-CR (GP-#1693)" },
        { type: "rect", x: 20, y: 115, w: 200, h: 40, label: "System 2: Cross-Domain Norm.\nACAXN-CR (GP-#1694)" },
        { type: "rect", x: 20, y: 170, w: 200, h: 40, label: "System 3: DAG Dependency\nACADG-CR (GP-#1695)" },
        { type: "rect", x: 20, y: 225, w: 200, h: 40, label: "System 4: Forward-Integrity\nACAFI-CR (GP-#1696)" },
        { type: "rect", x: 20, y: 280, w: 200, h: 40, label: "System 5: Selective Partial\nACAsp-CR (GP-#1697)" },

        // Nine extension modules (right column)
        { type: "rect", x: 680, y: 60,  w: 200, h: 40, label: "System 6: Mutual Joint\nACAMJ-CR (GP-#1698)" },
        { type: "rect", x: 680, y: 115, w: 200, h: 40, label: "System 7: Policy-Indexed\nACAPX-CR (GP-#1699)" },
        { type: "rect", x: 680, y: 170, w: 200, h: 40, label: "System 8: Chain Compress.\nACACCC-CR (GP-#1700)" },
        { type: "rect", x: 680, y: 225, w: 200, h: 40, label: "System 9: Reg. Mapping\nACARM-CR (GP-#1701)" },

        // Arrows from left modules to core
        { type: "arrow", x1: 220, y1: 80,  x2: 330, y2: 310 },
        { type: "arrow", x1: 220, y1: 135, x2: 330, y2: 310 },
        { type: "arrow", x1: 220, y1: 190, x2: 330, y2: 310 },
        { type: "arrow", x1: 220, y1: 245, x2: 330, y2: 310 },
        { type: "arrow", x1: 220, y1: 300, x2: 330, y2: 315 },

        // Arrows from right modules to core
        { type: "arrow", x1: 680, y1: 80,  x2: 570, y2: 310 },
        { type: "arrow", x1: 680, y1: 135, x2: 570, y2: 310 },
        { type: "arrow", x1: 680, y1: 190, x2: 570, y2: 310 },
        { type: "arrow", x1: 680, y1: 245, x2: 570, y2: 310 },

        // Terminal ACASD-CR
        { type: "rect", x: 330, y: 400, w: 240, h: 50, label: "ACASD-CR (GP-#1702)\nSovereignty Declaration\nSHA-256(all 9 receipts)" },
        { type: "arrow", x1: 450, y1: 340, x2: 450, y2: 400 },

        // Output
        { type: "rect", x: 330, y: 510, w: 240, h: 40, label: "Independent Verifier\n(offline re-derivable)" },
        { type: "arrow", x1: 450, y1: 450, x2: 450, y2: 510 },
      ],
    },

    // ── FIG. 2: Temporal Decay ────────────────────────────────────────────────
    {
      id: "fig2",
      label: "FIG. 2",
      caption: "System 1 — Temporal Decay Composition: Emission Timestamps and Decay Function φ(Δt)",
      width: 900,
      height: 560,
      elements: [
        { type: "text", x: 450, y: 24, text: "FIG. 2 — TEMPORAL DECAY COMPOSITION (ACATD-CR)", fontSize: 12, bold: true, align: "center" },

        // Receipt timeline
        { type: "rect", x: 30,  y: 60, w: 130, h: 55, label: "Receipt r₁\nt_e = T−30d\nr = 0.97\nΔt = 30 days" },
        { type: "rect", x: 200, y: 60, w: 130, h: 55, label: "Receipt r₂\nt_e = T−7d\nr = 0.85\nΔt = 7 days" },
        { type: "rect", x: 370, y: 60, w: 130, h: 55, label: "Receipt r₃\nt_e = T−1h\nr = 0.99\nΔt = 1 hour" },
        { type: "rect", x: 540, y: 60, w: 130, h: 55, label: "Receipt r₄\nt_e = T\nr = ε_hard\nΔt = 0 (hard fail)" },

        // Decay function diagram
        { type: "text", x: 450, y: 145, text: "Decay Function: φ(Δt, τ) = exp(−ln(2)/τ · Δt)", fontSize: 10, align: "center" },

        // Axes for decay curve
        { type: "line", x1: 100, y1: 380, x2: 720, y2: 380, label: "" }, // x-axis
        { type: "line", x1: 100, y1: 180, x2: 100, y2: 385, label: "" }, // y-axis
        { type: "text", x: 95, y: 178, text: "1.0", fontSize: 9, align: "right" },
        { type: "text", x: 95, y: 370, text: "ε_hard", fontSize: 9, align: "right" },
        { type: "text", x: 410, y: 398, text: "Elapsed time Δt →", fontSize: 9, align: "center" },
        { type: "text", x: 60, y: 280, text: "φ(Δt)", fontSize: 9, align: "center" },

        // Decay curve (approximated as polyline)
        { type: "polyline", points: [[100,180],[180,210],[280,250],[380,295],[500,330],[620,355],[720,368]] },
        { type: "text", x: 400, y: 268, text: "φ(Δt) decay curve", fontSize: 9, align: "left" },

        // ε_hard floor line
        { type: "line", x1: 100, y1: 368, x2: 720, y2: 368, dashed: true, label: "" },
        { type: "text", x: 730, y: 368, text: "ε_hard floor", fontSize: 9 },

        // Effective reliabilities after decay
        { type: "rect", x: 30,  y: 440, w: 130, h: 45, label: "r_eff(r₁) = 0.82\n(30-day decay)" },
        { type: "rect", x: 200, y: 440, w: 130, h: 45, label: "r_eff(r₂) = 0.77\n(7-day decay)" },
        { type: "rect", x: 370, y: 440, w: 130, h: 45, label: "r_eff(r₃) = 0.99\n(≈no decay)" },
        { type: "rect", x: 540, y: 440, w: 130, h: 45, label: "r_eff(r₄) = ε_hard\n(hard floor)" },

        // Constraint label
        { type: "text", x: 450, y: 505, text: "Constraint: r_eff = max(ε_hard, r · φ(Δt)) ≥ ε_hard — no-laundering floor preserved at all ages", fontSize: 9, align: "center" },
      ],
    },

    // ── FIG. 3: Cross-Domain Normalization + DAG Contamination ───────────────
    {
      id: "fig3",
      label: "FIG. 3",
      caption: "System 2 — Cross-Domain Normalization  |  System 3 — DAG Dependency Contamination",
      width: 900,
      height: 560,
      elements: [
        { type: "text", x: 450, y: 24, text: "FIG. 3 — CROSS-DOMAIN NORMALIZATION (ACAXN-CR) & DAG CONTAMINATION (ACADG-CR)", fontSize: 11, bold: true, align: "center" },

        // ── Left: Cross-Domain ─────────────────────────────────────────────
        { type: "text", x: 220, y: 50, text: "System 2: Cross-Domain Normalization", fontSize: 10, bold: true, align: "center" },

        { type: "rect", x: 30,  y: 70, w: 130, h: 50, label: "Domain A\nε_hard_A = 1e-4\nwA = 2.5\nr_A = ε_hard_A\n(hard fail)" },
        { type: "rect", x: 180, y: 70, w: 130, h: 50, label: "Domain B\nε_hard_B = 1e-2\nwB = 1.0\nr_B = 0.92" },

        { type: "text", x: 220, y: 138, text: "Normalization N_i:", fontSize: 9, align: "center" },
        { type: "text", x: 220, y: 152, text: "r̃ = ε_hard_global ^ (ln r / ln ε_hard_i)", fontSize: 9, align: "center" },
        { type: "text", x: 220, y: 166, text: "w̃ = w · (ln ε_hard_i / ln ε_hard_global)", fontSize: 9, align: "center" },

        { type: "rect", x: 30,  y: 185, w: 130, h: 45, label: "Normalized A\nr̃_A = ε_hard_global\n(maps to global floor)" },
        { type: "rect", x: 180, y: 185, w: 130, h: 45, label: "Normalized B\nr̃_B = 0.88\n(scaled to global)" },

        { type: "arrow", x1: 95,  y1: 120, x2: 95,  y2: 185 },
        { type: "arrow", x1: 245, y1: 120, x2: 245, y2: 185 },

        { type: "rect", x: 80, y: 248, w: 180, h: 40, label: "⊕ Global Composite\nNo-laundering floor preserved" },
        { type: "arrow", x1: 95,  y1: 230, x2: 130, y2: 248 },
        { type: "arrow", x1: 245, y1: 230, x2: 200, y2: 248 },

        // Divider
        { type: "line", x1: 450, y1: 40, x2: 450, y2: 540, dashed: true, label: "" },

        // ── Right: DAG Contamination ───────────────────────────────────────
        { type: "text", x: 680, y: 50, text: "System 3: DAG Dependency Contamination", fontSize: 10, bold: true, align: "center" },

        { type: "rect", x: 530, y: 70, w: 140, h: 45, label: "Receipt A\nr_A = ε_hard\n(HARD FAIL)\nCodebook check" },
        { type: "rect", x: 700, y: 70, w: 140, h: 45, label: "Receipt B\nr_B = 0.97\n(PASS)\nSchema check" },

        { type: "rect", x: 530, y: 180, w: 140, h: 45, label: "Receipt C\nr_C(nom) = 0.94\ndepends on A\n→ contaminated" },
        { type: "rect", x: 700, y: 180, w: 140, h: 45, label: "Receipt D\nr_D(nom) = 0.99\ndepends on A,B\n→ contaminated" },

        { type: "arrow", x1: 600, y1: 115, x2: 600, y2: 180, label: "depends-on" },
        { type: "arrow", x1: 600, y1: 115, x2: 770, y2: 180, label: "depends-on" },
        { type: "arrow", x1: 770, y1: 115, x2: 770, y2: 180, label: "depends-on" },

        { type: "rect", x: 615, y: 290, w: 140, h: 45, label: "Receipt E\nr_E(nom) = 0.91\ndepends on C,D\n→ contaminated" },
        { type: "arrow", x1: 600, y1: 225, x2: 650, y2: 290 },
        { type: "arrow", x1: 770, y1: 225, x2: 720, y2: 290 },

        { type: "text", x: 680, y: 355, text: "Contamination rule:", fontSize: 9, bold: true, align: "center" },
        { type: "text", x: 680, y: 370, text: "r_contaminated = min(r_nominal, floor(A's sub-DAG))", fontSize: 9, align: "center" },
        { type: "text", x: 680, y: 385, text: "A hard-fails → C, D, E all bounded by ε_hard^(w_A/W_sub)", fontSize: 9, align: "center" },

        { type: "rect", x: 570, y: 410, w: 220, h: 40, label: "ACADG-CR Receipt\nDAG adjacency + contamination paths\n+ contaminated reliabilities" },
      ],
    },

    // ── FIG. 4: Forward-Integrity + Selective Partial ─────────────────────────
    {
      id: "fig4",
      label: "FIG. 4",
      caption: "System 4 — Forward-Integrity with Revocation  |  System 5 — Selective Partial Accumulator Proof",
      width: 900,
      height: 560,
      elements: [
        { type: "text", x: 450, y: 24, text: "FIG. 4 — FORWARD-INTEGRITY (ACAFI-CR) & SELECTIVE PARTIAL PROOF (ACASP-CR)", fontSize: 11, bold: true, align: "center" },

        // ── Left: Forward Integrity ────────────────────────────────────────
        { type: "text", x: 210, y: 50, text: "System 4: Forward-Integrity with Revocation", fontSize: 10, bold: true, align: "center" },

        { type: "rect", x: 20,  y: 70, w: 110, h: 55, label: "Root R₀\nt₀ = Jan 1\nprev = 0x00\nreceipts:\n{r₁,r₂,r₃}" },
        { type: "rect", x: 155, y: 70, w: 110, h: 55, label: "Root R₁\nt₁ = Feb 1\nprev = H(R₀)\nreceipts:\n{r₄,r₅,r₃}" },
        { type: "rect", x: 290, y: 70, w: 110, h: 55, label: "Root R₂\nt₂ = Mar 1\nprev = H(R₁)\nreceipts:\n{r₄,r₅,r₆}" },

        { type: "arrow", x1: 130, y1: 97, x2: 155, y2: 97 },
        { type: "arrow", x1: 265, y1: 97, x2: 290, y2: 97 },

        // Revocation event
        { type: "rect", x: 155, y: 160, w: 110, h: 40, label: "REVOKE r₃\nt_rev = Feb 15\n(compromised key)" },
        { type: "arrow", x1: 210, y1: 125, x2: 210, y2: 160 },

        // Forward-integrity proof
        { type: "text", x: 210, y: 220, text: "Forward-Integrity Proof for R₁:", fontSize: 9, bold: true, align: "center" },
        { type: "rect", x: 30, y: 235, w: 360, h: 70, label:
          "(a) Root record R₁ including r₃ as leaf\n" +
          "(b) Merkle inclusion proof: r₃ ∈ R₁\n" +
          "(c) Revocation record: t_rev = Feb 15 > t₁ = Feb 1\n" +
          "(d) Hash chain: R₁ → R₂ intact (H(R₁) in R₂.prev)" },

        { type: "text", x: 210, y: 320, text: "Verifier confirms: R₁ was valid at t₁ before t_rev", fontSize: 9, align: "center" },

        // Divider
        { type: "line", x1: 450, y1: 40, x2: 450, y2: 540, dashed: true, label: "" },

        // ── Right: Selective Partial ───────────────────────────────────────
        { type: "text", x: 675, y: 50, text: "System 5: Selective Partial Accumulator Proof", fontSize: 10, bold: true, align: "center" },

        // Full leaf set
        { type: "rect", x: 465, y: 70, w: 80, h: 40, label: "r₁\nAcc₁" },
        { type: "rect", x: 560, y: 70, w: 80, h: 40, label: "r₂\nAcc₂" },
        { type: "rect", x: 655, y: 70, w: 80, h: 40, label: "r₃ 🔒\nAcc₃" },
        { type: "rect", x: 750, y: 70, w: 80, h: 40, label: "r₄ 🔒\nAcc₄" },

        // Merkle tree
        { type: "rect", x: 510, y: 160, w: 80, h: 35, label: "Node L\nH(r₁‖r₂)" },
        { type: "rect", x: 700, y: 160, w: 80, h: 35, label: "Node R\nH(r₃‖r₄)" },
        { type: "rect", x: 605, y: 240, w: 90, h: 35, label: "Root R\nH(L‖R)" },

        { type: "arrow", x1: 505, y1: 110, x2: 530, y2: 160 },
        { type: "arrow", x1: 600, y1: 110, x2: 570, y2: 160 },
        { type: "arrow", x1: 695, y1: 110, x2: 730, y2: 160 },
        { type: "arrow", x1: 790, y1: 110, x2: 750, y2: 160 },
        { type: "arrow", x1: 550, y1: 195, x2: 620, y2: 240 },
        { type: "arrow", x1: 740, y1: 195, x2: 670, y2: 240 },

        // Disclosed subset
        { type: "text", x: 675, y: 295, text: "Disclosed subset: {r₁, r₂} only", fontSize: 9, bold: true, align: "center" },

        { type: "rect", x: 475, y: 315, w: 400, h: 70, label:
          "Partial Accumulator Proof Package:\n" +
          "(a) Acc(L_sub) = Acc₁ ⊕ Acc₂\n" +
          "(b) Sibling path: H(r₁), H(r₂) → Node L → Root R\n" +
          "    Sibling: H(Node R) [NOT r₃, r₄]\n" +
          "Verifier confirms contribution without seeing r₃, r₄" },
      ],
    },

    // ── FIG. 5: Mutual Joint + Policy-Indexed ────────────────────────────────
    {
      id: "fig5",
      label: "FIG. 5",
      caption: "System 6 — Mutual Joint Attestation with Quorum  |  System 7 — Policy-Indexed Sub-Composites",
      width: 900,
      height: 560,
      elements: [
        { type: "text", x: 450, y: 24, text: "FIG. 5 — MUTUAL JOINT ATTESTATION (ACAMJ-CR) & POLICY-INDEXED SUB-COMPOSITES (ACAPX-CR)", fontSize: 10, bold: true, align: "center" },

        // ── Left: Joint Attestation ────────────────────────────────────────
        { type: "text", x: 210, y: 50, text: "System 6: Mutual Joint Attestation", fontSize: 10, bold: true, align: "center" },

        { type: "rect", x: 20,  y: 70, w: 175, h: 60, label: "Party A (e.g., GP Pi node)\nL_A = {r₁,r₂,r₃}\nAcc_A = ⊕(L_A)\nC_A = exp(S_A/W_A)" },
        { type: "rect", x: 220, y: 70, w: 175, h: 60, label: "Party B (e.g., C3PAO)\nL_B = {r₄,r₅,r₆}\nAcc_B = ⊕(L_B)\nC_B = exp(S_B/W_B)" },

        { type: "rect", x: 20,  y: 165, w: 175, h: 40, label: "Quorum Cert A\nC_A ≥ τ_A = 0.85\nsigned by Party A" },
        { type: "rect", x: 220, y: 165, w: 175, h: 40, label: "Quorum Cert B\nC_B ≥ τ_B = 0.90\nsigned by Party B" },

        { type: "arrow", x1: 108, y1: 130, x2: 108, y2: 165 },
        { type: "arrow", x1: 308, y1: 130, x2: 308, y2: 165 },

        { type: "rect", x: 90, y: 235, w: 235, h: 45, label: "Quorum Gate\nBOTH certs valid? → form joint root\nEITHER fails? → joint root INVALID" },
        { type: "arrow", x1: 108, y1: 205, x2: 150, y2: 235 },
        { type: "arrow", x1: 308, y1: 205, x2: 265, y2: 235 },

        { type: "rect", x: 100, y: 310, w: 215, h: 50, label: "Joint Root (ACAMJ-CR)\nAcc_AB = Acc_A ⊕ Acc_B\n+ Quorum Cert A leaf\n+ Quorum Cert B leaf" },
        { type: "arrow", x1: 207, y1: 280, x2: 207, y2: 310 },

        // Divider
        { type: "line", x1: 450, y1: 40, x2: 450, y2: 540, dashed: true, label: "" },

        // ── Right: Policy-Indexed ──────────────────────────────────────────
        { type: "text", x: 675, y: 50, text: "System 7: Policy-Indexed Sub-Composites", fontSize: 10, bold: true, align: "center" },

        // Leaf receipts with proof-obligation IDs
        { type: "rect", x: 460, y: 70, w: 90, h: 50, label: "r₁\nProofOb:\nCMMC-AC.1\nFedR-AC-2" },
        { type: "rect", x: 565, y: 70, w: 90, h: 50, label: "r₂\nProofOb:\nCMMC-AC.1\nNERC-CIP7" },
        { type: "rect", x: 670, y: 70, w: 90, h: 50, label: "r₃\nProofOb:\nFedR-AC-2\nNERC-CIP7" },
        { type: "rect", x: 775, y: 70, w: 90, h: 50, label: "r₄\nProofOb:\nCMMC-AC.1" },

        // Policy predicates
        { type: "rect", x: 460, y: 145, w: 170, h: 40, label: "Policy CMMC: π_CMMC\nmatches CMMC-* IDs\n→ {r₁, r₂, r₄}" },
        { type: "rect", x: 650, y: 145, w: 170, h: 40, label: "Policy NERC: π_NERC\nmatches NERC-CIP* IDs\n→ {r₂, r₃}" },

        { type: "rect", x: 460, y: 210, w: 170, h: 40, label: "Acc_CMMC = ⊕{r₁,r₂,r₄}\nC_CMMC ≥ τ_CMMC?" },
        { type: "rect", x: 650, y: 210, w: 170, h: 40, label: "Acc_NERC = ⊕{r₂,r₃}\nC_NERC ≥ τ_NERC?" },

        { type: "arrow", x1: 545, y1: 185, x2: 545, y2: 210 },
        { type: "arrow", x1: 735, y1: 185, x2: 735, y2: 210 },

        // Nested Merkle
        { type: "rect", x: 510, y: 280, w: 360, h: 50, label: "Nested Merkle Root (ACAPX-CR)\nLeaves: Acc_global · Acc_CMMC · Acc_NERC\nAuditor for CMMC receives only {r₁,r₂,r₄} — not r₃" },
        { type: "arrow", x1: 545, y1: 250, x2: 620, y2: 280 },
        { type: "arrow", x1: 735, y1: 250, x2: 690, y2: 280 },
      ],
    },

    // ── FIG. 6: Chain Compression + Regulatory Mapping ───────────────────────
    {
      id: "fig6",
      label: "FIG. 6",
      caption: "System 8 — Receipt Chain Compression  |  System 9 — Regulatory Mapping Sub-Composites",
      width: 900,
      height: 560,
      elements: [
        { type: "text", x: 450, y: 24, text: "FIG. 6 — CHAIN COMPRESSION (ACACC-CR) & REGULATORY MAPPING (ACARM-CR)", fontSize: 11, bold: true, align: "center" },

        // ── Left: Chain Compression ────────────────────────────────────────
        { type: "text", x: 210, y: 50, text: "System 8: Receipt Chain Compression", fontSize: 10, bold: true, align: "center" },

        // Window of k receipts
        { type: "rect", x: 20, y: 70, w: 60, h: 40, label: "r₁\nJan 1" },
        { type: "rect", x: 90, y: 70, w: 60, h: 40, label: "r₂\nJan 2" },
        { type: "text", x: 170, y: 92, text: "…", fontSize: 14 },
        { type: "rect", x: 195, y: 70, w: 60, h: 40, label: "rₖ\nJan k" },

        { type: "rect", x: 20, y: 65, w: 240, h: 52, label: "", fillColor: "none", borderDashed: true },
        { type: "text", x: 140, y: 56, text: "Window W = [r₁ … rₖ]  (CLOSED)", fontSize: 9, align: "center" },

        // Compression arrow
        { type: "arrow", x1: 140, y1: 122, x2: 140, y2: 165, label: "compress" },

        // Summary receipt
        { type: "rect", x: 20, y: 165, w: 380, h: 80, label:
          "Summary Receipt r_W  (ACACC-CR)\n" +
          "  Acc(W) = ⊕{r₁…rₖ}   (window composite accumulator)\n" +
          "  M_W = Merkle root over leaf hashes of {r₁…rₖ}\n" +
          "  Validity cert: ∀ hard-fail rⱼ ∈ W, score(W) ≤ ε_hard^(wⱼ/W_W)\n" +
          "  Window: [Jan 1 – Jan k], k receipts" },

        // Future composition
        { type: "arrow", x1: 140, y1: 245, x2: 140, y2: 285, label: "participates as single leaf" },
        { type: "rect", x: 20, y: 285, w: 180, h: 40, label: "r_{k+1}, r_{k+2} … (new)\n+ r_W (summary)" },
        { type: "rect", x: 220, y: 285, w: 180, h: 40, label: "⊕ composition\nidentical to using original W" },
        { type: "arrow", x1: 200, y1: 305, x2: 220, y2: 305 },

        // Verification
        { type: "text", x: 210, y: 345, text: "Verifier with original {r₁…rₖ}: recompute Acc(W) + M_W → confirm match", fontSize: 9, align: "center" },

        // Divider
        { type: "line", x1: 450, y1: 40, x2: 450, y2: 540, dashed: true, label: "" },

        // ── Right: Regulatory Mapping ──────────────────────────────────────
        { type: "text", x: 680, y: 50, text: "System 9: Regulatory Mapping Sub-Composites", fontSize: 10, bold: true, align: "center" },

        // Extended proof-obligation table
        { type: "rect", x: 460, y: 68, w: 420, h: 100, label: "" },
        { type: "text", x: 460, y: 58, text: "Extended Proof-Obligation Identifiers:", fontSize: 9, bold: true },
        { type: "text", x: 475, y: 80,  text: "r₁.regulatoryControls = [(CMMC-L2, AC.1.001), (FedRAMP, AC-2)]", fontSize: 8 },
        { type: "text", x: 475, y: 96,  text: "r₂.regulatoryControls = [(CMMC-L2, AC.1.001), (NIST-AIRM, GOVERN-1)]", fontSize: 8 },
        { type: "text", x: 475, y: 112, text: "r₃.regulatoryControls = [(FedRAMP, AC-2), (NERC-CIP, CIP-007-R2)]", fontSize: 8 },
        { type: "text", x: 475, y: 128, text: "r₄.regulatoryControls = [(CMMC-L2, IA.3.083), (NERC-CIP, CIP-007-R2)]", fontSize: 8 },
        { type: "text", x: 475, y: 144, text: "r₅.regulatoryControls = [(FedRAMP, IA-2), (NIST-AIRM, MEASURE-2)]", fontSize: 8 },

        // agg_reg function
        { type: "text", x: 670, y: 184, text: "agg_reg(L, F, C) = ⊕{ Acc(rᵢ) : (F,C) ∈ rᵢ.regulatoryControls }", fontSize: 9, bold: true, align: "center" },

        // Compliance manifest table
        { type: "rect", x: 460, y: 200, w: 420, h: 140, label: "" },
        { type: "text", x: 475, y: 205, text: "Compliance Manifest (ACARM-CR):", fontSize: 9, bold: true },
        { type: "text", x: 475, y: 221, text: "Framework   Control        Acc_sub   Threshold  Satisfied?", fontSize: 8, bold: true },
        { type: "line", x1: 475, y1: 228, x2: 870, y2: 228, label: "" },
        { type: "text", x: 475, y: 238, text: "CMMC-L2     AC.1.001      0.91      0.80       ✓", fontSize: 8 },
        { type: "text", x: 475, y: 252, text: "FedRAMP     AC-2          0.88      0.80       ✓", fontSize: 8 },
        { type: "text", x: 475, y: 266, text: "NERC-CIP    CIP-007-R2    0.73      0.80       ✗", fontSize: 8 },
        { type: "text", x: 475, y: 280, text: "NIST-AIRM   GOVERN-1      0.95      0.85       ✓", fontSize: 8 },
        { type: "text", x: 475, y: 294, text: "FedRAMP     IA-2          0.84      0.80       ✓", fontSize: 8 },
        { type: "text", x: 475, y: 308, text: "CMMC-L2     IA.3.083      0.79      0.80       ✗", fontSize: 8 },
        { type: "text", x: 475, y: 325, text: "Manifest committed as Merkle leaf in global composite root", fontSize: 8, bold: true },

        // Auditor note
        { type: "rect", x: 460, y: 360, w: 420, h: 45, label: "Auditor for CMMC-L2 AC.1.001 receives only {r₁, r₂}\n→ derives Acc_{AC.1.001}, verifies Merkle inclusion in manifest root\n→ confirms satisfied without seeing r₃–r₅" },
      ],
    },
  ],
};

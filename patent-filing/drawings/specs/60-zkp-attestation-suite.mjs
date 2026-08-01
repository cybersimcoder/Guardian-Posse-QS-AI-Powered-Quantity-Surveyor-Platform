/**
 * Drawing spec — GP-NP-60 FAM-ZKP: Zero-Knowledge Proof Attestation Suite
 * 6 sheets | 37 CFR 1.84 compliant line art
 */

export const spec = {
  id: "60-zkp-attestation-suite",
  title: "Zero-Knowledge Proof Attestation Suite (FAM-ZKP)",
  sheets: 6,
  suggestedPublicationFigure: "FIG. 1",

  figures: [
    // ── FIG. 1: System Overview ───────────────────────────────────────────────
    {
      id: "fig1",
      label: "FIG. 1",
      caption: "FAM-ZKP System Architecture — Prover Pipeline, Verifier Pipeline, ZKPSD-CR Terminal",
      width: 900,
      height: 640,
      elements: [
        { type: "text", x: 450, y: 22, text: "FAM-ZKP: ZERO-KNOWLEDGE PROOF ATTESTATION SUITE", fontSize: 12, bold: true, align: "center" },

        // ── Prover side
        { type: "text", x: 160, y: 50, text: "PROVER", fontSize: 10, bold: true, align: "center" },
        { type: "rect", x: 20,  y: 60,  w: 280, h: 50, label: "Receipt Set {r₁…rₙ}\n(private — not disclosed to verifier)" },
        { type: "rect", x: 20,  y: 130, w: 280, h: 50, label: "Accumulator (S, W) = ⊕{rᵢ}\nMerkle Root R\n(computed from receipts)" },
        { type: "rect", x: 20,  y: 200, w: 280, h: 60, label: "ZK Arithmetic Circuit\nPublic inputs: (R, τ)\nPrivate witnesses: ({rᵢ}, S, W)\nStatements: 9 ZKP systems" },
        { type: "rect", x: 20,  y: 280, w: 280, h: 40, label: "Compact Proof π\n(sound · zero-knowledge · transferable)" },

        { type: "arrow", x1: 160, y1: 110, x2: 160, y2: 130 },
        { type: "arrow", x1: 160, y1: 180, x2: 160, y2: 200 },
        { type: "arrow", x1: 160, y1: 260, x2: 160, y2: 280 },

        // ── Divider
        { type: "line", x1: 330, y1: 40, x2: 330, y2: 480 },

        // ── Verifier side
        { type: "text", x: 530, y: 50, text: "VERIFIER", fontSize: 10, bold: true, align: "center" },
        { type: "rect", x: 360, y: 60,  w: 240, h: 40, label: "Verifying Key (vk)\npublic — published with circuit" },
        { type: "rect", x: 360, y: 120, w: 240, h: 40, label: "Public Inputs: (R, τ)\nReceived alongside proof" },
        { type: "rect", x: 360, y: 180, w: 240, h: 40, label: "Compact Proof π\nReceived from Prover" },
        { type: "rect", x: 360, y: 240, w: 240, h: 50, label: "ZK Verify(vk, π, (R, τ))\n→ boolean: 1 (valid) or 0 (invalid)" },
        { type: "rect", x: 360, y: 310, w: 240, h: 40, label: "Learns ONLY: score ≥ τ\nNo receipts · No score · No control list" },

        { type: "arrow", x1: 480, y1: 100, x2: 480, y2: 120 },
        { type: "arrow", x1: 480, y1: 160, x2: 480, y2: 180 },
        { type: "arrow", x1: 480, y1: 220, x2: 480, y2: 240 },
        { type: "arrow", x1: 480, y1: 290, x2: 480, y2: 310 },

        // ── Proof transmission arrow
        { type: "arrow", x1: 300, y1: 300, x2: 360, y2: 200, label: "π transmitted" },

        // ── 9 ZKP systems list
        { type: "text", x: 670, y: 50, text: "9 ZKP Systems", fontSize: 10, bold: true, align: "center" },
        { type: "rect", x: 620, y: 60, w: 260, h: 240, label: "" },
        { type: "text", x: 630, y: 75,  text: "ZKPGA-CR  ZK Global Score Proof", fontSize: 8 },
        { type: "text", x: 630, y: 92,  text: "ZKPPL-CR  ZK Policy Predicate Proof", fontSize: 8 },
        { type: "text", x: 630, y: 109, text: "ZKPRC-CR  ZK Score Range Proof", fontSize: 8 },
        { type: "text", x: 630, y: 126, text: "ZKPFT-CR  ZK Floor Threshold Proof", fontSize: 8 },
        { type: "text", x: 630, y: 143, text: "ZKPXD-CR  ZK Cross-Domain Proof", fontSize: 8 },
        { type: "text", x: 630, y: 160, text: "ZKPTD-CR  ZK Temporal Decay Proof", fontSize: 8 },
        { type: "text", x: 630, y: 177, text: "ZKPDG-CR  ZK DAG Integrity Proof", fontSize: 8 },
        { type: "text", x: 630, y: 194, text: "ZKPMJ-CR  ZK Multi-Party Joint Proof", fontSize: 8 },
        { type: "text", x: 630, y: 211, text: "ZKPRM-CR  ZK Regulatory Control Proof", fontSize: 8 },

        // ── ZKPSD-CR terminal
        { type: "rect", x: 20, y: 420, w: 840, h: 60, label:
          "ZKPSD-CR = SHA-256(ZKPGA-CR ∥ ZKPPL-CR ∥ ZKPRC-CR ∥ ZKPFT-CR ∥ ZKPXD-CR ∥ ZKPTD-CR ∥ ZKPDG-CR ∥ ZKPMJ-CR ∥ ZKPRM-CR ∥ proving_key_hash ∥ verifying_key_hash ∥ circuit_id)" },
        { type: "text", x: 450, y: 500, text: "Terminal Receipt — ZK Proof Sovereignty Declaration (GP-#1712)", fontSize: 9, bold: true, align: "center" },
        { type: "text", x: 450, y: 514, text: "Auditable proof system: anyone can verify soundness from (proving_key, verifying_key, circuit_id) without examining any receipt", fontSize: 8, align: "center" },
      ],
    },

    // ── FIG. 2: ZKPGA + ZKPRC ────────────────────────────────────────────────
    {
      id: "fig2",
      label: "FIG. 2",
      caption: "System 1 — ZKPGA-CR (Global Score SNARK)  |  System 3 — ZKPRC-CR (Bulletproof Range)",
      width: 900,
      height: 560,
      elements: [
        { type: "text", x: 450, y: 24, text: "FIG. 2 — ZK GLOBAL SCORE PROOF (ZKPGA-CR) & ZK RANGE PROOF (ZKPRC-CR)", fontSize: 11, bold: true, align: "center" },

        // ZKPGA left
        { type: "text", x: 210, y: 50, text: "System 1: ZKPGA-CR", fontSize: 10, bold: true, align: "center" },
        { type: "rect", x: 20, y: 65, w: 150, h: 55, label: "Private Witnesses\n{r₁…rₙ}, {wᵢ}\nS = Σwᵢ·ln rᵢ\nW = Σwᵢ" },
        { type: "rect", x: 250, y: 65, w: 130, h: 55, label: "Public Inputs\nMerkle Root R\nThreshold τ" },

        { type: "rect", x: 60, y: 155, w: 290, h: 80, label:
          "ZK-SNARK Circuit C_ZKPGA\n(1) ∀rᵢ: Merkle-verify(hash(rᵢ), pathᵢ, R)\n(2) S = Σwᵢ·ln(rᵢ.reliability)\n(3) W = Σwᵢ\n(4) exp(S/W) ≥ τ" },
        { type: "arrow", x1: 95,  y1: 120, x2: 150, y2: 155 },
        { type: "arrow", x1: 315, y1: 120, x2: 270, y2: 155 },

        { type: "rect", x: 100, y: 260, w: 210, h: 45, label: "Proof π_GA\nsize: O(1) (constant, SNARK)\nsound under DL assumption" },
        { type: "arrow", x1: 205, y1: 235, x2: 205, y2: 260 },

        { type: "rect", x: 60, y: 330, w: 290, h: 40, label: "Verifier: Verify(vk, π_GA, (R, τ)) → 1\nLearns ONLY: score ≥ τ" },
        { type: "arrow", x1: 205, y1: 305, x2: 205, y2: 330 },

        // Divider
        { type: "line", x1: 445, y1: 40, x2: 445, y2: 520 },

        // ZKPRC right
        { type: "text", x: 675, y: 50, text: "System 3: ZKPRC-CR (Bulletproof Range)", fontSize: 10, bold: true, align: "center" },
        { type: "rect", x: 460, y: 65, w: 160, h: 45, label: "Private: S, W\n(accumulator components)\nreceipts {rᵢ}" },
        { type: "rect", x: 640, y: 65, w: 150, h: 45, label: "Public: R\nτ_low (lower bound)\nτ_high (upper bound)" },

        { type: "rect", x: 460, y: 140, w: 330, h: 75, label:
          "Bulletproofs Range Proof\nStatement: τ_low ≤ exp(S/W) ≤ τ_high\nInner product argument over field elements\nProof size: O(log n) in precision bits" },
        { type: "arrow", x1: 540, y1: 110, x2: 580, y2: 140 },
        { type: "arrow", x1: 715, y1: 110, x2: 680, y2: 140 },

        { type: "rect", x: 500, y: 245, w: 250, h: 45, label: "Proof π_range\nO(log n) size · no trusted setup\nHiding: exact score not revealed" },
        { type: "arrow", x1: 625, y1: 215, x2: 625, y2: 245 },

        { type: "rect", x: 460, y: 320, w: 330, h: 40, label: "Verifier: check π_range against (R, τ_low, τ_high)\nLearns ONLY: score ∈ [τ_low, τ_high]" },
        { type: "arrow", x1: 625, y1: 290, x2: 625, y2: 320 },

        { type: "text", x: 625, y: 385, text: "Open-ended: τ_low=0 proves ≤ τ_high; τ_high=1 proves ≥ τ_low", fontSize: 8, align: "center" },
      ],
    },

    // ── FIG. 3: ZKPPL + ZKPFT ────────────────────────────────────────────────
    {
      id: "fig3",
      label: "FIG. 3",
      caption: "System 2 — ZKPPL-CR (Policy Predicate Proof)  |  System 4 — ZKPFT-CR (Floor Threshold Proof)",
      width: 900,
      height: 540,
      elements: [
        { type: "text", x: 450, y: 24, text: "FIG. 3 — ZK POLICY PREDICATE PROOF (ZKPPL-CR) & ZK FLOOR THRESHOLD PROOF (ZKPFT-CR)", fontSize: 10, bold: true, align: "center" },

        // ZKPPL left
        { type: "text", x: 210, y: 50, text: "System 2: ZKPPL-CR", fontSize: 10, bold: true, align: "center" },
        { type: "rect", x: 20,  y: 65, w: 180, h: 55, label: "Private\n{rᵢ: π_k(rᵢ.proofObId)=true}\n(matching receipts — HIDDEN)\nAcc_{P_k}" },
        { type: "rect", x: 215, y: 65, w: 180, h: 55, label: "Public\nR_nested (nested Merkle root)\nh_πk = SHA-256(π_k)\nτ_k (policy threshold)" },

        { type: "rect", x: 30, y: 150, w: 355, h: 75, label:
          "Circuit C_ZKPPL:\n(1) ∀ matching rᵢ: Merkle-verify(hash(rᵢ), pathᵢ, R_nested)\n(2) Acc_{P_k} = ⊕{matching rᵢ}\n(3) score(Acc_{P_k}) ≥ τ_k\n(4) h_πk = SHA-256(predicate applied to witnesses)" },
        { type: "arrow", x1: 110, y1: 120, x2: 150, y2: 150 },
        { type: "arrow", x1: 305, y1: 120, x2: 270, y2: 150 },

        { type: "rect", x: 80, y: 255, w: 255, h: 40, label: "Proof π_PL\nNo matching receipt disclosed\nCount of matching receipts hidden" },
        { type: "arrow", x1: 207, y1: 225, x2: 207, y2: 255 },

        { type: "rect", x: 30, y: 320, w: 355, h: 40, label: "Verifier: Verify(vk, π_PL, (R_nested, h_πk, τ_k)) → 1\nLearns ONLY: policy π_k satisfied at τ_k" },
        { type: "arrow", x1: 207, y1: 295, x2: 207, y2: 320 },

        // Divider
        { type: "line", x1: 445, y1: 40, x2: 445, y2: 500 },

        // ZKPFT right
        { type: "text", x: 675, y: 50, text: "System 4: ZKPFT-CR", fontSize: 10, bold: true, align: "center" },
        { type: "rect", x: 460, y: 65, w: 180, h: 55, label: "Private\n{rᵢ} all receipts\n{rᵢ.reliability} values\n{rᵢ.proofObId} — HIDDEN" },
        { type: "rect", x: 655, y: 65, w: 130, h: 55, label: "Public\nMerkle Root R\nε_hard (hard floor)" },

        { type: "rect", x: 465, y: 150, w: 330, h: 65, label:
          "Circuit C_ZKPFT:\n(1) ∀rᵢ: Merkle-verify(hash(rᵢ), pathᵢ, R) = true\n(2) ∀rᵢ: rᵢ.reliability > ε_hard\n[proof-obligation IDs never enter the circuit as public outputs]" },
        { type: "arrow", x1: 550, y1: 120, x2: 580, y2: 150 },
        { type: "arrow", x1: 720, y1: 120, x2: 700, y2: 150 },

        { type: "rect", x: 510, y: 245, w: 240, h: 40, label: "Proof π_FT\nNo reliability disclosed\nNo proof-obligation ID disclosed\nControl scope hidden" },
        { type: "arrow", x1: 630, y1: 215, x2: 630, y2: 245 },

        { type: "rect", x: 465, y: 315, w: 330, h: 40, label: "Verifier: Verify(vk, π_FT, (R, ε_hard)) → 1\nLearns ONLY: no hard failure in composition" },
        { type: "arrow", x1: 630, y1: 285, x2: 630, y2: 315 },
      ],
    },

    // ── FIG. 4: ZKPXD + ZKPTD ───────────────────────────────────────────────
    {
      id: "fig4",
      label: "FIG. 4",
      caption: "System 5 — ZKPXD-CR (Cross-Domain Federation)  |  System 6 — ZKPTD-CR (Temporal Decay Validity)",
      width: 900,
      height: 540,
      elements: [
        { type: "text", x: 450, y: 24, text: "FIG. 4 — ZK CROSS-DOMAIN PROOF (ZKPXD-CR) & ZK TEMPORAL DECAY PROOF (ZKPTD-CR)", fontSize: 10, bold: true, align: "center" },

        // ZKPXD left
        { type: "text", x: 210, y: 50, text: "System 5: ZKPXD-CR", fontSize: 10, bold: true, align: "center" },
        { type: "rect", x: 20,  y: 65, w: 390, h: 60, label: "Private: {domain_i identifiers} · {per-domain receipt sets L_{domain_i}} · {Acc_{domain_i}} · {normalization params N_i}\n— ALL HIDDEN from verifier —" },
        { type: "rect", x: 20,  y: 140, w: 185, h: 40, label: "Public: R_global\n(global Merkle root)" },
        { type: "rect", x: 225, y: 140, w: 185, h: 40, label: "Public: τ_global\n(global threshold)" },

        { type: "rect", x: 20,  y: 205, w: 390, h: 70, label:
          "Circuit C_ZKPXD:\n(1) ∀i ∀rⱼ∈L_{domain_i}: Merkle-verify(hash(rⱼ), pathⱼ, R_global)\n(2) ∀i: Acc_{domain_i} = ⊕{rⱼ ∈ L_{domain_i}}\n(3) Acc_global = ⊕_i N_i(Acc_{domain_i})\n(4) score(Acc_global) ≥ τ_global" },
        { type: "arrow", x1: 215, y1: 125, x2: 215, y2: 205 },

        { type: "rect", x: 80, y: 300, w: 250, h: 35, label: "Proof π_XD\nDomain identities hidden · counts hidden" },
        { type: "arrow", x1: 215, y1: 275, x2: 215, y2: 300 },

        // Divider
        { type: "line", x1: 445, y1: 40, x2: 445, y2: 500 },

        // ZKPTD right
        { type: "text", x: 675, y: 50, text: "System 6: ZKPTD-CR", fontSize: 10, bold: true, align: "center" },
        { type: "rect", x: 455, y: 65, w: 430, h: 60, label: "Private: {rᵢ} · {t_{e,i} emission timestamps} · {τ_{decay,i} half-lives}\n— Timestamps and half-lives HIDDEN —" },
        { type: "rect", x: 455, y: 140, w: 205, h: 40, label: "Public: R · τ\n(Merkle root · threshold)" },
        { type: "rect", x: 680, y: 140, w: 205, h: 40, label: "Public: t_now\n(committed composition time)" },

        { type: "rect", x: 455, y: 205, w: 430, h: 75, label:
          "Circuit C_ZKPTD:\n(1) ∀rᵢ: Merkle-verify(hash(rᵢ), pathᵢ, R)\n(2) r_{eff,i} = max(ε_hard, rᵢ.r · exp(−ln2/τ_{decay,i}·(t_now−t_{e,i})))\n(3) Acc_decayed = ⊕{(wᵢ, r_{eff,i})}\n(4) score(Acc_decayed) ≥ τ" },
        { type: "arrow", x1: 670, y1: 125, x2: 670, y2: 205 },

        { type: "rect", x: 520, y: 305, w: 310, h: 35, label: "Proof π_TD  ·  No timestamp disclosed  ·  t_now is public" },
        { type: "arrow", x1: 670, y1: 280, x2: 670, y2: 305 },
      ],
    },

    // ── FIG. 5: ZKPDG + ZKPMJ ────────────────────────────────────────────────
    {
      id: "fig5",
      label: "FIG. 5",
      caption: "System 7 — ZKPDG-CR (DAG Integrity)  |  System 8 — ZKPMJ-CR (Two-Party Joint Proof)",
      width: 900,
      height: 560,
      elements: [
        { type: "text", x: 450, y: 24, text: "FIG. 5 — ZK DAG INTEGRITY PROOF (ZKPDG-CR) & ZK MULTI-PARTY JOINT PROOF (ZKPMJ-CR)", fontSize: 10, bold: true, align: "center" },

        // ZKPDG left
        { type: "text", x: 210, y: 50, text: "System 7: ZKPDG-CR", fontSize: 10, bold: true, align: "center" },
        { type: "rect", x: 20, y: 65, w: 390, h: 50, label: "Private: {rᵢ} · {DAG adjacency edges (from_id, to_id)} · {topological order}\n— DAG topology and receipt IDs HIDDEN —" },
        { type: "rect", x: 20, y: 130, w: 190, h: 35, label: "Public: Merkle Root R" },
        { type: "rect", x: 220, y: 130, w: 190, h: 35, label: "Public: ε_hard (hard floor)" },

        { type: "rect", x: 20, y: 185, w: 390, h: 80, label:
          "Circuit C_ZKPDG:\n(1) ∀rᵢ: Merkle-verify(hash(rᵢ), pathᵢ, R)\n(2) DAG is acyclic [topological order witness]\n(3) ∀rᵢ: r_contaminated,i = min(rᵢ.r, min over ancestor floors)\n(4) ∀rᵢ: r_contaminated,i = rᵢ.reliability  [no contamination]" },
        { type: "arrow", x1: 215, y1: 115, x2: 215, y2: 185 },

        { type: "rect", x: 60, y: 290, w: 270, h: 40, label: "Proof π_DG\nDAG adjacency hidden · no edge disclosed\nPipeline architecture protected" },
        { type: "arrow", x1: 215, y1: 265, x2: 215, y2: 290 },

        { type: "rect", x: 20, y: 355, w: 390, h: 35, label: "Verifier: Verify(vk, π_DG, (R, ε_hard)) → 1\nLearns ONLY: no DAG contamination" },
        { type: "arrow", x1: 215, y1: 330, x2: 215, y2: 355 },

        // Divider
        { type: "line", x1: 445, y1: 40, x2: 445, y2: 520 },

        // ZKPMJ right
        { type: "text", x: 680, y: 50, text: "System 8: ZKPMJ-CR (Two-Party)", fontSize: 10, bold: true, align: "center" },

        { type: "rect", x: 455, y: 65, w: 185, h: 65, label: "Party A (private)\n(S_A, W_A, {r_{A,i}})\nR_A, τ_A (public)\n→ Partial proof π_A" },
        { type: "rect", x: 655, y: 65, w: 185, h: 65, label: "Party B (private)\n(S_B, W_B, {r_{B,i}})\nR_B, τ_B (public)\n→ Partial proof π_B" },

        { type: "text", x: 620, y: 145, text: "No sub-composite exchanged between A and B", fontSize: 8, align: "center" },

        { type: "rect", x: 500, y: 165, w: 340, h: 50, label: "Proof Aggregation Protocol\n(recursive SNARK or composed verification circuit)\nCompose π_A and π_B → π_joint" },
        { type: "arrow", x1: 548, y1: 130, x2: 580, y2: 165 },
        { type: "arrow", x1: 748, y1: 130, x2: 720, y2: 165 },

        { type: "rect", x: 520, y: 240, w: 300, h: 55, label: "Joint Proof π_joint\nAsserts: C_A ≥ τ_A AND C_B ≥ τ_B\nNeither party's score revealed\nNo trusted third party" },
        { type: "arrow", x1: 670, y1: 215, x2: 670, y2: 240 },

        { type: "rect", x: 455, y: 320, w: 430, h: 40, label: "Verifier: Verify(π_joint, (R_A, R_B, τ_A, τ_B)) → 1\nLearns ONLY: C_A ≥ τ_A AND C_B ≥ τ_B" },
        { type: "arrow", x1: 670, y1: 295, x2: 670, y2: 320 },
      ],
    },

    // ── FIG. 6: ZKPRM + ZKPSD-CR ─────────────────────────────────────────────
    {
      id: "fig6",
      label: "FIG. 6",
      caption: "System 9 — ZKPRM-CR (Regulatory Control Proof)  |  ZKPSD-CR Terminal Receipt",
      width: 900,
      height: 560,
      elements: [
        { type: "text", x: 450, y: 24, text: "FIG. 6 — ZK REGULATORY CONTROL PROOF (ZKPRM-CR) & ZKPSD-CR TERMINAL RECEIPT", fontSize: 10, bold: true, align: "center" },

        // ZKPRM left
        { type: "text", x: 210, y: 50, text: "System 9: ZKPRM-CR", fontSize: 10, bold: true, align: "center" },
        { type: "rect", x: 20,  y: 65, w: 390, h: 60, label: "Private: {rᵢ : (F,C) ∈ rᵢ.regulatoryControls}\n(matching receipts — count, content, IDs HIDDEN)\nAcc_{F,C} = ⊕{matching rᵢ}" },
        { type: "rect", x: 20,  y: 140, w: 185, h: 50, label: "Public: M_reg_hash\n(compliance manifest root)" },
        { type: "rect", x: 215, y: 140, w: 195, h: 50, label: "Public: (F,C) + τ_{F,C}\n(framework + control + threshold)" },

        { type: "rect", x: 20, y: 210, w: 390, h: 75, label:
          "Circuit C_ZKPRM:\n(1) ∀ matching rᵢ: (F,C) ∈ rᵢ.regulatoryControls\n    ∧ Merkle-verify(hash(rᵢ), pathᵢ, M_reg)\n(2) Acc_{F,C} = ⊕{matching rᵢ}\n(3) score(Acc_{F,C}) ≥ τ_{F,C}" },
        { type: "arrow", x1: 215, y1: 125, x2: 215, y2: 210 },

        { type: "rect", x: 60, y: 310, w: 270, h: 50, label: "Proof π_RM\nNo receipt for (F,C) disclosed\nCount of (F,C) receipts hidden\nOther controls' status hidden" },
        { type: "arrow", x1: 215, y1: 285, x2: 215, y2: 310 },

        { type: "rect", x: 20, y: 385, w: 390, h: 35, label: "Auditor: Verify(π_RM, (M_reg_hash, (F,C), τ_{F,C})) → 1\nLearns ONLY: control (F,C) satisfied ≥ τ_{F,C}" },
        { type: "arrow", x1: 215, y1: 360, x2: 215, y2: 385 },

        // Divider
        { type: "line", x1: 445, y1: 40, x2: 445, y2: 440 },

        // ZKPSD-CR right
        { type: "text", x: 680, y: 50, text: "ZKPSD-CR: ZK Proof Sovereignty Declaration", fontSize: 10, bold: true, align: "center" },

        { type: "rect", x: 455, y: 65, w: 420, h: 200, label: "" },
        { type: "text", x: 465, y: 78,  text: "ZKPSD-CR = SHA-256(", fontSize: 8, bold: true },
        { type: "text", x: 480, y: 92,  text: "ZKPGA-CR  (Global Score Proof receipt hash)", fontSize: 8 },
        { type: "text", x: 480, y: 106, text: "∥ ZKPPL-CR  (Policy Predicate receipt hash)", fontSize: 8 },
        { type: "text", x: 480, y: 120, text: "∥ ZKPRC-CR  (Range Proof receipt hash)", fontSize: 8 },
        { type: "text", x: 480, y: 134, text: "∥ ZKPFT-CR  (Floor Threshold receipt hash)", fontSize: 8 },
        { type: "text", x: 480, y: 148, text: "∥ ZKPXD-CR  (Cross-Domain receipt hash)", fontSize: 8 },
        { type: "text", x: 480, y: 162, text: "∥ ZKPTD-CR  (Temporal Decay receipt hash)", fontSize: 8 },
        { type: "text", x: 480, y: 176, text: "∥ ZKPDG-CR  (DAG Integrity receipt hash)", fontSize: 8 },
        { type: "text", x: 480, y: 190, text: "∥ ZKPMJ-CR  (Multi-Party Joint receipt hash)", fontSize: 8 },
        { type: "text", x: 480, y: 204, text: "∥ ZKPRM-CR  (Regulatory Control receipt hash)", fontSize: 8 },
        { type: "text", x: 480, y: 218, text: "∥ proving_key_hash ∥ verifying_key_hash ∥ circuit_id", fontSize: 8 },
        { type: "text", x: 465, y: 232, text: ")", fontSize: 8, bold: true },
        { type: "text", x: 465, y: 248, text: "Commits ZK system parameters: any party can verify", fontSize: 8 },
        { type: "text", x: 465, y: 261, text: "proof system soundness from public circuit + keys", fontSize: 8 },
      ],
    },
  ],
};

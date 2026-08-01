/**
 * Drawing spec — Patent 02 (Unified): Dual-Gate Edge Attestation System with Keyed
 * Codebook Round-Trip Authentication, Structural and Semantic Verification Tiers,
 * Severity-Dominated Trust Score, and Content-Addressable Formal-Property Receipt.
 *
 * 6 sheets matching applications/02-verigate-unified.md "Brief Description" + PART B.
 * Coordinates are normalized 0..100 (x across, y down).
 * All text routed through clampPt (≥ 9 pt) per 37 CFR 1.84.
 */
export default {
  slug: "02-verigate-unified",
  title:
    "DUAL-GATE EDGE ATTESTATION SYSTEM WITH KEYED CODEBOOK ROUND-TRIP\nAUTHENTICATION, STRUCTURAL AND SEMANTIC VERIFICATION TIERS,\nSEVERITY-DOMINATED TRUST SCORE, AND CONTENT-ADDRESSABLE FORMAL-PROPERTY RECEIPT",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-02",
  figures: [
    // ──────────────────────────────────────────────────────────────────────────
    // FIG. 1 — System overview block diagram (dual-gate architecture)
    // ──────────────────────────────────────────────────────────────────────────
    {
      n: 1,
      nodes: [
        {
          id: "env", x: 50, y: 7, w: 54, h: 10, shape: "roundrect", bold: true,
          text: "DECODED-PAYLOAD ENVELOPE\ncodebook ref · schema id · decoded fields\noptional: keyed codeword attestation",
        },
        {
          id: "ga", x: 22, y: 24, w: 36, h: 12,
          text: "GATE A — STRUCTURAL (7 checks)\ncodebook · schema · range · drift\ncorruption · consistency · CRTA",
        },
        {
          id: "gb", x: 78, y: 24, w: 36, h: 12,
          text: "GATE B — SEMANTIC (6 checks)\nZ-score · temporal coherence\nMerkle window · ratio · spike",
        },
        {
          id: "verd", x: 50, y: 43, w: 44, h: 11,
          text: "5-STATE COMBINED VERDICT\nVERIFIED · REJECTED · STRUCTURAL-FAULT\nSEMANTIC-ANOMALY · CONTESTED",
        },
        {
          id: "rel", x: 50, y: 59, w: 44, h: 9,
          text: "RELIABILITY MAPPING\nrᵢ ∈ [ε_hard, 1] · fail-closed collapse",
        },
        {
          id: "comb", x: 50, y: 72, w: 44, h: 9,
          text: "WEIGHTED LOG-DOMAIN COMBINER\nT = exp(Σwᵢ·ln rᵢ / Σwᵢ)  confidence = round(100·T)",
        },
        {
          id: "opm", x: 22, y: 86, w: 28, h: 10,
          text: "RUNTIME ASSERTION\nMODULE (OPM)\nmachine-proved bound",
        },
        {
          id: "sens", x: 60, y: 86, w: 28, h: 10,
          text: "SENSITIVITY TABLE\ncounterfactual lift\nadversarial duality",
        },
        {
          id: "rcpt", x: 50, y: 100, w: 56, h: 0,
          // receipt drawn as a draw rect below; node is invisible anchor
          text: "",
        },
      ],
      edges: [
        { from: "env", to: "ga" },
        { from: "env", to: "gb" },
        { from: "ga",  to: "verd", label: "Gate A verdict" },
        { from: "gb",  to: "verd", label: "Gate B verdict" },
        { from: "verd", to: "rel" },
        { from: "rel",  to: "comb" },
        { from: "comb", to: "opm" },
        { from: "comb", to: "sens" },
      ],
      draw: [
        // receipt box at bottom
        { op: "rect", x: 15, y: 98, w: 70, h: 11, round: true },
        { op: "text", x: 16, y: 100, w: 68, size: 9, bold: true, align: "center",
          text: "ATTESTATION RECEIPT  —  dual-gate verdicts · trust score · check results · formal-property fields · SHA-256 content digest" },
        // arrows into receipt
        { op: "arrow", x1: 22, y1: 96, x2: 32, y2: 98 },
        { op: "arrow", x1: 60, y1: 96, x2: 68, y2: 98 },
        // core tier box on right
        { op: "rect", x: 72, y: 72, w: 26, h: 20 },
        { op: "text", x: 73, y: 74, w: 24, size: 9, align: "center",
          text: "DEFERRED\nCORE TIER\nre-derives verdict\nindependently;\nno payload → fail closed" },
        { op: "arrow", x1: 50, y1: 104, x2: 85, y2: 92, dash: true,
          label: "uplink" },
      ],
    },

    // ──────────────────────────────────────────────────────────────────────────
    // FIG. 2 — Gate A structural verification flowchart
    // ──────────────────────────────────────────────────────────────────────────
    {
      n: 2,
      nodes: [
        { id: "s0", x: 50, y: 4, w: 50, h: 7, shape: "roundrect",
          text: "Intake decoded-payload envelope" },
        { id: "s1", x: 50, y: 14, w: 56, h: 7,
          text: "1. Codebook check  (unknown id → hard; wrong version → soft)" },
        { id: "s2", x: 50, y: 23, w: 56, h: 7,
          text: "2. Schema check  (unknown schema / missing required field / type mismatch → hard)" },
        { id: "s3", x: 50, y: 32, w: 56, h: 7,
          text: "3. Range check  (out-of-bounds / NaN / non-finite → hard; attach continuous margin m)" },
        { id: "s4", x: 50, y: 41, w: 56, h: 7,
          text: "4. Drift check  (decoded size outside declared window → soft; attach margin)" },
        { id: "s5", x: 50, y: 50, w: 56, h: 7,
          text: "5. Corruption check  (SHA-256 self-checksum mismatch → hard)" },
        { id: "s6", x: 50, y: 59, w: 56, h: 7,
          text: "6. Consistency check  (cross-field rule fires → configured severity)" },
        { id: "s7", x: 50, y: 68, w: 56, h: 8,
          text: "7. CRTA keyed round-trip check\n(tag mismatch → hard; absent attestation → info; unknown key → soft)" },
        { id: "s8", x: 50, y: 79, w: 54, h: 7,
          text: "Reliability mapping  rᵢ ∈ [ε_hard, 1]  (fail-closed collapse of non-finite rᵢ)" },
        { id: "s9", x: 50, y: 88, w: 50, h: 7,
          text: "Combine: T = exp(Σwᵢ·ln rᵢ / Σwᵢ);  confidence = round(100·T)" },
        { id: "s10", x: 50, y: 97, w: 52, h: 7, shape: "roundrect",
          text: "Gate A verdict  (worst severity → REJECTED / STRUCTURAL-FAULT / PASS)" },
      ],
      edges: [
        { from: "s0",  to: "s1"  },
        { from: "s1",  to: "s2"  },
        { from: "s2",  to: "s3"  },
        { from: "s3",  to: "s4"  },
        { from: "s4",  to: "s5"  },
        { from: "s5",  to: "s6"  },
        { from: "s6",  to: "s7"  },
        { from: "s7",  to: "s8"  },
        { from: "s8",  to: "s9"  },
        { from: "s9",  to: "s10" },
      ],
    },

    // ──────────────────────────────────────────────────────────────────────────
    // FIG. 3 — Gate B semantic verification flowchart + CONTESTED state
    // ──────────────────────────────────────────────────────────────────────────
    {
      n: 3,
      nodes: [
        { id: "b0", x: 50, y: 4, w: 50, h: 7, shape: "roundrect",
          text: "Intake decoded-payload envelope" },
        { id: "b1", x: 50, y: 14, w: 58, h: 8,
          text: "1. Universal intake normalizer\n(JSON: sorted-key SHA-256; CSV: auto-type per cell)" },
        { id: "b2", x: 50, y: 25, w: 58, h: 8,
          text: "2. Z-score engine  (per-field rolling 8-frame mean/σ;\nWARN at Z > 2.5; FAIL hard at Z > 6.0; INCONCLUSIVE < 3 frames)" },
        { id: "b3", x: 50, y: 36, w: 58, h: 8,
          text: "3. Temporal coherence  (auto-detect timestamp field;\nrolling 8-gap mean/σ; WARN at 3σ; uniform → PASS without Z)" },
        { id: "b4", x: 50, y: 47, w: 58, h: 8,
          text: "4. Sliding Merkle window root  (5-frame SHA-256 Merkle;\npartial window allowed; root → Gate B Layer 3 in receipt)" },
        { id: "b5", x: 50, y: 58, w: 58, h: 7,
          text: "5. Ratio stability  (rolling pair ratios; FAIL hard if deviation > 60%)" },
        { id: "b6", x: 50, y: 68, w: 58, h: 7,
          text: "6. Spike detection  (FAIL hard if field > 10× rolling mean)" },
        { id: "bd", x: 50, y: 78, w: 44, h: 11, shape: "diamond", size: 9,
          text: "Gate A\nverdict?" },
        { id: "bv", x: 22, y: 91, w: 28, h: 8,
          text: "Gate A PASS\n+ Gate B FAIL\n→ CONTESTED" },
        { id: "ba", x: 78, y: 91, w: 28, h: 8,
          text: "Gate A FAIL\n+ Gate B FAIL\n→ REJECTED" },
        { id: "bp", x: 50, y: 102, w: 28, h: 6,
          text: "Gate A PASS\n+ Gate B PASS\n→ VERIFIED" },
      ],
      edges: [
        { from: "b0", to: "b1" },
        { from: "b1", to: "b2" },
        { from: "b2", to: "b3" },
        { from: "b3", to: "b4" },
        { from: "b4", to: "b5" },
        { from: "b5", to: "b6" },
        { from: "b6", to: "bd" },
        { from: "bd", to: "bv", label: "A PASS / B FAIL" },
        { from: "bd", to: "ba", label: "A FAIL / B FAIL" },
        { from: "bd", to: "bp", label: "both PASS" },
      ],
    },

    // ──────────────────────────────────────────────────────────────────────────
    // FIG. 4 — CRTA keyed codeword round-trip check + codebook-substitution fault model
    // ──────────────────────────────────────────────────────────────────────────
    {
      n: 4,
      nodes: [
        {
          id: "enc", x: 18, y: 15, w: 28, h: 20,
          text: "ENCODER\ncodebook id=ami\nversion=v7\n\ntag = HMAC(key,\n{id,v7,bits,seq})",
        },
        {
          id: "link", x: 50, y: 15, w: 22, h: 20,
          text: "COMMUNICATION\nLINK\n\ncodeword bits B\n+ tag",
        },
        {
          id: "verA", x: 80, y: 5, w: 30, h: 20,
          text: "VERIFIER A\n(correct codebook v7)\n\ntag_v = HMAC(key,\n{id,v7,B,seq})\n\ntag_v == tag → ACCEPT",
        },
        {
          id: "verB", x: 80, y: 32, w: 30, h: 20,
          text: "VERIFIER B\n(drifted codebook v6)\n\ntag_v = HMAC(key,\n{id,v6,B,seq})\n\ntag_v ≠ tag → REJECT",
        },
      ],
      edges: [
        { from: "enc",  to: "link" },
        { from: "link", to: "verA", label: "correct match" },
        { from: "link", to: "verB", label: "version drift" },
      ],
      draw: [
        // shared key annotation
        { op: "rect", x: 38, y: 42, w: 26, h: 9, dash: true, round: true },
        { op: "text", x: 39, y: 44, w: 24, size: 9, align: "center",
          text: "SHARED SECRET KEY\n(provisioned out of band;\nnot on link)" },
        { op: "arrow", x1: 51, y1: 42, x2: 20, y2: 35, dash: true },
        { op: "arrow", x1: 51, y1: 42, x2: 80, y2: 25, dash: true },
        { op: "arrow", x1: 51, y1: 42, x2: 80, y2: 42, dash: true },
        // fault annotation
        { op: "rect", x: 10, y: 55, w: 80, h: 14, round: true },
        { op: "text", x: 12, y: 57, w: 76, size: 9, align: "center",
          text: "FAULT MODEL: Verifier B decodes bits B under v6 → payload P6 (structurally valid, incorrect).\nNon-keyed checksum / schema check PASSES P6. CRTA tag mismatch REJECTS P6.\nWithout CRTA, the wrong reading propagates." },
        // chained tag note
        { op: "rect", x: 10, y: 72, w: 80, h: 10, dash: true },
        { op: "text", x: 12, y: 74, w: 76, size: 9,
          text: "CHAINED-TAG EMBODIMENT:  tag_N = HMAC(key, {id, ver, bits_N, seq_N, prevTag: tag_{N−1}})\nDetects insertion, deletion, and replay of codeword blocks." },
      ],
    },

    // ──────────────────────────────────────────────────────────────────────────
    // FIG. 5 — Reliability mapping chart + severity-gating inset
    // ──────────────────────────────────────────────────────────────────────────
    {
      n: 5,
      draw: [
        { op: "text", x: 8, y: 4, w: 84, size: 9, bold: true, align: "center",
          text: "RELIABILITY MAPPING  rᵢ ∈ [ε_hard, 1]" },
        // main axis
        { op: "arrow", x1: 18, y1: 80, x2: 68, y2: 80 },
        { op: "arrow", x1: 18, y1: 80, x2: 18, y2: 16 },
        { op: "text", x: 22, y: 87, w: 44, size: 9, align: "center",
          text: "pass-comfort margin m  (0 → 1)" },
        { op: "text", x: 1, y: 42, w: 15, size: 9, align: "right", text: "rᵢ" },
        // horizontal gridlines
        { op: "line", x1: 16, y1: 22, x2: 18, y2: 22 },
        { op: "text", x: 1, y: 19, w: 14, size: 9, align: "right", text: "1.0" },
        { op: "line", x1: 16, y1: 30, x2: 18, y2: 30, dash: true },
        { op: "text", x: 1, y: 27, w: 14, size: 9, align: "right", text: "ρ_floor\n0.85" },
        { op: "line", x1: 16, y1: 50, x2: 18, y2: 50, dash: true },
        { op: "text", x: 1, y: 47, w: 14, size: 9, align: "right", text: "ε_soft\n0.5" },
        { op: "line", x1: 16, y1: 76, x2: 18, y2: 76, dash: true },
        { op: "text", x: 1, y: 72, w: 14, size: 9, align: "right", text: "ε_hard\n1e-4" },
        // continuous-margin line: ρ_floor + (1-ρ_floor)·m
        { op: "line", x1: 18, y1: 30, x2: 66, y2: 22 },
        { op: "text", x: 20, y: 18, w: 36, size: 9, ital: true,
          text: "passing continuous:\nρ_floor + (1−ρ_floor)·m" },
        // binary identity dot
        { op: "ellipse", cx: 66, cy: 22, rx: 1.2, ry: 1.5 },
        { op: "text", x: 56, y: 17, w: 22, size: 9, align: "right",
          text: "passing binary\n→ 1" },
        // soft-fail dot
        { op: "ellipse", cx: 32, cy: 50, rx: 1.2, ry: 1.5 },
        { op: "text", x: 34, y: 47, w: 28, size: 9, text: "failed soft → ε_soft" },
        // hard-fail dot
        { op: "ellipse", cx: 32, cy: 76, rx: 1.2, ry: 1.5 },
        { op: "text", x: 34, y: 72, w: 28, size: 9, text: "failed hard → ε_hard" },
        // fail-closed collapse arrow
        { op: "arrow", x1: 55, y1: 38, x2: 55, y2: 74 },
        { op: "text", x: 38, y: 36, w: 30, size: 9, ital: true,
          text: "non-finite rᵢ:\nfail-closed → ε_hard" },

        // ── SEVERITY-GATING INSET (right side) ───────────────────────────────
        { op: "rect", x: 72, y: 14, w: 26, h: 60 },
        { op: "text", x: 73, y: 16, w: 24, size: 9, bold: true, align: "center",
          text: "SEVERITY GATING INSET" },
        // inset axes
        { op: "arrow", x1: 76, y1: 68, x2: 96, y2: 68 },
        { op: "arrow", x1: 76, y1: 68, x2: 76, y2: 22 },
        { op: "text", x: 78, y: 73, w: 18, size: 9, align: "center",
          text: "other checks" },
        { op: "text", x: 73, y: 40, w: 2, size: 9, text: "T" },
        // rising curve (no hard fail)
        { op: "curve", pts: [[76, 58], [82, 48], [88, 36], [96, 26]] },
        { op: "text", x: 85, y: 26, w: 14, size: 9, ital: true, text: "no hard\nfail" },
        // bound line under one hard fail
        { op: "line", x1: 76, y1: 63, x2: 96, y2: 63, dash: true },
        { op: "text", x: 74, y: 58, w: 24, size: 9, align: "center",
          text: "T ≤ ε_hard^(wⱼ/Σwᵢ)\none hard fail bounds T\nby construction" },
      ],
    },

    // ──────────────────────────────────────────────────────────────────────────
    // FIG. 6 — Attestation receipt structure
    // ──────────────────────────────────────────────────────────────────────────
    {
      n: 6,
      draw: [
        { op: "text", x: 8, y: 3, w: 84, size: 9, bold: true, align: "center",
          text: "ATTESTATION RECEIPT STRUCTURE" },
        // outer body box
        { op: "rect", x: 10, y: 7, w: 80, h: 72, round: true },
        { op: "text", x: 12, y: 9, w: 76, size: 9, bold: true,
          text: "receipt body  (stable-key-order canonical JSON)" },
        // row 1
        { op: "rect", x: 13, y: 14, w: 24, h: 6, text: "receiptId", size: 9 },
        { op: "rect", x: 40, y: 14, w: 24, h: 6, text: "contractVersion", size: 9 },
        { op: "rect", x: 67, y: 14, w: 20, h: 6, text: "issuedAt", size: 9 },
        // row 2
        { op: "rect", x: 13, y: 21, w: 38, h: 6, text: "inputHash  (SHA-256 of canonical envelope)", size: 9 },
        { op: "rect", x: 54, y: 21, w: 33, h: 6, text: "codebookVersion", size: 9 },
        // row 3 — gate verdicts
        { op: "rect", x: 13, y: 28, w: 24, h: 6, text: "gateAVerdict", size: 9 },
        { op: "rect", x: 40, y: 28, w: 24, h: 6, text: "gateBVerdict", size: 9 },
        { op: "rect", x: 67, y: 28, w: 20, h: 6, text: "combinedVerdict\n(5-state)", size: 9 },
        // row 4 — checks
        { op: "rect", x: 13, y: 35, w: 74, h: 6,
          text: "checksRun[ ]  —  per-check: { checkId · outcome · severity · margin · detail } (both gates)", size: 9 },
        // row 5
        { op: "rect", x: 13, y: 42, w: 24, h: 6, text: "trustScore", size: 9 },
        { op: "rect", x: 40, y: 42, w: 24, h: 6, text: "confidence  (0–100)", size: 9 },
        { op: "rect", x: 67, y: 42, w: 20, h: 6, text: "latencyMicros\nwithinBudget", size: 9 },
        // formal-property fields group
        { op: "rect", x: 13, y: 49, w: 74, h: 26 },
        { op: "text", x: 15, y: 51, w: 70, size: 9, bold: true, ital: true,
          text: "formal-property fields" },
        { op: "rect", x: 15, y: 55, w: 70, h: 6,
          text: "provedProperties[ ]  —  proved-property identifiers applying to every trust-score computation", size: 9 },
        { op: "rect", x: 15, y: 62, w: 70, h: 6,
          text: "formalAssertions[ ]  —  per hard-failed check: theorem id · assertedBound · observedValue · passed", size: 9 },
        { op: "rect", x: 15, y: 69, w: 70, h: 5,
          text: "checkSensitivity[ ]  —  per check: liftFactor · recoveredConfidence · gradient · adversarialDual flag", size: 9 },
        // arrow to digest
        { op: "arrow", x1: 50, y1: 79, x2: 50, y2: 84 },
        // digest box
        { op: "rect", x: 18, y: 84, w: 64, h: 8, round: true, bold: true,
          text: "digest  =  SHA-256( canonical( receipt body ) )", size: 9 },
        // honest caption
        { op: "text", x: 10, y: 95, w: 80, size: 9, ital: true, align: "center",
          text: "Content-addressable, tamper-EVIDENT; NOT tamper-proof (non-keyed — forgeable by a party who rewrites the body)." },
      ],
    },
  ],
};

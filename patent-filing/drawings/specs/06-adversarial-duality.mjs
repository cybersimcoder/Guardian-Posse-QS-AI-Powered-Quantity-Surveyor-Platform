/**
 * Drawing spec — Patent 06: Adversarial-Verifier Duality (VTS Sensitivity Analysis).
 * Figures match applications/06-adversarial-duality.md "Brief Description" + PART B (4 sheets).
 * Coordinates are normalized 0..100 (x across the sheet, y down). See
 * patent-filing/drawings/README.md for the schema.
 */
export default {
  slug: "06-adversarial-duality",
  title:
    "SYSTEM AND METHOD FOR COMPUTING A MACHINE-PROVED PER-CHECK SENSITIVITY TABLE IMPLEMENTING ADVERSARIAL-VERIFIER DUALITY FOR A WEIGHTED-GEOMETRIC-MEAN EVIDENCE COMBINER AND EMBEDDING THE TABLE IN A CRYPTOGRAPHICALLY ATTESTED VERIFICATION RECEIPT",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-06",
  figures: [
    // FIG. 1 — system block diagram
    {
      n: 1,
      nodes: [
        { id: "checks", x: 22, y: 12, w: 36, h: 14, shape: "roundrect",
          text: "PER-CHECK INPUTS\nweights wᵢ > 0\nreliabilities rᵢ ∈ [ε_hard, 1]" },
        { id: "policy", x: 72, y: 12, w: 40, h: 14, shape: "roundrect",
          text: "WEIGHT POLICY\nε_hard, ε_soft, ρ_floor\nW = Σwᵢ" },
        { id: "comb", x: 28, y: 36, w: 40, h: 16,
          text: "EVIDENCE COMBINER\nT = exp(Σ wᵢ·ln rᵢ / Σ wᵢ)\nconfidence = round(100·T)" },
        { id: "sens", x: 74, y: 38, w: 40, h: 18,
          text: "SENSITIVITY ANALYSIS\nMODULE\ngradient (passing) /\nliftFactor (failing) per check" },
        { id: "proof", x: 22, y: 64, w: 38, h: 18, shape: "cylinder",
          text: "FORMAL PROOF STORE\nvts_lift_factor\nvts_adversarial_optimal\nvts_dual_symmetry" },
        { id: "rcpt", x: 74, y: 66, w: 40, h: 18,
          text: "RECEIPT GENERATOR\ncheckSensitivity table +\ntrust score + verdict +\nproved-property identifiers" },
        { id: "digest", x: 74, y: 90, w: 40, h: 9, shape: "roundrect", bold: true,
          text: "digest over canonical serialization covers table" },
      ],
      edges: [
        { from: "checks", to: "comb" },
        { from: "policy", to: "comb", dash: true },
        { from: "policy", to: "sens", dash: true },
        { from: "comb", to: "sens", label: "T, confidence" },
        { from: "sens", to: "rcpt" },
        { from: "proof", to: "rcpt", label: "theorem ids" },
        { from: "rcpt", to: "digest" },
      ],
    },
    // FIG. 2 — per-check sensitivity computation flowchart
    {
      n: 2,
      nodes: [
        { id: "s1", x: 50, y: 8, w: 50, h: 9, shape: "roundrect",
          text: "For each check i: read wᵢ, rᵢ, weightShare = wᵢ/Σw" },
        { id: "d", x: 50, y: 26, w: 38, h: 14, shape: "diamond", size: 8.5,
          text: "check passed ?" },
        { id: "pass", x: 24, y: 50, w: 40, h: 18,
          text: "GRADIENT TYPE\nr = ρ_floor + (1−ρ_floor)·m\n∂conf/∂m ≈\n100·T·(wᵢ/Σw)·(1−ρ_floor)/r" },
        { id: "fail", x: 76, y: 50, w: 40, h: 18,
          text: "COUNTERFACTUAL LIFT\nε = soft? ε_soft : ε_hard\nliftFactor = ε^(−wⱼ/Σw)\nrecoveredConfidence ≈\nmin(100, round(conf·liftFactor))" },
        { id: "rec", x: 50, y: 74, w: 56, h: 10,
          text: "Emit record { checkId, passed, weight, weightShare,\nsensitivityType, sensitivityValue, recoveredConfidence, detail }" },
        { id: "sort", x: 50, y: 91, w: 60, h: 9, shape: "roundrect", bold: true,
          text: "Sort failing-first by descending liftFactor, then passing by descending gradient" },
      ],
      edges: [
        { from: "s1", to: "d" },
        { from: "d", to: "pass", label: "YES" },
        { from: "d", to: "fail", label: "NO" },
        { from: "pass", to: "rec" },
        { from: "fail", to: "rec" },
        { from: "rec", to: "sort" },
      ],
    },
    // FIG. 3 — adversarial-verifier duality
    {
      n: 3,
      nodes: [
        { id: "cfg", x: 50, y: 9, w: 60, h: 10, shape: "roundrect", bold: true,
          text: "Weight configuration: w₁ < w₂  (others at r = 1),  ε < 1" },
        { id: "f1", x: 24, y: 32, w: 38, h: 16,
          text: "Fail check 1 (weight w₁)\nT₁ = ε^(w₁/Σw)" },
        { id: "f2", x: 76, y: 32, w: 38, h: 16,
          text: "Fail check 2 (weight w₂)\nT₂ = ε^(w₂/Σw)" },
        { id: "cmp", x: 50, y: 54, w: 52, h: 10, bold: true,
          text: "T₂ = ε^(w₂/Σw) < ε^(w₁/Σw) = T₁\n(higher weight → lower trust score)" },
        { id: "target", x: 50, y: 78, w: 56, h: 16, bold: true,
          text: "MAXIMUM-WEIGHT CHECK (argmax wᵢ)\n= adversary's optimal attack target\n= verifier's highest-value repair" },
      ],
      edges: [
        { from: "cfg", to: "f1" },
        { from: "cfg", to: "f2" },
        { from: "f1", to: "cmp" },
        { from: "f2", to: "cmp" },
        { from: "cmp", to: "target", label: "coincide" },
      ],
      draw: [
        { op: "text", x: 14, y: 88, w: 72, size: 8.5, ital: true, align: "center",
          text: "By vts_adversarial_optimal and vts_dual_symmetry the attack ranking and the repair ranking are the identical ordering: one weight configuration is simultaneously a threat model and a repair-priority specification." },
      ],
    },
    // FIG. 4 — attestation receipt diagram
    {
      n: 4,
      nodes: [
        { id: "rcpt", x: 50, y: 10, w: 70, h: 11, shape: "roundrect", bold: true,
          text: "CONTENT-ADDRESSABLE ATTESTATION RECEIPT (canonical serialization)" },
      ],
      draw: [
        { op: "rect", x: 14, y: 22, w: 72, h: 46, round: false },
        { op: "text", x: 16, y: 24, w: 68, size: 9, bold: true,
          text: "checkSensitivity (digest-covered field)" },
        { op: "line", x1: 14, y1: 30, x2: 86, y2: 30 },
        { op: "text", x: 16, y: 31.5, w: 68, size: 8.5, bold: true,
          text: "checkId | passed | weight | weightShare | type | value | recoveredConf" },
        { op: "line", x1: 14, y1: 37, x2: 86, y2: 37 },
        { op: "text", x: 16, y: 38.5, w: 68, size: 8.5,
          text: "chk-3   |  no   |   5    |   0.625    | lift |  ≈11.5 |   100   (max-weight → ranked first)" },
        { op: "text", x: 16, y: 44, w: 68, size: 8.5,
          text: "chk-2   |  no   |   2    |   0.250    | lift |  ≈ 2.6 |    23" },
        { op: "text", x: 16, y: 49.5, w: 68, size: 8.5,
          text: "chk-1   |  yes  |   1    |   0.125    | grad |  ≈ ..  |    —" },
        { op: "line", x1: 14, y1: 56, x2: 86, y2: 56 },
        { op: "text", x: 16, y: 57.5, w: 68, size: 8.5,
          text: "trustScore T   |   verdict   |   provedProperties: [vts_lift_factor," },
        { op: "text", x: 16, y: 62.5, w: 68, size: 8.5,
          text: "vts_adversarial_optimal, vts_dual_symmetry]" },
        { op: "arrow", x1: 50, y1: 68, x2: 50, y2: 76 },
        { op: "rect", x: 22, y: 76, w: 56, h: 11, round: true },
        { op: "text", x: 22, y: 79.5, w: 56, size: 9, bold: true, align: "center",
          text: "digest = H(canonical receipt body)" },
        { op: "text", x: 14, y: 90, w: 72, size: 8.5, ital: true, align: "center",
          text: "The digest covers the embedded checkSensitivity table, making the formally-backed priority ranking auditable and tamper-evident alongside the trust score and verdict." },
      ],
    },
  ],
};

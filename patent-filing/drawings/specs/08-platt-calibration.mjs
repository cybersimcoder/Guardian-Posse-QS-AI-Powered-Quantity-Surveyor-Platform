/**
 * Drawing spec — Patent 08: Runtime confidence-calibration pipeline for a
 * multi-pass AI verification engine (Platt-form calibration with machine-checked
 * boundedness, monotonicity, and conservatism).
 * Figures match applications/08-platt-calibration.md "Brief Description" + PART B
 * (5 sheets). Coordinates are normalized 0..100 (x across the sheet, y down).
 * See patent-filing/drawings/README.md for the schema.
 */
export default {
  slug: "08-platt-calibration",
  title:
    "RUNTIME CONFIDENCE-CALIBRATION PIPELINE FOR A MULTI-PASS ARTIFICIAL-INTELLIGENCE VERIFICATION ENGINE ASSERTING MACHINE-CHECKED MONOTONICITY, BOUNDEDNESS, AND CONSERVATISM PROPERTIES",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-08",
  figures: [
    // FIG. 1 — system block diagram
    {
      n: 1,
      nodes: [
        { id: "eng", x: 50, y: 10, w: 74, h: 13, bold: true,
          text: "MULTI-PASS VERIFICATION ENGINE\ndrafting pass (candidate thesis) + one or more independent auditing passes" },
        { id: "raw", x: 50, y: 27, w: 58, h: 9, shape: "roundrect",
          text: "raw confidence r ∈ [0, 100]  (model self-report, treated as untrusted)" },
        { id: "cap", x: 50, y: 44, w: 66, h: 12,
          text: "DETERMINISTIC RECONCILIATION (CAP) LAYER\nc ← min(c, cap_value) per triggered audit outcome (can only lower c)" },
        { id: "cal", x: 50, y: 61, w: 66, h: 12,
          text: "SIGMOIDAL CALIBRATION STAGE\ncalibrated(x) = σ(A·x + B),  σ(z) = 1 / (1 + exp(−z))" },
        { id: "fit", x: 89, y: 61, w: 20, h: 12, shape: "cylinder",
          text: "loaded fit\n(A, B)" },
        { id: "gate", x: 50, y: 78, w: 66, h: 11,
          text: "TRUSTWORTHINESS GATE\ncalibrated value if fit trustworthy, else raw (labeled uncalibrated)" },
        { id: "out", x: 50, y: 93, w: 74, h: 10, shape: "roundrect",
          text: "OUTPUT: confidence + indication that boundedness, monotonicity (under A>0), and cap-conservatism are machine-checked" },
      ],
      edges: [
        { from: "eng", to: "raw" },
        { from: "raw", to: "cap" },
        { from: "cap", to: "cal" },
        { from: "cal", to: "gate" },
        { from: "fit", to: "cal", dash: true },
        { from: "gate", to: "out" },
      ],
    },
    // FIG. 2 — runtime cap-then-calibrate flowchart
    {
      n: 2,
      nodes: [
        { id: "s1", x: 50, y: 7, w: 56, h: 8, shape: "roundrect",
          text: "Obtain raw confidence r from verification engine" },
        { id: "s2", x: 50, y: 18, w: 56, h: 8,
          text: "Clamp: c ← clamp(r) = max(0, min(100, round(r)))" },
        { id: "s3", x: 50, y: 30, w: 64, h: 9,
          text: "Apply caps in sequence: c ← min(c, cap_value) for each triggered audit outcome" },
        { id: "s4", x: 50, y: 42, w: 40, h: 8,
          text: "Re-clamp c to [0, 100]" },
        { id: "d", x: 50, y: 57, w: 44, h: 16, shape: "diamond", size: 8.5,
          text: "loaded fit present and trustworthy ?" },
        { id: "cal", x: 25, y: 79, w: 38, h: 11,
          text: "Map through calibration:\ncalibrated = σ(A·x + B)" },
        { id: "raw", x: 75, y: 79, w: 38, h: 11,
          text: "Pass capped c through;\nlabel result \"uncalibrated\"" },
        { id: "out", x: 50, y: 94, w: 74, h: 9, shape: "roundrect",
          text: "Output with indication: bounded in (0,1), monotone under A>0, caps conservative — machine-checked" },
      ],
      edges: [
        { from: "s1", to: "s2" },
        { from: "s2", to: "s3" },
        { from: "s3", to: "s4" },
        { from: "s4", to: "d" },
        { from: "d", to: "cal", label: "YES" },
        { from: "d", to: "raw", label: "NO" },
        { from: "cal", to: "out" },
        { from: "raw", to: "out" },
      ],
    },
    // FIG. 3 — the three machine-checked properties (sigmoid curve + cap chain)
    {
      n: 3,
      draw: [
        { op: "text", x: 4, y: 2, w: 92, size: 9, bold: true, align: "center",
          text: "CAL1 (bounded): 0 < σ(z) < 1      CAL2 (monotone, A>0): x < y ⟹ σ(A·x+B) < σ(A·y+B)" },
        // axes for the logistic / sigmoid plot
        { op: "line", x1: 20, y1: 12, x2: 20, y2: 52 },
        { op: "line", x1: 20, y1: 52, x2: 70, y2: 52 },
        // asymptote lines σ=1 and σ=0
        { op: "line", x1: 20, y1: 14, x2: 70, y2: 14, dash: true },
        { op: "line", x1: 20, y1: 52, x2: 70, y2: 52, dash: false },
        // sigmoid curve σ(z) = 1/(1+exp(−z)), strictly increasing
        { op: "curve", pts: [
          [20, 49.5], [26, 48], [31, 45.5], [36, 41], [40, 36], [43, 32],
          [46, 28], [51, 23], [56, 18.5], [62, 15.5], [70, 14.5],
        ] },
        // axis labels
        { op: "text", x: 13, y: 11, w: 6, size: 8.5, align: "right", text: "1" },
        { op: "text", x: 13, y: 49, w: 6, size: 8.5, align: "right", text: "0" },
        { op: "text", x: 8, y: 28, w: 10, size: 9, align: "right", text: "σ(z)" },
        { op: "text", x: 36, y: 53.5, w: 30, size: 8.5, align: "left", text: "z = A·x + B" },
        { op: "text", x: 50, y: 40, w: 24, size: 8.5, align: "left",
          text: "σ(z) =\n1/(1+exp(−z))" },
        // CAL3 — cap conservatism
        { op: "text", x: 4, y: 62, w: 92, size: 9, bold: true, align: "center",
          text: "CAL3 (conservative): min(raw, cap) ≤ raw — each cap, and any sequence of caps, can only lower confidence" },
        { op: "rect", x: 10, y: 72, w: 20, h: 11, text: "raw\nc = 90" },
        { op: "arrow", x1: 30, y1: 77.5, x2: 39, y2: 77.5 },
        { op: "rect", x: 39, y: 72, w: 22, h: 11, text: "min(90, 84)\n= 84" },
        { op: "arrow", x1: 61, y1: 77.5, x2: 70, y2: 77.5 },
        { op: "rect", x: 70, y: 72, w: 22, h: 11, text: "min(84, 80)\n= 80" },
        { op: "text", x: 4, y: 88, w: 92, size: 8.5, ital: true, align: "center",
          text: "80 ≤ 84 ≤ 90 — composition of caps preserves ≤ raw (cap-then-calibrate, never calibrate-then-cap)." },
      ],
    },
    // FIG. 4 — offline fitting of (A, B) and deterministic runtime load
    {
      n: 4,
      nodes: [
        { id: "ds", x: 50, y: 13, w: 60, h: 15, shape: "cylinder",
          text: "Labeled evaluation set\n{ (x, outcome) } pairs\nx = capped raw confidence; outcome = did verdict match?" },
        { id: "fit", x: 50, y: 41, w: 76, h: 18,
          text: "Regularized maximum-likelihood logistic fit (OFFLINE)\nNewton's method on the negative log-likelihood\nsmoothed targets t⁺=(N⁺+1)/(N⁺+2), t⁻=1/(N⁻+2)\nL2 regularization λ = 1e-6; backtracking line search" },
        { id: "ser", x: 50, y: 67, w: 64, h: 14,
          text: "Serialized fit file\n(A, B, n, positives, trustworthy,\nscore range, mean training log-loss)" },
        { id: "load", x: 50, y: 89, w: 60, h: 10, shape: "roundrect",
          text: "Deterministic runtime load — no live model call, no clock" },
      ],
      edges: [
        { from: "ds", to: "fit" },
        { from: "fit", to: "ser" },
        { from: "ser", to: "load" },
      ],
    },
    // FIG. 5 — optional content-addressed configuration identifier
    {
      n: 5,
      nodes: [
        { id: "p1", x: 30, y: 11, w: 36, h: 13,
          text: "Fit #1: (A₁, B₁)\nn, positives, trustworthy" },
        { id: "p2", x: 70, y: 11, w: 36, h: 13,
          text: "Fit #2: (A₂, B₂)\nn, positives, trustworthy" },
        { id: "c1", x: 30, y: 36, w: 36, h: 14,
          text: "Canonical serialization of effective configuration (incl. A₁, B₁)" },
        { id: "c2", x: 70, y: 36, w: 36, h: 14,
          text: "Canonical serialization of effective configuration (incl. A₂, B₂)" },
        { id: "h1", x: 30, y: 61, w: 36, h: 13,
          text: "Content-addressed identifier\nid₁ = hash( · )" },
        { id: "h2", x: 70, y: 61, w: 36, h: 13,
          text: "Content-addressed identifier\nid₂ = hash( · )" },
      ],
      edges: [
        { from: "p1", to: "c1" },
        { from: "c1", to: "h1" },
        { from: "p2", to: "c2" },
        { from: "c2", to: "h2" },
        { from: "h1", to: "h2", arrow: "none", label: "id₁ ≠ id₂" },
      ],
      draw: [
        { op: "text", x: 8, y: 80, w: 84, size: 8.5, ital: true, align: "center",
          text: "Different fit → different canonical serialization → different identifier (id₁ ≠ id₂). Tamper-evident under the hypothesis that the hash is collision-resistant and under a single-writer provenance discipline; not tamper-proof. This embodiment is optional." },
      ],
    },
  ],
};

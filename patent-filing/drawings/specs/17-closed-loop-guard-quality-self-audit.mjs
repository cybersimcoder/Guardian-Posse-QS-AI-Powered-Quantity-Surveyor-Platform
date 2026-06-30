/**
 * Drawing spec — Patent 17: Closed-Loop Guard-Quality Self-Audit.
 * Figures match applications/17-closed-loop-guard-quality-self-audit.md "Brief Description" (4 sheets).
 * Coordinates normalized 0..100. See drawings/README.md.
 */
export default {
  slug: "17-closed-loop-guard-quality-self-audit",
  title:
    "TRADE-GOVERNANCE SYSTEM THAT COMPUTES A COMPOSITE GUARD-QUALITY HEALTH SCORE FROM HETEROGENEOUS GUARD PILLARS WITH AN INSUFFICIENT-DATA EXCLUSION RULE AND CONSERVATIVE COMPOSITES, AND FEEDS A VETO-PRECISION PILLAR BACK AS THE CONTROL INPUT THAT ADJUSTS THE VETO'S OWN THRESHOLDS",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-17",
  figures: [
    // FIG. 1 — three pillars -> exclusion-aware mean -> 0..1 health
    {
      n: 1,
      nodes: [
        { id: "p1", x: 20, y: 18, w: 34, h: 14, shape: "rect", size: 8.5,
          text: "VETO-PRECISION pillar\ncorrect / (correct + miss)" },
        { id: "p2", x: 50, y: 18, w: 34, h: 14, shape: "rect", size: 8.5,
          text: "RECONCILIATION pillar\nquorum coverage × (1 − force-close ratio)" },
        { id: "p3", x: 80, y: 18, w: 34, h: 14, shape: "rect", size: 8.5,
          text: "DETERMINISM pillar\nmin(chain-integrity, replay-reproduction)" },
        { id: "mean", x: 50, y: 50, w: 72, h: 13, shape: "rect", bold: true, size: 8.5,
          text: "EXCLUSION-AWARE MEAN of available pillars" },
        { id: "score", x: 50, y: 75, w: 52, h: 10, shape: "roundrect", bold: true, size: 9,
          text: "GUARD-QUALITY HEALTH SCORE ∈ [0,1]" },
      ],
      edges: [
        { from: "p1", to: "mean" },
        { from: "p2", to: "mean" },
        { from: "p3", to: "mean" },
        { from: "mean", to: "score" },
      ],
    },
    // FIG. 2 — pillar definitions
    {
      n: 2,
      draw: [
        { op: "text", x: 5, y: 6, w: 90, align: "center", size: 9.5, bold: true,
          text: "Pillar definitions (each conservative; insufficient-data pillar excluded)" },
        { op: "rect", x: 8, y: 18, w: 84, h: 12,
          text: "VETO PRECISION  =  correct / (correct + miss)   over resolved counterfactual records", size: 8.5 },
        { op: "rect", x: 8, y: 36, w: 84, h: 12,
          text: "RECONCILIATION QUALITY  =  multi-source quorum coverage  ×  (1 − force-close ratio)", size: 8.5 },
        { op: "rect", x: 8, y: 54, w: 84, h: 12,
          text: "DETERMINISM  =  min( chain-integrity rate , replay-reproduction rate )", size: 8.5 },
        { op: "text", x: 8, y: 72, w: 84, align: "center", size: 8.5, ital: true,
          text: "min(...) and (1 − ratio) make each composite conservative — a single weak component cannot be averaged away." },
      ],
    },
    // FIG. 3 — loop closure
    {
      n: 3,
      nodes: [
        { id: "health", x: 50, y: 10, w: 60, h: 10, shape: "rect", size: 8.5,
          text: "GUARD-QUALITY HEALTH SCORE\n(operator-facing observable)" },
        { id: "pill", x: 50, y: 31, w: 56, h: 11, shape: "rect", bold: true, size: 8.5,
          text: "VETO-PRECISION pillar\nrouted back as control input" },
        { id: "cal", x: 50, y: 53, w: 56, h: 11, shape: "rect", size: 8.5,
          text: "CALIBRATION → adjust entry veto's\nsuppression thresholds" },
        { id: "veto", x: 50, y: 75, w: 56, h: 11, shape: "rect", size: 8.5,
          text: "ENTRY VETO\n(future suppressions)" },
      ],
      edges: [
        { from: "health", to: "pill" },
        { from: "pill", to: "cal" },
        { from: "cal", to: "veto" },
        { from: "veto", to: "pill", dash: true, label: "new resolved records", points: [[90, 80], [90, 31]] },
      ],
    },
    // FIG. 4 — insufficient-data exclusion
    {
      n: 4,
      draw: [
        { op: "text", x: 5, y: 6, w: 90, align: "center", size: 9.5, bold: true,
          text: "Insufficient-data exclusion: a null pillar is OMITTED from numerator AND denominator" },
        { op: "rect", x: 12, y: 22, w: 22, h: 12, text: "pillar A\n= 0.80", size: 8.5 },
        { op: "rect", x: 39, y: 22, w: 22, h: 12, text: "pillar B\n= null\n(too few data)", size: 8 },
        { op: "rect", x: 66, y: 22, w: 22, h: 12, text: "pillar C\n= 0.60", size: 8.5 },
        { op: "text", x: 8, y: 44, w: 84, align: "center", size: 9, bold: true,
          text: "score = (0.80 + 0.60) / 2 = 0.70     ← B excluded, not scored as 0" },
        { op: "text", x: 8, y: 58, w: 84, align: "center", size: 9, ital: true,
          text: "If B were forced to 0: (0.80 + 0 + 0.60)/3 = 0.467 — a false penalty for missing data." },
        { op: "text", x: 8, y: 74, w: 84, align: "center", size: 8.5,
          text: "the overall score is the mean of ONLY the available pillars" },
      ],
    },
  ],
};

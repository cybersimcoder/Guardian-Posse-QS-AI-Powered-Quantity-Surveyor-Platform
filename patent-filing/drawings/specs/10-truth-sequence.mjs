/**
 * Drawing spec — Patent 10: Cohort Fitness Scoring (Truth Sequence).
 * Figures match applications/10-truth-sequence.md "Brief Description" + PART B (5 sheets).
 * Coordinates are normalized 0..100 (x across the sheet, y down). See
 * patent-filing/drawings/README.md for the schema.
 */
export default {
  slug: "10-truth-sequence",
  title:
    "COHORT FITNESS SCORING SYSTEM COMPUTING A SEQUENCE-LEVEL SIZE-NORMALIZED METRIC FROM A WORTHY-EVIDENCE CELL FRACTION, A RECENCY-DECAY FACTOR, A BEHAVIOR-COST RECIPROCAL, AND A REPLY INDICATOR OVER A RECRUITER OUTREACH LEDGER",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-10",
  figures: [
    // FIG. 1 — system block diagram
    {
      n: 1,
      nodes: [
        { id: "msg", x: 28, y: 11, w: 40, h: 15, shape: "cylinder",
          text: "OUTREACH-MESSAGE RECORDS\n{sentAt, replied, creditCost}" },
        { id: "cfg", x: 73, y: 11, w: 40, h: 15, shape: "cylinder",
          text: "SEQUENCE-CONFIGURATION RECORD\nsix-cell weight vector" },
        { id: "ext", x: 50, y: 36, w: 70, h: 13, shape: "rect",
          text: "LEDGER-EXTRACTION LAYER\njoins records → ledger vector of entries + cell-weight vector" },
        { id: "store", x: 84, y: 60, w: 28, h: 16, shape: "rect", size: 8.5,
          text: "BEHAVIORAL-EVIDENCE\nCONFIGURATION STORE\noperator-tunable\nper-cell weights" },
        { id: "mod", x: 40, y: 62, w: 52, h: 19, shape: "rect", bold: true, size: 8.5,
          text: "COHORT FITNESS COMPUTATION MODULE\ndeterministic, side-effect-free; no ML model\nΩ = (1/N)·Σ (Φ_W · R · Ψ_B · δ_A)" },
        { id: "iface", x: 50, y: 89, w: 64, h: 11, shape: "rect", size: 8.5,
          text: "COMPARISON INTERFACE (API)\naccepts sequence id; returns Ω + per-entry contribution vector" },
      ],
      edges: [
        { from: "msg", to: "ext" },
        { from: "cfg", to: "ext" },
        { from: "ext", to: "mod" },
        { from: "store", to: "mod", dash: true },
        { from: "mod", to: "iface" },
      ],
    },
    // FIG. 2 — computation method flowchart
    {
      n: 2,
      nodes: [
        { id: "s1", x: 50, y: 9, w: 70, h: 10, shape: "roundrect",
          text: "Extract ledger vector for designated sequence (join outreach records + sequence configuration)" },
        { id: "s2", x: 50, y: 27, w: 64, h: 11,
          text: "Compute sequence-level Φ_W = w_C / (w_K + w_C + w_M + w_I + w_T + w_E)" },
        { id: "s3", x: 50, y: 48, w: 70, h: 14,
          text: "For each entry i: compute R, Ψ_B, δ_A;\nform c_i = Φ_W · R · Ψ_B · δ_A; accumulate Σ c_i" },
        { id: "s4", x: 50, y: 69, w: 48, h: 11,
          text: "Compute Ω = (Σ c_i) / N\n(Ω = 0 when N = 0)" },
        { id: "s5", x: 50, y: 89, w: 72, h: 12, shape: "roundrect",
          text: "Return Ω, N, replied count, mean replied-recency, and per-entry contribution vector" },
      ],
      edges: [
        { from: "s1", to: "s2" },
        { from: "s2", to: "s3" },
        { from: "s3", to: "s4" },
        { from: "s4", to: "s5" },
      ],
    },
    // FIG. 3 — Φ_W as the Capacity-cell slice of the six-cell weight bar
    {
      n: 3,
      draw: [
        { op: "text", x: 5, y: 5, w: 90, align: "center", size: 9.5, bold: true,
          text: "Φ_W = worthy-evidence weight = Capacity-cell fraction of the six-cell weight vector" },
        { op: "text", x: 5, y: 22, w: 90, align: "center", size: 8.5, ital: true,
          text: "stacked six-cell weight bar (default weights; total weight = 5.5)" },
        // I-cell callout (zero width)
        { op: "text", x: 46, y: 14, w: 30, align: "center", size: 8,
          text: "I = 0.0 (zero width; interview required)" },
        { op: "arrow", x1: 60.9, y1: 26, x2: 60.9, y2: 30 },
        // stacked bar cells (width proportional to weight; unit = 80/5.5)
        { op: "rect", x: 10.0, y: 30, w: 14.5, h: 13, text: "K\n1.0", size: 9 },
        { op: "rect", x: 24.5, y: 30, w: 21.9, h: 13, text: "C\n1.5\nCapacity", size: 9, bold: true },
        { op: "rect", x: 46.4, y: 30, w: 14.5, h: 13, text: "M\n1.0", size: 9 },
        { op: "rect", x: 60.9, y: 30, w: 14.6, h: 13, text: "T\n1.0", size: 9 },
        { op: "rect", x: 75.5, y: 30, w: 14.5, h: 13, text: "E\n1.0", size: 9 },
        // brace marking the Capacity slice
        { op: "line", x1: 24.5, y1: 45, x2: 24.5, y2: 48 },
        { op: "line", x1: 46.4, y1: 45, x2: 46.4, y2: 48 },
        { op: "line", x1: 24.5, y1: 48, x2: 46.4, y2: 48 },
        { op: "line", x1: 35.4, y1: 48, x2: 35.4, y2: 52 },
        { op: "text", x: 5, y: 54, w: 90, align: "center", size: 9.5, bold: true,
          text: "Φ_W = w_C / (w_K + w_C + w_M + w_I + w_T + w_E) = 1.5 / 5.5 ≈ 0.273" },
        { op: "text", x: 8, y: 66, w: 84, align: "center", size: 8.5, ital: true,
          text: "Cells: K Knowledge, C Capacity, M Motives, I Information, T Instrumentation, E Environment. Each cell weight is clamped to [0, 3]; Φ_W is clamped to at most 1; if total weight is non-positive Φ_W falls back to 1 (no-penalty default)." },
      ],
    },
    // FIG. 4 — recency factor curve R = exp(−ln2·months/12)
    {
      n: 4,
      draw: [
        { op: "text", x: 5, y: 5, w: 90, align: "center", size: 9.5, bold: true,
          text: "R = exp(−ln2 · months / 12)   (half-life t½ = 12 months)" },
        // axes
        { op: "line", x1: 15, y1: 15, x2: 15, y2: 80 },
        { op: "line", x1: 15, y1: 80, x2: 92, y2: 80 },
        // y-axis tick guides + labels (R = 1.0, 0.5, 0.25, 0)
        { op: "text", x: 3, y: 12, w: 10, align: "right", size: 8, text: "1.0" },
        { op: "text", x: 3, y: 44.5, w: 10, align: "right", size: 8, text: "0.5" },
        { op: "text", x: 1, y: 60.5, w: 12, align: "right", size: 8, text: "0.25" },
        { op: "text", x: 5, y: 77, w: 8, align: "right", size: 8, text: "0" },
        // x-axis tick labels (months 0, 12, 24, 36)
        { op: "text", x: 11, y: 82, w: 8, align: "center", size: 8, text: "0" },
        { op: "text", x: 36, y: 82, w: 8, align: "center", size: 8, text: "12" },
        { op: "text", x: 61, y: 82, w: 8, align: "center", size: 8, text: "24" },
        { op: "text", x: 86, y: 82, w: 8, align: "center", size: 8, text: "36" },
        { op: "text", x: 56, y: 86, w: 40, size: 8, text: "elapsed months" },
        { op: "text", x: 17, y: 9, w: 40, size: 8, text: "R (recency factor)" },
        // dashed guides at (12, 0.5) and (24, 0.25)
        { op: "line", x1: 15, y1: 47.5, x2: 40, y2: 47.5, dash: true },
        { op: "line", x1: 40, y1: 47.5, x2: 40, y2: 80, dash: true },
        { op: "line", x1: 15, y1: 63.75, x2: 65, y2: 63.75, dash: true },
        { op: "line", x1: 65, y1: 63.75, x2: 65, y2: 80, dash: true },
        // the decay curve
        { op: "curve", pts: [
          [15, 15.0], [21.25, 25.34], [27.5, 34.04], [33.75, 41.35], [40, 47.5],
          [46.25, 52.67], [52.5, 57.02], [58.75, 60.68], [65, 63.75], [77.5, 68.51], [90, 71.88],
        ] },
        // markers at the three reference points
        { op: "ellipse", cx: 15, cy: 15, rx: 0.7, ry: 0.9 },
        { op: "ellipse", cx: 40, cy: 47.5, rx: 0.7, ry: 0.9 },
        { op: "ellipse", cx: 65, cy: 63.75, rx: 0.7, ry: 0.9 },
        { op: "text", x: 16, y: 16, w: 24, size: 8, text: "(0, 1.0)" },
        { op: "text", x: 41, y: 43, w: 24, size: 8, text: "(12, 0.5)" },
        { op: "text", x: 66, y: 58, w: 26, size: 8, text: "(24, 0.25)" },
      ],
    },
    // FIG. 5 — A/B comparison + per-entry contribution table
    {
      n: 5,
      draw: [
        // sequence summary boxes
        { op: "rect", x: 14, y: 7, w: 30, h: 12, text: "SEQUENCE A\nΩ ≈ 0.119", bold: true, size: 9 },
        { op: "rect", x: 56, y: 7, w: 30, h: 12, text: "SEQUENCE B\nΩ ≈ 0.060", bold: true, size: 9 },
        { op: "arrow", x1: 56, y1: 13, x2: 44, y2: 13 },
        { op: "text", x: 10, y: 22, w: 80, align: "center", size: 9,
          text: "A/B comparison: rank sequences by size-normalized Ω   (A ≻ B)" },
        { op: "text", x: 8, y: 35, w: 84, size: 9, bold: true,
          text: "Per-entry contribution vector — Sequence A (Φ_W = 0.273, t½ = 12 months, B = 1)" },
        // table grid: outer + horizontal rules
        { op: "line", x1: 9, y1: 44, x2: 91, y2: 44 },
        { op: "line", x1: 9, y1: 50, x2: 91, y2: 50 },
        { op: "line", x1: 9, y1: 57, x2: 91, y2: 57 },
        { op: "line", x1: 9, y1: 64, x2: 91, y2: 64 },
        { op: "line", x1: 9, y1: 71, x2: 91, y2: 71 },
        { op: "line", x1: 9, y1: 78, x2: 91, y2: 78 },
        // vertical rules
        { op: "line", x1: 9, y1: 44, x2: 9, y2: 78 },
        { op: "line", x1: 18, y1: 44, x2: 18, y2: 78 },
        { op: "line", x1: 31, y1: 44, x2: 31, y2: 78 },
        { op: "line", x1: 44, y1: 44, x2: 44, y2: 78 },
        { op: "line", x1: 55, y1: 44, x2: 55, y2: 78 },
        { op: "line", x1: 66, y1: 44, x2: 66, y2: 78 },
        { op: "line", x1: 77, y1: 44, x2: 77, y2: 78 },
        { op: "line", x1: 91, y1: 44, x2: 91, y2: 78 },
        // header row
        { op: "text", x: 9, y: 45, w: 9, align: "center", size: 8, bold: true, text: "Entry" },
        { op: "text", x: 18, y: 45, w: 13, align: "center", size: 8, bold: true, text: "months" },
        { op: "text", x: 31, y: 45, w: 13, align: "center", size: 8, bold: true, text: "replied" },
        { op: "text", x: 44, y: 45, w: 11, align: "center", size: 8, bold: true, text: "R" },
        { op: "text", x: 55, y: 45, w: 11, align: "center", size: 8, bold: true, text: "Ψ_B" },
        { op: "text", x: 66, y: 45, w: 11, align: "center", size: 8, bold: true, text: "δ_A" },
        { op: "text", x: 77, y: 45, w: 14, align: "center", size: 8, bold: true, text: "c_i" },
        // row 1
        { op: "text", x: 9, y: 51.5, w: 9, align: "center", size: 8, text: "1" },
        { op: "text", x: 18, y: 51.5, w: 13, align: "center", size: 8, text: "0" },
        { op: "text", x: 31, y: 51.5, w: 13, align: "center", size: 8, text: "yes" },
        { op: "text", x: 44, y: 51.5, w: 11, align: "center", size: 8, text: "1.00" },
        { op: "text", x: 55, y: 51.5, w: 11, align: "center", size: 8, text: "1.0" },
        { op: "text", x: 66, y: 51.5, w: 11, align: "center", size: 8, text: "1" },
        { op: "text", x: 77, y: 51.5, w: 14, align: "center", size: 8, text: "0.273" },
        // row 2
        { op: "text", x: 9, y: 58.5, w: 9, align: "center", size: 8, text: "2" },
        { op: "text", x: 18, y: 58.5, w: 13, align: "center", size: 8, text: "12" },
        { op: "text", x: 31, y: 58.5, w: 13, align: "center", size: 8, text: "yes" },
        { op: "text", x: 44, y: 58.5, w: 11, align: "center", size: 8, text: "0.50" },
        { op: "text", x: 55, y: 58.5, w: 11, align: "center", size: 8, text: "1.0" },
        { op: "text", x: 66, y: 58.5, w: 11, align: "center", size: 8, text: "1" },
        { op: "text", x: 77, y: 58.5, w: 14, align: "center", size: 8, text: "0.136" },
        // row 3 (zero-contribution)
        { op: "text", x: 9, y: 65.5, w: 9, align: "center", size: 8, text: "3" },
        { op: "text", x: 18, y: 65.5, w: 13, align: "center", size: 8, text: "6" },
        { op: "text", x: 31, y: 65.5, w: 13, align: "center", size: 8, text: "no" },
        { op: "text", x: 44, y: 65.5, w: 11, align: "center", size: 8, text: "0.71" },
        { op: "text", x: 55, y: 65.5, w: 11, align: "center", size: 8, text: "1.0" },
        { op: "text", x: 66, y: 65.5, w: 11, align: "center", size: 8, text: "0" },
        { op: "text", x: 77, y: 65.5, w: 14, align: "center", size: 8, bold: true, text: "0.000" },
        // row 4
        { op: "text", x: 9, y: 72.5, w: 9, align: "center", size: 8, text: "4" },
        { op: "text", x: 18, y: 72.5, w: 13, align: "center", size: 8, text: "24" },
        { op: "text", x: 31, y: 72.5, w: 13, align: "center", size: 8, text: "yes" },
        { op: "text", x: 44, y: 72.5, w: 11, align: "center", size: 8, text: "0.25" },
        { op: "text", x: 55, y: 72.5, w: 11, align: "center", size: 8, text: "1.0" },
        { op: "text", x: 66, y: 72.5, w: 11, align: "center", size: 8, text: "1" },
        { op: "text", x: 77, y: 72.5, w: 14, align: "center", size: 8, text: "0.068" },
        // annotations
        { op: "text", x: 8, y: 81, w: 84, size: 8.5,
          text: "Entry 3 contributed c_3 = 0 (no reply): activity without accomplishment.  Σ c_i = 0.477 ;  Ω = 0.477 / 4 ≈ 0.119." },
        { op: "text", x: 8, y: 89, w: 84, size: 8.5, ital: true,
          text: "Sequence B obtains the same three replies at credit cost B = 2 (Ψ_B = 0.5), yielding ≈ half the score; sequences are ranked directly by the size-normalized Ω." },
      ],
    },
  ],
};

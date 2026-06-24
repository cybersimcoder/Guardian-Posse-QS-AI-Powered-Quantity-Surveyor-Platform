/**
 * Drawing spec — Patent 13: Multi-Agent Answer-Verification Consensus Gate.
 * Figures match applications/13-consensus-gate.md "Brief Description" + PART B (5 sheets).
 * Coordinates are normalized 0..100 (x across the sheet, y down). See
 * patent-filing/drawings/README.md for the schema.
 */
export default {
  slug: "13-consensus-gate",
  title:
    "COMPUTER-IMPLEMENTED ANSWER-VERIFICATION GATE THAT ADMITS A MACHINE-GENERATED ANSWER ONLY WHEN AN ENSEMBLE OF INDEPENDENT AGENTS SIMULTANEOUSLY CLEARS A WEIGHTED NUMERICAL-CONSENSUS BAND, A MEDIAN-ABSOLUTE-DEVIATION OUTLIER REJECTION APPLIED BEFORE CONSENSUS, A CATEGORICAL CITATION-AGREEMENT THRESHOLD, AND A SURVIVOR-CONDITIONED SUPERMAJORITY QUORUM",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-13",
  figures: [
    // FIG. 1 — system block diagram
    {
      n: 1,
      nodes: [
        { id: "agents", x: 50, y: 11, w: 78, h: 13, shape: "rect", bold: true, size: 8.5,
          text: "ENSEMBLE OF n INDEPENDENT ANSWERING AGENTS\neach returns a numeric estimate xᵢ and a categorical citation cᵢ" },
        { id: "s2", x: 50, y: 31, w: 70, h: 10, shape: "rect", size: 8.5,
          text: "STAGE 2 — MAD OUTLIER REJECTION  |Mᵢ| > 3.5 → reject;  survivors ≥ ⌊n/2⌋+1" },
        { id: "s1", x: 50, y: 46, w: 70, h: 10, shape: "rect", size: 8.5,
          text: "STAGE 1 — WEIGHTED CONSENSUS  CV ≤ 1.0%  AND  |xᵢ−μ| ≤ 2σ" },
        { id: "s3", x: 50, y: 61, w: 70, h: 10, shape: "rect", size: 8.5,
          text: "STAGE 3 — CITATION AGREEMENT  Fleiss' κ ≥ 0.75" },
        { id: "s4", x: 50, y: 76, w: 70, h: 11, shape: "rect", bold: true, size: 8.5,
          text: "STAGE 4 — SURVIVOR-CONDITIONED QUORUM\nq = |{ kept : in-band ∧ cᵢ ∈ accepted_set }| ≥ ⌈3n/4⌉" },
        { id: "out", x: 27, y: 93, w: 38, h: 9, shape: "roundrect", size: 8.5,
          text: "ADMIT / REJECT DECISION" },
        { id: "audit", x: 73, y: 93, w: 40, h: 9, shape: "cylinder", size: 8,
          text: "AUDIT RECORD\n(re-derivable verdict)" },
      ],
      edges: [
        { from: "agents", to: "s2" },
        { from: "s2", to: "s1" },
        { from: "s1", to: "s3" },
        { from: "s3", to: "s4" },
        { from: "s4", to: "out" },
        { from: "s4", to: "audit", dash: true },
      ],
    },
    // FIG. 2 — method flowchart
    {
      n: 2,
      nodes: [
        { id: "f1", x: 50, y: 8, w: 74, h: 9, shape: "roundrect", size: 8.5,
          text: "Intake: n agents → numeric estimates x, citations c" },
        { id: "f2", x: 50, y: 22, w: 76, h: 11, size: 8.5,
          text: "Stage 2: x̃ = median(x); MAD; Mᵢ = 0.6745(xᵢ−x̃)/MAD; reject |Mᵢ| > 3.5" },
        { id: "fd1", x: 50, y: 37, w: 50, h: 11, shape: "diamond", size: 8,
          text: "survivors ≥ ⌊n/2⌋+1 ?" },
        { id: "f3", x: 50, y: 52, w: 72, h: 11, size: 8.5,
          text: "Stage 1: μ, σ, CV on survivors → pass iff CV ≤ 1.0% AND all |xᵢ−μ| ≤ 2σ" },
        { id: "f4", x: 50, y: 67, w: 64, h: 10, size: 8.5,
          text: "Stage 3: Fleiss' κ over citations → pass iff κ ≥ 0.75" },
        { id: "f5", x: 50, y: 81, w: 76, h: 11, size: 8.5,
          text: "Stage 4: q = |{ in-band ∧ cᵢ ∈ accepted_set }| → pass iff q ≥ ⌈3n/4⌉" },
        { id: "fadmit", x: 27, y: 95, w: 30, h: 8, shape: "roundrect", size: 8.5, bold: true,
          text: "ADMIT (all pass)" },
        { id: "freject", x: 73, y: 95, w: 30, h: 8, shape: "roundrect", size: 8.5,
          text: "REJECT (any fail)" },
      ],
      edges: [
        { from: "f1", to: "f2" },
        { from: "f2", to: "fd1" },
        { from: "fd1", to: "f3", label: "yes" },
        { from: "fd1", to: "freject", dash: true, label: "no" },
        { from: "f3", to: "f4" },
        { from: "f4", to: "f5" },
        { from: "f5", to: "fadmit" },
      ],
    },
    // FIG. 3 — Stage-2 modified-Z-score outlier rejection on a number line
    {
      n: 3,
      draw: [
        { op: "text", x: 5, y: 5, w: 90, align: "center", size: 9.5, bold: true,
          text: "Stage 2 — modified Z-score:  Mᵢ = 0.6745 · (xᵢ − x̃) / MAD ;  reject |Mᵢ| > 3.5" },
        { op: "text", x: 5, y: 14, w: 90, align: "center", size: 8.5, ital: true,
          text: "worked example  x = (99.8, 100.0, 100.5, 130.0)   x̃ = 100.25   MAD = 0.35" },
        // number line
        { op: "line", x1: 10, y1: 40, x2: 92, y2: 40 },
        // tick + label near the consensus cluster (compressed scale break shown by //)
        { op: "line", x1: 20, y1: 38, x2: 20, y2: 42 },
        { op: "text", x: 12, y: 43, w: 16, align: "center", size: 8, text: "99.8" },
        { op: "line", x1: 26, y1: 38, x2: 26, y2: 42 },
        { op: "text", x: 21, y: 31, w: 12, align: "center", size: 8, text: "x̃=100.25" },
        { op: "line", x1: 32, y1: 38, x2: 32, y2: 42 },
        { op: "text", x: 26, y: 43, w: 14, align: "center", size: 8, text: "100.5" },
        // scale break
        { op: "text", x: 50, y: 36, w: 10, align: "center", size: 10, text: "//" },
        // outlier far right
        { op: "line", x1: 82, y1: 38, x2: 82, y2: 42 },
        { op: "text", x: 75, y: 43, w: 16, align: "center", size: 8, text: "130.0" },
        // kept cluster bracket
        { op: "line", x1: 18, y1: 50, x2: 34, y2: 50 },
        { op: "line", x1: 18, y1: 48, x2: 18, y2: 50 },
        { op: "line", x1: 34, y1: 48, x2: 34, y2: 50 },
        { op: "text", x: 8, y: 53, w: 36, align: "center", size: 8.5,
          text: "KEPT: |Mᵢ| ≈ 0.87, 0.48, 0.48  ≤ 3.5" },
        // outlier marker
        { op: "ellipse", cx: 82, cy: 40, rx: 1.0, ry: 1.3 },
        { op: "text", x: 64, y: 53, w: 34, align: "center", size: 8.5, bold: true,
          text: "REJECT: M ≈ 57.3  >  3.5" },
        { op: "arrow", x1: 82, y1: 47, x2: 82, y2: 42 },
        // survivor rule
        { op: "text", x: 5, y: 68, w: 90, align: "center", size: 9, bold: true,
          text: "survivors = 3  ≥  ⌊4/2⌋ + 1 = 3  →  proceed" },
        { op: "text", x: 8, y: 80, w: 84, align: "center", size: 8.5, ital: true,
          text: "MAD rejection is computed BEFORE the mean, so the outlier cannot set the band against which it is judged. When MAD = 0, no agent is rejected." },
      ],
    },
    // FIG. 4 — Stage-1 consensus band μ ± 2σ + CV gate
    {
      n: 4,
      draw: [
        { op: "text", x: 5, y: 5, w: 90, align: "center", size: 9.5, bold: true,
          text: "Stage 1 — weighted consensus on survivors:  μ ± 2σ band  AND  CV ≤ 1.0%" },
        { op: "text", x: 5, y: 14, w: 90, align: "center", size: 8.5, ital: true,
          text: "survivors {99.8, 100.0, 100.5}   μ = 100.1   σ ≈ 0.294   2σ ≈ 0.589" },
        // axis
        { op: "line", x1: 14, y1: 60, x2: 92, y2: 60 },
        // mean line
        { op: "line", x1: 53, y1: 28, x2: 53, y2: 64 },
        { op: "text", x: 47, y: 23, w: 12, align: "center", size: 8.5, bold: true, text: "μ = 100.1" },
        // band edges (mu ± 2 sigma)
        { op: "line", x1: 33, y1: 32, x2: 33, y2: 62, dash: true },
        { op: "line", x1: 73, y1: 32, x2: 73, y2: 62, dash: true },
        { op: "text", x: 22, y: 34, w: 18, align: "center", size: 8, text: "μ−2σ" },
        { op: "text", x: 66, y: 34, w: 18, align: "center", size: 8, text: "μ+2σ" },
        // band shading bracket
        { op: "line", x1: 33, y1: 30, x2: 73, y2: 30 },
        { op: "text", x: 33, y: 25, w: 40, align: "center", size: 8.5, text: "consensus band (2σ)" },
        // survivor markers inside band
        { op: "ellipse", cx: 41, cy: 60, rx: 0.9, ry: 1.1 },
        { op: "text", x: 35, y: 62.5, w: 14, align: "center", size: 8, text: "99.8" },
        { op: "ellipse", cx: 53, cy: 60, rx: 0.9, ry: 1.1 },
        { op: "text", x: 47, y: 66, w: 14, align: "center", size: 8, text: "100.0" },
        { op: "ellipse", cx: 65, cy: 60, rx: 0.9, ry: 1.1 },
        { op: "text", x: 59, y: 62.5, w: 14, align: "center", size: 8, text: "100.5" },
        // CV gate result
        { op: "text", x: 5, y: 76, w: 90, align: "center", size: 9, bold: true,
          text: "CV = (σ/μ)·100% ≈ 0.294%  ≤  1.0%   AND   all |xᵢ−μ| ≤ 2σ   →   Stage 1 PASS" },
        { op: "text", x: 8, y: 86, w: 84, align: "center", size: 8.5, ital: true,
          text: "CV bounds spread relative to the consensus value (scale-free); the 2σ band requires every survivor to lie inside the envelope." },
      ],
    },
    // FIG. 5 — Stage-4 per-agent quorum table
    {
      n: 5,
      draw: [
        { op: "text", x: 5, y: 5, w: 90, align: "center", size: 9.5, bold: true,
          text: "Stage 4 — survivor-conditioned quorum:  count only if in-band AND citation ∈ accepted_set" },
        { op: "text", x: 5, y: 14, w: 90, align: "center", size: 8.5, ital: true,
          text: "accepted_set = {§X};  q ≥ ⌈3n/4⌉ = 3 (n = 4)" },
        // table grid
        { op: "line", x1: 8, y1: 22, x2: 92, y2: 22 },
        { op: "line", x1: 8, y1: 30, x2: 92, y2: 30 },
        { op: "line", x1: 8, y1: 38, x2: 92, y2: 38 },
        { op: "line", x1: 8, y1: 46, x2: 92, y2: 46 },
        { op: "line", x1: 8, y1: 54, x2: 92, y2: 54 },
        { op: "line", x1: 8, y1: 62, x2: 92, y2: 62 },
        // vertical rules
        { op: "line", x1: 8, y1: 22, x2: 8, y2: 62 },
        { op: "line", x1: 20, y1: 22, x2: 20, y2: 62 },
        { op: "line", x1: 33, y1: 22, x2: 33, y2: 62 },
        { op: "line", x1: 49, y1: 22, x2: 49, y2: 62 },
        { op: "line", x1: 63, y1: 22, x2: 63, y2: 62 },
        { op: "line", x1: 79, y1: 22, x2: 79, y2: 62 },
        { op: "line", x1: 92, y1: 22, x2: 92, y2: 62 },
        // header
        { op: "text", x: 8, y: 24, w: 12, align: "center", size: 8, bold: true, text: "agent" },
        { op: "text", x: 20, y: 24, w: 13, align: "center", size: 8, bold: true, text: "survived" },
        { op: "text", x: 33, y: 24, w: 16, align: "center", size: 8, bold: true, text: "in-band" },
        { op: "text", x: 49, y: 24, w: 14, align: "center", size: 8, bold: true, text: "citation" },
        { op: "text", x: 63, y: 24, w: 16, align: "center", size: 8, bold: true, text: "∈accepted" },
        { op: "text", x: 79, y: 24, w: 13, align: "center", size: 8, bold: true, text: "counts q" },
        // row 1
        { op: "text", x: 8, y: 31.5, w: 12, align: "center", size: 8, text: "1" },
        { op: "text", x: 20, y: 31.5, w: 13, align: "center", size: 8, text: "yes" },
        { op: "text", x: 33, y: 31.5, w: 16, align: "center", size: 8, text: "yes" },
        { op: "text", x: 49, y: 31.5, w: 14, align: "center", size: 8, text: "§X" },
        { op: "text", x: 63, y: 31.5, w: 16, align: "center", size: 8, text: "yes" },
        { op: "text", x: 79, y: 31.5, w: 13, align: "center", size: 8, bold: true, text: "✓" },
        // row 2
        { op: "text", x: 8, y: 39.5, w: 12, align: "center", size: 8, text: "2" },
        { op: "text", x: 20, y: 39.5, w: 13, align: "center", size: 8, text: "yes" },
        { op: "text", x: 33, y: 39.5, w: 16, align: "center", size: 8, text: "yes" },
        { op: "text", x: 49, y: 39.5, w: 14, align: "center", size: 8, text: "§X" },
        { op: "text", x: 63, y: 39.5, w: 16, align: "center", size: 8, text: "yes" },
        { op: "text", x: 79, y: 39.5, w: 13, align: "center", size: 8, bold: true, text: "✓" },
        // row 3
        { op: "text", x: 8, y: 47.5, w: 12, align: "center", size: 8, text: "3" },
        { op: "text", x: 20, y: 47.5, w: 13, align: "center", size: 8, text: "yes" },
        { op: "text", x: 33, y: 47.5, w: 16, align: "center", size: 8, text: "yes" },
        { op: "text", x: 49, y: 47.5, w: 14, align: "center", size: 8, text: "§X" },
        { op: "text", x: 63, y: 47.5, w: 16, align: "center", size: 8, text: "yes" },
        { op: "text", x: 79, y: 47.5, w: 13, align: "center", size: 8, bold: true, text: "✓" },
        // row 4 (rejected outlier)
        { op: "text", x: 8, y: 55.5, w: 12, align: "center", size: 8, text: "4" },
        { op: "text", x: 20, y: 55.5, w: 13, align: "center", size: 8, text: "no" },
        { op: "text", x: 33, y: 55.5, w: 16, align: "center", size: 8, text: "—" },
        { op: "text", x: 49, y: 55.5, w: 14, align: "center", size: 8, text: "§Y" },
        { op: "text", x: 63, y: 55.5, w: 16, align: "center", size: 8, text: "no" },
        { op: "text", x: 79, y: 55.5, w: 13, align: "center", size: 8, bold: true, text: "✗" },
        // result
        { op: "text", x: 5, y: 68, w: 90, align: "center", size: 9.5, bold: true,
          text: "q = 3  ≥  ⌈3·4/4⌉ = 3   →   Stage 4 PASS   →   ADMIT" },
        { op: "text", x: 8, y: 80, w: 84, align: "center", size: 8.5, ital: true,
          text: "Coupling: an agent in-band but citing §Y (∉ accepted_set) would NOT count toward q. If two agents cited §Y, q = 2 < 3 → REJECT — numeric agreement alone cannot carry the quorum." },
      ],
    },
  ],
};

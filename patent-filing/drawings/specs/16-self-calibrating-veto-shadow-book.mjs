/**
 * Drawing spec — Patent 16: Self-Calibrating Veto with Counterfactual Shadow Book.
 * Figures match applications/16-self-calibrating-veto-shadow-book.md "Brief Description" (4 sheets).
 * Coordinates normalized 0..100. See drawings/README.md.
 * Honesty: the bounded-calibration numeric constants are a trade secret and are NOT shown —
 * only their symbolic roles (HOLD/LOOSEN/TIGHTEN, clamp, neutral band, pinned bright-line).
 */
export default {
  slug: "16-self-calibrating-veto-shadow-book",
  title:
    "COMPUTER-IMPLEMENTED METHOD FOR GOVERNING AUTOMATED TRADE ENTRIES BY A WHITE-BOX ANALOG VETO THAT LEARNS FROM SUPPRESSED TRADES VIA A HORIZON-RESOLVED COUNTERFACTUAL SHADOW BOOK AND A DETERMINISTIC, HARD-BOUNDED, PARTIALLY-PINNED SELF-CALIBRATION LOOP",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-16",
  figures: [
    // FIG. 1 — guard pipeline + pure/IO separation
    {
      n: 1,
      nodes: [
        { id: "cand", x: 50, y: 9, w: 56, h: 9, shape: "roundrect", bold: true, size: 8.5,
          text: "CANDIDATE ENTRY" },
        { id: "ret", x: 50, y: 27, w: 70, h: 11, shape: "rect", size: 8.5,
          text: "ANALOG RETRIEVAL\nk most similar prior CLOSED trades" },
        { id: "veto", x: 50, y: 49, w: 84, h: 13, shape: "rect", bold: true, size: 8,
          text: "CONJUNCTIVE VETO — suppress iff cohort is net-negative AND ≤ win-rate ceiling AND size ≥ minimum; otherwise fail-open" },
        { id: "dec", x: 50, y: 71, w: 64, h: 11, shape: "rect", size: 8.5,
          text: "LIVE DECISION (allow / suppress)\nfail-open on thin data or I/O fault" },
        { id: "layer", x: 50, y: 90, w: 84, h: 9, shape: "rect", size: 8, ital: true,
          text: "PURE DETERMINISTIC CORE (no RNG / clock / network)  |  THIN I/O SERVICE LAYER (persistence, live pricing)" },
      ],
      edges: [
        { from: "cand", to: "ret" },
        { from: "ret", to: "veto" },
        { from: "veto", to: "dec" },
        { from: "dec", to: "layer", dash: true },
      ],
    },
    // FIG. 2 — renormalized weighted similarity + Gaussian kernel
    {
      n: 2,
      draw: [
        { op: "text", x: 5, y: 6, w: 90, align: "center", size: 9.5, bold: true,
          text: "Weighted analog similarity over the dimensions present on BOTH trades" },
        { op: "rect", x: 14, y: 18, w: 72, h: 11, round: true,
          text: "similarity(a,b) = ( Σ over present dims d:  w_d · match_d(a,b) )  /  ( Σ over present dims d:  w_d )",
          size: 9 },
        { op: "text", x: 8, y: 36, w: 84, align: "center", size: 9, bold: true,
          text: "renormalization over present dims → a missing dimension is NOT counted (not penalized)" },
        { op: "rect", x: 10, y: 50, w: 38, h: 16,
          text: "CATEGORICAL dims\n(strategy, sector, regime, direction)\nmatch = 1 if exact normalized match else 0", size: 8.5 },
        { op: "rect", x: 54, y: 50, w: 38, h: 16,
          text: "NUMERIC composite dim\nGaussian proximity kernel\nmatch = exp(−Δ² / (2σ²))", size: 8.5 },
        { op: "text", x: 8, y: 76, w: 84, align: "center", size: 8.5, ital: true,
          text: "Each dimension contributes only when defined on both candidate and analog; weights renormalize over the dimensions actually present." },
      ],
    },
    // FIG. 3 — shadow-book loop
    {
      n: 3,
      nodes: [
        { id: "supp", x: 50, y: 10, w: 78, h: 11, shape: "rect", bold: true, size: 8.5,
          text: "SUPPRESSION → persist shadow record\n(reference price, future resolution time)" },
        { id: "wait", x: 50, y: 30, w: 50, h: 9, shape: "roundrect", size: 8.5,
          text: "WAIT resolution horizon" },
        { id: "rep", x: 50, y: 49, w: 70, h: 11, shape: "rect", size: 8.5,
          text: "RE-PRICE instrument →\ndirection-signed would-be return" },
        { id: "lab", x: 50, y: 69, w: 78, h: 11, shape: "rect", size: 8.5,
          text: "LABEL — correct (would-be trade did NOT win)\n/ miss (would have won)" },
        { id: "prec", x: 50, y: 90, w: 64, h: 9, shape: "roundrect", bold: true, size: 8.5,
          text: "PRECISION = correct / (correct + miss)" },
      ],
      edges: [
        { from: "supp", to: "wait" },
        { from: "wait", to: "rep" },
        { from: "rep", to: "lab" },
        { from: "lab", to: "prec" },
        { from: "prec", to: "supp", dash: true, label: "feeds calibration", points: [[92, 90], [92, 10]] },
      ],
    },
    // FIG. 4 — bounded calibration state machine
    {
      n: 4,
      nodes: [
        { id: "in", x: 50, y: 8, w: 60, h: 9, shape: "roundrect", size: 8.5,
          text: "PRECISION over resolved shadows" },
        { id: "dn", x: 50, y: 24, w: 46, h: 11, shape: "diamond", size: 8, text: "samples ≥ minimum?" },
        { id: "hold1", x: 84, y: 24, w: 28, h: 9, shape: "roundrect", size: 8.5, text: "HOLD" },
        { id: "db", x: 50, y: 44, w: 46, h: 11, shape: "diamond", size: 8, text: "precision in\nneutral band?" },
        { id: "hold2", x: 84, y: 44, w: 28, h: 9, shape: "roundrect", size: 8.5, text: "HOLD" },
        { id: "loosen", x: 24, y: 67, w: 40, h: 12, shape: "rect", bold: true, size: 8,
          text: "LOOSEN threshold\n(blocks winners) — fixed step, clamped to [min,max]" },
        { id: "tighten", x: 72, y: 67, w: 40, h: 12, shape: "rect", bold: true, size: 8,
          text: "TIGHTEN threshold\n(blocks pay off) — fixed step, clamped to [min,max]" },
        { id: "pin", x: 50, y: 90, w: 80, h: 9, shape: "rect", size: 8, ital: true,
          text: "INVARIANT: at least one bright-line threshold remains PINNED; every step is deterministic and replayable" },
      ],
      edges: [
        { from: "in", to: "dn" },
        { from: "dn", to: "hold1", dash: true, label: "no" },
        { from: "dn", to: "db", label: "yes" },
        { from: "db", to: "hold2", dash: true, label: "yes" },
        { from: "db", to: "loosen", label: "low" },
        { from: "db", to: "tighten", label: "high" },
        { from: "loosen", to: "pin", dash: true },
        { from: "tighten", to: "pin", dash: true },
      ],
    },
  ],
};

/**
 * Drawing spec — Patent 44: Wear-Rotation Coherence Gate (WRCG, PCM-XXIV).
 * Figures match applications/44-wrcg-wear-rotation-coherence-gate.md (2 sheets).
 */
export default {
  slug: "44-wrcg-wear-rotation-coherence-gate",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR GATING A WRITE-COUNT-DRIVEN CODEBOOK SWAP SCHEDULE AGAINST AN INDEPENDENTLY COMPUTED PHYSICAL WEAR CLASSIFICATION",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-44",
  figures: [
    // FIG. 1 — coherence gate block diagram
    {
      n: 1,
      nodes: [
        { id: "sched", x: 26, y: 8,  w: 40, h: 12, shape: "rect", size: 7.5,
          text: "APWR SWAP SCHEDULE\n{a, b, heavier}" },
        { id: "wear",  x: 74, y: 8,  w: 40, h: 12, shape: "rect", size: 7.5,
          text: "WEAR CLASSIFIER\nwornSet (clone-flagged slots)" },
        { id: "gate",  x: 50, y: 32, w: 46, h: 12, shape: "rect", bold: true, size: 7.5,
          text: "COHERENCE GATE\nheavier \u2208 wornSet ?" },
        { id: "veto",  x: 24, y: 56, w: 30, h: 11, shape: "rect", size: 7.5,
          text: "VETO\n(deferred, no mutation)" },
        { id: "allow", x: 76, y: 56, w: 30, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "ALLOW\n(applied to codebook)" },
        { id: "retry", x: 24, y: 78, w: 30, h: 11, shape: "rect", size: 7,
          text: "RE-SUBMIT next epoch\nwith updated wornSet" },
      ],
      edges: [
        { from: "sched", to: "gate" },
        { from: "wear",  to: "gate" },
        { from: "gate",  to: "veto",  label: "yes" },
        { from: "gate",  to: "allow", label: "no" },
        { from: "veto",  to: "retry" },
      ],
    },
    // FIG. 2 — decision table + deferred retry
    {
      n: 2,
      draw: [
        { op: "text", x: 5, y: 4, w: 90, align: "center", size: 9, bold: true,
          text: "WRCG decision table over (heavier-slot worn?, lighter-slot worn?)" },
        { op: "rect", x: 10, y: 16, w: 36, h: 14, size: 7,
          text: "heavier WORN\nlighter not worn\n\u2192 VETO" },
        { op: "rect", x: 54, y: 16, w: 36, h: 14, size: 7,
          text: "heavier WORN\nlighter WORN\n\u2192 VETO" },
        { op: "rect", x: 10, y: 36, w: 36, h: 14, size: 7,
          text: "heavier not worn\nlighter WORN\n\u2192 ALLOW" },
        { op: "rect", x: 54, y: 36, w: 36, h: 14, bold: true, size: 7,
          text: "heavier not worn\nlighter not worn\n\u2192 ALLOW" },
        { op: "text", x: 5, y: 58, w: 90, align: "center", size: 8, bold: true,
          text: "WRCG.1 (veto soundness): heavier \u2208 wornSet \u21D2 gate = VETO." },
        { op: "text", x: 5, y: 67, w: 90, align: "center", size: 8, bold: true,
          text: "WRCG.2 (non-interference): a,b \u2209 wornSet \u21D2 gate = ALLOW." },
        { op: "text", x: 5, y: 76, w: 90, align: "center", size: 8, bold: true,
          text: "WRCG.3 (deferral not loss): a veto is a pure decision \u2014 re-gating the SAME pair" },
        { op: "text", x: 5, y: 83, w: 90, align: "center", size: 8, bold: true,
          text: "once the heavier slot clears wornSet yields ALLOW; no imbalance signal is dropped." },
        { op: "text", x: 5, y: 93, w: 90, align: "center", size: 7, ital: true,
          text: "WRCG.1/2/3: formal/LeapB/WearRotationCoherenceGate_Properties.thy (Isabelle/HOL, no sorrys)." },
      ],
    },
  ],
};

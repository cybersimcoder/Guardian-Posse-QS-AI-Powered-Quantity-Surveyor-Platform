/**
 * Drawing spec — GP-NP-44: Wear-Rotation Coherence Gate (WRCG, PCM-XXIV).
 * 2 sheets. Reference numerals:
 *   FIG. 1 — 100-series (system overview)
 *   FIG. 2 — 200-series (decision table)
 * 37 CFR 1.84: black-and-white line art, Letter portrait (612×792 pt), ≥1/8" text.
 */
export default {
  slug: "44-wrcg-wear-rotation-coherence-gate",
  shortTitle: "WRCG — Wear-Rotation Coherence Gate (PCM-XXIV)  ·  GP-NP-44",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR GATING A WRITE-COUNT-DRIVEN CODEBOOK SWAP SCHEDULE AGAINST AN INDEPENDENTLY COMPUTED PHYSICAL WEAR CLASSIFICATION",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-44",
  figures: [
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 1 — System 100: APWR schedule 110, wear classifier 120,
    //           WRCG coherence gate 130 (inventive), veto path 140,
    //           allow path 150, deferred-retry 160. (Sheet 1 of 2)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 1,
      caption: "FIG. 1 — System overview: WRCG gate 130 coordinates swap schedule 110 against wear classifier 120",
      nodes: [
        { id: "sched", x: 26, y: 8,  w: 42, h: 12, shape: "rect", size: 7.5,
          text: "APWR SWAP SCHEDULE 110\n{slot a, slot b, heavier}" },
        { id: "wear",  x: 74, y: 8,  w: 42, h: 12, shape: "rect", size: 7.5,
          text: "WEAR CLASSIFIER 120\nwornSet (clone-flagged slots)" },
        { id: "gate",  x: 50, y: 33, w: 48, h: 13, shape: "rect", bold: true, primary: true, size: 7.5,
          text: "WRCG COHERENCE GATE 130\nheavier \u2208 wornSet ?" },
        { id: "veto",  x: 24, y: 57, w: 30, h: 11, shape: "rect", size: 7.5,
          text: "VETO 140\n(deferred — no mutation)" },
        { id: "allow", x: 76, y: 57, w: 30, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "ALLOW 150\n(swap applied)" },
        { id: "retry", x: 24, y: 78, w: 32, h: 11, shape: "rect", size: 7,
          text: "DEFERRED RETRY 160\nre-submit next epoch\nwith updated wornSet" },
      ],
      edges: [
        { from: "sched", to: "gate",  label: "schedule" },
        { from: "wear",  to: "gate",  label: "wornSet" },
        { from: "gate",  to: "veto",  label: "yes — worn" },
        { from: "gate",  to: "allow", label: "no — clear" },
        { from: "veto",  to: "retry", label: "defer" },
      ],
    },
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 2 — Decision table 200 and formal properties WRCG.1/2/3.
    //           (Sheet 2 of 2)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 2,
      caption: "FIG. 2 — Decision table: four (heavier worn?, lighter worn?) combinations; WRCG.1/2/3 proved",
      draw: [
        { op: "text", x: 5, y: 3, w: 90, align: "center", size: 9, bold: true,
          text: "DECISION TABLE 200 — gate outcome over (heavier-slot worn?, lighter-slot worn?)" },
        { op: "rect", x: 8,  y: 17, w: 38, h: 16, size: 7.5,
          text: "210: heavier WORN\nlighter not worn\n\u2192 VETO (WRCG.1)" },
        { op: "rect", x: 54, y: 17, w: 38, h: 16, size: 7.5,
          text: "212: heavier WORN\nlighter WORN\n\u2192 VETO (WRCG.1)" },
        { op: "rect", x: 8,  y: 38, w: 38, h: 16, size: 7.5,
          text: "214: heavier not worn\nlighter WORN\n\u2192 ALLOW (WRCG.2)" },
        { op: "rect", x: 54, y: 38, w: 38, h: 16, bold: true, size: 7.5,
          text: "216: heavier not worn\nlighter not worn\n\u2192 ALLOW (WRCG.2)" },
        { op: "text", x: 5, y: 62, w: 90, align: "center", size: 8, bold: true,
          text: "WRCG.1 (veto soundness): heavier \u2208 wornSet \u21D2 gate = VETO." },
        { op: "text", x: 5, y: 72, w: 90, align: "center", size: 8, bold: true,
          text: "WRCG.2 (non-interference): a, b \u2209 wornSet \u21D2 gate = ALLOW." },
        { op: "text", x: 5, y: 82, w: 90, align: "center", size: 8, bold: true,
          text: "WRCG.3 (deferral not loss): re-gating the same pair once heavier clears \u21D2 ALLOW; no signal dropped." },
        { op: "text", x: 5, y: 93, w: 90, align: "center", size: 7, ital: true,
          text: "WRCG.1/2/3: formal/LeapB/WearRotationCoherenceGate_Properties.thy (Isabelle/HOL, no sorrys)." },
      ],
    },
  ],
};

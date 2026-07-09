/**
 * Drawing spec — GP-NP-50: Triple Retention-Wear Coherence Gate (TRWCG, PCM-XXVII).
 * 3 sheets. Reference numerals:
 *   FIG. 1 — 100-series (system overview)
 *   FIG. 2 — 200-series (four-quadrant dual-veto decision table)
 *   FIG. 3 — 300-series (WRCG subsumption proof diagram)
 * 37 CFR 1.84: black-and-white line art, Letter portrait (612×792 pt), ≥1/8" text.
 */
export default {
  slug: "50-trwcg-triple-retention-wear-coherence-gate",
  shortTitle: "TRWCG — Triple Retention-Wear Coherence Gate (PCM-XXVII)  ·  GP-NP-50",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR DUAL-VETO COHERENCE GATING COMBINING PHYSICAL WEAR CLASSIFICATION AND PHASE-COHERENCE RETENTION SCORING PRIOR TO CODEBOOK SWAP",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-50",
  figures: [
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 1 — System 100: APWR swap schedule 110, wear classifier 120,
    //           phase-coherence module 130, TRWCG dual-veto gate 140 (inventive),
    //           veto path 150, allow path 160, deferred retry 170. (Sheet 1 of 3)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 1,
      caption: "FIG. 1 — System overview: dual-veto gate 140 fires on wear veto 120 OR retention veto 130; either alone blocks the swap",
      nodes: [
        { id: "sched", x: 50, y: 7,  w: 46, h: 11, shape: "rect", size: 7.5,
          text: "APWR SWAP SCHEDULE 110 (#36)\n{slotA, slotB, heavier}" },
        { id: "wear",  x: 20, y: 28, w: 38, h: 11, shape: "rect", size: 7.5,
          text: "WEAR CLASSIFIER 120 (PCM-I)\nwornSet (physical clones)" },
        { id: "ret",   x: 80, y: 28, w: 38, h: 11, shape: "rect", size: 7.5,
          text: "PHASE COHERENCE 130 (PCM-II)\nforgetGateValue per slot" },
        { id: "gate",  x: 50, y: 50, w: 56, h: 13, shape: "rect", bold: true, primary: true, size: 7.5,
          text: "TRWCG DUAL-VETO GATE 140\nVeto-1: heavier \u2208 wornSet ?\nVeto-2: forgetGate(heavier) < floor ?" },
        { id: "veto",  x: 22, y: 74, w: 32, h: 11, shape: "rect", size: 7.5,
          text: "VETO 150\n(deferred — no swap)" },
        { id: "allow", x: 78, y: 74, w: 32, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "ALLOW 160\n(swap applied)" },
        { id: "retry", x: 22, y: 92, w: 32, h: 7,  shape: "rect", size: 7,
          text: "DEFERRED RETRY 170\nnext epoch" },
      ],
      edges: [
        { from: "sched", to: "wear",  label: "heavier" },
        { from: "sched", to: "ret",   label: "heavier" },
        { from: "sched", to: "gate",  label: "schedule" },
        { from: "wear",  to: "gate",  label: "wornSet" },
        { from: "ret",   to: "gate",  label: "forgetGate" },
        { from: "gate",  to: "veto",  label: "either veto" },
        { from: "gate",  to: "allow", label: "both pass" },
        { from: "veto",  to: "retry", label: "defer" },
      ],
    },
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 2 — Dual-veto decision table 200: Veto-1 (wear) × Veto-2 (retention).
    //           (Sheet 2 of 3)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 2,
      caption: "FIG. 2 — Decision table 200: Veto-1 (wear) × Veto-2 (retention); ALLOW only when both clear",
      draw: [
        { op: "text", x: 5, y: 3, w: 90, align: "center", size: 9, bold: true,
          text: "DECISION TABLE 200 — Veto-1 (wear) \u00D7 Veto-2 (retention floor)" },
        { op: "text", x: 36, y: 15, w: 25, align: "center", size: 8, bold: true,
          text: "Retention OK\nforget \u2265 floor" },
        { op: "text", x: 64, y: 15, w: 25, align: "center", size: 8, bold: true,
          text: "Retention LOW\nforget < floor" },
        { op: "text", x: 5,  y: 27, w: 27, align: "center", size: 8, bold: true,
          text: "Heavier\nNOT WORN" },
        { op: "text", x: 5,  y: 58, w: 27, align: "center", size: 8, bold: true,
          text: "Heavier\nWORN" },
        { op: "rect", x: 34, y: 22, w: 26, h: 18, size: 7.5, bold: true,
          text: "210: ALLOW\n(both pass)" },
        { op: "rect", x: 62, y: 22, w: 26, h: 18, size: 7.5,
          text: "212: VETO\n(retention low\nTRWCG.2)" },
        { op: "rect", x: 34, y: 55, w: 26, h: 18, size: 7.5,
          text: "214: VETO\n(worn\nTRWCG.1)" },
        { op: "rect", x: 62, y: 55, w: 26, h: 18, size: 7.5,
          text: "216: VETO\n(both vetoes)" },
        { op: "text", x: 5, y: 82, w: 90, align: "center", size: 8, bold: true,
          text: "TRWCG.1 (wear veto soundness): heavier \u2208 wornSet \u21D2 gate = VETO." },
        { op: "text", x: 5, y: 91, w: 90, align: "center", size: 8, bold: true,
          text: "TRWCG.2 (retention veto soundness): forgetGate(heavier) < floor \u21D2 gate = VETO." },
        { op: "text", x: 5, y: 99, w: 90, align: "center", size: 7, ital: true,
          text: "TRWCG strictly subsumes WRCG (#44): TRWCG veto set \u2287 WRCG veto set." },
      ],
    },
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 3 — Subsumption proof diagram 300. (Sheet 3 of 3)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 3,
      caption: "FIG. 3 — TRWCG.3 subsumption: every WRCG veto is a TRWCG veto; TRWCG adds retention-only vetoes not covered by WRCG",
      draw: [
        { op: "text", x: 5, y: 3, w: 90, align: "center", size: 9, bold: true,
          text: "SUBSUMPTION DIAGRAM 300 — TRWCG (#50) subsumes WRCG (#44)" },
        { op: "rect", x: 6,  y: 15, w: 40, h: 24, size: 7.5,
          text: "310: WRCG (#44)\nSingle veto:\nif heavier \u2208 wornSet\n  \u21D2 VETO.\nOtherwise ALLOW." },
        { op: "rect", x: 54, y: 15, w: 40, h: 24, size: 7.5, bold: true,
          text: "320: TRWCG (#50)\nDual veto:\nif heavier \u2208 wornSet\n  OR forgetGate < floor\n  \u21D2 VETO.\nOtherwise ALLOW." },
        { op: "arrow", x1: 46, y1: 27, x2: 54, y2: 27 },
        { op: "text", x: 5, y: 48, w: 90, align: "center", size: 8, bold: true,
          text: "TRWCG.3 (subsumption): WRCG veto condition \u21D2 TRWCG veto condition." },
        { op: "text", x: 5, y: 58, w: 90, align: "center", size: 8, bold: true,
          text: "Proof: if heavier \u2208 wornSet then Veto-1 fires in TRWCG \u21D2 gate = VETO." },
        { op: "text", x: 5, y: 68, w: 90, align: "center", size: 8, bold: true,
          text: "TRWCG = ALLOW \u21D2 WRCG = ALLOW (contrapositive)." },
        { op: "text", x: 5, y: 78, w: 90, align: "center", size: 8, bold: true,
          text: "Additional TRWCG vetoes (retention only, quadrant 212) are strict extensions" },
        { op: "text", x: 5, y: 87, w: 90, align: "center", size: 8, bold: true,
          text: "not covered by WRCG — the veto set is strictly larger." },
        { op: "text", x: 5, y: 97, w: 90, align: "center", size: 7, ital: true,
          text: "TRWCG.1/2/3: formal/LeapB/TripleRetentionWearCoherenceGate_Properties.thy (Isabelle/HOL, no sorrys)." },
      ],
    },
  ],
};

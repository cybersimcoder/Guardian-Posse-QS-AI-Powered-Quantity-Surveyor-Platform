/**
 * Drawing spec — GP-NP-54: Geodesic-Gated Evolution Veto (GGEV, PCM-XXXI).
 * 3 sheets. Reference numerals:
 *   FIG. 1 — 100-series (system overview)
 *   FIG. 2 — 200-series (three-class ownership taxonomy)
 *   FIG. 3 — 300-series (worked commit-sequence example)
 * 37 CFR 1.84: black-and-white line art, Letter portrait (612×792 pt), ≥1/8" text.
 */
export default {
  slug: "54-ggev-geodesic-gated-evolution-veto",
  shortTitle: "GGEV — Geodesic-Gated Evolution Veto (PCM-XXXI)  ·  GP-NP-54",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR VETO-GATING EVOLUTION ENGINE CANDIDATE PATTERN INDICES AGAINST GEODESIC TILE NETWORK OWNERSHIP CLASSIFICATION PRIOR TO COMMIT",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-54",
  figures: [
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 1 — System 100: EvolutionEngine 110, GeodesicTileNetwork 120,
    //           GGEV classifier 130 (inventive), verdicts: orphan 140,
    //           owned-single 150, owned-multi 160, veto 170, allow 180.
    //           (Sheet 1 of 3)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 1,
      caption: "FIG. 1 — System overview: GGEV classifier 130 classifies candidate patternIndex before commit; veto 170 blocks orphan and owned-multi",
      nodes: [
        { id: "evo",   x: 24, y: 8,  w: 44, h: 11, shape: "rect", size: 7.5,
          text: "EVOLUTION ENGINE 110 (PCM-V)\ncandidate patternIndex" },
        { id: "gtn",   x: 76, y: 8,  w: 44, h: 11, shape: "rect", size: 7.5,
          text: "GEODESIC TILE NETWORK 120 (PCM-VIII)\ntile subsets (live snapshot)" },
        { id: "class", x: 50, y: 30, w: 54, h: 12, shape: "rect", bold: true, primary: true, size: 7.5,
          text: "GGEV CLASSIFIER 130\nclassify patternIndex ownership" },
        { id: "orph",  x: 12, y: 53, w: 24, h: 10, shape: "rect", size: 7.5,
          text: "ORPHAN 140\n(no tile owns it)" },
        { id: "sing",  x: 50, y: 53, w: 24, h: 10, shape: "rect", bold: true, size: 7.5,
          text: "OWNED-SINGLE 150\n(one tile)" },
        { id: "mult",  x: 88, y: 53, w: 26, h: 10, shape: "rect", size: 7.5,
          text: "OWNED-MULTI 160\n(multiple tiles)" },
        { id: "veto",  x: 50, y: 74, w: 28, h: 10, shape: "rect", size: 7,
          text: "VETO 170\n(no commit)" },
        { id: "allow", x: 50, y: 91, w: 28, h: 9,  shape: "rect", bold: true, size: 7.5,
          text: "ALLOW 180\n(commit to tile)" },
      ],
      edges: [
        { from: "evo",   to: "class", label: "patternIndex" },
        { from: "gtn",   to: "class", label: "tile snapshot" },
        { from: "class", to: "orph",  label: "orphan" },
        { from: "class", to: "sing",  label: "single owner" },
        { from: "class", to: "mult",  label: "multi owner" },
        { from: "orph",  to: "veto",  label: "GGEV.1" },
        { from: "mult",  to: "veto",  label: "GGEV.3" },
        { from: "sing",  to: "allow", label: "GGEV.2" },
      ],
    },
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 2 — Ownership taxonomy 200 and formal properties GGEV.1/2/3.
    //           (Sheet 2 of 3)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 2,
      caption: "FIG. 2 — Three-class ownership taxonomy: ORPHAN 210 (VETO), OWNED-SINGLE 220 (ALLOW), OWNED-MULTI 230 (VETO)",
      draw: [
        { op: "text", x: 5, y: 3, w: 90, align: "center", size: 9, bold: true,
          text: "OWNERSHIP TAXONOMY 200 — classification of patternIndex membership" },
        { op: "rect", x: 5,  y: 14, w: 25, h: 22, size: 7.5,
          text: "210: ORPHAN\npatternIndex \u2209\n\u22C3 tileSubsets.\nGGEV.1:\n\u21D2 VETO." },
        { op: "rect", x: 36, y: 14, w: 28, h: 22, size: 7.5, bold: true,
          text: "220: OWNED-SINGLE\npatternIndex \u2208\nexactly one tile\nsubset.\nGGEV.2:\n\u21D2 ALLOW." },
        { op: "rect", x: 71, y: 14, w: 24, h: 22, size: 7.5,
          text: "230: OWNED-MULTI\npatternIndex \u2208\ntwo or more\ntile subsets.\nGGEV.3:\n\u21D2 VETO." },
        { op: "text", x: 5, y: 45, w: 90, align: "center", size: 8, bold: true,
          text: "GGEV.1 (orphan veto): patternIndex \u2209 \u22C3 tileSubsets \u21D2 gate = VETO." },
        { op: "text", x: 5, y: 55, w: 90, align: "center", size: 8, bold: true,
          text: "GGEV.2 (single allow): |\u007BT | patternIndex \u2208 T.subset\u007D| = 1 \u21D2 gate = ALLOW." },
        { op: "text", x: 5, y: 65, w: 90, align: "center", size: 8, bold: true,
          text: "GGEV.3 (multi veto): |\u007BT | patternIndex \u2208 T.subset\u007D| > 1 \u21D2 gate = VETO." },
        { op: "text", x: 5, y: 77, w: 90, align: "center", size: 8, bold: true,
          text: "Multi-ownership veto prevents a candidate from being committed to an ambiguous" },
        { op: "text", x: 5, y: 86, w: 90, align: "center", size: 8, bold: true,
          text: "tile, which would violate the geodesic network\u2019s single-ownership invariant." },
        { op: "text", x: 5, y: 97, w: 90, align: "center", size: 7, ital: true,
          text: "GGEV.1/2/3: formal/LeapB/GeodesicGatedEvolutionVeto_Properties.thy (Isabelle/HOL, no sorrys)." },
      ],
    },
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 3 — Worked example 300: commit sequence with live tile overlap.
    //           (Sheet 3 of 3)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 3,
      caption: "FIG. 3 — Worked example: p=1 ALLOW (single owner), p=6 VETO (orphan), p=5 ALLOW; tile overlap converts ALLOW to VETO",
      draw: [
        { op: "text", x: 5, y: 3, w: 90, align: "center", size: 9, bold: true,
          text: "WORKED EXAMPLE 300 — tile subsets A={0,1,2}, B={3,4,5}" },
        { op: "rect", x: 4,  y: 15, w: 25, h: 18, size: 7,
          text: "310\ncandidate p=1\n\u2208 A only\nowned-single\n\u2192 ALLOW\ncommit to A" },
        { op: "rect", x: 35, y: 15, w: 25, h: 18, size: 7,
          text: "320\ncandidate p=6\n\u2209 A or B\norphan\n\u2192 VETO\nno commit" },
        { op: "rect", x: 66, y: 15, w: 25, h: 18, size: 7,
          text: "330\ncandidate p=5\n\u2208 B only\nowned-single\n\u2192 ALLOW\ncommit to B" },
        { op: "text", x: 5, y: 42, w: 90, align: "center", size: 8, bold: true,
          text: "Tile overlap scenario 340:" },
        { op: "text", x: 5, y: 51, w: 90, align: "center", size: 8, bold: true,
          text: "If a tile B\u2032={3,4,5,1} is later introduced, p=1 becomes owned-multi (\u2208 A and B\u2032)." },
        { op: "text", x: 5, y: 61, w: 90, align: "center", size: 8, bold: true,
          text: "GGEV.3 fires \u21D2 VETO. A prior ALLOW for p=1 does not cache the classification;" },
        { op: "text", x: 5, y: 70, w: 90, align: "center", size: 8, bold: true,
          text: "GGEV 130 re-classifies on every commit attempt against the live tile snapshot." },
        { op: "text", x: 5, y: 97, w: 90, align: "center", size: 7, ital: true,
          text: "GGEV.1/2/3: formal/LeapB/GeodesicGatedEvolutionVeto_Properties.thy (Isabelle/HOL, no sorrys)." },
      ],
    },
  ],
};

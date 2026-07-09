/**
 * Drawing spec — GP-NP-52: Geodesic Port-Bound Tile Attestation (GPBTA, PCM-XXIX).
 * 3 sheets. Reference numerals:
 *   FIG. 1 — 100-series (system overview)
 *   FIG. 2 — 200-series (three-class tile taxonomy)
 *   FIG. 3 — 300-series (worked example: portA={0,1,2}, portB={3,4,5})
 * 37 CFR 1.84: black-and-white line art, Letter portrait (612×792 pt), ≥1/8" text.
 */
export default {
  slug: "52-gpbta-geodesic-port-bound-tile-attestation",
  shortTitle: "GPBTA — Geodesic Port-Bound Tile Attestation (PCM-XXIX)  ·  GP-NP-52",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR CLASSIFYING AND ATTESTATION-GATING GEODESIC TILE ACCESS AGAINST DUAL-PORT INDEX ISOLATION BOUNDARIES",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-52",
  figures: [
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 1 — System 100: GeodesicTileNetwork 110, DualPortIsolation 120,
    //           GPBTA classifier 130 (inventive), access check 140,
    //           allow 150, veto 160. (Sheet 1 of 3)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 1,
      caption: "FIG. 1 — System overview: GPBTA classifier 130 classifies each tile; access gate 140 vetoes mixed tiles and port-mismatched pure tiles",
      nodes: [
        { id: "gtn",   x: 24, y: 8,  w: 44, h: 11, shape: "rect", size: 7.5,
          text: "GEODESIC TILE NETWORK 110 (PCM-VIII)\ntile subsets: setA, setB" },
        { id: "dpi",   x: 76, y: 8,  w: 44, h: 11, shape: "rect", size: 7.5,
          text: "DUAL PORT ISOLATION 120 (PCM-III)\nindex split: portA indices / portB indices" },
        { id: "class", x: 50, y: 30, w: 52, h: 12, shape: "rect", bold: true, primary: true, size: 7.5,
          text: "GPBTA CLASSIFIER 130\nclassify tile: pure-A / pure-B / mixed" },
        { id: "req",   x: 50, y: 52, w: 52, h: 11, shape: "diamond", size: 7.5,
          text: "140: routed access\nport \u2260 tile\u2019s port ?" },
        { id: "allow", x: 20, y: 74, w: 30, h: 10, shape: "rect", bold: true, size: 7.5,
          text: "ALLOW 150\n(pure tile + port match)" },
        { id: "veto",  x: 80, y: 74, w: 30, h: 10, shape: "rect", size: 7.5,
          text: "VETO 160\n(mixed or mismatch)" },
      ],
      edges: [
        { from: "gtn",   to: "class", label: "tile sets" },
        { from: "dpi",   to: "class", label: "index split" },
        { from: "class", to: "req",   label: "class + request" },
        { from: "req",   to: "allow", label: "pure + match" },
        { from: "req",   to: "veto",  label: "mixed or mismatch" },
      ],
    },
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 2 — Three-class taxonomy 200 and formal properties GPBTA.1/2/3.
    //           (Sheet 2 of 3)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 2,
      caption: "FIG. 2 — Tile taxonomy: PURE-A 210, PURE-B 220, MIXED 230; GPBTA.1 vetoes mixed, .2 allows pure match, .3 vetoes pure mismatch",
      draw: [
        { op: "text", x: 5, y: 3, w: 90, align: "center", size: 9, bold: true,
          text: "TILE TAXONOMY 200 — classification of tile index membership" },
        { op: "rect", x: 5,  y: 15, w: 26, h: 22, size: 7.5, bold: true,
          text: "210: PURE-A\nAll tile indices\n\u2208 portA set.\nPort A access:\nALLOW (GPBTA.2)\nPort B access:\nVETO (GPBTA.3)" },
        { op: "rect", x: 37, y: 15, w: 26, h: 22, size: 7.5, bold: true,
          text: "220: PURE-B\nAll tile indices\n\u2208 portB set.\nPort B access:\nALLOW (GPBTA.2)\nPort A access:\nVETO (GPBTA.3)" },
        { op: "rect", x: 69, y: 15, w: 26, h: 22, size: 7.5,
          text: "230: MIXED\nTile contains\nboth port-A\nand port-B\nindices.\nAny port:\nVETO (GPBTA.1)" },
        { op: "text", x: 5, y: 46, w: 90, align: "center", size: 8, bold: true,
          text: "GPBTA.1 (veto completeness): mixed tile 230 \u21D2 gate = VETO for any port." },
        { op: "text", x: 5, y: 56, w: 90, align: "center", size: 8, bold: true,
          text: "GPBTA.2 (pure correctness): pure-X tile + port-X access \u21D2 gate = ALLOW." },
        { op: "text", x: 5, y: 66, w: 90, align: "center", size: 8, bold: true,
          text: "GPBTA.3 (isolation): pure-X tile + port-Y access (X\u2260Y) \u21D2 gate = VETO." },
        { op: "text", x: 5, y: 97, w: 90, align: "center", size: 7, ital: true,
          text: "GPBTA.1/2/3: formal/LeapB/GeodesicPortBoundTileAttestation_Properties.thy (Isabelle/HOL, no sorrys)." },
      ],
    },
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 3 — Worked example 300: portA={0,1,2}, portB={3,4,5}.
    //           (Sheet 3 of 3)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 3,
      caption: "FIG. 3 — Worked example: T1 pure-A (ALLOW portA / VETO portB), T2 pure-B, T3 mixed (VETO any port)",
      draw: [
        { op: "text", x: 5, y: 3, w: 90, align: "center", size: 9, bold: true,
          text: "WORKED EXAMPLE 300 — portA={0,1,2}, portB={3,4,5}" },
        { op: "rect", x: 5,  y: 15, w: 26, h: 18, size: 7.5, bold: true,
          text: "310: Tile T1\nindices={0,1}\nall \u2208 portA\n\u2192 PURE-A" },
        { op: "rect", x: 37, y: 15, w: 26, h: 18, size: 7.5, bold: true,
          text: "320: Tile T2\nindices={3,4}\nall \u2208 portB\n\u2192 PURE-B" },
        { op: "rect", x: 69, y: 15, w: 26, h: 18, size: 7.5,
          text: "330: Tile T3\nindices={2,3}\nsplit A+B\n\u2192 MIXED" },
        { op: "text", x: 5, y: 42, w: 90, align: "center", size: 8, bold: true,
          text: "Access checks:" },
        { op: "text", x: 5, y: 51, w: 90, align: "center", size: 8, bold: true,
          text: "340: Port A reads T1 \u2192 ALLOW.   350: Port B reads T2 \u2192 ALLOW." },
        { op: "text", x: 5, y: 61, w: 90, align: "center", size: 8, bold: true,
          text: "360: Port B reads T1 \u2192 VETO (GPBTA.3 port-mismatch)." },
        { op: "text", x: 5, y: 71, w: 90, align: "center", size: 8, bold: true,
          text: "370: Port A reads T2 \u2192 VETO (GPBTA.3 port-mismatch)." },
        { op: "text", x: 5, y: 81, w: 90, align: "center", size: 8, bold: true,
          text: "380: Port A reads T3 \u2192 VETO (GPBTA.1 mixed).   Port B reads T3 \u2192 VETO (GPBTA.1 mixed)." },
        { op: "text", x: 5, y: 91, w: 90, align: "center", size: 7,
          text: "Classification is deterministic from the tile\u2019s index set; no access-time state required." },
        { op: "text", x: 5, y: 99, w: 90, align: "center", size: 7, ital: true,
          text: "GPBTA.1/2/3: formal/LeapB/GeodesicPortBoundTileAttestation_Properties.thy (Isabelle/HOL, no sorrys)." },
      ],
    },
  ],
};

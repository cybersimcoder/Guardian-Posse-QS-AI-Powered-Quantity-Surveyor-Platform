/**
 * Drawing spec — Patent 52: Geodesic Port-Bound Tile Attestation (GPBTA, PCM-XXIX).
 * Figures match applications/52-gpbta-geodesic-port-bound-tile-attestation.md (3 sheets).
 */
export default {
  slug: "52-gpbta-geodesic-port-bound-tile-attestation",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR CLASSIFYING AND ATTESTATION-GATING GEODESIC TILE ACCESS AGAINST DUAL-PORT INDEX ISOLATION BOUNDARIES",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-52",
  figures: [
    // FIG. 1 — GPBTA system block diagram
    {
      n: 1,
      nodes: [
        { id: "gtn",   x: 26, y: 8,  w: 44, h: 11, shape: "rect", size: 7.5,
          text: "GEODESIC TILE NETWORK (PCM-VIII)\ntile subsets: setA, setB" },
        { id: "dpi",   x: 74, y: 8,  w: 44, h: 11, shape: "rect", size: 7.5,
          text: "DUAL PORT ISOLATION (PCM-III)\nindex split: portA indices / portB indices" },
        { id: "class", x: 50, y: 30, w: 50, h: 12, shape: "rect", bold: true, size: 7.5,
          text: "GPBTA CLASSIFIER\nclassify tile as pure-A / pure-B / mixed" },
        { id: "req",   x: 50, y: 52, w: 50, h: 11, shape: "diamond", size: 7.5,
          text: "Routed access\nport \u2260 tile\u2019s port?" },
        { id: "allow", x: 22, y: 74, w: 28, h: 10, shape: "rect", bold: true, size: 7.5,
          text: "ALLOW\n(pure tile, port match)" },
        { id: "veto",  x: 78, y: 74, w: 28, h: 10, shape: "rect", size: 7.5,
          text: "VETO\n(mixed or mismatch)" },
      ],
      edges: [
        { from: "gtn",   to: "class" },
        { from: "dpi",   to: "class" },
        { from: "class", to: "req" },
        { from: "req",   to: "allow", label: "pure + match" },
        { from: "req",   to: "veto",  label: "mixed or mismatch" },
      ],
    },
    // FIG. 2 — three-class tile taxonomy
    {
      n: 2,
      draw: [
        { op: "text", x: 5, y: 3, w: 90, align: "center", size: 9, bold: true,
          text: "GPBTA tile classification taxonomy" },
        { op: "rect", x: 6,  y: 16, w: 24, h: 18, size: 7.5, bold: true,
          text: "PURE-A\nAll tile indices\n\u2208 portA set.\nAccess from Port A:\nALLOW.\nAccess from Port B:\nVETO." },
        { op: "rect", x: 38, y: 16, w: 24, h: 18, size: 7.5, bold: true,
          text: "PURE-B\nAll tile indices\n\u2208 portB set.\nAccess from Port B:\nALLOW.\nAccess from Port A:\nVETO." },
        { op: "rect", x: 70, y: 16, w: 24, h: 18, size: 7.5,
          text: "MIXED\nTile contains\nboth port indices.\nAccess from\nANY port:\nVETO\n(always)." },
        { op: "text", x: 5, y: 44, w: 90, align: "center", size: 8, bold: true,
          text: "GPBTA.1 (veto completeness): mixed tile \u21D2 gate = VETO for any port." },
        { op: "text", x: 5, y: 53, w: 90, align: "center", size: 8, bold: true,
          text: "GPBTA.2 (pure correctness): pure-X tile + port-X access \u21D2 gate = ALLOW." },
        { op: "text", x: 5, y: 62, w: 90, align: "center", size: 8, bold: true,
          text: "GPBTA.3 (isolation): pure-X tile + port-Y access (X\u2260Y) \u21D2 gate = VETO." },
        { op: "text", x: 5, y: 93, w: 90, align: "center", size: 7, ital: true,
          text: "GPBTA.1/2/3: formal/LeapB/GeodesicPortBoundTileAttestation_Properties.thy (Isabelle/HOL, no sorrys)." },
      ],
    },
    // FIG. 3 — worked example with tile index sets
    {
      n: 3,
      draw: [
        { op: "text", x: 5, y: 3, w: 90, align: "center", size: 9, bold: true,
          text: "Worked example: tile classification over portA={0,1,2}, portB={3,4,5}" },
        { op: "rect", x: 6,  y: 16, w: 25, h: 16, size: 7.5, bold: true,
          text: "tile T1\nindices={0,1}\nall \u2208 portA\n\u2192 PURE-A" },
        { op: "rect", x: 37, y: 16, w: 25, h: 16, size: 7.5, bold: true,
          text: "tile T2\nindices={3,4}\nall \u2208 portB\n\u2192 PURE-B" },
        { op: "rect", x: 68, y: 16, w: 25, h: 16, size: 7.5,
          text: "tile T3\nindices={2,3}\nsplit A+B\n\u2192 MIXED" },
        { op: "text", x: 5, y: 42, w: 90, align: "center", size: 8, bold: true,
          text: "Access checks:" },
        { op: "text", x: 5, y: 51, w: 90, align: "center", size: 8, bold: true,
          text: "Port A reads T1 \u2192 ALLOW.   Port B reads T2 \u2192 ALLOW." },
        { op: "text", x: 5, y: 60, w: 90, align: "center", size: 8, bold: true,
          text: "Port B reads T1 \u2192 VETO (port-mismatch).   Port A reads T2 \u2192 VETO (port-mismatch)." },
        { op: "text", x: 5, y: 69, w: 90, align: "center", size: 8, bold: true,
          text: "Port A reads T3 \u2192 VETO (mixed).   Port B reads T3 \u2192 VETO (mixed)." },
        { op: "text", x: 5, y: 80, w: 90, align: "center", size: 8, bold: true,
          text: "Classification is deterministic from the tile\u2019s own index set alone;" },
        { op: "text", x: 5, y: 89, w: 90, align: "center", size: 8, bold: true,
          text: "no access-time state is required beyond the tile\u2019s membership vector." },
        { op: "text", x: 5, y: 98, w: 90, align: "center", size: 7, ital: true,
          text: "GPBTA.1/2/3: formal/LeapB/GeodesicPortBoundTileAttestation_Properties.thy (Isabelle/HOL, no sorrys)." },
      ],
    },
  ],
};

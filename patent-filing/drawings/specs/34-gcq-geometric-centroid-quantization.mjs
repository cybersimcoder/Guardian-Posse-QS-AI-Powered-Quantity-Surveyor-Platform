/**
 * Drawing spec — Patent 34: Lattice-Constrained LBG Codebook Training via Bitwise Majority Centroid (GCQ, PCM-XV).
 * Figures match applications/34-gcq-geometric-centroid-quantization.md (3 sheets).
 * Coordinates normalized 0..100. See drawings/README.md.
 */
export default {
  slug: "34-gcq-geometric-centroid-quantization",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR TRAINING A BINARY-ALPHABET PHASE-CHANGE MEMORY CODEC CODEBOOK USING A LATTICE-CONSTRAINED LBG ALGORITHM WITH A BITWISE MAJORITY CENTROID THAT MINIMIZES TOTAL HAMMING DISTANCE WITHIN EACH CLUSTER",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-34",
  figures: [
    // FIG. 1 — GCQ training system block diagram
    {
      n: 1,
      nodes: [
        { id: "corpus",  x: 50, y: 8,  w: 60, h: 11, shape: "rect", size: 7.5,
          text: "TRAINING CORPUS T \u2282 {0,1}^n\n(binary source codewords)" },
        { id: "init",    x: 22, y: 28, w: 32, h: 11, shape: "rect", size: 7.5,
          text: "INITIALIZE K CENTROIDS\nc\u2081\u2026c\u2096 \u2208 {0,1}^n" },
        { id: "assign",  x: 50, y: 46, w: 56, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "ASSIGNMENT\ncluster(t) = argmin_k d_H(t, c_k)" },
        { id: "update",  x: 50, y: 62, w: 68, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "UPDATE \u2014 bitwise majority centroid\nm_j = 1 if |{v\u2208C : v_j=1}| > |C|/2 else 0" },
        { id: "conv",    x: 50, y: 79, w: 46, h: 11, shape: "diamond", size: 7.5,
          text: "NO ASSIGNMENT\nCHANGES?" },
        { id: "cb",      x: 80, y: 91, w: 36, h: 9,  shape: "rect", bold: true, size: 7.5,
          text: "VERSIONED CODEBOOK\n(SHA-256 of weights)" },
      ],
      edges: [
        { from: "corpus", to: "init" },
        { from: "corpus", to: "assign" },
        { from: "init",   to: "assign" },
        { from: "assign", to: "update" },
        { from: "update", to: "conv" },
        { from: "conv",   to: "assign", label: "no \u2192 iterate" },
        { from: "conv",   to: "cb",     label: "yes \u2192 halt" },
      ],
    },
    // FIG. 2 — Voronoi partition of {0,1}^3 under Hamming distance
    {
      n: 2,
      draw: [
        { op: "text", x: 5, y: 4, w: 90, align: "center", size: 9, bold: true,
          text: "Voronoi partition of {0,1}^3 under Hamming distance \u2014 3 clusters + majority centroids" },
        // cube vertices (schematic)
        { op: "rect", x: 16, y: 14, w: 14, h: 9, size: 7, text: "000" },
        { op: "rect", x: 36, y: 14, w: 14, h: 9, size: 7, text: "001" },
        { op: "rect", x: 56, y: 14, w: 14, h: 9, size: 7, text: "010" },
        { op: "rect", x: 76, y: 14, w: 14, h: 9, size: 7, text: "011" },
        { op: "rect", x: 16, y: 36, w: 14, h: 9, size: 7, text: "100" },
        { op: "rect", x: 36, y: 36, w: 14, h: 9, size: 7, text: "101" },
        { op: "rect", x: 56, y: 36, w: 14, h: 9, size: 7, text: "110" },
        { op: "rect", x: 76, y: 36, w: 14, h: 9, round: true, bold: true, size: 7, text: "111 \u2190c*" },
        // cluster labels
        { op: "text", x: 5, y: 54, w: 90, align: "center", size: 8, bold: true,
          text: "Cluster A \u2286 {000,001,010,100} \u2014 majority centroid = 000" },
        { op: "text", x: 5, y: 63, w: 90, align: "center", size: 8,
          text: "Cluster B \u2286 {011,101,110} \u2014 majority centroid = 111 (GCQ.1: minimizes \u03a3 d_H)" },
        { op: "text", x: 5, y: 72, w: 90, align: "center", size: 7.5, ital: true,
          text: "Arithmetic mean of Cluster B = (1, 1, 1) \u2014 on-lattice; matches majority centroid here." },
        { op: "text", x: 5, y: 81, w: 90, align: "center", size: 7.5, ital: true,
          text: "Arithmetic mean of Cluster A = (0.25, 0.25, 0.25) \u2014 off-lattice; majority centroid = 000 (on-lattice)." },
        { op: "text", x: 5, y: 90, w: 90, align: "center", size: 7, ital: true,
          text: "GCQ.1 proved: bitwise majority centroid minimizes total Hamming distance within each cluster (Isabelle/HOL, no sorrys)." },
      ],
    },
    // FIG. 3 — Bitwise majority centroid update flowchart
    {
      n: 3,
      draw: [
        { op: "text", x: 5, y: 4, w: 90, align: "center", size: 9, bold: true,
          text: "Bitwise majority centroid update \u2014 per bit position j = 0 \u2026 n\u22121" },
        { op: "rect", x: 35, y: 12, w: 30, h: 9, size: 7.5, text: "j = 0" },
        { op: "arrow", x1: 50, y1: 21, x2: 50, y2: 28 },
        { op: "rect", x: 25, y: 28, w: 50, h: 10, size: 7.5,
          text: "count_1 = |{v \u2208 C : v_j = 1}|" },
        { op: "arrow", x1: 50, y1: 38, x2: 50, y2: 45 },
        { op: "rect", x: 28, y: 45, w: 44, h: 10, shape: "diamond", size: 7.5,
          text: "count_1 > |C|/2?" },
        { op: "rect", x: 10, y: 63, w: 28, h: 9, size: 7.5, text: "c_k[j] = 1" },
        { op: "rect", x: 62, y: 63, w: 28, h: 9, size: 7.5, text: "c_k[j] = 0" },
        { op: "arrow", x1: 36, y1: 55, x2: 24, y2: 63 },
        { op: "arrow", x1: 64, y1: 55, x2: 76, y2: 63 },
        { op: "text", x: 14, y: 61, w: 14, align: "center", size: 7, text: "yes" },
        { op: "text", x: 72, y: 61, w: 14, align: "center", size: 7, text: "no" },
        { op: "arrow", x1: 24, y1: 72, x2: 50, y2: 78 },
        { op: "arrow", x1: 76, y1: 72, x2: 50, y2: 78 },
        { op: "rect", x: 30, y: 78, w: 40, h: 9, size: 7.5, shape: "diamond",
          text: "j < n\u22121?" },
        { op: "arrow", x1: 42, y1: 87, x2: 42, y2: 93 },
        { op: "text", x: 28, y: 86, w: 14, align: "center", size: 7, text: "no" },
        { op: "rect", x: 28, y: 93, w: 44, h: 7, round: true, bold: true, size: 7.5,
          text: "CENTROID UPDATED" },
        { op: "text", x: 64, y: 82, w: 24, align: "center", size: 7, ital: true, text: "yes \u2192 j++" },
      ],
    },
  ],
};

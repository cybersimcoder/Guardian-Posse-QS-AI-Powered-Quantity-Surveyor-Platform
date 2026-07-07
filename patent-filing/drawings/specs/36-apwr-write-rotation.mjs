/**
 * Drawing spec — Patent 36: APWR k-d tree wear leveling via (Z/2Z)^(D-1) subtree swaps (PCM-XVII).
 * Figures match applications/36-apwr-write-rotation.md (3 sheets).
 */
export default {
  slug: "36-apwr-write-rotation",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR WEAR-LEVELING A k-d TREE PHASE-CHANGE MEMORY ARRAY BY APPLYING SUBTREE-SWAP PERMUTATIONS FROM THE AUTOMORPHISM GROUP (\u2124/2\u2124)^(D\u22121) WITH A PROVED CONVERGENCE BOUND",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-36",
  figures: [
    // FIG. 1 — APWR system block diagram
    {
      n: 1,
      nodes: [
        { id: "writes",  x: 50, y: 8,  w: 50, h: 11, shape: "rect", size: 7.5,
          text: "PCM WRITE STREAM\n(k-d tree leaf addresses)" },
        { id: "table",   x: 20, y: 28, w: 32, h: 11, shape: "rect", size: 7.5,
          text: "APWR WEAR TABLE\n(per-leaf write counts)" },
        { id: "check",   x: 66, y: 28, w: 42, h: 11, shape: "diamond", size: 7.5,
          text: "WEAR DIFF\n> \u0394_max?" },
        { id: "select",  x: 50, y: 48, w: 48, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "SELECT node n* at highest\nlevel where diff > \u0394_max" },
        { id: "swap",    x: 50, y: 65, w: 56, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "APPLY AUTOMORPHISM at n*\n(swap left/right subtree pointers)" },
        { id: "update",  x: 50, y: 82, w: 48, h: 11, shape: "rect", size: 7.5,
          text: "UPDATE wear table\ncheck parent node" },
        { id: "crta",    x: 50, y: 95, w: 54, h: 5,  shape: "rect", size: 7,
          text: "CRTA tag \u2190 rotation state \u2208 (\u2124/2\u2124)^(D\u22121)" },
      ],
      edges: [
        { from: "writes", to: "table" },
        { from: "writes", to: "check" },
        { from: "table",  to: "check" },
        { from: "check",  to: "select", label: "yes" },
        { from: "select", to: "swap" },
        { from: "swap",   to: "update" },
        { from: "update", to: "crta" },
      ],
    },
    // FIG. 2 — k-d tree D=3 with automorphism group
    {
      n: 2,
      draw: [
        { op: "text", x: 5, y: 4, w: 90, align: "center", size: 9, bold: true,
          text: "k-d tree depth D=3 \u2014 4 internal nodes, 8 leaves, automorphism group (\u2124/2\u2124)^2" },
        // root
        { op: "rect", x: 43, y: 12, w: 14, h: 9, round: true, bold: true, size: 7, text: "n_0\n(root)" },
        // level 1
        { op: "rect", x: 20, y: 28, w: 14, h: 9, size: 7, text: "n_1" },
        { op: "rect", x: 66, y: 28, w: 14, h: 9, size: 7, text: "n_2" },
        { op: "arrow", x1: 46, y1: 21, x2: 27, y2: 28 },
        { op: "arrow", x1: 54, y1: 21, x2: 73, y2: 28 },
        // level 2 (leaves)
        { op: "rect", x: 8,  y: 46, w: 12, h: 9, size: 6.5, text: "L0\n000" },
        { op: "rect", x: 22, y: 46, w: 12, h: 9, size: 6.5, text: "L1\n001" },
        { op: "rect", x: 36, y: 46, w: 12, h: 9, size: 6.5, text: "L2\n010" },
        { op: "rect", x: 50, y: 46, w: 12, h: 9, size: 6.5, text: "L3\n011" },
        { op: "rect", x: 62, y: 46, w: 12, h: 9, size: 6.5, text: "L4\n100" },
        { op: "rect", x: 74, y: 46, w: 12, h: 9, size: 6.5, text: "L5\n101" },
        { op: "rect", x: 62, y: 60, w: 12, h: 9, size: 6.5, text: "L6\n110" },
        { op: "rect", x: 74, y: 60, w: 12, h: 9, size: 6.5, text: "L7\n111" },
        { op: "arrow", x1: 22, y1: 37, x2: 14, y2: 46 },
        { op: "arrow", x1: 23, y1: 37, x2: 28, y2: 46 },
        { op: "arrow", x1: 71, y1: 37, x2: 56, y2: 46 },
        { op: "arrow", x1: 73, y1: 37, x2: 68, y2: 46 },
        { op: "text", x: 5, y: 72, w: 90, align: "center", size: 8, bold: true,
          text: "Automorphism group (\u2124/2\u2124)^2 \u2014 4 elements: (0,0), (1,0), (0,1), (1,1)" },
        { op: "text", x: 5, y: 81, w: 90, align: "center", size: 7.5, ital: true,
          text: "(1,0): swap subtrees of n_0 (L0-L3 \u2194 L4-L7). (0,1): swap subtrees of n_1 (L0-L1 \u2194 L2-L3)." },
        { op: "text", x: 5, y: 90, w: 90, align: "center", size: 7, ital: true,
          text: "Each swap preserves spatial indexing; pointer-only O(1) operation. APWR.1: convergence in O(2^(D\u22121)) swaps." },
      ],
    },
    // FIG. 3 — APWR convergence argument flowchart
    {
      n: 3,
      draw: [
        { op: "text", x: 5, y: 4, w: 90, align: "center", size: 9, bold: true,
          text: "APWR convergence argument \u2014 O(2^(D\u22121)) swap bound" },
        { op: "rect", x: 28, y: 12, w: 44, h: 10, size: 7.5,
          text: "Wear differential \u0394 at internal node n*" },
        { op: "arrow", x1: 50, y1: 22, x2: 50, y2: 29 },
        { op: "rect", x: 28, y: 29, w: 44, h: 10, shape: "diamond", size: 7.5,
          text: "\u0394 > \u0394_max?" },
        { op: "rect", x: 28, y: 46, w: 44, h: 10, bold: true, size: 7.5,
          text: "SWAP subtrees at n*\n(\u0394 at n* strictly reduced)" },
        { op: "arrow", x1: 50, y1: 39, x2: 50, y2: 46 },
        { op: "arrow", x1: 50, y1: 56, x2: 50, y2: 63 },
        { op: "rect", x: 25, y: 63, w: 50, h: 10, size: 7.5,
          text: "n* state \u2208 (\u2124/2\u2124): can change\nstate at most once per cycle" },
        { op: "arrow", x1: 50, y1: 73, x2: 50, y2: 80 },
        { op: "rect", x: 28, y: 80, w: 44, h: 10, size: 7.5,
          text: "Total swaps \u2264 2^(D\u22121)\n(one per internal node)" },
        { op: "arrow", x1: 50, y1: 90, x2: 50, y2: 96 },
        { op: "rect", x: 22, y: 96, w: 56, h: 5, round: true, bold: true, size: 7,
          text: "UNIFORM WEAR \u2014 APWR.1 proved (Isabelle/HOL, no sorrys)" },
      ],
    },
  ],
};

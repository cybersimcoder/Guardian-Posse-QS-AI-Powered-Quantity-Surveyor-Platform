/**
 * Drawing spec — Patent 43: Cross-Stream Temporal Binding (CSTB, PCM-XXIII) — multi-sensor sync Merkle.
 * Figures match applications/43-cstb-cross-stream-temporal-binding.md (3 sheets).
 */
export default {
  slug: "43-cstb-cross-stream-temporal-binding",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR BINDING MULTIPLE INDEPENDENTLY-VERIFIED SENSOR VIDEO STREAMS TO A SYNCHRONIZATION MERKLE ROOT WITH A FORMALLY PROVED MONOTONE JITTER BOUND",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-43",
  figures: [
    // FIG. 1 — CSTB system block diagram
    {
      n: 1,
      nodes: [
        { id: "streams", x: 50, y: 7,  w: 72, h: 11, shape: "rect", size: 7.5,
          text: "N INDEPENDENT VERIFIED STREAMS\n{streamId_i, ptsUs_i, crtaChainHead_i}" },
        { id: "sort",   x: 50, y: 26, w: 42, h: 11, shape: "rect", size: 7.5,
          text: "SORT by streamId (lexicographic)" },
        { id: "leaves", x: 50, y: 43, w: 60, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "LEAF CONSTRUCTION\nsyncLeaf[i] = SHA-256(streamId\u2016ptsUs\u2016crtaChainHead)" },
        { id: "merkle", x: 50, y: 60, w: 52, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "SYNC MERKLE ROOT\n= merkleRoot([syncLeaf[0]\u2026syncLeaf[N\u22121]])" },
        { id: "jitter", x: 22, y: 78, w: 38, h: 11, shape: "diamond", size: 7.5,
          text: "jitterUs =\nmax(ptsUs) \u2212 min(ptsUs)\n\u2264 maxJitterUs?" },
        { id: "cstb",   x: 74, y: 78, w: 38, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "CSTB TAG\nHMAC(masterCrtaHead,\nsyncRoot, jitterUs, N, seq)" },
        { id: "admit",  x: 22, y: 95, w: 30, h: 5,  shape: "rect", bold: true, size: 7,
          text: "SYNC_BOUND_ADMITTED" },
        { id: "exceed", x: 74, y: 95, w: 20, h: 5,  shape: "rect", size: 7,
          text: "JITTER_EXCEEDED" },
      ],
      edges: [
        { from: "streams", to: "sort" },
        { from: "sort",    to: "leaves" },
        { from: "leaves",  to: "merkle" },
        { from: "merkle",  to: "jitter" },
        { from: "merkle",  to: "cstb" },
        { from: "jitter",  to: "admit",  label: "yes" },
        { from: "jitter",  to: "exceed", label: "no" },
      ],
    },
    // FIG. 2 — Sync Merkle tree with 4 streams + jitter calculation
    {
      n: 2,
      draw: [
        { op: "text", x: 5, y: 4, w: 90, align: "center", size: 9, bold: true,
          text: "Synchronization Merkle tree (N=4 cameras) + jitter calculation" },
        // Leaves
        { op: "rect", x: 6,  y: 16, w: 18, h: 12, size: 6.5,
          text: "syncLeaf[0]\nCam \u03b1\nptsUs=0" },
        { op: "rect", x: 27, y: 16, w: 18, h: 12, size: 6.5,
          text: "syncLeaf[1]\nCam \u03b2\nptsUs=8000" },
        { op: "rect", x: 55, y: 16, w: 18, h: 12, size: 6.5,
          text: "syncLeaf[2]\nCam \u03b3\nptsUs=15000" },
        { op: "rect", x: 75, y: 16, w: 18, h: 12, size: 6.5,
          text: "syncLeaf[3]\nCam \u03b4\nptsUs=28000" },
        // Internal nodes
        { op: "rect", x: 14, y: 36, w: 22, h: 10, size: 7, text: "H(leaf[0]\u2016leaf[1])" },
        { op: "rect", x: 62, y: 36, w: 22, h: 10, size: 7, text: "H(leaf[2]\u2016leaf[3])" },
        { op: "arrow", x1: 15, y1: 28, x2: 19, y2: 36 },
        { op: "arrow", x1: 36, y1: 28, x2: 28, y2: 36 },
        { op: "arrow", x1: 64, y1: 28, x2: 68, y2: 36 },
        { op: "arrow", x1: 84, y1: 28, x2: 78, y2: 36 },
        // Root
        { op: "rect", x: 36, y: 54, w: 28, h: 10, round: true, bold: true, size: 7.5,
          text: "syncMerkleRoot" },
        { op: "arrow", x1: 25, y1: 46, x2: 42, y2: 54 },
        { op: "arrow", x1: 73, y1: 46, x2: 58, y2: 54 },
        // Jitter
        { op: "text", x: 5, y: 69, w: 90, align: "center", size: 8, bold: true,
          text: "jitterUs = max(ptsUs) \u2212 min(ptsUs) = 28000 \u2212 0 = 28000 \u00b5s" },
        { op: "text", x: 5, y: 78, w: 90, align: "center", size: 7.5,
          text: "maxJitterUs = 33333 \u00b5s (one frame @ 30 fps)   \u2192   28000 \u2264 33333 \u2192 SYNC_BOUND_ADMITTED" },
        { op: "text", x: 5, y: 87, w: 90, align: "center", size: 7.5, bold: true,
          text: "CSTB.2 proved: jitterUs is monotone-increasing in N (HOL.List Max/Min monotonicity)." },
        { op: "text", x: 5, y: 95, w: 90, align: "center", size: 7, ital: true,
          text: "CSTB.1/2/3: formal/LeapB/CrossStreamTemporalBinding_Properties.thy (Isabelle/HOL, no sorrys)." },
      ],
    },
    // FIG. 3 — Four-verdict state machine
    {
      n: 3,
      nodes: [
        { id: "ncheck", x: 50, y: 8,  w: 44, h: 11, shape: "diamond", size: 7.5,
          text: "N in\n[minStreams, maxStreams]?" },
        { id: "toofew", x: 14, y: 26, w: 22, h: 10, shape: "rect", size: 7.5,
          text: "TOO_FEW_\nSTREAMS" },
        { id: "toomany",x: 84, y: 26, w: 22, h: 10, shape: "rect", size: 7.5,
          text: "TOO_MANY_\nSTREAMS" },
        { id: "jgate",  x: 50, y: 28, w: 42, h: 11, shape: "diamond", size: 7.5,
          text: "jitterUs \u2264 maxJitterUs?" },
        { id: "admit",  x: 28, y: 50, w: 34, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "SYNC_BOUND_\nADMITTED" },
        { id: "exceed", x: 70, y: 50, w: 28, h: 11, shape: "rect", size: 7.5,
          text: "JITTER_\nEXCEEDED" },
      ],
      edges: [
        { from: "ncheck", to: "toofew",  label: "< min" },
        { from: "ncheck", to: "toomany", label: "> max" },
        { from: "ncheck", to: "jgate",   label: "in range" },
        { from: "jgate",  to: "admit",   label: "yes" },
        { from: "jgate",  to: "exceed",  label: "no" },
      ],
    },
  ],
};

/**
 * Drawing spec — Patent 41: GOP Boundary Commitment (GBC, PCM-XXI) — I-frame hash as Merkle leaf 0.
 * Figures match applications/41-gbc-gop-boundary-commitment.md (3 sheets).
 */
export default {
  slug: "41-gbc-gop-boundary-commitment",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR CONSTRUCTING A GROUP-OF-PICTURES MERKLE TREE IN WHICH THE SHA-256 HASH OF THE RAW INTRA-FRAME IS A MANDATORY LEAF AT POSITION ZERO, PREVENTING SPLICE ATTACKS AT GOP BOUNDARIES",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-41",
  figures: [
    // FIG. 1 — GBC system block diagram
    {
      n: 1,
      nodes: [
        { id: "iframe", x: 20, y: 8,  w: 32, h: 11, shape: "rect", size: 7.5,
          text: "RAW I-FRAME BYTES\n(pre-compression)" },
        { id: "chunks", x: 72, y: 8,  w: 32, h: 11, shape: "rect", size: 7.5,
          text: "COMPRESSED CHUNKS\nchunk_1 \u2026 chunk_N" },
        { id: "leaf0",  x: 20, y: 28, w: 32, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "LEAF[0]\n= SHA-256(rawIFrameBytes)" },
        { id: "leafk",  x: 72, y: 28, w: 32, h: 11, shape: "rect", size: 7.5,
          text: "LEAF[k]\n= SHA-256(chunk_k)" },
        { id: "merkle", x: 50, y: 48, w: 58, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "MERKLE ROOT\ngbcMerkleRoot = merkleRoot([leaf[0]\u2026leaf[N]])" },
        { id: "seq",    x: 22, y: 65, w: 36, h: 11, shape: "rect", size: 7.5,
          text: "SEQUENCE CHECK\ngopIndex strictly increasing" },
        { id: "crta",   x: 72, y: 65, w: 36, h: 11, shape: "rect", size: 7.5,
          text: "CRTA TAG\n\u2190 gbcMerkleRoot, gopIndex" },
        { id: "verdict",x: 50, y: 84, w: 60, h: 11, shape: "rect", size: 7.5,
          text: "THREE-VERDICT MODULE\nGOP_COMMITTED / SEQUENCE_VIOLATED / MISSING_IFRAME_HASH" },
      ],
      edges: [
        { from: "iframe", to: "leaf0" },
        { from: "chunks", to: "leafk" },
        { from: "leaf0",  to: "merkle" },
        { from: "leafk",  to: "merkle" },
        { from: "merkle", to: "seq" },
        { from: "merkle", to: "crta" },
        { from: "seq",    to: "verdict" },
        { from: "crta",   to: "verdict" },
      ],
    },
    // FIG. 2 — Standard vs GBC Merkle tree comparison
    {
      n: 2,
      draw: [
        { op: "text", x: 5, y: 4, w: 90, align: "center", size: 9, bold: true,
          text: "Standard GOP Merkle vs GBC GOP Merkle \u2014 splice-attack gap closed" },
        // Left: standard
        { op: "text", x: 5, y: 12, w: 44, size: 8, bold: true, text: "STANDARD (splice gap exists):" },
        { op: "rect", x: 22, y: 19, w: 36, h: 9, round: true, size: 7, text: "MERKLE ROOT" },
        { op: "rect", x: 6,  y: 34, w: 18, h: 8, size: 7, text: "SHA-256\nchunk_1" },
        { op: "rect", x: 26, y: 34, w: 18, h: 8, size: 7, text: "SHA-256\nchunk_2" },
        { op: "rect", x: 46, y: 34, w: 12, h: 8, size: 6.5, text: "\u2026" },
        { op: "arrow", x1: 15, y1: 34, x2: 30, y2: 28 },
        { op: "arrow", x1: 35, y1: 34, x2: 38, y2: 28 },
        { op: "text", x: 5, y: 46, w: 50, align: "center", size: 7, ital: true,
          text: "I-frame NOT a leaf \u2192 splice goes undetected." },
        // Right: GBC
        { op: "text", x: 52, y: 12, w: 46, size: 8, bold: true, text: "GBC (splice gap closed):" },
        { op: "rect", x: 64, y: 19, w: 36, h: 9, round: true, bold: true, size: 7,
          text: "GBC MERKLE ROOT" },
        { op: "rect", x: 52, y: 34, w: 20, h: 8, round: true, bold: true, size: 7,
          text: "LEAF[0]\nSHA-256(rawIFrame) \u2190 NEW" },
        { op: "rect", x: 74, y: 34, w: 18, h: 8, size: 7, text: "SHA-256\nchunk_1" },
        { op: "rect", x: 94, y: 34, w: 10, h: 8, size: 6.5, text: "\u2026" },
        { op: "arrow", x1: 62, y1: 34, x2: 68, y2: 28 },
        { op: "arrow", x1: 83, y1: 34, x2: 80, y2: 28 },
        { op: "text", x: 52, y: 46, w: 46, align: "center", size: 7, ital: true,
          text: "GBC.1 proved: root commits to I-frame content." },
        // Divider
        { op: "line", x1: 6, y1: 57, x2: 94, y2: 57, dash: true },
        { op: "text", x: 5, y: 61, w: 90, align: "center", size: 7.5, bold: true,
          text: "Splice attack: replace P/B frames, recompute Merkle root over replacement chunks." },
        { op: "text", x: 5, y: 70, w: 90, align: "center", size: 7.5,
          text: "Standard: new root accepted (I-frame not checked). GBC: leaf[0] changes \u2192 root rejected." },
        { op: "text", x: 5, y: 81, w: 90, align: "center", size: 7, ital: true,
          text: "GBC.1/2/3 proved in formal/LeapB/GOPBoundaryCommitment_Properties.thy (Isabelle/HOL, no sorrys)." },
      ],
    },
    // FIG. 3 — GOP sequence validation state machine
    {
      n: 3,
      nodes: [
        { id: "recv",   x: 50, y: 8,  w: 42, h: 11, shape: "rect", size: 7.5,
          text: "INCOMING GOP\ngopIndex, rawIFrameBytes" },
        { id: "iframe_check", x: 22, y: 28, w: 36, h: 11, shape: "diamond", size: 7.5,
          text: "rawIFrameBytes\npresent?" },
        { id: "missing", x: 22, y: 50, w: 30, h: 10, shape: "rect", size: 7.5,
          text: "MISSING_\nIFRAME_HASH" },
        { id: "seq",    x: 72, y: 28, w: 42, h: 11, shape: "diamond", size: 7.5,
          text: "gopIndex > prev\ngopIndex?" },
        { id: "seqvio", x: 88, y: 50, w: 20, h: 10, shape: "rect", size: 7.5,
          text: "SEQUENCE_\nVIOLATED" },
        { id: "commit", x: 72, y: 70, w: 36, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "COMPUTE\ngbcMerkleRoot\n+ emit GOP_COMMITTED" },
      ],
      edges: [
        { from: "recv",         to: "iframe_check" },
        { from: "recv",         to: "seq" },
        { from: "iframe_check", to: "missing", label: "no" },
        { from: "iframe_check", to: "seq",     label: "yes" },
        { from: "seq",          to: "seqvio",  label: "no" },
        { from: "seq",          to: "commit",  label: "yes" },
      ],
    },
  ],
};

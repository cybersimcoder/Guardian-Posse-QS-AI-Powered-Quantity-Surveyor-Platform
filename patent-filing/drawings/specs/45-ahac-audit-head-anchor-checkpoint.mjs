/**
 * Drawing spec — Patent 45: Audit Head-Anchor Checkpoint (AHAC).
 * Figures match applications/45-ahac-audit-head-anchor-checkpoint.md (2 sheets).
 */
export default {
  slug: "45-ahac-audit-head-anchor-checkpoint",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR DETECTING TAIL TRUNCATION OF A HASH-CHAINED APPEND-ONLY LOG USING AN EXTERNALLY STORED HEAD CHECKPOINT",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-45",
  figures: [
    // FIG. 1 — checkpoint write/read + comparison block diagram
    {
      n: 1,
      nodes: [
        { id: "chain",  x: 50, y: 6,  w: 56, h: 11, shape: "rect", size: 7.5,
          text: "HASH-CHAINED AUDIT LOG\n(headId, headMac, count)" },
        { id: "writer", x: 24, y: 26, w: 36, h: 11, shape: "rect", size: 7.5,
          text: "CHECKPOINT WRITER\n(scheduled)" },
        { id: "store",  x: 76, y: 26, w: 36, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "EXTERNAL ANCHOR STORE\n(append-only, off-chain)" },
        { id: "reader", x: 24, y: 48, w: 36, h: 11, shape: "rect", size: 7.5,
          text: "LATEST ANCHOR READER" },
        { id: "live",   x: 76, y: 48, w: 36, h: 11, shape: "rect", size: 7.5,
          text: "LIVE CHAIN STATE\n(count, MAC set)" },
        { id: "cmp",    x: 50, y: 70, w: 46, h: 12, shape: "rect", bold: true, size: 7.5,
          text: "COMPARISON MODULE\n(pure function, no I/O)" },
        { id: "out",    x: 50, y: 92, w: 70, h: 7,  shape: "rect", size: 7,
          text: "tail-truncated \u2502 rewritten \u2502 intact \u2502 no-anchor" },
      ],
      edges: [
        { from: "chain",  to: "writer" },
        { from: "writer", to: "store" },
        { from: "store",  to: "reader" },
        { from: "chain",  to: "live" },
        { from: "reader", to: "cmp" },
        { from: "live",   to: "cmp" },
        { from: "cmp",    to: "out" },
      ],
    },
    // FIG. 2 — outcome decision table
    {
      n: 2,
      draw: [
        { op: "text", x: 5, y: 4, w: 90, align: "center", size: 9, bold: true,
          text: "AHAC outcome table over (count comparison, head-MAC membership)" },
        { op: "rect", x: 10, y: 18, w: 36, h: 16, size: 7,
          text: "liveCount < anchor.count\n\u2192 TAIL-TRUNCATED\n(AHAC.1)" },
        { op: "rect", x: 54, y: 18, w: 36, h: 16, size: 7,
          text: "liveCount \u2265 anchor.count\nheadMac \u2209 liveMacs\n\u2192 REWRITTEN (AHAC.2)" },
        { op: "rect", x: 32, y: 40, w: 36, h: 16, bold: true, size: 7,
          text: "liveCount \u2265 anchor.count\nheadMac \u2208 liveMacs\n\u2192 INTACT (AHAC.3)" },
        { op: "text", x: 5, y: 64, w: 90, align: "center", size: 8, bold: true,
          text: "AHAC.3: the three outcomes are mutually exclusive and jointly exhaustive." },
        { op: "text", x: 5, y: 74, w: 90, align: "center", size: 8,
          text: "An internal chain alone cannot see tail truncation: the remaining prefix still" },
        { op: "text", x: 5, y: 82, w: 90, align: "center", size: 8,
          text: "verifies. The external anchor supplies the missing memory of prior chain length." },
        { op: "text", x: 5, y: 93, w: 90, align: "center", size: 7, ital: true,
          text: "AHAC.1/2/3: formal/LeapB/AuditHeadAnchorCheckpoint_Properties.thy (Isabelle/HOL, no sorrys)." },
      ],
    },
  ],
};

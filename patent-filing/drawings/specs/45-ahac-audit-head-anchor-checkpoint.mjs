/**
 * Drawing spec — GP-NP-45: Audit Head-Anchor Checkpoint (AHAC).
 * 2 sheets. Reference numerals:
 *   FIG. 1 — 100-series (system overview)
 *   FIG. 2 — 200-series (outcome decision table)
 * 37 CFR 1.84: black-and-white line art, Letter portrait (612×792 pt), ≥1/8" text.
 */
export default {
  slug: "45-ahac-audit-head-anchor-checkpoint",
  shortTitle: "AHAC — Audit Head-Anchor Checkpoint  ·  GP-NP-45",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR DETECTING TAIL TRUNCATION OF A HASH-CHAINED APPEND-ONLY LOG USING AN EXTERNALLY STORED HEAD CHECKPOINT",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-45",
  figures: [
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 1 — System 100: audit log 110, checkpoint writer 120,
    //           external anchor store 130 (inventive), anchor reader 140,
    //           live chain state 150, comparison module 160, verdicts 170.
    //           (Sheet 1 of 2)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 1,
      caption: "FIG. 1 — System overview: external anchor store 130 supplies cross-chain memory invisible to internal head-MAC alone",
      nodes: [
        { id: "chain",  x: 50, y: 6,  w: 58, h: 11, shape: "rect", size: 7.5,
          text: "HASH-CHAINED AUDIT LOG 110\n{headId, headMac, count}" },
        { id: "writer", x: 24, y: 26, w: 36, h: 11, shape: "rect", size: 7.5,
          text: "CHECKPOINT WRITER 120\n(scheduled)" },
        { id: "store",  x: 76, y: 26, w: 38, h: 11, shape: "rect", bold: true, primary: true, size: 7.5,
          text: "EXTERNAL ANCHOR STORE 130\n(append-only, off-chain)" },
        { id: "reader", x: 24, y: 48, w: 36, h: 11, shape: "rect", size: 7.5,
          text: "ANCHOR READER 140\n(latest checkpoint)" },
        { id: "live",   x: 76, y: 48, w: 36, h: 11, shape: "rect", size: 7.5,
          text: "LIVE CHAIN STATE 150\n(count, MAC set)" },
        { id: "cmp",    x: 50, y: 70, w: 48, h: 12, shape: "rect", bold: true, size: 7.5,
          text: "COMPARISON MODULE 160\n(pure function — no I/O)" },
        { id: "out",    x: 50, y: 92, w: 72, h: 7,  shape: "rect", size: 7,
          text: "VERDICTS 170: tail-truncated \u2502 rewritten \u2502 intact \u2502 no-anchor" },
      ],
      edges: [
        { from: "chain",  to: "writer",  label: "head snapshot" },
        { from: "writer", to: "store",   label: "anchor write" },
        { from: "store",  to: "reader",  label: "latest anchor" },
        { from: "chain",  to: "live",    label: "current state" },
        { from: "reader", to: "cmp",     label: "anchor" },
        { from: "live",   to: "cmp",     label: "live state" },
        { from: "cmp",    to: "out",     label: "verdict" },
      ],
    },
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 2 — Outcome table 200 and formal properties AHAC.1/2/3.
    //           (Sheet 2 of 2)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 2,
      caption: "FIG. 2 — Outcome decision table: AHAC.1 tail-truncated, AHAC.2 rewritten, AHAC.3 intact — mutually exclusive, jointly exhaustive",
      draw: [
        { op: "text", x: 5, y: 3, w: 90, align: "center", size: 9, bold: true,
          text: "OUTCOME TABLE 200 — (liveCount vs. anchor.count) \u00D7 (headMac \u2208 liveMacs?)" },
        { op: "rect", x: 8,  y: 17, w: 38, h: 17, size: 7.5,
          text: "210: liveCount < anchor.count\n(any headMac membership)\n\u2192 TAIL-TRUNCATED\n(AHAC.1)" },
        { op: "rect", x: 54, y: 17, w: 38, h: 17, size: 7.5,
          text: "212: liveCount \u2265 anchor.count\nheadMac \u2209 liveMacs\n\u2192 REWRITTEN\n(AHAC.2)" },
        { op: "rect", x: 31, y: 40, w: 38, h: 17, bold: true, size: 7.5,
          text: "214: liveCount \u2265 anchor.count\nheadMac \u2208 liveMacs\n\u2192 INTACT\n(AHAC.3)" },
        { op: "text", x: 5, y: 65, w: 90, align: "center", size: 8, bold: true,
          text: "AHAC.3: outcomes 210/212/214 are mutually exclusive and jointly exhaustive." },
        { op: "text", x: 5, y: 75, w: 90, align: "center", size: 8,
          text: "An internal chain alone cannot see tail truncation: the remaining prefix still" },
        { op: "text", x: 5, y: 84, w: 90, align: "center", size: 8,
          text: "verifies. External anchor store 130 supplies the missing prior chain-length memory." },
        { op: "text", x: 5, y: 93, w: 90, align: "center", size: 7, ital: true,
          text: "AHAC.1/2/3: formal/LeapB/AuditHeadAnchorCheckpoint_Properties.thy (Isabelle/HOL, no sorrys)." },
      ],
    },
  ],
};

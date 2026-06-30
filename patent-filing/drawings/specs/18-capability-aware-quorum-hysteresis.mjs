/**
 * Drawing spec — Patent 18: Capability-Aware Quorum with Hysteresis.
 * Figures match applications/18-capability-aware-quorum-hysteresis.md "Brief Description" (4 sheets).
 * Coordinates normalized 0..100. See drawings/README.md.
 */
export default {
  slug: "18-capability-aware-quorum-hysteresis",
  title:
    "POSITION-RECONCILIATION SYSTEM WITH A CAPABILITY-AWARE PRESENT/ABSENT/UNKNOWN QUORUM OVER VARIABLE-MEMBERSHIP SOURCES AND A DUAL COUNT-AND-TIME HYSTERESIS STATE MACHINE",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-18",
  figures: [
    // FIG. 1 — capability-aware quorum
    {
      n: 1,
      nodes: [
        { id: "src", x: 50, y: 14, w: 86, h: 13, shape: "rect", size: 8.5,
          text: "BROKER SOURCES (variable membership)\neach votes  present / absent / unknown" },
        { id: "res", x: 50, y: 42, w: 60, h: 12, shape: "rect", bold: true, size: 8.5,
          text: "PRESENT-DOMINANT RESOLUTION\n(capability-aware quorum)" },
        { id: "ver", x: 50, y: 70, w: 56, h: 11, shape: "roundrect", bold: true, size: 8.5,
          text: "VERDICT: present / absent / unknown" },
      ],
      edges: [
        { from: "src", to: "res" },
        { from: "res", to: "ver" },
      ],
    },
    // FIG. 2 — verdict truth table
    {
      n: 2,
      draw: [
        { op: "text", x: 5, y: 5, w: 90, align: "center", size: 9.5, bold: true,
          text: "Verdict truth table (present-dominant)" },
        // grid
        { op: "line", x1: 10, y1: 20, x2: 90, y2: 20 },
        { op: "line", x1: 10, y1: 32, x2: 90, y2: 32 },
        { op: "line", x1: 10, y1: 44, x2: 90, y2: 44 },
        { op: "line", x1: 10, y1: 56, x2: 90, y2: 56 },
        { op: "line", x1: 10, y1: 20, x2: 10, y2: 56 },
        { op: "line", x1: 60, y1: 20, x2: 60, y2: 56 },
        { op: "line", x1: 90, y1: 20, x2: 90, y2: 56 },
        { op: "text", x: 12, y: 23, w: 46, size: 8.5, bold: true, text: "condition" },
        { op: "text", x: 62, y: 23, w: 26, size: 8.5, bold: true, text: "verdict" },
        { op: "text", x: 12, y: 35, w: 46, size: 8.5, text: "any source votes present" },
        { op: "text", x: 62, y: 35, w: 26, size: 8.5, bold: true, text: "PRESENT" },
        { op: "text", x: 12, y: 47, w: 46, size: 8.5, text: "≥1 answered AND none present" },
        { op: "text", x: 62, y: 47, w: 26, size: 8.5, bold: true, text: "ABSENT" },
        { op: "text", x: 12, y: 51.5, w: 46, size: 8.5, text: "else (only unknowns)" },
        { op: "text", x: 62, y: 51.5, w: 26, size: 8.5, bold: true, text: "UNKNOWN" },
        { op: "text", x: 8, y: 64, w: 84, align: "center", size: 8.5, ital: true,
          text: "A single present vote dominates; absence is asserted only when at least one source answered and none reported present; pure non-answers yield unknown." },
      ],
    },
    // FIG. 3 — hysteresis state machine
    {
      n: 3,
      nodes: [
        { id: "live", x: 18, y: 30, w: 26, h: 11, shape: "roundrect", bold: true, size: 8.5, text: "LIVE" },
        { id: "susp", x: 44, y: 30, w: 26, h: 11, shape: "roundrect", size: 8.5, text: "SUSPECT" },
        { id: "quar", x: 70, y: 30, w: 26, h: 11, shape: "roundrect", size: 8.5, text: "QUARANTINE" },
        { id: "arch", x: 70, y: 66, w: 26, h: 11, shape: "roundrect", bold: true, size: 8.5, text: "ARCHIVED\n(terminal)" },
      ],
      edges: [
        { from: "live", to: "susp", label: "absent" },
        { from: "susp", to: "quar", label: "count & time" },
        { from: "quar", to: "arch", label: "count & time" },
      ],
      draw: [
        { op: "text", x: 5, y: 8, w: 90, align: "center", size: 9.5, bold: true,
          text: "Hysteresis: LIVE → SUSPECT → QUARANTINE → ARCHIVED (dual count-AND-time gate on each demotion)" },
        { op: "text", x: 5, y: 84, w: 90, align: "center", size: 8.5, ital: true,
          text: "Each demotion requires BOTH a consecutive-absent count threshold AND an elapsed-time threshold, preventing flapping on a single missed read." },
      ],
    },
    // FIG. 4 — transition semantics
    {
      n: 4,
      draw: [
        { op: "text", x: 5, y: 6, w: 90, align: "center", size: 9.5, bold: true,
          text: "Transition semantics" },
        { op: "rect", x: 10, y: 20, w: 80, h: 11,
          text: "PRESENT verdict  →  recover to LIVE (reset counters)", size: 8.5 },
        { op: "rect", x: 10, y: 38, w: 80, h: 11,
          text: "UNKNOWN verdict  →  HOLD current state (no count toward demotion)", size: 8.5 },
        { op: "rect", x: 10, y: 56, w: 80, h: 11,
          text: "ABSENT verdict  →  advance demotion (only when count AND time gate met)", size: 8.5 },
        { op: "rect", x: 10, y: 74, w: 80, h: 11, bold: true,
          text: "ARCHIVED is terminal — no automatic recovery", size: 8.5 },
      ],
    },
  ],
};

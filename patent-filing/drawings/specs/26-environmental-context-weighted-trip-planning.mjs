/**
 * Drawing spec — Patent 26: Environmental Context-Weighted AI Outdoor Trip Planning.
 * Figures match applications/26-environmental-context-weighted-trip-planning.md (4 sheets).
 * Coordinates normalized 0..100. See drawings/README.md.
 * Honesty: weighting percentages + derating are design parameters of one implementation; advisory output.
 */
export default {
  slug: "26-environmental-context-weighted-trip-planning",
  title:
    "COMPUTER-IMPLEMENTED METHOD AND SYSTEM FOR ENVIRONMENTAL CONTEXT-WEIGHTED AI OUTDOOR TRIP PLANNING THAT FUSES A PLURALITY OF CONTEXT STREAMS UNDER A DEFINED WEIGHTING SCHEMA, COMPUTES EQUIPMENT-SPECIFIC ENVIRONMENTAL PERFORMANCE DERATING, AND SELECTS A REGULATION-DOCUMENT SET BY ACTIVITY TYPE FOR MANDATORY PROMPT INJECTION",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-26",
  figures: [
    // FIG. 1 — five context streams → context object
    {
      n: 1,
      nodes: [
        { id: "t", x: 14, y: 14, w: 24, h: 12, shape: "rect", size: 8, text: "TEMPORAL\nseason · time" },
        { id: "s", x: 42, y: 14, w: 24, h: 12, shape: "rect", size: 8, text: "SPATIAL\nGPS · proximity" },
        { id: "so", x: 70, y: 14, w: 26, h: 12, shape: "rect", size: 8, text: "SOCIAL\ngroup · skill · style" },
        { id: "e", x: 28, y: 34, w: 26, h: 12, shape: "rect", size: 8, text: "EQUIPMENT\nvehicle caps · fuel" },
        { id: "en", x: 60, y: 34, w: 26, h: 12, shape: "rect", size: 8, text: "ENVIRONMENTAL\nweather · temp · humidity" },
        { id: "obj", x: 50, y: 60, w: 56, h: 12, shape: "rect", bold: true, size: 8.5,
          text: "ENVIRONMENTAL-CONTEXT OBJECT" },
        { id: "ai", x: 50, y: 82, w: 50, h: 11, shape: "roundrect", size: 8.5,
          text: "→ AI recommendation set" },
      ],
      edges: [
        { from: "t", to: "obj" },
        { from: "s", to: "obj" },
        { from: "so", to: "obj" },
        { from: "e", to: "obj" },
        { from: "en", to: "obj" },
        { from: "obj", to: "ai" },
      ],
    },
    // FIG. 2 — context weighting engine
    {
      n: 2,
      draw: [
        { op: "text", x: 5, y: 6, w: 90, align: "center", size: 9.5, bold: true,
          text: "Context-weighting engine (defined schema)" },
        { op: "rect", x: 14, y: 18, w: 72, h: 11, size: 8.5, text: "safety 30%" },
        { op: "rect", x: 14, y: 31, w: 62, h: 11, size: 8.5, text: "temporal 25%" },
        { op: "rect", x: 14, y: 44, w: 50, h: 11, size: 8.5, text: "social 20%" },
        { op: "rect", x: 14, y: 57, w: 38, h: 11, size: 8.5, text: "equipment 15%" },
        { op: "rect", x: 14, y: 70, w: 26, h: 11, size: 8.5, text: "proximity 10%" },
        { op: "arrow", x1: 88, y1: 49, x2: 95, y2: 49 },
        { op: "text", x: 8, y: 86, w: 84, align: "center", size: 8, ital: true,
          text: "Combined score adjusts the AI recommendation set BEFORE delivery (weights = one implementation)." },
      ],
    },
    // FIG. 3 — equipment environmental derating
    {
      n: 3,
      draw: [
        { op: "text", x: 5, y: 6, w: 90, align: "center", size: 9.5, bold: true,
          text: "Equipment environmental derating" },
        { op: "rect", x: 8, y: 20, w: 34, h: 16, size: 8.5,
          text: "CONDITIONS\ntemperature · humidity" },
        { op: "arrow", x1: 42, y1: 28, x2: 56, y2: 28 },
        { op: "rect", x: 56, y: 20, w: 36, h: 16, bold: true, size: 8.5,
          text: "PERFORMANCE-\nDEGRADATION VALUE\n(e.g., usable range ↓)" },
        { op: "arrow", x1: 74, y1: 36, x2: 74, y2: 48 },
        { op: "rect", x: 30, y: 48, w: 56, h: 16, round: true, bold: true, size: 8.5,
          text: "ADJUST trip distance / difficulty\nbefore recommendations are shown" },
        { op: "text", x: 8, y: 72, w: 84, align: "center", size: 8.5, ital: true,
          text: "Specific equipment under specific conditions → computed degradation, not a generic warning." },
      ],
    },
    // FIG. 4 — activity-to-regulation-domain mapping
    {
      n: 4,
      draw: [
        { op: "text", x: 5, y: 6, w: 90, align: "center", size: 9.5, bold: true,
          text: "Activity → regulation-domain mapping → mandatory prompt section" },
        { op: "rect", x: 8, y: 20, w: 30, h: 12, size: 8, text: "'duck hunting'" },
        { op: "arrow", x1: 38, y1: 26, x2: 54, y2: 26 },
        { op: "rect", x: 54, y: 20, w: 38, h: 12, size: 8, text: "waterfowl · WMA docs" },
        { op: "rect", x: 8, y: 38, w: 30, h: 12, size: 8, text: "'UTV trail'" },
        { op: "arrow", x1: 38, y1: 44, x2: 54, y2: 44 },
        { op: "rect", x: 54, y: 38, w: 38, h: 12, size: 8, text: "OHV · permit · nat'l forest docs" },
        { op: "arrow", x1: 50, y1: 50, x2: 50, y2: 60 },
        { op: "rect", x: 16, y: 60, w: 68, h: 16, round: true, bold: true, size: 8.5,
          text: "Retrieved document set injected as MANDATORY prompt section" },
        { op: "text", x: 8, y: 80, w: 84, align: "center", size: 8.5, ital: true,
          text: "One interface serves hunters, riders, paddlers, campers with activity-appropriate context." },
      ],
    },
  ],
};

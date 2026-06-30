/**
 * Drawing spec — Patent 23: Regulation-Aware Multimodal Outdoor-Area Image Analysis.
 * Figures match applications/23-regulation-aware-trail-vision.md "Brief Description" (4 sheets).
 * Coordinates normalized 0..100. See drawings/README.md.
 * Honesty: output is an assistive assessment, not a legal determination; no model-infallibility claim.
 */
export default {
  slug: "23-regulation-aware-trail-vision",
  title:
    "COMPUTER-IMPLEMENTED METHOD AND SYSTEM FOR REGULATION-AWARE MULTIMODAL ANALYSIS OF OUTDOOR-AREA IMAGERY BY ASSEMBLING A REGULATORY CONTEXT KEYED TO NAMED MANAGEMENT AREAS, INJECTING IT AS A MANDATORY DIRECTIVE TO DETECT AND CROSS-REFERENCE VISUAL REGULATORY SIGNALS, AND ENFORCING SCHEMA-REQUIRED REGULATORY-WARNING FIELDS",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-23",
  figures: [
    // FIG. 1 — system overview
    {
      n: 1,
      nodes: [
        { id: "reg", x: 28, y: 10, w: 44, h: 12, shape: "rect", bold: true, size: 8.5,
          text: "REGULATORY CONTEXT ASSEMBLY\nper named management area" },
        { id: "img", x: 76, y: 10, w: 38, h: 12, shape: "rect", size: 8.5,
          text: "INPUT IMAGE\n(+ trail context)" },
        { id: "prompt", x: 50, y: 32, w: 72, h: 12, shape: "rect", bold: true, size: 8.5,
          text: "MANDATORY-CONTEXT PROMPT\ndetect + cross-reference visual signals" },
        { id: "model", x: 50, y: 54, w: 56, h: 11, shape: "rect", size: 8.5,
          text: "MULTIMODAL ANALYSIS MODEL" },
        { id: "out", x: 50, y: 75, w: 78, h: 12, shape: "rect", bold: true, size: 8.5,
          text: "SCHEMA-REQUIRED STRUCTURED OUTPUT\ncondition scores · hazards · recommendations (required regulatory warnings) · confidence" },
        { id: "note", x: 50, y: 92, w: 82, h: 8, shape: "roundrect", size: 8,
          text: "Assistive assessment — not a legal determination" },
      ],
      edges: [
        { from: "reg", to: "prompt" },
        { from: "img", to: "prompt" },
        { from: "prompt", to: "model" },
        { from: "model", to: "out" },
        { from: "out", to: "note" },
      ],
    },
    // FIG. 2 — regulatory context object (per named area)
    {
      n: 2,
      draw: [
        { op: "text", x: 5, y: 5, w: 90, align: "center", size: 9.5, bold: true,
          text: "Regulatory context object — rules keyed to NAMED areas" },
        { op: "rect", x: 8, y: 16, w: 40, h: 34, size: 8.5,
          text: "Named WMA 'A'\nmotorized: NO\n(season Oct–Feb)\npermit: required" },
        { op: "rect", x: 52, y: 16, w: 40, h: 34, size: 8.5,
          text: "Named WMA 'B'\nmotorized: YES\n(marked trail only)\npermit: none" },
        { op: "text", x: 8, y: 54, w: 84, align: "center", size: 8.5, ital: true,
          text: "Distinct rules per named area for the same calendar date — not one generic warning." },
        { op: "rect", x: 18, y: 66, w: 64, h: 22, round: true, size: 8.5,
          text: "Also per area: OHV designation · seasonal closure · permit requirement\n(authoritative sources)" },
      ],
    },
    // FIG. 3 — visual-signal detection + cross-reference
    {
      n: 3,
      draw: [
        { op: "text", x: 5, y: 5, w: 90, align: "center", size: 9.5, bold: true,
          text: "Visual regulatory signal detection → cross-reference" },
        { op: "rect", x: 8, y: 16, w: 36, h: 40, size: 8.5,
          text: "IMAGE\nscan for:\nboundary marker\nOHV blaze\nclosure sign\npermit kiosk" },
        { op: "arrow", x1: 44, y1: 36, x2: 56, y2: 36 },
        { op: "rect", x: 56, y: 16, w: 36, h: 18, size: 8.5,
          text: "REGULATORY CONTEXT\n(named area rules)" },
        { op: "arrow", x1: 74, y1: 34, x2: 74, y2: 44 },
        { op: "rect", x: 56, y: 44, w: 36, h: 14, bold: true, size: 8.5,
          text: "CROSS-REFERENCE\nsignal vs context" },
        { op: "arrow", x1: 50, y1: 60, x2: 50, y2: 70 },
        { op: "rect", x: 18, y: 70, w: 64, h: 16, round: true, bold: true, size: 8.5,
          text: "REQUIRED regulatory warning field\nemitted when triggered" },
      ],
    },
    // FIG. 4 — output schema
    {
      n: 4,
      draw: [
        { op: "text", x: 5, y: 6, w: 90, align: "center", size: 9.5, bold: true,
          text: "Structured output schema (required fields)" },
        { op: "rect", x: 14, y: 16, w: 72, h: 14, size: 8.5,
          text: "conditionScores { mud, obstacle, safety, visibility } — fixed numeric scales" },
        { op: "rect", x: 14, y: 33, w: 72, h: 14, size: 8.5,
          text: "hazards[] { type, severity, location, text }" },
        { op: "rect", x: 14, y: 50, w: 72, h: 16, bold: true, size: 8.5,
          text: "recommendations[] — MUST include regulatory warning when triggered" },
        { op: "rect", x: 14, y: 69, w: 72, h: 12, size: 8.5,
          text: "confidence (0..1)" },
        { op: "text", x: 8, y: 86, w: 84, align: "center", size: 8.5, ital: true,
          text: "Schema rejects omission of the required regulatory-warning field." },
      ],
    },
  ],
};

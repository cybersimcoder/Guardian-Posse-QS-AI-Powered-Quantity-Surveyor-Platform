/**
 * Drawing spec — Patent 19: Three-Dimensional Cylindrical ELS Visualization.
 * Figures match applications/19-els-3d-cylinder.md "Brief Description" (4 sheets).
 * Coordinates normalized 0..100. See drawings/README.md.
 * Honesty: the vertical column is a geometric consequence of W = d; no claim of intent/authorship.
 */
export default {
  slug: "19-els-3d-cylinder",
  title:
    "COMPUTER-IMPLEMENTED METHOD AND SYSTEM FOR VISUALIZING AN EQUIDISTANT LETTER SEQUENCE BY MAPPING A CHARACTER STRING ONTO AN INTERACTIVE THREE-DIMENSIONAL CYLINDER WHOSE CIRCUMFERENCE EQUALS A SELECTED SKIP DISTANCE, CAUSING ENCODED CHARACTERS TO ALIGN INTO A VERTICAL COLUMN",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-19",
  figures: [
    // FIG. 1 — system / render architecture
    {
      n: 1,
      nodes: [
        { id: "els", x: 50, y: 9, w: 74, h: 11, shape: "rect", bold: true, size: 8.5,
          text: "ELS RESULT RECORD\nstart position · skip distance d · term" },
        { id: "map", x: 50, y: 28, w: 70, h: 11, shape: "rect", size: 8.5,
          text: "COORDINATE MAPPER\nr = W/(2π);  (x, y, z) per character index" },
        { id: "shell", x: 26, y: 49, w: 38, h: 11, shape: "cylinder", size: 8.5,
          text: "CYLINDER SHELL\n(semi-transparent)" },
        { id: "scatter", x: 70, y: 49, w: 42, h: 11, shape: "rect", size: 8.5,
          text: "CHARACTER SCATTER\nELS hits highlighted" },
        { id: "view", x: 50, y: 71, w: 60, h: 11, shape: "rect", bold: true, size: 8.5,
          text: "INTERACTIVE 3-D VIEWPORT\nrotate / zoom / pan" },
        { id: "exp", x: 50, y: 90, w: 70, h: 9, shape: "roundrect", size: 8.5,
          text: "EXPORT: interactive HTML · raster image · structured data" },
      ],
      edges: [
        { from: "els", to: "map" },
        { from: "map", to: "shell" },
        { from: "map", to: "scatter" },
        { from: "shell", to: "view" },
        { from: "scatter", to: "view" },
        { from: "view", to: "exp" },
      ],
    },
    // FIG. 2 — coordinate mapping + column formation at W = d
    {
      n: 2,
      draw: [
        { op: "text", x: 5, y: 5, w: 90, align: "center", size: 9.5, bold: true,
          text: "Coordinate mapping (circumference = W)" },
        { op: "rect", x: 10, y: 16, w: 80, h: 18, round: true, size: 9,
          text: "r = W / (2π)\nrow = ⌊ idx / W ⌋     col = idx mod W     θ = (col / W) · 2π\nx = r·cos θ     y = r·sin θ     z = row" },
        { op: "text", x: 5, y: 40, w: 90, align: "center", size: 9, bold: true,
          text: "When W = d (skip distance), successive ELS characters share (x, y) → vertical column" },
        // simple cylinder sketch with an aligned column
        { op: "ellipse", cx: 50, cy: 52, rx: 18, ry: 4 },
        { op: "line", x1: 32, y1: 52, x2: 32, y2: 86 },
        { op: "line", x1: 68, y1: 52, x2: 68, y2: 86 },
        { op: "curve", pts: [[32, 86], [50, 90], [68, 86]] },
        // aligned ELS column (same theta, rising z)
        { op: "ellipse", cx: 50, cy: 56, rx: 1.1, ry: 1.4 },
        { op: "ellipse", cx: 50, cy: 64, rx: 1.1, ry: 1.4 },
        { op: "ellipse", cx: 50, cy: 72, rx: 1.1, ry: 1.4 },
        { op: "ellipse", cx: 50, cy: 80, rx: 1.1, ry: 1.4 },
        { op: "line", x1: 50, y1: 55, x2: 50, y2: 81, dash: true },
        { op: "text", x: 54, y: 66, w: 30, size: 8.5, text: "ELS column\n(W = d)" },
      ],
    },
    // FIG. 3 — width-skip alignment states
    {
      n: 3,
      draw: [
        { op: "text", x: 5, y: 6, w: 90, align: "center", size: 9.5, bold: true,
          text: "Width–skip alignment states + real-time indicator" },
        { op: "rect", x: 8, y: 20, w: 24, h: 30, text: "W < d\ndispersed\n(no column)", size: 8.5 },
        { op: "rect", x: 38, y: 20, w: 24, h: 30, bold: true, text: "W = d\nALIGNED\nvertical column", size: 8.5 },
        { op: "rect", x: 68, y: 20, w: 24, h: 30, text: "W > d\nbackward wrap", size: 8.5 },
        { op: "rect", x: 20, y: 60, w: 60, h: 12, round: true, bold: true,
          text: "REAL-TIME INDICATOR: aligned when W = d; else 'set W = skip distance'", size: 8.5 },
        { op: "text", x: 8, y: 80, w: 84, align: "center", size: 8.5, ital: true,
          text: "W defaults to the skip distance of the highest-ranked ELS result." },
      ],
    },
    // FIG. 4 — multi-result overlay
    {
      n: 4,
      draw: [
        { op: "text", x: 5, y: 6, w: 90, align: "center", size: 9.5, bold: true,
          text: "Multi-result overlay on one cylinder (each result a distinct style)" },
        { op: "ellipse", cx: 50, cy: 24, rx: 22, ry: 5 },
        { op: "line", x1: 28, y1: 24, x2: 28, y2: 80 },
        { op: "line", x1: 72, y1: 24, x2: 72, y2: 80 },
        { op: "curve", pts: [[28, 80], [50, 86], [72, 80]] },
        // result A column (solid)
        { op: "line", x1: 44, y1: 28, x2: 44, y2: 78 },
        { op: "text", x: 36, y: 80, w: 16, size: 8.5, text: "result A" },
        // result B column (dashed)
        { op: "line", x1: 58, y1: 28, x2: 58, y2: 78, dash: true },
        { op: "text", x: 52, y: 80, w: 16, size: 8.5, text: "result B" },
        { op: "text", x: 8, y: 90, w: 84, align: "center", size: 8.5, ital: true,
          text: "Up to a small fixed number of results render together so coincident columns are visible." },
      ],
    },
  ],
};

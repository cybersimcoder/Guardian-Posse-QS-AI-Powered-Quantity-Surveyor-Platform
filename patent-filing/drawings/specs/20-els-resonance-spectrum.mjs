/**
 * Drawing spec — Patent 20: Full-Spectrum Skip-Distance Resonance Analysis.
 * Figures match applications/20-els-resonance-spectrum.md "Brief Description" (4 sheets).
 * Coordinates normalized 0..100. See drawings/README.md.
 *
 * TRADE-SECRET GUARD: the "Sovereign Constants" significant skip-distance VALUES
 * are a trade secret and MUST NOT appear here. FIG. 3 shows the predefined significant-skip
 * markers symbolically only ("value withheld"). No numeric constant is drawn.
 */
export default {
  slug: "20-els-resonance-spectrum",
  title:
    "COMPUTER-IMPLEMENTED METHOD FOR CHARACTERIZING A COMPLETE EQUIDISTANT-LETTER-SEQUENCE FREQUENCY SPECTRUM OF A SEARCH TERM ACROSS ALL INTEGER SKIP DISTANCES IN A RANGE BY VECTORIZED INTEGER-ARRAY BROADCASTING, WITH OVERLAID PREDEFINED SIGNIFICANT-SKIP MARKERS AND RANKED LOCAL-MAXIMUM PEAK DETECTION",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-20",
  figures: [
    // FIG. 1 — vectorized spectrum pipeline
    {
      n: 1,
      nodes: [
        { id: "in", x: 50, y: 9, w: 78, h: 11, shape: "rect", bold: true, size: 8.5,
          text: "HEBREW CORPUS + SEARCH TERM" },
        { id: "enc", x: 50, y: 28, w: 70, h: 11, shape: "rect", size: 8.5,
          text: "ENCODE → UTF-16-LE uint16 arrays\n(integer equality comparison)" },
        { id: "scan", x: 50, y: 49, w: 80, h: 12, shape: "rect", size: 8,
          text: "PER-SKIP VECTORIZED COUNT over d ∈ [d_min, d_max]\nforward + reverse orientations summed" },
        { id: "spec", x: 50, y: 70, w: 60, h: 11, shape: "rect", size: 8.5,
          text: "SPECTRUM { skip → total count }\n(positive entries retained)" },
        { id: "chart", x: 50, y: 90, w: 64, h: 9, shape: "roundrect", bold: true, size: 8.5,
          text: "ANNOTATED FREQUENCY CHART" },
      ],
      edges: [
        { from: "in", to: "enc" },
        { from: "enc", to: "scan" },
        { from: "scan", to: "spec" },
        { from: "spec", to: "chart" },
      ],
    },
    // FIG. 2 — outer-sum index matrix single-skip count
    {
      n: 2,
      draw: [
        { op: "text", x: 5, y: 5, w: 90, align: "center", size: 9.5, bold: true,
          text: "Single-skip count at skip d — vectorized, no interpreted position loop" },
        { op: "rect", x: 8, y: 16, w: 84, h: 11, round: true, size: 8.5,
          text: "max_start = N − d·(k−1)     indices = arange(max_start)[:,None] + (arange(k)·d)[None,:]" },
        { op: "rect", x: 8, y: 32, w: 84, h: 10, round: true, size: 8.5,
          text: "candidates = text_arr[indices]     count = Σ all(candidates == term_arr, axis=1)" },
        // index-matrix sketch
        { op: "text", x: 8, y: 47, w: 40, size: 8.5, bold: true, text: "index matrix (rows = starts):" },
        { op: "line", x1: 10, y1: 54, x2: 56, y2: 54 },
        { op: "line", x1: 10, y1: 62, x2: 56, y2: 62 },
        { op: "line", x1: 10, y1: 70, x2: 56, y2: 70 },
        { op: "line", x1: 10, y1: 54, x2: 10, y2: 70 },
        { op: "line", x1: 56, y1: 54, x2: 56, y2: 70 },
        { op: "text", x: 12, y: 56, w: 42, size: 8, text: "s, s+d, s+2d, … s+(k−1)d" },
        { op: "text", x: 12, y: 64, w: 42, size: 8, text: "s+1, s+1+d, …" },
        { op: "text", x: 60, y: 58, w: 34, size: 8.5, ital: true, text: "outer sum of\nstarts ⊕ offsets" },
        { op: "text", x: 8, y: 80, w: 84, align: "center", size: 8.5, ital: true,
          text: "Both the term and its reverse are evaluated and the two counts summed." },
      ],
    },
    // FIG. 3 — spectrum chart (peaks + WITHHELD significant-skip markers)
    {
      n: 3,
      draw: [
        { op: "text", x: 5, y: 5, w: 90, align: "center", size: 9.5, bold: true,
          text: "Spectrum chart: skip (x) vs. forward+reverse count (y)" },
        // axes
        { op: "line", x1: 12, y1: 70, x2: 92, y2: 70 },
        { op: "line", x1: 12, y1: 18, x2: 12, y2: 70 },
        { op: "text", x: 40, y: 73, w: 30, size: 8.5, text: "skip distance d →" },
        { op: "text", x: 0, y: 40, w: 12, size: 8, text: "count" },
        // spectrum curve
        { op: "curve", pts: [[14, 66], [22, 60], [28, 40], [33, 55], [44, 30], [52, 58], [60, 35], [70, 50], [80, 28], [90, 62]] },
        // detected peak markers
        { op: "ellipse", cx: 28, cy: 40, rx: 0.9, ry: 1.2 },
        { op: "ellipse", cx: 44, cy: 30, rx: 0.9, ry: 1.2 },
        { op: "ellipse", cx: 80, cy: 28, rx: 0.9, ry: 1.2 },
        { op: "text", x: 36, y: 22, w: 24, size: 8, bold: true, text: "detected peaks" },
        // predefined significant-skip markers (VALUES WITHHELD — trade secret)
        { op: "line", x1: 33, y1: 18, x2: 33, y2: 70, dash: true },
        { op: "line", x1: 60, y1: 18, x2: 60, y2: 70, dash: true },
        { op: "text", x: 5, y: 80, w: 90, align: "center", size: 8.5, ital: true,
          text: "Dashed verticals = predefined mathematically significant skip distances ('Sovereign Constants'). Their numeric values are a trade secret and are deliberately not shown." },
      ],
    },
    // FIG. 4 — ranked local-maximum peak detection
    {
      n: 4,
      nodes: [
        { id: "spec", x: 50, y: 10, w: 60, h: 9, shape: "rect", size: 8.5, text: "SPECTRUM { skip → count }" },
        { id: "d", x: 50, y: 30, w: 60, h: 13, shape: "diamond", size: 8,
          text: "count[i] ≥ min_count\nAND > both neighbours?" },
        { id: "peak", x: 26, y: 56, w: 36, h: 10, shape: "roundrect", size: 8.5, text: "record as PEAK" },
        { id: "skip", x: 74, y: 56, w: 36, h: 10, shape: "roundrect", size: 8.5, text: "skip (not a peak)" },
        { id: "rank", x: 50, y: 80, w: 64, h: 11, shape: "rect", bold: true, size: 8.5,
          text: "RANK peaks by descending count\n→ most enriched skip distances" },
      ],
      edges: [
        { from: "spec", to: "d" },
        { from: "d", to: "peak", label: "yes" },
        { from: "d", to: "skip", dash: true, label: "no" },
        { from: "peak", to: "rank" },
      ],
    },
  ],
};

/**
 * Drawing spec — Patent 21: Multi-Term ELS Convergence-Zone Detector.
 * Figures match applications/21-els-convergence-zone.md "Brief Description" (4 sheets).
 * Coordinates normalized 0..100. See drawings/README.md.
 */
export default {
  slug: "21-els-convergence-zone",
  title:
    "COMPUTER-IMPLEMENTED METHOD FOR DETECTING MULTI-TERM EQUIDISTANT-LETTER-SEQUENCE CONVERGENCE ZONES IN A CHARACTER CORPUS BY ANCHOR-BASED SLIDING-WINDOW CO-OCCURRENCE DETECTION, CENTRE-DISTANCE DEDUPLICATION, AND DIVERSITY-THEN-DENSITY RANKING",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-21",
  figures: [
    // FIG. 1 — pipeline
    {
      n: 1,
      nodes: [
        { id: "enum", x: 50, y: 9, w: 82, h: 11, shape: "rect", size: 8.5,
          text: "PER-TERM ELS HIT ENUMERATION (forward + reverse)\n{ position, end_position, skip, direction, term }" },
        { id: "merge", x: 50, y: 27, w: 62, h: 10, shape: "rect", size: 8.5,
          text: "MERGE + SORT all hits by position" },
        { id: "win", x: 50, y: 45, w: 74, h: 11, shape: "rect", bold: true, size: 8.5,
          text: "ANCHOR-BASED SLIDING WINDOW [p, p+W]\ncount distinct terms ≥ min_terms → zone" },
        { id: "dens", x: 50, y: 63, w: 58, h: 10, shape: "rect", size: 8.5,
          text: "DENSITY = (hits / W) · 1000" },
        { id: "dedup", x: 50, y: 80, w: 70, h: 11, shape: "rect", size: 8.5,
          text: "CENTRE-DISTANCE DEDUP + RANK\n(diversity then density, capped)" },
        { id: "chart", x: 50, y: 95, w: 44, h: 8, shape: "roundrect", bold: true, size: 8.5,
          text: "RANKED ZONES → timeline" },
      ],
      edges: [
        { from: "enum", to: "merge" },
        { from: "merge", to: "win" },
        { from: "win", to: "dens" },
        { from: "dens", to: "dedup" },
        { from: "dedup", to: "chart" },
      ],
    },
    // FIG. 2 — anchor sliding window
    {
      n: 2,
      draw: [
        { op: "text", x: 5, y: 5, w: 90, align: "center", size: 9.5, bold: true,
          text: "Anchor sliding window: every hit serves as a window anchor" },
        // position axis
        { op: "line", x1: 8, y1: 40, x2: 92, y2: 40 },
        { op: "text", x: 70, y: 43, w: 22, size: 8, text: "text position →" },
        // hits (different terms shown by marker)
        { op: "ellipse", cx: 20, cy: 40, rx: 0.9, ry: 1.2 },
        { op: "text", x: 16, y: 33, w: 10, size: 8, text: "t1" },
        { op: "ellipse", cx: 30, cy: 40, rx: 0.9, ry: 1.2 },
        { op: "text", x: 26, y: 43, w: 10, size: 8, text: "t2" },
        { op: "ellipse", cx: 38, cy: 40, rx: 0.9, ry: 1.2 },
        { op: "text", x: 34, y: 33, w: 10, size: 8, text: "t3" },
        { op: "ellipse", cx: 64, cy: 40, rx: 0.9, ry: 1.2 },
        { op: "text", x: 60, y: 43, w: 10, size: 8, text: "t1" },
        // window box from anchor
        { op: "rect", x: 18, y: 28, w: 24, h: 24 },
        { op: "text", x: 18, y: 22, w: 24, align: "center", size: 8, text: "[anchor, anchor+W]" },
        { op: "text", x: 8, y: 60, w: 84, align: "center", size: 9, bold: true,
          text: "distinct terms in window = {t1, t2, t3} = 3 ≥ min_terms (2) → record zone" },
        { op: "text", x: 8, y: 74, w: 84, align: "center", size: 8.5, ital: true,
          text: "Anchoring on every hit guarantees no zone is missed regardless of which term opens the region." },
      ],
    },
    // FIG. 3 — centre-distance dedup + ranking
    {
      n: 3,
      nodes: [
        { id: "all", x: 50, y: 10, w: 64, h: 10, shape: "rect", size: 8.5,
          text: "CANDIDATE ZONES (overlapping anchors)" },
        { id: "sort", x: 50, y: 28, w: 60, h: 10, shape: "rect", size: 8.5,
          text: "SORT by (−term_count, −hit_count)" },
        { id: "d", x: 50, y: 49, w: 60, h: 13, shape: "diamond", size: 8,
          text: "centre ≥ W/4 from\nevery kept centre?" },
        { id: "keep", x: 26, y: 74, w: 34, h: 10, shape: "roundrect", bold: true, size: 8.5, text: "KEEP zone" },
        { id: "drop", x: 74, y: 74, w: 34, h: 10, shape: "roundrect", size: 8.5, text: "DROP (overlap)" },
        { id: "cap", x: 50, y: 92, w: 56, h: 8, shape: "rect", size: 8.5, ital: true,
          text: "stop at fixed cap (e.g. 30 zones)" },
      ],
      edges: [
        { from: "all", to: "sort" },
        { from: "sort", to: "d" },
        { from: "d", to: "keep", label: "yes" },
        { from: "d", to: "drop", dash: true, label: "no" },
        { from: "keep", to: "cap" },
      ],
    },
    // FIG. 4 — zone record + density timeline
    {
      n: 4,
      draw: [
        { op: "text", x: 5, y: 5, w: 90, align: "center", size: 9.5, bold: true,
          text: "Convergence-zone record + density timeline" },
        { op: "rect", x: 8, y: 16, w: 84, h: 16,
          text: "ZONE { center, window_start, window_end, terms_present, term_count, hit_count, density = hits/W·1000 }", size: 8.5 },
        { op: "text", x: 5, y: 38, w: 90, align: "center", size: 8.5, bold: true,
          text: "interactive timeline (bars styled by term count; mapped to book / chapter)" },
        // timeline axis
        { op: "line", x1: 10, y1: 78, x2: 92, y2: 78 },
        { op: "rect", x: 16, y: 60, w: 14, h: 18, text: "z1", size: 8 },
        { op: "rect", x: 40, y: 66, w: 10, h: 12, text: "z2", size: 8 },
        { op: "rect", x: 64, y: 56, w: 18, h: 22, text: "z3", size: 8 },
        { op: "text", x: 10, y: 82, w: 84, align: "center", size: 8, text: "Genesis … Exodus … (book / chapter) →" },
      ],
    },
  ],
};

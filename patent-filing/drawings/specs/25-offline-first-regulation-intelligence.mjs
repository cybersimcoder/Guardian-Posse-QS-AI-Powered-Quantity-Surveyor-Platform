/**
 * Drawing spec — Patent 25: Offline-First Outdoor Regulation-Intelligence System.
 * Figures match applications/25-offline-first-regulation-intelligence.md (4 sheets).
 * Coordinates normalized 0..100. See drawings/README.md.
 * Honesty: offline answers are only as current as the last pre-fetch; no new server-grade inference offline.
 */
export default {
  slug: "25-offline-first-regulation-intelligence",
  title:
    "COMPUTER-IMPLEMENTED METHOD AND SYSTEM FOR OFFLINE-FIRST OUTDOOR REGULATION INTELLIGENCE THAT PROACTIVELY PRE-CACHES PER-AREA REGULATION PACKAGES AS HIGH-PRIORITY CONTENT BUNDLED WITH PER-TRAIL MULTI-PROVIDER TILE PACKAGES, CACHES PRIOR-SESSION AI PREDICTIONS, AND ANSWERS NATURAL-LANGUAGE COMPLIANCE QUERIES FROM CACHED CONTEXT WITHOUT CONNECTIVITY",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-25",
  figures: [
    // FIG. 1 — tiered cache architecture
    {
      n: 1,
      nodes: [
        { id: "sw", x: 50, y: 10, w: 44, h: 11, shape: "rect", bold: true, size: 8.5,
          text: "SERVICE WORKER" },
        { id: "static", x: 20, y: 36, w: 32, h: 14, shape: "cylinder", size: 8,
          text: "STATIC_CACHE\napp shell" },
        { id: "data", x: 50, y: 36, w: 32, h: 14, shape: "cylinder", size: 8,
          text: "DATA_CACHE\ntrails · boundaries · regulation" },
        { id: "trail", x: 80, y: 36, w: 34, h: 14, shape: "cylinder", size: 8,
          text: "TRAIL_PACKAGE_CACHE\nper-trail bundles" },
        { id: "tiles", x: 80, y: 64, w: 36, h: 14, shape: "rect", size: 8,
          text: "multi-zoom tiles\nstreet · satellite · terrain" },
        { id: "note", x: 35, y: 64, w: 44, h: 12, shape: "roundrect", size: 8,
          text: "each package keyed by stable per-trail id" },
      ],
      edges: [
        { from: "sw", to: "static" },
        { from: "sw", to: "data" },
        { from: "sw", to: "trail" },
        { from: "trail", to: "tiles" },
        { from: "trail", to: "note" },
      ],
    },
    // FIG. 2 — network-first with regulation fallback + proactive pre-fetch
    {
      n: 2,
      draw: [
        { op: "text", x: 5, y: 5, w: 90, align: "center", size: 9.5, bold: true,
          text: "Network-first + proactive regulation pre-fetch" },
        { op: "rect", x: 30, y: 14, w: 40, h: 10, size: 8.5, text: "API CALL" },
        { op: "arrow", x1: 50, y1: 24, x2: 50, y2: 30 },
        { op: "diamond", x: 50, y: 38, w: 40, h: 14, bold: true, size: 8.5, text: "live fetch ok?" },
        { op: "arrow", x1: 36, y1: 44, x2: 18, y2: 56 },
        { op: "rect", x: 6, y: 56, w: 26, h: 12, round: true, size: 8, text: "clone → DATA_CACHE" },
        { op: "arrow", x1: 64, y1: 44, x2: 82, y2: 56 },
        { op: "rect", x: 68, y: 56, w: 26, h: 12, round: true, size: 8, text: "serve cached copy" },
        { op: "rect", x: 16, y: 78, w: 68, h: 14, bold: true, size: 8.5,
          text: "REGULATION = high-priority: proactively pre-fetched ahead of a cache miss" },
      ],
    },
    // FIG. 3 — offline intelligence hook
    {
      n: 3,
      draw: [
        { op: "text", x: 5, y: 6, w: 90, align: "center", size: 9.5, bold: true,
          text: "Offline intelligence hook — dual store" },
        { op: "rect", x: 30, y: 16, w: 40, h: 12, bold: true, size: 8.5, text: "CachedData" },
        { op: "arrow", x1: 42, y1: 28, x2: 28, y2: 38 },
        { op: "arrow", x1: 58, y1: 28, x2: 72, y2: 38 },
        { op: "rect", x: 10, y: 38, w: 36, h: 11, size: 8, text: "localStorage" },
        { op: "rect", x: 54, y: 38, w: 36, h: 11, size: 8, text: "IndexedDB" },
        { op: "rect", x: 14, y: 56, w: 72, h: 30, round: true, size: 8.5,
          text: "contents:\n· trail regulation + boundary data\n· cached AI prediction results (prior online sessions)\n· pre-defined voice-command patterns" },
      ],
    },
    // FIG. 4 — offline regulation reasoning flow
    {
      n: 4,
      draw: [
        { op: "text", x: 5, y: 6, w: 90, align: "center", size: 9.5, bold: true,
          text: "Offline regulation reasoning (no network)" },
        { op: "rect", x: 18, y: 16, w: 64, h: 12, bold: true, size: 8.5,
          text: "OFFLINE QUERY: 'Can I drive my ATV here?'" },
        { op: "arrow", x1: 50, y1: 28, x2: 50, y2: 36 },
        { op: "rect", x: 22, y: 36, w: 56, h: 12, size: 8.5,
          text: "cached regulatory context (rules · permits · seasons)" },
        { op: "arrow", x1: 50, y1: 48, x2: 50, y2: 56 },
        { op: "rect", x: 26, y: 56, w: 48, h: 12, size: 8.5,
          text: "ON-DEVICE REASONING LAYER\ncached-rule eval / prediction retrieval" },
        { op: "arrow", x1: 50, y1: 68, x2: 50, y2: 76 },
        { op: "rect", x: 26, y: 76, w: 48, h: 10, round: true, bold: true, size: 8.5,
          text: "ANSWER (with recency indicator)" },
      ],
    },
  ],
};

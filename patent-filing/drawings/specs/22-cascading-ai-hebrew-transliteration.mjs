/**
 * Drawing spec — Patent 22: Multi-Provider Cascading AI Biblical-Hebrew Transliteration.
 * Figures match applications/22-cascading-ai-hebrew-transliteration.md "Brief Description" (4 sheets).
 * Coordinates normalized 0..100. See drawings/README.md.
 */
export default {
  slug: "22-cascading-ai-hebrew-transliteration",
  title:
    "COMPUTER-IMPLEMENTED METHOD FOR CONVERTING AN ENGLISH WORD OR PHRASE INTO A BIBLICAL HEBREW CONSONANT STRING FOR EQUIDISTANT-LETTER-SEQUENCE SEARCH BY A DICTIONARY-THEN-MULTI-PROVIDER-AI-THEN-RULE-BASED CASCADE WITH A HEBREW CONSONANT-CLASS VALIDATION GATE BETWEEN STAGES AND LOW-TEMPERATURE REPRODUCIBILITY",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-22",
  figures: [
    // FIG. 1 — cascade pipeline
    {
      n: 1,
      nodes: [
        { id: "in", x: 50, y: 8, w: 56, h: 8, shape: "roundrect", bold: true, size: 8.5,
          text: "ENGLISH WORD / PHRASE" },
        { id: "l0", x: 50, y: 22, w: 72, h: 10, shape: "rect", size: 8.5,
          text: "LAYER 0 — exact dictionary (O(1) lookup of Biblical names/terms)" },
        { id: "l1", x: 50, y: 42, w: 80, h: 13, shape: "rect", bold: true, size: 8,
          text: "LAYER 1 — AI PROVIDERS in sequence (Gemini → GPT-4o → Perplexity → Claude)\neach output → Hebrew-validity gate → return if valid" },
        { id: "l2", x: 50, y: 64, w: 72, h: 11, shape: "rect", size: 8.5,
          text: "LAYER 2 — deterministic rule-based phoneme→consonant map\n(guaranteed-valid Hebrew)" },
        { id: "out", x: 50, y: 86, w: 64, h: 10, shape: "roundrect", bold: true, size: 8.5,
          text: "VALID HEBREW OUTPUT\n(U+05D0 – U+05EA)" },
      ],
      edges: [
        { from: "in", to: "l0" },
        { from: "l0", to: "l1", label: "miss" },
        { from: "l1", to: "l2", dash: true, label: "all fail" },
        { from: "l0", to: "out", dash: true, label: "hit", points: [[88, 22], [88, 86]] },
        { from: "l1", to: "out", label: "valid", points: [[14, 42], [14, 86]] },
        { from: "l2", to: "out" },
      ],
    },
    // FIG. 2 — per-stage validity gate + failover
    {
      n: 2,
      nodes: [
        { id: "prov", x: 50, y: 10, w: 64, h: 10, shape: "rect", size: 8.5,
          text: "AI PROVIDER i (temperature ≤ 0.1)\nsystem prompt: Biblical Hebrew, consonant-only" },
        { id: "gate", x: 50, y: 31, w: 60, h: 13, shape: "diamond", size: 8,
          text: "output is ONLY Hebrew\nconsonants U+05D0–U+05EA?" },
        { id: "ret", x: 26, y: 56, w: 34, h: 10, shape: "roundrect", bold: true, size: 8.5,
          text: "RETURN Hebrew result" },
        { id: "next", x: 74, y: 56, w: 38, h: 11, shape: "rect", size: 8.5,
          text: "→ next provider (i+1)\n(reject Latin / prose / empty)" },
        { id: "fb", x: 74, y: 78, w: 38, h: 10, shape: "rect", size: 8.5,
          text: "if none valid → Layer 2 fallback" },
      ],
      edges: [
        { from: "prov", to: "gate" },
        { from: "gate", to: "ret", label: "valid" },
        { from: "gate", to: "next", dash: true, label: "invalid" },
        { from: "next", to: "fb", dash: true },
      ],
      draw: [
        { op: "text", x: 5, y: 92, w: 90, align: "center", size: 8.5, ital: true,
          text: "Low temperature → identical input yields identical output (search reproducibility)." },
      ],
    },
    // FIG. 3 — deterministic rule-based fallback
    {
      n: 3,
      draw: [
        { op: "text", x: 5, y: 6, w: 90, align: "center", size: 9.5, bold: true,
          text: "Layer 2 — deterministic phoneme → Hebrew-consonant map (always valid)" },
        // table
        { op: "line", x1: 14, y1: 22, x2: 86, y2: 22 },
        { op: "line", x1: 14, y1: 34, x2: 86, y2: 34 },
        { op: "line", x1: 14, y1: 46, x2: 86, y2: 46 },
        { op: "line", x1: 14, y1: 58, x2: 86, y2: 58 },
        { op: "line", x1: 14, y1: 70, x2: 86, y2: 70 },
        { op: "line", x1: 14, y1: 22, x2: 14, y2: 70 },
        { op: "line", x1: 50, y1: 22, x2: 50, y2: 70 },
        { op: "line", x1: 86, y1: 22, x2: 86, y2: 70 },
        { op: "text", x: 16, y: 25, w: 32, size: 8.5, bold: true, text: "phoneme" },
        { op: "text", x: 52, y: 25, w: 32, size: 8.5, bold: true, text: "Hebrew consonant" },
        { op: "text", x: 16, y: 37, w: 32, size: 8.5, text: "vowels (a/e/i/o/u)" },
        { op: "text", x: 52, y: 37, w: 32, size: 8.5, text: "א  (aleph)" },
        { op: "text", x: 16, y: 49, w: 32, size: 8.5, text: "b / v" },
        { op: "text", x: 52, y: 49, w: 32, size: 8.5, text: "ב  (bet)" },
        { op: "text", x: 16, y: 61, w: 32, size: 8.5, text: "sh" },
        { op: "text", x: 52, y: 61, w: 32, size: 8.5, text: "ש  (shin)" },
        { op: "text", x: 8, y: 76, w: 84, align: "center", size: 8.5, ital: true,
          text: "Positional choices for t and s; output is guaranteed valid Hebrew even if every AI provider is unavailable." },
      ],
    },
    // FIG. 4 — enterprise analysis mode
    {
      n: 4,
      nodes: [
        { id: "in", x: 50, y: 10, w: 56, h: 9, shape: "roundrect", size: 8.5, text: "ENGLISH INPUT (analysis mode)" },
        { id: "multi", x: 50, y: 30, w: 76, h: 11, shape: "rect", bold: true, size: 8.5,
          text: "QUERY MULTIPLE PROVIDERS in parallel" },
        { id: "rec", x: 50, y: 62, w: 84, h: 18, shape: "rect", size: 8,
          text: "STRUCTURED ANALYSIS RECORD\n• primary Hebrew result\n• per-provider confidence\n• providers successfully queried\n• phonetic breakdown" },
      ],
      edges: [
        { from: "in", to: "multi" },
        { from: "multi", to: "rec" },
      ],
    },
  ],
};

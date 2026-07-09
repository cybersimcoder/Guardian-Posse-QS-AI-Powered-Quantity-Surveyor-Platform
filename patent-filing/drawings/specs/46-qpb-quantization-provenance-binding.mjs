/**
 * Drawing spec — GP-NP-46: Quantization Provenance Binding (QPB, PCM-XXV).
 * 3 sheets. Reference numerals:
 *   FIG. 1 — 100-series (system overview)
 *   FIG. 2 — 200-series (four-verdict classification flow)
 *   FIG. 3 — 300-series (worked three-binding chain example)
 * 37 CFR 1.84: black-and-white line art, Letter portrait (612×792 pt), ≥1/8" text.
 */
export default {
  slug: "46-qpb-quantization-provenance-binding",
  shortTitle: "QPB — Quantization Provenance Binding (PCM-XXV)  ·  GP-NP-46",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR DETECTING QUANTIZATION CODEBOOK VERSION ROLLBACK VIA A DEDICATED CRYPTOGRAPHIC PROVENANCE CHAIN INDEPENDENT OF PER-SYMBOL ATTESTATION",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-46",
  figures: [
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 1 — System 100: binding event 110, per-ID max-version history 120,
    //           QPB classifier 130 (inventive), chain tag module 140,
    //           verdict output 150. (Sheet 1 of 3)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 1,
      caption: "FIG. 1 — System overview: QPB classifier 130 detects version rollback; chain tag 140 seals each binding event",
      nodes: [
        { id: "bind",  x: 50, y: 7,  w: 62, h: 11, shape: "rect", size: 7.5,
          text: "BINDING EVENT 110\n{codebookId, version, epoch, boundAtMs}" },
        { id: "hist",  x: 50, y: 26, w: 58, h: 11, shape: "rect", size: 7.5,
          text: "PER-ID MAX-VERSION HISTORY 120\npriorMax(codebookId)" },
        { id: "class", x: 50, y: 45, w: 58, h: 12, shape: "rect", bold: true, primary: true, size: 7.5,
          text: "QPB CLASSIFIER 130\nversion vs. priorMax(codebookId)" },
        { id: "chain", x: 50, y: 66, w: 58, h: 12, shape: "rect", bold: true, size: 7.5,
          text: "CHAIN TAG MODULE 140\nHMAC(prevTag, binding fields)" },
        { id: "out",   x: 50, y: 88, w: 78, h: 7,  shape: "rect", size: 7,
          text: "VERDICT 150: CURRENT \u2502 REPEAT \u2502 VERSION_ROLLBACK \u2502 UNKNOWN_CODEBOOK" },
      ],
      edges: [
        { from: "bind",  to: "hist",  label: "codebookId" },
        { from: "hist",  to: "class", label: "priorMax" },
        { from: "bind",  to: "class", label: "version" },
        { from: "class", to: "chain", label: "verdict" },
        { from: "class", to: "out",   label: "verdict" },
      ],
    },
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 2 — Classification flow 200: four-verdict decision tree.
    //           (Sheet 2 of 3)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 2,
      caption: "FIG. 2 — Four-verdict classification: UNKNOWN_CODEBOOK, CURRENT, REPEAT, VERSION_ROLLBACK",
      nodes: [
        { id: "known", x: 50, y: 8,  w: 46, h: 11, shape: "diamond", size: 7.5,
          text: "200: priorMax\ndefined?" },
        { id: "unk",   x: 14, y: 30, w: 28, h: 10, shape: "rect", size: 7.5,
          text: "210:\nUNKNOWN_CODEBOOK" },
        { id: "cmp",   x: 72, y: 30, w: 42, h: 11, shape: "diamond", size: 7.5,
          text: "220: version\nvs. priorMax?" },
        { id: "cur",   x: 40, y: 58, w: 28, h: 10, shape: "rect", bold: true, size: 7.5,
          text: "230: CURRENT\n(v > priorMax)" },
        { id: "rep",   x: 72, y: 58, w: 28, h: 10, shape: "rect", size: 7.5,
          text: "240: REPEAT\n(v = priorMax)" },
        { id: "roll",  x: 102,y: 58, w: 30, h: 10, shape: "rect", size: 7.5,
          text: "250: VERSION_ROLLBACK\n(v < priorMax)" },
      ],
      edges: [
        { from: "known", to: "unk",  label: "no" },
        { from: "known", to: "cmp",  label: "yes" },
        { from: "cmp",   to: "cur",  label: "greater" },
        { from: "cmp",   to: "rep",  label: "equal" },
        { from: "cmp",   to: "roll", label: "less" },
      ],
    },
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 3 — Worked example 300: three bindings of codebookId "cb-7".
    //           (Sheet 3 of 3)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 3,
      caption: "FIG. 3 — Worked example: binding 310 (UNKNOWN), 320 (CURRENT), 330 (VERSION_ROLLBACK detected)",
      draw: [
        { op: "text", x: 5, y: 3, w: 90, align: "center", size: 9, bold: true,
          text: "WORKED EXAMPLE 300 — three bindings of codebookId = \"cb-7\"" },
        { op: "rect", x: 5,  y: 17, w: 26, h: 16, size: 7.5,
          text: "310\nbinding 1\nversion=1\npriorMax=none\n\u2192 UNKNOWN_CODEBOOK" },
        { op: "rect", x: 37, y: 17, w: 26, h: 16, size: 7.5,
          text: "320\nbinding 2\nversion=2\npriorMax=1\n\u2192 CURRENT" },
        { op: "rect", x: 69, y: 17, w: 26, h: 16, bold: true, size: 7.5,
          text: "330\nbinding 3\nversion=1\npriorMax=2\n\u2192 VERSION_ROLLBACK" },
        { op: "arrow", x1: 31, y1: 25, x2: 37, y2: 25 },
        { op: "arrow", x1: 63, y1: 25, x2: 69, y2: 25 },
        { op: "text", x: 5, y: 42, w: 90, align: "center", size: 8, bold: true,
          text: "tag1 = HMAC(GENESIS, b1)   tag2 = HMAC(tag1, b2)   tag3 = HMAC(tag2, b3)" },
        { op: "text", x: 5, y: 53, w: 90, align: "center", size: 8, bold: true,
          text: "QPB.2 (rollback soundness): verdict3 = VERSION_ROLLBACK \u21D4 1 < max(1,2) = 2." },
        { op: "text", x: 5, y: 63, w: 90, align: "center", size: 8, bold: true,
          text: "QPB.1 (chain integrity): tag1 = tag1\u2019 \u21D2 b1 = b1\u2019 (HMAC preimage resistance)." },
        { op: "text", x: 5, y: 75, w: 90, align: "center", size: 8,
          text: "QPB is orthogonal to the per-symbol CRTA chain: codebookId is bound per symbol;" },
        { op: "text", x: 5, y: 84, w: 90, align: "center", size: 8,
          text: "QPB adds the missing VERSION-history dimension via its own dedicated chain." },
        { op: "text", x: 5, y: 93, w: 90, align: "center", size: 7, ital: true,
          text: "QPB.1/2: formal/LeapB/QuantizationProvenanceBinding_Properties.thy (Isabelle/HOL, no sorrys)." },
      ],
    },
  ],
};

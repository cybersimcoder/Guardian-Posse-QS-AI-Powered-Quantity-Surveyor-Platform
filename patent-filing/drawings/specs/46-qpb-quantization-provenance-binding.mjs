/**
 * Drawing spec — Patent 46: Quantization Provenance Binding (QPB, PCM-XXV).
 * Figures match applications/46-qpb-quantization-provenance-binding.md (3 sheets).
 */
export default {
  slug: "46-qpb-quantization-provenance-binding",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR DETECTING QUANTIZATION CODEBOOK VERSION ROLLBACK VIA A DEDICATED CRYPTOGRAPHIC PROVENANCE CHAIN INDEPENDENT OF PER-SYMBOL ATTESTATION",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-46",
  figures: [
    // FIG. 1 — QPB system block diagram
    {
      n: 1,
      nodes: [
        { id: "bind",   x: 50, y: 7,  w: 60, h: 11, shape: "rect", size: 7.5,
          text: "BINDING EVENT\n{codebookId, version, epoch, boundAtMs}" },
        { id: "hist",   x: 50, y: 26, w: 56, h: 11, shape: "rect", size: 7.5,
          text: "PER-ID MAX-VERSION HISTORY\npriorMax(codebookId)" },
        { id: "class",  x: 50, y: 45, w: 56, h: 12, shape: "rect", bold: true, size: 7.5,
          text: "CLASSIFY\nversion vs. priorMax" },
        { id: "chain",  x: 50, y: 66, w: 56, h: 12, shape: "rect", bold: true, size: 7.5,
          text: "CHAIN TAG\nHMAC(prevTag, binding fields)" },
        { id: "out",    x: 50, y: 88, w: 76, h: 7,  shape: "rect", size: 7,
          text: "CURRENT \u2502 REPEAT \u2502 VERSION_ROLLBACK \u2502 UNKNOWN_CODEBOOK" },
      ],
      edges: [
        { from: "bind",  to: "hist" },
        { from: "hist",  to: "class" },
        { from: "bind",  to: "class" },
        { from: "class", to: "chain" },
        { from: "class", to: "out" },
      ],
    },
    // FIG. 2 — four-verdict classification diagram
    {
      n: 2,
      nodes: [
        { id: "known",  x: 50, y: 8,  w: 46, h: 11, shape: "diamond", size: 7.5,
          text: "priorMax\ndefined?" },
        { id: "unk",    x: 14, y: 30, w: 26, h: 10, shape: "rect", size: 7.5,
          text: "UNKNOWN_\nCODEBOOK" },
        { id: "cmp",    x: 70, y: 30, w: 40, h: 11, shape: "diamond", size: 7.5,
          text: "version vs.\npriorMax" },
        { id: "cur",    x: 40, y: 58, w: 26, h: 10, shape: "rect", bold: true, size: 7.5,
          text: "CURRENT\n(v > priorMax)" },
        { id: "rep",    x: 70, y: 58, w: 26, h: 10, shape: "rect", size: 7.5,
          text: "REPEAT\n(v = priorMax)" },
        { id: "roll",   x: 100,y: 58, w: 28, h: 10, shape: "rect", size: 7.5,
          text: "VERSION_\nROLLBACK (v < priorMax)" },
      ],
      edges: [
        { from: "known", to: "unk", label: "no" },
        { from: "known", to: "cmp", label: "yes" },
        { from: "cmp",   to: "cur",  label: "greater" },
        { from: "cmp",   to: "rep",  label: "equal" },
        { from: "cmp",   to: "roll", label: "less" },
      ],
    },
    // FIG. 3 — worked three-binding chain example
    {
      n: 3,
      draw: [
        { op: "text", x: 5, y: 4, w: 90, align: "center", size: 9, bold: true,
          text: "Worked example: three bindings of codebookId=\"cb-7\"" },
        { op: "rect", x: 6,  y: 18, w: 26, h: 14, size: 7,
          text: "binding 1\nversion=1\npriorMax=none\n\u2192 UNKNOWN_CODEBOOK" },
        { op: "rect", x: 37, y: 18, w: 26, h: 14, size: 7,
          text: "binding 2\nversion=2\npriorMax=1\n\u2192 CURRENT" },
        { op: "rect", x: 68, y: 18, w: 26, h: 14, bold: true, size: 7,
          text: "binding 3\nversion=1\npriorMax=2\n\u2192 VERSION_ROLLBACK" },
        { op: "arrow", x1: 32, y1: 25, x2: 37, y2: 25 },
        { op: "arrow", x1: 63, y1: 25, x2: 68, y2: 25 },
        { op: "text", x: 5, y: 40, w: 90, align: "center", size: 8, bold: true,
          text: "tag1 = HMAC(GENESIS, b1)   tag2 = HMAC(tag1, b2)   tag3 = HMAC(tag2, b3)" },
        { op: "text", x: 5, y: 50, w: 90, align: "center", size: 8, bold: true,
          text: "QPB.2 (rollback soundness): verdict3 = VERSION_ROLLBACK \u21D4 1 < max(1,2) = 2." },
        { op: "text", x: 5, y: 60, w: 90, align: "center", size: 8, bold: true,
          text: "QPB.1 (chain integrity): tag1=tag1' \u21D2 b1=b1' (HMAC preimage resistance)." },
        { op: "text", x: 5, y: 72, w: 90, align: "center", size: 8,
          text: "QPB is orthogonal to the per-symbol CRTA chain: codebookId is already bound per" },
        { op: "text", x: 5, y: 80, w: 90, align: "center", size: 8,
          text: "symbol; QPB adds the missing VERSION-history dimension via its own chain." },
        { op: "text", x: 5, y: 93, w: 90, align: "center", size: 7, ital: true,
          text: "QPB.1/2: formal/LeapB/QuantizationProvenanceBinding_Properties.thy (Isabelle/HOL, no sorrys)." },
      ],
    },
  ],
};

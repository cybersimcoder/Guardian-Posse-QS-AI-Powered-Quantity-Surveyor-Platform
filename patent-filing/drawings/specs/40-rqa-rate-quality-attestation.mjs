/**
 * Drawing spec — Patent 40: Rate-Quality Attestation (RQA, PCM-XX) — compression ratio in CRTA.
 * Figures match applications/40-rqa-rate-quality-attestation.md (3 sheets).
 */
export default {
  slug: "40-rqa-rate-quality-attestation",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR COMMITTING INTEGER-ENCODED COMPRESSION RATIO AS EXPLICIT HMAC MATERIAL IN A CRTA CHAIN TAG WITH A FORMALLY PROVED ANTITONE PSNR QUALITY FLOOR SCHEDULE",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-40",
  figures: [
    // FIG. 1 — RQA system block diagram
    {
      n: 1,
      nodes: [
        { id: "raw",    x: 20, y: 8,  w: 28, h: 11, shape: "rect", size: 7.5,
          text: "RAW PAYLOAD\nrawBytes" },
        { id: "comp",   x: 70, y: 8,  w: 28, h: 11, shape: "rect", size: 7.5,
          text: "COMPRESSED OUTPUT\ncompressedBytes" },
        { id: "ratio",  x: 50, y: 28, w: 56, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "RATIO MODULE\nratioInt = round((rawBytes/compressedBytes)\u00d71000)" },
        { id: "pqa",    x: 50, y: 46, w: 48, h: 11, shape: "rect", size: 7.5,
          text: "PQA MODULE (#39)\npsnrInt, ssimInt" },
        { id: "hmac",   x: 50, y: 63, w: 78, h: 12, shape: "rect", bold: true, size: 7.5,
          text: "HMAC-SHA256(key, {prevTag, ratioInt, psnrInt, ssimInt,\nrawBytes, compressedBytes, sequence})" },
        { id: "tag",    x: 50, y: 83, w: 40, h: 10, round: true, bold: true, size: 7.5,
          text: "rqaTag_n" },
        { id: "verdict",x: 50, y: 95, w: 60, h: 5,  shape: "rect", size: 7,
          text: "THREE-VERDICT MODULE (RATE_QUALITY_ADMITTED / RATIO_OUT_OF_RANGE / QUALITY_BELOW_FLOOR)" },
      ],
      edges: [
        { from: "raw",   to: "ratio" },
        { from: "comp",  to: "ratio" },
        { from: "ratio", to: "hmac", label: "ratioInt" },
        { from: "pqa",   to: "hmac", label: "psnrInt, ssimInt" },
        { from: "hmac",  to: "tag" },
        { from: "tag",   to: "verdict" },
      ],
    },
    // FIG. 2 — Antitone PSNR floor schedule
    {
      n: 2,
      draw: [
        { op: "text", x: 5, y: 4, w: 90, align: "center", size: 9, bold: true,
          text: "Antitone PSNR floor schedule \u2014 RQA.2: higher ratio \u21d2 lower floor" },
        // Axes
        { op: "text", x: 4,  y: 10, w: 14, size: 7.5, text: "PSNR (dB)" },
        { op: "text", x: 4,  y: 18, w: 10, size: 7.5, text: "40" },
        { op: "text", x: 4,  y: 34, w: 10, size: 7.5, text: "35" },
        { op: "text", x: 4,  y: 50, w: 10, size: 7.5, text: "30" },
        { op: "text", x: 20, y: 78, w: 64, align: "center", size: 7.5, text: "compression ratio" },
        { op: "line", x1: 18, y1: 16, x2: 18, y2: 74 },
        { op: "line", x1: 18, y1: 74, x2: 88, y2: 74 },
        // Step function (antitone)
        { op: "line", x1: 18, y1: 20, x2: 38, y2: 20 },   // floor 40 dB for ratio ≤ 4×
        { op: "line", x1: 38, y1: 20, x2: 38, y2: 36 },   // step down
        { op: "line", x1: 38, y1: 36, x2: 60, y2: 36 },   // floor 35 dB for ratio ≤ 8×
        { op: "line", x1: 60, y1: 36, x2: 60, y2: 52 },   // step down
        { op: "line", x1: 60, y1: 52, x2: 88, y2: 52 },   // floor 30 dB for ratio ≤ 16×
        // Labels
        { op: "text", x: 21, y: 17, w: 18, size: 7, text: "\u226440 dB\n(\u22644\u00d7)" },
        { op: "text", x: 41, y: 33, w: 18, size: 7, text: "\u226435 dB\n(\u22648\u00d7)" },
        { op: "text", x: 63, y: 49, w: 18, size: 7, text: "\u226430 dB\n(\u226416\u00d7)" },
        { op: "text", x: 30, y: 64, w: 12, size: 7.5, text: "4\u00d7" },
        { op: "text", x: 55, y: 64, w: 12, size: 7.5, text: "8\u00d7" },
        { op: "text", x: 78, y: 64, w: 12, size: 7.5, text: "16\u00d7" },
        { op: "text", x: 5, y: 83, w: 90, align: "center", size: 7.5, ital: true,
          text: "RQA.2 proved: higher compression ratio cannot coexist with PERCEPTUAL_LOSSLESS at the same PSNR floor." },
      ],
    },
    // FIG. 3 — Three-verdict state machine
    {
      n: 3,
      nodes: [
        { id: "range",  x: 50, y: 8,  w: 52, h: 11, shape: "diamond", size: 7.5,
          text: "ratioInt in\n[ratioMin, ratioMax]?" },
        { id: "oor",    x: 86, y: 28, w: 22, h: 11, shape: "rect", size: 7.5,
          text: "RATIO_OUT_\nOF_RANGE" },
        { id: "floor",  x: 28, y: 28, w: 44, h: 11, shape: "diamond", size: 7.5,
          text: "PSNR \u2265 floor(ratio)\n(antitone schedule)?" },
        { id: "admit",  x: 14, y: 50, w: 30, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "RATE_QUALITY_\nADMITTED" },
        { id: "below",  x: 52, y: 50, w: 28, h: 11, shape: "rect", size: 7.5,
          text: "QUALITY_\nBELOW_FLOOR" },
      ],
      edges: [
        { from: "range", to: "oor",   label: "no" },
        { from: "range", to: "floor", label: "yes" },
        { from: "floor", to: "admit", label: "yes" },
        { from: "floor", to: "below", label: "no" },
      ],
    },
  ],
};

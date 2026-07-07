/**
 * Drawing spec — Patent 38: Temporal Residual PCM (TRP, PCM-XVIII) — KWW gate + L∞ bound + PSNR floor.
 * Figures match applications/38-trp-temporal-residual-pcm.md (4 sheets).
 */
export default {
  slug: "38-trp-temporal-residual-pcm",
  title:
    "COMPUTER-IMPLEMENTED INTER-FRAME RESIDUAL CODEC SYSTEM WITH KOHLRAUSCH-WILLIAMS-WATTS PHASE-COHERENCE GATE FOR SCENE-CUT DETECTION, L\u221e-BOUNDED RESIDUAL QUANTIZATION WITH A PROVED PSNR LOWER BOUND, AND LOSSLESS ZERO-RESIDUAL PATH",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-38",
  figures: [
    // FIG. 1 — TRP system block diagram
    {
      n: 1,
      nodes: [
        { id: "frame",  x: 50, y: 7,  w: 36, h: 10, shape: "rect", size: 7.5,
          text: "INCOMING FRAME n\n(+ reference frame n-1)" },
        { id: "kww",    x: 22, y: 25, w: 36, h: 11, shape: "diamond", size: 7.5,
          text: "KWW GATE\n\u03c6(\u0394t) < \u03b8_min\n(scene cut?)" },
        { id: "linf",   x: 74, y: 25, w: 36, h: 11, shape: "diamond", size: 7.5,
          text: "L\u221e GATE\n\u2016r_n\u2016_\u221e > \u03b4?" },
        { id: "iframe", x: 14, y: 48, w: 28, h: 10, shape: "rect", bold: true, size: 7.5,
          text: "I-FRAME PATH\n(lossless intra)" },
        { id: "residual", x: 74, y: 48, w: 32, h: 10, shape: "rect", bold: true, size: 7.5,
          text: "RESIDUAL PATH\nPSNR \u2265 20\u00b7log\u2081\u2080(255/\u03b4)" },
        { id: "zero",   x: 50, y: 65, w: 38, h: 10, shape: "diamond", size: 7.5,
          text: "ZERO RESIDUAL?\n\u2016r_n\u2016_\u221e = 0?" },
        { id: "lossless", x: 32, y: 82, w: 30, h: 10, shape: "rect", size: 7.5,
          text: "LOSSLESS FLAG\n(hash only)" },
        { id: "crta",   x: 70, y: 82, w: 38, h: 10, shape: "rect", size: 7,
          text: "CRTA TAG \u2190 \u03b4,\u03c4,\u03b2,\u03b8_min,\nlossless, scene-cut" },
      ],
      edges: [
        { from: "frame",   to: "kww" },
        { from: "frame",   to: "linf" },
        { from: "kww",     to: "iframe",   label: "yes" },
        { from: "kww",     to: "linf",     label: "no" },
        { from: "linf",    to: "iframe",   label: "yes" },
        { from: "linf",    to: "residual", label: "no" },
        { from: "residual",to: "zero" },
        { from: "zero",    to: "lossless", label: "yes" },
        { from: "lossless",to: "crta" },
        { from: "residual",to: "crta" },
      ],
    },
    // FIG. 2 — KWW function + scene-cut threshold
    {
      n: 2,
      draw: [
        { op: "text", x: 5, y: 4, w: 90, align: "center", size: 9, bold: true,
          text: "KWW stretched-exponential coherence function \u03c6(t) = exp(\u2212(t/\u03c4)^\u03b2)" },
        // Axis labels
        { op: "text", x: 5,  y: 13, w: 10, size: 7.5, text: "1.0" },
        { op: "text", x: 5,  y: 43, w: 10, size: 7.5, text: "\u03b8_min" },
        { op: "text", x: 5,  y: 88, w: 10, size: 7.5, text: "0.0" },
        { op: "text", x: 18, y: 94, w: 64, align: "center", size: 7.5, text: "time interval \u0394t" },
        // Axes
        { op: "line", x1: 18, y1: 14, x2: 18, y2: 90 },
        { op: "line", x1: 18, y1: 90, x2: 88, y2: 90 },
        // KWW curve (schematic)
        { op: "line", x1: 18, y1: 14, x2: 30, y2: 22 },
        { op: "line", x1: 30, y1: 22, x2: 44, y2: 36 },
        { op: "line", x1: 44, y1: 36, x2: 58, y2: 52 },
        { op: "line", x1: 58, y1: 52, x2: 72, y2: 68 },
        { op: "line", x1: 72, y1: 68, x2: 86, y2: 82 },
        // Threshold line
        { op: "line", x1: 18, y1: 45, x2: 88, y2: 45, dash: true },
        { op: "text", x: 58, y: 41, w: 30, size: 7.5, bold: true, text: "\u03b8_min (scene-cut threshold)" },
        // Scene cut annotation
        { op: "text", x: 60, y: 58, w: 28, size: 7, ital: true, text: "\u03c6 < \u03b8_min\n\u2192 scene cut\n\u2192 I-frame" },
        { op: "text", x: 5,  y: 97, w: 90, align: "center", size: 7, ital: true,
          text: "Parameters \u03c4 (relaxation), \u03b2 (stretch), \u03b8_min committed in VeriGate codebook registry." },
      ],
    },
    // FIG. 3 — L∞ bound + PSNR floor
    {
      n: 3,
      draw: [
        { op: "text", x: 5, y: 4, w: 90, align: "center", size: 9, bold: true,
          text: "L\u221e residual bound \u03b4 \u2192 proved PSNR lower bound (TRP.1)" },
        { op: "text", x: 5, y: 13, w: 90, align: "center", size: 8,
          text: "TRP.1: \u2016r_n\u2016_\u221e \u2264 \u03b4 \u21d2 PSNR(frame_n, reconstructed_n) \u2265 20\u00b7log\u2081\u2080(255/\u03b4) dB" },
        // Table
        { op: "rect", x: 10, y: 22, w: 20, h: 9, size: 7.5, text: "\u03b4 = 1" },
        { op: "rect", x: 32, y: 22, w: 20, h: 9, size: 7.5, text: "\u03b4 = 2" },
        { op: "rect", x: 54, y: 22, w: 20, h: 9, size: 7.5, text: "\u03b4 = 4" },
        { op: "rect", x: 76, y: 22, w: 20, h: 9, size: 7.5, text: "\u03b4 = 8" },
        { op: "rect", x: 10, y: 33, w: 20, h: 9, bold: true, size: 7.5, text: "\u226548.1 dB" },
        { op: "rect", x: 32, y: 33, w: 20, h: 9, bold: true, size: 7.5, text: "\u226542.1 dB" },
        { op: "rect", x: 54, y: 33, w: 20, h: 9, bold: true, size: 7.5, text: "\u226536.1 dB" },
        { op: "rect", x: 76, y: 33, w: 20, h: 9, bold: true, size: 7.5, text: "\u226530.1 dB" },
        { op: "text", x: 5, y: 48, w: 90, align: "center", size: 7.5,
          text: "Proof: MSE \u2264 \u03b4\u00b2 (from L\u221e bound); PSNR = 10\u00b7log\u2081\u2080(255\u00b2/MSE) \u2265 10\u00b7log\u2081\u2080(255\u00b2/\u03b4\u00b2) = 20\u00b7log\u2081\u2080(255/\u03b4)." },
        { op: "text", x: 5, y: 57, w: 90, align: "center", size: 7, ital: true,
          text: "Bound is tight when exactly one pixel attains the L\u221e bound." },
        // Best mode
        { op: "rect", x: 20, y: 67, w: 60, h: 16, size: 7.5,
          text: "Best mode: \u03b4 = 2 (PSNR floor 42.1 dB)\nfor nuclear sensor video at 30 fps" },
        { op: "text", x: 5, y: 87, w: 90, align: "center", size: 7.5, bold: true,
          text: "TRP.1 formalized in Isabelle/HOL (formal/LeapB/TemporalResidualPCM_Properties.thy, no sorrys)." },
        { op: "text", x: 5, y: 95, w: 90, align: "center", size: 7, ital: true,
          text: "Pending independent kernel confirmation (Isabelle absent from deployment image)." },
      ],
    },
    // FIG. 4 — Zero-residual lossless gate flowchart
    {
      n: 4,
      draw: [
        { op: "text", x: 5, y: 4, w: 90, align: "center", size: 9, bold: true,
          text: "Zero-residual lossless gate \u2014 exact reconstruction path" },
        { op: "rect", x: 28, y: 12, w: 44, h: 10, size: 7.5,
          text: "RESIDUAL r_n = frame_n \u2212 predicted_n" },
        { op: "arrow", x1: 50, y1: 22, x2: 50, y2: 29 },
        { op: "rect", x: 28, y: 29, w: 44, h: 10, shape: "diamond", size: 7.5,
          text: "\u2016r_n\u2016_\u221e = 0?" },
        { op: "rect", x: 10, y: 47, w: 36, h: 10, bold: true, size: 7.5,
          text: "LOSSLESS FLAG = true\ntransmit I-frame hash only" },
        { op: "rect", x: 54, y: 47, w: 36, h: 10, size: 7.5,
          text: "LOSSY PATH\n(quantize residual)" },
        { op: "arrow", x1: 36, y1: 39, x2: 28, y2: 47 },
        { op: "arrow", x1: 64, y1: 39, x2: 72, y2: 47 },
        { op: "text", x: 22, y: 38, w: 14, size: 7, text: "yes" },
        { op: "text", x: 64, y: 38, w: 14, size: 7, text: "no" },
        { op: "arrow", x1: 28, y1: 57, x2: 28, y2: 63 },
        { op: "rect", x: 10, y: 63, w: 36, h: 10, size: 7.5,
          text: "WEAR ORACLE\n(PCM-I): choose\ncheapest path" },
        { op: "arrow", x1: 28, y1: 73, x2: 28, y2: 79 },
        { op: "rect", x: 10, y: 79, w: 36, h: 10, round: true, bold: true, size: 7.5,
          text: "EXACT RECONSTRUCTION\n(PSNR = \u221e)" },
        { op: "text", x: 5, y: 93, w: 90, align: "center", size: 7, ital: true,
          text: "Decoder holds reference I-frame; zero-residual path requires no residual data transmission." },
      ],
    },
  ],
};

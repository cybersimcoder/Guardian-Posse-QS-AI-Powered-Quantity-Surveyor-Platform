/**
 * Drawing spec — Patent 39: Perceptual Quality Attestation (PQA, PCM-XIX) — PSNR + block-SSIM in CRTA.
 * Figures match applications/39-pqa-perceptual-quality-attestation.md (3 sheets).
 */
export default {
  slug: "39-pqa-perceptual-quality-attestation",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR CRYPTOGRAPHICALLY COMMITTING INTEGER-ENCODED PSNR AND BLOCK-SSIM QUALITY METRICS IN A CRTA CHAIN TAG TO PRODUCE A THREE-VERDICT PERCEPTUAL QUALITY ATTESTATION EVIDENCE FAMILY",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-39",
  figures: [
    // FIG. 1 — PQA system block diagram
    {
      n: 1,
      nodes: [
        { id: "ref",    x: 20, y: 8,  w: 32, h: 11, shape: "rect", size: 7.5,
          text: "REFERENCE FRAME\n(decoded / original)" },
        { id: "rec",    x: 70, y: 8,  w: 32, h: 11, shape: "rect", size: 7.5,
          text: "CODEC RECONSTRUCTED\nFRAME" },
        { id: "psnr",   x: 30, y: 28, w: 34, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "PSNR MODULE\npsnrInt = round(PSNR_dB \u00d7 100)" },
        { id: "ssim",   x: 72, y: 28, w: 36, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "BLOCK-SSIM MODULE\nssimInt = round(SSIM \u00d7 10000)\n(8\u00d78 non-overlapping blocks)" },
        { id: "hmac",   x: 50, y: 50, w: 72, h: 12, shape: "rect", bold: true, size: 7.5,
          text: "HMAC-SHA256(key, {prevTag, codebookId, codebookVersion,\nbits, sequence, psnrInt, ssimInt})" },
        { id: "tag",    x: 50, y: 70, w: 40, h: 11, round: true, bold: true, size: 7.5,
          text: "pqaTag_n\n(PQA chain link)" },
        { id: "verdict", x: 50, y: 88, w: 60, h: 10, shape: "rect", size: 7.5,
          text: "THREE-VERDICT MODULE\n(PERCEPTUAL_LOSSLESS / QUALITY_BOUNDED_LOSSY / REJECTED)" },
      ],
      edges: [
        { from: "ref",  to: "psnr" },
        { from: "rec",  to: "psnr" },
        { from: "ref",  to: "ssim" },
        { from: "rec",  to: "ssim" },
        { from: "psnr", to: "hmac", label: "psnrInt" },
        { from: "ssim", to: "hmac", label: "ssimInt" },
        { from: "hmac", to: "tag" },
        { from: "tag",  to: "verdict" },
      ],
    },
    // FIG. 2 — Integer encoding scheme
    {
      n: 2,
      draw: [
        { op: "text", x: 5, y: 4, w: 90, align: "center", size: 9, bold: true,
          text: "Integer encoding: psnrInt = round(PSNR_dB \u00d7 100); ssimInt = round(SSIM \u00d7 10000)" },
        // Header row
        { op: "rect", x: 5,  y: 14, w: 22, h: 9, bold: true, size: 7.5, text: "Quality tier" },
        { op: "rect", x: 29, y: 14, w: 20, h: 9, bold: true, size: 7.5, text: "PSNR (dB)" },
        { op: "rect", x: 51, y: 14, w: 20, h: 9, bold: true, size: 7.5, text: "psnrInt" },
        { op: "rect", x: 73, y: 14, w: 15, h: 9, bold: true, size: 7.5, text: "SSIM" },
        { op: "rect", x: 90, y: 14, w: 10, h: 9, bold: true, size: 7, text: "ssimInt" },
        // Row 1
        { op: "rect", x: 5,  y: 25, w: 22, h: 9, size: 7.5, text: "PERC_LOSSLESS" },
        { op: "rect", x: 29, y: 25, w: 20, h: 9, size: 7.5, text: "\u2265 40.00" },
        { op: "rect", x: 51, y: 25, w: 20, h: 9, size: 7.5, text: "\u2265 4000" },
        { op: "rect", x: 73, y: 25, w: 15, h: 9, size: 7.5, text: "\u2265 0.97" },
        { op: "rect", x: 90, y: 25, w: 10, h: 9, size: 7, text: "\u2265 9700" },
        // Row 2
        { op: "rect", x: 5,  y: 36, w: 22, h: 9, size: 7.5, text: "QUALITY_BOUNDED" },
        { op: "rect", x: 29, y: 36, w: 20, h: 9, size: 7.5, text: "\u2265 32.00" },
        { op: "rect", x: 51, y: 36, w: 20, h: 9, size: 7.5, text: "\u2265 3200" },
        { op: "rect", x: 73, y: 36, w: 15, h: 9, size: 7.5, text: "\u2265 0.90" },
        { op: "rect", x: 90, y: 36, w: 10, h: 9, size: 7, text: "\u2265 9000" },
        // Row 3
        { op: "rect", x: 5,  y: 47, w: 22, h: 9, size: 7.5, text: "REJECTED" },
        { op: "rect", x: 29, y: 47, w: 20, h: 9, size: 7.5, text: "< 32.00" },
        { op: "rect", x: 51, y: 47, w: 20, h: 9, size: 7.5, text: "< 3200" },
        { op: "rect", x: 73, y: 47, w: 15, h: 9, size: 7.5, text: "< 0.90" },
        { op: "rect", x: 90, y: 47, w: 10, h: 9, size: 7, text: "< 9000" },
        { op: "text", x: 5, y: 61, w: 90, align: "center", size: 7.5, ital: true,
          text: "Integer encoding ensures platform-independent HMAC material (floating-point is non-deterministic across platforms)." },
        { op: "text", x: 5, y: 70, w: 90, align: "center", size: 7.5, bold: true,
          text: "PQA.1 proved: changing psnrInt or ssimInt changes pqaTag_n and all subsequent tags." },
        { op: "text", x: 5, y: 79, w: 90, align: "center", size: 7.5, bold: true,
          text: "PQA.2 proved: PERCEPTUAL_LOSSLESS is antitone in distortion." },
        { op: "text", x: 5, y: 88, w: 90, align: "center", size: 7, ital: true,
          text: "Formalized: formal/LeapB/PerceptualQualityAttestation_Properties.thy (Isabelle/HOL, no sorrys)." },
      ],
    },
    // FIG. 3 — Three-verdict state machine
    {
      n: 3,
      nodes: [
        { id: "measure", x: 50, y: 8,  w: 56, h: 11, shape: "rect", size: 7.5,
          text: "PSNR \u2265 losslessFloor\nAND SSIM \u2265 losslessFloor?" },
        { id: "pl",      x: 22, y: 28, w: 36, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "PERCEPTUAL_LOSSLESS\n(PSNR\u226540dB, SSIM\u22650.97)" },
        { id: "check2",  x: 74, y: 28, w: 40, h: 11, shape: "diamond", size: 7.5,
          text: "PSNR \u2265 boundedFloor\nAND SSIM \u2265 boundedFloor?" },
        { id: "qbl",     x: 66, y: 50, w: 36, h: 11, shape: "rect", size: 7.5,
          text: "QUALITY_BOUNDED_LOSSY\n(PSNR\u226532dB, SSIM\u22650.90)" },
        { id: "rej",     x: 88, y: 68, w: 18, h: 11, shape: "rect", size: 7.5,
          text: "REJECTED" },
      ],
      edges: [
        { from: "measure", to: "pl",     label: "yes" },
        { from: "measure", to: "check2", label: "no" },
        { from: "check2",  to: "qbl",    label: "yes" },
        { from: "check2",  to: "rej",    label: "no" },
      ],
    },
  ],
};

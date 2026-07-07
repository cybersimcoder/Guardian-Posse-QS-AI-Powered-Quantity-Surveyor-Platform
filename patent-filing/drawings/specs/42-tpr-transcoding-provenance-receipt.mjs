/**
 * Drawing spec — Patent 42: Transcoding Provenance Receipt (TPR, PCM-XXII) — chain-of-custody through codec conversion.
 * Figures match applications/42-tpr-transcoding-provenance-receipt.md (3 sheets).
 */
export default {
  slug: "42-tpr-transcoding-provenance-receipt",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR ISSUING A CRYPTOGRAPHIC TRANSCODING PROVENANCE RECEIPT THAT BINDS THE CRTA CHAIN HEAD OF A VERIFIED SOURCE VIDEO STREAM TO A CODEC CONVERSION EVENT WITH QUALITY METRICS, FORMING A TWO-LEVEL CHAIN-OF-CUSTODY",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-42",
  figures: [
    // FIG. 1 — Two-level provenance chain
    {
      n: 1,
      nodes: [
        { id: "src",    x: 22, y: 8,  w: 38, h: 11, shape: "rect", size: 7.5,
          text: "VERIFIED SOURCE STREAM\n(VeriGate A\u2013F attestation)" },
        { id: "srchead",x: 22, y: 28, w: 38, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "srcCrtaChainHead\n(last frame tag of source)" },
        { id: "transcode", x: 60, y: 28, w: 32, h: 11, shape: "rect", size: 7.5,
          text: "TRANSCODER\ncodecId, version" },
        { id: "quality",x: 60, y: 46, w: 32, h: 11, shape: "rect", size: 7.5,
          text: "QUALITY MODULE\npsnrAtTranscode\nssimAtTranscode" },
        { id: "tpr",    x: 50, y: 65, w: 64, h: 13, shape: "rect", bold: true, size: 7.5,
          text: "TPR RECEIPT\n{srcCrtaChainHead, codecId, version,\noutputCodecId, psnrInt, ssimInt, tprTag}" },
        { id: "out",    x: 22, y: 84, w: 38, h: 11, shape: "rect", size: 7.5,
          text: "TRANSCODED OUTPUT STREAM\n(its own CRTA A\u2013F chain)" },
        { id: "verify", x: 78, y: 84, w: 30, h: 11, shape: "rect", size: 7.5,
          text: "VERIFIER\nchecks TPR + both chains" },
      ],
      edges: [
        { from: "src",     to: "srchead" },
        { from: "src",     to: "transcode" },
        { from: "srchead", to: "tpr" },
        { from: "transcode",to: "quality" },
        { from: "quality", to: "tpr" },
        { from: "tpr",     to: "out" },
        { from: "tpr",     to: "verify" },
        { from: "out",     to: "verify" },
      ],
    },
    // FIG. 2 — TPR receipt structure
    {
      n: 2,
      draw: [
        { op: "text", x: 5, y: 4, w: 90, align: "center", size: 9, bold: true,
          text: "TPR receipt structure \u2014 all fields bound by HMAC-SHA256(key, \u2026)" },
        { op: "rect", x: 16, y: 13, w: 68, h: 9,  bold: true, size: 7.5,
          text: "TRANSCODING PROVENANCE RECEIPT (TPR)" },
        { op: "rect", x: 16, y: 24, w: 68, h: 8,  size: 7.5,
          text: "srcCrtaChainHead  (32 bytes \u2014 last frame HMAC tag of source)" },
        { op: "rect", x: 16, y: 34, w: 68, h: 8,  size: 7.5,
          text: "transcoderCodecId  (e.g. \u201ch264-baseline\u201d)" },
        { op: "rect", x: 16, y: 44, w: 68, h: 8,  size: 7.5,
          text: "transcoderVersion  (e.g. \u201cv3.7.0\u201d)" },
        { op: "rect", x: 16, y: 54, w: 68, h: 8,  size: 7.5,
          text: "outputCodecId" },
        { op: "rect", x: 16, y: 64, w: 68, h: 8,  size: 7.5,
          text: "psnrAtTranscode  (integer: round(PSNR \u00d7 100))" },
        { op: "rect", x: 16, y: 74, w: 68, h: 8,  size: 7.5,
          text: "ssimAtTranscode  (integer: round(SSIM \u00d7 10000))" },
        { op: "rect", x: 16, y: 84, w: 68, h: 8,  round: true, bold: true, size: 7.5,
          text: "tprTag = HMAC-SHA256(key, all six fields above)" },
        { op: "text", x: 5, y: 96, w: 90, align: "center", size: 7, ital: true,
          text: "TPR.1/2/3 proved: preimage resistance, quality equivalence with PQA, codec identity binding." },
      ],
    },
    // FIG. 3 — Three-verdict decision tree
    {
      n: 3,
      nodes: [
        { id: "srcok",  x: 50, y: 8,  w: 50, h: 11, shape: "diamond", size: 7.5,
          text: "srcCrtaChainHead verifiable\nagainst known source chain?" },
        { id: "missing",x: 82, y: 28, w: 28, h: 11, shape: "rect", size: 7.5,
          text: "SOURCE_CHAIN\n_MISSING" },
        { id: "qual",   x: 28, y: 28, w: 44, h: 11, shape: "diamond", size: 7.5,
          text: "PSNR \u2265 psnrFloor\nAND SSIM \u2265 ssimFloor?" },
        { id: "ok",     x: 14, y: 50, w: 28, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "QUALITY_\nPRESERVED" },
        { id: "deg",    x: 50, y: 50, w: 28, h: 11, shape: "rect", size: 7.5,
          text: "QUALITY_\nDEGRADED" },
      ],
      edges: [
        { from: "srcok",   to: "missing", label: "no" },
        { from: "srcok",   to: "qual",    label: "yes" },
        { from: "qual",    to: "ok",      label: "yes" },
        { from: "qual",    to: "deg",     label: "no" },
      ],
    },
  ],
};

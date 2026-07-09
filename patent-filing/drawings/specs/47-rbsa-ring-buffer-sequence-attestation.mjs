/**
 * Drawing spec — Patent 47: Ring-Buffer Sequence Attestation (RBSA).
 * Figures match applications/47-rbsa-ring-buffer-sequence-attestation.md (3 sheets).
 */
export default {
  slug: "47-rbsa-ring-buffer-sequence-attestation",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR CRYPTOGRAPHICALLY ATTESTING RING-BUFFER HAND-OFF SEQUENCE INTEGRITY WITHOUT ACCESSING RING-BUFFER INTERNAL STATE",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-47",
  figures: [
    // FIG. 1 — RBSA system block diagram
    {
      n: 1,
      nodes: [
        { id: "prod",  x: 20, y: 10, w: 34, h: 11, shape: "rect", size: 7.5,
          text: "PRODUCER\ntotalWriteCount (W)" },
        { id: "ring",  x: 50, y: 10, w: 34, h: 11, shape: "cylinder", size: 7.5,
          text: "RING BUFFER\ncapacity (C)" },
        { id: "cons",  x: 80, y: 10, w: 34, h: 11, shape: "rect", size: 7.5,
          text: "CONSUMER\ntotalReadCount (R)" },
        { id: "tag",   x: 50, y: 34, w: 50, h: 12, shape: "rect", bold: true, size: 7.5,
          text: "RBSA TAG BUILDER\nHMAC(k, {W, R, C, prevTag})" },
        { id: "ver",   x: 50, y: 58, w: 50, h: 12, shape: "rect", bold: true, size: 7.5,
          text: "RBSA VERIFIER\nrecompute tag; classify" },
        { id: "fresh", x: 22, y: 82, w: 28, h: 10, shape: "rect", bold: true, size: 7.5,
          text: "FRESH\nW-R \u2264 C" },
        { id: "stale", x: 50, y: 82, w: 30, h: 10, shape: "rect", size: 7.5,
          text: "STALE_OVERWRITTEN\nW-R > C" },
        { id: "fault", x: 79, y: 82, w: 30, h: 10, shape: "rect", size: 7.5,
          text: "SEQUENCE_FAULT\ntag mismatch" },
      ],
      edges: [
        { from: "prod",  to: "tag" },
        { from: "ring",  to: "tag" },
        { from: "cons",  to: "tag" },
        { from: "tag",   to: "ver" },
        { from: "ver",   to: "fresh", label: "W-R\u2264C" },
        { from: "ver",   to: "stale", label: "W-R>C" },
        { from: "ver",   to: "fault", label: "bad tag" },
      ],
    },
    // FIG. 2 — classification decision flow
    {
      n: 2,
      nodes: [
        { id: "hmac",  x: 50, y: 8,  w: 52, h: 11, shape: "diamond", size: 7.5,
          text: "HMAC\nverifies?" },
        { id: "seq",   x: 80, y: 8,  w: 24, h: 10, shape: "rect", size: 7.5,
          text: "SEQUENCE_FAULT" },
        { id: "over",  x: 50, y: 32, w: 52, h: 11, shape: "diamond", size: 7.5,
          text: "W \u2212 R\n> C ?" },
        { id: "fresh", x: 26, y: 55, w: 28, h: 10, shape: "rect", bold: true, size: 7.5,
          text: "FRESH\n(no overwrite)" },
        { id: "stale", x: 74, y: 55, w: 32, h: 10, shape: "rect", size: 7.5,
          text: "STALE_OVERWRITTEN\n(\u2265 1 lap ahead)" },
        { id: "chain", x: 50, y: 75, w: 52, h: 10, shape: "rect", size: 7.5,
          text: "CHAIN TAG = HMAC(prevTag, {W, R, C})\nprevTag bound from prior hand-off" },
      ],
      edges: [
        { from: "hmac",  to: "seq",   label: "no" },
        { from: "hmac",  to: "over",  label: "yes" },
        { from: "over",  to: "fresh", label: "no" },
        { from: "over",  to: "stale", label: "yes" },
        { from: "fresh", to: "chain" },
        { from: "stale", to: "chain" },
      ],
    },
    // FIG. 3 — worked three-hand-off chain example
    {
      n: 3,
      draw: [
        { op: "text", x: 5, y: 3, w: 90, align: "center", size: 9, bold: true,
          text: "Worked example: three hand-offs, C=4 (capacity)" },
        { op: "rect", x: 5,  y: 17, w: 26, h: 18, size: 7,
          text: "hand-off 1\nW=3, R=1\nW-R=2 \u2264 4\nprevTag=genesis\n\u2192 FRESH" },
        { op: "rect", x: 37, y: 17, w: 26, h: 18, size: 7,
          text: "hand-off 2\nW=10, R=5\nW-R=5 > 4\nprevTag=tag1\n\u2192 STALE_OVERWRITTEN" },
        { op: "rect", x: 69, y: 17, w: 26, h: 18, bold: true, size: 7,
          text: "hand-off 3\nW=12, R=11\nW-R=1 \u2264 4\nprevTag=tag2\n\u2192 FRESH" },
        { op: "arrow", x1: 31, y1: 26, x2: 37, y2: 26 },
        { op: "arrow", x1: 63, y1: 26, x2: 69, y2: 26 },
        { op: "text", x: 5, y: 44, w: 90, align: "center", size: 8, bold: true,
          text: "tag1 = HMAC(k, genesis||W=3||R=1||C=4)" },
        { op: "text", x: 5, y: 53, w: 90, align: "center", size: 8, bold: true,
          text: "tag2 = HMAC(k, tag1||W=10||R=5||C=4)" },
        { op: "text", x: 5, y: 62, w: 90, align: "center", size: 8, bold: true,
          text: "tag3 = HMAC(k, tag2||W=12||R=11||C=4)" },
        { op: "text", x: 5, y: 74, w: 90, align: "center", size: 8, bold: true,
          text: "RBSA.1 (freshness soundness): W-R \u2264 C \u21D2 verdict = FRESH." },
        { op: "text", x: 5, y: 83, w: 90, align: "center", size: 8, bold: true,
          text: "RBSA.2 (overwrite soundness): W-R > C \u21D2 verdict = STALE_OVERWRITTEN." },
        { op: "text", x: 5, y: 92, w: 90, align: "center", size: 7, ital: true,
          text: "RBSA.1/2/3: formal/LeapB/RingBufferSequenceAttestation_Properties.thy (Isabelle/HOL, no sorrys)." },
      ],
    },
  ],
};

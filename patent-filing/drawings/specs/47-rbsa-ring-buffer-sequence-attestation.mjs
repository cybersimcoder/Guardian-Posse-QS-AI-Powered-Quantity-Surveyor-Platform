/**
 * Drawing spec — GP-NP-47: Ring-Buffer Sequence Attestation (RBSA).
 * 3 sheets. Reference numerals:
 *   FIG. 1 — 100-series (system overview)
 *   FIG. 2 — 200-series (classification decision flow)
 *   FIG. 3 — 300-series (worked three-hand-off chain example)
 * 37 CFR 1.84: black-and-white line art, Letter portrait (612×792 pt), ≥1/8" text.
 */
export default {
  slug: "47-rbsa-ring-buffer-sequence-attestation",
  shortTitle: "RBSA — Ring-Buffer Sequence Attestation  ·  GP-NP-47",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR CRYPTOGRAPHICALLY ATTESTING RING-BUFFER HAND-OFF SEQUENCE INTEGRITY WITHOUT ACCESSING RING-BUFFER INTERNAL STATE",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-47",
  figures: [
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 1 — System 100: producer 110, ring buffer 120, consumer 130,
    //           RBSA tag builder 140 (inventive), RBSA verifier 150,
    //           verdicts: fresh 160, stale 170, fault 180. (Sheet 1 of 3)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 1,
      caption: "FIG. 1 — System overview: RBSA tag builder 140 binds W, R, C; verifier 150 classifies without ring-buffer internal state",
      nodes: [
        { id: "prod",  x: 18, y: 10, w: 34, h: 11, shape: "rect", size: 7.5,
          text: "PRODUCER 110\ntotalWriteCount W" },
        { id: "ring",  x: 50, y: 10, w: 34, h: 11, shape: "cylinder", size: 7.5,
          text: "RING BUFFER 120\ncapacity C" },
        { id: "cons",  x: 82, y: 10, w: 34, h: 11, shape: "rect", size: 7.5,
          text: "CONSUMER 130\ntotalReadCount R" },
        { id: "tag",   x: 50, y: 34, w: 52, h: 12, shape: "rect", bold: true, primary: true, size: 7.5,
          text: "RBSA TAG BUILDER 140\nHMAC(k, {W, R, C, prevTag})" },
        { id: "ver",   x: 50, y: 58, w: 52, h: 12, shape: "rect", bold: true, size: 7.5,
          text: "RBSA VERIFIER 150\nrecompute tag; classify" },
        { id: "fresh", x: 20, y: 82, w: 28, h: 10, shape: "rect", bold: true, size: 7.5,
          text: "FRESH 160\nW \u2212 R \u2264 C" },
        { id: "stale", x: 50, y: 82, w: 30, h: 10, shape: "rect", size: 7.5,
          text: "STALE_OVERWRITTEN 170\nW \u2212 R > C" },
        { id: "fault", x: 81, y: 82, w: 30, h: 10, shape: "rect", size: 7.5,
          text: "SEQUENCE_FAULT 180\ntag mismatch" },
      ],
      edges: [
        { from: "prod",  to: "tag",   label: "W" },
        { from: "ring",  to: "tag",   label: "C" },
        { from: "cons",  to: "tag",   label: "R" },
        { from: "tag",   to: "ver",   label: "tag + {W,R,C}" },
        { from: "ver",   to: "fresh", label: "W\u2212R\u2264C" },
        { from: "ver",   to: "stale", label: "W\u2212R>C" },
        { from: "ver",   to: "fault", label: "bad tag" },
      ],
    },
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 2 — Classification flow 200: HMAC check 210, overwrite test 220,
    //           verdicts 230/240/250. (Sheet 2 of 3)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 2,
      caption: "FIG. 2 — Classification decision flow: HMAC check (210) then overwrite test (220) yields FRESH/STALE/FAULT",
      nodes: [
        { id: "hmac",  x: 50, y: 8,  w: 52, h: 11, shape: "diamond", size: 7.5,
          text: "210: HMAC\nverifies?" },
        { id: "fault", x: 85, y: 8,  w: 28, h: 10, shape: "rect", size: 7.5,
          text: "250: SEQUENCE_FAULT\n(tag mismatch)" },
        { id: "over",  x: 50, y: 32, w: 52, h: 11, shape: "diamond", bold: true, size: 7.5,
          text: "220: W \u2212 R\n> C ?" },
        { id: "fresh", x: 22, y: 55, w: 30, h: 10, shape: "rect", bold: true, size: 7.5,
          text: "230: FRESH\n(no overwrite)" },
        { id: "stale", x: 78, y: 55, w: 34, h: 10, shape: "rect", size: 7.5,
          text: "240: STALE_OVERWRITTEN\n(\u2265 1 lap ahead)" },
        { id: "chain", x: 50, y: 76, w: 54, h: 10, shape: "rect", size: 7.5,
          text: "260: CHAIN TAG = HMAC(prevTag, {W, R, C})\nprevTag bound from prior hand-off" },
      ],
      edges: [
        { from: "hmac",  to: "fault", label: "no" },
        { from: "hmac",  to: "over",  label: "yes" },
        { from: "over",  to: "fresh", label: "no — intact" },
        { from: "over",  to: "stale", label: "yes — lapped" },
        { from: "fresh", to: "chain", label: "chain" },
        { from: "stale", to: "chain", label: "chain" },
      ],
    },
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 3 — Worked example 300: three hand-offs, C=4.  (Sheet 3 of 3)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 3,
      caption: "FIG. 3 — Worked example: hand-off 310 FRESH, 320 STALE_OVERWRITTEN, 330 FRESH; chain tags 340/350/360",
      draw: [
        { op: "text", x: 5, y: 3, w: 90, align: "center", size: 9, bold: true,
          text: "WORKED EXAMPLE 300 — three hand-offs, C = 4 (capacity)" },
        { op: "rect", x: 4,  y: 17, w: 26, h: 19, size: 7,
          text: "310\nW=3, R=1\nW\u2212R=2 \u2264 4\nprevTag=genesis\n\u2192 FRESH" },
        { op: "rect", x: 37, y: 17, w: 26, h: 19, size: 7,
          text: "320\nW=10, R=5\nW\u2212R=5 > 4\nprevTag=tag1\n\u2192 STALE_OVERWRITTEN" },
        { op: "rect", x: 70, y: 17, w: 26, h: 19, bold: true, size: 7,
          text: "330\nW=12, R=11\nW\u2212R=1 \u2264 4\nprevTag=tag2\n\u2192 FRESH" },
        { op: "arrow", x1: 30, y1: 26, x2: 37, y2: 26 },
        { op: "arrow", x1: 63, y1: 26, x2: 70, y2: 26 },
        { op: "text", x: 5, y: 45, w: 90, align: "center", size: 8, bold: true,
          text: "340: tag1 = HMAC(k, genesis \u2016 W=3 \u2016 R=1 \u2016 C=4)" },
        { op: "text", x: 5, y: 55, w: 90, align: "center", size: 8, bold: true,
          text: "350: tag2 = HMAC(k, tag1 \u2016 W=10 \u2016 R=5 \u2016 C=4)" },
        { op: "text", x: 5, y: 65, w: 90, align: "center", size: 8, bold: true,
          text: "360: tag3 = HMAC(k, tag2 \u2016 W=12 \u2016 R=11 \u2016 C=4)" },
        { op: "text", x: 5, y: 77, w: 90, align: "center", size: 8, bold: true,
          text: "RBSA.1 (freshness soundness): W\u2212R \u2264 C \u21D2 verdict = FRESH." },
        { op: "text", x: 5, y: 86, w: 90, align: "center", size: 8, bold: true,
          text: "RBSA.2 (overwrite soundness): W\u2212R > C \u21D2 verdict = STALE_OVERWRITTEN." },
        { op: "text", x: 5, y: 95, w: 90, align: "center", size: 7, ital: true,
          text: "RBSA.1/2/3: formal/LeapB/RingBufferSequenceAttestation_Properties.thy (Isabelle/HOL, no sorrys)." },
      ],
    },
  ],
};

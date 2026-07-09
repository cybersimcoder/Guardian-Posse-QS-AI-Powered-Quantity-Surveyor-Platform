/**
 * Drawing spec — GP-NP-49: AIS Identity-Transition Binding (AITB).
 * 3 sheets. Reference numerals:
 *   FIG. 1 — 100-series (system overview)
 *   FIG. 2 — 200-series (gap vs. AITB extension)
 *   FIG. 3 — 300-series (worked four-message vessel-track example)
 * 37 CFR 1.84: black-and-white line art, Letter portrait (612×792 pt), ≥1/8" text.
 */
export default {
  slug: "49-aitb-ais-identity-transition-binding",
  shortTitle: "AITB — AIS Identity-Transition Binding  ·  GP-NP-49",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR CRYPTOGRAPHIC BINDING OF AIS VESSEL IDENTITY AND NAVIGATION STATUS TRANSITIONS INTO A CRTA-STYLE ATTESTATION CHAIN",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-49",
  figures: [
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 1 — System 100: AIS payload 110, AITB tag builder 120 (inventive),
    //           chain state 130, AITB verifier 140, verdicts 150/160.
    //           (Sheet 1 of 3)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 1,
      caption: "FIG. 1 — System overview: AITB tag builder 120 binds mmsi + navStatus into HMAC material, closing the identity-substitution gap",
      nodes: [
        { id: "ais",   x: 50, y: 7,  w: 56, h: 11, shape: "rect", size: 7.5,
          text: "AIS PAYLOAD 110\n{mmsi, navStatus, payloadHash, timestamp}" },
        { id: "tag",   x: 50, y: 28, w: 58, h: 12, shape: "rect", bold: true, primary: true, size: 7.5,
          text: "AITB TAG BUILDER 120\nHMAC(k, {mmsi, navStatus, payloadHash, prevTag})" },
        { id: "chain", x: 50, y: 50, w: 58, h: 11, shape: "rect", size: 7.5,
          text: "CHAIN STATE 130\nprevTag \u2190 currentTag (per hand-off)" },
        { id: "ver",   x: 50, y: 70, w: 58, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "AITB VERIFIER 140\nrecompute tag; compare to attested tag" },
        { id: "fresh", x: 22, y: 90, w: 30, h: 9,  shape: "rect", bold: true, size: 7.5,
          text: "FRESH 150\n(identity intact)" },
        { id: "ident", x: 78, y: 90, w: 36, h: 9,  shape: "rect", size: 7.5,
          text: "IDENTITY_SUBSTITUTION 160\n(mmsi/navStatus tampered)" },
      ],
      edges: [
        { from: "ais",   to: "tag",   label: "payload" },
        { from: "tag",   to: "chain", label: "currentTag" },
        { from: "chain", to: "tag",   label: "prevTag", points: [[20, 39]] },
        { from: "tag",   to: "ver",   label: "tag + fields" },
        { from: "ver",   to: "fresh", label: "tag match" },
        { from: "ver",   to: "ident", label: "tag mismatch" },
      ],
    },
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 2 — Gap diagram 200: standard CRTA 210 vs. AITB extension 220.
    //           (Sheet 2 of 3)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 2,
      caption: "FIG. 2 — Identity-substitution gap 210 closed by AITB 220: mmsi/navStatus bound in HMAC material",
      draw: [
        { op: "text", x: 5, y: 3, w: 90, align: "center", size: 9, bold: true,
          text: "GAP DIAGRAM 200 — standard CRTA 210 vs. AITB extension 220" },
        { op: "rect", x: 5,  y: 14, w: 42, h: 28, size: 7.5,
          text: "210: STANDARD CRTA (#01)\nBinds: payloadHash + prevTag.\nmmsi and navStatus NOT\nbound into HMAC material.\nAdversary may substitute\nmmsi/navStatus silently\nwhile keeping payloadHash.\n\u2192 Gap: identity invisible." },
        { op: "rect", x: 53, y: 14, w: 42, h: 28, size: 7.5, bold: true,
          text: "220: AITB EXTENSION\nBinds: mmsi + navStatus +\npayloadHash + prevTag.\nAny change to mmsi or\nnavStatus changes HMAC\nmaterial \u21D2 tag mismatch.\n\u2192 IDENTITY_SUBSTITUTION\n   detected." },
        { op: "arrow", x1: 47, y1: 28, x2: 53, y2: 28 },
        { op: "text", x: 5, y: 51, w: 90, align: "center", size: 8, bold: true,
          text: "AITB.1 (binding soundness): a valid tag with mmsi\u2019, navStatus\u2019 \u2260 mmsi, navStatus" },
        { op: "text", x: 5, y: 60, w: 90, align: "center", size: 8, bold: true,
          text: "implies the adversary found an HMAC collision (preimage resistance)." },
        { op: "text", x: 5, y: 71, w: 90, align: "center", size: 8, bold: true,
          text: "AITB.2 (chain binding): prevTag bound in material \u21D2 replay of a prior frame" },
        { op: "text", x: 5, y: 80, w: 90, align: "center", size: 8, bold: true,
          text: "changes the tag (chain integrity inherited from CRTA #01)." },
        { op: "text", x: 5, y: 93, w: 90, align: "center", size: 7, ital: true,
          text: "AITB.1/2/3: formal/LeapB/AisIdentityTransitionBinding_Properties.thy (Isabelle/HOL, no sorrys)." },
      ],
    },
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 3 — Worked example 300: four-message vessel track with
    //           identity-substitution detection at message 340.  (Sheet 3 of 3)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 3,
      caption: "FIG. 3 — Worked example: messages 310/320/330 FRESH; message 340 IDENTITY_SUBSTITUTION (mmsi changed to 456)",
      draw: [
        { op: "text", x: 5, y: 3, w: 90, align: "center", size: 9, bold: true,
          text: "WORKED EXAMPLE 300 — vessel track with identity-transition check" },
        { op: "rect", x: 4,  y: 14, w: 20, h: 22, size: 7,
          text: "310\nmmsi=123\nnav=MOORED\ntag=T1\n\u2192 FRESH" },
        { op: "rect", x: 30, y: 14, w: 20, h: 22, size: 7,
          text: "320\nmmsi=123\nnav=UNDERWAY\ntag=T2\n\u2192 FRESH" },
        { op: "rect", x: 56, y: 14, w: 20, h: 22, size: 7,
          text: "330\nmmsi=123\nnav=UNDERWAY\ntag=T3\n\u2192 FRESH" },
        { op: "rect", x: 78, y: 14, w: 20, h: 22, bold: true, size: 7,
          text: "340\nmmsi=456(!)\nnav=UNDERWAY\ntag mismatch\n\u2192 IDENT_SUBST" },
        { op: "arrow", x1: 24, y1: 25, x2: 30, y2: 25 },
        { op: "arrow", x1: 50, y1: 25, x2: 56, y2: 25 },
        { op: "arrow", x1: 76, y1: 25, x2: 78, y2: 25 },
        { op: "text", x: 5, y: 44, w: 90, align: "center", size: 8, bold: true,
          text: "T1 = HMAC(k, genesis \u2016 123 \u2016 MOORED \u2016 hash1)" },
        { op: "text", x: 5, y: 54, w: 90, align: "center", size: 8, bold: true,
          text: "T2 = HMAC(k, T1 \u2016 123 \u2016 UNDERWAY \u2016 hash2)" },
        { op: "text", x: 5, y: 64, w: 90, align: "center", size: 8, bold: true,
          text: "T4* = HMAC(k, T3 \u2016 456 \u2016 UNDERWAY \u2016 hash4) \u2260 attested T4 \u21D2 AITB flags substitution." },
        { op: "text", x: 5, y: 76, w: 90, align: "center", size: 8,
          text: "Standard CRTA would miss this: payloadHash unchanged between 330 and 340." },
        { op: "text", x: 5, y: 93, w: 90, align: "center", size: 7, ital: true,
          text: "Sibling to Rotor CRTA (#37); extends CRTA (#01) for AIS identity dimensions." },
      ],
    },
  ],
};

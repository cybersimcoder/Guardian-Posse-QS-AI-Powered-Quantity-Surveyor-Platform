/**
 * Drawing spec — Patent 49: AIS Identity-Transition Binding (AITB).
 * Figures match applications/49-aitb-ais-identity-transition-binding.md (3 sheets).
 */
export default {
  slug: "49-aitb-ais-identity-transition-binding",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR CRYPTOGRAPHIC BINDING OF AIS VESSEL IDENTITY AND NAVIGATION STATUS TRANSITIONS INTO A CRTA-STYLE ATTESTATION CHAIN",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-49",
  figures: [
    // FIG. 1 — AITB system block diagram
    {
      n: 1,
      nodes: [
        { id: "ais",   x: 50, y: 7,  w: 54, h: 11, shape: "rect", size: 7.5,
          text: "AIS PAYLOAD\n{mmsi, navStatus, payloadHash, timestamp}" },
        { id: "tag",   x: 50, y: 28, w: 56, h: 12, shape: "rect", bold: true, size: 7.5,
          text: "AITB TAG BUILDER\nHMAC(k, {mmsi, navStatus, payloadHash, prevTag})" },
        { id: "chain", x: 50, y: 50, w: 56, h: 11, shape: "rect", size: 7.5,
          text: "CHAIN STATE\nprevTag \u2190 currentTag (per hand-off)" },
        { id: "ver",   x: 50, y: 70, w: 56, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "AITB VERIFIER\nrecompute; compare to attested tag" },
        { id: "fresh", x: 24, y: 90, w: 28, h: 9, shape: "rect", bold: true, size: 7.5,
          text: "FRESH\n(identity intact)" },
        { id: "ident", x: 76, y: 90, w: 34, h: 9, shape: "rect", size: 7.5,
          text: "IDENTITY_SUBSTITUTION\n(mmsi/navStatus tampered)" },
      ],
      edges: [
        { from: "ais",   to: "tag" },
        { from: "tag",   to: "chain" },
        { from: "chain", to: "tag",  label: "prevTag", points: [[22, 39]] },
        { from: "tag",   to: "ver" },
        { from: "ver",   to: "fresh", label: "tag match" },
        { from: "ver",   to: "ident", label: "tag mismatch" },
      ],
    },
    // FIG. 2 — identity-substitution attack scenario
    {
      n: 2,
      draw: [
        { op: "text", x: 5, y: 3, w: 90, align: "center", size: 9, bold: true,
          text: "AITB identity-substitution gap closed vs. standard CRTA" },
        { op: "rect", x: 5,  y: 14, w: 40, h: 28, size: 7.5,
          text: "STANDARD CRTA\nBinds: payloadHash + prevTag.\nmmsi and navStatus NOT\nbound into HMAC material.\nAn adversary may substitute\nmmsi/navStatus silently while\nkeeping payloadHash unchanged.\n\u2192 Gap: identity invisible." },
        { op: "rect", x: 55, y: 14, w: 40, h: 28, size: 7.5, bold: true,
          text: "AITB EXTENSION\nBinds: mmsi + navStatus +\npayloadHash + prevTag.\nAny change to mmsi or\nnavStatus changes HMAC\nmaterial \u2192 tag mismatch.\n\u2192 IDENTITY_SUBSTITUTION\n   detected." },
        { op: "arrow", x1: 45, y1: 28, x2: 55, y2: 28 },
        { op: "text", x: 5, y: 52, w: 90, align: "center", size: 8, bold: true,
          text: "AITB.1 (binding soundness): a valid tag with mmsi\u2019, navStatus\u2019 \u2260 mmsi, navStatus" },
        { op: "text", x: 5, y: 61, w: 90, align: "center", size: 8, bold: true,
          text: "implies the adversary found an HMAC collision (preimage resistance)." },
        { op: "text", x: 5, y: 71, w: 90, align: "center", size: 8, bold: true,
          text: "AITB.2 (chain binding): prevTag bound in material \u21D2 replay of a prior frame" },
        { op: "text", x: 5, y: 80, w: 90, align: "center", size: 8, bold: true,
          text: "changes the tag (chain integrity inherited from CRTA #01)." },
        { op: "text", x: 5, y: 93, w: 90, align: "center", size: 7, ital: true,
          text: "AITB.1/2/3: formal/LeapB/AisIdentityTransitionBinding_Properties.thy (Isabelle/HOL, no sorrys)." },
      ],
    },
    // FIG. 3 — four-message worked example
    {
      n: 3,
      draw: [
        { op: "text", x: 5, y: 3, w: 90, align: "center", size: 9, bold: true,
          text: "Worked example: vessel track with identity-transition check" },
        { op: "rect", x: 5,  y: 15, w: 19, h: 20, size: 7,
          text: "msg 1\nmmsi=123\nnav=MOORED\ntag1=T1\n\u2192 FRESH" },
        { op: "rect", x: 28, y: 15, w: 19, h: 20, size: 7,
          text: "msg 2\nmmsi=123\nnav=UNDERWAY\ntag2=T2\n\u2192 FRESH" },
        { op: "rect", x: 51, y: 15, w: 19, h: 20, size: 7,
          text: "msg 3\nmmsi=123\nnav=UNDERWAY\ntag3=T3\n\u2192 FRESH" },
        { op: "rect", x: 74, y: 15, w: 21, h: 20, size: 7, bold: true,
          text: "msg 4\nmmsi=456 (!)\nnav=UNDERWAY\ntag4 mismatch\n\u2192 IDENT_SUBST" },
        { op: "arrow", x1: 24, y1: 25, x2: 28, y2: 25 },
        { op: "arrow", x1: 47, y1: 25, x2: 51, y2: 25 },
        { op: "arrow", x1: 70, y1: 25, x2: 74, y2: 25 },
        { op: "text", x: 5, y: 44, w: 90, align: "center", size: 8, bold: true,
          text: "tag1 = HMAC(k, genesis||123||MOORED||hash1)" },
        { op: "text", x: 5, y: 54, w: 90, align: "center", size: 8, bold: true,
          text: "tag2 = HMAC(k, T1||123||UNDERWAY||hash2)" },
        { op: "text", x: 5, y: 64, w: 90, align: "center", size: 8, bold: true,
          text: "tag4* = HMAC(k, T3||456||UNDERWAY||hash4) \u2260 attested tag4  \u21D2 AITB detects substitution." },
        { op: "text", x: 5, y: 75, w: 90, align: "center", size: 8, bold: true,
          text: "Standard CRTA would miss this: payloadHash unchanged." },
        { op: "text", x: 5, y: 93, w: 90, align: "center", size: 7, ital: true,
          text: "Sibling invention to Rotor CRTA (#37); extends CRTA (#01) for AIS identity dimensions." },
      ],
    },
  ],
};

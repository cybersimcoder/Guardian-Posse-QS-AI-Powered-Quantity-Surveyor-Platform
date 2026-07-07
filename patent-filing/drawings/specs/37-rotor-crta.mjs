/**
 * Drawing spec — Patent 37: Rotor CRTA — geometric orientation state bound in CRTA chain.
 * Figures match applications/37-rotor-crta.md (3 sheets).
 */
export default {
  slug: "37-rotor-crta",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR EXTENDING A CODEWORD ROUND-TRIP ATTESTATION CHAIN TO BIND GEOMETRIC ORIENTATION STATE AS AN EXPLICIT HMAC INPUT IN EACH CHAIN LINK, PREVENTING REPLAY OF ROTATION-INVARIANT CODEC STREAMS",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-37",
  figures: [
    // FIG. 1 — Rotor CRTA chain system
    {
      n: 1,
      nodes: [
        { id: "imu",    x: 18, y: 8,  w: 28, h: 11, shape: "rect", size: 7.5,
          text: "IMU / ATTITUDE\nSENSOR \u2192 q \u2208 \u211d^4" },
        { id: "norm",   x: 18, y: 28, w: 28, h: 11, shape: "rect", size: 7.5,
          text: "NORMALIZE + CANONICAL\nDOUBLE-COVER (first nonzero > 0)" },
        { id: "serial", x: 18, y: 48, w: 28, h: 11, shape: "rect", size: 7.5,
          text: "SERIALIZE\n4 \u00d7 f32le (16 bytes)" },
        { id: "payload", x: 70, y: 8,  w: 34, h: 11, shape: "rect", size: 7.5,
          text: "COMPRESSED PAYLOAD\nbits = sha256(compressedPayload_n)" },
        { id: "prev",   x: 70, y: 28, w: 34, h: 11, shape: "rect", size: 7.5,
          text: "PREV ROTOR TAG\nrotorCrtaTag_{n\u22121}" },
        { id: "hmac",   x: 50, y: 62, w: 74, h: 13, shape: "rect", bold: true, size: 7.5,
          text: "HMAC-SHA256(key, {protocol, prevRotorCrtaTag, codebookId,\ncodebookVersion, bits, sequence, rotorBytes})" },
        { id: "tag",    x: 50, y: 84, w: 42, h: 11, round: true, bold: true, size: 7.5,
          text: "rotorCrtaTag_n\n(\u201crotor-crta-f32le-v1\u201d)" },
      ],
      edges: [
        { from: "imu",     to: "norm" },
        { from: "norm",    to: "serial" },
        { from: "serial",  to: "hmac", label: "rotorBytes" },
        { from: "payload", to: "hmac" },
        { from: "prev",    to: "hmac" },
        { from: "hmac",    to: "tag" },
      ],
    },
    // FIG. 2 — HMAC material comparison: standard CRTA vs Rotor CRTA
    {
      n: 2,
      draw: [
        { op: "text", x: 5, y: 4, w: 90, align: "center", size: 9, bold: true,
          text: "HMAC material: standard CRTA (7 fields) vs Rotor CRTA (8 fields)" },
        // Standard CRTA
        { op: "text", x: 5, y: 12, w: 44, size: 8, bold: true, text: "STANDARD CRTA:" },
        { op: "rect", x: 5, y: 18, w: 40, h: 8, size: 7, text: "protocol" },
        { op: "rect", x: 5, y: 28, w: 40, h: 8, size: 7, text: "prevTag" },
        { op: "rect", x: 5, y: 38, w: 40, h: 8, size: 7, text: "codebookId" },
        { op: "rect", x: 5, y: 48, w: 40, h: 8, size: 7, text: "codebookVersion" },
        { op: "rect", x: 5, y: 58, w: 40, h: 8, size: 7, text: "bits (sha256 payload)" },
        { op: "rect", x: 5, y: 68, w: 40, h: 8, size: 7, text: "sequence" },
        // Rotor CRTA
        { op: "text", x: 55, y: 12, w: 44, size: 8, bold: true, text: "ROTOR CRTA (superset):" },
        { op: "rect", x: 55, y: 18, w: 40, h: 8, size: 7, text: "protocol" },
        { op: "rect", x: 55, y: 28, w: 40, h: 8, size: 7, text: "prevRotorCrtaTag" },
        { op: "rect", x: 55, y: 38, w: 40, h: 8, size: 7, text: "codebookId" },
        { op: "rect", x: 55, y: 48, w: 40, h: 8, size: 7, text: "codebookVersion" },
        { op: "rect", x: 55, y: 58, w: 40, h: 8, size: 7, text: "bits (sha256 payload)" },
        { op: "rect", x: 55, y: 68, w: 40, h: 8, size: 7, text: "sequence" },
        { op: "rect", x: 55, y: 78, w: 40, h: 8, round: true, bold: true, size: 7,
          text: "rotorBytes (4\u00d7f32le) \u2190 NEW" },
        { op: "text", x: 5, y: 90, w: 90, align: "center", size: 7.5, ital: true,
          text: "RotorCRTA.2 proved: every standard CRTA break also breaks Rotor CRTA (superset binding)." },
      ],
    },
    // FIG. 3 — VeriGate gateway verification flow
    {
      n: 3,
      nodes: [
        { id: "recv",   x: 50, y: 8,  w: 54, h: 11, shape: "rect", size: 7.5,
          text: "RECEIVED: payload + normCrtaTag + rotorCrtaTag" },
        { id: "vstd",   x: 22, y: 28, w: 36, h: 11, shape: "rect", size: 7.5,
          text: "VERIFY STANDARD\nCRTA CHAIN" },
        { id: "vrotor", x: 74, y: 28, w: 36, h: 11, shape: "rect", size: 7.5,
          text: "VERIFY ROTOR\nCRTA CHAIN" },
        { id: "both",   x: 50, y: 48, w: 44, h: 11, shape: "diamond", size: 7.5,
          text: "BOTH CHAINS\nINTACT?" },
        { id: "ok",     x: 22, y: 68, w: 30, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "VERIFIED\n(all families OK)" },
        { id: "cav",    x: 74, y: 68, w: 40, h: 11, shape: "rect", size: 7.5,
          text: "CAVEATED\n(chain ID that broke)" },
      ],
      edges: [
        { from: "recv",   to: "vstd" },
        { from: "recv",   to: "vrotor" },
        { from: "vstd",   to: "both" },
        { from: "vrotor", to: "both" },
        { from: "both",   to: "ok",  label: "yes" },
        { from: "both",   to: "cav", label: "no" },
      ],
    },
  ],
};

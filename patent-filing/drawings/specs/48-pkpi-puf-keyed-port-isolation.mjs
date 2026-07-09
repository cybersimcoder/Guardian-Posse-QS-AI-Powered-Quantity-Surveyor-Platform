/**
 * Drawing spec — GP-NP-48: PUF-Keyed Port Isolation (PKPI, PCM-XXVI).
 * 2 sheets. Reference numerals:
 *   FIG. 1 — 100-series (system overview)
 *   FIG. 2 — 200-series (isolation property + forgery scenario)
 * 37 CFR 1.84: black-and-white line art, Letter portrait (612×792 pt), ≥1/8" text.
 */
export default {
  slug: "48-pkpi-puf-keyed-port-isolation",
  shortTitle: "PKPI — PUF-Keyed Port Isolation (PCM-XXVI)  ·  GP-NP-48",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR DOMAIN-SEPARATED PER-PORT CRYPTOGRAPHIC KEY DERIVATION FROM A SINGLE PHYSICAL UNCLONABLE FUNCTION ROOT KEY",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-48",
  figures: [
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 1 — System 100: PUF key manager 110, derivation A 120,
    //           derivation B 130 (inventive sub-key pair), port tag A 140,
    //           port tag B 150, isolation verifier 160, verdicts 170/180.
    //           (Sheet 1 of 2)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 1,
      caption: "FIG. 1 — System overview: domain-separated derivations 120/130 ensure port-A tag 140 never verifies under port-B sub-key 130",
      nodes: [
        { id: "puf",  x: 50, y: 7,  w: 50, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "PUF KEY MANAGER 110 (PCM-IV)\nrootKey (single root secret)" },
        { id: "derA", x: 24, y: 28, w: 44, h: 11, shape: "rect", bold: true, primary: true, size: 7.5,
          text: "SUB-KEY DERIVATION A 120\nHMAC(rootKey, \"port-A\" \u2016 domain)" },
        { id: "derB", x: 76, y: 28, w: 44, h: 11, shape: "rect", bold: true, primary: true, size: 7.5,
          text: "SUB-KEY DERIVATION B 130\nHMAC(rootKey, \"port-B\" \u2016 domain)" },
        { id: "tagA", x: 24, y: 50, w: 44, h: 11, shape: "rect", size: 7.5,
          text: "PORT A TAG 140\nHMAC(keyA, payload)" },
        { id: "tagB", x: 76, y: 50, w: 44, h: 11, shape: "rect", size: 7.5,
          text: "PORT B TAG 150\nHMAC(keyB, payload)" },
        { id: "ver",  x: 50, y: 72, w: 54, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "PORT ISOLATION VERIFIER 160\nrecompute with claimed port\u2019s sub-key" },
        { id: "ok",   x: 24, y: 92, w: 28, h: 9,  shape: "rect", bold: true, size: 7.5,
          text: "VERIFIED 170\n(correct port)" },
        { id: "rej",  x: 76, y: 92, w: 30, h: 9,  shape: "rect", size: 7.5,
          text: "REJECTED 180\n(cross-port forgery)" },
      ],
      edges: [
        { from: "puf",  to: "derA", label: "rootKey" },
        { from: "puf",  to: "derB", label: "rootKey" },
        { from: "derA", to: "tagA", label: "keyA" },
        { from: "derB", to: "tagB", label: "keyB" },
        { from: "tagA", to: "ver",  label: "tag + port A" },
        { from: "tagB", to: "ver",  label: "tag + port B" },
        { from: "ver",  to: "ok",   label: "match" },
        { from: "ver",  to: "rej",  label: "mismatch" },
      ],
    },
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 2 — Isolation scenario 200 and formal properties PKPI.1/2.
    //           (Sheet 2 of 2)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 2,
      caption: "FIG. 2 — Isolation property: legitimate 210 verified; cross-port forgery attempt 220 rejected; PKPI.1/2 proved",
      draw: [
        { op: "text", x: 5, y: 3, w: 90, align: "center", size: 9, bold: true,
          text: "ISOLATION SCENARIO 200 — cross-port forgery detection" },
        { op: "rect", x: 6,  y: 16, w: 40, h: 24, size: 7.5, bold: true,
          text: "210: LEGITIMATE\nPort A sender holds keyA.\nTag = HMAC(keyA, payload).\nVerifier checks Port A:\nHMAC(keyA, p) = tag.\n\u2192 VERIFIED." },
        { op: "rect", x: 54, y: 16, w: 40, h: 24, size: 7.5,
          text: "220: FORGERY ATTEMPT\nAdversary holds keyA,\nclaims Port B.\nVerifier checks Port B:\nHMAC(keyB, p) \u2260 tag.\n\u2192 REJECTED." },
        { op: "text", x: 5, y: 49, w: 90, align: "center", size: 8, bold: true,
          text: "PKPI.1 (port isolation): tagA = HMAC(keyA, p) \u21D2" },
        { op: "text", x: 5, y: 58, w: 90, align: "center", size: 8, bold: true,
          text: "HMAC(keyB, p) \u2260 tagA (HMAC preimage resistance; keyA \u2260 keyB by construction)." },
        { op: "text", x: 5, y: 69, w: 90, align: "center", size: 8, bold: true,
          text: "PKPI.2 (key distinctness): HMAC(rootKey, \"port-A\" \u2016 D) \u2260 HMAC(rootKey, \"port-B\" \u2016 D)" },
        { op: "text", x: 5, y: 78, w: 90, align: "center", size: 8, bold: true,
          text: "for all domain strings D (domain prefix \"port-A\" vs. \"port-B\" guarantees distinctness)." },
        { op: "text", x: 5, y: 93, w: 90, align: "center", size: 7, ital: true,
          text: "PKPI.1/2: formal/LeapB/PufKeyedPortIsolation_Properties.thy (Isabelle/HOL, no sorrys)." },
      ],
    },
  ],
};

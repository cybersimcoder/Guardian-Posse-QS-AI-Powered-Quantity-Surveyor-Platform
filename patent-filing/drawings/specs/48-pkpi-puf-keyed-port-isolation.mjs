/**
 * Drawing spec — Patent 48: PUF-Keyed Port Isolation (PKPI, PCM-XXVI).
 * Figures match applications/48-pkpi-puf-keyed-port-isolation.md (2 sheets).
 */
export default {
  slug: "48-pkpi-puf-keyed-port-isolation",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR DOMAIN-SEPARATED PER-PORT CRYPTOGRAPHIC KEY DERIVATION FROM A SINGLE PHYSICAL UNCLONABLE FUNCTION ROOT KEY",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-48",
  figures: [
    // FIG. 1 — PKPI system block diagram
    {
      n: 1,
      nodes: [
        { id: "puf",   x: 50, y: 7,  w: 48, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "PUF KEY MANAGER (PCM-IV)\nrootKey (single secret)" },
        { id: "derA",  x: 26, y: 28, w: 44, h: 11, shape: "rect", size: 7.5,
          text: "SUB-KEY DERIVATION A\nHMAC(rootKey, \"port-A\"||domain)" },
        { id: "derB",  x: 74, y: 28, w: 44, h: 11, shape: "rect", size: 7.5,
          text: "SUB-KEY DERIVATION B\nHMAC(rootKey, \"port-B\"||domain)" },
        { id: "tagA",  x: 26, y: 50, w: 44, h: 11, shape: "rect", size: 7.5,
          text: "PORT A TAG\nHMAC(keyA, payload)" },
        { id: "tagB",  x: 74, y: 50, w: 44, h: 11, shape: "rect", size: 7.5,
          text: "PORT B TAG\nHMAC(keyB, payload)" },
        { id: "ver",   x: 50, y: 72, w: 52, h: 11, shape: "rect", bold: true, size: 7.5,
          text: "PORT ISOLATION VERIFIER\nrecompute with claimed port\u2019s sub-key" },
        { id: "ok",    x: 26, y: 92, w: 26, h: 9, shape: "rect", bold: true, size: 7.5,
          text: "VERIFIED\n(correct port)" },
        { id: "rej",   x: 74, y: 92, w: 28, h: 9, shape: "rect", size: 7.5,
          text: "REJECTED\n(cross-port forgery)" },
      ],
      edges: [
        { from: "puf",  to: "derA" },
        { from: "puf",  to: "derB" },
        { from: "derA", to: "tagA" },
        { from: "derB", to: "tagB" },
        { from: "tagA", to: "ver" },
        { from: "tagB", to: "ver" },
        { from: "ver",  to: "ok",  label: "match" },
        { from: "ver",  to: "rej", label: "mismatch" },
      ],
    },
    // FIG. 2 — isolation property + cross-port forgery scenario
    {
      n: 2,
      draw: [
        { op: "text", x: 5, y: 3, w: 90, align: "center", size: 9, bold: true,
          text: "PKPI isolation property and cross-port forgery scenario" },
        { op: "rect", x: 6,  y: 16, w: 38, h: 22, size: 7.5, bold: true,
          text: "LEGITIMATE\nPort A sender holds keyA.\nTag = HMAC(keyA, payload).\nVerifier checks Port A:\n\u2192 VERIFIED." },
        { op: "rect", x: 56, y: 16, w: 38, h: 22, size: 7.5,
          text: "FORGERY ATTEMPT\nAdversary holds keyA,\nclaims Port B.\nVerifier checks Port B:\nHMAC(keyB, payload) \u2260 tag.\n\u2192 REJECTED." },
        { op: "text", x: 5, y: 48, w: 90, align: "center", size: 8, bold: true,
          text: "PKPI.1 (port isolation): tagA = HMAC(keyA, p) \u21D2" },
        { op: "text", x: 5, y: 57, w: 90, align: "center", size: 8, bold: true,
          text: "HMAC(keyB, p) \u2260 tagA (under HMAC preimage resistance; keyA \u2260 keyB by construction)." },
        { op: "text", x: 5, y: 68, w: 90, align: "center", size: 8, bold: true,
          text: "PKPI.2 (key distinctness): HMAC(rootKey, \"port-A\"||D) \u2260 HMAC(rootKey, \"port-B\"||D)" },
        { op: "text", x: 5, y: 77, w: 90, align: "center", size: 8, bold: true,
          text: "for all domain strings D (domain-separated HMAC material guarantees distinctness)." },
        { op: "text", x: 5, y: 90, w: 90, align: "center", size: 7, ital: true,
          text: "PKPI.1/2: formal/LeapB/PufKeyedPortIsolation_Properties.thy (Isabelle/HOL, no sorrys)." },
      ],
    },
  ],
};

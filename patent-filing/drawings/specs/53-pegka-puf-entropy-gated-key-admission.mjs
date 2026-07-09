/**
 * Drawing spec — GP-NP-53: PUF Entropy-Gated Key Admission (PEGKA, PCM-XXX).
 * 2 sheets. Reference numerals:
 *   FIG. 1 — 100-series (system overview)
 *   FIG. 2 — 200-series (PEGKA.1 floor soundness, PEGKA.2 re-check identity)
 * 37 CFR 1.84: black-and-white line art, Letter portrait (612×792 pt), ≥1/8" text.
 */
export default {
  slug: "53-pegka-puf-entropy-gated-key-admission",
  shortTitle: "PEGKA — PUF Entropy-Gated Key Admission (PCM-XXX)  ·  GP-NP-53",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR ENTROPY-FLOOR GATING OF PHYSICAL UNCLONABLE FUNCTION DERIVED KEY MATERIAL PRIOR TO CRYPTOGRAPHIC USE",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-53",
  figures: [
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 1 — System 100: PUF key manager 110, PEGKA entropy gate 120
    //           (inventive), admit path 130, reject path 140,
    //           floor re-check 150. (Sheet 1 of 2)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 1,
      caption: "FIG. 1 — System overview: PEGKA gate 120 asserts callerFloor against minEntropy before releasing derived key 130",
      nodes: [
        { id: "puf",     x: 50, y: 7,  w: 54, h: 11, shape: "rect", size: 7.5,
          text: "PUF KEY MANAGER 110 (PCM-IV)\nderives key; computes minEntropy" },
        { id: "gate",    x: 50, y: 28, w: 54, h: 13, shape: "rect", bold: true, primary: true, size: 7.5,
          text: "PEGKA ENTROPY GATE 120\nminEntropy \u2265 callerFloor ?" },
        { id: "admit",   x: 22, y: 52, w: 36, h: 10, shape: "rect", bold: true, size: 7.5,
          text: "ADMIT 130\nkey emitted as\nHMAC material" },
        { id: "rej",     x: 78, y: 52, w: 36, h: 10, shape: "rect", size: 7.5,
          text: "REJECT 140\nkey not emitted;\ncaller notified" },
        { id: "recheck", x: 50, y: 73, w: 54, h: 11, shape: "rect", size: 7.5,
          text: "FLOOR RE-CHECK 150\ncached minEntropy — no re-derivation\nreturns new verdict under new floor" },
      ],
      edges: [
        { from: "puf",     to: "gate",    label: "key + minEntropy" },
        { from: "gate",    to: "admit",   label: "\u2265 floor" },
        { from: "gate",    to: "rej",     label: "< floor" },
        { from: "admit",   to: "recheck", label: "re-check" },
        { from: "rej",     to: "recheck", label: "re-check" },
        { from: "recheck", to: "gate",    label: "re-gate" },
      ],
    },
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 2 — Formal properties 200: PEGKA.1 (floor soundness),
    //           PEGKA.2 (re-check identity), design rationale. (Sheet 2 of 2)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 2,
      caption: "FIG. 2 — PEGKA.1 floor soundness and PEGKA.2 re-check identity; closes the PCM-IV minEntropy gap",
      draw: [
        { op: "text", x: 5, y: 3, w: 90, align: "center", size: 9, bold: true,
          text: "FORMAL PROPERTIES 200 — floor soundness and re-check identity" },
        { op: "rect", x: 6, y: 14, w: 40, h: 28, size: 7.5, bold: true,
          text: "210: PEGKA.1\n(floor soundness)\nPUFKeyManager 110 derives key k\nand computes minEntropy(k).\nIf minEntropy(k) < callerFloor\n  \u21D2 REJECT 140.\nKey k never exposed to caller\non REJECT; only verdict emitted." },
        { op: "rect", x: 54, y: 14, w: 40, h: 28, size: 7.5, bold: true,
          text: "220: PEGKA.2\n(re-check identity)\nRe-check 150 uses cached\nminEntropy from the same\nderivation call.\nNo second PUFKeyManager call.\nDeterministic: same key, same\nentropy, same verdict." },
        { op: "text", x: 5, y: 51, w: 90, align: "center", size: 8, bold: true,
          text: "Design note: PUFKeyManager 110\u2019s `minEntropy` field is computed-but-never-read" },
        { op: "text", x: 5, y: 61, w: 90, align: "center", size: 8, bold: true,
          text: "in the base PCM-IV implementation. PEGKA closes that gap by actively" },
        { op: "text", x: 5, y: 70, w: 90, align: "center", size: 8, bold: true,
          text: "asserting callerFloor before releasing the derived key." },
        { op: "text", x: 5, y: 80, w: 90, align: "center", size: 8, bold: true,
          text: "callerFloor is a parameter, not a hard constant: domain-adaptable without" },
        { op: "text", x: 5, y: 89, w: 90, align: "center", size: 8, bold: true,
          text: "modifying PUFKeyManager 110 (PCM-IV)." },
        { op: "text", x: 5, y: 99, w: 90, align: "center", size: 7, ital: true,
          text: "PEGKA.1/2: formal/LeapB/PufEntropyGatedKeyAdmission_Properties.thy (Isabelle/HOL, no sorrys)." },
      ],
    },
  ],
};

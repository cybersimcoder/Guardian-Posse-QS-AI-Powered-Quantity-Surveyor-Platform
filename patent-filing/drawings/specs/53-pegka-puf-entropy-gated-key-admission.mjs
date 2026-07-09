/**
 * Drawing spec — Patent 53: PUF Entropy-Gated Key Admission (PEGKA, PCM-XXX).
 * Figures match applications/53-pegka-puf-entropy-gated-key-admission.md (2 sheets).
 */
export default {
  slug: "53-pegka-puf-entropy-gated-key-admission",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR ENTROPY-FLOOR GATING OF PHYSICAL UNCLONABLE FUNCTION DERIVED KEY MATERIAL PRIOR TO CRYPTOGRAPHIC USE",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-53",
  figures: [
    // FIG. 1 — PEGKA system block diagram
    {
      n: 1,
      nodes: [
        { id: "puf",   x: 50, y: 7,  w: 52, h: 11, shape: "rect", size: 7.5,
          text: "PUF KEY MANAGER (PCM-IV)\nderives key; computes minEntropy" },
        { id: "gate",  x: 50, y: 30, w: 52, h: 12, shape: "rect", bold: true, size: 7.5,
          text: "PEGKA ENTROPY GATE\nminEntropy \u2265 callerFloor ?" },
        { id: "admit", x: 24, y: 53, w: 34, h: 10, shape: "rect", bold: true, size: 7.5,
          text: "ADMIT\nkey usable as\nHMAC material" },
        { id: "rej",   x: 76, y: 53, w: 34, h: 10, shape: "rect", size: 7.5,
          text: "REJECT\nkey not emitted;\ncaller notified" },
        { id: "recheck", x: 50, y: 73, w: 52, h: 11, shape: "rect", size: 7.5,
          text: "FLOOR RE-CHECK\nwithout re-derivation;\nuses already-computed minEntropy" },
      ],
      edges: [
        { from: "puf",   to: "gate" },
        { from: "gate",  to: "admit",   label: "\u2265 floor" },
        { from: "gate",  to: "rej",     label: "< floor" },
        { from: "admit", to: "recheck", label: "re-check" },
        { from: "rej",   to: "recheck", label: "re-check" },
        { from: "recheck", to: "gate",  label: "re-gate" },
      ],
    },
    // FIG. 2 — floor re-check without re-derivation property
    {
      n: 2,
      draw: [
        { op: "text", x: 5, y: 3, w: 90, align: "center", size: 9, bold: true,
          text: "PEGKA entropy gate and re-check without re-derivation" },
        { op: "rect", x: 5, y: 14, w: 40, h: 28, size: 7.5, bold: true,
          text: "PEGKA.1 (floor soundness)\nPUFKeyManager derives key k\nand computes minEntropy(k).\nPEGKA gates: if minEntropy(k)\n  < callerFloor \u21D2 REJECT.\nKey k is NEVER exposed to\nthe caller on REJECT; only\nthe admission verdict is." },
        { op: "rect", x: 54, y: 14, w: 40, h: 28, size: 7.5, bold: true,
          text: "PEGKA.2 (re-check identity)\nRe-check uses cached\nminEntropy from the same\nderivation call.\nNo second call to\nPUFKeyManager.\nDeterministic: same key\nalways yields same entropy\nand same verdict." },
        { op: "text", x: 5, y: 52, w: 90, align: "center", size: 8, bold: true,
          text: "Design note: PUFKeyManager\u2019s `minEntropy` field is computed-but-never-read" },
        { op: "text", x: 5, y: 61, w: 90, align: "center", size: 8, bold: true,
          text: "in the base PCM-IV implementation. PEGKA closes that gap by actively" },
        { op: "text", x: 5, y: 70, w: 90, align: "center", size: 8, bold: true,
          text: "asserting a caller-supplied floor before releasing the derived key." },
        { op: "text", x: 5, y: 80, w: 90, align: "center", size: 8, bold: true,
          text: "callerFloor is a parameter, not a hard constant, so the gate is" },
        { op: "text", x: 5, y: 89, w: 90, align: "center", size: 8, bold: true,
          text: "domain-adaptable without modifying PUFKeyManager (PCM-IV)." },
        { op: "text", x: 5, y: 98, w: 90, align: "center", size: 7, ital: true,
          text: "PEGKA.1/2: formal/LeapB/PufEntropyGatedKeyAdmission_Properties.thy (Isabelle/HOL, no sorrys)." },
      ],
    },
  ],
};

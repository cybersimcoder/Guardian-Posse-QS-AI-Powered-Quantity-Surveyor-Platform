/**
 * Drawing spec — GP-NP-55: PCM Compliance Evidence Binding (PCEB, PCM-XXXII).
 * 3 sheets. Reference numerals:
 *   FIG. 1 — 100-series (system overview)
 *   FIG. 2 — 200-series (three-verdict classification flow)
 *   FIG. 3 — 300-series (catalog-to-claim gap closed + PCEB.1/2)
 * 37 CFR 1.84: black-and-white line art, Letter portrait (612×792 pt), ≥1/8" text.
 */
export default {
  slug: "55-pceb-pcm-compliance-evidence-binding",
  shortTitle: "PCEB — PCM Compliance Evidence Binding (PCM-XXXII)  ·  GP-NP-55",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR CLASSIFYING AND CRYPTOGRAPHICALLY CHAINING COMPLIANCE EVIDENCE CLAIMS AGAINST AN AUTHORITATIVE CATALOG OF PATTERN CONSTRUCTION MODULE EVIDENCE ARTIFACTS",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-55",
  figures: [
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 1 — System 100: compliance evidence claim 110, authorized catalog 120,
    //           PCEB classifier 130 (inventive), verdicts: valid 140,
    //           missing-evidence 150, unauthorized 160, HMAC receipt 170.
    //           (Sheet 1 of 3)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 1,
      caption: "FIG. 1 — System overview: PCEB classifier 130 gates claim 110 against catalog 120; HMAC receipt 170 emitted only on VALID 140",
      nodes: [
        { id: "claim",  x: 50, y: 7,  w: 56, h: 12, shape: "rect", size: 7.5,
          text: "COMPLIANCE EVIDENCE CLAIM 110\n{standard, controlId, relevance,\n evidenceArtifactHash (optional)}" },
        { id: "cat",    x: 50, y: 29, w: 56, h: 11, shape: "cylinder", size: 7.5,
          text: "AUTHORIZED CATALOG 120 (complianceMap.ts)\n(standard, controlId) \u2192 authorized artifact set" },
        { id: "class",  x: 50, y: 50, w: 56, h: 13, shape: "rect", bold: true, primary: true, size: 7.5,
          text: "PCEB CLASSIFIER 130\n(standard, controlId) \u2208 catalog ?\nevidenceArtifactHash \u2208 authorized set ?" },
        { id: "valid",  x: 18, y: 74, w: 28, h: 10, shape: "rect", bold: true, size: 7.5,
          text: "VALID 140\nclaim admitted" },
        { id: "miss",   x: 50, y: 74, w: 30, h: 10, shape: "rect", size: 7.5,
          text: "MISSING_EVIDENCE 150\nhash absent/unauthorized" },
        { id: "unauth", x: 83, y: 74, w: 30, h: 10, shape: "rect", size: 7.5,
          text: "UNAUTHORIZED 160\ncontrolId not in catalog" },
        { id: "rcpt",   x: 18, y: 92, w: 28, h: 7,  shape: "rect", bold: true, size: 7,
          text: "HMAC RECEIPT 170\nchained tag emitted" },
      ],
      edges: [
        { from: "claim",  to: "cat",   label: "controlId" },
        { from: "claim",  to: "class", label: "claim fields" },
        { from: "cat",    to: "class", label: "authorized set" },
        { from: "class",  to: "valid",  label: "both ok" },
        { from: "class",  to: "miss",   label: "hash absent" },
        { from: "class",  to: "unauth", label: "no catalog match" },
        { from: "valid",  to: "rcpt",   label: "HMAC chain" },
      ],
    },
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 2 — Three-verdict classification flow 200. (Sheet 2 of 3)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 2,
      caption: "FIG. 2 — Classification flow: catalog check 200, hash check 210; verdicts UNAUTHORIZED 220, MISSING_EVIDENCE 230, VALID 240",
      nodes: [
        { id: "catck",  x: 50, y: 8,  w: 54, h: 11, shape: "diamond", bold: true, size: 7.5,
          text: "200: (standard, controlId)\n\u2208 catalog?" },
        { id: "unauth", x: 86, y: 8,  w: 26, h: 10, shape: "rect", size: 7.5,
          text: "220:\nUNAUTHORIZED" },
        { id: "hashck", x: 50, y: 32, w: 54, h: 11, shape: "diamond", bold: true, size: 7.5,
          text: "210: evidenceArtifactHash\nprovided and \u2208 authorized set?" },
        { id: "miss",   x: 86, y: 32, w: 26, h: 10, shape: "rect", size: 7.5,
          text: "230:\nMISSING_EVIDENCE" },
        { id: "valid",  x: 20, y: 55, w: 28, h: 10, shape: "rect", bold: true, size: 7.5,
          text: "240: VALID\n(all gates pass)" },
        { id: "chain",  x: 20, y: 74, w: 28, h: 10, shape: "rect", size: 7.5,
          text: "250: CHAIN TAG\nHMAC(prevTag, claim)" },
      ],
      edges: [
        { from: "catck",  to: "unauth", label: "no" },
        { from: "catck",  to: "hashck", label: "yes" },
        { from: "hashck", to: "miss",   label: "no/unauthorized" },
        { from: "hashck", to: "valid",  label: "yes" },
        { from: "valid",  to: "chain",  label: "emit receipt" },
      ],
    },
    // ─────────────────────────────────────────────────────────────────────
    // FIG. 3 — Gap diagram 300 and formal properties PCEB.1/2. (Sheet 3 of 3)
    // ─────────────────────────────────────────────────────────────────────
    {
      n: 3,
      caption: "FIG. 3 — Gap diagram: catalog 310 alone allows unauthorized claims; PCEB 320 closes gap at claim time with HMAC chaining",
      draw: [
        { op: "text", x: 5, y: 3, w: 90, align: "center", size: 9, bold: true,
          text: "GAP DIAGRAM 300 — catalog-to-claim evidence enforcement" },
        { op: "rect", x: 5,  y: 14, w: 40, h: 26, size: 7.5,
          text: "310: WITHOUT PCEB\ncomplianceMap.ts lists which\nartifacts are authorized per\n(standard, controlId).\nA claim may cite any artifact\nwithout enforcement at claim time.\nGap: authorization not enforced\nat the moment of claim." },
        { op: "rect", x: 54, y: 14, w: 40, h: 26, size: 7.5, bold: true,
          text: "320: WITH PCEB\nEvery evidence claim is\nclassified against the live\ncatalog 120 at claim time.\nHash not in authorized set\n  \u21D2 MISSING_EVIDENCE 150.\nEvery VALID claim receives\nan HMAC-chained receipt 170." },
        { op: "arrow", x1: 45, y1: 27, x2: 54, y2: 27 },
        { op: "text", x: 5, y: 49, w: 90, align: "center", size: 8, bold: true,
          text: "PCEB.1 (classification soundness): if (standard, controlId) \u2209 catalog" },
        { op: "text", x: 5, y: 58, w: 90, align: "center", size: 8, bold: true,
          text: "or evidenceArtifactHash \u2209 authorized set \u21D2 verdict \u2260 VALID." },
        { op: "text", x: 5, y: 69, w: 90, align: "center", size: 8, bold: true,
          text: "PCEB.2 (chain integrity): a VALID receipt\u2019s tag = HMAC(prevTag, claim);" },
        { op: "text", x: 5, y: 78, w: 90, align: "center", size: 8, bold: true,
          text: "any change to claim fields changes the tag (HMAC preimage resistance)." },
        { op: "text", x: 5, y: 89, w: 90, align: "center", size: 7,
          text: "Receipt 170 is emitted ONLY on VALID 140; the other two verdicts produce no chain extension." },
        { op: "text", x: 5, y: 97, w: 90, align: "center", size: 7, ital: true,
          text: "PCEB.1/2: formal/LeapB/PcmComplianceEvidenceBinding_Properties.thy (Isabelle/HOL, no sorrys)." },
      ],
    },
  ],
};

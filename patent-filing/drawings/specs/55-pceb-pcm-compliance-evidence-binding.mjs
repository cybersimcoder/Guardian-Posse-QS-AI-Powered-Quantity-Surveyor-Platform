/**
 * Drawing spec — Patent 55: PCM Compliance Evidence Binding (PCEB, PCM-XXXII).
 * Figures match applications/55-pceb-pcm-compliance-evidence-binding.md (3 sheets).
 */
export default {
  slug: "55-pceb-pcm-compliance-evidence-binding",
  title:
    "COMPUTER-IMPLEMENTED SYSTEM AND METHOD FOR CLASSIFYING AND CRYPTOGRAPHICALLY CHAINING COMPLIANCE EVIDENCE CLAIMS AGAINST AN AUTHORITATIVE CATALOG OF PATTERN CONSTRUCTION MODULE EVIDENCE ARTIFACTS",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-55",
  figures: [
    // FIG. 1 — PCEB system block diagram
    {
      n: 1,
      nodes: [
        { id: "claim", x: 50, y: 7,  w: 54, h: 12, shape: "rect", size: 7.5,
          text: "COMPLIANCE EVIDENCE CLAIM\n{standard, controlId, relevance,\n evidenceArtifactHash (optional)}" },
        { id: "cat",   x: 50, y: 29, w: 54, h: 11, shape: "cylinder", size: 7.5,
          text: "AUTHORIZED CATALOG\ncomplianceMap.ts: (standard, controlId)\n\u2192 authorized artifact set" },
        { id: "class", x: 50, y: 50, w: 54, h: 13, shape: "rect", bold: true, size: 7.5,
          text: "PCEB CLASSIFIER\n(standard, controlId) \u2208 catalog ?\nevidenceArtifactHash \u2208 authorized set ?" },
        { id: "valid", x: 20, y: 74, w: 26, h: 10, shape: "rect", bold: true, size: 7.5,
          text: "VALID\nclaim admitted" },
        { id: "miss",  x: 50, y: 74, w: 28, h: 10, shape: "rect", size: 7.5,
          text: "MISSING_EVIDENCE\nhash absent" },
        { id: "unauth",x: 80, y: 74, w: 32, h: 10, shape: "rect", size: 7.5,
          text: "UNAUTHORIZED\ncontrolId not\nin catalog" },
        { id: "rcpt",  x: 20, y: 92, w: 26, h: 7,  shape: "rect", bold: true, size: 7,
          text: "HMAC RECEIPT\nchained tag emitted" },
      ],
      edges: [
        { from: "claim",  to: "cat" },
        { from: "claim",  to: "class" },
        { from: "cat",    to: "class" },
        { from: "class",  to: "valid",  label: "both ok" },
        { from: "class",  to: "miss",   label: "hash absent" },
        { from: "class",  to: "unauth", label: "no catalog match" },
        { from: "valid",  to: "rcpt" },
      ],
    },
    // FIG. 2 — three-verdict classification decision flow
    {
      n: 2,
      nodes: [
        { id: "catck",  x: 50, y: 8,  w: 54, h: 11, shape: "diamond", size: 7.5,
          text: "(standard, controlId)\n\u2208 catalog?" },
        { id: "unauth", x: 84, y: 8,  w: 30, h: 10, shape: "rect", size: 7.5,
          text: "UNAUTHORIZED_\nEVIDENCE" },
        { id: "hashck", x: 50, y: 32, w: 54, h: 11, shape: "diamond", size: 7.5,
          text: "evidenceArtifact\nHash provided and\n\u2208 authorized set?" },
        { id: "miss",   x: 84, y: 32, w: 28, h: 10, shape: "rect", size: 7.5,
          text: "MISSING_\nEVIDENCE" },
        { id: "valid",  x: 22, y: 55, w: 28, h: 10, shape: "rect", bold: true, size: 7.5,
          text: "VALID\n(all gates pass)" },
        { id: "chain",  x: 22, y: 74, w: 28, h: 10, shape: "rect", size: 7.5,
          text: "CHAIN TAG\nHMAC(prevTag, claim)" },
      ],
      edges: [
        { from: "catck",  to: "unauth", label: "no" },
        { from: "catck",  to: "hashck", label: "yes" },
        { from: "hashck", to: "miss",   label: "no/unauthorized" },
        { from: "hashck", to: "valid",  label: "yes" },
        { from: "valid",  to: "chain" },
      ],
    },
    // FIG. 3 — catalog-to-claim gap illustration + PCEB.1/2
    {
      n: 3,
      draw: [
        { op: "text", x: 5, y: 3, w: 90, align: "center", size: 9, bold: true,
          text: "PCEB: closing the catalog-to-claim evidence gap" },
        { op: "rect", x: 5,  y: 14, w: 40, h: 24, size: 7.5,
          text: "WITHOUT PCEB\ncomplianceMap.ts lists\nwhich artifacts are\nauthorized for each\n(standard, controlId).\nBut a claim can cite\nan unrelated artifact\nwithout rejection.\nGap: authorization\nnot enforced at claim." },
        { op: "rect", x: 54, y: 14, w: 40, h: 24, size: 7.5, bold: true,
          text: "WITH PCEB\nEvery evidence claim\nis classified against\nthe live catalog.\nAny hash not in the\nauthorized artifact set\n\u21D2 MISSING_EVIDENCE.\nEvery VALID claim\ngets an HMAC-chained\nreceipt." },
        { op: "arrow", x1: 45, y1: 26, x2: 54, y2: 26 },
        { op: "text", x: 5, y: 48, w: 90, align: "center", size: 8, bold: true,
          text: "PCEB.1 (classification soundness): if (standard, controlId) \u2209 catalog" },
        { op: "text", x: 5, y: 57, w: 90, align: "center", size: 8, bold: true,
          text: "or evidenceArtifactHash \u2209 authorized set \u21D2 verdict \u2260 VALID." },
        { op: "text", x: 5, y: 67, w: 90, align: "center", size: 8, bold: true,
          text: "PCEB.2 (chain integrity): a VALID receipt\u2019s tag is HMAC(prevTag, claim);" },
        { op: "text", x: 5, y: 76, w: 90, align: "center", size: 8, bold: true,
          text: "any change to the claim fields changes the tag (HMAC preimage resistance)." },
        { op: "text", x: 5, y: 93, w: 90, align: "center", size: 7, ital: true,
          text: "PCEB.1/2: formal/LeapB/PcmComplianceEvidenceBinding_Properties.thy (Isabelle/HOL, no sorrys)." },
      ],
    },
  ],
};

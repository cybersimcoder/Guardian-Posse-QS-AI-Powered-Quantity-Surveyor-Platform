/**
 * Drawing spec — Patent 27: Input-Bound, Protocol-Versioned Cryptographic Receipts for AI-Assisted
 * Records, with proof-preserving fallback and entry-time compliance routing.
 * Figures match applications/27-verifiable-input-bound-receipts.md (4 sheets).
 * Coordinates normalized 0..100. See drawings/README.md.
 * Honesty: receipt proves integrity + binding (output↔model/source↔inputs↔protocol), NOT semantic
 * correctness; receipts are UNKEYED SHA-256 → assume a trusted store (tamper-evident, not
 * tamper-proof); the fallback is a LOCAL computation that does NOT reproduce/prove the remote
 * output; S144 is a protocol-version token; no trade-secret constants.
 */
export default {
  slug: "27-verifiable-input-bound-receipts",
  title:
    "COMPUTER-IMPLEMENTED METHOD AND SYSTEM FOR GENERATING INPUT-BOUND, PROTOCOL-VERSIONED CRYPTOGRAPHIC RECEIPTS THAT PROVE THE PROVENANCE OF AI-ASSISTED OUTPUTS IN A RECORD-MANAGEMENT SYSTEM, WITH A DETERMINISTIC FALLBACK THAT PRESERVES THE RECEIPT CHAIN AND ENTRY-TIME COMPLIANCE-DRIVEN RECORD ROUTING",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-27",
  figures: [
    // FIG. 1 — system overview: receipt layer + recompute-to-verify / recompute-to-trust
    {
      n: 1,
      nodes: [
        { id: "inputs", x: 24, y: 8, w: 30, h: 9, shape: "rect", size: 8.5, text: "INPUTS" },
        { id: "model", x: 72, y: 8, w: 44, h: 11, shape: "rect", size: 8,
          text: "MODEL / AGENT\n(remote relay or local)" },
        { id: "wrap", x: 50, y: 27, w: 76, h: 12, shape: "rect", size: 8,
          text: "UNIFORM RECEIPT LAYER\n(discovery · scoring · agent · M2M)" },
        { id: "env", x: 50, y: 47, w: 70, h: 13, shape: "rect", bold: true, size: 8,
          text: "PORTABLE ENVELOPE\n{output, source, model, inputDigest, protocol S144}" },
        { id: "store", x: 26, y: 67, w: 30, h: 9, shape: "rect", size: 8.5, text: "DURABLE STORE" },
        { id: "ingest", x: 74, y: 67, w: 44, h: 12, shape: "rect", size: 8,
          text: "INBOUND M2M EVENT\n(self-declared hash)" },
        { id: "cmp", x: 50, y: 88, w: 60, h: 11, shape: "diamond", bold: true, size: 8,
          text: "RECOMPUTE == STORED / DECLARED?" },
      ],
      edges: [
        { from: "inputs", to: "wrap" },
        { from: "model", to: "wrap" },
        { from: "wrap", to: "env" },
        { from: "env", to: "store" },
        { from: "store", to: "cmp", label: "recompute-to-verify" },
        { from: "ingest", to: "cmp", label: "recompute-to-trust" },
      ],
    },
    // FIG. 2 — input-bound receipt envelope construction + verification (suggested publication fig)
    {
      n: 2,
      draw: [
        { op: "text", x: 5, y: 4, w: 90, align: "center", size: 9, bold: true,
          text: "Input-bound envelope: bind output + model/source + input digest + protocol" },
        { op: "rect", x: 6, y: 14, w: 40, h: 13, size: 8, text: "OUTPUT\n{source, model, data}" },
        { op: "arrow", x1: 26, y1: 27, x2: 26, y2: 33 },
        { op: "rect", x: 6, y: 33, w: 40, h: 11, size: 7.5,
          text: "canonicalize\n(sort keys · undefined\u2192null)" },
        { op: "arrow", x1: 26, y1: 44, x2: 26, y2: 50 },
        { op: "rect", x: 6, y: 50, w: 40, h: 13, size: 7.5,
          text: "S144 protocol-bound\nSHA-256 \u2192 OUTPUT RECEIPT" },
        { op: "rect", x: 54, y: 14, w: 40, h: 13, size: 8, text: "INPUTS\n(exact, as supplied)" },
        { op: "arrow", x1: 74, y1: 27, x2: 74, y2: 33 },
        { op: "rect", x: 54, y: 33, w: 40, h: 11, size: 7.5, text: "canonicalize" },
        { op: "arrow", x1: 74, y1: 44, x2: 74, y2: 50 },
        { op: "rect", x: 54, y: 50, w: 40, h: 13, size: 7.5,
          text: "SHA-256 \u2192 INPUT DIGEST\n(independent fingerprint)" },
        { op: "arrow", x1: 26, y1: 63, x2: 40, y2: 71 },
        { op: "arrow", x1: 74, y1: 63, x2: 60, y2: 71 },
        { op: "rect", x: 50, y: 71, w: 90, h: 12, round: true, bold: true, size: 8,
          text: "ONE PORTABLE ENVELOPE  {output, source, model, inputDigest, protocol S144}" },
        { op: "text", x: 6, y: 88, w: 88, align: "center", size: 7.5, ital: true,
          text: "Verifier holding the inputs recomputes both. Proves integrity + binding, not correctness; unkeyed \u2192 assumes a trusted store (tamper-evident, not tamper-proof)." },
      ],
    },
    // FIG. 3 — deterministic fallback preserves the proof
    {
      n: 3,
      draw: [
        { op: "text", x: 5, y: 5, w: 90, align: "center", size: 9.5, bold: true,
          text: "Deterministic fallback preserves the receipt chain" },
        { op: "diamond", x: 50, y: 20, w: 50, h: 16, bold: true, size: 8.5,
          text: "remote relay\nreachable?" },
        { op: "line", x1: 38, y1: 26, x2: 22, y2: 44, dash: true },
        { op: "text", x: 18, y: 36, w: 20, size: 8, align: "center", text: "yes" },
        { op: "rect", x: 22, y: 44, w: 34, h: 12, size: 8, text: "REMOTE FLEET\nOUTPUT" },
        { op: "line", x1: 62, y1: 26, x2: 78, y2: 44, dash: true },
        { op: "text", x: 62, y: 36, w: 20, size: 8, align: "center", text: "no" },
        { op: "rect", x: 78, y: 44, w: 38, h: 12, size: 7.5,
          text: "DETERMINISTIC\nLOCAL EQUIVALENT" },
        { op: "arrow", x1: 22, y1: 56, x2: 40, y2: 68 },
        { op: "arrow", x1: 78, y1: 56, x2: 60, y2: 68 },
        { op: "rect", x: 50, y: 68, w: 88, h: 12, round: true, bold: true, size: 8,
          text: "IDENTICAL RECEIPT ENVELOPE \u2014 source/model field records which path produced it" },
        { op: "text", x: 6, y: 86, w: 88, align: "center", size: 7.5, ital: true,
          text: "Availability decoupled from auditability. The fallback is a local computation; it does NOT reproduce or prove the remote model's output." },
      ],
    },
    // FIG. 4 — governed compliance-driven record entry + prioritization
    {
      n: 4,
      draw: [
        { op: "text", x: 5, y: 4, w: 90, align: "center", size: 9, bold: true,
          text: "Governed entry: compliance computed, receipted, and used to route" },
        { op: "rect", x: 50, y: 13, w: 76, h: 9, size: 8,
          text: "INBOUND RECORD \u2192 dedupe (merge on match)" },
        { op: "arrow", x1: 50, y1: 22, x2: 50, y2: 27 },
        { op: "rect", x: 50, y: 27, w: 82, h: 11, size: 7.5,
          text: "ENTRY-TIME COMPLIANCE PROFILE\nframeworks (HIPAA / SOC 2 / CMMC \u2026) + compliance-fit score" },
        { op: "arrow", x1: 50, y1: 38, x2: 50, y2: 43 },
        { op: "rect", x: 50, y: 43, w: 76, h: 9, size: 7.5,
          text: "RECEIPT the classification (S144) + persist + AUDIT ROW" },
        { op: "arrow", x1: 50, y1: 52, x2: 50, y2: 57 },
        { op: "rect", x: 50, y: 57, w: 76, h: 11, size: 7.5,
          text: "CANONICAL ENTRY STAGE \u2192 state-machine escalation\n(each transition writes an audit row; blocked \u2192 stays safe)" },
        { op: "arrow", x1: 50, y1: 68, x2: 50, y2: 73 },
        { op: "rect", x: 50, y: 73, w: 82, h: 11, round: true, bold: true, size: 8,
          text: "DOWNSTREAM PRIORITIZATION\ncompliance-fit = highest-weighted single factor" },
      ],
    },
  ],
};

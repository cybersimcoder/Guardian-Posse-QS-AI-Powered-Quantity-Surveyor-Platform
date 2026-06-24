/**
 * Drawing spec — Patent 05: Runtime Assertion of a Machine-Proved Severity-Gating
 * Theorem Embedded in a Cryptographically Attested Per-Computation Receipt (OPM).
 * Figures match applications/05-opm.md "Brief Description" + PART B (4 sheets).
 * Coordinates are normalized 0..100 (x across the sheet, y down). See
 * patent-filing/drawings/README.md for the schema.
 */
export default {
  slug: "05-opm",
  title: "RUNTIME ASSERTION OF A MACHINE-PROVED SEVERITY-GATING THEOREM EMBEDDED IN A CRYPTOGRAPHICALLY ATTESTED PER-COMPUTATION RECEIPT",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-05",
  figures: [
    // FIG. 1 — system block diagram
    {
      n: 1,
      nodes: [
        { id: "pay", x: 50, y: 8, w: 50, h: 9, shape: "roundrect", bold: true,
          text: "DECODED PAYLOAD" },
        { id: "chk", x: 50, y: 23, w: 60, h: 11,
          text: "DETERMINISTIC CHECKS\neach result: checkId, passed, severity\u2208{info,soft,hard}, margin m" },
        { id: "comb", x: 50, y: 40, w: 60, h: 12,
          text: "EVIDENCE COMBINER\nweighted geometric mean\nT = exp(\u03a3 w\u1d62\u00b7ln(r\u1d62) / \u03a3 w\u1d62)\nconfidence C = round(100\u00b7T)" },
        { id: "asrt", x: 50, y: 60, w: 62, h: 13,
          text: "RUNTIME ASSERTION MODULE (runOpm)\nfor each hard-failed check j:\nB_j = round(100\u00b7\u03b5_hard^(w_j/\u03a3w)); assert C \u2264 B_j + 1" },
        { id: "rcpt", x: 50, y: 81, w: 64, h: 13,
          text: "ATTESTATION-RECEIPT GENERATOR\nformalAssertions + provedProperties\n\u2192 SHA-256 digest" },
        { id: "note", x: 50, y: 95, w: 64, h: 7, shape: "roundrect", size: 8.5,
          text: "digest: tamper-evident, non-keyed, not authentication" },
      ],
      edges: [
        { from: "pay", to: "chk" },
        { from: "chk", to: "comb", label: "check results" },
        { from: "comb", to: "asrt", label: "C" },
        { from: "asrt", to: "rcpt", label: "FormalAssertionResult[]" },
        { from: "rcpt", to: "note", arrow: "none", dash: true },
      ],
    },
    // FIG. 2 — per-computation assertion method flowchart
    {
      n: 2,
      nodes: [
        { id: "s1", x: 50, y: 8, w: 52, h: 9, shape: "roundrect",
          text: "Execute evidence combiner \u2192 integer confidence C" },
        { id: "s2", x: 50, y: 23, w: 56, h: 9,
          text: "Identify set H of hard-failed checks (passed=false, severity=hard)" },
        { id: "d1", x: 46, y: 40, w: 38, h: 14, shape: "diamond", size: 8.5,
          text: "H empty ?" },
        { id: "vac", x: 86, y: 40, w: 24, h: 12, shape: "roundrect", size: 8,
          text: "Vacuous:\nreturn empty\nresult set" },
        { id: "s3", x: 50, y: 58, w: 60, h: 11,
          text: "For each hard-failed check j:\nB_j = round(100\u00b7\u03b5_hard^(w_j/\u03a3w))" },
        { id: "d2", x: 50, y: 75, w: 40, h: 13, shape: "diamond", size: 8.5,
          text: "C \u2264 B_j + 1 ?" },
        { id: "pass", x: 24, y: 90, w: 32, h: 8, size: 8.5,
          text: "passed = true" },
        { id: "fail", x: 76, y: 90, w: 34, h: 8, size: 8.5,
          text: "passed = false (security event)" },
      ],
      edges: [
        { from: "s1", to: "s2" },
        { from: "s2", to: "d1" },
        { from: "d1", to: "vac", label: "YES" },
        { from: "d1", to: "s3", label: "NO" },
        { from: "s3", to: "d2" },
        { from: "d2", to: "pass", label: "YES" },
        { from: "d2", to: "fail", label: "NO" },
      ],
      draw: [
        { op: "text", x: 14, y: 96, w: 72, size: 8, ital: true, align: "center",
          text: "Each FormalAssertionResult is emitted into the receipt, which is then reduced to a SHA-256 digest." },
      ],
    },
    // FIG. 3 — divergence-detection semantics
    {
      n: 3,
      nodes: [
        { id: "src", x: 50, y: 9, w: 56, h: 9, shape: "roundrect", bold: true,
          text: "Confidence C and proved bound B_j (single hard failure)" },
        { id: "pa", x: 27, y: 32, w: 36, h: 16,
          text: "PASSING ASSERTION\nC \u2264 B_j + 1\nwithin proved spec" },
        { id: "fa", x: 73, y: 32, w: 36, h: 16,
          text: "FAILING ASSERTION\nC > B_j + 1\nruntime diverged from\nmachine-checked proof" },
        { id: "ver", x: 27, y: 60, w: 36, h: 11, shape: "roundrect",
          text: "TELEMETRY VERDICT\n(business-logic accept/reject)" },
        { id: "sec", x: 73, y: 60, w: 36, h: 11, shape: "roundrect", bold: true,
          text: "SECURITY EVENT\nlogged / alerted / audited\nindependently of the verdict" },
      ],
      edges: [
        { from: "src", to: "pa", label: "within bound" },
        { from: "src", to: "fa", label: "above bound" },
        { from: "pa", to: "ver", arrow: "none", dash: true },
        { from: "fa", to: "sec" },
      ],
      draw: [
        { op: "line", x1: 50, y1: 26, x2: 50, y2: 74, dash: true },
        { op: "text", x: 16, y: 80, w: 68, size: 8.5, ital: true, align: "center",
          text: "A diverged value (e.g. C = 42 vs B_j = 16) is itself a structurally valid confidence in [0,100], so it is invisible to range/schema/checksum checks; the gap C \u2212 B_j > 1 is unattributable to rounding and is classified as a distinct security-event category." },
      ],
    },
    // FIG. 4 — propagation manifest mapping
    {
      n: 4,
      draw: [
        { op: "text", x: 8, y: 6, w: 84, size: 9.5, bold: true, align: "center",
          text: "PROPAGATION MANIFEST (formal/compliance-manifest.json)" },
        // table outline
        { op: "rect", x: 6, y: 14, w: 88, h: 11 },
        { op: "rect", x: 6, y: 25, w: 88, h: 11 },
        // column dividers
        { op: "line", x1: 23, y1: 14, x2: 23, y2: 36 },
        { op: "line", x1: 41, y1: 14, x2: 41, y2: 36 },
        { op: "line", x1: 58, y1: 14, x2: 58, y2: 36 },
        { op: "line", x1: 72, y1: 14, x2: 72, y2: 36 },
        { op: "line", x1: 83, y1: 14, x2: 83, y2: 36 },
        // header row
        { op: "text", x: 6.5, y: 16, w: 16, size: 7.5, bold: true, align: "center", text: "theorem identifier" },
        { op: "text", x: 23.5, y: 16, w: 17, size: 7.5, bold: true, align: "center", text: "source file" },
        { op: "text", x: 41.5, y: 16, w: 16, size: 7.5, bold: true, align: "center", text: "theorem name" },
        { op: "text", x: 58.5, y: 17, w: 13, size: 7.5, bold: true, align: "center", text: "proof status" },
        { op: "text", x: 72.5, y: 16, w: 10, size: 7.5, bold: true, align: "center", text: "check family" },
        { op: "text", x: 83.5, y: 16, w: 10, size: 7.5, bold: true, align: "center", text: "receipt field" },
        // data row
        { op: "text", x: 6.5, y: 27, w: 16, size: 7, align: "center", text: "VTS_Properties.\nvts_severity_gate" },
        { op: "text", x: 23.5, y: 27, w: 17, size: 7, align: "center", text: "formal/VeriGate/\nVTS_Properties.thy" },
        { op: "text", x: 41.5, y: 27, w: 16, size: 7, align: "center", text: "vts_severity_gate" },
        { op: "text", x: 58.5, y: 28, w: 13, size: 7, align: "center", text: "sorry-free" },
        { op: "text", x: 72.5, y: 28, w: 10, size: 7, align: "center", text: "corruption" },
        { op: "text", x: 83.5, y: 27, w: 10, size: 7, align: "center", text: "formal-\nAssertions" },
        // receipt box
        { op: "rect", x: 18, y: 50, w: 64, h: 14, round: true },
        { op: "text", x: 18, y: 53, w: 64, size: 8.5, align: "center", bold: true,
          text: "ATTESTATION RECEIPT" },
        { op: "text", x: 18, y: 57.5, w: 64, size: 8, align: "center",
          text: "provedProperties[] / formalAssertions[] entry" },
        // resolution arrow back to the proof
        { op: "arrow", x1: 50, y1: 50, x2: 50, y2: 36 },
        { op: "text", x: 52, y: 41, w: 40, size: 8, ital: true,
          text: "resolve provenance back to source file, theorem name, and proof status" },
        { op: "text", x: 10, y: 72, w: 80, size: 8, ital: true, align: "center",
          text: "A downstream consumer of the receipt resolves each proved-property or formal-assertion identifier through the manifest back to the machine-checked proof." },
      ],
    },
  ],
};

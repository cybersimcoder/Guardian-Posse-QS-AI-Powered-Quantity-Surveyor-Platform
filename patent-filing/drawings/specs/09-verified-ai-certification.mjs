/**
 * Drawing spec — Patent 09: Domain-agnostic protocol and machine-checked
 * parent-theorem library for issuing a formally verified confidence certificate.
 * Figures match applications/09-verified-ai-certification.md "Brief Description"
 * + PART B (Total drawing sheets: 4). Coordinates normalized 0..100 (x across,
 * y down). See patent-filing/drawings/README.md for the schema.
 */
export default {
  slug: "09-verified-ai-certification",
  title:
    "DOMAIN-AGNOSTIC PROTOCOL AND MACHINE-CHECKED PARENT-THEOREM LIBRARY FOR ISSUING A FORMALLY VERIFIED CONFIDENCE CERTIFICATE",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-09",
  figures: [
    // FIG. 1 — confidence pipeline + parent-theorem library it is bound to
    {
      n: 1,
      nodes: [
        { id: "raw", x: 27, y: 10, w: 44, h: 10, shape: "roundrect",
          text: "RAW CLASSIFIER SCORE x\n(domain AI system output)" },
        { id: "cap", x: 27, y: 30, w: 44, h: 13,
          text: "CONSERVATIVE CAP\ncap_gen(raw, threshold)\n= min(raw, threshold)" },
        { id: "cal", x: 27, y: 53, w: 44, h: 14,
          text: "CALIBRATION TRANSFORM\nplatt_gen(A, B, ·)\n= sigmoid_gen(A·(capped) + B)" },
        { id: "out", x: 27, y: 75, w: 44, h: 11, shape: "roundrect", bold: true,
          text: "CERTIFIED CONFIDENCE\nc ∈ (0, 1)" },
        { id: "lib", x: 80, y: 41, w: 34, h: 52,
          text: "PARENT-THEOREM LIBRARY\n(Isabelle/HOL)\nCalibration_Certification.thy\n\ndefines:\nsigmoid_gen, platt_gen,\ncap_gen, cert_pipeline\n\nproves:\nCERT1 / CERT2 / CERT3\n+ typed-interface theorem\ncert_pipeline_valid" },
      ],
      edges: [
        { from: "raw", to: "cap" },
        { from: "cap", to: "cal" },
        { from: "cal", to: "out" },
        { from: "lib", to: "cal", dash: true, arrow: "end", label: "binds" },
      ],
      draw: [
        { op: "text", x: 4, y: 90, w: 92, size: 8.5, ital: true, align: "center",
          text: "Typed interface: cert_pipeline(A, B, threshold, raw) = platt_gen(A, B, cap_gen(raw, threshold)) = sigmoid_gen(A·cap_gen(raw, threshold) + B)" },
      ],
    },
    // FIG. 2 — certification protocol flowchart
    {
      n: 2,
      nodes: [
        { id: "s1", x: 50, y: 7, w: 76, h: 9, shape: "roundrect", size: 8.5,
          text: "Implement calibration function matching typed interface: domain_calibrate(x) = platt_gen(A, B, cap_gen(x, threshold))" },
        { id: "s2", x: 50, y: 19, w: 64, h: 8, size: 8.5,
          text: "Supply offline-fitted parameters A, B" },
        { id: "s3", x: 50, y: 30, w: 64, h: 8, size: 8.5,
          text: "Document cap rules (audit events → threshold values)" },
        { id: "s4", x: 50, y: 41, w: 64, h: 8, size: 8.5,
          text: "Import parent library into domain-specific theory" },
        { id: "s5", x: 50, y: 53, w: 70, h: 10, size: 8.5,
          text: "State & discharge domain instantiation theorem domain_cert_instance from typed-interface theorem" },
        { id: "s6", x: 50, y: 66, w: 64, h: 8, size: 8.5,
          text: "Submit theory file + proof-assistant build log as certificate" },
        { id: "d", x: 50, y: 80, w: 46, h: 14, shape: "diamond", size: 8.5,
          text: "Checker validates every theorem ?" },
        { id: "ok", x: 24, y: 95, w: 34, h: 8, shape: "roundrect", size: 8.5,
          text: "CERTIFICATE ACCEPTED" },
        { id: "no", x: 76, y: 95, w: 34, h: 8, shape: "roundrect", size: 8.5,
          text: "CERTIFICATE REJECTED" },
      ],
      edges: [
        { from: "s1", to: "s2" },
        { from: "s2", to: "s3" },
        { from: "s3", to: "s4" },
        { from: "s4", to: "s5" },
        { from: "s5", to: "s6" },
        { from: "s6", to: "d" },
        { from: "d", to: "ok", label: "YES" },
        { from: "d", to: "no", label: "NO" },
      ],
    },
    // FIG. 3 — parent-child instantiation
    {
      n: 3,
      nodes: [
        { id: "parent", x: 50, y: 14, w: 70, h: 20, bold: true, size: 9,
          text: "PARENT: Calibration_Certification.thy\nCERT1 (probability-valid) · CERT2 (monotone) · CERT3 (conservative)\ncert_pipeline_valid (typed-interface theorem)" },
        { id: "legal", x: 11, y: 60, w: 18, h: 22, size: 8,
          text: "LEGAL\nCalibration_\nProperties.thy\ndomain_cert_\ninstance" },
        { id: "edge", x: 30.5, y: 60, w: 18, h: 22, size: 8,
          text: "EDGE-SIGNAL\ndomain theory\ndomain_cert_\ninstance" },
        { id: "safety", x: 50, y: 60, w: 18, h: 22, size: 8,
          text: "SAFETY /\nCRITICALITY\ndomain theory\ndomain_cert_\ninstance" },
        { id: "verdict", x: 69.5, y: 60, w: 18, h: 22, size: 8,
          text: "VERDICT\ndomain theory\ndomain_cert_\ninstance" },
        { id: "talent", x: 89, y: 60, w: 18, h: 22, size: 8,
          text: "TALENT-MATCH\ndomain theory\ndomain_cert_\ninstance" },
      ],
      edges: [
        { from: "parent", to: "legal", dash: true },
        { from: "parent", to: "edge", dash: true },
        { from: "parent", to: "safety", dash: true, label: "import" },
        { from: "parent", to: "verdict", dash: true },
        { from: "parent", to: "talent", dash: true },
      ],
      draw: [
        { op: "text", x: 6, y: 86, w: 88, size: 8.5, ital: true, align: "center",
          text: "Each child theory imports the parent and discharges its own domain_cert_instance from cert_pipeline_valid; the three properties are inherited by instantiation, not re-derived." },
      ],
    },
    // FIG. 4 — the three certified properties
    {
      n: 4,
      draw: [
        // (a) CERT1 — probability-valid: open interval (0,1) with a point c
        { op: "text", x: 4, y: 4, w: 92, size: 9, bold: true, align: "center",
          text: "(a) CERT1 — probability-valid: c strictly inside the open interval (0, 1)" },
        { op: "line", x1: 18, y1: 20, x2: 82, y2: 20 },
        { op: "ellipse", cx: 18, cy: 20, rx: 1.3, ry: 1.6 },
        { op: "ellipse", cx: 82, cy: 20, rx: 1.3, ry: 1.6 },
        { op: "text", x: 12, y: 23.5, w: 12, size: 9, align: "center", text: "0" },
        { op: "text", x: 76, y: 23.5, w: 12, size: 9, align: "center", text: "1" },
        { op: "ellipse", cx: 60, cy: 20, rx: 1.0, ry: 1.3 },
        { op: "text", x: 54, y: 11, w: 12, size: 9, align: "center", text: "c" },
        { op: "arrow", x1: 60, y1: 15, x2: 60, y2: 18.4 },

        // (b) CERT2 — monotone non-inverting map (sigmoid curve)
        { op: "text", x: 4, y: 32, w: 92, size: 9, bold: true, align: "center",
          text: "(b) CERT2 — monotone (non-inverting): higher raw score x ⟹ strictly higher c" },
        { op: "line", x1: 22, y1: 40, x2: 22, y2: 66 },
        { op: "line", x1: 22, y1: 66, x2: 80, y2: 66 },
        { op: "line", x1: 22, y1: 41, x2: 78, y2: 41, dash: true },
        { op: "text", x: 8, y: 38, w: 12, size: 8.5, align: "right", text: "1" },
        { op: "text", x: 8, y: 63, w: 12, size: 8.5, align: "right", text: "0" },
        { op: "text", x: 6, y: 49, w: 14, size: 8.5, align: "center", text: "c" },
        { op: "text", x: 56, y: 67.5, w: 26, size: 8.5, align: "left", text: "raw score x" },
        { op: "curve", pts: [[24, 64.5], [34, 62.5], [44, 57], [50, 53], [56, 49], [66, 43.5], [76, 42] ] },

        // (c) CERT3 — conservative: cap only lowers, never raises
        { op: "text", x: 4, y: 72, w: 92, size: 9, bold: true, align: "center",
          text: "(c) CERT3 — conservative: cap_gen(raw, t) = min(raw, t) can only lower, never raise" },
        { op: "line", x1: 18, y1: 88, x2: 82, y2: 88, dash: true },
        { op: "text", x: 60, y: 89.5, w: 26, size: 8.5, align: "left", text: "threshold t" },
        // raw above threshold -> pulled down to t
        { op: "ellipse", cx: 35, cy: 78, rx: 1.0, ry: 1.3 },
        { op: "text", x: 24, y: 74, w: 22, size: 8, align: "center", text: "raw > t" },
        { op: "arrow", x1: 35, y1: 79.5, x2: 35, y2: 87 },
        { op: "text", x: 37, y: 82, w: 22, size: 8, align: "left", text: "capped = t" },
        // raw below threshold -> unchanged
        { op: "ellipse", cx: 68, cy: 93, rx: 1.0, ry: 1.3 },
        { op: "text", x: 57, y: 94.5, w: 30, size: 8, align: "center", text: "raw ≤ t (unchanged)" },
      ],
    },
  ],
};

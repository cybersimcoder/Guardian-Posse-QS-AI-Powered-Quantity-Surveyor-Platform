/**
 * Drawing spec — Patent 02: Two-Tier Edge Attestation System with Weighted-Reliability
 * Trust Score and Content-Addressable Formal-Property Receipt.
 * Figures match applications/02-verigate-edge.md "Brief Description" + PART B (5 sheets).
 * Coordinates are normalized 0..100 (x across the sheet, y down). See
 * patent-filing/drawings/README.md for the schema.
 */
export default {
  slug: "02-verigate-edge",
  title:
    "TWO-TIER EDGE ATTESTATION SYSTEM WITH WEIGHTED-RELIABILITY TRUST SCORE AND CONTENT-ADDRESSABLE FORMAL-PROPERTY RECEIPT",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-02",
  figures: [
    // FIG. 1 — two-tier system block diagram
    {
      n: 1,
      nodes: [
        { id: "env", x: 21, y: 9, w: 34, h: 11, shape: "roundrect", bold: true,
          text: "PAYLOAD ENVELOPE\ncodebook ref, schema id,\ndecoded fields, optional\nkeyed codeword attestation" },
        { id: "chk", x: 21, y: 27, w: 34, h: 13,
          text: "EDGE VERIFIER — seven per-domain checks\n(codebook, schema, range, drift,\ncorruption, consistency, codeword round-trip)" },
        { id: "map", x: 21, y: 46, w: 34, h: 11,
          text: "RELIABILITY MAPPING\nrᵢ ∈ [ε_hard, 1] per outcome,\nseverity, margin; fail-closed collapse" },
        { id: "comb", x: 21, y: 64, w: 34, h: 12,
          text: "WEIGHTED LOG-DOMAIN COMBINER\nT = exp(Σwᵢ·ln rᵢ / Σwᵢ)\nconfidence = round(100·T)" },
        { id: "rcpt", x: 21, y: 87, w: 34, h: 13, shape: "roundrect", bold: true,
          text: "ATTESTATION RECEIPT\ntrust score + verdict + per-check\nresults + inputHash + formal-property\nfields + content digest (SHA-256)" },
        { id: "core", x: 74, y: 64, w: 36, h: 22,
          text: "DEFERRED CORE TIER (off hot path)\nre-derives verdict from the payload\n(does not trust receipt's self-report);\noptional reconcile + calibrate +\nreplay-stability; no payload ⇒ fail closed" },
      ],
      edges: [
        { from: "env", to: "chk" },
        { from: "chk", to: "map" },
        { from: "map", to: "comb" },
        { from: "comb", to: "rcpt" },
        { from: "rcpt", to: "core", label: "uplink", dash: true },
      ],
      draw: [
        { op: "text", x: 60, y: 90, w: 36, size: 8.5, ital: true, align: "center",
          text: "Edge tier renders the fast deterministic hot-path verdict; the core tier catches a forged receipt by independent re-derivation." },
      ],
    },
    // FIG. 2 — edge-tier method flowchart
    {
      n: 2,
      nodes: [
        { id: "s1", x: 50, y: 6, w: 54, h: 7, shape: "roundrect",
          text: "Intake decoded-payload envelope" },
        { id: "s2", x: 50, y: 17, w: 62, h: 9,
          text: "Run the seven per-domain checks in order\n(codebook, schema, range, drift, corruption, consistency, codeword)" },
        { id: "s3", x: 50, y: 30, w: 56, h: 9,
          text: "Map each check to reliability rᵢ ∈ [ε_hard, 1]\n(collapse non-finite rᵢ → ε_hard)" },
        { id: "s4", x: 50, y: 42, w: 56, h: 8,
          text: "Combine: T = exp(Σwᵢ·ln rᵢ / Σwᵢ); confidence = round(100·T)" },
        { id: "s5", x: 50, y: 53, w: 50, h: 7,
          text: "Derive verdict from worst check severity" },
        { id: "s6", x: 50, y: 63, w: 56, h: 8,
          text: "Assert severity-gating bound for each hard-failed check" },
        { id: "s7", x: 50, y: 74, w: 56, h: 8,
          text: "Build receipt body; append SHA-256 content digest" },
        { id: "d", x: 50, y: 87, w: 40, h: 12, shape: "diamond", size: 8.5,
          text: "latency ≤ budget ?" },
        { id: "ok", x: 22, y: 97, w: 32, h: 6, text: "withinBudget = true" },
        { id: "no", x: 78, y: 97, w: 32, h: 6, text: "withinBudget = false" },
      ],
      edges: [
        { from: "s1", to: "s2" },
        { from: "s2", to: "s3" },
        { from: "s3", to: "s4" },
        { from: "s4", to: "s5" },
        { from: "s5", to: "s6" },
        { from: "s6", to: "s7" },
        { from: "s7", to: "d" },
        { from: "d", to: "ok", label: "YES" },
        { from: "d", to: "no", label: "NO" },
      ],
    },
    // FIG. 3 — reliability mapping chart
    {
      n: 3,
      draw: [
        { op: "text", x: 8, y: 5, w: 84, size: 9, bold: true, align: "center",
          text: "RELIABILITY MAPPING  rᵢ ∈ [ε_hard, 1]" },
        // axes
        { op: "arrow", x1: 20, y1: 80, x2: 92, y2: 80 },
        { op: "arrow", x1: 20, y1: 80, x2: 20, y2: 18 },
        { op: "text", x: 40, y: 88, w: 52, size: 8.5, align: "center",
          text: "continuous pass-comfort margin m  (0 → 1)" },
        { op: "text", x: 1, y: 40, w: 17, size: 8.5, align: "right", text: "reliability rᵢ" },
        // gridline values
        { op: "line", x1: 18, y1: 24, x2: 20, y2: 24 },
        { op: "text", x: 1, y: 21, w: 16, size: 8, align: "right", text: "1.0" },
        { op: "line", x1: 18, y1: 33, x2: 20, y2: 33, dash: true },
        { op: "text", x: 1, y: 30, w: 16, size: 8, align: "right", text: "ρ_floor=0.85" },
        { op: "line", x1: 18, y1: 52, x2: 20, y2: 52, dash: true },
        { op: "text", x: 1, y: 49, w: 16, size: 8, align: "right", text: "ε_soft=0.5" },
        { op: "line", x1: 18, y1: 78, x2: 20, y2: 78, dash: true },
        { op: "text", x: 1, y: 74, w: 16, size: 8, align: "right", text: "ε_hard=1e-4" },
        // continuous-margin line: ρ_floor + (1-ρ_floor)·m, from (m=0, y=33) to (m=1, y=24)
        { op: "line", x1: 20, y1: 33, x2: 88, y2: 24 },
        { op: "text", x: 28, y: 18, w: 38, size: 8, ital: true,
          text: "passing continuous check:\nρ_floor + (1−ρ_floor)·m" },
        // binary identity at 1
        { op: "ellipse", cx: 88, cy: 24, rx: 1.1, ry: 1.4 },
        { op: "text", x: 70, y: 18, w: 28, size: 8, align: "center",
          text: "passing binary check → 1" },
        // soft-fail floor marker
        { op: "ellipse", cx: 34, cy: 52, rx: 1.1, ry: 1.4 },
        { op: "text", x: 36, y: 50, w: 30, size: 8, text: "failed soft check → ε_soft" },
        // hard-fail floor marker
        { op: "ellipse", cx: 34, cy: 78, rx: 1.1, ry: 1.4 },
        { op: "text", x: 36, y: 73, w: 34, size: 8, text: "failed hard check → ε_hard" },
        // fail-closed collapse arrow
        { op: "arrow", x1: 70, y1: 40, x2: 70, y2: 76 },
        { op: "text", x: 56, y: 41, w: 40, size: 8, ital: true,
          text: "non-finite rᵢ collapses (fail-closed) → ε_hard" },
      ],
    },
    // FIG. 4 — intrinsic severity-gating graph
    {
      n: 4,
      draw: [
        { op: "text", x: 8, y: 5, w: 84, size: 9, bold: true, align: "center",
          text: "INTRINSIC SEVERITY GATING — one hard fail bounds T" },
        // axes
        { op: "arrow", x1: 20, y1: 80, x2: 92, y2: 80 },
        { op: "arrow", x1: 20, y1: 80, x2: 20, y2: 18 },
        { op: "text", x: 30, y: 88, w: 60, size: 8.5, align: "center",
          text: "other (passing) checks' margins  (0 → 1)" },
        { op: "text", x: 1, y: 42, w: 17, size: 8.5, align: "right", text: "trust score T" },
        { op: "text", x: 1, y: 21, w: 16, size: 8, align: "right", text: "1.0" },
        { op: "line", x1: 18, y1: 24, x2: 20, y2: 24 },
        // all-pass curve rising toward 1 (no hard fail)
        { op: "curve", pts: [[20, 60], [40, 45], [60, 33], [88, 25]] },
        { op: "text", x: 52, y: 27, w: 44, size: 8, ital: true,
          text: "no hard fail: T rises with margins" },
        // bound line with one hard fail
        { op: "line", x1: 20, y1: 74, x2: 88, y2: 74, dash: true },
        { op: "text", x: 22, y: 68, w: 64, size: 8, ital: true,
          text: "one hard-failed check j:  T ≤ ε_hard^(wⱼ / Σwᵢ)" },
        // flat clamped curve under the bound
        { op: "curve", pts: [[20, 76], [40, 75.5], [60, 75.2], [88, 75]] },
        { op: "text", x: 30, y: 78, w: 58, size: 8,
          text: "T stays at the bound regardless of other margins" },
        { op: "text", x: 14, y: 92, w: 72, size: 8.5, ital: true, align: "center",
          text: "Because ln rᵢ ≤ 0, the single hard-failed term dominates by construction — no post-hoc clamp; verdict = rejected." },
      ],
    },
    // FIG. 5 — attestation receipt structure
    {
      n: 5,
      draw: [
        { op: "text", x: 8, y: 4, w: 84, size: 9, bold: true, align: "center",
          text: "ATTESTATION RECEIPT STRUCTURE" },
        // outer body box
        { op: "rect", x: 14, y: 9, w: 72, h: 70, round: true },
        { op: "text", x: 16, y: 11, w: 68, size: 8.5, bold: true, text: "receipt body (canonical, stable-key-order JSON)" },
        // field rows
        { op: "rect", x: 18, y: 16, w: 30, h: 6, text: "receiptId", size: 8 },
        { op: "rect", x: 52, y: 16, w: 30, h: 6, text: "contractVersion", size: 8 },
        { op: "rect", x: 18, y: 23, w: 30, h: 6, text: "inputHash (SHA-256)", size: 8 },
        { op: "rect", x: 52, y: 23, w: 30, h: 6, text: "codebookVersion", size: 8 },
        { op: "rect", x: 18, y: 30, w: 64, h: 6, text: "checksRun [ per-check results: id, outcome, severity, margin ]", size: 8 },
        { op: "rect", x: 18, y: 37, w: 30, h: 6, text: "verdict", size: 8 },
        { op: "rect", x: 52, y: 37, w: 30, h: 6, text: "confidence (0–100)", size: 8 },
        { op: "rect", x: 18, y: 44, w: 30, h: 6, text: "latencyMicros", size: 8 },
        { op: "rect", x: 52, y: 44, w: 30, h: 6, text: "issuedAt", size: 8 },
        // formal-property fields group
        { op: "rect", x: 18, y: 51, w: 64, h: 22 },
        { op: "text", x: 20, y: 52, w: 60, size: 8, bold: true, ital: true, text: "formal-property fields" },
        { op: "rect", x: 20, y: 57, w: 60, h: 5, text: "provedProperties [ boundedness, monotonicity, lossless ]", size: 8 },
        { op: "rect", x: 20, y: 63, w: 60, h: 5, text: "formalAssertions [ runtime severity-gating checks ]", size: 8 },
        { op: "rect", x: 20, y: 69, w: 60, h: 3.5, text: "checkSensitivity [ per-check sensitivity table ]", size: 7.5 },
        // digest appended over body
        { op: "arrow", x1: 50, y1: 79, x2: 50, y2: 85 },
        { op: "rect", x: 22, y: 85, w: 56, h: 8, round: true, bold: true,
          text: "digest = SHA-256( canonical(receipt body) )", size: 8.5 },
        { op: "text", x: 14, y: 95, w: 72, size: 8, ital: true, align: "center",
          text: "Content-addressable, tamper-EVIDENT (non-keyed) record; the formal-compliance status is itself digested." },
      ],
    },
  ],
};

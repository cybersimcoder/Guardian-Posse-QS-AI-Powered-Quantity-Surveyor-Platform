/**
 * Drawing spec — Patent 24: Provenance-Gated Multi-Agent Outdoor-Intelligence System.
 * Figures match applications/24-multi-agent-truth-verified-outdoor-intelligence.md (4 sheets).
 * Coordinates normalized 0..100. See drawings/README.md.
 * Honesty: relay is the accountable dispatch/record layer — it does NOT re-derive ground truth;
 * Ω gates presence/agreement of checks (not factual proof) and shares its form with #10; no constants.
 */
export default {
  slug: "24-multi-agent-truth-verified-outdoor-intelligence",
  title:
    "COMPUTER-IMPLEMENTED METHOD AND SYSTEM FOR GOVERNING AI OUTDOOR-RECREATION OUTPUTS BY PROVENANCE-GATING LOCATION COORDINATES INTO ENFORCED SOURCE-VERIFIABILITY TIERS, APPLYING A DELIVERY ACCEPTANCE GATE THAT EXPLICITLY DISCLOSES FAILURE INSTEAD OF SILENTLY DEGRADING, AND ROUTING QUERIES BY A CAPABILITY-DECLARATION HANDSHAKE",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-24",
  figures: [
    // FIG. 1 — system overview
    {
      n: 1,
      nodes: [
        { id: "q", x: 50, y: 9, w: 40, h: 10, shape: "rect", bold: true, size: 8.5,
          text: "USER QUERY" },
        { id: "relay", x: 50, y: 28, w: 74, h: 12, shape: "rect", size: 8.5,
          text: "CAPABILITY-ROUTED MULTI-AGENT RELAY\n(accountable dispatch / record — not re-derivation)" },
        { id: "pipe", x: 50, y: 49, w: 70, h: 12, shape: "rect", size: 8.5,
          text: "STAGED CROSS-CHECK PIPELINE\nvs authoritative sources" },
        { id: "gate", x: 50, y: 70, w: 56, h: 12, shape: "diamond", bold: true, size: 8.5,
          text: "Ω DELIVERY GATE\nall required checks?" },
        { id: "ok", x: 26, y: 91, w: 34, h: 9, shape: "roundrect", size: 8.5,
          text: "DELIVER (Ω = 1.0)" },
        { id: "fail", x: 72, y: 91, w: 44, h: 9, shape: "roundrect", bold: true, size: 8,
          text: "EXPLICIT FAILURE (no silent degrade)" },
      ],
      edges: [
        { from: "q", to: "relay" },
        { from: "relay", to: "pipe" },
        { from: "pipe", to: "gate" },
        { from: "gate", to: "ok", label: "pass" },
        { from: "gate", to: "fail", label: "fail" },
      ],
    },
    // FIG. 2 — capability-declaration handshake
    {
      n: 2,
      draw: [
        { op: "text", x: 5, y: 5, w: 90, align: "center", size: 9.5, bold: true,
          text: "Capability-declaration handshake → query routing" },
        { op: "rect", x: 8, y: 18, w: 34, h: 26, size: 8.5,
          text: "LOCAL AGENT SYSTEM\ndeclares: version +\nactive verification modules" },
        { op: "arrow", x1: 42, y1: 27, x2: 64, y2: 27 },
        { op: "text", x: 42, y: 21, w: 22, size: 8, align: "center", text: "handshake" },
        { op: "rect", x: 64, y: 18, w: 28, h: 26, size: 8.5,
          text: "PARENT PLATFORM\nroutes by declared\ncapability" },
        { op: "arrow", x1: 64, y1: 37, x2: 42, y2: 37 },
        { op: "text", x: 42, y: 39, w: 22, size: 8, align: "center", text: "routed query" },
        { op: "rect", x: 16, y: 58, w: 68, h: 22, round: true, bold: true, size: 8.5,
          text: "A query requiring higher verification depth is routed only to an agent\ndeclaring the corresponding module." },
      ],
    },
    // FIG. 3 — provenance-gated coordinate output
    {
      n: 3,
      draw: [
        { op: "text", x: 5, y: 5, w: 90, align: "center", size: 9.5, bold: true,
          text: "Provenance-gated coordinate output" },
        { op: "rect", x: 30, y: 14, w: 40, h: 10, size: 8.5, text: "CANDIDATE COORDINATE" },
        { op: "arrow", x1: 50, y1: 24, x2: 50, y2: 31 },
        { op: "diamond", x: 50, y: 39, w: 46, h: 16, bold: true, size: 8.5,
          text: "traceable source?" },
        { op: "rect", x: 8, y: 58, w: 24, h: 14, size: 8, text: "VERIFIED\n(authoritative)" },
        { op: "rect", x: 38, y: 58, w: 24, h: 14, size: 8, text: "ESTIMATED\n(bounded)" },
        { op: "rect", x: 68, y: 58, w: 24, h: 14, size: 8, text: "APPROXIMATE\n(wider bound)" },
        { op: "line", x1: 50, y1: 47, x2: 20, y2: 58, dash: true },
        { op: "line", x1: 50, y1: 47, x2: 50, y2: 58, dash: true },
        { op: "line", x1: 50, y1: 47, x2: 80, y2: 58, dash: true },
        { op: "rect", x: 22, y: 80, w: 56, h: 12, round: true, bold: true, size: 8.5,
          text: "No traceable source → coordinate WITHHELD" },
      ],
    },
    // FIG. 4 — delivery acceptance gate + staged pipeline
    {
      n: 4,
      draw: [
        { op: "text", x: 5, y: 5, w: 90, align: "center", size: 9.5, bold: true,
          text: "Staged pipeline → Ω acceptance gate" },
        { op: "rect", x: 6, y: 16, w: 88, h: 11, size: 8,
          text: "ingest → cross-check (authoritative) → modular candidate elimination → phase-cycle stale detection → coupling" },
        { op: "arrow", x1: 50, y1: 27, x2: 50, y2: 35 },
        { op: "diamond", x: 50, y: 44, w: 50, h: 16, bold: true, size: 8.5,
          text: "Ω = 1.0 ?\n(all required checks)" },
        { op: "arrow", x1: 36, y1: 50, x2: 20, y2: 64 },
        { op: "rect", x: 6, y: 64, w: 30, h: 12, round: true, size: 8.5, text: "DELIVER" },
        { op: "arrow", x1: 64, y1: 50, x2: 80, y2: 64 },
        { op: "rect", x: 60, y: 64, w: 34, h: 12, round: true, bold: true, size: 8,
          text: "REJECT — disclose failure" },
        { op: "text", x: 8, y: 84, w: 84, align: "center", size: 8, ital: true,
          text: "Ω gates presence/agreement of checks + provenance; not proof of fact. Ω form shared with #10." },
      ],
    },
  ],
};

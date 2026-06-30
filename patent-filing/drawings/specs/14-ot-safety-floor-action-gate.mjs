/**
 * Drawing spec — Patent 14: OT Safety-Floor Action Gate.
 * Figures match applications/14-ot-safety-floor-action-gate.md "Brief Description" (4 sheets).
 * Coordinates normalized 0..100 (x across, y down). See drawings/README.md.
 */
export default {
  slug: "14-ot-safety-floor-action-gate",
  title:
    "COMPUTER-IMPLEMENTED SAFETY-FLOOR ACTION GATE THAT REQUIRES EVERY SECURITY TOOL OR AUTONOMOUS AGENT TO OBTAIN A MACHINE-CHECKED ALLOW/DENY DECISION, WITH A NON-OVERRIDABLE FAIL-CLOSED SENTINEL FOR UNCLASSIFIED ASSETS AND SEPARATION OF THE DECISION ENGINE FROM A SIGNED TIME-BOUND OVERRIDE",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-14",
  figures: [
    // FIG. 1 — system overview
    {
      n: 1,
      nodes: [
        { id: "tools", x: 50, y: 10, w: 80, h: 12, shape: "rect", bold: true, size: 8.5,
          text: "SECURITY TOOLS / AUTONOMOUS AGENTS\nrequest (asset, action) before acting" },
        { id: "engine", x: 50, y: 33, w: 64, h: 13, shape: "rect", bold: true, size: 8.5,
          text: "SAFETY-DECISION ENGINE\nordered allow/deny rules → decision + machine/human reason" },
        { id: "policy", x: 22, y: 56, w: 36, h: 12, shape: "rect", size: 8.5,
          text: "POLICY MAP\nper-action minimum safe level" },
        { id: "classifier", x: 60, y: 56, w: 40, h: 12, shape: "rect", size: 8.5,
          text: "PASSIVE CLASSIFIER\ninferred zone level + confidence" },
        { id: "authz", x: 84, y: 33, w: 30, h: 13, shape: "rect", size: 8,
          text: "AUTHORIZATION LAYER\nverifies signed, time-bound override" },
        { id: "decision", x: 30, y: 79, w: 36, h: 9, shape: "roundrect", size: 8.5,
          text: "ALLOW / DENY DECISION" },
        { id: "audit", x: 71, y: 79, w: 38, h: 9, shape: "cylinder", size: 8,
          text: "AUDIT RECORD" },
      ],
      edges: [
        { from: "tools", to: "engine" },
        { from: "policy", to: "engine" },
        { from: "classifier", to: "engine" },
        { from: "authz", to: "engine", dash: true, label: "boolean only" },
        { from: "engine", to: "decision" },
        { from: "engine", to: "audit", dash: true },
      ],
    },
    // FIG. 2 — ordered decision flowchart
    {
      n: 2,
      nodes: [
        { id: "start", x: 40, y: 7, w: 54, h: 8, shape: "roundrect", size: 8.5,
          text: "(asset, action) request" },
        { id: "d1", x: 40, y: 19, w: 46, h: 11, shape: "diamond", size: 8, text: "action known?" },
        { id: "deny1", x: 85, y: 19, w: 28, h: 9, shape: "roundrect", size: 8, text: "DENY\nunknown action" },
        { id: "d2", x: 40, y: 34, w: 46, h: 11, shape: "diamond", size: 8, text: "passive?\n(transmits nothing)" },
        { id: "allow1", x: 85, y: 34, w: 28, h: 9, shape: "roundrect", size: 8, text: "ALLOW" },
        { id: "d3", x: 40, y: 49, w: 46, h: 11, shape: "diamond", size: 8, text: "asset = unclassified\nsentinel?" },
        { id: "deny2", x: 85, y: 49, w: 28, h: 10, shape: "roundrect", size: 8, bold: true, text: "DENY — fail-closed\n(non-overridable)" },
        { id: "d4", x: 40, y: 64, w: 46, h: 11, shape: "diamond", size: 8, text: "level ≥ action floor?" },
        { id: "allow2", x: 85, y: 64, w: 28, h: 9, shape: "roundrect", size: 8, text: "ALLOW" },
        { id: "d5", x: 40, y: 79, w: 46, h: 11, shape: "diamond", size: 8, text: "verified signed\ntime-bound override?" },
        { id: "allow3", x: 85, y: 79, w: 28, h: 10, shape: "roundrect", size: 8, text: "ALLOW\n(high-risk audited)" },
        { id: "deny3", x: 40, y: 94, w: 34, h: 8, shape: "roundrect", size: 8.5, bold: true, text: "DENY" },
      ],
      edges: [
        { from: "start", to: "d1" },
        { from: "d1", to: "deny1", dash: true, label: "no" },
        { from: "d1", to: "d2", label: "yes" },
        { from: "d2", to: "allow1", dash: true, label: "yes" },
        { from: "d2", to: "d3", label: "no" },
        { from: "d3", to: "deny2", dash: true, label: "yes" },
        { from: "d3", to: "d4", label: "no" },
        { from: "d4", to: "allow2", dash: true, label: "yes" },
        { from: "d4", to: "d5", label: "no" },
        { from: "d5", to: "allow3", dash: true, label: "yes" },
        { from: "d5", to: "deny3", label: "no" },
      ],
    },
    // FIG. 3 — passive classification
    {
      n: 3,
      nodes: [
        { id: "ev", x: 50, y: 12, w: 84, h: 14, shape: "rect", size: 8.5,
          text: "PASSIVE EVIDENCE (no packet sent to asset)\nprotocol fingerprints: Modbus, S7, DNP3, IEC-104, EtherNet/IP, PROFINET, OPC-UA, BACnet\nMAC OUI vendor identity" },
        { id: "agg", x: 50, y: 36, w: 66, h: 12, shape: "rect", bold: true, size: 8.5,
          text: "WEIGHTED AGGREGATION\nΣ weighted candidate levels → level + confidence" },
        { id: "d", x: 50, y: 57, w: 44, h: 11, shape: "diamond", size: 8.5, text: "any evidence?" },
        { id: "level", x: 27, y: 78, w: 40, h: 11, shape: "rect", size: 8.5,
          text: "INFERRED ZONE LEVEL\n+ confidence" },
        { id: "sentinel", x: 74, y: 78, w: 40, h: 11, shape: "rect", bold: true, size: 8.5,
          text: "UNCLASSIFIED SENTINEL\n(reserved level) → fail-closed" },
      ],
      edges: [
        { from: "ev", to: "agg" },
        { from: "agg", to: "d" },
        { from: "d", to: "level", label: "yes" },
        { from: "d", to: "sentinel", dash: true, label: "no" },
      ],
    },
    // FIG. 4 — override path
    {
      n: 4,
      nodes: [
        { id: "admin", x: 50, y: 9, w: 76, h: 11, shape: "rect", size: 8.5,
          text: "ADMIN TOOLING\nmint HMAC-signed, time-bound override token" },
        { id: "authz", x: 50, y: 28, w: 66, h: 11, shape: "rect", bold: true, size: 8.5,
          text: "AUTHORIZATION LAYER\nverify signature + expiry (engine never sees raw token)" },
        { id: "d", x: 50, y: 47, w: 46, h: 11, shape: "diamond", size: 8, text: "valid & unexpired?" },
        { id: "engine", x: 50, y: 66, w: 60, h: 11, shape: "rect", size: 8.5,
          text: "DECISION ENGINE\nreceives verified boolean only" },
        { id: "deny", x: 84, y: 47, w: 28, h: 9, shape: "roundrect", size: 8, text: "DENY" },
        { id: "allow", x: 30, y: 85, w: 40, h: 10, shape: "roundrect", bold: true, size: 8.5,
          text: "ALLOW — high-risk audited override" },
        { id: "audit", x: 74, y: 85, w: 36, h: 10, shape: "cylinder", size: 8, text: "AUDIT RECORD\n(override)" },
      ],
      edges: [
        { from: "admin", to: "authz" },
        { from: "authz", to: "d" },
        { from: "d", to: "engine", label: "yes" },
        { from: "d", to: "deny", dash: true, label: "no" },
        { from: "engine", to: "allow" },
        { from: "engine", to: "audit", dash: true },
      ],
    },
  ],
};

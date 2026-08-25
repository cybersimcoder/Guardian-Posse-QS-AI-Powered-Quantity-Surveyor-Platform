// Generated from the GP-MEZA candidate source of truth.
export default {
  slug: 'gp-meza-05-ai-action-compiler',
  title: 'GOVERNANCE-CONSTRAINED AI ACTION COMPILATION SYSTEM WITH AUTHORITY-GRAPH RESOLUTION, CAPABILITY-EDGE VALIDATION, RESOURCE-CEILING ENFORCEMENT, AND EXPLICIT DENIAL RECEIPTS',
  inventor: "Inventor: James Collins",
  docket: "GP-MEZA-05",
  figures: [
    {
      n: 1,
      caption: 'Architecture of the GOVERNANCE-CONSTRAINED AI ACTION COMPILATION SYSTEM WITH AUTHORITY-GRAPH RESOLUTION, CAPABILITY-EDGE VALIDATION, RESOURCE-CEILING ENFORCEMENT, AND EXPLICIT DENIAL RECEIPTS candidate.',
      nodes: [
        { id: "in", x: 14, y: 28, w: 20, h: 18, shape: "roundrect", text: 'Action Proposal', size: 9 },
        { id: "ctx", x: 42, y: 28, w: 22, h: 20, shape: "rect", text: 'Authority Graph', size: 9, bold: true },
        { id: "gate", x: 72, y: 28, w: 20, h: 20, shape: "diamond", text: 'Capability Edge', size: 9 },
        { id: "state", x: 42, y: 70, w: 22, h: 18, shape: "roundrect", text: 'Resource Ceiling', size: 9 },
        { id: "rec", x: 72, y: 70, w: 24, h: 18, shape: "cylinder", text: 'Deny Receipt', size: 9 }
      ],
      edges: [
        { from: "in", to: "ctx", arrow: "end" },
        { from: "ctx", to: "gate", arrow: "end" },
        { from: "gate", to: "state", arrow: "end", points: [[72, 60], [42, 60]] },
        { from: "state", to: "rec", arrow: "end" }
      ]
    },
    {
      n: 2,
      caption: 'Ordered decision flow for the GOVERNANCE-CONSTRAINED AI ACTION COMPILATION SYSTEM WITH AUTHORITY-GRAPH RESOLUTION, CAPABILITY-EDGE VALIDATION, RESOURCE-CEILING ENFORCEMENT, AND EXPLICIT DENIAL RECEIPTS candidate.',
      nodes: [
        { id: "s1", x: 50, y: 8, w: 62, h: 10, shape: "roundrect", text: '1  RECEIVE A PROPOSED ACTION AND AGENT IDENTITY', size: 9 },
        { id: "s2", x: 50, y: 24, w: 62, h: 10, shape: "roundrect", text: '2  COMPILE REQUIRED AUTHORITY AND CAPABILITY EDGES', size: 9 },
        { id: "s3", x: 50, y: 40, w: 62, h: 10, shape: "roundrect", text: '3  EVALUATE POLICY PREDICATES AND RESOURCE CEILINGS', size: 9 },
        { id: "s4", x: 50, y: 56, w: 62, h: 10, shape: "roundrect", text: '4  DENY OR AUTHORIZE WITHOUT PARTIAL EXECUTION', size: 9 },
        { id: "s5", x: 50, y: 72, w: 62, h: 10, shape: "roundrect", text: '5  EMIT AN ACTION-BOUND GOVERNANCE RECEIPT', size: 9 },
        { id: "s6", x: 50, y: 88, w: 62, h: 10, shape: "roundrect", text: "ACCEPTED OR REASON-CODED\nNON-ACCEPTED STATE", size: 9, bold: true }
      ],
      edges: [
        { from: "s1", to: "s2", arrow: "end" },
        { from: "s2", to: "s3", arrow: "end" },
        { from: "s3", to: "s4", arrow: "end" },
        { from: "s4", to: "s5", arrow: "end" },
        { from: "s5", to: "s6", arrow: "end" }
      ]
    },
    {
      n: 3,
      caption: 'Receipt relationship for the GOVERNANCE-CONSTRAINED AI ACTION COMPILATION SYSTEM WITH AUTHORITY-GRAPH RESOLUTION, CAPABILITY-EDGE VALIDATION, RESOURCE-CEILING ENFORCEMENT, AND EXPLICIT DENIAL RECEIPTS candidate.',
      nodes: [
        { id: "p", x: 12, y: 34, w: 20, h: 18, shape: "roundrect", text: "PREDECESSOR\nCONTEXT", size: 9 },
        { id: "d", x: 36, y: 34, w: 20, h: 18, shape: "rect", text: "CANDIDATE\nDECISION", size: 9, bold: true },
        { id: "r", x: 60, y: 34, w: 20, h: 18, shape: "cylinder", text: "APPEND-ORIENTED\nRECEIPT", size: 9 },
        { id: "v", x: 84, y: 34, w: 20, h: 18, shape: "roundrect", text: 'NEXT\\nGP-MEZA-06', size: 9 }
      ],
      edges: [
        { from: "p", to: "d", arrow: "end", label: "context" },
        { from: "d", to: "r", arrow: "end", label: "decision" },
        { from: "r", to: "v", arrow: "end", label: "typed handoff" }
      ]
    }
  ]
};

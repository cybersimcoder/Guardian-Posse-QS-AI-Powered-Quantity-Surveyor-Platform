// Generated from the GP-MEZA candidate source of truth.
export default {
  slug: 'gp-meza-03-dual-view-reconciliation',
  title: 'DUAL-VIEW COMPLIANCE RECONCILIATION ENGINE',
  inventor: "Inventor: James Collins",
  docket: "GP-MEZA-03",
  figures: [
    {
      n: 1,
      caption: 'Architecture of the Dual-View Compliance Reconciliation Engine candidate.',
      nodes: [
        { id: "in", x: 16, y: 28, w: 22, h: 18, shape: "roundrect", text: 'Inside Observation', size: 9 },
        { id: "ctx", x: 50, y: 28, w: 24, h: 20, shape: "rect", text: 'Outside Observation', size: 9, bold: true },
        { id: "gate", x: 84, y: 28, w: 20, h: 20, shape: "diamond", text: 'Alignment Window', size: 9 },
        { id: "rec", x: 50, y: 70, w: 26, h: 18, shape: "cylinder", text: "RECEIPT\nRECORD", size: 9 },
        { id: "out", x: 84, y: 70, w: 20, h: 18, shape: "roundrect", text: "VERIFY\nSTATE", size: 9 }
      ],
      edges: [
        { from: "in", to: "ctx", arrow: "end" },
        { from: "ctx", to: "gate", arrow: "end" },
        { from: "gate", to: "rec", arrow: "end", points: [[84, 60], [50, 60]] },
        { from: "rec", to: "out", arrow: "end" }
      ]
    },
    {
      n: 2,
      caption: 'Ordered decision flow for the Dual-View Compliance Reconciliation Engine candidate.',
      nodes: [
        { id: "s1", x: 50, y: 12, w: 58, h: 12, shape: "roundrect", text: "1  INTAKE\nSCOPED CONTEXT", size: 9 },
        { id: "s2", x: 50, y: 34, w: 58, h: 12, shape: "roundrect", text: '2  ALIGN OBSERVATIONS TO A DECLARED WINDOW', size: 9 },
        { id: "s3", x: 50, y: 56, w: 58, h: 12, shape: "roundrect", text: '3  CLASSIFY AGREEMENT, DELAY, ABSENCE, OR CONTRADICTION', size: 9 },
        { id: "s4", x: 50, y: 78, w: 58, h: 12, shape: "roundrect", text: "4  ACCEPT OR\nEXPLICIT NON-ACCEPTANCE", size: 9, bold: true }
      ],
      edges: [
        { from: "s1", to: "s2", arrow: "end" },
        { from: "s2", to: "s3", arrow: "end" },
        { from: "s3", to: "s4", arrow: "end" }
      ]
    },
    {
      n: 3,
      caption: 'Receipt relationship for the Dual-View Compliance Reconciliation Engine candidate.',
      nodes: [
        { id: "p", x: 14, y: 34, w: 22, h: 18, shape: "roundrect", text: "PREDECESSOR\nCONTEXT", size: 9 },
        { id: "d", x: 40, y: 34, w: 22, h: 18, shape: "rect", text: "DECISION\nBOUNDARY", size: 9, bold: true },
        { id: "r", x: 66, y: 34, w: 22, h: 18, shape: "cylinder", text: "CURRENT\nRECEIPT", size: 9 },
        { id: "v", x: 50, y: 72, w: 34, h: 18, shape: "roundrect", text: "VERIFICATION\nOR NEXT ACTION", size: 9 }
      ],
      edges: [
        { from: "p", to: "d", arrow: "end", label: "context" },
        { from: "d", to: "r", arrow: "end", label: "decision" },
        { from: "r", to: "v", arrow: "end", points: [[66, 64], [50, 64]] },
        { from: "v", to: "d", arrow: "none", dash: true, points: [[32, 72], [32, 58], [40, 58]] }
      ]
    }
  ]
};

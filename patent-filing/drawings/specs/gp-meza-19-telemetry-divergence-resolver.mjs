// Generated from the GP-MEZA candidate source of truth.
export default {
  slug: 'gp-meza-19-telemetry-divergence-resolver',
  title: 'VERIGATE TELEMETRY DIVERGENCE RECONCILIATION SYSTEM WITH INSIDE-OUTSIDE OBSERVATION WINDOWS, SOURCE-CONTEXT PRESERVATION, BOUNDED DISAGREEMENT CLASSIFICATION, AND ATTESTED VERIFICATION PLAN SELECTION',
  inventor: "Inventor: James Collins",
  docket: "GP-MEZA-19",
  figures: [
    {
      n: 1,
      caption: 'Architecture of the VERIGATE TELEMETRY DIVERGENCE RECONCILIATION SYSTEM WITH INSIDE-OUTSIDE OBSERVATION WINDOWS, SOURCE-CONTEXT PRESERVATION, BOUNDED DISAGREEMENT CLASSIFICATION, AND ATTESTED VERIFICATION PLAN SELECTION candidate.',
      nodes: [
        { id: "in", x: 14, y: 28, w: 20, h: 18, shape: "roundrect", text: 'Observation Set', size: 9 },
        { id: "ctx", x: 42, y: 28, w: 22, h: 20, shape: "rect", text: 'Trust Context', size: 9, bold: true },
        { id: "gate", x: 72, y: 28, w: 20, h: 20, shape: "diamond", text: 'Divergence Class', size: 9 },
        { id: "state", x: 42, y: 70, w: 22, h: 18, shape: "roundrect", text: 'Impact Score', size: 9 },
        { id: "rec", x: 72, y: 70, w: 24, h: 18, shape: "cylinder", text: 'Verification Plan', size: 9 }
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
      caption: 'Ordered decision flow for the VERIGATE TELEMETRY DIVERGENCE RECONCILIATION SYSTEM WITH INSIDE-OUTSIDE OBSERVATION WINDOWS, SOURCE-CONTEXT PRESERVATION, BOUNDED DISAGREEMENT CLASSIFICATION, AND ATTESTED VERIFICATION PLAN SELECTION candidate.',
      nodes: [
        { id: "s1", x: 50, y: 8, w: 62, h: 10, shape: "roundrect", text: '1  COLLECT OBSERVATIONS WITH SOURCE CONTEXT', size: 9 },
        { id: "s2", x: 50, y: 24, w: 62, h: 10, shape: "roundrect", text: '2  ALIGN TIMESTAMPS AND SCOPE', size: 9 },
        { id: "s3", x: 50, y: 40, w: 62, h: 10, shape: "roundrect", text: '3  CLASSIFY THE DIVERGENCE', size: 9 },
        { id: "s4", x: 50, y: 56, w: 62, h: 10, shape: "roundrect", text: '4  RANK BOUNDED VERIFICATION ACTIONS', size: 9 },
        { id: "s5", x: 50, y: 72, w: 62, h: 10, shape: "roundrect", text: '5  CLOSE OR ESCALATE WITH A PRESERVED RECORD', size: 9 },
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
      caption: 'Receipt relationship for the VERIGATE TELEMETRY DIVERGENCE RECONCILIATION SYSTEM WITH INSIDE-OUTSIDE OBSERVATION WINDOWS, SOURCE-CONTEXT PRESERVATION, BOUNDED DISAGREEMENT CLASSIFICATION, AND ATTESTED VERIFICATION PLAN SELECTION candidate.',
      nodes: [
        { id: "p", x: 12, y: 34, w: 20, h: 18, shape: "roundrect", text: "PREDECESSOR\nCONTEXT", size: 9 },
        { id: "d", x: 36, y: 34, w: 20, h: 18, shape: "rect", text: "CANDIDATE\nDECISION", size: 9, bold: true },
        { id: "r", x: 60, y: 34, w: 20, h: 18, shape: "cylinder", text: "APPEND-ORIENTED\nRECEIPT", size: 9 },
        { id: "v", x: 84, y: 34, w: 20, h: 18, shape: "roundrect", text: 'NEXT\\nGP-MEZA-20', size: 9 }
      ],
      edges: [
        { from: "p", to: "d", arrow: "end", label: "context" },
        { from: "d", to: "r", arrow: "end", label: "decision" },
        { from: "r", to: "v", arrow: "end", label: "typed handoff" }
      ]
    }
  ]
};

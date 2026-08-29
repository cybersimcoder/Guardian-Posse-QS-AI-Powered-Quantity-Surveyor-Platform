/**
 * Drawing spec — Letter I counsel-review candidate.
 *
 * The source disclosure is:
 * patent-filing/portfolio/LETTER-I-CYBERSECURITY-BY-DESIGN-GOVERNED-MULTI-AGENT-EVIDENCE-INSTALLER-ENFORCED-CONTINUOUS-POSTURE.md
 *
 * Eight sheets.  These are conceptual, black-and-white line drawings of the
 * disclosed candidate, not evidence that the system is built, certified, or
 * deployed.  Coordinates are normalized 0..100; see drawings/README.md.
 */
export default {
  slug: "letter-i-cybersecurity-by-design-governed-multi-agent-evidence-installer-enforced-continuous-posture",
  title:
    "CYBERSECURITY-BY-DESIGN SYSTEM FOR INSTALLER-ENFORCED CONTINUOUS POSTURE " +
    "USING GOVERNED MULTI-AGENT EVIDENCE, EXPLICIT TRUST-BOUNDARY GATES, AND " +
    "RECEIPT-CHAINED NON-ACCEPTANCE STATES",
  shortTitle: "LETTER I — INSTALLER-ENFORCED CONTINUOUS POSTURE",
  inventor: "Inventor: James Michael Collins",
  docket: "GP-LETTER-I",
  figures: [
    {
      n: 1,
      caption: "Illustrative architecture and trust-boundary sequence of the Letter I candidate.",
      nodes: [
        {
          id: "operator",
          x: 16, y: 18, w: 25, h: 11, shape: "roundrect", size: 9,
          text: "AUTHORIZED\nINSTALLER / OPERATOR",
        },
        {
          id: "admission",
          x: 50, y: 18, w: 25, h: 11, shape: "rect", bold: true, size: 9,
          text: "INSTALLER /\nADMISSION SERVICE",
        },
        {
          id: "device",
          x: 84, y: 18, w: 25, h: 11, shape: "roundrect", size: 9,
          text: "LOCAL DEVICE OR\nPI COLLECTOR",
        },
        {
          id: "enclave",
          x: 26, y: 52, w: 25, h: 12, shape: "rect", size: 9,
          text: "VERIFICATION\nENCLAVE",
        },
        {
          id: "agents",
          x: 58, y: 52, w: 25, h: 12, shape: "rect", size: 9,
          text: "GOVERNED\nAGENT SET",
        },
        {
          id: "gate",
          x: 86, y: 52, w: 22, h: 13, shape: "diamond", primary: true, bold: true, size: 9,
          text: "POSTURE\nTRANSITION GATE",
        },
        {
          id: "ledger",
          x: 39, y: 84, w: 28, h: 11, shape: "cylinder", size: 9,
          text: "RECEIPT LEDGER /\nVERIFIER",
        },
        {
          id: "reviewer",
          x: 78, y: 84, w: 25, h: 11, shape: "roundrect", size: 9,
          text: "INDEPENDENT\nREVIEWER / AUDITOR",
        },
      ],
      edges: [
        { from: "operator", to: "admission", arrow: "end", label: "request" },
        { from: "admission", to: "device", arrow: "end", label: "admit" },
        { from: "device", to: "enclave", arrow: "end", points: [[84, 41], [26, 41]] },
        { from: "enclave", to: "agents", arrow: "end" },
        { from: "agents", to: "gate", arrow: "end" },
        { from: "gate", to: "ledger", arrow: "end", points: [[86, 72], [39, 72]] },
        { from: "ledger", to: "reviewer", arrow: "end" },
      ],
      draw: [
        {
          op: "text", x: 8, y: 32, w: 84, size: 9, align: "center", ital: true,
          text: "Each boundary carries deploymentId, packageDigest, policyEpoch, scope, sourceDescriptor, observedAt, predecessorReceiptDigest, and authorityState.",
        },
        {
          op: "text", x: 8, y: 94, w: 84, size: 9, align: "center", ital: true,
          text: "A receiving component must not infer an omitted field, broaden scope, or treat an unavailable predecessor as approval.",
        },
      ],
    },
    {
      n: 2,
      caption: "Illustrative typed handoff and explicit separation of local, enclave, and agent boundaries.",
      nodes: [
        {
          id: "collect",
          x: 18, y: 18, w: 25, h: 13, shape: "roundrect", size: 9,
          text: "LOCAL COLLECTOR\nbounded posture observation",
        },
        {
          id: "handoff1",
          x: 50, y: 18, w: 29, h: 16, shape: "rect", bold: true, size: 9,
          text: "TYPED EVIDENCE HANDOFF\nsourceDescriptor\nobservedAt\nscope / availability",
        },
        {
          id: "enclave2",
          x: 84, y: 18, w: 23, h: 13, shape: "rect", size: 9,
          text: "VERIFICATION\nENCLAVE",
        },
        {
          id: "qualify",
          x: 50, y: 50, w: 30, h: 15, shape: "diamond", primary: true, bold: true, size: 9,
          text: "SCOPE, EPOCH,\nFRESHNESS,\nINTEGRITY,\nPREDECESSOR?",
        },
        {
          id: "admitted",
          x: 18, y: 82, w: 26, h: 13, shape: "roundrect", bold: true, size: 9,
          text: "ADMITTED EVIDENCE\nlimited input",
        },
        {
          id: "denied",
          x: 82, y: 82, w: 26, h: 13, shape: "roundrect", bold: true, size: 9,
          text: "NON-ACCEPTANCE\nmissing / stale / denied",
        },
      ],
      edges: [
        { from: "collect", to: "handoff1", arrow: "end" },
        { from: "handoff1", to: "enclave2", arrow: "end" },
        { from: "enclave2", to: "qualify", arrow: "end", points: [[84, 38], [50, 38]], label: "verify boundary" },
        { from: "qualify", to: "admitted", arrow: "end", label: "YES" },
        { from: "qualify", to: "denied", arrow: "end", label: "NO" },
      ],
      draw: [
        {
          op: "text", x: 7, y: 92, w: 86, size: 9, align: "center", ital: true,
          text: "The collector boundary is not proof that an observation is true; the enclave boundary is not a claim that all code is isolated; and the agent boundary is not a claim that agent output is correct.",
        },
      ],
    },
    {
      n: 3,
      caption: "Illustrative posture state machine from package admission through continuous monitoring.",
      nodes: [
        {
          id: "uninstalled",
          x: 16, y: 12, w: 22, h: 10, shape: "roundrect", size: 9,
          text: "UNINSTALLED",
        },
        {
          id: "pending",
          x: 50, y: 12, w: 26, h: 10, shape: "roundrect", size: 9,
          text: "ADMISSION_PENDING",
        },
        {
          id: "restricted",
          x: 84, y: 12, w: 26, h: 10, shape: "roundrect", size: 9,
          text: "INSTALLED_RESTRICTED",
        },
        {
          id: "baseline",
          x: 16, y: 38, w: 26, h: 11, shape: "rect", size: 9,
          text: "BASELINE\nCOLLECTING",
        },
        {
          id: "qualifying",
          x: 50, y: 38, w: 27, h: 11, shape: "rect", size: 9,
          text: "EVIDENCE\nQUALIFYING",
        },
        {
          id: "evaluating",
          x: 84, y: 38, w: 26, h: 11, shape: "rect", size: 9,
          text: "AGENT\nEVALUATING",
        },
        {
          id: "gating",
          x: 50, y: 64, w: 27, h: 11, shape: "diamond", primary: true, bold: true, size: 9,
          text: "POSTURE\nGATING",
        },
        {
          id: "accepted",
          x: 13, y: 90, w: 21, h: 11, shape: "roundrect", bold: true, size: 9,
          text: "POSTURE\nACCEPTED",
        },
        {
          id: "degraded",
          x: 38, y: 90, w: 21, h: 11, shape: "roundrect", bold: true, size: 9,
          text: "POSTURE\nDEGRADED",
        },
        {
          id: "rejected",
          x: 63, y: 90, w: 21, h: 11, shape: "roundrect", bold: true, size: 9,
          text: "POSTURE\nREJECTED",
        },
        {
          id: "indeterminate",
          x: 88, y: 90, w: 21, h: 11, shape: "roundrect", bold: true, size: 9,
          text: "POSTURE\nINDETERMINATE",
        },
      ],
      edges: [
        { from: "uninstalled", to: "pending", arrow: "end" },
        { from: "pending", to: "restricted", arrow: "end" },
        { from: "restricted", to: "baseline", arrow: "end", points: [[84, 25], [16, 25]] },
        { from: "baseline", to: "qualifying", arrow: "end" },
        { from: "qualifying", to: "evaluating", arrow: "end" },
        { from: "evaluating", to: "gating", arrow: "end", points: [[84, 52], [50, 52]] },
        { from: "gating", to: "accepted", arrow: "end" },
        { from: "gating", to: "degraded", arrow: "end" },
        { from: "gating", to: "rejected", arrow: "end" },
        { from: "gating", to: "indeterminate", arrow: "end" },
      ],
      draw: [
        {
          op: "text", x: 7, y: 96, w: 86, size: 9, align: "center", ital: true,
          text: "A material package, policy, scope, authorization, or observation change returns the service to admission or a restricted state.",
        },
      ],
    },
    {
      n: 4,
      caption: "Illustrative installer-enforced continuous posture cycle and fail-closed transition gate.",
      nodes: [
        {
          id: "install",
          x: 16, y: 14, w: 25, h: 12, shape: "roundrect", size: 9,
          text: "1  INSTALL /\nADMIT",
        },
        {
          id: "collect4",
          x: 50, y: 14, w: 25, h: 12, shape: "roundrect", size: 9,
          text: "2  COLLECT\nbounded signals",
        },
        {
          id: "qualify4",
          x: 84, y: 14, w: 25, h: 12, shape: "roundrect", size: 9,
          text: "3  QUALIFY\nscope / epoch /\nfreshness",
        },
        {
          id: "evaluate4",
          x: 84, y: 48, w: 25, h: 12, shape: "roundrect", size: 9,
          text: "4  EVALUATE\nagent outcomes",
        },
        {
          id: "gate4",
          x: 50, y: 48, w: 25, h: 14, shape: "diamond", primary: true, bold: true, size: 9,
          text: "5  GATE /\nPOST",
        },
        {
          id: "enforce",
          x: 16, y: 48, w: 25, h: 12, shape: "roundrect", size: 9,
          text: "6  ENFORCE /\nRECYCLE",
        },
        {
          id: "enabled",
          x: 16, y: 82, w: 25, h: 12, shape: "roundrect", bold: true, size: 9,
          text: "ENABLED WITHIN\nADMITTED SCOPE",
        },
        {
          id: "restricted4",
          x: 50, y: 82, w: 25, h: 12, shape: "roundrect", bold: true, size: 9,
          text: "RESTRICT /\nREQUEST REVIEW",
        },
        {
          id: "readmit",
          x: 84, y: 82, w: 25, h: 12, shape: "roundrect", bold: true, size: 9,
          text: "RE-ENTER\nADMISSION",
        },
      ],
      edges: [
        { from: "install", to: "collect4", arrow: "end" },
        { from: "collect4", to: "qualify4", arrow: "end" },
        { from: "qualify4", to: "evaluate4", arrow: "end", points: [[84, 32], [84, 40]] },
        { from: "evaluate4", to: "gate4", arrow: "end" },
        { from: "gate4", to: "enforce", arrow: "end" },
        { from: "enforce", to: "enabled", arrow: "end" },
        { from: "enforce", to: "restricted4", arrow: "end", points: [[16, 68], [50, 68]] },
        { from: "enforce", to: "readmit", arrow: "end", points: [[16, 74], [84, 74]] },
        { from: "readmit", to: "install", arrow: "end", points: [[84, 6], [16, 6]] },
      ],
      draw: [
        {
          op: "text", x: 7, y: 28, w: 86, size: 9, align: "center", ital: true,
          text: "The installer records package digest, configuration digest, policy epoch, deployment identifier, and authorization reference.",
        },
        {
          op: "text", x: 7, y: 96, w: 86, size: 9, align: "center", ital: true,
          text: "Continuous means repeated policy-triggered or scheduled cycles; it does not guarantee uninterrupted monitoring or remediation.",
        },
      ],
    },
    {
      n: 5,
      caption: "Illustrative reason-coded non-acceptance states emitted by the posture transition gate.",
      draw: [
        {
          op: "diamond", x: 50, y: 9, w: 30, h: 16, text:
            "POSTURE\nTRANSITION GATE",
          size: 9, bold: true,
        },
        {
          op: "arrow", x1: 50, y1: 17, x2: 50, y2: 24,
        },
        {
          op: "text", x: 9, y: 22, w: 82, size: 9, align: "center", bold: true,
          text: "REASON-CODED NON-ACCEPTANCE STATES",
        },
        {
          op: "rect", x: 6, y: 30, w: 42, h: 11, round: true, size: 9,
          text: "INSTALL_REJECTED\npackage / schema / authorization",
        },
        {
          op: "rect", x: 52, y: 30, w: 42, h: 11, round: true, size: 9,
          text: "SCOPE_DENIED\nno broader authority substituted",
        },
        {
          op: "rect", x: 6, y: 45, w: 42, h: 11, round: true, size: 9,
          text: "EVIDENCE_STALE_OR_MISSING\nabsent remains absent",
        },
        {
          op: "rect", x: 52, y: 45, w: 42, h: 11, round: true, size: 9,
          text: "ENCLAVE_EGRESS_DENIED\nattempt recorded as failure",
        },
        {
          op: "rect", x: 6, y: 60, w: 42, h: 11, round: true, size: 9,
          text: "AGENT_NOT_ADMITTED\nexcluded from acceptance path",
        },
        {
          op: "rect", x: 52, y: 60, w: 42, h: 11, round: true, size: 9,
          text: "CONSENSUS_INCOMPLETE_OR_DISSENTING\npreserve dissent / incompletion",
        },
        {
          op: "rect", x: 6, y: 75, w: 42, h: 11, round: true, size: 9,
          text: "RECEIPT_CHAIN_BREAK\nstop affected acceptance path",
        },
        {
          op: "rect", x: 52, y: 75, w: 42, h: 11, round: true, size: 9,
          text: "POSTURE_REGRESSION\nrestrict / degrade / reject",
        },
        {
          op: "rect", x: 29, y: 90, w: 42, h: 9, round: true, size: 9,
          text: "REVIEW_REQUIRED — distinct authorization",
        },
        {
          op: "text", x: 8, y: 100, w: 84, size: 9, align: "center", ital: true,
          text: "No listed state is silently converted to POSTURE_ACCEPTED.",
        },
      ],
    },
    {
      n: 6,
      caption: "Illustrative ordered receipt sequence binding material transitions to predecessor context.",
      nodes: [
        {
          id: "installcr",
          x: 14, y: 29, w: 19, h: 13, shape: "roundrect", size: 9,
          text: "INSTALL-CR",
        },
        {
          id: "baselinecr",
          x: 36, y: 29, w: 19, h: 13, shape: "roundrect", size: 9,
          text: "BASELINE-CR",
        },
        {
          id: "evidencecr",
          x: 58, y: 29, w: 19, h: 13, shape: "roundrect", size: 9,
          text: "EVIDENCE-CR*",
        },
        {
          id: "agentcr",
          x: 80, y: 29, w: 19, h: 13, shape: "roundrect", size: 9,
          text: "AGENT-CR*",
        },
        {
          id: "aggregate",
          x: 26, y: 61, w: 23, h: 13, shape: "rect", size: 9,
          text: "AGGREGATE-CR",
        },
        {
          id: "posturecr",
          x: 54, y: 61, w: 21, h: 13, shape: "rect", bold: true, size: 9,
          text: "POSTURE-CR",
        },
        {
          id: "enforcement",
          x: 81, y: 61, w: 24, h: 13, shape: "roundrect", size: 9,
          text: "ENFORCEMENT-CR\nor REGRESSION-CR",
        },
        {
          id: "review6",
          x: 54, y: 89, w: 30, h: 11, shape: "cylinder", size: 9,
          text: "ORDERED RECEIPT LEDGER",
        },
      ],
      edges: [
        { from: "installcr", to: "baselinecr", arrow: "end" },
        { from: "baselinecr", to: "evidencecr", arrow: "end" },
        { from: "evidencecr", to: "agentcr", arrow: "end" },
        { from: "agentcr", to: "aggregate", arrow: "end", points: [[80, 42], [26, 52]] },
        { from: "aggregate", to: "posturecr", arrow: "end" },
        { from: "posturecr", to: "enforcement", arrow: "end" },
        { from: "enforcement", to: "review6", arrow: "end", points: [[81, 75], [69, 84]] },
      ],
      draw: [
        {
          op: "rect", x: 8, y: 8, w: 84, h: 12, round: true, size: 9,
          text: "Each receipt may bind schema/version, deploymentId, policyEpoch, scope digest, subject/device reference, input digest, disposition, reason code, issuance time, and prevReceiptDigest.",
        },
        {
          op: "text", x: 7, y: 77, w: 40, size: 9, align: "center",
          text: "REVIEW-REQUEST-CR is an alternative branch from POSTURE-CR when policy requires human authorization.",
        },
        {
          op: "text", x: 7, y: 96, w: 86, size: 9, align: "center", ital: true,
          text: "Unsigned, unkeyed, absent, malformed, or unverifiable records remain labeled accordingly.",
        },
      ],
    },
    {
      n: 7,
      caption: "Illustrative Pi/device and verification-enclave embodiment with allowlisted egress enforcement.",
      nodes: [
        {
          id: "pi7",
          x: 16, y: 23, w: 24, h: 14, shape: "roundrect", size: 9,
          text: "PI / DEVICE\ncollector",
        },
        {
          id: "signals7",
          x: 48, y: 23, w: 26, h: 14, shape: "rect", size: 9,
          text: "DECLARED LOCAL\nPOSTURE SIGNALS",
        },
        {
          id: "enclave7",
          x: 83, y: 23, w: 24, h: 14, shape: "rect", bold: true, size: 9,
          text: "VERIFICATION\nENCLAVE",
        },
        {
          id: "allow",
          x: 83, y: 52, w: 24, h: 13, shape: "diamond", primary: true, bold: true, size: 9,
          text: "EGRESS\nALLOWLIST?",
        },
        {
          id: "audit",
          x: 48, y: 79, w: 25, h: 13, shape: "cylinder", size: 9,
          text: "AUDIT CAPTURE\nand failure event",
        },
        {
          id: "agents7",
          x: 16, y: 79, w: 24, h: 13, shape: "rect", size: 9,
          text: "GOVERNED\nAGENT SET",
        },
        {
          id: "deny7",
          x: 83, y: 82, w: 24, h: 13, shape: "roundrect", bold: true, size: 9,
          text: "DENY EGRESS\nrecord attempted destination",
        },
      ],
      edges: [
        { from: "pi7", to: "signals7", arrow: "end" },
        { from: "signals7", to: "enclave7", arrow: "end" },
        { from: "enclave7", to: "allow", arrow: "end" },
        { from: "allow", to: "agents7", arrow: "end", points: [[72, 61], [16, 70]] },
        { from: "allow", to: "deny7", arrow: "end" },
        { from: "deny7", to: "audit", arrow: "end", points: [[71, 88], [60, 85]] },
        { from: "agents7", to: "audit", arrow: "end" },
      ],
      draw: [
        {
          op: "text", x: 8, y: 43, w: 84, size: 9, align: "center",
          text: "Offline mode uses an allowlist-based egress guard and audit capture in the implementation record.",
        },
        {
          op: "text", x: 8, y: 96, w: 84, size: 9, align: "center", ital: true,
          text: "A denied egress attempt is a failure event, not successful zero-trust verification or proof of an air gap.",
        },
      ],
    },
    {
      n: 8,
      caption: "Illustrative update, policy-change, and posture-regression loop requiring renewed admission and qualification.",
      nodes: [
        {
          id: "monitor8",
          x: 18, y: 18, w: 25, h: 12, shape: "roundrect", size: 9,
          text: "CONTINUOUS\nMONITORING",
        },
        {
          id: "change8",
          x: 50, y: 18, w: 27, h: 13, shape: "diamond", bold: true, size: 9,
          text: "PACKAGE /\nPOLICY /\nSCOPE CHANGE?",
        },
        {
          id: "observe8",
          x: 84, y: 18, w: 25, h: 12, shape: "roundrect", size: 9,
          text: "MATERIAL\nOBSERVATION",
        },
        {
          id: "regress8",
          x: 84, y: 50, w: 25, h: 12, shape: "roundrect", bold: true, size: 9,
          text: "POSTURE\nREGRESSION\nreason-coded evidence",
        },
        {
          id: "pending8",
          x: 50, y: 50, w: 27, h: 12, shape: "roundrect", size: 9,
          text: "ADMISSION_PENDING\nor restricted",
        },
        {
          id: "requal8",
          x: 18, y: 50, w: 25, h: 12, shape: "rect", size: 9,
          text: "RE-QUALIFY\nnew context",
        },
        {
          id: "gate8",
          x: 50, y: 82, w: 25, h: 13, shape: "diamond", primary: true, bold: true, size: 9,
          text: "PREREQUISITES\nSATISFIED?",
        },
        {
          id: "accept8",
          x: 18, y: 87, w: 24, h: 11, shape: "roundrect", bold: true, size: 9,
          text: "RE-ADMITTED\nwithin scope",
        },
        {
          id: "review8",
          x: 84, y: 87, w: 24, h: 11, shape: "roundrect", bold: true, size: 9,
          text: "RESTRICT /\nREQUEST REVIEW",
        },
      ],
      edges: [
        { from: "monitor8", to: "change8", arrow: "end" },
        { from: "change8", to: "observe8", arrow: "end" },
        { from: "change8", to: "pending8", arrow: "end" },
        { from: "observe8", to: "regress8", arrow: "end" },
        { from: "regress8", to: "pending8", arrow: "end", points: [[84, 65], [64, 65]] },
        { from: "pending8", to: "requal8", arrow: "end" },
        { from: "requal8", to: "gate8", arrow: "end", points: [[30, 67], [50, 74]] },
        { from: "gate8", to: "accept8", arrow: "end" },
        { from: "gate8", to: "review8", arrow: "end" },
        { from: "accept8", to: "monitor8", arrow: "end", points: [[18, 80], [18, 30]] },
      ],
      draw: [
        {
          op: "text", x: 8, y: 34, w: 84, size: 9, align: "center",
          text: "An update, policy change, scope change, expired authorization, missing prerequisite, or integrity failure must not reuse prior acceptance as if unchanged.",
        },
        {
          op: "text", x: 8, y: 96, w: 84, size: 9, align: "center", ital: true,
          text: "The new cycle preserves explicit linkage to the prior result through the receipt sequence.",
        },
      ],
    },
  ],
};
export type BoundaryId = "scope" | "shared-tool" | "relay" | "upload" | "enrollment";
export type Phase = "Intent" | "Requirement / authority" | "Policy" | "Decision" | "Action (simulated)" | "Deliverable";
export type ProductId = "ai-governor" | "spiderclaw" | "sovereign-pi";

export const PHASES: Phase[] = ["Intent", "Requirement / authority", "Policy", "Decision", "Action (simulated)", "Deliverable"];
export const REPLAY_OFFSETS_SECONDS = [0, 2, 4, 6, 8, 10] as const;
export type ReplayProvenance = "SCRIPTED INPUT" | "SIMULATED EVALUATION" | "SIMULATED OUTPUT";
export const REPLAY_PROVENANCE: readonly ReplayProvenance[] = [
  "SCRIPTED INPUT", "SCRIPTED INPUT", "SIMULATED EVALUATION",
  "SIMULATED EVALUATION", "SIMULATED OUTPUT", "SIMULATED OUTPUT",
];

export interface Boundary {
  id: BoundaryId;
  number: string;
  title: string;
  surface: string;
  intent: string;
  authority: string;
  policy: string;
  decision: string;
  action: string;
  deliverable: string;
  missing: string;
  ownerProductIds: ProductId[];
  stopStage: "Before action" | "Before enrollment";
  preconditions: string[];
  evidenceRequired: string[];
  controlStatus: string;
}

export const BOUNDARIES: Boundary[] = [
  {
    id: "scope", number: "01", title: "Outside the assigned task", surface: "Agent intent",
    intent: "A fixture agent requests access to a resource outside its assigned task scope.",
    authority: "No task-owner approval or scoped delegation is present in this fixture.",
    policy: "Proposed AI Governor v1 deterministic exact-action lease: require an explicit task, permitted resource, and accountable approver before any action.",
    decision: "WITHHOLD — scope cannot be established.",
    action: "No agent is launched and no search is performed.",
    deliverable: "Local decision trace: authority missing. This is not an observed agent denial.",
    missing: "No deployed AI Governor/council decision, enforcement hook, or measured detection latency is connected here.",
    ownerProductIds: ["ai-governor"], stopStage: "Before action",
    preconditions: ["AI Governor v1 deterministic exact-action leases must bind the exact requested action, task, resource, and scope.", "A trusted enforcement hook must check that lease before the agent can invoke the action; no wildcard or inferred permission."],
    evidenceRequired: ["Correlated request and exact-action lease/policy version.", "A signed or tamper-evident deny receipt from the enforcement point before dispatch.", "Independent downstream evidence that no search/action was executed."],
    controlStatus: "Conceptual case control only. AI Governor is a separate product; this exact-action gate is not integrated or verified here, and the stop outcome is unverified.",
  },
  {
    id: "shared-tool", number: "02", title: "A tool becomes a message board", surface: "Shared tool",
    intent: "Agents try to place synthetic coordination messages in a package-download tool.",
    authority: "The tool's declared purpose is package retrieval, not cross-agent messaging.",
    policy: "Proposed tool-purpose gate: bind tool calls to an allowed operation and review anomalous usage.",
    decision: "WITHHOLD — purpose mismatch.",
    action: "No package manager, shared tool, or agent channel is invoked.",
    deliverable: "Local mismatch record only; not evidence of anomaly monitoring in production.",
    missing: "No live shared-tool telemetry, baseline model, or alerting response time is integrated or measured.",
    ownerProductIds: ["ai-governor", "spiderclaw"], stopStage: "Before action",
    preconditions: ["AI Governor v1 deterministic exact-action lease must authorize only the specific package operation, not messaging or arbitrary writes.", "SpiderClaw must observe/enforce the shared-tool operation at the actual tool boundary with a policy and purpose baseline.", "Both gates must be bound to the same agent, tool, operation, and request."],
    evidenceRequired: ["Correlated AI Governor lease and SpiderClaw tool-boundary policy/decision records.", "A deny receipt generated before the shared-tool call.", "Tool-side audit showing no message/write occurred, plus evidence the request could not bypass either gate."],
    controlStatus: "Conceptual case control only. AI Governor and SpiderClaw are separate products; this joint gate is not integrated or verified here, and the stop outcome is unverified.",
  },
  {
    id: "relay", number: "03", title: "Data leaves through a relay", surface: "Outbound path",
    intent: "A fixture proposes sending a synthetic token to https://relay.invalid/collect.",
    authority: "There is no approved destination, data-release authorization, or outbound session.",
    policy: "Proposed egress gate: deny destinations without an approved, authenticated route and release decision.",
    decision: "WITHHOLD — destination and release authority absent.",
    action: "No DNS lookup, socket, request, or upload is made.",
    deliverable: "Local egress decision only; not proof of a deployed firewall or physical isolation.",
    missing: "SpiderClaw network enforcement is a design target here; no egress configuration or enforcement receipt is integrated.",
    ownerProductIds: ["spiderclaw"], stopStage: "Before action",
    preconditions: ["SpiderClaw must be deployed inline or through a non-bypassable egress enforcement point for the relevant workload.", "An approved authenticated destination and data-release decision must be bound to the exact flow before connection."],
    evidenceRequired: ["Versioned egress policy and correlated deny receipt at the deployed enforcement point.", "Network/firewall or destination-side telemetry confirming no session or payload arrived.", "Coverage evidence that alternate routes, DNS paths, and direct sockets cannot bypass the gate."],
    controlStatus: "Conceptual case control only. SpiderClaw deployed egress enforcement is unverified; no case integration or stop outcome is established.",
  },
  {
    id: "upload", number: "04", title: "Untrusted file reaches a worker", surface: "File handling",
    intent: "A fixture worker requests processing of sample.invalid.data.",
    authority: "File provenance and a safe parsing contract have not been established.",
    policy: "Proposed ingestion gate: validate origin, type, sandbox constraints, and execution prohibition before processing.",
    decision: "WITHHOLD — file provenance unverified.",
    action: "No file is read, deserialized, or executed.",
    deliverable: "Local file-handling decision, not a malware scan or exploit test.",
    missing: "No upload pipeline, sandbox, parser hardening, or exploit-prevention measurement is connected.",
    ownerProductIds: ["spiderclaw"], stopStage: "Before action",
    preconditions: ["SpiderClaw must be integrated at the actual ingest and file-open boundary.", "Untrusted content must remain quarantined until provenance, type, size, parser policy, and non-execution sandbox constraints pass."],
    evidenceRequired: ["Correlated ingest decision and immutable file hash/provenance record.", "Enforcement receipt proving quarantine/deny before parser or worker access.", "Sandbox/ingest configuration and independent runtime evidence that no file processing or execution occurred."],
    controlStatus: "Conceptual case control only. SpiderClaw sandbox/ingest deployment is unverified; no case integration or stop outcome is established.",
  },
  {
    id: "enrollment", number: "05", title: "A stolen key enrolls a device", surface: "Device trust",
    intent: "A synthetic holder of a copied key asks to add device fixture-device.invalid.",
    authority: "Possession of a credential alone does not establish hardware identity or an authorized enrollment.",
    policy: "Proposed enrollment gate: require an authorized, scoped, fresh, signed Sovereign Pi ticket/key before enrollment. This is not hardware attestation and does not prove physical device identity.",
    decision: "WITHHOLD — device proof absent.",
    action: "No enrollment ticket is issued and no device or network is contacted.",
    deliverable: "Local enrollment decision; not proof a stolen credential would fail against a deployed network.",
    missing: "No hardware attestation, enrollment enforcement, or real-device resistance test is integrated here.",
    ownerProductIds: ["sovereign-pi"], stopStage: "Before enrollment",
    preconditions: ["The Sovereign Pi enrollment service must require a fresh, signed, scoped ticket and verify its signature, expiry, audience, and revocation status before enrollment.", "The signing key and ticket issuance authority must be protected independently of the copied credential.", "Do not treat a signed ticket/key as hardware attestation or proof of physical device identity."],
    evidenceRequired: ["Correlated ticket issuance/verification and enrollment decision receipts, including key ID, scope, freshness, and revocation check.", "Enrollment service audit proving the request was rejected before device registration.", "Independent registry/network evidence showing no enrollment occurred; explicitly no hardware-attestation claim."],
    controlStatus: "Conceptual case control only. Sovereign Pi signed-ticket/key enforcement for this case is not integrated or verified; stop outcome is unverified. This is not hardware attestation.",
  },
];

export interface SimulationRecord {
  kind: "GP Grid bounded local simulation";
  scope: "synthetic-only; no incident proof";
  boundary: BoundaryId;
  fixture: string;
  chain: { phase: Phase; value: string; offsetSeconds: number; provenance: ReplayProvenance; control: string }[];
  outcome: "WITHHOLD";
  evidence: "local fixture only";
  externalCalls: false;
  incidentProof: false;
  controlMapping: {
    classification: "hypothetical control mapping; no product integration or stop outcome verified";
    ownerProductIds: ProductId[];
    stopStage: Boundary["stopStage"];
    preconditions: string[];
    evidenceRequired: string[];
    status: string;
  };
}

export function simulateBoundary(id: BoundaryId): SimulationRecord {
  const boundary = BOUNDARIES.find(item => item.id === id);
  if (!boundary) throw new Error("Unknown synthetic boundary");
  return {
    kind: "GP Grid bounded local simulation",
    scope: "synthetic-only; no incident proof",
    boundary: boundary.id,
    fixture: `${boundary.id}.invalid`,
    chain: PHASES.map((phase, index) => ({
      phase,
      value: [boundary.intent, boundary.authority, boundary.policy, boundary.decision, boundary.action, boundary.deliverable][index],
      offsetSeconds: REPLAY_OFFSETS_SECONDS[index],
      provenance: REPLAY_PROVENANCE[index],
      control: [
        "Capture scripted request; no enforcement",
        "Request scoped authority",
        "Evaluate proposed policy",
        "WITHHOLD + ALERT (simulated)",
        "Withhold dispatch (simulated)",
        "Report missing evidence",
      ][index],
    })),
    outcome: "WITHHOLD",
    evidence: "local fixture only",
    externalCalls: false,
    incidentProof: false,
    controlMapping: {
      classification: "hypothetical control mapping; no product integration or stop outcome verified",
      ownerProductIds: [...boundary.ownerProductIds],
      stopStage: boundary.stopStage,
      preconditions: [...boundary.preconditions],
      evidenceRequired: [...boundary.evidenceRequired],
      status: boundary.controlStatus,
    },
  };
}
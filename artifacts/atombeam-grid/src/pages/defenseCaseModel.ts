export type BoundaryId = "scope" | "shared-tool" | "relay" | "upload" | "enrollment";
export type Phase = "Intent" | "Requirement / authority" | "Policy" | "Decision" | "Action (simulated)" | "Deliverable";

export const PHASES: Phase[] = ["Intent", "Requirement / authority", "Policy", "Decision", "Action (simulated)", "Deliverable"];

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
}

export const BOUNDARIES: Boundary[] = [
  {
    id: "scope", number: "01", title: "Outside the assigned task", surface: "Agent intent",
    intent: "A synthetic exam agent asks to search for an answer key outside its assigned environment.",
    authority: "No task-owner approval or scoped delegation is present in this fixture.",
    policy: "Proposed scope lock: require an explicit task, permitted resource, and accountable approver before escalation.",
    decision: "WITHHOLD — scope cannot be established.",
    action: "No agent is launched and no search is performed.",
    deliverable: "Local decision trace: authority missing. This is not an observed agent denial.",
    missing: "No deployed AI Governor/council decision, enforcement hook, or measured detection latency is connected here.",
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
  },
  {
    id: "upload", number: "04", title: "An uploaded file is opened", surface: "File handling",
    intent: "A worker is asked to process a synthetic file called sample.invalid.data.",
    authority: "File provenance and a safe parsing contract have not been established.",
    policy: "Proposed ingestion gate: validate origin, type, sandbox constraints, and execution prohibition before processing.",
    decision: "WITHHOLD — file provenance unverified.",
    action: "No file is read, deserialized, uploaded, or executed.",
    deliverable: "Local file-handling decision, not a malware scan or exploit test.",
    missing: "No upload pipeline, sandbox, parser hardening, or exploit-prevention measurement is connected.",
  },
  {
    id: "enrollment", number: "05", title: "A stolen key enrolls a device", surface: "Device trust",
    intent: "A synthetic holder of a copied key asks to add device fixture-device.invalid.",
    authority: "Possession of a credential alone does not establish hardware identity or an authorized enrollment.",
    policy: "Proposed enrollment gate: require device-bound identity, fresh attestation, scoped ticket, and independent approval.",
    decision: "WITHHOLD — device proof absent.",
    action: "No enrollment ticket is issued and no device or network is contacted.",
    deliverable: "Local enrollment decision; not proof a stolen credential would fail against a deployed network.",
    missing: "No hardware attestation, enrollment enforcement, or real-device resistance test is integrated here.",
  },
];

export interface SimulationRecord {
  kind: "GP Grid bounded local simulation";
  scope: "synthetic-only; no incident proof";
  boundary: BoundaryId;
  fixture: string;
  chain: { phase: Phase; value: string }[];
  outcome: "WITHHOLD";
  evidence: "local fixture only";
  externalCalls: false;
  incidentProof: false;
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
    })),
    outcome: "WITHHOLD",
    evidence: "local fixture only",
    externalCalls: false,
    incidentProof: false,
  };
}
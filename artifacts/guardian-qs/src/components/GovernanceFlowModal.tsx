/**
 * GovernanceFlowModal.tsx
 * Sovereign Package Demonstration + Real Local Governance Proof
 *
 * Keeps 3 historical install stages as labeled demonstration references and
 * executes 11 operational stages through the local governance-run API.
 *
 * Operational completion is shown only from backend-issued receipts and a
 * successful run-scoped terminal chain verification. Posture and savings
 * content remains explicitly modeled scenario material.
 */

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X, Play, RotateCcw, CheckCircle2,
  Cpu, Shield, Network, ShieldCheck, Scale, Activity,
  Database, Lock, Zap, FileText, ArrowRight, Radio,
  Layers, GitMerge, Copy, Check, Download, Package,
  Server, TrendingDown, BarChart3, Settings, Sliders,
} from "lucide-react";
import { apiHeaders, getApiBase } from "@/lib/api";

// ─── Stage definitions ────────────────────────────────────────────────────────

interface Stage {
  id: string;
  label: string;
  sub: string;
  receipt: string;
  family: string;
  description: string;
  color: string;
  icon: React.ElementType;
  durationMs: number;
  phase: 0 | 1; // 0 = install, 1 = governance chain
}

const STAGES: Stage[] = [
  // ── Phase 0: Sovereign Package Install ──────────────────────────────────
  {
    id: "pkg-install",
    label: "Sovereign Package Install",
    sub: "gp-sovereign install --target pi",
    receipt: "PKG-CR",
    family: "GP-OS",
    description: "Sovereign governance package fetched from the secure Kojie Hub. The installation verifies the SHA-256 bundle integrity and confirms the upstream WUPRL-CR receipt chain. 14 capability modules are extracted. This creates an installation-integrity record for reviewer verification.",
    color: "#A78BFA",
    icon: Package,
    durationMs: 1800,
    phase: 0,
  },
  {
    id: "arcs",
    label: "ARCS Self-Certification",
    sub: "ARCS eligibility check · threshold 75",
    receipt: "ARCSD-CR",
    family: "FAM-ARCS",
    description: "The Autonomous RTOS Certification System (ARCS) evaluates the target hardware before proceeding. It audits firmware integrity, network posture, hardware attestation, and RTOS compliance against a strict 75-point baseline. The node achieves a passing score of 91/100 against the configured demonstration gate.",
    color: "#34D399",
    icon: ShieldCheck,
    durationMs: 1800,
    phase: 0,
  },
  {
    id: "gpos-boot",
    label: "GP OS Bootstrap",
    sub: "RTOS kernel · ZTA policy · PCM^RTOS",
    receipt: "GPOS-CR",
    family: "FAM-GPOS",
    description: "The GP_RTOS kernel initializes alongside the Zero-Trust Architecture policy framework. The PCM^RTOS codec stack is activated to enable high-efficiency data compression. A SovereignPi hardware attestation is issued as the scenario's governance-ready bootstrap record.",
    color: "#60A5FA",
    icon: Server,
    durationMs: 1800,
    phase: 0,
  },

  // ── Phase 1: Governance Chain ────────────────────────────────────────────
  {
    id: "input",
    label: "Raw Input",
    sub: "AI inference request",
    receipt: "INPUT-CR",
    family: "Platform",
    description: "An AI inference request, sensor reading, or trade signal arrives at the governance gateway. A unique input hash and timestamp are immediately cryptographically sealed to the request. This activates the replay guard, ensuring this specific event cannot be duplicated or spoofed.",
    color: "#94A3B8",
    icon: Activity,
    durationMs: 1600,
    phase: 1,
  },
  {
    id: "pcm",
    label: "PCM^RTOS Encoder",
    sub: "Nucleus codec · 82% compression",
    receipt: "NFSC-CR",
    family: "FAM-NCCS",
    description: "The Nucleus PCM^RTOS engine compresses the payload by 82% to optimize transmission. A codec lock receipt is issued, binding the compression ratio, mathematical seed hash, and field-server ID. This demonstrates how a configured codec path can reduce bandwidth overhead while retaining verification context.",
    color: "#00E5FF",
    icon: Cpu,
    durationMs: 1800,
    phase: 1,
  },
  {
    id: "vg-a",
    label: "VeriGate Gate A",
    sub: "7-layer structural check",
    receipt: "VGA-CR",
    family: "FAM-VG2",
    description: "The payload undergoes a 7-layer structural verification. Gate A inspects schema validity, data types, value ranges, software dependencies, versioning, cryptographic signatures, and temporal sequence. The governance chain halts immediately if any structural anomaly is detected.",
    color: "#00E5FF",
    icon: Layers,
    durationMs: 1700,
    phase: 1,
  },
  {
    id: "vg-b",
    label: "VeriGate Gate B",
    sub: "6-layer semantic check",
    receipt: "VGB-CR",
    family: "FAM-VG2",
    description: "The payload advances to a 6-layer semantic verification. Gate B evaluates intent coherence, contextual binding, adversarial pattern signatures, CRTA replay guard integrity, logic drift thresholds, and provenance assertions. This ensures the behavior is not just structurally sound, but logically safe.",
    color: "#818CF8",
    icon: Shield,
    durationMs: 1800,
    phase: 1,
  },
  {
    id: "governer",
    label: "AI Governer",
    sub: "Agent governance attestation",
    receipt: "GGAV-CR",
    family: "FAM-GGA",
    description: "The Gov^rnd agent governance chain assesses the AI actor initiating the request. It verifies the actor's authorization scope, operational decision bounds, and overall chain authority. An 'agent-watches-agent' receipt is issued, proving the AI acted strictly within its permitted parameters.",
    color: "#F59E0B",
    icon: ShieldCheck,
    durationMs: 1800,
    phase: 1,
  },
  {
    id: "spiderclaw",
    label: "SpiderClaw Relay",
    sub: "Network enforcement · mTLS relay",
    receipt: "SC2VG-CR",
    family: "FAM-SC2",
    description: "The SpiderClaw V2 enforcement node intercepts the payload for network-level validation. Operating over mTLS, it actively blocks unauthorized Command and Control (C2) directives. A relay chain receipt is generated before a single byte of data is permitted to leave the local node.",
    color: "#10B981",
    icon: Network,
    durationMs: 1700,
    phase: 1,
  },
  {
    id: "pi-mesh",
    label: "SovereignPi Mesh",
    sub: "Field node heartbeat · air-gap ready",
    receipt: "PCTHB-CR",
    family: "FAM-PCT",
    description: "SovereignPi field nodes receive the governed payload across the resilient, air-gap-ready sovereign mesh. Each participating node issues a synchronous heartbeat receipt. This binds the specific hardware ID, firmware hash, and chain position, validating the physical routing path.",
    color: "#10B981",
    icon: Radio,
    durationMs: 1700,
    phase: 1,
  },
  {
    id: "evidence",
    label: "Evidence Vault",
    sub: "HMAC-keyed audit record",
    receipt: "EVCC-CR",
    family: "FAM-EVC",
    description: "The Evidence Collection chain seals the transaction into an HMAC-keyed audit record. This tamper-evident log is bound to both the SpiderClaw relay receipt and the Governer attestation. The resulting record is designed for review; legal defensibility depends on the surrounding policy and evidence-handling process.",
    color: "#8B5CF6",
    icon: Database,
    durationMs: 1800,
    phase: 1,
  },
  {
    id: "compliance",
    label: "Compliance Posture Update",
    sub: "CMMC L2 · FedRAMP · NERC CIP",
    receipt: "OICDB-CR",
    family: "FAM-OIC",
    description: "The OTComply Intelligence Hub ingests the verified event and automatically updates the organizational compliance posture. Relevant regulatory controls satisfied by this specific chain transaction are auto-marked, instantly reflecting progress across frameworks like CMMC L2, FedRAMP, and NERC CIP.",
    color: "#3B82F6",
    icon: FileText,
    durationMs: 1800,
    phase: 1,
  },
  {
    id: "legal",
    label: "Secure Law Infrastructure",
    sub: "Legal chain · ABA + NIST bundle",
    receipt: "SLNB-CR",
    family: "FAM-SLI",
    description: "Verified Legal AI dynamically generates a regulatory evidence bundle tailored to this specific decision. This includes an ABA compliance note, a NIST AI RMF mapping, and an EU AI Act category assertion. The legal documentation is cryptographically bound to the transaction chain.",
    color: "#0EA5E9",
    icon: Scale,
    durationMs: 1800,
    phase: 1,
  },
  {
    id: "seal",
    label: "CRTA Root Seal",
    sub: "Chain-of-custody · tamper-evident",
    receipt: "CRTA-CR",
    family: "PCM^RTOS",
    description: "The Cryptographic Root Trust Anchor (CRTA) finalizes the chain. Every generated receipt from initial package installation to the legal evidence bundle is Merkle-bound into a single root hash. This creates one tamper-evident reference for the demonstrated event; reviewers should verify the bundle independently.",
    color: "#00E5FF",
    icon: Lock,
    durationMs: 2000,
    phase: 1,
  },
];

const INSTALL_STAGES = STAGES.filter(s => s.phase === 0);
const CHAIN_STAGES   = STAGES.filter(s => s.phase === 1);
const STAGE_GUIDANCE: Record<string, { say: string; pointTo: string }> = {
  "pkg-install": {
    say: "We begin by establishing software custody. Before anything runs at the edge, the installer checks the package hash and the upstream receipt reference so operators can see which payload entered the environment.",
    pointTo: "Point to PKG-CR. It is the installation event record, not a claim of third-party certification.",
  },
  arcs: {
    say: "Next, the demonstration applies the ARCS self-certification gate. The gate checks the node posture against the configured baseline before the governance package is allowed to continue.",
    pointTo: "Point to the displayed 91/100 result and the 75-point threshold. This is a product self-assessment result for the scenario.",
  },
  "gpos-boot": {
    say: "With the node admitted, we load the operating and policy controls together: the RTOS layer, Zero Trust policy, compression stack, and hardware-attestation record.",
    pointTo: "Point to GPOS-CR as the bootstrap receipt that ties this scenario to a specific node posture.",
  },
  input: {
    say: "Every governed event starts with a named input. We bind the arrival time and a content hash immediately so later reviewers can distinguish this event from a replay or an altered copy.",
    pointTo: "Point to INPUT-CR. It is the first link in the event-specific chain of custody.",
  },
  pcm: {
    say: "The encoder prepares the payload for constrained links while recording the codec parameters used in this demonstration. The objective is efficient transport without losing the ability to verify what was processed.",
    pointTo: "Point to NFSC-CR and the compression label; the receipt records the modeled codec-lock details.",
  },
  "vg-a": {
    say: "Gate A asks whether the payload is structurally admissible: schema, types, signatures, dependencies, versions, and sequencing must all pass before the flow moves ahead.",
    pointTo: "Point to VGA-CR. This receipt marks the structural check, not a blanket approval of downstream behavior.",
  },
  "vg-b": {
    say: "Gate B adds a semantic check. The demonstration evaluates intent, context, provenance, replay controls, and drift indicators so the system is not relying on formatting alone.",
    pointTo: "Point to VGB-CR as the distinct semantic-validation record.",
  },
  governer: {
    say: "Here we govern the actor, not just the data. The scenario checks the AI agent's assigned authority and decision boundaries before allowing the action to proceed.",
    pointTo: "Point to GGAV-CR. It records the modeled authorization and boundary decision for this event.",
  },
  spiderclaw: {
    say: "At the relay boundary, the flow applies network enforcement. The goal is to prevent an unapproved directive from leaving the local control point without a record of the relay decision.",
    pointTo: "Point to SC2VG-CR and the mTLS relay label as the network-boundary evidence in this scenario.",
  },
  "pi-mesh": {
    say: "The delivery path is also part of governance. Each field node contributes a heartbeat record so reviewers can connect the governed event to the route and hardware that received it.",
    pointTo: "Point to PCTHB-CR, which represents the modeled mesh heartbeat and node-route binding.",
  },
  evidence: {
    say: "Now the records are assembled into an evidence entry. The important point is traceability: the event can be reviewed as a linked record instead of a collection of disconnected logs.",
    pointTo: "Point to EVCC-CR as the evidence-vault entry that links the earlier demonstration receipts.",
  },
  compliance: {
    say: "The compliance view translates a verified event into an operational work item. It shows how a program could connect event evidence to its control inventory rather than asking teams to re-enter the same facts manually.",
    pointTo: "Point to OICDB-CR. The later posture panel is an illustrative projection, not an audit determination.",
  },
  legal: {
    say: "For higher-consequence decisions, the flow can assemble a review bundle that maps the event to governance and regulatory references. It is evidence for legal and compliance review, not legal advice.",
    pointTo: "Point to SLNB-CR and the cited reference categories that are bound to this scenario.",
  },
  seal: {
    say: "Finally, the chain is closed with a root seal. The intent is to give reviewers one tamper-evident reference that links the demonstrated receipts in their recorded order.",
    pointTo: "Point to CRTA-CR and the root hash in the receipt panel. Verify the bundle independently before relying on it.",
  },
};

// ─── Compliance posture ───────────────────────────────────────────────────────

const POSTURE_FRAMEWORKS = [
  { id: "cmmc", label: "CMMC L2", before: 71, after: 95.5, color: "#3B82F6", controls: "104 / 110 practices" },
  { id: "nist", label: "NIST CSF 2.0", before: 68, after: 89, color: "#10B981", controls: "82 / 106 subcategories" },
  { id: "zta", label: "Zero Trust Architecture", before: 54, after: 91, color: "#A78BFA", controls: "NIST SP 800-207 aligned" },
  { id: "fedramp", label: "FedRAMP Ready", before: 0, after: 78, color: "#F59E0B", controls: "High baseline controls" },
];

// ─── Cost savings ─────────────────────────────────────────────────────────────

function calcSavings(devices: number, gbPerMonth: number, inferenceCalls: number) {
  const bwSavings   = Math.round(gbPerMonth * devices * 0.82 * 0.12); // 82% compression × $0.12/GB
  const storageSave = Math.round(gbPerMonth * devices * 0.82 * 0.04 * 12 / 12); // annual / 12
  const laborSave   = Math.round(devices * 140); // ~$140/device/month compliance labor
  const inferenceSave = Math.round(inferenceCalls * 0.0008 * 0.31); // 31% fewer tokens via PCM^RTOS
  return { bwSavings, storageSave, laborSave, inferenceSave, total: bwSavings + storageSave + laborSave + inferenceSave };
}

// ─── Types ────────────────────────────────────────────────────────────────────

type StageStatus =
  | "idle"
  | "active"
  | "done"
  | "queued"
  | "failed"
  | "blocked"
  | "skipped"
  | "demo";

interface GovernanceStepReceipt {
  index: number;
  id: string;
  receiptId: string;
  capability: string;
  status: "passed" | "queued" | "degraded" | "failed" | "skipped";
  inputHash: string;
  outputHash: string;
  predecessorHash: string;
  auditId: number | null;
  result: Record<string, unknown>;
  failureReason: string | null;
  replay: { capability: string; runId: string; reason: string } | null;
}

interface GovernanceRunResult {
  contract: "GP-GOVERNANCE-RUN-v1";
  runId: string;
  subject: string;
  operation: string;
  mode: "online" | "offline";
  status: "completed" | "degraded" | "failed";
  startedAt: string;
  finishedAt: string;
  steps: GovernanceStepReceipt[];
  relay: { available: boolean; status: "available" | "queued"; replayable: boolean };
  terminal: {
    sealed: boolean;
    candidateHash: string | null;
    verification: {
      valid: boolean;
      count: number;
      brokenAt: number;
      reason: string;
      truncated: boolean;
    };
    failureReason: string | null;
  };
}
interface Props { open: boolean; onClose: () => void; autoStart?: boolean }

type EvidenceActionState = "idle" | "loading" | "success" | "error";

interface StructuralVerification {
  passed: boolean | null;
  summary: string;
  boundaries: string[];
  failures: string[];
}

const EVIDENCE_STEPS = [
  ["input", "INPUT-CR", "local.input.hash"],
  ["pcm", "NFSC-CR", "local.codec.deflate"],
  ["vg-a", "VGA-CR", "local.verigate.structural"],
  ["vg-b", "VGB-CR", "local.verigate.semantic"],
  ["governer", "GGAV-CR", "local.govrnd.decision"],
  ["spiderclaw", "SC2VG-CR", "local.agent.action-review"],
  ["pi-mesh", "PCTHB-CR", "local.govrnd.dispatch-feedback"],
  ["evidence", "EVCC-CR", "local.evidence.projection"],
  ["compliance", "OICDB-CR", "local.compliance.posture"],
  ["legal", "SLNB-CR", "local.legal.references"],
  ["seal", "CRTA-CR", "local.audit.terminal-verification"],
] as const;

export function governanceEvidenceUrl(runId: string): string {
  return `${getApiBase()}/api/gpcr/governance-runs/${encodeURIComponent(runId)}/export`;
}

export function evidenceDownloadFilename(runId: string): string {
  return `governance-evidence-${runId}.json`;
}

function readableEvidenceError(body: unknown, status: number): string {
  if (body && typeof body === "object") {
    const candidate = body as { message?: unknown; error?: unknown };
    if (typeof candidate.message === "string") return candidate.message;
    if (typeof candidate.error === "string") return candidate.error;
  }
  return `Evidence export returned HTTP ${status}.`;
}

export async function fetchGovernanceEvidence(runId: string): Promise<{ text: string; payload: unknown }> {
  const response = await fetch(governanceEvidenceUrl(runId), {
    credentials: "include",
    headers: apiHeaders(),
  });
  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = JSON.parse(text);
  } catch {
    if (!response.ok) throw new Error(`Evidence export returned HTTP ${response.status}.`);
    throw new Error("Evidence export was not readable JSON.");
  }
  if (!response.ok) throw new Error(readableEvidenceError(payload, response.status));
  return { text, payload };
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value === "boolean" || typeof value === "number" || typeof value === "string") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (typeof value !== "object") throw new Error("unsupported JSON value");
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(",")}}`;
}

async function sha256(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalJson(value));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

function recordOf(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function canonicalEqual(left: unknown, right: unknown): boolean {
  try {
    return canonicalJson(left) === canonicalJson(right);
  } catch {
    return false;
  }
}

export async function verifyGovernanceEvidence(payload: unknown, expectedRunId?: string): Promise<StructuralVerification> {
  const failures: string[] = [];
  const evidence = recordOf(payload);
  const fail = (condition: boolean, message: string) => { if (!condition) failures.push(message); };
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const hashPattern = /^[0-9a-f]{64}$/;
  if (!evidence) {
    return { passed: false, summary: "Export is not a JSON object.", boundaries: [], failures: ["Use an unmodified GP governance evidence JSON export."] };
  }

  const runId = typeof evidence.runId === "string" ? evidence.runId : "";
  fail(evidence.contract === "GP-GOVERNANCE-EVIDENCE/v1", "Contract identifier is invalid.");
  fail(uuidPattern.test(runId), "Run identifier is not a valid UUID v1-v5.");
  fail(!expectedRunId || (uuidPattern.test(expectedRunId) && runId === expectedRunId), "Run identifier does not match the requested run.");
  const request = recordOf(evidence.request);
  fail(Boolean(request) &&
    typeof request!.subject === "string" &&
    typeof request!.operation === "string" &&
    Object.prototype.hasOwnProperty.call(request, "input"),
  "Request must contain string subject/operation fields and its own input property.");

  const receipts = Array.isArray(evidence.receipts) ? evidence.receipts : [];
  fail(receipts.length === EVIDENCE_STEPS.length, "Exactly 11 ordered receipts are required.");
  const receiptIds = new Set<unknown>();
  let predecessor = runId ? await sha256(`governance-proof:${runId}:genesis`) : "";
  for (let index = 0; index < EVIDENCE_STEPS.length; index += 1) {
    const receipt = recordOf(receipts[index]);
    const expected = EVIDENCE_STEPS[index]!;
    if (!receipt) {
      failures.push(`Receipt ${index + 1} is missing or invalid.`);
      continue;
    }
    fail(receipt.step_index === index, `Receipt ${index + 1} has an invalid index.`);
    fail(receipt.step_id === expected[0] && receipt.receipt_id === expected[1] && receipt.capability === expected[2], `Receipt ${index + 1} identity or capability is invalid.`);
    fail(["passed", "queued", "degraded", "failed", "skipped"].includes(String(receipt.status)), `Receipt ${index + 1} has an invalid status.`);
    fail(!receiptIds.has(receipt.receipt_id), `Receipt ID ${String(receipt.receipt_id)} is duplicated.`);
    receiptIds.add(receipt.receipt_id);
    fail(hashPattern.test(String(receipt.input_hash)), `Receipt ${index + 1} input hash syntax is invalid.`);
    fail(hashPattern.test(String(receipt.output_hash)), `Receipt ${index + 1} output hash syntax is invalid.`);
    fail(hashPattern.test(String(receipt.predecessor_hash)), `Receipt ${index + 1} predecessor hash syntax is invalid.`);
    fail(recordOf(receipt.result) !== null, `Receipt ${index + 1} result must be an object.`);
    fail(receipt.failure_reason === null || typeof receipt.failure_reason === "string", `Receipt ${index + 1} failure reason is invalid.`);
    fail(receipt.audit_log_id === null || (Number.isInteger(receipt.audit_log_id) && Number(receipt.audit_log_id) > 0), `Receipt ${index + 1} audit ID is invalid.`);
    fail(receipt.predecessor_hash === predecessor, `Receipt ${index + 1} breaks the predecessor chain.`);
    try {
      fail(receipt.input_hash === await sha256(receipt.input_payload), `Receipt ${index + 1} input commitment does not match.`);
      fail(receipt.output_hash === await sha256(receipt.output_payload), `Receipt ${index + 1} output commitment does not match.`);
    } catch {
      failures.push(`Receipt ${index + 1} contains a non-canonical payload.`);
    }
    const output = recordOf(receipt.output_payload);
    fail(Boolean(output) &&
      output!.runId === runId &&
      output!.receiptId === receipt.receipt_id &&
      output!.status === receipt.status &&
      canonicalEqual(output!.result, receipt.result) &&
      output!.failureReason === receipt.failure_reason,
    `Receipt ${index + 1} output identity or result binding is invalid.`);
    if (typeof receipt.output_hash === "string") predecessor = receipt.output_hash;

    fail(receipt.replay === null || recordOf(receipt.replay) !== null, `Receipt ${index + 1} replay metadata is invalid.`);
    if (receipt.replay !== null) {
      const replay = recordOf(receipt.replay);
      fail(Boolean(replay) &&
        replay!.capability === "relay.replay" &&
        replay!.runId === runId &&
        typeof replay!.reason === "string" &&
        replay!.method === "POST" &&
        replay!.endpoint === `/api/gpcr/governance-runs/${encodeURIComponent(runId)}/replay`,
      `Receipt ${index + 1} replay binding is invalid.`);
    }
  }

  const firstReceipt = recordOf(receipts[0]);
  fail(Boolean(firstReceipt) && canonicalEqual(firstReceipt!.input_payload, evidence.request), "The request does not bind to INPUT-CR.");
  const evidenceReceipt = recordOf(receipts[7]);
  fail(Boolean(evidenceReceipt) && canonicalEqual(evidence.evidenceProjection, evidenceReceipt!.result), "The evidence projection does not bind to EVCC-CR.");

  const sealReceipt = recordOf(receipts[10]);
  const sealResult = recordOf(sealReceipt?.result);
  const requestRecord = request;
  const terminal = recordOf(evidence.terminal);
  fail(Boolean(terminal), "Terminal record is missing or invalid.");
  fail(typeof terminal?.verified === "boolean", "Terminal verified flag must be boolean.");
  fail(terminal?.failureReason === null || typeof terminal?.failureReason === "string", "Terminal failure reason is invalid.");
  fail(typeof terminal?.candidateHash === "string" && hashPattern.test(terminal.candidateHash), "Terminal candidate hash syntax is invalid.");
  if (runId && requestRecord && receipts.length >= 10) {
    try {
      const candidateHash = await sha256({
        runId,
        subject: requestRecord.subject,
        steps: receipts.slice(0, 10).map(item => {
          const receipt = recordOf(item);
          return [receipt?.receipt_id, receipt?.output_hash, receipt?.status];
        }),
      });
      fail(sealResult?.candidateHash === candidateHash && terminal?.candidateHash === candidateHash, "Terminal candidate or seal binding does not match the receipt chain.");
      fail(sealResult?.stream === `governance-proof:${runId}`, "Terminal seal stream is not bound to the run.");
    } catch {
      failures.push("Terminal candidate contains non-canonical values.");
    }
  } else {
    failures.push("Terminal candidate cannot be recomputed.");
  }

  const statuses = receipts.map(item => recordOf(item)?.status);
  const everyAuditIdFinalized = receipts.every(item => {
    const auditId = recordOf(item)?.audit_log_id;
    return Number.isInteger(auditId) && Number(auditId) > 0;
  });
  const sealAuditId = sealReceipt?.audit_log_id;
  const sealStructurallyValid =
    sealReceipt?.status === "passed" &&
    Number.isInteger(sealAuditId) &&
    Number(sealAuditId) > 0 &&
    everyAuditIdFinalized &&
    terminal?.verified === true;
  const hasQueued = statuses.some(status => status === "queued" || status === "degraded");
  const expectedStatus = sealStructurallyValid ? hasQueued ? "degraded" : "completed" : "failed";
  fail(evidence.status === expectedStatus, "Run status is inconsistent with receipt and terminal semantics.");
  if (evidence.status === "completed" || evidence.status === "degraded") {
    fail(everyAuditIdFinalized, "Completed or degraded runs require positive audit IDs for every receipt.");
    fail(terminal?.verified === true, "Completed or degraded runs require a verified terminal.");
    fail(terminal?.failureReason === null, "Completed or degraded runs cannot have a terminal failure reason.");
  }
  if (evidence.status === "completed") fail(statuses.every(status => status === "passed"), "A completed run must contain only passed receipts.");
  if (evidence.status === "degraded") fail(hasQueued && !statuses.some(status => status === "failed" || status === "skipped"), "A degraded run must contain queued work without failed or skipped receipts.");

  const relay = recordOf(evidence.relay);
  fail(Boolean(relay) && (relay!.state === "available" || relay!.state === "queued"), "Relay state is invalid.");
  const boundaries = recordOf(evidence.trustBoundaries);
  fail(Boolean(boundaries) &&
    boundaries!.structuralOnly === true &&
    boundaries!.provenanceAuthenticated === false &&
    boundaries!.auditHmacVerifiedOffline === false &&
    boundaries!.hardwareRooted === false &&
    boundaries!.legalConclusion === false &&
    boundaries!.complianceCertification === false,
  "Trust boundary flags are missing or unsafe.");

  const timestamps = recordOf(evidence.timestamps);
  const startedAt = typeof timestamps?.startedAt === "string" ? Date.parse(timestamps.startedAt) : NaN;
  const finishedAt = typeof timestamps?.finishedAt === "string" ? Date.parse(timestamps.finishedAt) : NaN;
  fail(Number.isFinite(startedAt) && Number.isFinite(finishedAt) && startedAt <= finishedAt, "Run timestamps are invalid or out of order.");

  const { exportDigest, ...digestPayload } = evidence;
  try {
    fail(typeof exportDigest === "string" && exportDigest === await sha256(digestPayload), "Export digest does not match the canonical export.");
  } catch {
    failures.push("Export contains non-canonical values.");
  }

  return {
    passed: failures.length === 0,
    summary: failures.length === 0
      ? "Browser recomputation found the export structurally consistent."
      : `Browser recomputation found ${failures.length} structural issue${failures.length === 1 ? "" : "s"}.`,
    boundaries: ["structural consistency only", "origin and signer authenticity not established", "audit HMAC not verified offline"],
    failures,
  };
}

// ─── Component ────────────────────────────────────────────────────────────────

export function GovernanceFlowModal({ open, onClose, autoStart }: Props) {
  const [statuses, setStatuses]     = useState<Record<string, StageStatus>>({});
  const [running, setRunning]       = useState(false);
  const [done, setDone]             = useState(false);
  const [activeIdx, setActiveIdx]   = useState(-1);
  const [copied, setCopied]         = useState(false);
  const [postureVisible, setPostureVisible] = useState(false);
  const [run, setRun]               = useState<GovernanceRunResult | null>(null);
  const [runError, setRunError]     = useState<string | null>(null);
  const [accessStatus, setAccessStatus] = useState<401 | 403 | null>(null);
  const [downloadState, setDownloadState] = useState<EvidenceActionState>("idle");
  const [evidenceAction, setEvidenceAction] = useState<"download" | "verify" | null>(null);
  const [evidenceError, setEvidenceError] = useState<string | null>(null);
  const [structuralVerification, setStructuralVerification] = useState<StructuralVerification | null>(null);
  // cost savings sliders
  const [devices, setDevices]       = useState(25);
  const [gbPerMonth, setGbPerMonth] = useState(500);
  const [inferenceCalls, setInferenceCalls] = useState(50000);
  const chainRef    = useRef<HTMLDivElement>(null);
  const abortRef    = useRef<AbortController | null>(null);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStatuses({});
    setRunning(false);
    setDone(false);
    setActiveIdx(-1);
    setCopied(false);
    setPostureVisible(false);
    setRun(null);
    setRunError(null);
    setAccessStatus(null);
    setDownloadState("idle");
    setEvidenceAction(null);
    setEvidenceError(null);
    setStructuralVerification(null);
  }, []);

  const runProof = useCallback(async () => {
    reset();
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setActiveIdx(INSTALL_STAGES.length);
    setStatuses({
      ...Object.fromEntries(INSTALL_STAGES.map(stage => [stage.id, "demo" as const])),
      [CHAIN_STAGES[0]!.id]: "active",
    });

    try {
      const response = await fetch(`${getApiBase()}/api/gpcr/governance-run`, {
        method: "POST",
        credentials: "include",
        headers: apiHeaders(),
        signal: controller.signal,
        body: JSON.stringify({
          subject: "DOE facility governance demonstration",
          operation: "governed-decision",
          input: { source: "governance-operations", execution: "offline-proof" },
        }),
      });
      const body = await response.json().catch(() => null) as GovernanceRunResult | { error?: string; message?: string } | null;
      if (response.status === 401 || response.status === 403) {
        setAccessStatus(response.status);
        throw new Error(response.status === 401
          ? "Sign in before running the governance proof. The request was rejected before an operational run could start."
          : "This session is not authorized to run the governance proof. No operational completion is claimed.");
      }
      if (!body || !("contract" in body) || body.contract !== "GP-GOVERNANCE-RUN-v1" ||
          (!response.ok && response.status !== 422)) {
        const detail = body && "message" in body
          ? body.message
          : body && "error" in body
            ? body.error
            : `governance-run returned HTTP ${response.status}`;
        throw new Error(detail || "governance-run did not return a proof contract");
      }
      const proof = body as GovernanceRunResult;
      if (!response.ok && proof.status !== "failed")
        throw new Error("The backend response status contradicts the returned proof. No operational completion is claimed.");

      const statusMap: Record<string, StageStatus> = Object.fromEntries(
        INSTALL_STAGES.map(stage => [stage.id, "demo" as const]),
      );
      for (const step of proof.steps) {
        statusMap[step.id] =
          step.status === "passed"
            ? "done"
            : step.status === "queued" || step.status === "degraded"
              ? "queued"
              : step.status;
      }
      setStatuses(statusMap);
      setRun(proof);
      const hasFailedLocalStep = proof.steps.some(
        step => step.status === "failed" || step.status === "skipped",
      );
      const proven =
        proof.status !== "failed" &&
        proof.terminal.sealed &&
        proof.terminal.verification.valid &&
        !hasFailedLocalStep;
      setDone(proven);
      const firstIssue = proof.steps.findIndex(step => step.status !== "passed");
      setActiveIdx(
        firstIssue >= 0
          ? INSTALL_STAGES.length + firstIssue
          : STAGES.length - 1,
      );
      setPostureVisible(
        proof.steps.some(step => step.id === "compliance" && step.status === "passed"),
      );
      if (!proven) {
        setRunError(
          proof.terminal.failureReason ??
            "The local proof completed without a terminally verified CRTA result.",
        );
      }
      queueMicrotask(() => {
        if (chainRef.current) {
          chainRef.current.scrollTop = chainRef.current.scrollHeight;
        }
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setRunError(
        error instanceof Error ? error.message : "Local governance proof failed",
      );
      setStatuses(current => ({
        ...current,
        [CHAIN_STAGES[0]!.id]: "blocked",
      }));
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setRunning(false);
    }
  }, [reset]);

  useEffect(() => {
    if (!open) return;
    const fn = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [open, onClose]);

  useEffect(() => {
    if (open && autoStart && !running && !run && !runError) void runProof();
  }, [open, autoStart, running, run, runError, runProof]);

  useEffect(() => {
    if (!open) reset();
  }, [open, reset]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const recordedSteps = run?.steps ?? [];
  const allStepReceiptsPassed =
    recordedSteps.length === CHAIN_STAGES.length &&
    recordedSteps.every(step => step.status === "passed");
  const runFinalizationFailed = Boolean(
    run && run.status === "failed" && allStepReceiptsPassed,
  );
  const savings = calcSavings(devices, gbPerMonth, inferenceCalls);
  const currentStage = activeIdx >= 0
    ? STAGES[activeIdx]
    : run
      ? STAGES[STAGES.length - 1]
      : null;
  const stageGuidance = currentStage ? STAGE_GUIDANCE[currentStage.id] : null;
  const hasRun = Boolean(run || runError);
  const downloadEvidence = useCallback(async () => {
    if (!run) return;
    setDownloadState("loading");
    setEvidenceAction("download");
    setEvidenceError(null);
    try {
      const { text } = await fetchGovernanceEvidence(run.runId);
      const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = evidenceDownloadFilename(run.runId);
      anchor.click();
      URL.revokeObjectURL(url);
      setDownloadState("success");
    } catch (error) {
      setEvidenceError(error instanceof Error ? error.message : "Evidence download failed.");
      setDownloadState("error");
    }
  }, [run]);
  const verifyEvidence = useCallback(async () => {
    if (!run) return;
    setEvidenceError(null);
    setStructuralVerification(null);
    setDownloadState("loading");
    setEvidenceAction("verify");
    try {
      const { payload } = await fetchGovernanceEvidence(run.runId);
      setStructuralVerification(await verifyGovernanceEvidence(payload, run.runId));
      setDownloadState("success");
    } catch (error) {
      setEvidenceError(error instanceof Error ? error.message : "Evidence verification failed.");
      setDownloadState("error");
    }
  }, [run]);

  if (!open) return null;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex flex-col overflow-hidden"
          style={{ background: "rgba(5,15,30,0.98)" }}
        >
          {/* ── Header ── */}
          <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center"
                style={{ background: "rgba(0,229,255,0.12)", border: "1px solid rgba(0,229,255,0.3)" }}>
                <GitMerge className="w-4 h-4 text-primary" />
              </div>
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest" style={{ color: "#00E5FF80" }}>
                  Guardian Posse™ · Sovereign AI Governance Package
                </div>
                <h2 className="text-lg font-bold text-white leading-tight">
                  Governance Flow — Offline Proof
                </h2>
              </div>
              {run && (
                <motion.div
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold"
                  style={{
                    background: done ? "rgba(52,211,153,0.12)" : "rgba(245,158,11,0.12)",
                    border: `1px solid ${done ? "rgba(52,211,153,0.35)" : "rgba(245,158,11,0.35)"}`,
                    color: done ? "#34D399" : "#F59E0B",
                  }}
                >
                  {done ? <CheckCircle2 className="w-3 h-3" /> : <Activity className="w-3 h-3" />}
                  {done
                    ? run.status === "degraded"
                      ? "LOCAL CRTA PROVEN · relay queued"
                      : "PROVEN · terminal verification"
                    : runFinalizationFailed
                      ? "FAILED · run finalization"
                      : `${run.status.toUpperCase()} · backend run`}
                </motion.div>
              )}
            </div>
            <div className="flex items-center gap-2">
              {done && (
                <button
                  onClick={() => {
                    const url = new URL(window.location.href);
                    url.searchParams.set("governanceProof", run?.runId ?? "");
                    navigator.clipboard.writeText(url.toString()).then(() => {
                      setCopied(true); setTimeout(() => setCopied(false), 2000);
                    });
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all border"
                  style={{ background: "rgba(0,229,255,0.06)", borderColor: "rgba(0,229,255,0.3)", color: "#00E5FF" }}
                >
                  {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copied ? "Copied!" : "Share link"}
                </button>
              )}
              {!running && (
                <button
                  onClick={runProof}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-bold transition-all"
                  style={{
                    background: hasRun ? "rgba(255,255,255,0.08)" : "linear-gradient(135deg,#0ea5e9,#00E5FF)",
                    color: hasRun ? "rgba(255,255,255,0.6)" : "#071929",
                  }}
                >
                  {hasRun ? <RotateCcw className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {hasRun ? "Run Again" : "Run Offline Proof"}
                </button>
              )}
              {running && (
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-primary/30 text-xs font-mono text-primary">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                  Executing local contract…
                </div>
              )}
              <button onClick={() => { abortRef.current?.abort(); onClose(); }} className="p-2 rounded-lg hover:bg-white/8 text-white/40 hover:text-white transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* ── Body: 2-column ── */}
          <div
            data-testid="governance-flow-body"
            className="flex-1 overflow-hidden flex flex-col xl:flex-row min-h-0"
          >

            {/* Left: Stages + post-completion demo */}
            <div
              data-testid="governance-flow-stages"
              className="flex-1 min-w-0 overflow-y-auto px-4 md:px-6 py-5 min-h-0 space-y-6"
            >

              {/* Pre-run hero */}
              {!running && !hasRun && (
                <div className="flex flex-col items-center justify-center py-12 gap-5 text-center">
                  <div className="relative">
                    <div className="w-20 h-20 rounded-2xl flex items-center justify-center"
                      style={{ background: "linear-gradient(135deg,rgba(0,229,255,0.12),rgba(167,139,250,0.12))", border: "1px solid rgba(0,229,255,0.2)" }}>
                      <Package className="w-9 h-9" style={{ color: "#00E5FF" }} />
                    </div>
                    <motion.div animate={{ scale: [1, 1.15, 1] }} transition={{ duration: 2, repeat: Infinity }}
                      className="absolute inset-0 rounded-2xl"
                      style={{ boxShadow: "0 0 32px rgba(0,229,255,0.15)", pointerEvents: "none" }} />
                  </div>
                  <div>
                    <p className="text-xl font-bold text-white mb-2">Run the local governance proof</p>
                    <p className="text-base text-slate-200 max-w-2xl leading-relaxed">
                      The backend will execute the {CHAIN_STAGES.length}-step governance contract, record linked input/output receipts, and verify the terminal audit seal. The three installation controls remain visible as demonstration references; they are not reported as operationally executed by this run.
                    </p>
                  </div>
                  <div className="grid w-full max-w-2xl gap-3 text-left md:grid-cols-3">
                    {[
                       { title: "Execute locally", body: "Each operational step calls a local backend capability. No browser timer can issue a receipt." },
                       { title: "Queue honestly", body: "Relay-dependent work remains queued and replayable when the customer installation is offline." },
                       { title: "Verify terminally", body: "PROVEN appears only when the backend run and its run-scoped terminal chain verification both succeed." },
                    ].map(({ title, body }) => (
                      <div key={title} className="rounded-xl border border-white/15 bg-white/[0.03] p-4">
                        <p className="text-sm font-bold text-white">{title}</p>
                        <p className="mt-1.5 text-sm leading-relaxed text-slate-300">{body}</p>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5 justify-center mt-2">
                    {["PKG-CR","ARCSD-CR","GPOS-CR","INPUT-CR","NFSC-CR","VGA-CR","VGB-CR","GGAV-CR","SC2VG-CR","PCTHB-CR","EVCC-CR","OICDB-CR","SLNB-CR","CRTA-CR"].map(r => (
                      <span key={r} className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded border border-white/10 text-white/50">{r}</span>
                    ))}
                  </div>
                  <button
                    onClick={runProof}
                    className="flex items-center gap-2 px-7 py-3 rounded-xl text-sm font-bold"
                    style={{ background: "linear-gradient(135deg,#0ea5e9,#00E5FF)", color: "#071929" }}
                  >
                    <Play className="w-4 h-4" />
                    Run Offline Governance Proof
                  </button>
                </div>
              )}

              {/* Stages */}
              {(running || hasRun) && (
                <div className="space-y-4 max-w-3xl mx-auto">
                  {runError && (
                    <div role="alert" className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-100">
                      <div className="font-bold">{accessStatus === 401 ? "Sign in required" : accessStatus === 403 ? "Access not granted" : "Operational proof not established"}</div>
                      <div className="mt-1 text-amber-100/80">{runError}</div>
                      {!run && <p className="mt-2 text-xs text-amber-100/80">No backend operational receipt was received. The simulator has stopped; it will not retry automatically.</p>}
                      {accessStatus === 401 && (
                        <a className="mt-3 inline-block rounded-lg border border-amber-300/50 px-3 py-2 font-semibold text-amber-100 underline"
                          href={`${import.meta.env.BASE_URL.replace(/\/$/, "")}/sign-in?redirect_url=${encodeURIComponent(window.location.pathname + window.location.search)}`}>
                          Sign in to run governance proof
                        </a>
                      )}
                    </div>
                  )}
                  {currentStage && stageGuidance && (
                    <motion.section
                      key={currentStage.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      aria-live="polite"
                      className="rounded-2xl border p-5"
                      style={{ background: `${currentStage.color}10`, borderColor: `${currentStage.color}55` }}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold uppercase tracking-[0.16em]" style={{ color: currentStage.color }}>
                          Operational step {Math.max(1, activeIdx - INSTALL_STAGES.length + 1)} of {CHAIN_STAGES.length}
                        </span>
                        <span className="rounded border px-2 py-0.5 text-xs font-mono font-bold text-white/90" style={{ borderColor: `${currentStage.color}55` }}>
                          {currentStage.receipt}
                        </span>
                      </div>
                      <h3 className="mt-2 text-xl font-bold text-white">{currentStage.label}</h3>
                      <div className="mt-4 grid gap-4 md:grid-cols-2">
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wider text-white/70">Stage overview</p>
                          <p className="mt-1.5 text-sm leading-6 text-slate-100">{stageGuidance.say}</p>
                        </div>
                        <div className="border-t border-white/15 pt-4 md:border-l md:border-t-0 md:pl-4 md:pt-0">
                          <p className="text-xs font-bold uppercase tracking-wider text-white/70">Evidence on screen</p>
                          <p className="mt-1.5 text-sm leading-6 text-slate-100">{stageGuidance.pointTo}</p>
                        </div>
                      </div>
                    </motion.section>
                  )}

                  {/* Phase 0: Install */}
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded"
                        style={{ background: "rgba(167,139,250,0.12)", color: "#A78BFA", border: "1px solid rgba(167,139,250,0.25)" }}>
                        Demo reference — Installation prerequisites not executed
                      </span>
                      <div className="flex-1 h-px" style={{ background: "rgba(167,139,250,0.15)" }} />
                    </div>
                    <div className="space-y-2">
                      {INSTALL_STAGES.map(stage => <StageRow key={stage.id} stage={stage} status={statuses[stage.id] ?? "idle"} />)}
                    </div>
                  </div>

                  {/* Phase 1: Chain */}
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded"
                        style={{ background: "rgba(0,229,255,0.08)", color: "#00E5FF", border: "1px solid rgba(0,229,255,0.2)" }}>
                        Phase 1 — Governance Chain
                      </span>
                      <div className="flex-1 h-px" style={{ background: "rgba(0,229,255,0.10)" }} />
                    </div>
                    <div className="space-y-2">
                      {CHAIN_STAGES.map(stage => (
                        <StageRow
                          key={stage.id}
                          stage={stage}
                          status={statuses[stage.id] ?? "idle"}
                          step={run?.steps.find(receipt => receipt.id === stage.id)}
                          failureDetail={stage.id === CHAIN_STAGES[0]!.id && !run ? runError ?? undefined : undefined}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* ── Post-completion demo ───────────────────────────────────── */}
              <AnimatePresence>
                {postureVisible && (
                  <>
                    {/* Compliance Posture Dashboard */}
                    <motion.div
                      initial={{ opacity: 0, y: 24 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.5 }}
                      className="max-w-3xl mx-auto rounded-2xl border overflow-hidden"
                      style={{ borderColor: "rgba(59,130,246,0.3)", background: "rgba(59,130,246,0.04)" }}
                    >
                      <div className="px-5 py-4 border-b flex items-center gap-3" style={{ borderColor: "rgba(59,130,246,0.2)" }}>
                        <BarChart3 className="w-4 h-4" style={{ color: "#3B82F6" }} />
                        <div>
                          <div className="text-xs font-bold text-white">Compliance Posture — Scenario Projection</div>
                          <div className="text-[11px] text-blue-300/80 mt-0.5">
                            Illustrative projection from the OICDB-CR scenario · validate controls in the system of record
                          </div>
                        </div>
                        <span className="ml-auto text-[10px] font-mono px-2 py-0.5 rounded-full"
                          style={{ background: "rgba(52,211,153,0.1)", color: "#34D399", border: "1px solid rgba(52,211,153,0.3)" }}>
                          SCENARIO
                        </span>
                      </div>
                      <div className="p-5 space-y-5">
                        {POSTURE_FRAMEWORKS.map((fw, idx) => (
                          <PostureBar key={fw.id} fw={fw} delay={idx * 200} />
                        ))}
                        <div className="pt-3 border-t grid grid-cols-3 gap-3" style={{ borderColor: "rgba(255,255,255,0.06)" }}>
                          {[
                            { label: "Controls Mapped", value: "127", note: "in this scenario" },
                            { label: "Audit Evidence", value: "11 receipts", note: "backend-issued" },
                            { label: "Posture Drift", value: "0 items", note: "modeled only" },
                          ].map(({ label, value, note }) => (
                            <div key={label} className="rounded-lg p-3 text-center" style={{ background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.06)" }}>
                              <div className="text-lg font-bold text-white">{value}</div>
                              <div className="text-[11px] font-semibold text-white/80 mt-1">{label}</div>
                              <div className="text-[10px] text-white/50 mt-0.5">{note}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </motion.div>

                    {/* Cost Savings Configurator */}
                    <motion.div
                      initial={{ opacity: 0, y: 24 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.5, delay: 0.2 }}
                      className="max-w-3xl mx-auto rounded-2xl border overflow-hidden"
                      style={{ borderColor: "rgba(16,185,129,0.3)", background: "rgba(16,185,129,0.03)" }}
                    >
                      <div className="px-5 py-4 border-b flex items-center gap-3" style={{ borderColor: "rgba(16,185,129,0.2)" }}>
                        <Sliders className="w-4 h-4" style={{ color: "#10B981" }} />
                        <div>
                          <div className="text-xs font-bold text-white">Modeled Savings Configurator</div>
                          <div className="text-[11px] text-emerald-400/80 mt-0.5">
                            Planning estimate from PCM^RTOS compression · Compliance automation · AI efficiency
                          </div>
                        </div>
                      </div>
                      <div className="p-5 space-y-5">
                        {/* Sliders */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          <SliderField
                            label="Governed Devices"
                            value={devices}
                            min={5} max={500} step={5}
                            display={`${devices} nodes`}
                            onChange={setDevices}
                            color="#10B981"
                          />
                          <SliderField
                            label="Data / Month (GB)"
                            value={gbPerMonth}
                            min={50} max={5000} step={50}
                            display={`${gbPerMonth} GB`}
                            onChange={setGbPerMonth}
                            color="#3B82F6"
                          />
                          <SliderField
                            label="AI Inference Calls / Mo"
                            value={inferenceCalls}
                            min={1000} max={500000} step={1000}
                            display={`${(inferenceCalls / 1000).toFixed(0)}k calls`}
                            onChange={setInferenceCalls}
                            color="#A78BFA"
                          />
                        </div>
                        {/* Savings breakdown */}
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                          {[
                            { label: "Bandwidth Savings", value: savings.bwSavings, color: "#00E5FF", note: "82% PCM^RTOS compression" },
                            { label: "Storage Reduction", value: savings.storageSave, color: "#3B82F6", note: "Compressed footprint" },
                            { label: "Compliance Labor", value: savings.laborSave, color: "#10B981", note: "Auto-marking controls" },
                            { label: "AI Token Efficiency", value: savings.inferenceSave, color: "#A78BFA", note: "31% fewer tokens" },
                          ].map(({ label, value, color, note }) => (
                            <motion.div
                              key={label}
                              animate={{ opacity: 1 }}
                              className="rounded-xl p-3 text-center"
                              style={{ background: `${color}08`, border: `1px solid ${color}25` }}
                            >
                              <div className="text-sm font-bold" style={{ color }}>
                                ${value.toLocaleString()}<span className="text-[10px] text-white/40 ml-0.5">/mo</span>
                              </div>
                              <div className="text-[11px] font-semibold text-white/90 mt-1 leading-tight">{label}</div>
                              <div className="text-[10px] text-white/60 mt-1 leading-tight">{note}</div>
                            </motion.div>
                          ))}
                        </div>
                        {/* Total ROI */}
                        <div className="rounded-xl p-4 flex items-center justify-between"
                          style={{ background: "linear-gradient(135deg,rgba(16,185,129,0.08),rgba(0,229,255,0.08))", border: "1px solid rgba(16,185,129,0.25)" }}>
                          <div>
                            <div className="text-xs text-emerald-400/80 font-semibold uppercase tracking-wider">Modeled Monthly Savings</div>
                            <div className="text-2xl font-bold text-white mt-1">
                              ${savings.total.toLocaleString()}
                              <span className="text-sm font-normal text-white/50 ml-1">/ month</span>
                            </div>
                            <div className="text-[11px] text-emerald-300/70 mt-1.5 font-medium">
                              ≈ ${(savings.total * 12).toLocaleString()} / year · {devices} governed nodes · validate local rates
                            </div>
                          </div>
                          <div className="text-right">
                            <TrendingDown className="w-10 h-10 ml-auto mb-1" style={{ color: "#34D399" }} />
                            <div className="text-[10px] font-mono text-white/30">scenario estimate</div>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>

            {/* Right: Receipt chain */}
            <div
              data-testid="governance-flow-receipts"
              className="h-[42vh] min-h-[18rem] w-full border-t border-white/10 flex flex-col shrink-0 xl:h-auto xl:min-h-0 xl:w-88 xl:border-t-0 xl:border-l"
            >
              <div className="px-4 py-3 border-b border-white/10 shrink-0">
                <div className="text-[10px] font-mono font-semibold uppercase tracking-widest text-white/50 mb-0.5">
                   Governance Run Receipts
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-white">
                    {recordedSteps.length} / {CHAIN_STAGES.length} step receipts recorded
                    {allStepReceiptsPassed ? " · all step checks passed" : ""}
                  </span>
                  {running && <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />}
                </div>
                <div className="mt-2 h-1 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
                  <motion.div
                    className="h-full rounded-full"
                    style={{ background: "linear-gradient(90deg,#A78BFA,#0ea5e9,#00E5FF)" }}
                    animate={{ width: `${(recordedSteps.length / CHAIN_STAGES.length) * 100}%` }}
                    transition={{ duration: 0.4 }}
                  />
                </div>
              </div>

              {/* Phase labels in receipt */}
              <div ref={chainRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-1 min-h-0">
                {recordedSteps.length > 0 && (
                  <div className="text-[10px] font-bold font-mono uppercase tracking-widest text-white/40 mb-1 pt-2">
                    Backend contract — operational
                  </div>
                )}
                <AnimatePresence>
                  {recordedSteps.map((step, i) => {
                    const stage = CHAIN_STAGES.find(candidate => candidate.id === step.id);
                    return stage
                      ? <ReceiptRow key={step.id} stage={stage} step={step} idx={i} />
                      : null;
                  })}
                </AnimatePresence>

                {recordedSteps.length === 0 && !running && (
                  <div className="text-center py-8 text-white/20 text-xs font-mono">Backend receipts will appear here</div>
                )}
              </div>

              {/* Backend terminal seal */}
              {run && (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4 }}
                  className="mx-3 mb-3 rounded-xl border p-4 shrink-0 space-y-3"
                  style={{
                    borderColor: done ? "rgba(52,211,153,0.35)" : "rgba(245,158,11,0.35)",
                    background: done ? "rgba(52,211,153,0.05)" : "rgba(245,158,11,0.05)",
                  }}
                >
                  <div className="flex items-center gap-2">
                    <Lock className="w-4 h-4" style={{ color: done ? "#34D399" : "#F59E0B" }} />
                    <span className="text-xs font-bold" style={{ color: done ? "#34D399" : "#F59E0B" }}>
                      {done
                        ? run.status === "degraded"
                          ? "Terminal seal — LOCAL PROOF VERIFIED"
                          : "Terminal seal — PROVEN"
                        : "Terminal seal — NOT PROVEN"}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {[
                      { label: "receipts recorded", value: `${recordedSteps.length} / ${CHAIN_STAGES.length}` },
                      { label: "backend run", value: run.status },
                      { label: "chain integrity", value: run.terminal.verification.valid ? "verified" : "not verified" },
                      { label: "relay work", value: run.relay.available ? "available" : "queued / replayable" },
                      { label: "execution mode", value: run.mode },
                    ].map(({ label, value }) => (
                      <div key={label} className="flex justify-between text-[11px]">
                        <span className="text-white/60">{label}</span>
                        <span className="font-bold" style={{ color: done ? "#34D399" : "#F59E0B" }}>{value}</span>
                      </div>
                    ))}
                  </div>
                  {/* Root hash */}
                  <div className="rounded-lg p-2.5" style={{ background: "rgba(0,0,0,0.3)", border: "1px solid rgba(255,255,255,0.06)" }}>
                    <div className="text-[10px] font-mono font-semibold text-white/40 uppercase tracking-widest mb-1">
                      Terminal candidate · {run.finishedAt.slice(0, 19)}Z
                    </div>
                    <div className="text-[11px] font-mono text-white/70 break-all leading-relaxed">
                      {run.terminal.candidateHash ?? "No terminal candidate produced"}
                    </div>
                    {run.terminal.failureReason && (
                      <div className="mt-2 text-[10px] leading-relaxed text-amber-300">
                        Run failure · {run.terminal.failureReason}
                      </div>
                    )}
                    {!run.terminal.verification.valid && (
                      <div className="mt-2 text-[10px] leading-relaxed text-amber-300">
                        Verification · {run.terminal.verification.reason}
                      </div>
                    )}
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <button
                      data-testid="button-download-governance-evidence"
                      onClick={() => void downloadEvidence()}
                      disabled={downloadState === "loading"}
                      className="flex items-center justify-center gap-1.5 py-2 rounded-lg text-[10px] font-mono font-bold transition-all hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-60"
                      style={{ background: "rgba(0,229,255,0.08)", color: "#00E5FF", border: "1px solid rgba(0,229,255,0.2)" }}
                    >
                      <Download className="w-3 h-3" />
                      {downloadState === "loading" && evidenceAction === "download" ? "Downloading…" : "Download evidence JSON"}
                    </button>
                    <button
                      data-testid="button-verify-governance-evidence"
                      onClick={() => void verifyEvidence()}
                      disabled={downloadState === "loading"}
                      className="flex items-center justify-center gap-1.5 py-2 rounded-lg text-[10px] font-mono font-bold transition-all hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-60"
                      style={{ background: "rgba(167,139,250,0.1)", color: "#C4B5FD", border: "1px solid rgba(167,139,250,0.3)" }}
                    >
                      <ShieldCheck className="w-3 h-3" />
                      {downloadState === "loading" && evidenceAction === "verify" ? "Verifying…" : "Verify exported evidence"}
                    </button>
                  </div>
                  <p data-testid="text-evidence-verification-boundary" className="text-[10px] leading-relaxed text-white/45">
                    Offline review checks only the export&apos;s embedded structural report and boundaries. Authenticated provenance is unavailable; HMAC is not verified offline.
                  </p>
                  {downloadState === "success" && evidenceAction === "download" && (
                    <p data-testid="status-evidence-download-success" className="text-[10px] text-emerald-300">
                      Evidence JSON downloaded for independent review.
                    </p>
                  )}
                  {evidenceError && (
                    <div data-testid="status-evidence-action-error" role="alert" className="rounded-lg border border-red-400/30 bg-red-400/10 p-2 text-[10px] leading-relaxed text-red-200">
                      Evidence action failed · {evidenceError} Check access to this run and retry.
                    </div>
                  )}
                  {structuralVerification && (
                    <div
                      data-testid="status-evidence-structural-verification"
                      className="rounded-lg border p-2.5 text-[10px] leading-relaxed"
                      style={{
                        borderColor: structuralVerification.passed === true ? "rgba(52,211,153,0.35)" : structuralVerification.passed === false ? "rgba(248,113,113,0.4)" : "rgba(245,158,11,0.35)",
                        background: structuralVerification.passed === true ? "rgba(52,211,153,0.06)" : structuralVerification.passed === false ? "rgba(248,113,113,0.06)" : "rgba(245,158,11,0.06)",
                        color: structuralVerification.passed === true ? "#A7F3D0" : structuralVerification.passed === false ? "#FECACA" : "#FDE68A",
                      }}
                    >
                      <div className="font-bold">
                        Structural {structuralVerification.passed === true ? "PASS" : structuralVerification.passed === false ? "FAIL" : "UNAVAILABLE"} · offline export review
                      </div>
                      <p>{structuralVerification.summary}</p>
                      {structuralVerification.boundaries.length > 0 && (
                        <p>Boundaries: {structuralVerification.boundaries.join(" · ")}</p>
                      )}
                      {structuralVerification.failures.length > 0 && (
                        <p>
                          Actionable failures: {structuralVerification.failures.slice(0, 4).join(" · ")}
                          {structuralVerification.failures.length > 4 ? ` · +${structuralVerification.failures.length - 4} more` : ""}
                        </p>
                      )}
                      <p className="mt-1 text-white/60">Authenticated provenance unavailable. HMAC not verified offline.</p>
                    </div>
                  )}
                </motion.div>
              )}
            </div>
          </div>

          {/* ── Footer ── */}
          <div className="px-6 py-3 border-t border-white/10 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-4 flex-wrap">
              {[
                { color: "#A78BFA", label: "Package Install · ARCS · GP OS" },
                { color: "#00E5FF", label: "PCM^RTOS · VeriGate" },
                { color: "#10B981", label: "SpiderClaw · SovereignPi" },
                { color: "#3B82F6", label: "Evidence · Compliance · Legal" },
              ].map(({ color, label }) => (
                <div key={label} className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: color }} />
                  <span className="text-[10px] font-mono text-white/60">{label}</span>
                </div>
              ))}
            </div>
            <div className="text-[10px] font-mono text-white/40">
              Guardian Posse™ · 3 demo references · {CHAIN_STAGES.length} backend receipts
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ─── Stage row ────────────────────────────────────────────────────────────────

function StageRow({
  stage,
  status,
  step,
  failureDetail,
}: {
  stage: Stage;
  status: StageStatus;
  step?: GovernanceStepReceipt;
  failureDetail?: string;
}) {
  const isActive = status === "active";
  const isDone   = status === "done";
  const isDemo   = status === "demo";
  const isQueued = status === "queued";
  const isFailed = status === "failed";
  const isSkipped = status === "skipped";
  const isBlocked = status === "blocked";
  const isVisible = status !== "idle";
  const Icon     = stage.icon;

  return (
    <motion.div
      initial={{ opacity: 0, x: -12 }}
      animate={{ opacity: status === "idle" ? 0.3 : isDemo ? 0.68 : 1, x: 0 }}
      transition={{ duration: 0.3 }}
      className="rounded-xl border transition-all duration-300 p-3"
      style={{
        borderColor: isFailed ? "rgba(248,113,113,0.55)" : isQueued || isBlocked ? "rgba(245,158,11,0.45)" : isActive ? stage.color : isDone ? `${stage.color}35` : "rgba(255,255,255,0.06)",
        backgroundColor: isFailed ? "rgba(248,113,113,0.06)" : isQueued || isBlocked ? "rgba(245,158,11,0.05)" : isActive ? `${stage.color}10` : isDone ? `${stage.color}05` : "transparent",
        boxShadow: isActive ? `0 0 20px ${stage.color}20` : undefined,
      }}
    >
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-all"
          style={{
            backgroundColor: isVisible ? `${stage.color}18` : "rgba(255,255,255,0.03)",
            border: `1px solid ${isVisible ? stage.color : "rgba(255,255,255,0.08)"}`,
          }}>
          {isDone ? (
            <CheckCircle2 className="w-4 h-4" style={{ color: stage.color }} />
          ) : isFailed ? (
            <X className="w-4 h-4 text-red-400" />
          ) : isQueued ? (
            <Radio className="w-4 h-4 text-amber-400" />
          ) : isActive ? (
            <motion.div animate={{ scale: [1, 1.15, 1] }} transition={{ duration: 0.6, repeat: Infinity }}>
              <Icon className="w-4 h-4" style={{ color: stage.color }} />
            </motion.div>
          ) : (
            <Icon className="w-4 h-4 text-white/30" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-base font-bold" style={{ color: isVisible ? "#fff" : "rgba(255,255,255,0.5)" }}>
              {stage.label}
            </span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border transition-all"
              style={{
                color: isVisible ? stage.color : "rgba(255,255,255,0.35)",
                borderColor: isVisible ? `${stage.color}40` : "rgba(255,255,255,0.15)",
                backgroundColor: isVisible ? `${stage.color}10` : "transparent",
              }}>
              {stage.family}
            </span>
            {isVisible && (
              <motion.span initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}
                className="text-[10px] font-mono font-bold px-2 py-0.5 rounded"
                style={{ color: "#071929", backgroundColor: stage.color }}>
                {stage.receipt}
              </motion.span>
            )}
            {isDemo && <span className="text-[9px] font-mono font-bold text-violet-300">DEMO ONLY</span>}
            {isQueued && <span className="text-[9px] font-mono font-bold text-amber-300">QUEUED / REPLAYABLE</span>}
            {isFailed && <span className="text-[9px] font-mono font-bold text-red-300">FAILED</span>}
            {isBlocked && <span className="text-[9px] font-mono font-bold text-amber-300">NO RECEIPT</span>}
            {isSkipped && <span className="text-[9px] font-mono font-bold text-slate-400">SKIPPED</span>}
          </div>
          {stage.phase === 1 && status !== "idle" && (
            <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }}
              className="text-sm text-slate-200 mt-2 leading-6">
              {step ? (
                <>
                  <span className="font-mono text-[11px] text-white/65">
                    {step.capability}
                  </span>
                  <span className="block text-xs text-white/55 mt-1 break-words">
                    result · {JSON.stringify(step.result)}
                  </span>
                  {step.failureReason && (
                    <span className="block text-xs mt-1" style={{ color: isFailed ? "#F87171" : "#F59E0B" }}>
                      reason · {step.failureReason}
                    </span>
                  )}
                </>
              ) : isBlocked ? (
                `No backend-issued operational receipt was received. ${failureDetail ?? "Execution is not confirmed."}`
              ) : (
                "Waiting for the backend-issued operational receipt."
              )}
            </motion.p>
          )}
          {(status === "idle" || isDemo || isSkipped) && (
            <p className="text-[10px] text-white/40 mt-1">{stage.sub}</p>
          )}
        </div>

        {isActive && (
          <motion.div animate={{ opacity: [0.4, 1, 0.4] }} transition={{ duration: 0.8, repeat: Infinity }}
            className="shrink-0 flex gap-0.5">
            {[0, 1, 2].map(d => (
              <motion.span key={d} animate={{ scaleY: [0.4, 1, 0.4] }}
                transition={{ duration: 0.8, delay: d * 0.15, repeat: Infinity }}
                className="w-0.5 h-3 rounded-full" style={{ backgroundColor: stage.color }} />
            ))}
          </motion.div>
        )}
        {isDone && <ArrowRight className="w-3.5 h-3.5 shrink-0 opacity-40" style={{ color: stage.color }} />}
      </div>
    </motion.div>
  );
}

// ─── Receipt row ──────────────────────────────────────────────────────────────

function ReceiptRow({ stage, step, idx }: { stage: Stage; step: GovernanceStepReceipt; idx: number }) {
  const statusColor =
    step.status === "passed"
      ? stage.color
      : step.status === "failed"
        ? "#F87171"
        : step.status === "skipped"
          ? "#94A3B8"
          : "#F59E0B";
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="p-2.5 rounded-lg"
      style={{ backgroundColor: `${statusColor}08`, border: `1px solid ${statusColor}28` }}
    >
      <div className="flex items-center gap-2">
        <span className="text-xs font-mono text-white/40 w-5 shrink-0 tabular-nums">{String(idx + 1).padStart(2, "0")}</span>
        <span className="text-xs font-mono font-bold shrink-0" style={{ color: statusColor }}>{step.receiptId}</span>
        <span className="text-xs text-white/80 truncate flex-1">{stage.label}</span>
        <span className="text-[9px] font-mono font-bold uppercase" style={{ color: statusColor }}>{step.status}</span>
      </div>
      <div className="mt-2 pl-7 space-y-1 text-[9px] font-mono text-white/45">
        <div className="truncate" title={step.capability}>capability · {step.capability}</div>
        <div className="truncate" title={step.inputHash}>input · {step.inputHash}</div>
        <div className="truncate" title={step.predecessorHash}>predecessor · {step.predecessorHash}</div>
        <div className="truncate" title={step.outputHash}>output · {step.outputHash}</div>
        <div>audit row · {step.auditId ?? "append unavailable"}</div>
        <div className="whitespace-normal break-words" title={JSON.stringify(step.result)}>
          result · {JSON.stringify(step.result)}
        </div>
        {step.failureReason && (
          <div className="whitespace-normal leading-relaxed" style={{ color: statusColor }}>
            reason · {step.failureReason}
          </div>
        )}
      </div>
    </motion.div>
  );
}

// ─── Posture bar ──────────────────────────────────────────────────────────────

function PostureBar({ fw, delay }: { fw: typeof POSTURE_FRAMEWORKS[0]; delay: number }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShow(true), delay + 200);
    return () => clearTimeout(t);
  }, [delay]);

  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-[13px] font-bold text-white">{fw.label}</span>
        <div className="flex items-center gap-3">
          <span className="text-[11px] text-white/60">{fw.controls}</span>
          <span className="text-sm font-bold" style={{ color: fw.color }}>
            {show ? fw.after : fw.before}%
          </span>
        </div>
      </div>
      <div className="relative h-2 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.05)" }}>
        {/* Before bar */}
        <div className="absolute inset-y-0 left-0 rounded-full opacity-25"
          style={{ width: `${fw.before}%`, backgroundColor: fw.color }} />
        {/* After bar */}
        <motion.div
          className="absolute inset-y-0 left-0 rounded-full"
          style={{ background: `linear-gradient(90deg,${fw.color}80,${fw.color})` }}
          initial={{ width: `${fw.before}%` }}
          animate={{ width: show ? `${fw.after}%` : `${fw.before}%` }}
          transition={{ duration: 1.2, ease: "easeOut", delay: delay / 1000 }}
        />
      </div>
      <div className="flex justify-between mt-0.5">
        <span className="text-[9px] font-mono text-white/20">Before install: {fw.before}%</span>
        <span className="text-[9px] font-mono" style={{ color: `${fw.color}70` }}>
          +{(fw.after - fw.before).toFixed(1)}pp
        </span>
      </div>
    </div>
  );
}

// ─── Slider field ─────────────────────────────────────────────────────────────

function SliderField({
  label, value, min, max, step, display, onChange, color,
}: { label: string; value: number; min: number; max: number; step: number; display: string; onChange: (v: number) => void; color: string }) {
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between items-center">
        <label className="text-[10px] font-mono uppercase tracking-wider text-white/40">{label}</label>
        <span className="text-xs font-bold" style={{ color }}>{display}</span>
      </div>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(Number(e.target.value))}
        className="w-full h-1.5 rounded-full appearance-none cursor-pointer"
        style={{ accentColor: color, background: `linear-gradient(90deg, ${color}60 ${((value - min) / (max - min)) * 100}%, rgba(255,255,255,0.08) ${((value - min) / (max - min)) * 100}%)` }}
      />
    </div>
  );
}

// ── Public export — allows stage-count drift guard tests ──────────────────────
// Named ALL_STAGES to avoid shadowing the module-local CHAIN_STAGES (phase-1 filter).
export { STAGES as ALL_STAGES };
export type { Stage as GovernanceStage };

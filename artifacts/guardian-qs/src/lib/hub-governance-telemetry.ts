import { z } from "zod";

const hash = z.string().regex(/^[a-f0-9]{64}$/);
const projectId = z.number().int().positive();
const timestamp = z.string().refine((value) => Number.isFinite(Date.parse(value)), "Invalid timestamp");
const binding = {
  projectId, proposalId: z.string(), agentId: z.string(), toolId: z.string(),
  action: z.string(), payloadHash: hash, policyDigest: hash, policyVersion: z.number().int(),
};
const proposal = z.object({
  ...binding, state: z.string(), approvalRequired: z.boolean(),
  leaseExpiresAt: timestamp, createdAt: timestamp,
  executionReceiptHash: hash.nullable(),
});
const approval = z.object({ ...binding, receiptId: z.number().int().positive(), createdAt: timestamp });
const receipt = z.object({
  id: z.number().int().positive(), projectId, sequence: z.number().int().positive(),
  eventType: z.string(), outcome: z.string(), proposalId: z.string().nullable(),
  agentId: z.string().nullable(), toolId: z.string().nullable(), action: z.string().nullable(),
  payloadHash: hash.nullable(), policyDigest: z.string().nullable(), policyVersion: z.number().int().nullable(),
  actor: z.string(), detail: z.record(z.string(), z.unknown()), predecessorHash: hash, receiptHash: hash, createdAt: timestamp,
});
const evidence = z.object({
  exportFormat: z.enum(["guardian-governor-v1", "guardian-local-governor-v1"]), projectId,
  identityDomain: z.literal("platform").optional(), ownerUserId: z.string().uuid().optional(),
  proposals: z.array(proposal).max(10000), approvals: z.array(approval).max(10000),
  receipts: z.array(receipt).max(10000), chainHead: hash, disclaimer: z.string(),
});

export type GovernanceEvidence = z.infer<typeof evidence>;
export type GovernanceReceipt = z.infer<typeof receipt>;
export type ChainCheck = { status: "consistent" | "invalid" | "empty" | "unavailable"; checked: number; reason: string };

export function parseGovernanceEvidence(input: unknown, expectedProject: number, localOwnerId?: string): GovernanceEvidence {
  const result = evidence.parse(input);
  if (localOwnerId) {
    if (result.exportFormat !== "guardian-local-governor-v1" || result.identityDomain !== "platform" ||
        result.ownerUserId !== localOwnerId || result.proposals.length || result.approvals.length ||
        result.receipts.length !== 1 || result.receipts.some(row =>
          row.detail.identityDomain !== "platform" || row.detail.ownerUserId !== localOwnerId ||
          row.actor !== `platform:${localOwnerId}` || row.eventType !== "local.project.create" || row.outcome !== "recorded"))
      throw new Error("Local evidence ownership or namespace mismatch");
  } else if (result.exportFormat !== "guardian-governor-v1" || result.identityDomain || result.ownerUserId) {
    throw new Error("Project evidence belongs to a different identity domain");
  }
  if (result.projectId !== expectedProject ||
      [...result.proposals, ...result.approvals, ...result.receipts].some((row) => row.projectId !== expectedProject)) {
    throw new Error("Governance evidence belongs to a different project");
  }
  return result;
}

// Matches the public Governor preimage, not a signature or an external trust anchor.
export function canonicalGovernance(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalGovernance).join(",")}]`;
  const obj = value as Record<string, unknown>;
  return `{${Object.keys(obj).sort().map((key) => `${JSON.stringify(key)}:${canonicalGovernance(obj[key])}`).join(",")}}`;
}

export async function verifyGovernanceChain(data: GovernanceEvidence): Promise<ChainCheck> {
  const genesis = "0".repeat(64);
  if (!data.receipts.length) {
    return data.chainHead === genesis
      ? { status: "empty", checked: 0, reason: "No governance receipts recorded" }
      : { status: "invalid", checked: 0, reason: "Non-genesis head without receipts" };
  }
  if (!globalThis.crypto?.subtle) {
    return { status: "unavailable", checked: 0, reason: "Browser hash verification requires a secure context" };
  }
  let predecessorHash = genesis;
  const ids = new Set<number>();
  for (let index = 0; index < data.receipts.length; index++) {
    const row = data.receipts[index];
    if (row.projectId !== data.projectId || row.sequence !== index + 1 ||
        row.predecessorHash !== predecessorHash || ids.has(row.id)) {
      return { status: "invalid", checked: index, reason: "Project, sequence, identifier or predecessor mismatch" };
    }
    ids.add(row.id);
    const preimage = canonicalGovernance({
      projectId: row.projectId, sequence: row.sequence, eventType: row.eventType,
      outcome: row.outcome, proposalId: row.proposalId, agentId: row.agentId,
      toolId: row.toolId, action: row.action, payloadHash: row.payloadHash,
      policyVersion: row.policyVersion, policyDigest: row.policyDigest,
      actor: row.actor, detail: row.detail, predecessorHash: row.predecessorHash,
      ...(data.exportFormat === "guardian-local-governor-v1" ? { createdAt: row.createdAt } : {}),
    });
    const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(preimage));
    const actual = Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
    if (actual !== row.receiptHash) return { status: "invalid", checked: index, reason: "Receipt hash mismatch" };
    predecessorHash = actual;
  }
  return predecessorHash === data.chainHead
    ? { status: "consistent", checked: data.receipts.length, reason: "Hash chain is self-consistent; publisher and host effects are not independently verified" }
    : { status: "invalid", checked: data.receipts.length, reason: "Exported chain head mismatch" };
}

export function summarizeGovernance(data: GovernanceEvidence, now = Date.now()) {
  const matchingApproval = (p: GovernanceEvidence["proposals"][number]) => data.approvals.some((a) =>
    Object.keys(binding).every((key) => a[key as keyof typeof a] === p[key as keyof typeof p]) &&
    data.receipts.some((r) => r.id === a.receiptId && r.eventType === "approval.create" && r.outcome === "allowed" &&
      Object.keys(binding).every((key) => r[key as keyof typeof r] === p[key as keyof typeof p])));
  const terminalReceipts = data.receipts.filter((r) =>
    (r.eventType === "execution" || r.eventType.startsWith("execution.")) &&
    ["executed", "failed", "denied", "expired"].includes(r.outcome));
  const latest = data.receipts.at(-1)?.createdAt ?? null;
  const ageMs = latest === null ? null : now - Date.parse(latest);
  return {
    proposals: data.proposals.length,
    awaitingApproval: data.proposals.filter((p) => p.state === "pending" && p.approvalRequired &&
      Date.parse(p.leaseExpiresAt) > now && !matchingApproval(p)).length,
    recordedApprovals: data.proposals.filter(matchingApproval).length,
    executed: terminalReceipts.filter((r) => r.outcome === "executed").length,
    denied: data.receipts.filter((r) => r.outcome === "denied").length,
    failed: terminalReceipts.filter((r) => r.outcome === "failed").length,
    expired: data.proposals.filter((p) => p.state === "expired" ||
      (["pending", "executing"].includes(p.state) && Date.parse(p.leaseExpiresAt) <= now)).length,
    missingTerminal: data.proposals.filter((p) =>
      p.state === "unknown" ||
      (p.state === "executing" && Date.parse(p.leaseExpiresAt) <= now) ||
      (["executed", "failed"].includes(p.state) && !terminalReceipts.some((r) =>
        r.proposalId === p.proposalId && r.receiptHash === p.executionReceiptHash && r.outcome === p.state))).length,
    latest, evidenceFreshness: ageMs === null ? "empty" : ageMs < 0 ? "clock-gap" : ageMs > 300000 ? "historical" : "recent",
  };
}

export const hubHealthSchema = z.object({
  observationScope: z.enum(["api-host-services", "hub-service-probes"]).optional(),
  status: z.enum(["ok", "degraded", "error"]),
  services: z.record(z.string(), z.object({ status: z.string(), latency_ms: z.number() })),
  uptime_s: z.number(), timestamp,
  runtime: z.object({
    platform: z.string(), arch: z.string(), scope: z.literal("api-host"),
    hostIdentityVerified: z.literal(false), controlEffectsVerified: z.literal(false),
  }).optional(),
  deployment: z.object({
    profile: z.enum(["all-in-one", "standard"]),
    scope: z.literal("configuration-not-acceptance"),
    piRequired: z.literal(false),
    intelligenceMode: z.enum(["offline", "opportunistic", "blocked", "existing-policy"]),
    alwaysOn: z.enum(["requested-native-verification-required", "not-requested-by-profile"]),
    correctiveChanges: z.literal("exact-target-human-approval-required"),
  }).optional(),
});
export type HubHostHealth = z.infer<typeof hubHealthSchema>;
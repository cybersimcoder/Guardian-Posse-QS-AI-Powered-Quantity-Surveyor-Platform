import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { pool } from "@workspace/db";
import { appendGovernanceAction } from "../lib/governance-action.js";
import { isRelayTransportConnected, relayState } from "../lib/guardianPosseRelay.js";
import { readGpService, type GpReadResult } from "./gpRelayReadClient.js";

export const ENGINEERING_RECEIVER_CONTRACT = "gp-engineering-evidence/v1";
/** Proposed receiver descriptor, not a claim that production implements it. */
export const engineeringReceiverDescriptorSchema = z.object({
  contractVersion: z.literal(ENGINEERING_RECEIVER_CONTRACT),
  origin: z.literal("https://gpcybersecurity.com"),
  intakePath: z.literal("/api/relay/engineering-evidence/v1"),
  authentication: z.literal("hmac-sha256-body-v1"),
  replayProtection: z.literal("durable-nonce"),
  dataPolicy: z.literal("hash-only"),
  custody: z.literal("retained-receipt-and-idempotent-readback"),
  relayId: z.string().min(1).max(160),
  tenantId: z.string().min(1).max(160),
  projectIds: z.array(z.number().int().positive().max(2147483647)).max(250),
  enabled: z.literal(true),
}).strict();

type Context = { transportConnected: boolean; pinnedRelayId: string; liveRelayId: string | null;
  evidenceBindingMatches: boolean; tenantId: string };
export function receiverQualificationContext(): Context {
  const pinnedRelayId = process.env.GP_RELAY_ID ?? "";
  return {
    transportConnected: isRelayTransportConnected(),
    pinnedRelayId, liveRelayId: relayState.relayId,
    evidenceBindingMatches: Boolean(pinnedRelayId &&
      process.env.GP_RELAY_EVIDENCE_RELAY_ID === pinnedRelayId &&
      process.env.GP_RELAY_EVIDENCE_SECRET?.trim()),
    tenantId: process.env.GP_RELAY_READ_TENANT_ID || "kojie.works",
  };
}
type Check = { id: string; label: string; status: "PASS" | "FAIL" | "NOT_RUN"; detail: string };
export async function qualifyEngineeringReceiver(projectId: number, options: {
  context?: Context; read?: () => Promise<GpReadResult>; now?: number;
} = {}) {
  const now = options.now ?? Date.now();
  const context = options.context ?? receiverQualificationContext();
  const checks: Check[] = [];
  const add = (id: string, label: string, status: Check["status"], detail: string) =>
    checks.push({ id, label, status, detail });
  add("transport", "Recent authenticated relay check-in", context.transportConnected ? "PASS" : "FAIL",
    "Transport connectivity is separate from evidence permission.");
  const identity = Boolean(context.pinnedRelayId && context.liveRelayId === context.pinnedRelayId);
  add("identity", "Pinned relay identity preserved", identity ? "PASS" : "FAIL",
    "The existing configured relay must match the live relay; no replacement is provisioned.");
  add("binding", "Separate evidence binding configured", context.evidenceBindingMatches ? "PASS" : "FAIL",
    "An owner-approved evidence secret must bind to the same relay. Fleet and read credentials cannot substitute.");
  let result: GpReadResult;
  try { result = await (options.read ?? (() => readGpService("security-capabilities", fetch, { qualificationV2Probe: true })))(); }
  catch { result = { ok: false, status: 502, body: { error: "gp_relay_unreachable",
    origin: "upstream", endpoint: "security-capabilities", readOnly: true } }; }
  const envelope = z.object({
    contractVersion: z.literal("gp-readonly-v2"), service: z.literal("security-capabilities"),
    tenantId: z.string(), generatedAt: z.string(), readOnly: z.literal(true),
    data: z.record(z.string(), z.unknown()),
  }).safeParse(result.ok ? result.body : null);
  const generated = envelope.success ? Date.parse(envelope.data.generatedAt) : NaN;
  const fresh = envelope.success && envelope.data.tenantId === context.tenantId &&
    Number.isFinite(generated) && now - generated >= -60_000 && now - generated <= 300_000;
  add("capabilities", "Authenticated, current receiver capabilities", fresh ? "PASS" : "FAIL",
    !result.ok ? `${result.body.error} (HTTP ${result.status})` : fresh ? "Signed v2 read response is current and tenant-bound."
      : "A current, signed v2 capability response for the configured tenant is required.");
  const descriptor = engineeringReceiverDescriptorSchema.safeParse(
    envelope.success && fresh ? envelope.data.data.engineeringEvidenceReceiver : null);
  add("contract", "Exact engineering-evidence contract advertised", descriptor.success ? "PASS" : fresh ? "FAIL" : "NOT_RUN",
    descriptor.success ? "The receiver advertises the exact hash-only, body-authenticated contract."
      : "The deployed receiver has not established the proposed engineering-evidence descriptor.");
  const granted = descriptor.success && identity && descriptor.data.relayId === context.pinnedRelayId &&
    descriptor.data.tenantId === context.tenantId && descriptor.data.projectIds.includes(projectId);
  add("grant", "Exact project, tenant and relay grant", granted ? "PASS" : descriptor.success ? "FAIL" : "NOT_RUN",
    "An account login, a matching hostname or an online session is not a project evidence grant.");
  const contractConfirmed = checks.every(check => check.status === "PASS");
  add("custody", "Retained acknowledgement and exact-retry proof", "NOT_RUN",
    "No engineering receipt is sent by this read-only check. A retained receiver record and idempotent retry must be independently verified.");
  return {
    schema: "gp-engineering-receiver-qualification/v1" as const, projectId,
    checkedAt: new Date(now).toISOString(), contractVersion: ENGINEERING_RECEIVER_CONTRACT,
    state: contractConfirmed ? "CONTRACT_CONFIRMED_AWAITING_CUSTODY" as const : "BLOCKED" as const,
    qualified: false as const, checks, probe: "SIGNED_READ_ONLY_CAPABILITIES" as const,
    evidenceShared: false as const, decisionAdmission: "NOT_AUTHORIZED" as const,
    nextStep: contractConfirmed
      ? "Verify owner-approved engineering receipt delivery, retained readback and an exact idempotent retry before enabling exchange."
      : "Resolve the failed checks on the existing GP receiver and binding, then run qualification again. Do not replace identities or relax authentication.",
  };
}
export async function retainReceiverQualification(projectId: number, actor: string) {
  const qualification = await qualifyEngineeringReceiver(projectId);
  const id = randomUUID();
  const retained = await appendGovernanceAction({
    actionId: id, requestId: `engineering-receiver-qualification:${id}`,
    agent: "gp-engineering-receiver-qualifier",
    actor: createHash("sha256").update(`engineering-receiver/actor:${actor}`).digest("hex"),
    actionType: "engineering.receiver.qualify", target: `project/${projectId}/receiver/gp-engineering-evidence`,
    phase: "evidence", decision: "pending", outcome: "requested", approvalRequired: false,
    context: { qualification },
  });
  if (!retained.rowId) throw new Error("qualification_receipt_unavailable");
  return { qualification, receiptId: retained.rowId };
}
export async function latestReceiverQualification(projectId: number) {
  const result = await pool.query<{ id: number; qualification: unknown }>(
    `SELECT id, metadata->'governance'->'context'->'qualification' AS qualification
       FROM qs_audit_logs
      WHERE metadata->'chain'->>'stream' = 'agent-actions'
        AND metadata->'governance'->>'agent' = 'gp-engineering-receiver-qualifier'
        AND metadata->'governance'->>'actionType' = 'engineering.receiver.qualify'
        AND metadata->'governance'->>'target' = $1
      ORDER BY id DESC LIMIT 1`, [`project/${projectId}/receiver/gp-engineering-evidence`]);
  const row = result.rows[0];
  return row ? { qualification: row.qualification, receiptId: row.id } : { qualification: null, receiptId: null };
}

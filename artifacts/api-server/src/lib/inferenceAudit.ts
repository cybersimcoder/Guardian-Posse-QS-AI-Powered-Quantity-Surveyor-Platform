/**
 * Inference Audit Logger — FAM-MGV · Invention MGVA (GP-#1118)
 * Shared utility: any route can call logInference() to record a governed
 * AI inference. Table is created lazily on first write.
 */
import { createHash, randomUUID } from "node:crypto";
import { RequestGovernedCloudConsultationResponse, type InferenceExecutionTrace } from "@workspace/api-zod";
import { pool } from "@workspace/db";
import { canonicalize } from "@workspace/verigate-contract";
import { ensureSpiderclawSchema } from "./spiderclawSchema.js";
import { appendGovernanceAction, findAuthenticatedGovernanceActionByRequestId, hashGovernanceValue } from "./governance-action.js";
import { logger } from "./logger.js";
import { retainCollectorWarning } from "../services/auditWarningCustody.js";
import { adapterInferenceTrace, type AdapterInferenceTrace } from "../services/adapterInferenceTrace.js";

export async function ensureInferenceAuditTable() {
  await ensureSpiderclawSchema("inference-audit-v2", `
    CREATE TABLE IF NOT EXISTS sc_inference_audit (
      id SERIAL PRIMARY KEY,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      user_label TEXT NOT NULL DEFAULT 'system',
      model TEXT NOT NULL,
      route TEXT NOT NULL,
      prompt_hash TEXT NOT NULL,
      response_hash TEXT NOT NULL,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      token_count INTEGER NOT NULL DEFAULT 0,
      flagged BOOLEAN DEFAULT FALSE,
      flag_reason TEXT
    );
    ALTER TABLE sc_inference_audit
      ADD COLUMN IF NOT EXISTS event_id UUID,
      ADD COLUMN IF NOT EXISTS receipt JSONB,
      ADD COLUMN IF NOT EXISTS receipt_hash TEXT,
      ADD COLUMN IF NOT EXISTS governance_row_id BIGINT,
      ADD COLUMN IF NOT EXISTS source_kind TEXT NOT NULL DEFAULT 'legacy-unclassified';
    CREATE UNIQUE INDEX IF NOT EXISTS sc_inference_audit_event_id
      ON sc_inference_audit(event_id) WHERE event_id IS NOT NULL;
  `);
}

export type InferenceSourceKind = "model" | "deterministic" | "tool" | "external-reported" | "unclassified";
export interface InferenceLogOpts {
  userLabel?: string;
  model: string;
  route: string;
  prompt: string;
  response: string;
  durationMs: number;
  tokenCount?: number;
  sourceKind?: InferenceSourceKind;
  outcome?: "succeeded" | "failed" | "denied";
  authorizationRequestId?: string;
  execution?: InferenceExecutionTrace | AdapterInferenceTrace;
}

export interface InferenceAuditEvidence {
  status: "RECORDED" | "UNAVAILABLE";
  id?: number;
  eventId?: string;
  receiptHash?: string;
  governance: "LINKED" | "UNAVAILABLE" | "NOT_ATTEMPTED";
  governanceRowId?: number;
  receiverAdmission: "NOT_VERIFIED";
}

export async function logInference(opts: InferenceLogOpts): Promise<InferenceAuditEvidence> {
  const unavailable: InferenceAuditEvidence = {
    status: "UNAVAILABLE", governance: "NOT_ATTEMPTED", receiverAdmission: "NOT_VERIFIED",
  };
  try {
    await ensureInferenceAuditTable();
    if (!opts.model || !opts.route || !Number.isFinite(opts.durationMs) || opts.durationMs < 0 ||
        (opts.tokenCount !== undefined && (!Number.isSafeInteger(opts.tokenCount) || opts.tokenCount < 0)))
      throw new Error("INVALID_INFERENCE_METADATA");
    const promptHash = createHash("sha256").update(opts.prompt).digest("hex");
    const responseHash = createHash("sha256").update(opts.response).digest("hex");
    const execution = opts.execution
      ? (opts.execution.schema === "gp.inference.adapter-execution.v1"
        ? adapterInferenceTrace.parse(opts.execution)
        : RequestGovernedCloudConsultationResponse.shape.trace.strict().parse(opts.execution)) : undefined;
    if (execution && (execution.inputHash !== promptHash || execution.outputHash !== responseHash ||
      execution.inputBytes !== Buffer.byteLength(opts.prompt, "utf8") ||
      execution.outputBytes !== Buffer.byteLength(opts.response, "utf8") ||
      execution.durationMs !== Math.round(opts.durationMs) ||
      (execution.resolvedModel ?? execution.requestedModel) !== opts.model ||
      (execution.totalTokens !== null && execution.totalTokens !== opts.tokenCount) ||
      opts.sourceKind !== (execution.providerInvoked ? "model" : "unclassified")))
      throw new Error("INFERENCE_EXECUTION_BINDING_MISMATCH");
    const receipt = {
      schema: "gp.spiderclaw.inference.v1",
      eventId: randomUUID(), recordedAt: new Date().toISOString(),
      actor: opts.userLabel ?? "system", model: opts.model, route: opts.route,
      sourceKind: opts.sourceKind ?? "unclassified",
      outcome: opts.outcome ?? "succeeded",
      authorizationRequestId: opts.authorizationRequestId ?? null,
      inputHash: promptHash, outputHash: responseHash,
      durationMs: Math.round(opts.durationMs), tokenCount: opts.tokenCount ?? 0,
      ...(execution ? { execution } : {}),
    };
    const receiptHash = hashGovernanceValue(canonicalize(receipt));
    const { rows: [row] } = await pool.query<{ id: number }>(
      `INSERT INTO sc_inference_audit
         (user_label, model, route, prompt_hash, response_hash, duration_ms, token_count,
           event_id, receipt, receipt_hash, source_kind, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
      [
        receipt.actor, receipt.model, receipt.route, promptHash, responseHash,
        receipt.durationMs, receipt.tokenCount, receipt.eventId, JSON.stringify(receipt),
        receiptHash, receipt.sourceKind, receipt.recordedAt,
      ]
    );
    if (!row) throw new Error("AUDIT_INSERT_UNCONFIRMED");
    const result: InferenceAuditEvidence = {
      status: "RECORDED", id: row.id, eventId: receipt.eventId, receiptHash,
      governance: "UNAVAILABLE", receiverAdmission: "NOT_VERIFIED",
    };
    try {
      const linked = await appendGovernanceAction({
        actionId: receipt.eventId, requestId: receipt.eventId,
        agent: receipt.sourceKind === "tool" ? "SpiderClaw tool" : "SpiderClaw inference", actor: receipt.actor,
        actionType: receipt.sourceKind === "tool" ? "TOOL_EXECUTION_EVIDENCE" : "INFERENCE_EVIDENCE", target: receipt.route,
        phase: "evidence", decision: "pending",
        outcome: receipt.outcome === "denied" ? "denied" : receipt.outcome === "failed" ? "failed" :
          ["model", "deterministic", "tool"].includes(receipt.sourceKind) ? "executed" : "requested",
        approvalRequired: false, approvalSatisfied: false,
        evidenceHashes: [promptHash, responseHash, receiptHash],
        receiptIds: [receipt.eventId], payloadHashes: { inferenceReceipt: receiptHash },
        context: { sourceKind: receipt.sourceKind, inferenceId: row.id,
          observationOnly: true, receiverAdmission: "NOT_VERIFIED" },
      });
      if (linked.rowId !== null) {
        await pool.query("UPDATE sc_inference_audit SET governance_row_id=$1 WHERE id=$2 AND event_id=$3",
          [linked.rowId, row.id, receipt.eventId]);
        result.governance = "LINKED";
        result.governanceRowId = linked.rowId;
      }
    } catch {
      // The retained observation remains valid even when governance is unavailable.
      // LINKED never means authenticated or admitted; readback must verify it.
    }
    return result;
  } catch (e) {
    logger.error({ event: "agent.inference.recording-unavailable" }, "An agent audit write was not confirmed; no successful capture is inferred");
    void retainCollectorWarning("agent-recording-unavailable");
    return unavailable;
  }
}

export async function verifyInferenceRecord(row: Record<string, any>) {
  const r = row.receipt;
  const createdAt = new Date(row.created_at ?? NaN);
  const bindingValid = !!r && r.schema === "gp.spiderclaw.inference.v1" &&
    Number.isFinite(createdAt.getTime()) && r.recordedAt === createdAt.toISOString() &&
    r.eventId === row.event_id && r.actor === row.user_label &&
    r.model === row.model && r.route === row.route &&
    r.inputHash === row.prompt_hash && r.outputHash === row.response_hash &&
    r.sourceKind === row.source_kind &&
    r.durationMs === row.duration_ms && r.tokenCount === row.token_count &&
    /^[a-f0-9]{64}$/.test(r.inputHash) && /^[a-f0-9]{64}$/.test(r.outputHash) &&
    hashGovernanceValue(canonicalize(r)) === row.receipt_hash;
  let governance: "AUTHENTICATED" | "UNVERIFIED" | "UNAVAILABLE" = "UNVERIFIED";
  if (bindingValid) {
    try {
      const linked = await findAuthenticatedGovernanceActionByRequestId(r.eventId);
      const e = linked?.envelope;
      if (linked && e?.agent === (r.sourceKind === "tool" ? "SpiderClaw tool" : "SpiderClaw inference") && e.actor === r.actor &&
          e.phase === "evidence" && e.actionType === (r.sourceKind === "tool" ? "TOOL_EXECUTION_EVIDENCE" : "INFERENCE_EVIDENCE") &&
          Number(e.context?.inferenceId) === Number(row.id) &&
          e.target === r.route && e.payloadHashes.inferenceReceipt === row.receipt_hash &&
          e.receiptIds.includes(r.eventId)) governance = "AUTHENTICATED";
      if (governance === "AUTHENTICATED" && r.authorizationRequestId) {
        const authorization = await findAuthenticatedGovernanceActionByRequestId(r.authorizationRequestId);
        const a = authorization?.envelope;
        if (!a || a.actor !== r.actor || a.agent !== "SpiderClaw inference" ||
            (a.target !== r.route && a.context?.executionRoute !== r.route) || a.phase !== "authorization" || a.decision !== "allowed" ||
            a.payloadHashes.inputHash !== r.inputHash ||
            !["spiderclaw.synthetic-model-check.v1", "spiderclaw.bounded-inference.v1", "spiderclaw.adapter-inference.v1"].includes(String(a.context?.policy)))
          governance = "UNVERIFIED";
        if (r.execution?.schema === "gp.inference.adapter-execution.v1" &&
            (a?.context?.policy !== "spiderclaw.adapter-inference.v1" ||
             a.context.projectId !== r.execution.projectId ||
             a.context.provider !== r.execution.provider ||
             a.context.approvedNonCui !== r.execution.approvedNonCui ||
             canonicalize(a.context.sourceRefs) !== canonicalize(r.execution.sourceRefs) ||
             a.payloadHashes.sourcesHash !== r.execution.sourcesHash))
          governance = "UNVERIFIED";
      }
    } catch { governance = "UNAVAILABLE"; }
  }
  return {
    id: row.id, eventId: row.event_id ?? null, bindingValid: Boolean(bindingValid), governance,
    receiverAdmission: "NOT_VERIFIED" as const,
    explanation: !r ? "Legacy observation has no verifiable full receipt; retained bytes were not rewritten." :
      !bindingValid ? "Retained fields do not match their receipt." :
      governance === "AUTHENTICATED" ? "Receipt binding and matching keyed governance records verified. This is not full-chain continuity, receiver admission or model correctness." :
      "Receipt checksum matches; an authenticated governance record is unavailable or unverified. No signature or receiver acceptance is inferred.",
  };
}

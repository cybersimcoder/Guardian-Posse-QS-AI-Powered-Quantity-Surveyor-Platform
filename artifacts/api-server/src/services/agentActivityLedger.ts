import { createHash } from "node:crypto";
import { pool } from "@workspace/db";

export type LedgerEvent = Record<string, any>;
const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");
export const canonicalJson = (value: unknown): string => {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  return `{${Object.keys(value as Record<string, unknown>).sort().map(k => `${JSON.stringify(k)}:${canonicalJson((value as Record<string, unknown>)[k])}`).join(",")}}`;
};
const columns = "event_id,run_id,action_id,correlation_id,occurred_at,tenant_id,project_id,source_id,vendor,product,initiating_user_id,initiating_agent_id,provider,model,model_version,action_type,purpose,classification,policy_decision,policy_metadata,approval_id,approval_metadata,target_ref,tool_ref,api_ref,document_ref,prompt_sha256,prompt_bytes,input_sha256,input_bytes,output_sha256,output_bytes,result_sha256,result_bytes,status,latency_ms,error_code,observability,canonical_preimage,canonical_digest,predecessor_hash,chain_hash,signature,key_id,coverage_limitations,stream_sequence";
const insert = `INSERT INTO ai_action_events(${columns}) VALUES (${Array.from({length:46},(_,i)=>`$${i+1}`).join(",")}) RETURNING event_id,chain_hash,received_at`;

/** The sole writer for every ledger stream. It serializes allocation and chain
 * state, making public and server-observed events subject to identical rules. */
export async function appendLedgerEvent(input: {
  event: LedgerEvent; canonicalPreimage: string; signature?: string | null; keyId?: string | null;
  nonce?: { keyId: string; nonceSha256: string; requestSha256: string; expiresAt: string };
}) {
  const e = input.event, client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 1095521860))", [`${e.tenantId}:${e.projectId}:${e.sourceId}`]);
    const priorId = await client.query("SELECT canonical_preimage,signature,chain_hash FROM ai_action_events WHERE event_id=$1 FOR UPDATE", [e.eventId]);
    if (priorId.rows[0]) {
      const row=priorId.rows[0];
      if (row.canonical_preimage === input.canonicalPreimage && (row.signature ?? null) === (input.signature ?? null)) { await client.query("ROLLBACK"); return { idempotent:true, eventId:e.eventId, chainHash:row.chain_hash }; }
      const err:any=new Error("event_id_conflict"); err.code="event_id_conflict"; throw err;
    }
    if (input.nonce) {
      const n=await client.query("SELECT request_sha256 FROM ai_ledger_ingest_nonces WHERE tenant_id=$1 AND project_id=$2 AND source_id=$3 AND key_id=$4 AND nonce_sha256=$5 FOR UPDATE",[e.tenantId,e.projectId,e.sourceId,input.nonce.keyId,input.nonce.nonceSha256]);
      if(n.rows[0]) { const err:any=new Error("replay_detected"); err.code="replay_detected"; throw err; }
    }
    const last=await client.query("SELECT stream_sequence,chain_hash FROM ai_action_events WHERE tenant_id=$1 AND project_id=$2 AND source_id=$3 ORDER BY stream_sequence DESC LIMIT 1 FOR UPDATE",[e.tenantId,e.projectId,e.sourceId]);
    const expected=last.rows[0]?Number(last.rows[0].stream_sequence)+1:1, predecessor=last.rows[0]?.chain_hash ?? null;
    if ((e.streamSequence !== undefined && e.streamSequence !== expected) || (e.predecessorHash !== undefined && e.predecessorHash !== predecessor)) { const err:any=new Error("stream_continuity_failed");err.code="stream_continuity_failed";err.expectedSequence=expected;throw err; }
    e.streamSequence=expected; e.predecessorHash=predecessor;
    const digest=sha256(input.canonicalPreimage), chainHash=sha256(`${predecessor ?? ""}:${digest}`);
    const values=[e.eventId,e.runId,e.actionId,e.correlationId??null,e.occurredAt,e.tenantId,e.projectId,e.sourceId,e.vendor,e.product,e.initiatingUserId??null,e.initiatingAgentId??null,e.provider??null,e.model??null,e.modelVersion??null,e.actionType,e.purpose??null,e.classification??null,e.policyDecision??null,JSON.stringify(e.policyMetadata??null),e.approvalId??null,JSON.stringify(e.approvalMetadata??null),e.targetRef??null,e.toolRef??null,e.apiRef??null,e.documentRef??null,e.promptSha256??null,e.promptBytes??null,e.inputSha256??null,e.inputBytes??null,e.outputSha256??null,e.outputBytes??null,e.resultSha256??null,e.resultBytes??null,e.status??null,e.latencyMs??null,e.errorCode??null,e.observability,input.canonicalPreimage,digest,predecessor,chainHash,input.signature??null,input.keyId??null,JSON.stringify(e.coverageLimitations??[]),expected];
    const saved=await client.query(insert,values);
    if(input.nonce) await client.query("INSERT INTO ai_ledger_ingest_nonces(tenant_id,project_id,source_id,key_id,nonce_sha256,request_sha256,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7)",[e.tenantId,e.projectId,e.sourceId,input.nonce.keyId,input.nonce.nonceSha256,input.nonce.requestSha256,input.nonce.expiresAt]);
    await client.query("COMMIT");
    return { idempotent:false,eventId:e.eventId,chainHash:saved.rows[0].chain_hash,streamSequence:expected };
  } catch(error) { await client.query("ROLLBACK").catch(()=>{}); throw error; } finally { client.release(); }
}
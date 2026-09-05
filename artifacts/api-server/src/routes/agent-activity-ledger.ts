/**
 * Provider-neutral enterprise AI activity ledger.  This boundary accepts only
 * signed commitments and opaque references; it neither executes nor dereferences
 * anything supplied in an activity event.
 */
import { Router, type Request, type Response } from "express";
import { createHash, createPublicKey, verify } from "node:crypto";
import { pool } from "@workspace/db";
import { z } from "zod";
import { requireAuth } from "../middleware/security.js";
import { appendLedgerEvent, canonicalJson } from "../services/agentActivityLedger.js";

export const agentActivityPublicRouter = Router();
export const agentActivityRouter = Router();
const prefix = "/agent-activity/v1";
const modes = ["GATEWAY", "WEBHOOK", "AUDIT_EXPORT", "INTERNAL"] as const;
const actions = ["RUN_STARTED", "PROMPT_SUBMITTED", "DOCUMENT_ACCESSED", "TOOL_CALLED", "API_CALLED", "POLICY_DECISION", "APPROVAL_REQUESTED", "APPROVAL_GRANTED", "OUTPUT_PRODUCED", "ERROR", "RUN_COMPLETED"] as const;
const observations = ["GATEWAY_OBSERVED", "VENDOR_REPORTED", "IMPORT_REPORTED", "INTERNAL_OBSERVED", "NOT_PROVIDED"] as const;
const statuses = ["SUCCESS", "FAILURE", "PENDING", "DENIED", "UNKNOWN"] as const;
const coverageCodes = ["VENDOR_INTERNAL_NOT_OBSERVABLE", "GATEWAY_ONLY", "WEBHOOK_FIELDS_ONLY", "AUDIT_EXPORT_ONLY", "FIELD_NOT_PROVIDED", "PARTIAL_COVERAGE", "CLOCK_VENDOR_REPORTED"] as const;
const hash = z.string().regex(/^[a-f0-9]{64}$/i);
const opaque = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:/#-]{0,511}$/);
const purposeCode = z.string().regex(/^[A-Z][A-Z0-9_:-]{0,63}$/);
const encodedMaterial = /-----BEGIN|-----END|(?:[A-Za-z0-9_-]{4}){6,}/i;
/** A small identifier, never a place to carry encoded content. */
const shortCode = (max = 64) => z.string().max(max).regex(/^[A-Za-z0-9][A-Za-z0-9._:@/-]*$/)
  .refine(value => !encodedMaterial.test(value), "encoded key or content is not an identifier");
const upperCode = z.string().max(48).regex(/^[A-Z][A-Z0-9_:-]*$/)
  .refine(value => !encodedMaterial.test(value), "encoded key or content is not a code");
const targetRef = z.string().regex(/^target:[a-z0-9][a-z0-9._-]{0,47}$/);
const policyMetadataSchema = z.object({
  policyId: shortCode().optional(), policyVersion: shortCode().optional(), ruleId: shortCode().optional(),
  reasonCode: upperCode.optional(),
}).strict();
const approvalMetadataSchema = z.object({
  approvalId: z.string().uuid().optional(), approverId: shortCode().optional(),
  method: z.enum(["HUMAN", "DUAL_CONTROL", "POLICY_ENGINE"]).optional(), authorityRef: targetRef.optional(),
}).strict();
export const activityEventSchema = z.object({
  eventId: z.string().uuid(), runId: z.string().uuid(), actionId: z.string().uuid(),
  correlationId: z.string().uuid().nullable().optional(), occurredAt: z.string().datetime({ offset: true }),
  tenantId: opaque, projectId: z.number().int().positive(), sourceId: shortCode(), vendor: shortCode(48), product: shortCode(48),
  initiatingUserId: shortCode().nullable().optional(), initiatingAgentId: shortCode().nullable().optional(),
  provider: shortCode(48).nullable().optional(), model: shortCode(48).nullable().optional(), modelVersion: shortCode(48).nullable().optional(),
  actionType: z.enum(actions), purpose: purposeCode.nullable().optional(), classification: purposeCode.nullable().optional(),
  policyDecision: purposeCode.nullable().optional(), policyMetadata: policyMetadataSchema.nullable().optional(),
  approvalId: z.string().uuid().nullable().optional(), approvalMetadata: approvalMetadataSchema.nullable().optional(),
  targetRef: targetRef.nullable().optional(),
  toolRef: z.string().regex(/^tool:[a-z0-9][a-z0-9._-]{0,47}$/).nullable().optional(),
  apiRef: z.string().regex(/^api:[a-z0-9][a-z0-9._-]{0,47}$/).nullable().optional(),
  documentRef: z.string().regex(/^document:([a-z0-9][a-z0-9._-]{0,47}|sha256:[a-f0-9]{64})$/).nullable().optional(),
  promptSha256: hash.nullable().optional(), promptBytes: z.number().int().nonnegative().nullable().optional(),
  inputSha256: hash.nullable().optional(), inputBytes: z.number().int().nonnegative().nullable().optional(),
  outputSha256: hash.nullable().optional(), outputBytes: z.number().int().nonnegative().nullable().optional(),
  resultSha256: hash.nullable().optional(), resultBytes: z.number().int().nonnegative().nullable().optional(),
  status: z.enum(statuses).nullable().optional(), latencyMs: z.number().int().nonnegative().nullable().optional(),
  errorCode: z.string().regex(/^[A-Z][A-Z0-9_:-]{0,47}$/).nullable().optional(), observability: z.enum(observations),
  predecessorHash: hash.nullable().optional(), coverageLimitations: z.array(z.enum(coverageCodes)).max(7).default([]),
  streamSequence: z.number().int().positive().optional(),
}).strict();
export const signedActivityEventSchema = z.object({
  tenantId: opaque, projectId: z.number().int().positive(), sourceId: shortCode(), keyId: shortCode(),
  issuedAt: z.string().datetime({ offset: true }), expiresAt: z.string().datetime({ offset: true }),
  nonce: z.string().min(16).max(256), event: activityEventSchema, signature: z.string().min(80).max(2048),
}).strict();
export const sourceEnrollmentSchema = z.object({
  sourceId: shortCode(), vendor: shortCode(48), product: shortCode(48), ingestionMode: z.enum(modes),
  keyId: shortCode(), publicKeyPem: z.string().min(32).max(8192), expiresAt: z.string().datetime({ offset: true }).nullable().optional(),
}).strict();

/** RFC-8785-like deterministic JSON for this deliberately constrained protocol. */
export { canonicalJson };
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const actor = (req: Request) => String((req as Request & { verifiedEmail?: string }).verifiedEmail ?? "").toLowerCase();
export const canonicalProjectScope = (projectId: number) => ({ tenantId: `project:${projectId}`, projectId });
export const signedEventHasCanonicalTenant = (input: { tenantId: string; projectId: number; event: { tenantId: string; projectId: number } }) => {
  const scope = canonicalProjectScope(input.projectId);
  return input.tenantId === scope.tenantId && input.event.tenantId === scope.tenantId && input.event.projectId === scope.projectId;
};
export function canonicalEd25519PublicKey(publicKeyPem: string) {
  const normalized = publicKeyPem.replace(/\r\n/g, "\n");
  if (!/^-----BEGIN PUBLIC KEY-----\n[\s\S]+\n-----END PUBLIC KEY-----\n?$/.test(normalized)) throw new Error("public SPKI PEM required");
  if ((normalized.match(/-----BEGIN /g) ?? []).length !== 1 || (normalized.match(/-----END /g) ?? []).length !== 1) throw new Error("invalid PEM armor");
  const key = createPublicKey(normalized);
  if (key.asymmetricKeyType !== "ed25519") throw new Error("Ed25519 public key required");
  const canonicalPublicKeyPem = String(key.export({ type: "spki", format: "pem" }));
  const der = key.export({ type: "spki", format: "der" });
  return { canonicalPublicKeyPem, fingerprint: createHash("sha256").update(der).digest("hex") };
}

let ready = false;
export const agentActivityLedgerReady = (async () => {
  // Additive bootstrap keeps a DML-only/shared API alive when provisioning is
  // delayed. Drizzle push remains the canonical provisioning mechanism.
  await pool.query(`CREATE TABLE IF NOT EXISTS ai_ledger_sources (
    id SERIAL PRIMARY KEY, tenant_id TEXT NOT NULL, project_id INTEGER NOT NULL REFERENCES qs_projects(id) ON DELETE CASCADE,
    source_id TEXT NOT NULL, vendor TEXT NOT NULL, product TEXT NOT NULL, ingestion_mode TEXT NOT NULL, key_id TEXT NOT NULL,
    public_key TEXT NOT NULL, public_key_fingerprint TEXT NOT NULL, active BOOLEAN NOT NULL DEFAULT true, revoked_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ, enrolled_by TEXT NOT NULL, enrolled_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(tenant_id,project_id,source_id,key_id))`);
  await pool.query(`CREATE TABLE IF NOT EXISTS ai_action_events (
    id BIGSERIAL PRIMARY KEY,event_id UUID NOT NULL UNIQUE,run_id UUID NOT NULL,action_id UUID NOT NULL,correlation_id UUID,
    occurred_at TIMESTAMPTZ NOT NULL,received_at TIMESTAMPTZ NOT NULL DEFAULT now(),tenant_id TEXT NOT NULL,project_id INTEGER NOT NULL REFERENCES qs_projects(id) ON DELETE CASCADE,
    source_id TEXT NOT NULL,vendor TEXT NOT NULL,product TEXT NOT NULL,initiating_user_id TEXT,initiating_agent_id TEXT,provider TEXT,model TEXT,model_version TEXT,action_type TEXT NOT NULL,purpose TEXT,classification TEXT,policy_decision TEXT,policy_metadata JSONB,approval_id TEXT,approval_metadata JSONB,target_ref TEXT,tool_ref TEXT,api_ref TEXT,document_ref TEXT,prompt_sha256 TEXT,prompt_bytes BIGINT,input_sha256 TEXT,input_bytes BIGINT,output_sha256 TEXT,output_bytes BIGINT,result_sha256 TEXT,result_bytes BIGINT,status TEXT,latency_ms INTEGER,error_code TEXT,observability TEXT NOT NULL,canonical_preimage TEXT NOT NULL,canonical_digest TEXT NOT NULL,predecessor_hash TEXT,chain_hash TEXT NOT NULL,signature TEXT,key_id TEXT,coverage_limitations JSONB NOT NULL DEFAULT '[]',stream_sequence BIGINT NOT NULL,
    UNIQUE(tenant_id,project_id,source_id,stream_sequence))`);
  await pool.query(`CREATE TABLE IF NOT EXISTS ai_ledger_ingest_nonces (
    id BIGSERIAL PRIMARY KEY,tenant_id TEXT NOT NULL,project_id INTEGER NOT NULL REFERENCES qs_projects(id) ON DELETE CASCADE,source_id TEXT NOT NULL,key_id TEXT NOT NULL,nonce_sha256 TEXT NOT NULL,request_sha256 TEXT NOT NULL,expires_at TIMESTAMPTZ NOT NULL,used_at TIMESTAMPTZ NOT NULL DEFAULT now(),UNIQUE(tenant_id,project_id,source_id,key_id,nonce_sha256))`);
  await pool.query(`CREATE TABLE IF NOT EXISTS ai_ledger_coverage (
    id BIGSERIAL PRIMARY KEY,tenant_id TEXT NOT NULL,project_id INTEGER NOT NULL REFERENCES qs_projects(id) ON DELETE CASCADE,
    source_id TEXT NOT NULL,route TEXT NOT NULL,invocation_count BIGINT NOT NULL DEFAULT 0,scoped_invocation_count BIGINT NOT NULL DEFAULT 0,
    event_count BIGINT NOT NULL DEFAULT 0,failed_event_count BIGINT NOT NULL DEFAULT 0,last_invocation_at TIMESTAMPTZ,last_event_at TIMESTAMPTZ,last_error_code TEXT,
    UNIQUE(tenant_id,project_id,source_id,route))`);
  ready = true;
})().catch(error => console.error("[agent-activity-ledger] bootstrap unavailable:", error instanceof Error ? error.message : error));
function available(res: Response) { if (!ready) { res.status(503).json({ error: "activity_ledger_initializing" }); return false; } return true; }

async function owner(req: Request, projectId: number, res: Response) {
  const email = actor(req); const admin = Boolean((req as any).verifiedIsAdmin);
  const q = await pool.query("SELECT owner_email FROM qs_projects WHERE id=$1", [projectId]);
  if (!q.rows[0]) { res.status(404).json({ error: "project_not_found" }); return false; }
  if (!admin && String(q.rows[0].owner_email ?? "").toLowerCase() !== email) { res.status(403).json({ error: "project_owner_required" }); return false; }
  return true;
}
agentActivityPublicRouter.post(`${prefix}/events`, async (req, res) => {
  if (!available(res)) return;
  const parsed = signedActivityEventSchema.safeParse(req.body); if (!parsed.success) return void res.status(400).json({ error: "invalid_signed_event", details: parsed.error.issues });
  const p = parsed.data, now = Date.now(), issued = Date.parse(p.issuedAt), expires = Date.parse(p.expiresAt);
  const scope = canonicalProjectScope(p.projectId);
  if (!signedEventHasCanonicalTenant(p) || p.event.sourceId !== p.sourceId) return void res.status(400).json({ error: "event_binding_mismatch" });
  if (p.event.streamSequence === undefined) return void res.status(400).json({ error: "stream_sequence_required" });
  if (!Number.isFinite(issued) || issued > now + 300000 || expires <= now || expires - issued > 900000) return void res.status(400).json({ error: "invalid_timestamp_bounds" });
  const preimage = canonicalJson({ tenantId:p.tenantId, projectId:p.projectId, sourceId:p.sourceId, keyId:p.keyId, issuedAt:p.issuedAt, expiresAt:p.expiresAt, nonce:p.nonce, event:p.event });
  const requestHash = sha256(canonicalJson(p));
  try {
    const src = await pool.query("SELECT * FROM ai_ledger_sources WHERE tenant_id=$1 AND project_id=$2 AND source_id=$3 AND key_id=$4", [scope.tenantId,scope.projectId,p.sourceId,p.keyId]);
    const s = src.rows[0]; if (!s || s.ingestion_mode === "INTERNAL" || !s.active || s.revoked_at || (s.expires_at && Date.parse(s.expires_at) <= now)) return void res.status(403).json({ error: "source_key_unavailable" });
    let valid = false; try { valid = verify(null, Buffer.from(preimage), createPublicKey(s.public_key), Buffer.from(p.signature, "base64")); } catch { /* invalid public material/signature */ }
    if (!valid) return void res.status(401).json({ error: "invalid_signature" });
    const result=await appendLedgerEvent({event:p.event,canonicalPreimage:preimage,signature:p.signature,keyId:p.keyId,nonce:{keyId:p.keyId,nonceSha256:sha256(p.nonce),requestSha256:requestHash,expiresAt:p.expiresAt}});
    res.status(result.idempotent?200:201).json(result);
  } catch (error:any) { res.status(error.code==="event_id_conflict"||error.code==="replay_detected"||error.code==="stream_continuity_failed"?409:503).json({ error:error.code??"activity_ledger_write_failed", expectedSequence:error.expectedSequence }); }
});

agentActivityRouter.use(requireAuth);
agentActivityRouter.post(`${prefix}/projects/:projectId/sources`, async (req,res) => {
  if (!available(res) || !await owner(req, Number(req.params.projectId), res)) return;
  const p=sourceEnrollmentSchema.safeParse(req.body); if (!p.success) return void res.status(400).json({error:"invalid_source"});
  const x=p.data, scope=canonicalProjectScope(Number(req.params.projectId)); let keyMaterial: ReturnType<typeof canonicalEd25519PublicKey>;
  try { keyMaterial=canonicalEd25519PublicKey(x.publicKeyPem); } catch { return void res.status(400).json({error:"invalid_ed25519_public_key"}); }
  try { await pool.query(`INSERT INTO ai_ledger_sources(tenant_id,project_id,source_id,vendor,product,ingestion_mode,key_id,public_key,public_key_fingerprint,expires_at,enrolled_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,[scope.tenantId,scope.projectId,x.sourceId,x.vendor,x.product,x.ingestionMode,x.keyId,keyMaterial.canonicalPublicKeyPem,keyMaterial.fingerprint,x.expiresAt??null,actor(req)]); res.status(201).json({sourceId:x.sourceId,keyId:x.keyId,fingerprint:keyMaterial.fingerprint}); } catch { res.status(409).json({error:"source_key_conflict"}); }
});
agentActivityRouter.get(`${prefix}/projects/:projectId/sources`, async (req,res) => { if (!available(res)||!await owner(req,+req.params.projectId,res))return; const scope=canonicalProjectScope(+req.params.projectId),q=await pool.query("SELECT source_id AS \"sourceId\",vendor,product,ingestion_mode AS \"ingestionMode\",key_id AS \"keyId\",public_key_fingerprint AS fingerprint,active,revoked_at AS \"revokedAt\",expires_at AS \"expiresAt\",enrolled_at AS \"createdAt\" FROM ai_ledger_sources WHERE tenant_id=$1 AND project_id=$2 ORDER BY enrolled_at DESC",[scope.tenantId,scope.projectId]);res.json({sources:q.rows}); });
export const revokeSourceKeyDto = (row: { source_id: string; key_id: string; revoked_at: unknown }) => ({ sourceId: row.source_id, keyId: row.key_id, revokedAt: row.revoked_at });
agentActivityRouter.post(`${prefix}/projects/:projectId/sources/:sourceId/keys/:keyId/revoke`, async(req,res)=>{if(!available(res)||!await owner(req,+req.params.projectId,res))return;const scope=canonicalProjectScope(+req.params.projectId),q=await pool.query("UPDATE ai_ledger_sources SET active=false,revoked_at=now() WHERE tenant_id=$1 AND project_id=$2 AND source_id=$3 AND key_id=$4 RETURNING source_id,key_id,revoked_at",[scope.tenantId,scope.projectId,req.params.sourceId,req.params.keyId]);if(!q.rows[0])return void res.status(404).json({error:"source_key_not_found"});res.json(revokeSourceKeyDto(q.rows[0]));});

export const internalEventSchema=activityEventSchema.omit({ tenantId:true, streamSequence:true, predecessorHash:true, initiatingUserId:true, initiatingAgentId:true });
agentActivityRouter.post(`${prefix}/projects/:projectId/events/internal`, async(req,res)=>{if(!available(res)||!await owner(req,+req.params.projectId,res))return;const p=internalEventSchema.safeParse(req.body);if(!p.success)return void res.status(400).json({error:"invalid_internal_event"});const scope=canonicalProjectScope(+req.params.projectId),e={...p.data,tenantId:scope.tenantId,initiatingUserId:actor(req)};if(e.projectId!==scope.projectId||e.sourceId!=="internal"||e.observability!=="INTERNAL_OBSERVED")return void res.status(400).json({error:"internal_event_boundary_violation"});const pre=canonicalJson(e);try{const q=await appendLedgerEvent({event:e,canonicalPreimage:pre});res.status(201).json(q);}catch(error:any){res.status(error.code==="event_id_conflict"?409:503).json({error:error.code??"activity_ledger_write_failed"});}});

export function projectFilterDateBoundary(value: string, bound: "from" | "to") {
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const timestamp = Date.parse(value);
  if (dateOnly && bound === "to") {
    const midnight = Date.parse(`${value}T00:00:00.000Z`);
    if (!Number.isFinite(midnight) || new Date(midnight).toISOString().slice(0, 10) !== value) return null;
    return { operator: "<" as const, value: new Date(midnight + 86400000).toISOString() };
  }
  return Number.isFinite(timestamp) ? { operator: bound === "from" ? ">=" as const : "<=" as const, value: new Date(timestamp).toISOString() } : null;
}
export function projectFilters(req:Request, values: unknown[]) { const scope=canonicalProjectScope(+req.params.projectId),where=["tenant_id=$1","project_id=$2"]; values.push(scope.tenantId,scope.projectId); const map:{[k:string]:string}={runId:"run_id",agentId:"initiating_agent_id",vendor:"vendor",model:"model",actionType:"action_type",status:"status",observability:"observability"}; for(const [q,col] of Object.entries(map)){const v=req.query[q];if(typeof v==="string"&&v){values.push(v);where.push(`${col}=$${values.length}`);}} for(const q of ["from","to"] as const){const v=req.query[q];if(typeof v==="string"){const boundary=projectFilterDateBoundary(v,q);if(boundary){values.push(boundary.value);where.push(`occurred_at ${boundary.operator} $${values.length}`);}}} return where.join(" AND "); }
agentActivityRouter.get(`${prefix}/projects/:projectId/events`,async(req,res)=>{if(!available(res)||!await owner(req,+req.params.projectId,res))return;const vals:unknown[]=[],where=projectFilters(req,vals),limit=Math.min(Math.max(Number(req.query.limit ?? 100),1),500),offset=Math.max(Number(req.query.offset ?? 0),0);vals.push(limit,offset);const q=await pool.query(`SELECT event_id,run_id,action_id,occurred_at,received_at,source_id,vendor,product,initiating_agent_id,provider,model,model_version,action_type,status,observability,chain_hash FROM ai_action_events WHERE ${where} ORDER BY occurred_at ASC,id ASC LIMIT $${vals.length-1} OFFSET $${vals.length}`,vals);res.json({events:q.rows,limit,offset});});
agentActivityRouter.get(`${prefix}/projects/:projectId/events/:eventId`,async(req,res)=>{if(!available(res)||!await owner(req,+req.params.projectId,res))return;const scope=canonicalProjectScope(+req.params.projectId),q=await pool.query("SELECT * FROM ai_action_events WHERE tenant_id=$1 AND project_id=$2 AND event_id=$3",[scope.tenantId,scope.projectId,req.params.eventId]);if(!q.rows[0])return void res.status(404).json({error:"event_not_found"});res.json(q.rows[0]);});
agentActivityRouter.get(`${prefix}/projects/:projectId/runs/:runId`,async(req,res)=>{if(!available(res)||!await owner(req,+req.params.projectId,res))return;const scope=canonicalProjectScope(+req.params.projectId),q=await pool.query("SELECT * FROM ai_action_events WHERE tenant_id=$1 AND project_id=$2 AND run_id=$3 ORDER BY occurred_at,id",[scope.tenantId,scope.projectId,req.params.runId]);res.json({runId:req.params.runId,timeline:q.rows});});
agentActivityRouter.get(`${prefix}/projects/:projectId/verify`,async(req,res)=>{if(!available(res)||!await owner(req,+req.params.projectId,res))return;const scope=canonicalProjectScope(+req.params.projectId),q=await pool.query("SELECT * FROM ai_action_events WHERE tenant_id=$1 AND project_id=$2 ORDER BY tenant_id,source_id,stream_sequence",[scope.tenantId,scope.projectId]);let prior=new Map<string,string>(),failures:string[]=[];for(const r of q.rows){const key=`${r.tenant_id}:${r.source_id}`, digest=sha256(r.canonical_preimage), expected=sha256(`${r.predecessor_hash??""}:${digest}`);if(r.canonical_digest!==digest||r.chain_hash!==expected||(prior.get(key)??null)!==(r.predecessor_hash??null))failures.push(r.event_id);prior.set(key,r.chain_hash);}res.json({valid:!failures.length,eventCount:q.rows.length,failures});});
const coverageRegistry = [
  { sourceId: "internal", route: "sc-command/propose", status: "PARTIAL" },
  { sourceId: "internal", route: "sc-command/execute", status: "PARTIAL" },
  { sourceId: "internal", route: "sc-cmmc-coach", status: "SCOPE_REQUIRED" },
  { sourceId: "internal", route: "nuclear-ai", status: "SCOPE_REQUIRED" },
  { sourceId: "internal", route: "govrnd-chain-relay", status: "SCOPE_REQUIRED" },
] satisfies ReadonlyArray<{sourceId:string;route:string;status:"INSTRUMENTED"|"PARTIAL"|"SCOPE_REQUIRED"|"NOT_INSTRUMENTED"}>;
export function coverageStatus(status: "INSTRUMENTED"|"PARTIAL"|"SCOPE_REQUIRED"|"NOT_INSTRUMENTED", observed: boolean) {
  return (status==="PARTIAL"||status==="INSTRUMENTED")&&!observed ? "NOT_OBSERVED" : status;
}
agentActivityRouter.get(`${prefix}/projects/:projectId/coverage-health`,async(req,res)=>{
  if(!available(res)||!await owner(req,+req.params.projectId,res))return;
  const scope=canonicalProjectScope(+req.params.projectId), values:unknown[]=[scope.tenantId,scope.projectId];
  let range=""; for(const bound of ["from","to"] as const){const raw=req.query[bound];if(typeof raw==="string"){const b=projectFilterDateBoundary(raw,bound);if(b){values.push(b.value);range+=` AND occurred_at ${b.operator} $${values.length}`;}}}
  const counters=await pool.query("SELECT * FROM ai_ledger_coverage WHERE tenant_id=$1 AND project_id=$2",[scope.tenantId,scope.projectId]);
  const events=await pool.query(`SELECT source_id,tool_ref,COUNT(*)::bigint AS events,COUNT(*) FILTER(WHERE status='FAILURE')::bigint AS failures,MAX(occurred_at) AS last_event_at,COALESCE(jsonb_agg(coverage_limitations),'[]'::jsonb) AS limitations FROM ai_action_events WHERE tenant_id=$1 AND project_id=$2${range} GROUP BY source_id,tool_ref`,values);
  const runs=await pool.query(`SELECT COUNT(*) FILTER(WHERE starts=0)::bigint AS missing_start,COUNT(*) FILTER(WHERE terminals=0)::bigint AS missing_terminal FROM (SELECT run_id,COUNT(*) FILTER(WHERE action_type='RUN_STARTED') starts,COUNT(*) FILTER(WHERE action_type IN ('RUN_COMPLETED','ERROR')) terminals FROM ai_action_events WHERE tenant_id=$1 AND project_id=$2${range} GROUP BY run_id) r`,values);
  const verify=await pool.query("SELECT event_id,canonical_preimage,canonical_digest,predecessor_hash,chain_hash,tenant_id,source_id,stream_sequence FROM ai_action_events WHERE tenant_id=$1 AND project_id=$2 ORDER BY source_id,stream_sequence",[scope.tenantId,scope.projectId]);
  let prior=new Map<string,string>(), invalid=0; for(const r of verify.rows){const expected=sha256(`${r.predecessor_hash??""}:${sha256(r.canonical_preimage)}`);if(r.canonical_digest!==sha256(r.canonical_preimage)||r.chain_hash!==expected||(prior.get(r.source_id)??null)!==(r.predecessor_hash??null))invalid++;prior.set(r.source_id,r.chain_hash);}
  const counterByRoute=new Map<string, any>(counters.rows.map(r=>[r.route,r])); const eventByRoute=new Map<string, any>(events.rows.map(r=>[r.tool_ref==="tool:sc-command-propose"?"sc-command/propose":r.tool_ref==="tool:sc-command-execute"?"sc-command/execute":"",r]));
  const rangeLabels={from:typeof req.query.from==="string"?req.query.from:null,to:typeof req.query.to==="string"?req.query.to:null};
  res.json({checkedAt:new Date().toISOString(),allTime:{chainVerification:{valid:invalid===0,invalidEventCount:invalid}},selectedRange:{...rangeLabels,runs:{missingStart:Number(runs.rows[0]?.missing_start??0),missingTerminal:Number(runs.rows[0]?.missing_terminal??0)}},routes:coverageRegistry.map(reg=>{const c=counterByRoute.get(reg.route),e=eventByRoute.get(reg.route);const limits=(e?.limitations??[]).flat().reduce((a:Record<string,number>,x:string)=>{a[x]=(a[x]??0)+1;return a;},{});const observed=!!c||!!e;return {sourceId:reg.sourceId,route:reg.route,status:coverageStatus(reg.status,observed),allTime:{invocationCount:Number(c?.invocation_count??0),scopedInvocationCount:Number(c?.scoped_invocation_count??0),eventCount:Number(c?.event_count??0),failedEventCount:Number(c?.failed_event_count??0),lastInvocationAt:c?.last_invocation_at??null,lastEventAt:c?.last_event_at??null,lastErrorCode:c?.last_error_code??null},selectedRange:{eventCount:Number(e?.events??0),failedEventCount:Number(e?.failures??0),lastEventAt:e?.last_event_at??null,limitations:limits}};})});
});
agentActivityRouter.get(`${prefix}/projects/:projectId/export`,async(req,res)=>{if(!available(res)||!await owner(req,+req.params.projectId,res))return;const vals:unknown[]=[],where=projectFilters(req,vals),q=await pool.query(`SELECT * FROM ai_action_events WHERE ${where} ORDER BY occurred_at,id`,vals);const evidence={contract:"enterprise-ai-activity-ledger/v1",projectId:+req.params.projectId,events:q.rows,coverage:{statement:"This export contains only received ledger events in the selected filters; absence is not evidence an AI action did not occur.",omissions:["raw prompts, documents, inputs, outputs, and results are deliberately not retained","sources may report NOT_PROVIDED observability or coverage limitations"],eventCoverageLimitations:q.rows.flatMap(r=>r.coverage_limitations??[])}};res.type("application/json").attachment(`ai-activity-ledger-${req.params.projectId}.json`).send(canonicalJson({...evidence,exportDigest:sha256(canonicalJson(evidence))}));});

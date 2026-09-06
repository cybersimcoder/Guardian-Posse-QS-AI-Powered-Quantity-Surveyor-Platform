import { pool } from "@workspace/db";

let ready = false;
let bootstrap: Promise<void> | null = null;

/** Starts provisioning only when a ledger boundary explicitly needs it. */
export function ensureAgentActivityLedgerReady(): Promise<void> {
  if (bootstrap) return bootstrap;
  bootstrap = (async () => {
  await pool.query(`CREATE TABLE IF NOT EXISTS ai_ledger_sources (
    id SERIAL PRIMARY KEY, tenant_id TEXT NOT NULL, project_id INTEGER NOT NULL REFERENCES qs_projects(id) ON DELETE CASCADE, source_id TEXT NOT NULL, vendor TEXT NOT NULL, product TEXT NOT NULL, ingestion_mode TEXT NOT NULL, key_id TEXT NOT NULL, public_key TEXT NOT NULL, public_key_fingerprint TEXT NOT NULL, active BOOLEAN NOT NULL DEFAULT true, revoked_at TIMESTAMPTZ, expires_at TIMESTAMPTZ, enrolled_by TEXT NOT NULL, enrolled_at TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE(tenant_id,project_id,source_id,key_id))`);
  await pool.query(`CREATE TABLE IF NOT EXISTS ai_action_events (id BIGSERIAL PRIMARY KEY,event_id UUID NOT NULL UNIQUE,run_id UUID NOT NULL,action_id UUID NOT NULL,correlation_id UUID,occurred_at TIMESTAMPTZ NOT NULL,received_at TIMESTAMPTZ NOT NULL DEFAULT now(),tenant_id TEXT NOT NULL,project_id INTEGER NOT NULL REFERENCES qs_projects(id) ON DELETE CASCADE,source_id TEXT NOT NULL,vendor TEXT NOT NULL,product TEXT NOT NULL,initiating_user_id TEXT,initiating_agent_id TEXT,provider TEXT,model TEXT,model_version TEXT,action_type TEXT NOT NULL,purpose TEXT,classification TEXT,policy_decision TEXT,policy_metadata JSONB,approval_id TEXT,approval_metadata JSONB,target_ref TEXT,tool_ref TEXT,api_ref TEXT,document_ref TEXT,prompt_sha256 TEXT,prompt_bytes BIGINT,input_sha256 TEXT,input_bytes BIGINT,output_sha256 TEXT,output_bytes BIGINT,result_sha256 TEXT,result_bytes BIGINT,status TEXT,latency_ms INTEGER,error_code TEXT,observability TEXT NOT NULL,canonical_preimage TEXT NOT NULL,canonical_digest TEXT NOT NULL,predecessor_hash TEXT,chain_hash TEXT NOT NULL,signature TEXT,key_id TEXT,coverage_limitations JSONB NOT NULL DEFAULT '[]',stream_sequence BIGINT NOT NULL,UNIQUE(tenant_id,project_id,source_id,stream_sequence))`);
  await pool.query(`CREATE TABLE IF NOT EXISTS ai_ledger_ingest_nonces (id BIGSERIAL PRIMARY KEY,tenant_id TEXT NOT NULL,project_id INTEGER NOT NULL REFERENCES qs_projects(id) ON DELETE CASCADE,source_id TEXT NOT NULL,key_id TEXT NOT NULL,nonce_sha256 TEXT NOT NULL,request_sha256 TEXT NOT NULL,expires_at TIMESTAMPTZ NOT NULL,used_at TIMESTAMPTZ NOT NULL DEFAULT now(),UNIQUE(tenant_id,project_id,source_id,key_id,nonce_sha256))`);
  await pool.query(`CREATE TABLE IF NOT EXISTS ai_ledger_coverage (id BIGSERIAL PRIMARY KEY,tenant_id TEXT NOT NULL,project_id INTEGER NOT NULL REFERENCES qs_projects(id) ON DELETE CASCADE,source_id TEXT NOT NULL,route TEXT NOT NULL,invocation_count BIGINT NOT NULL DEFAULT 0,scoped_invocation_count BIGINT NOT NULL DEFAULT 0,event_count BIGINT NOT NULL DEFAULT 0,failed_event_count BIGINT NOT NULL DEFAULT 0,last_invocation_at TIMESTAMPTZ,last_event_at TIMESTAMPTZ,last_error_code TEXT,UNIQUE(tenant_id,project_id,source_id,route))`);
    ready = true;
  })().catch(error => {
    console.error("[agent-activity-ledger] bootstrap unavailable:", error instanceof Error ? error.message : error);
    throw error;
  });
  return bootstrap;
}
export const agentActivityLedgerAvailable = () => ready;
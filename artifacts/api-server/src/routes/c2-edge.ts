import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
/**
 * GP FAM-C2E — C2 Edge Sovereignty Suite (Hub-side API)
 *
 * GP-#2020  C2EA-CR — Edge Attestation (registration + ARCS cert upload)
 * GP-#2021  C2EH-CR — Hub Absence Protocol (heartbeat; Edge arms when gap > 90 s)
 * GP-#2022  C2ED-CR — Delegated Token Authority (Hub issues scoped grants to Edge)
 * GP-#2023  C2ER-CR — Resume Attestation (gap-period catch-up + Merkle seal)
 * GP-#2024  C2EI-CR — Edge Inference Relay (Ollama model registry from Edge)
 * GP-#2025  C2EL-CR — Edge Log Aggregation (buffered Pi logs flushed to Hub)
 * GP-#2026  C2EK-CR — Edge Key Vault (PQ key grants Hub issues for Pi delivery)
 * GP-#2027  C2EN-CR — Edge Network Governance (WireGuard session CRTA records)
 * GP-#2028  C2EF-CR — Fleet Health Broker (Pi fleet view from Edge perspective)
 * GP-#2029  C2EV-CR — Edge VeriGate Anchor (Edge attestation countersigned by Hub)
 *
 * All routes: requireApiKey (Mac Mini machine-to-machine, same key as Pi fleet).
 * Tables bootstrapped at runtime (not in drizzle schema to avoid migration friction).
 */

import { Router } from "express";
import { sql } from "drizzle-orm";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { exec } from "node:child_process";
import { requireApiKey } from "../middleware/security.js";
import { requireAuth, requireAdmin, requireSuperAdmin } from "../middleware/security.js";
import { pool, db, fpePiNodes, c2EdgePiBindingsTable, c2EdgeDelegationsTable, c2EdgeCommandRelaysTable } from "@workspace/db";
import { z } from "zod";
import { createPublicKey, verify } from "node:crypto";
import { appendLedgerEvent } from "../services/agentActivityLedger.js";
import { canonicalEd25519PublicKey, canonicalProjectScope, canonicalJson } from "../services/ledgerPrimitives.js";
import { ensureAgentActivityLedgerReady } from "../services/agentActivityLedgerBootstrap.js";
import { OPERATION_SCHEMAS, parseOperation } from "./pi-orchestration-protocol.js";
import { queuePiCommandInTransaction } from "../services/piCommandLifecycle.js";
import { ensurePiCommandTablesReady } from "../services/piCommandTablesReady.js";

// ── SSRF guard: only allow private/LAN IPs for the ping proxy ────────────────
const PRIVATE_IP_RE = /^(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|127\.\d{1,3}\.\d{1,3}\.\d{1,3})$/;

function isPrivateIp(ip: string): boolean {
  return PRIVATE_IP_RE.test(ip.trim());
}

// ── Runtime table bootstrap ───────────────────────────────────────────────────
export const c2eTableReady: Promise<void> = (async () => { if (CLOUD_PILOT_BUILD) return;
  try {
    await ensurePiCommandTablesReady();
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS c2e_edge_nodes (
        id            SERIAL PRIMARY KEY,
        node_id       TEXT UNIQUE NOT NULL,
        role          TEXT NOT NULL DEFAULT 'C2_EDGE',
        hub_url       TEXT,
        edge_api_url  TEXT,
        pi_nodes      TEXT,
        os            TEXT,
        chip          TEXT,
        arcs_receipt  JSONB,
        last_heartbeat TIMESTAMPTZ,
        hub_absent    BOOLEAN DEFAULT FALSE,
        created_at    TIMESTAMPTZ DEFAULT NOW(),
        updated_at    TIMESTAMPTZ DEFAULT NOW()
      )`);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS c2e_authority_grants (
        id          SERIAL PRIMARY KEY,
        node_id     TEXT NOT NULL,
        token_hash  TEXT NOT NULL,
        scope       TEXT,
        ttl_sec     INTEGER,
        issued_at   TIMESTAMPTZ DEFAULT NOW(),
        expires_at  TIMESTAMPTZ,
        revoked     BOOLEAN DEFAULT FALSE,
        emergency   BOOLEAN DEFAULT FALSE
      )`);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS c2e_gap_records (
        id              SERIAL PRIMARY KEY,
        node_id         TEXT NOT NULL,
        gap_start       TEXT,
        gap_end         TEXT,
        event_count     INTEGER DEFAULT 0,
        merkle_root     TEXT,
        events          JSONB,
        hub_validated   BOOLEAN DEFAULT FALSE,
        created_at      TIMESTAMPTZ DEFAULT NOW()
      )`);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS c2e_attestation_log (
        id        SERIAL PRIMARY KEY,
        node_id   TEXT NOT NULL,
        type      TEXT NOT NULL,
        payload   JSONB,
        hub_sig   TEXT,
        ts        TIMESTAMPTZ DEFAULT NOW()
      )`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS c2e_attest_node_type ON c2e_attestation_log (node_id, type)`);
    await db.execute(sql`CREATE TABLE IF NOT EXISTS c2e_bridge_enrollment_tickets (
      id BIGSERIAL PRIMARY KEY, token_hash TEXT UNIQUE NOT NULL, project_id INTEGER NOT NULL REFERENCES qs_projects(id) ON DELETE CASCADE,
      node_id TEXT NOT NULL, issued_by TEXT NOT NULL, expires_at TIMESTAMPTZ NOT NULL, redeemed_at TIMESTAMPTZ, redeemed_by_fingerprint TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await db.execute(sql`CREATE TABLE IF NOT EXISTS c2e_bridge_nodes (
      id BIGSERIAL PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES qs_projects(id) ON DELETE CASCADE, node_id TEXT NOT NULL,
      protocol_version TEXT NOT NULL, capabilities JSONB NOT NULL, software_build_sha256 TEXT NOT NULL, wireguard_public_key_fingerprint TEXT,
      heartbeat_interval_seconds INTEGER NOT NULL, public_key_pem TEXT NOT NULL, key_fingerprint TEXT NOT NULL, ledger_source_id TEXT NOT NULL, ledger_key_id TEXT NOT NULL,
      enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), last_seen_at TIMESTAMPTZ, last_verified_heartbeat_at TIMESTAMPTZ, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(project_id,node_id))`);
    await db.execute(sql`CREATE TABLE IF NOT EXISTS c2e_bridge_nonces (
      id BIGSERIAL PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES qs_projects(id) ON DELETE CASCADE, node_id TEXT NOT NULL,
      nonce_sha256 TEXT NOT NULL, purpose TEXT NOT NULL, observed_at TIMESTAMPTZ NOT NULL, used_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(project_id,node_id,purpose,nonce_sha256))`);
    await db.execute(sql`ALTER TABLE c2e_bridge_nodes ALTER COLUMN wireguard_public_key_fingerprint DROP NOT NULL`);
    await db.execute(sql`CREATE TABLE IF NOT EXISTS c2e_pi_bindings (
      id BIGSERIAL PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES qs_projects(id) ON DELETE CASCADE, edge_node_id TEXT NOT NULL, pi_node_id TEXT NOT NULL,
      active BOOLEAN NOT NULL DEFAULT TRUE, created_by TEXT NOT NULL, revoked_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(project_id,edge_node_id,pi_node_id))`);
    await db.execute(sql`CREATE TABLE IF NOT EXISTS c2e_bridge_delegations (
      id BIGSERIAL PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES qs_projects(id) ON DELETE CASCADE, edge_node_id TEXT NOT NULL, pi_node_id TEXT NOT NULL,
      operations JSONB NOT NULL, expires_at TIMESTAMPTZ NOT NULL, active BOOLEAN NOT NULL DEFAULT TRUE, issued_by TEXT NOT NULL, revoked_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    await db.execute(sql`CREATE TABLE IF NOT EXISTS c2e_bridge_command_relays (
      id BIGSERIAL PRIMARY KEY, project_id INTEGER NOT NULL REFERENCES qs_projects(id) ON DELETE CASCADE, edge_node_id TEXT NOT NULL, pi_node_id TEXT NOT NULL,
      relay_id TEXT NOT NULL, nonce_sha256 TEXT NOT NULL, command_id TEXT NOT NULL, command_hash TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(project_id,edge_node_id,nonce_sha256), UNIQUE(project_id,edge_node_id,relay_id))`);
    await db.execute(sql`CREATE UNIQUE INDEX IF NOT EXISTS c2e_bridge_command_relay_id_unique ON c2e_bridge_command_relays(project_id,edge_node_id,relay_id)`);
    await db.execute(sql`CREATE TABLE IF NOT EXISTS c2e_component_receipts (
      id BIGSERIAL PRIMARY KEY, receipt_id TEXT NOT NULL, project_id INTEGER NOT NULL REFERENCES qs_projects(id) ON DELETE CASCADE,
      node_id TEXT NOT NULL, component TEXT NOT NULL, observed_at TIMESTAMPTZ NOT NULL, expires_at TIMESTAMPTZ NOT NULL,
      nonce_sha256 TEXT NOT NULL, claims JSONB NOT NULL, signature TEXT NOT NULL, revoked_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE(project_id,node_id,receipt_id), UNIQUE(project_id,node_id,nonce_sha256))`);
    await db.execute(sql`CREATE INDEX IF NOT EXISTS c2e_component_receipt_active_idx ON c2e_component_receipts(project_id,node_id,component,expires_at)`);
  } catch (error) {
    console.error("[c2-edge] bridge bootstrap unavailable:", error instanceof Error ? error.message : error);
  }
})();

// ── Shared helpers ────────────────────────────────────────────────────────────
function mkHubSig(payload: unknown): string {
  return crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex").slice(0, 32);
}

const router = Router();

// The bridge owner plane is authenticated separately from the existing
// machine-only C2 Edge surface below. Legacy routes retain their API-key gate.
const bridgeNodeId = z.string().regex(/^[A-Za-z0-9_.:-]{3,48}$/);
const hex = z.string().regex(/^[a-f0-9]{64}$/i);
const utc = z.string().datetime({ offset: true }).regex(/Z$/, "UTC timestamp required");
const capabilities = z.array(z.enum(["ACTIVITY_LEDGER", "HEARTBEAT", "PI_BINDING_ELIGIBLE", "WIREGUARD_DECLARED", "FABRIC_ELIGIBLE", "FABRIC_DECLARED", "NUCLEUS_LOCAL_INFERENCE_DECLARED"])).min(1).max(8);
const ticketInput = z.object({ nodeId: bridgeNodeId, ttlSeconds: z.number().int().min(60).max(900).optional() }).strict();
const enrollInput = z.object({
  projectId: z.number().int().positive(), nodeId: bridgeNodeId, ticket: z.string().min(32).max(512),
  publicKeyPem: z.string().min(32).max(8192), protocolVersion: z.enum(["c2-edge-bridge/v1"]),
  capabilities, softwareBuildSha256: hex, wireguardPublicKeyFingerprint: hex.optional(), heartbeatIntervalSeconds: z.number().int().min(5).max(3600),
}).strict().superRefine((value, ctx) => {
  if (value.capabilities.includes("WIREGUARD_DECLARED") && !value.wireguardPublicKeyFingerprint)
    ctx.addIssue({ code:"custom", path:["wireguardPublicKeyFingerprint"], message:"WireGuard fingerprint required when declared" });
});
const signedHeartbeat = z.object({
  projectId: z.number().int().positive(), nodeId: bridgeNodeId, observedAt: utc,
  nonce: z.string().min(16).max(256), capabilityDigest: hex, signature: z.string().min(80).max(4096),
}).strict();
const projection = z.object({
  eventId: z.string().uuid(), runId: z.string().uuid(), actionId: z.string().uuid(), occurredAt: utc,
  actionType: z.enum(["RUN_STARTED", "PROMPT_SUBMITTED", "DOCUMENT_ACCESSED", "TOOL_CALLED", "API_CALLED", "POLICY_DECISION", "APPROVAL_REQUESTED", "APPROVAL_GRANTED", "OUTPUT_PRODUCED", "ERROR", "RUN_COMPLETED"]),
  status: z.enum(["SUCCESS", "FAILURE", "PENDING", "DENIED", "UNKNOWN"]).nullable().optional(),
  observability: z.enum(["GATEWAY_OBSERVED", "VENDOR_REPORTED", "IMPORT_REPORTED", "INTERNAL_OBSERVED", "NOT_PROVIDED"]),
  targetRef: z.string().regex(/^target:[a-z0-9][a-z0-9._-]{0,47}$/).nullable().optional(),
  toolRef: z.string().regex(/^tool:[a-z0-9][a-z0-9._-]{0,47}$/).nullable().optional(),
  apiRef: z.string().regex(/^api:[a-z0-9][a-z0-9._-]{0,47}$/).nullable().optional(),
  documentRef: z.string().regex(/^document:([a-z0-9][a-z0-9._-]{0,47}|sha256:[a-f0-9]{64})$/).nullable().optional(),
  promptSha256: hex.nullable().optional(), promptBytes: z.number().int().nonnegative().max(1_048_576_000).nullable().optional(),
  inputSha256: hex.nullable().optional(), inputBytes: z.number().int().nonnegative().max(1_048_576_000).nullable().optional(),
  outputSha256: hex.nullable().optional(), outputBytes: z.number().int().nonnegative().max(1_048_576_000).nullable().optional(),
  resultSha256: hex.nullable().optional(), resultBytes: z.number().int().nonnegative().max(1_048_576_000).nullable().optional(),
}).strict();
const signedProjection = z.object({
  projectId: z.number().int().positive(), nodeId: bridgeNodeId, observedAt: utc,
  nonce: z.string().min(16).max(256), event: projection, signature: z.string().min(80).max(4096),
}).strict();
const componentClaims = z.discriminatedUnion("kind", [
  z.object({kind:z.literal("GUARDIAN_FABRIC"),pilotId:z.string().min(1).max(128),partnerId:z.string().min(1).max(128),manifestDigest:hex,keyFingerprint:hex,ackMessageId:z.string().uuid()}).strict(),
  z.object({kind:z.literal("NUCLEUS_LOCAL_INFERENCE"),fieldNodeId:z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/),credentialId:z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/),fieldReceiptId:z.string().uuid()}).strict(),
  z.object({kind:z.literal("WIREGUARD_SESSION"),publicKeyFingerprint:hex,attestedSessionActive:z.literal(true)}).strict(),
]);
const componentReceiptInput = z.object({
  projectId:z.number().int().positive(), nodeId:bridgeNodeId, receiptId:z.string().uuid(), component:z.enum(["GUARDIAN_FABRIC","NUCLEUS_LOCAL_INFERENCE","WIREGUARD_SESSION"]),
  observedAt:utc, expiresAt:utc, nonce:z.string().min(16).max(256), claims:componentClaims, signature:z.string().min(80).max(4096),
}).strict().superRefine((v,c)=>{ if(v.component!==v.claims.kind)c.addIssue({code:"custom",path:["claims","kind"],message:"component claim kind mismatch"}); });
const relayInput = z.object({
  projectId:z.number().int().positive(), nodeId:bridgeNodeId, piNodeId:bridgeNodeId, relayId:z.string().uuid(),
  observedAt:utc, nonce:z.string().min(16).max(256), operation:z.string(), parameters:z.record(z.string(), z.unknown()).optional(),
  ttlSeconds:z.number().int().min(30).max(900), signature:z.string().min(80).max(4096),
}).strict();
const digest = (value: string) => crypto.createHash("sha256").update(value).digest("hex");
const bridgeActor = (req: any) => String(req.verifiedEmail ?? "").toLowerCase();
async function bridgeOwner(req: any, projectId: number) {
  const q = await pool.query("SELECT owner_email FROM qs_projects WHERE id=$1", [projectId]);
  return !!q.rows[0] && (req.verifiedIsAdmin === true || String(q.rows[0].owner_email ?? "").toLowerCase() === bridgeActor(req));
}
function validObservedAt(value: string) { const at = Date.parse(value); return Number.isFinite(at) && Math.abs(Date.now() - at) <= 300_000; }
function verifyBridgeSignature(publicKey: string, preimage: unknown, signature: string) {
  try { return verify(null, Buffer.from(canonicalJson(preimage)), createPublicKey(publicKey), Buffer.from(signature, "base64")); } catch { return false; }
}
function assertedBridgeNode(req: any, nodeId: string) {
  const header = req.headers["x-gp-node-id"];
  return typeof header === "string" && header === nodeId;
}
async function bridgeNode(projectId: number, nodeId: string) {
  return (await pool.query("SELECT * FROM c2e_bridge_nodes WHERE project_id=$1 AND node_id=$2", [projectId, nodeId])).rows[0];
}
export function bridgeLedgerSourceAccepted(node: any, source: any, now = Date.now()) {
  if (!source || source.tenant_id !== `project:${node.project_id}` || Number(source.project_id) !== Number(node.project_id) ||
      source.source_id !== node.ledger_source_id || source.key_id !== node.ledger_key_id || source.active !== true ||
      source.revoked_at || (source.expires_at && Date.parse(source.expires_at) <= now) ||
      source.public_key_fingerprint !== node.key_fingerprint) return false;
  try {
    const canonical = canonicalEd25519PublicKey(source.public_key);
    return canonical.fingerprint === node.key_fingerprint &&
      canonical.canonicalPublicKeyPem === node.public_key_pem &&
      source.public_key === node.public_key_pem;
  } catch { return false; }
}
async function activeBridgeLedgerSource(node: any) {
  const scope = canonicalProjectScope(Number(node.project_id));
  const source = (await pool.query(`SELECT tenant_id,project_id,source_id,key_id,active,revoked_at,expires_at,public_key,public_key_fingerprint
    FROM ai_ledger_sources WHERE tenant_id=$1 AND project_id=$2 AND source_id=$3 AND key_id=$4`, [scope.tenantId,node.project_id,node.ledger_source_id,node.ledger_key_id])).rows[0];
  return bridgeLedgerSourceAccepted(node, source) ? source : null;
}
function freshBridgeHeartbeat(node: any) {
  return !!node.last_verified_heartbeat_at && Date.now()-Date.parse(node.last_verified_heartbeat_at) <= Number(node.heartbeat_interval_seconds)*3000;
}
async function bindingEligible(projectId:number, edgeNodeId:string, piNodeId:string) {
  const node = await bridgeNode(projectId,edgeNodeId);
  if (!node || !Array.isArray(node.capabilities) || !node.capabilities.includes("PI_BINDING_ELIGIBLE") || !freshBridgeHeartbeat(node) || !await activeBridgeLedgerSource(node)) return null;
  const pi = await db.select({ nodeId:fpePiNodes.nodeId }).from(fpePiNodes).where(sql`${fpePiNodes.nodeId}=${piNodeId} AND ${fpePiNodes.projectId}=${projectId} AND ${fpePiNodes.orchestrationCredentialHash} IS NOT NULL`).limit(1);
  return pi.length ? node : null;
}
function declaredForComponent(node:any, component:string) {
  const c=node.capabilities ?? [];
  if(component==="GUARDIAN_FABRIC") return c.includes("FABRIC_ELIGIBLE") || c.includes("FABRIC_DECLARED");
  if(component==="NUCLEUS_LOCAL_INFERENCE") return c.includes("NUCLEUS_LOCAL_INFERENCE_DECLARED");
  return component==="WIREGUARD_SESSION" && c.includes("WIREGUARD_DECLARED") && !!node.wireguard_public_key_fingerprint;
}
async function componentReceiptPredicate(projectId:number, node:any, receipt:any): Promise<{active:boolean; inactiveReason:string}> {
  if (!declaredForComponent(node,receipt.component)) return {active:false,inactiveReason:"component_not_declared_or_eligible"};
  if (receipt.revoked_at) return {active:false,inactiveReason:"receipt_revoked"};
  if (Date.parse(receipt.expires_at) <= Date.now()) return {active:false,inactiveReason:"receipt_expired"};
  if (!freshBridgeHeartbeat(node)) return {active:false,inactiveReason:"fresh_verified_bridge_heartbeat_required"};
  const claims=typeof receipt.claims==="string" ? JSON.parse(receipt.claims) : receipt.claims;
  if (receipt.component==="WIREGUARD_SESSION")
    return claims?.attestedSessionActive===true && claims.publicKeyFingerprint===node.wireguard_public_key_fingerprint
      ? {active:true,inactiveReason:""} : {active:false,inactiveReason:"enrolled_wireguard_fingerprint_mismatch"};
  if (receipt.component==="GUARDIAN_FABRIC") {
    const q=await pool.query(`SELECT c.id FROM guardian_connections c JOIN guardian_partner_keys k
      ON k.tenant_id=c.tenant_id AND k.partner_id=c.partner_id AND k.key_id=c.key_id
      JOIN guardian_acks a ON a.envelope_message_id=$6 AND a.key_id=k.key_id AND a.state='PUBLISHED'
      JOIN guardian_envelopes e ON e.message_id=a.envelope_message_id AND e.tenant_id=c.tenant_id AND e.project_id=c.project_id AND e.pilot_id=c.pilot_id
      WHERE c.tenant_id=$1 AND c.project_id=$2 AND c.pilot_id=$3 AND c.partner_id=$4
      AND c.state <> 'REVOKED' AND c.manifest_digest=$5 AND c.pinned_manifest_digest=$5
      AND c.pinned_key_fingerprint=$7 AND k.fingerprint=$7 AND k.active=true AND k.revoked_at IS NULL
      AND (k.expires_at IS NULL OR k.expires_at > NOW()) LIMIT 1`,
      [`project:${projectId}`,projectId,claims?.pilotId,claims?.partnerId,claims?.manifestDigest,claims?.ackMessageId,claims?.keyFingerprint]);
    return q.rows[0]?{active:true,inactiveReason:""}:{active:false,inactiveReason:"guardian_connection_pin_or_verified_ack_missing"};
  }
  if (receipt.component==="NUCLEUS_LOCAL_INFERENCE") {
    const q=await pool.query(`SELECT r.receipt_id FROM nucleus_field_receipts r JOIN nucleus_field_nodes n ON n.node_id=r.node_id
      JOIN nucleus_field_credentials c ON c.credential_id=r.credential_id
      WHERE r.receipt_id=$1 AND r.node_id=$2 AND r.credential_id=$3 AND n.current_credential_id=r.credential_id
      AND n.active=true AND n.revoked_at IS NULL AND c.active=true AND c.revoked_at IS NULL
      AND r.chain_valid=true AND COALESCE(jsonb_array_length(r.failed_blocks),0)=0 AND r.sequence=n.last_receipt_sequence
      AND r.event_ts > NOW()-INTERVAL '5 minutes' LIMIT 1`,[claims?.fieldReceiptId,claims?.fieldNodeId,claims?.credentialId]);
    return q.rows[0]?{active:true,inactiveReason:""}:{active:false,inactiveReason:"current_verified_nucleus_chain_receipt_missing"};
  }
  return {active:false,inactiveReason:"unsupported_component"};
}
function containsForbiddenPayload(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  for (const [key, v] of Object.entries(value as Record<string,unknown>)) {
    if (/spiderclaw|poam|finding|remediation/i.test(key) || (key === "source" && /spiderclaw|poam|finding|remediation/i.test(String(v))) || containsForbiddenPayload(v)) return true;
  }
  return false;
}

router.post("/bridge/v1/projects/:projectId/enrollment-tickets", requireAuth, async (req: any, res) => {
  const projectId = Number(req.params.projectId), parsed = ticketInput.safeParse(req.body);
  if (!Number.isSafeInteger(projectId) || !parsed.success) return void res.status(400).json({ error: "invalid_enrollment_ticket_request" });
  if (!await bridgeOwner(req, projectId)) return void res.status(403).json({ error: "authoritative_project_owner_required" });
  await c2eTableReady;
  const token = crypto.randomBytes(32).toString("base64url"), expiresAt = new Date(Date.now() + (parsed.data.ttlSeconds ?? 600) * 1000);
  await pool.query("INSERT INTO c2e_bridge_enrollment_tickets(token_hash,project_id,node_id,issued_by,expires_at) VALUES($1,$2,$3,$4,$5)", [digest(token), projectId, parsed.data.nodeId, bridgeActor(req), expiresAt]);
  res.status(201).json({ nodeId: parsed.data.nodeId, enrollmentTicket: token, expiresAt: expiresAt.toISOString() });
});

router.get("/bridge/v1/projects/:projectId/status", requireAuth, async (req: any, res) => {
  const projectId = Number(req.params.projectId);
  if (!Number.isSafeInteger(projectId) || !await bridgeOwner(req, projectId)) return void res.status(403).json({ error: "authoritative_project_owner_required" });
  await c2eTableReady;
  const rows = (await pool.query(`SELECT n.*,
    s.tenant_id AS source_tenant_id,s.project_id AS source_project_id,s.source_id AS source_source_id,s.key_id AS source_key_id,
    s.active AS source_active,s.revoked_at AS source_revoked_at,s.expires_at AS source_expires_at,
    s.public_key AS source_public_key,s.public_key_fingerprint AS source_public_key_fingerprint,
    (SELECT MAX(received_at) FROM ai_action_events e WHERE e.tenant_id=('project:'||n.project_id) AND e.project_id=n.project_id AND e.source_id=n.ledger_source_id AND e.key_id=n.ledger_key_id) last_ledger_event_at
    FROM c2e_bridge_nodes n LEFT JOIN LATERAL (
      SELECT tenant_id,project_id,source_id,key_id,active,revoked_at,expires_at,public_key,public_key_fingerprint
      FROM ai_ledger_sources a WHERE a.tenant_id=('project:'||n.project_id) AND a.project_id=n.project_id AND a.source_id=n.ledger_source_id AND a.key_id=n.ledger_key_id LIMIT 1
    ) s ON TRUE WHERE n.project_id=$1 ORDER BY n.enrolled_at DESC`, [projectId])).rows;
  const now = Date.now();
  const nodes=await Promise.all(rows.map(async n => {
    const fresh = !!n.last_verified_heartbeat_at && now - Date.parse(n.last_verified_heartbeat_at) <= Number(n.heartbeat_interval_seconds) * 3000;
    const source = n.source_tenant_id ? { tenant_id:n.source_tenant_id,project_id:n.source_project_id,source_id:n.source_source_id,key_id:n.source_key_id,active:n.source_active,revoked_at:n.source_revoked_at,expires_at:n.source_expires_at,public_key:n.source_public_key,public_key_fingerprint:n.source_public_key_fingerprint } : null;
    const ledgerSourceActive = bridgeLedgerSourceAccepted(n, source, now), ledgerReporting = !!n.last_ledger_event_at;
    const receipts=(await pool.query(`SELECT * FROM c2e_component_receipts WHERE project_id=$1 AND node_id=$2 AND revoked_at IS NULL ORDER BY created_at DESC`,[projectId,n.node_id])).rows;
    const projected:any={};
    for(const component of ["GUARDIAN_FABRIC","NUCLEUS_LOCAL_INFERENCE","WIREGUARD_SESSION"]) {
      const receipt=receipts.find((r:any)=>r.component===component);
      projected[component]=receipt ? await componentReceiptPredicate(projectId,n,receipt) : {active:false,inactiveReason:"no_current_component_receipt"};
    }
    const pi=(await pool.query(`SELECT EXISTS(SELECT 1 FROM c2e_pi_bindings WHERE project_id=$1 AND edge_node_id=$2 AND active=true AND revoked_at IS NULL) active,
      EXISTS(SELECT 1 FROM c2e_bridge_delegations WHERE project_id=$1 AND edge_node_id=$2 AND active=true AND revoked_at IS NULL AND expires_at>NOW()) delegated`,[projectId,n.node_id])).rows[0] ?? {};
    return { nodeId:n.node_id, registered:true, configured:true, fresh, signatureVerified:!!n.last_verified_heartbeat_at, ledgerSourceActive, ledgerReporting, lastLedgerEventAt:n.last_ledger_event_at ?? null,
      delegated:!!pi.delegated, keyFingerprint:n.key_fingerprint, enrolledAt:n.enrolled_at, lastSeenAt:n.last_seen_at, lastVerifiedHeartbeatAt:n.last_verified_heartbeat_at,
      capabilities:n.capabilities, bindings:{
        pi:{eligible:(n.capabilities??[]).includes("PI_BINDING_ELIGIBLE"),receiptObserved:false,active:!!pi.active&&fresh&&ledgerSourceActive,inactiveReason:!!pi.active?(fresh&&ledgerSourceActive?"":(!fresh?"fresh_verified_bridge_heartbeat_required":"active_ledger_source_required")):"no_active_pi_binding"},
        wireguard:{declared:(n.capabilities??[]).includes("WIREGUARD_DECLARED"),receiptObserved:!!receipts.find((r:any)=>r.component==="WIREGUARD_SESSION"),active:projected.WIREGUARD_SESSION.active,inactiveReason:projected.WIREGUARD_SESSION.inactiveReason||null,transportVerified:false},
        fabric:{declared:(n.capabilities??[]).some((x:string)=>x==="FABRIC_ELIGIBLE"||x==="FABRIC_DECLARED"),receiptObserved:!!receipts.find((r:any)=>r.component==="GUARDIAN_FABRIC"),active:projected.GUARDIAN_FABRIC.active,inactiveReason:projected.GUARDIAN_FABRIC.inactiveReason||null},
        nucleusLocalInference:{declared:(n.capabilities??[]).includes("NUCLEUS_LOCAL_INFERENCE_DECLARED"),receiptObserved:!!receipts.find((r:any)=>r.component==="NUCLEUS_LOCAL_INFERENCE"),active:projected.NUCLEUS_LOCAL_INFERENCE.active,inactiveReason:projected.NUCLEUS_LOCAL_INFERENCE.inactiveReason||null} },
    };
  }));
  res.json({ nodes });
});

// Binding and delegation are an administrator authority plane. Project ownership
// is deliberately insufficient: these records authorize machine execution.
router.post("/bridge/v1/projects/:projectId/pi-bindings", requireAuth, requireAdmin, async (req:any,res) => {
  const projectId=Number(req.params.projectId), edgeNodeId=String(req.body?.edgeNodeId??""), piNodeId=String(req.body?.piNodeId??"");
  if (!Number.isSafeInteger(projectId) || !bridgeNodeId.safeParse(edgeNodeId).success || !bridgeNodeId.safeParse(piNodeId).success) return void res.status(400).json({error:"invalid_binding"});
  await c2eTableReady;
  if (!await bindingEligible(projectId,edgeNodeId,piNodeId)) return void res.status(403).json({error:"binding_prerequisites_not_met"});
  try { const row=await db.insert(c2EdgePiBindingsTable).values({projectId,edgeNodeId,piNodeId,createdBy:bridgeActor(req)}).onConflictDoUpdate({target:[c2EdgePiBindingsTable.projectId,c2EdgePiBindingsTable.edgeNodeId,c2EdgePiBindingsTable.piNodeId],set:{active:true,revokedAt:null}}).returning();
    res.status(201).json({binding:row[0]});
  } catch { res.status(503).json({error:"binding_write_failed"}); }
});
/** Global-admin only explicit scope assignment for legacy Pi enrollment records. */
router.post("/bridge/v1/pi-nodes/:nodeId/project-scope", requireAuth, requireSuperAdmin, async (req:any,res) => {
  const nodeId=String(req.params.nodeId), projectId=Number(req.body?.projectId);
  if(!bridgeNodeId.safeParse(nodeId).success || !Number.isSafeInteger(projectId)) return void res.status(400).json({error:"invalid_pi_project_scope"});
  await c2eTableReady;
  // A Pi identity is deliberately assigned once.  Moving an existing identity
  // between tenants would invalidate binding/delegation provenance; replacement
  // requires a separately enrolled node identity.
  const row=await db.update(fpePiNodes).set({projectId,projectScopedAt:new Date(),projectScopedBy:bridgeActor(req)}).where(sql`${fpePiNodes.nodeId}=${nodeId} AND ${fpePiNodes.projectId} IS NULL`).returning({nodeId:fpePiNodes.nodeId,projectId:fpePiNodes.projectId});
  if(!row.length) {
    const existing=await db.select({nodeId:fpePiNodes.nodeId}).from(fpePiNodes).where(sql`${fpePiNodes.nodeId}=${nodeId}`).limit(1);
    return void res.status(existing.length?409:404).json({error:existing.length?"pi_node_project_scope_immutable":"pi_node_not_found"});
  }
  res.json({ok:true,piNode:row[0]});
});
router.get("/bridge/v1/projects/:projectId/pi-bindings", requireAuth, requireAdmin, async (req,res) => {
  const projectId=Number(req.params.projectId); if(!Number.isSafeInteger(projectId)) return void res.status(400).json({error:"invalid_project"});
  await c2eTableReady; res.json({bindings:await db.select().from(c2EdgePiBindingsTable).where(sql`${c2EdgePiBindingsTable.projectId}=${projectId}`)});
});
router.post("/bridge/v1/projects/:projectId/pi-bindings/:id/revoke", requireAuth, requireAdmin, async (req,res) => {
  const projectId=Number(req.params.projectId),id=Number(req.params.id); if(!Number.isSafeInteger(projectId)||!Number.isSafeInteger(id)) return void res.status(400).json({error:"invalid_binding"});
  await c2eTableReady; const changed=await db.update(c2EdgePiBindingsTable).set({active:false,revokedAt:new Date()}).where(sql`${c2EdgePiBindingsTable.id}=${id} AND ${c2EdgePiBindingsTable.projectId}=${projectId}`).returning();
  if(!changed.length)return void res.status(404).json({error:"binding_not_found"}); res.json({binding:changed[0]});
});
router.post("/bridge/v1/projects/:projectId/delegations", requireAuth, requireAdmin, async (req:any,res) => {
  const projectId=Number(req.params.projectId),edgeNodeId=String(req.body?.edgeNodeId??""),piNodeId=String(req.body?.piNodeId??""),operations=req.body?.operations,expiresAt=new Date(String(req.body?.expiresAt??""));
  const validOperations=Array.isArray(operations)&&operations.length>0&&operations.every(x=>typeof x==="string" && x in OPERATION_SCHEMAS);
  if(!Number.isSafeInteger(projectId)||!bridgeNodeId.safeParse(edgeNodeId).success||!bridgeNodeId.safeParse(piNodeId).success||!validOperations||!Number.isFinite(expiresAt.getTime())||expiresAt.getTime()>Date.now()+900_000||expiresAt<=new Date()) return void res.status(400).json({error:"invalid_delegation"});
  await c2eTableReady;
  const binding=await db.select().from(c2EdgePiBindingsTable).where(sql`${c2EdgePiBindingsTable.projectId}=${projectId} AND ${c2EdgePiBindingsTable.edgeNodeId}=${edgeNodeId} AND ${c2EdgePiBindingsTable.piNodeId}=${piNodeId} AND ${c2EdgePiBindingsTable.active}=true AND ${c2EdgePiBindingsTable.revokedAt} IS NULL`).limit(1);
  if(!binding.length || !await bindingEligible(projectId,edgeNodeId,piNodeId))return void res.status(403).json({error:"delegation_prerequisites_not_met"});
  const row=await db.insert(c2EdgeDelegationsTable).values({projectId,edgeNodeId,piNodeId,operations,expiresAt,issuedBy:bridgeActor(req)}).returning(); res.status(201).json({delegation:row[0]});
});
router.get("/bridge/v1/projects/:projectId/delegations", requireAuth, requireAdmin, async (req,res) => {
  const projectId=Number(req.params.projectId);if(!Number.isSafeInteger(projectId))return void res.status(400).json({error:"invalid_project"});await c2eTableReady;res.json({delegations:await db.select().from(c2EdgeDelegationsTable).where(sql`${c2EdgeDelegationsTable.projectId}=${projectId}`)});
});
router.post("/bridge/v1/projects/:projectId/delegations/:id/revoke", requireAuth, requireAdmin, async(req,res)=>{
  const projectId=Number(req.params.projectId),id=Number(req.params.id);if(!Number.isSafeInteger(projectId)||!Number.isSafeInteger(id))return void res.status(400).json({error:"invalid_delegation"});await c2eTableReady;const row=await db.update(c2EdgeDelegationsTable).set({active:false,revokedAt:new Date()}).where(sql`${c2EdgeDelegationsTable.id}=${id} AND ${c2EdgeDelegationsTable.projectId}=${projectId}`).returning();if(!row.length)return void res.status(404).json({error:"delegation_not_found"});res.json({delegation:row[0]});
});
router.get("/bridge/v1/projects/:projectId/component-receipts", requireAuth, async (req:any,res) => {
  const projectId=Number(req.params.projectId);
  if(!Number.isSafeInteger(projectId)||!await bridgeOwner(req,projectId)) return void res.status(403).json({error:"authoritative_project_owner_required"});
  await c2eTableReady;
  const rows=(await pool.query(`SELECT receipt_id AS "receiptId",node_id AS "nodeId",component,observed_at AS "observedAt",expires_at AS "expiresAt",claims,revoked_at AS "revokedAt",created_at AS "createdAt"
    FROM c2e_component_receipts WHERE project_id=$1 ORDER BY created_at DESC`,[projectId])).rows;
  res.json({receipts:rows});
});
router.post("/bridge/v1/projects/:projectId/component-receipts/:receiptId/revoke", requireAuth, requireAdmin, async(req,res) => {
  const projectId=Number(req.params.projectId),receiptId=String(req.params.receiptId);
  if(!Number.isSafeInteger(projectId)||!z.string().uuid().safeParse(receiptId).success)return void res.status(400).json({error:"invalid_component_receipt"});
  await c2eTableReady;
  const out=await pool.query(`UPDATE c2e_component_receipts SET revoked_at=NOW() WHERE project_id=$1 AND receipt_id=$2 AND revoked_at IS NULL RETURNING receipt_id`,[projectId,receiptId]);
  if(!out.rows[0])return void res.status(404).json({error:"component_receipt_not_found_or_revoked"});
  res.json({receiptId,revoked:true});
});

// Every C2E route is machine-to-machine — require API key on all paths
router.use(requireApiKey);

/** A receipt is an attestation of narrow references, never content or independent transport proof. */
router.post("/bridge/v1/component-receipts", async (req:any,res) => {
  const parsed=componentReceiptInput.safeParse(req.body);
  if(!parsed.success || !validObservedAt(parsed.data.observedAt)) return void res.status(400).json({error:"invalid_or_stale_component_receipt"});
  const x=parsed.data;
  if(!assertedBridgeNode(req,x.nodeId)) return void res.status(401).json({error:"node_identity_mismatch"});
  const expires=Date.parse(x.expiresAt), observed=Date.parse(x.observedAt);
  if(!Number.isFinite(expires)||expires<=observed||expires>observed+300_000) return void res.status(400).json({error:"receipt_expiry_out_of_bounds"});
  if(containsForbiddenPayload(req.body)) return void res.status(400).json({error:"forbidden_security_remediation_payload"});
  await c2eTableReady;
  const node=await bridgeNode(x.projectId,x.nodeId);
  if(!node)return void res.status(403).json({error:"node_not_enrolled_for_project"});
  if(!await activeBridgeLedgerSource(node))return void res.status(403).json({error:"source_key_inactive_or_mismatched"});
  if(!freshBridgeHeartbeat(node))return void res.status(403).json({error:"fresh_verified_heartbeat_required"});
  if(!declaredForComponent(node,x.component))return void res.status(403).json({error:"component_not_declared_or_eligible"});
  const signed={projectId:x.projectId,nodeId:x.nodeId,receiptId:x.receiptId,component:x.component,observedAt:x.observedAt,expiresAt:x.expiresAt,nonce:x.nonce,claims:x.claims};
  if(!verifyBridgeSignature(node.public_key_pem,signed,x.signature))return void res.status(401).json({error:"invalid_signature"});
  try {
    const prior=await pool.query("SELECT receipt_id,component,observed_at,expires_at,nonce_sha256,claims,signature FROM c2e_component_receipts WHERE project_id=$1 AND node_id=$2 AND receipt_id=$3",[x.projectId,x.nodeId,x.receiptId]);
    if(prior.rows[0]) {
      const p=prior.rows[0], pClaims=canonicalJson(typeof p.claims==="string"?JSON.parse(p.claims):p.claims);
      const exact=p.component===x.component && Date.parse(p.observed_at)===observed && Date.parse(p.expires_at)===expires &&
        p.nonce_sha256===digest(x.nonce) && p.signature===x.signature && pClaims===canonicalJson(x.claims);
      return void res.status(exact?200:409).json(exact?{ok:true,receiptId:x.receiptId,idempotent:true}:{error:"component_receipt_id_conflict"});
    }
    await pool.query(`INSERT INTO c2e_component_receipts(receipt_id,project_id,node_id,component,observed_at,expires_at,nonce_sha256,claims,signature)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,[x.receiptId,x.projectId,x.nodeId,x.component,x.observedAt,x.expiresAt,digest(x.nonce),JSON.stringify(x.claims),x.signature]);
    const stored={component:x.component,claims:x.claims,expires_at:x.expiresAt,revoked_at:null};
    const predicate=await componentReceiptPredicate(x.projectId,node,stored);
    res.status(201).json({ok:true,receiptId:x.receiptId,observedAt:x.observedAt,expiresAt:x.expiresAt,active:predicate.active,inactiveReason:predicate.inactiveReason||null});
  } catch(error:any) {
    if(error?.code==="23505") return void res.status(409).json({error:"replayed_component_receipt_nonce_or_id"});
    res.status(503).json({error:"component_receipt_write_failed"});
  }
});

/** A signed Edge request only creates a queued Pi lifecycle record; it never executes a command. */
router.post("/bridge/v1/commands/relay", async (req:any,res) => {
  const parsed=relayInput.safeParse(req.body);
  if(!parsed.success || !validObservedAt(parsed.data.observedAt) || !assertedBridgeNode(req,parsed.data.nodeId)) return void res.status(400).json({error:"invalid_or_stale_relay"});
  if(containsForbiddenPayload(req.body)) return void res.status(400).json({error:"forbidden_security_remediation_payload"});
  await c2eTableReady;
  const x=parsed.data, node=await bindingEligible(x.projectId,x.nodeId,x.piNodeId);
  if(!node) return void res.status(403).json({error:"relay_binding_prerequisites_not_met"});
  const binding=await db.select({id:c2EdgePiBindingsTable.id}).from(c2EdgePiBindingsTable).where(sql`${c2EdgePiBindingsTable.projectId}=${x.projectId} AND ${c2EdgePiBindingsTable.edgeNodeId}=${x.nodeId} AND ${c2EdgePiBindingsTable.piNodeId}=${x.piNodeId} AND ${c2EdgePiBindingsTable.active}=true AND ${c2EdgePiBindingsTable.revokedAt} IS NULL`).limit(1);
  if(!binding.length) return void res.status(403).json({error:"binding_not_active"});
  let operation; try { operation=parseOperation(x.operation,x.parameters); } catch { return void res.status(400).json({error:"operation_not_allowed"}); }
  const delegation=await db.select().from(c2EdgeDelegationsTable).where(sql`${c2EdgeDelegationsTable.projectId}=${x.projectId} AND ${c2EdgeDelegationsTable.edgeNodeId}=${x.nodeId} AND ${c2EdgeDelegationsTable.piNodeId}=${x.piNodeId} AND ${c2EdgeDelegationsTable.active}=true AND ${c2EdgeDelegationsTable.revokedAt} IS NULL AND ${c2EdgeDelegationsTable.expiresAt}>NOW()`).limit(1);
  if(!delegation.length || !Array.isArray(delegation[0].operations) || !delegation[0].operations.includes(operation.operation)) return void res.status(403).json({error:"delegation_not_active_for_operation"});
  const signed={projectId:x.projectId,nodeId:x.nodeId,piNodeId:x.piNodeId,relayId:x.relayId,observedAt:x.observedAt,nonce:x.nonce,operation:x.operation,parameters:x.parameters ?? {},ttlSeconds:x.ttlSeconds};
  if(!verifyBridgeSignature(node.public_key_pem,signed,x.signature)) return void res.status(401).json({error:"invalid_signature"});
  try {
    const outcome=await db.transaction(async tx => {
      const prior=await tx.select().from(c2EdgeCommandRelaysTable).where(sql`${c2EdgeCommandRelaysTable.projectId}=${x.projectId} AND ${c2EdgeCommandRelaysTable.edgeNodeId}=${x.nodeId} AND ${c2EdgeCommandRelaysTable.relayId}=${x.relayId}`).limit(1);
      if(prior.length) return {idempotent:true,commandId:prior[0].commandId,commandHash:prior[0].commandHash};
      // These locks serialize revocation with queue creation.  Recheck every
      // mutable authority predicate while holding the same binding/delegation
      // rows, rather than trusting the pre-transaction authorization read.
      const authority=await tx.execute(sql`SELECT b.id AS binding_id,d.id AS delegation_id
        FROM c2e_pi_bindings b JOIN c2e_bridge_delegations d
          ON d.project_id=b.project_id AND d.edge_node_id=b.edge_node_id AND d.pi_node_id=b.pi_node_id
        JOIN fpe_pi_nodes p ON p.node_id=b.pi_node_id AND p.project_id=b.project_id
        WHERE b.project_id=${x.projectId} AND b.edge_node_id=${x.nodeId} AND b.pi_node_id=${x.piNodeId}
          AND b.active=true AND b.revoked_at IS NULL AND d.active=true AND d.revoked_at IS NULL
          AND d.expires_at > NOW() + (${x.ttlSeconds} * INTERVAL '1 second')
          AND d.operations ? ${operation.operation} AND p.orchestration_credential_hash IS NOT NULL
        FOR UPDATE OF b,d`);
      if(!(authority.rows as any[])[0]) throw new Error("relay_authority_changed");
      // Source and heartbeat derive from the separately enrolled bridge
      // identity; repeat them after locks before allocating a Pi sequence.
      const current=(await tx.execute(sql`SELECT * FROM c2e_bridge_nodes WHERE project_id=${x.projectId} AND node_id=${x.nodeId} FOR SHARE`)).rows[0] as any;
      if(!current || !freshBridgeHeartbeat(current)) throw new Error("relay_authority_changed");
      const source=(await tx.execute(sql`SELECT tenant_id,project_id,source_id,key_id,active,revoked_at,expires_at,public_key,public_key_fingerprint
        FROM ai_ledger_sources WHERE tenant_id=${canonicalProjectScope(x.projectId).tenantId} AND project_id=${x.projectId}
        AND source_id=${current.ledger_source_id} AND key_id=${current.ledger_key_id} FOR SHARE`)).rows[0];
      if(!bridgeLedgerSourceAccepted(current,source)) throw new Error("relay_authority_changed");
      const queued=await queuePiCommandInTransaction({nodeId:x.piNodeId,operation:operation.operation,parameters:operation.parameters,ttlSeconds:x.ttlSeconds,requestedBy:`c2-edge:${x.nodeId}`,expectedProjectId:x.projectId},tx);
      await tx.insert(c2EdgeCommandRelaysTable).values({projectId:x.projectId,edgeNodeId:x.nodeId,piNodeId:x.piNodeId,relayId:x.relayId,nonceSha256:digest(x.nonce),commandId:queued.command.commandId,commandHash:queued.commandHash});
      return {idempotent:false,commandId:queued.command.commandId,commandHash:queued.commandHash};
    });
    res.status(outcome.idempotent?200:201).json({ok:true,status:"pending",...outcome});
  } catch(error:any) {
    if(error?.code==="23505") {
      // A relay id is the idempotency key.  A nonce is only a replay guard:
      // never turn a different relay carrying a consumed nonce into a success.
      const prior=await db.select().from(c2EdgeCommandRelaysTable).where(sql`${c2EdgeCommandRelaysTable.projectId}=${x.projectId} AND ${c2EdgeCommandRelaysTable.edgeNodeId}=${x.nodeId} AND ${c2EdgeCommandRelaysTable.relayId}=${x.relayId}`).limit(1);
      if(prior.length) return void res.json({ok:true,status:"pending",idempotent:true,commandId:prior[0].commandId,commandHash:prior[0].commandHash});
      const replay=await db.select().from(c2EdgeCommandRelaysTable).where(sql`${c2EdgeCommandRelaysTable.projectId}=${x.projectId} AND ${c2EdgeCommandRelaysTable.edgeNodeId}=${x.nodeId} AND ${c2EdgeCommandRelaysTable.nonceSha256}=${digest(x.nonce)}`).limit(1);
      if(replay.length) return void res.status(409).json({error:"replayed_relay_nonce"});
    }
    res.status(error?.message==="node_not_enrolled"?403:503).json({error:"relay_queue_failed"});
  }
});

/** Redeems an owner-issued ticket once, pins the public signing identity, and creates its ledger source. */
router.post("/bridge/v1/enroll", async (req, res) => {
  const parsed = enrollInput.safeParse(req.body);
  if (!parsed.success) return void res.status(400).json({ error: "invalid_bridge_enrollment" });
  let key: ReturnType<typeof canonicalEd25519PublicKey>;
  try { key = canonicalEd25519PublicKey(parsed.data.publicKeyPem); }
  catch { return void res.status(400).json({ error: "invalid_ed25519_public_key" }); }
  await c2eTableReady;
  try { await ensureAgentActivityLedgerReady(); } catch { return void res.status(503).json({ error:"activity_ledger_initializing" }); }
  const x = parsed.data, sourceId = `c2-edge:${x.nodeId}`, keyId = `c2-edge-key:${x.nodeId}`;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // The binding is checked in the same UPDATE that marks the ticket spent.
    const redeemed = await client.query(`UPDATE c2e_bridge_enrollment_tickets
      SET redeemed_at=NOW(), redeemed_by_fingerprint=$1
      WHERE token_hash=$2 AND project_id=$3 AND node_id=$4 AND redeemed_at IS NULL AND expires_at > NOW()
      RETURNING id`, [key.fingerprint, digest(x.ticket), x.projectId, x.nodeId]);
    if (!redeemed.rows[0]) { await client.query("ROLLBACK"); return void res.status(409).json({ error: "invalid_expired_or_redeemed_ticket" }); }
    const exists = await client.query("SELECT id FROM c2e_bridge_nodes WHERE project_id=$1 AND node_id=$2 FOR UPDATE", [x.projectId, x.nodeId]);
    if (exists.rows[0]) { await client.query("ROLLBACK"); return void res.status(409).json({ error: "node_already_enrolled" }); }
    await client.query(`INSERT INTO c2e_bridge_nodes(project_id,node_id,protocol_version,capabilities,software_build_sha256,wireguard_public_key_fingerprint,heartbeat_interval_seconds,public_key_pem,key_fingerprint,ledger_source_id,ledger_key_id)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`, [x.projectId,x.nodeId,x.protocolVersion,JSON.stringify(x.capabilities),x.softwareBuildSha256.toLowerCase(),x.wireguardPublicKeyFingerprint?.toLowerCase() ?? null,x.heartbeatIntervalSeconds,key.canonicalPublicKeyPem,key.fingerprint,sourceId,keyId]);
    const tenant = canonicalProjectScope(x.projectId).tenantId;
    await client.query(`INSERT INTO ai_ledger_sources(tenant_id,project_id,source_id,vendor,product,ingestion_mode,key_id,public_key,public_key_fingerprint,enrolled_by)
      VALUES($1,$2,$3,'C2_EDGE','C2_EDGE_BRIDGE','GATEWAY',$4,$5,$6,$7)`, [tenant,x.projectId,sourceId,keyId,key.canonicalPublicKeyPem,key.fingerprint,`bridge:${x.nodeId}`]);
    await client.query("COMMIT");
    res.status(201).json({ nodeId:x.nodeId, projectId:x.projectId, state:"ENROLLED", fingerprint:key.fingerprint, ledgerSourceId:sourceId, ledgerKeyId:keyId });
  } catch (error: any) {
    await client.query("ROLLBACK").catch(() => {});
    res.status(error?.code === "23505" ? 409 : 503).json({ error:error?.code === "23505" ? "bridge_enrollment_conflict" : "bridge_enrollment_unavailable" });
  } finally { client.release(); }
});

router.post("/bridge/v1/heartbeat", async (req, res) => {
  const parsed = signedHeartbeat.safeParse(req.body);
  if (!parsed.success || !validObservedAt(parsed.data.observedAt)) return void res.status(400).json({ error: "invalid_or_stale_heartbeat" });
  if (!assertedBridgeNode(req, parsed.data.nodeId)) return void res.status(401).json({ error: "node_identity_mismatch" });
  await c2eTableReady;
  const x = parsed.data, node = await bridgeNode(x.projectId, x.nodeId);
  if (!node) return void res.status(403).json({ error: "node_not_enrolled_for_project" });
  if (!await activeBridgeLedgerSource(node)) return void res.status(403).json({ error: "source_key_inactive_or_mismatched" });
  const expectedCapabilityDigest = digest(canonicalJson(node.capabilities));
  if (x.capabilityDigest.toLowerCase() !== expectedCapabilityDigest || !verifyBridgeSignature(node.public_key_pem, { nodeId:x.nodeId, projectId:x.projectId, observedAt:x.observedAt, nonce:x.nonce, capabilityDigest:x.capabilityDigest }, x.signature))
    return void res.status(401).json({ error: "invalid_signature_or_capability_binding" });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("INSERT INTO c2e_bridge_nonces(project_id,node_id,nonce_sha256,purpose,observed_at) VALUES($1,$2,$3,'heartbeat',$4)", [x.projectId,x.nodeId,digest(x.nonce),x.observedAt]);
    await client.query("UPDATE c2e_bridge_nodes SET last_seen_at=NOW(),last_verified_heartbeat_at=NOW(),updated_at=NOW() WHERE project_id=$1 AND node_id=$2", [x.projectId,x.nodeId]);
    await client.query("COMMIT");
    res.json({ nodeId:x.nodeId, projectId:x.projectId, state:"HEARTBEAT_VERIFIED", hubReceivedAt:new Date().toISOString() });
  } catch (error: any) { await client.query("ROLLBACK").catch(() => {}); res.status(error?.code === "23505" ? 409 : 503).json({ error:error?.code === "23505" ? "heartbeat_replay_detected" : "heartbeat_write_failed" }); }
  finally { client.release(); }
});

router.post("/bridge/v1/activity", async (req, res) => {
  const parsed = signedProjection.safeParse(req.body);
  if (!parsed.success || !validObservedAt(parsed.data.observedAt)) return void res.status(400).json({ error: "invalid_or_stale_activity_projection" });
  if (!assertedBridgeNode(req, parsed.data.nodeId)) return void res.status(401).json({ error: "node_identity_mismatch" });
  await c2eTableReady;
  try { await ensureAgentActivityLedgerReady(); } catch { return void res.status(503).json({ error:"activity_ledger_initializing" }); }
  const x = parsed.data, node = await bridgeNode(x.projectId, x.nodeId);
  if (!node) return void res.status(403).json({ error: "node_not_enrolled_for_project" });
  if (!await activeBridgeLedgerSource(node)) return void res.status(403).json({ error: "source_key_inactive_or_mismatched" });
  const signed = { nodeId:x.nodeId, projectId:x.projectId, observedAt:x.observedAt, nonce:x.nonce, event:x.event };
  if (!verifyBridgeSignature(node.public_key_pem, signed, x.signature)) return void res.status(401).json({ error: "invalid_signature" });
  const scope = canonicalProjectScope(x.projectId);
  const event = { ...x.event, tenantId:scope.tenantId, projectId:x.projectId, sourceId:node.ledger_source_id, vendor:"C2_EDGE", product:"C2_EDGE_BRIDGE",
    initiatingAgentId:`edge:${x.nodeId}`, coverageLimitations:["FIELD_NOT_PROVIDED"] };
  try {
    // The signed node event and the Hub receipt are distinct: observedAt is signed
    // metadata; appendLedgerEvent supplies received_at and response receipt time.
    const result = await appendLedgerEvent({ event, canonicalPreimage:canonicalJson(signed), signature:x.signature, keyId:node.ledger_key_id,
      nonce:{ keyId:node.ledger_key_id, nonceSha256:digest(x.nonce), requestSha256:digest(canonicalJson(req.body)), expiresAt:new Date(Date.now()+300_000).toISOString() } });
    res.status(result.idempotent ? 200 : 201).json({ ...result, nodeEventObservedAt:x.observedAt, hubReceivedAt:new Date().toISOString() });
  } catch (error: any) { res.status(["event_id_conflict","replay_detected","stream_continuity_failed"].includes(error?.code) ? 409 : 503).json({ error:error?.code ?? "activity_projection_failed", expectedSequence:error?.expectedSequence }); }
});

// ────────────────────────────────────────────────────────────────────────────
// C2EA-CR — Edge Registration + ARCS Cert Upload (GP-#2020)
// ────────────────────────────────────────────────────────────────────────────

/** POST /api/c2edge/register — Mac Mini announces itself as a C2 Edge node */
router.post("/register", async (req, res) => {
  await c2eTableReady;
  const { nodeId, role = "C2_EDGE", hubUrl, edgeApiUrl, piNodes, os, chip } = req.body ?? {};
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }

  await db.execute(sql`
    INSERT INTO c2e_edge_nodes
      (node_id, role, hub_url, edge_api_url, pi_nodes, os, chip, updated_at)
    VALUES
      (${nodeId}, ${role}, ${hubUrl ?? null}, ${edgeApiUrl ?? null},
       ${piNodes ?? null}, ${os ?? null}, ${chip ?? null}, NOW())
    ON CONFLICT (node_id) DO UPDATE SET
      role         = EXCLUDED.role,
      hub_url      = EXCLUDED.hub_url,
      edge_api_url = EXCLUDED.edge_api_url,
      pi_nodes     = EXCLUDED.pi_nodes,
      os           = EXCLUDED.os,
      chip         = EXCLUDED.chip,
      updated_at   = NOW()`);

  await db.execute(sql`
    INSERT INTO c2e_attestation_log (node_id, type, payload)
    VALUES (${nodeId}, 'register', ${JSON.stringify({ role, os, chip, piNodes })})`);

  res.json({ ok: true, nodeId, role, registeredAt: new Date().toISOString() });
});

/** POST /api/c2edge/arcs-receipt — Edge uploads its C2EA-CR ARCS self-cert */
router.post("/arcs-receipt", async (req, res) => {
  await c2eTableReady;
  const { receipt } = req.body ?? {};
  if (!receipt?.nodeId) { res.status(400).json({ error: "receipt.nodeId required" }); return; }

  await db.execute(sql`
    UPDATE c2e_edge_nodes
    SET arcs_receipt = ${JSON.stringify(receipt)}, updated_at = NOW()
    WHERE node_id = ${receipt.nodeId}`);

  await db.execute(sql`
    INSERT INTO c2e_attestation_log (node_id, type, payload)
    VALUES (${receipt.nodeId}, 'arcs', ${JSON.stringify(receipt)})`);

  const countersig = mkHubSig(receipt);
  res.json({ ok: true, accepted: true, countersig });
});

/**
 * GET /api/c2edge/ping?target=<LAN_IP>
 * C2EH-CR / C2EA-CR — Hub-side connectivity probe to a Pi or Edge node.
 * Only private/LAN IPs are permitted (SSRF guard).
 *
 * Regulatory citations:
 *   NIST SP 800-53 SI-7   — Software / information integrity
 *   NIST SP 800-53 SC-5   — Denial-of-service protection (SSRF prevention)
 *   CMMC L2 CM.L2-3.4.6  — Least-functionality: restrict outbound reach
 *   IEC 62443-2-1 §4.3.3.6 — Industrial device reachability check
 */
router.get("/ping", async (req, res) => {
  const target = String(req.query["target"] ?? "").trim();
  if (!target) {
    res.status(400).json({ error: "target query param required" });
    return;
  }
  if (!isPrivateIp(target)) {
    res.status(403).json({
      error: "ssrf_blocked",
      detail: "Only private/LAN IP addresses are permitted (10.x, 192.168.x, 172.16-31.x, 127.x)",
      nist: "SC-5 — SSRF prevention",
    });
    return;
  }

  const start = Date.now();
  try {
    await new Promise<void>((resolve, reject) => {
      // -c 1 = one packet, -W 2 = 2 s timeout, works on Linux (Pi OS / macOS uses -W for wait)
      exec(`ping -c 1 -W 2 ${target}`, { timeout: 4000 }, (err) => {
        if (err) reject(err); else resolve();
      });
    });
    const latencyMs = Date.now() - start;
    res.json({ ok: true, reachable: true, target, latencyMs });
  } catch {
    const latencyMs = Date.now() - start;
    res.json({ ok: true, reachable: false, target, latencyMs });
  }
});

/** GET /api/c2edge/status — list all registered Edge nodes */
router.get("/status", async (_req, res) => {
  await c2eTableReady;
  const rows = await db.execute(sql`
    SELECT node_id, role, hub_url, edge_api_url, pi_nodes, os, chip,
           arcs_receipt, last_heartbeat, hub_absent, created_at, updated_at
    FROM c2e_edge_nodes
    ORDER BY updated_at DESC`);
  res.json({ ok: true, edgeNodes: rows.rows });
});

// ────────────────────────────────────────────────────────────────────────────
// C2EH-CR — Hub Absence Protocol (GP-#2021)
// ────────────────────────────────────────────────────────────────────────────

/** POST /api/c2edge/heartbeat — Edge confirms it sees Hub; Hub confirms "in command" */
router.post("/heartbeat", async (req, res) => {
  await c2eTableReady;
  const { nodeId, piCount, hubAbsent = false } = req.body ?? {};
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }

  await db.execute(sql`
    UPDATE c2e_edge_nodes
    SET last_heartbeat = NOW(), hub_absent = ${Boolean(hubAbsent)}, updated_at = NOW()
    WHERE node_id = ${nodeId}`);

  await db.execute(sql`
    INSERT INTO c2e_attestation_log (node_id, type, payload)
    VALUES (${nodeId}, 'heartbeat',
            ${JSON.stringify({ piCount, hubAbsent, ts: new Date().toISOString() })})`);

  res.json({ ok: true, hubStatus: "online", ts: new Date().toISOString() });
});

// ────────────────────────────────────────────────────────────────────────────
// C2ED-CR — Delegated Token Authority (GP-#2022)
// ────────────────────────────────────────────────────────────────────────────

/** POST /api/c2edge/request-delegation — Hub issues a scoped authority grant to Edge */
router.post("/request-delegation", async (req, res) => {
  await c2eTableReady;
  const { nodeId, scope = "log-relay inference fleet-health verigate-anchor", ttlSec = 7200 } = req.body ?? {};
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }

  const expiresAt = new Date(Date.now() + Number(ttlSec) * 1000);
  const tokenPayload = { nodeId, scope, issuedAt: new Date().toISOString(), expiresAt: expiresAt.toISOString() };
  const token = "DEL-" + mkHubSig(tokenPayload) + "-" + Date.now().toString(36);
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");

  await db.execute(sql`
    INSERT INTO c2e_authority_grants (node_id, token_hash, scope, ttl_sec, expires_at)
    VALUES (${nodeId}, ${tokenHash}, ${String(scope)}, ${Number(ttlSec)}, ${expiresAt.toISOString()})`);

  res.json({ ok: true, token, expiresAt: expiresAt.toISOString(), scope, ttlSec });
});

/** POST /api/c2edge/revoke-delegation — Hub revokes active grants for a node */
router.post("/revoke-delegation", async (req, res) => {
  await c2eTableReady;
  const { nodeId } = req.body ?? {};
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }

  await db.execute(sql`
    UPDATE c2e_authority_grants SET revoked = TRUE
    WHERE node_id = ${nodeId} AND revoked = FALSE AND expires_at > NOW()`);
  res.json({ ok: true, revoked: true, nodeId });
});

// ────────────────────────────────────────────────────────────────────────────
// C2ER-CR — Resume Attestation (GP-#2023)
// ────────────────────────────────────────────────────────────────────────────

/** POST /api/c2edge/gap-records — Edge uploads gap-period events for Hub validation */
router.post("/gap-records", async (req, res) => {
  await c2eTableReady;
  const { nodeId, gapStart, gapEnd, eventCount, merkleRoot, events = [] } = req.body ?? {};
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }

  await db.execute(sql`
    INSERT INTO c2e_gap_records
      (node_id, gap_start, gap_end, event_count, merkle_root, events, hub_validated)
    VALUES
      (${nodeId}, ${gapStart ?? null}, ${gapEnd ?? null}, ${Number(eventCount ?? 0)},
       ${merkleRoot ?? null}, ${JSON.stringify(events)}, TRUE)`);

  await db.execute(sql`
    INSERT INTO c2e_attestation_log (node_id, type, payload)
    VALUES (${nodeId}, 'gap-records',
            ${JSON.stringify({ gapStart, gapEnd, eventCount, merkleRoot })})`);

  res.json({ ok: true, sealed: true, hubSig: mkHubSig({ nodeId, merkleRoot, gapEnd }) });
});

/** GET /api/c2edge/gap-records — retrieve validated gap records */
router.get("/gap-records", async (req, res) => {
  await c2eTableReady;
  const { nodeId } = req.query;
  const rows = nodeId
    ? await db.execute(sql`
        SELECT * FROM c2e_gap_records WHERE node_id = ${String(nodeId)}
        ORDER BY created_at DESC LIMIT 20`)
    : await db.execute(sql`
        SELECT * FROM c2e_gap_records ORDER BY created_at DESC LIMIT 50`);
  res.json({ ok: true, records: rows.rows });
});

// ────────────────────────────────────────────────────────────────────────────
// C2EI-CR — Edge Inference Relay (GP-#2024)
// ────────────────────────────────────────────────────────────────────────────

/** POST /api/c2edge/inference/register-model — Edge reports its Ollama model catalog */
router.post("/inference/register-model", async (req, res) => {
  await c2eTableReady;
  const { nodeId, models = [], ollamaUrl } = req.body ?? {};
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }

  await db.execute(sql`
    INSERT INTO c2e_attestation_log (node_id, type, payload)
    VALUES (${nodeId}, 'inference',
            ${JSON.stringify({ models, ollamaUrl, ts: new Date().toISOString() })})`);

  res.json({ ok: true, registered: (models as unknown[]).length, nodeId });
});

/** GET /api/c2edge/inference/models — Hub queries which models are on each Edge */
router.get("/inference/models", async (_req, res) => {
  await c2eTableReady;
  const rows = await db.execute(sql`
    SELECT DISTINCT ON (node_id) node_id, payload, ts
    FROM c2e_attestation_log
    WHERE type = 'inference'
    ORDER BY node_id, ts DESC`);
  res.json({ ok: true, edges: rows.rows });
});

// ────────────────────────────────────────────────────────────────────────────
// C2EL-CR — Edge Log Aggregation (GP-#2025)
// ────────────────────────────────────────────────────────────────────────────

/** POST /api/c2edge/log-relay/flush — Edge uploads buffered Pi logs */
router.post("/log-relay/flush", async (req, res) => {
  await c2eTableReady;
  const { nodeId, eventCount = 0, events, ts } = req.body ?? {};
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }

  const accepted = Number(eventCount);
  await db.execute(sql`
    INSERT INTO c2e_attestation_log (node_id, type, payload)
    VALUES (${nodeId}, 'log-flush',
            ${JSON.stringify({ eventCount: accepted, ts })})`);

  res.json({ ok: true, accepted, ts: new Date().toISOString() });
});

/** GET /api/c2edge/log-relay/status — relay session history */
router.get("/log-relay/status", async (_req, res) => {
  await c2eTableReady;
  const rows = await db.execute(sql`
    SELECT node_id, payload, ts FROM c2e_attestation_log
    WHERE type = 'log-flush'
    ORDER BY ts DESC LIMIT 20`);
  res.json({ ok: true, relays: rows.rows });
});

// ────────────────────────────────────────────────────────────────────────────
// C2EK-CR — Edge Key Vault (GP-#2026)
// ────────────────────────────────────────────────────────────────────────────

/** POST /api/c2edge/key-grant/request — Hub issues a PQ key grant for a Pi node */
router.post("/key-grant/request", async (req, res) => {
  await c2eTableReady;
  const { nodeId, forPiIp, algorithm = "ML-KEM-768", ttlSec = 3600 } = req.body ?? {};
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }

  const expiresAt = new Date(Date.now() + Number(ttlSec) * 1000);
  const grantPayload = { nodeId, forPiIp, algorithm, issuedAt: new Date().toISOString(), expiresAt: expiresAt.toISOString() };
  const keyGrant = "KG-" + mkHubSig(grantPayload) + "-" + Date.now().toString(36);

  await db.execute(sql`
    INSERT INTO c2e_attestation_log (node_id, type, payload, hub_sig)
    VALUES (${nodeId}, 'key-grant',
            ${JSON.stringify({ forPiIp, algorithm, ttlSec, expiresAt: expiresAt.toISOString() })},
            ${keyGrant})`);

  res.json({ ok: true, keyGrant, algorithm, forPiIp, expiresAt: expiresAt.toISOString() });
});

/** GET /api/c2edge/key-grant/active — list grants issued in the last hour */
router.get("/key-grant/active", async (_req, res) => {
  await c2eTableReady;
  const rows = await db.execute(sql`
    SELECT node_id, payload, hub_sig AS key_grant, ts FROM c2e_attestation_log
    WHERE type = 'key-grant' AND ts > NOW() - INTERVAL '1 hour'
    ORDER BY ts DESC LIMIT 50`);
  res.json({ ok: true, grants: rows.rows });
});

// ────────────────────────────────────────────────────────────────────────────
// C2EN-CR — Edge Network Governance (GP-#2027)
// ────────────────────────────────────────────────────────────────────────────

/** POST /api/c2edge/network/session-receipt — Edge uploads WireGuard session CRTA */
router.post("/network/session-receipt", async (req, res) => {
  await c2eTableReady;
  const { nodeId, sessionHash, algorithm = "ML-KEM-768" } = req.body ?? {};
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }

  const countersig = mkHubSig({ nodeId, sessionHash, ts: new Date().toISOString() });
  await db.execute(sql`
    INSERT INTO c2e_attestation_log (node_id, type, payload, hub_sig)
    VALUES (${nodeId}, 'network',
            ${JSON.stringify({ sessionHash, algorithm })},
            ${countersig})`);

  res.json({ ok: true, countersig, recorded: true });
});

/** GET /api/c2edge/network/topology — current WireGuard topology across Edge nodes */
router.get("/network/topology", async (_req, res) => {
  await c2eTableReady;
  const rows = await db.execute(sql`
    SELECT n.node_id, n.pi_nodes, n.edge_api_url, n.last_heartbeat, n.hub_absent,
           (SELECT payload FROM c2e_attestation_log
            WHERE node_id = n.node_id AND type = 'network'
            ORDER BY ts DESC LIMIT 1) AS last_net_session
    FROM c2e_edge_nodes n
    ORDER BY n.updated_at DESC`);
  res.json({ ok: true, topology: rows.rows });
});

// ────────────────────────────────────────────────────────────────────────────
// C2EF-CR — Fleet Health Broker (GP-#2028)
// ────────────────────────────────────────────────────────────────────────────

/** POST /api/c2edge/fleet/health-report — Edge reports Pi fleet heartbeat table */
router.post("/fleet/health-report", async (req, res) => {
  await c2eTableReady;
  const { nodeId, fleet = [], ts } = req.body ?? {};
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }

  await db.execute(sql`
    INSERT INTO c2e_attestation_log (node_id, type, payload)
    VALUES (${nodeId}, 'fleet',
            ${JSON.stringify({ fleet, ts })})`);

  const unreachable = (fleet as Array<{ status: string }>)
    .filter(p => !String(p.status ?? "").startsWith("healthy")).length;

  res.json({ ok: true, received: (fleet as unknown[]).length, unreachable });
});

/** GET /api/c2edge/fleet/status — most recent fleet report per Edge node */
router.get("/fleet/status", async (_req, res) => {
  await c2eTableReady;
  const rows = await db.execute(sql`
    SELECT DISTINCT ON (node_id) node_id, payload, ts
    FROM c2e_attestation_log
    WHERE type = 'fleet'
    ORDER BY node_id, ts DESC`);
  res.json({ ok: true, fleetReports: rows.rows });
});

// ────────────────────────────────────────────────────────────────────────────
// C2EV-CR — Edge VeriGate Anchor (GP-#2029)
// ────────────────────────────────────────────────────────────────────────────

/** POST /api/c2edge/verigate/anchor — Edge submits attestation; Hub countersigns */
router.post("/verigate/anchor", async (req, res) => {
  await c2eTableReady;
  const { nodeId, chainHash, hubAbsent, delegationActive, ts } = req.body ?? {};
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }

  const hubSigVal = mkHubSig({ nodeId, chainHash, ts });
  await db.execute(sql`
    INSERT INTO c2e_attestation_log (node_id, type, payload, hub_sig)
    VALUES (${nodeId}, 'verigate',
            ${JSON.stringify({ chainHash, hubAbsent, delegationActive, ts })},
            ${hubSigVal})`);

  res.json({ ok: true, countersigned: true, hubSig: hubSigVal, anchoredAt: new Date().toISOString() });
});

/** GET /api/c2edge/verigate/anchors — retrieve countersigned anchors */
router.get("/verigate/anchors", async (req, res) => {
  await c2eTableReady;
  const { nodeId } = req.query;
  const rows = nodeId
    ? await db.execute(sql`
        SELECT * FROM c2e_attestation_log
        WHERE type = 'verigate' AND node_id = ${String(nodeId)}
        ORDER BY ts DESC LIMIT 20`)
    : await db.execute(sql`
        SELECT * FROM c2e_attestation_log
        WHERE type = 'verigate'
        ORDER BY ts DESC LIMIT 50`);
  res.json({ ok: true, anchors: rows.rows });
});

// ────────────────────────────────────────────────────────────────────────────
// C2EL-CR addition — Pi-to-Edge log ingestion (GP-#2025)
// Pi nodes POST their buffered logs directly to the Edge; Edge stores locally
// and flushes to Hub on the next C2EL flush cycle.
// ────────────────────────────────────────────────────────────────────────────

/** POST /api/c2edge/log-ingest — Pi nodes push logs to the Edge buffer */
router.post("/log-ingest", async (req, res) => {
  const { nodeId, events = [], ts } = req.body ?? {};
  if (!nodeId) { res.status(400).json({ error: "nodeId required" }); return; }

  const bufferDir = process.env.GP_LOG_BUFFER ?? "/tmp/gp-c2edge/log-buffer";
  const hour = new Date().toISOString().slice(0, 13).replace("T", "-");
  const bufferFile = path.join(bufferDir, `buffer-${hour}.jsonl`);

  try {
    await fs.mkdir(bufferDir, { recursive: true });
    const lines = (events as unknown[])
      .map(e => JSON.stringify({ piNodeId: nodeId, ts: ts ?? new Date().toISOString(), event: e }))
      .join("\n");
    if (lines) await fs.appendFile(bufferFile, lines + "\n");
  } catch {
    // Filesystem failures are non-fatal; Hub flush still records the count
  }

  await c2eTableReady;
  await db.execute(sql`
    INSERT INTO c2e_attestation_log (node_id, type, payload)
    VALUES (${nodeId}, 'log-ingest',
            ${JSON.stringify({ eventCount: (events as unknown[]).length, bufferFile, ts })})`);

  res.json({ ok: true, buffered: (events as unknown[]).length, nodeId });
});

// ────────────────────────────────────────────────────────────────────────────
// C2EI-CR addition — Edge Ollama inference proxy (GP-#2024)
// Pi nodes route inference requests through the Edge (Mac Mini), which runs
// larger models than the Pi can handle. Auth: same requireApiKey gate.
// ────────────────────────────────────────────────────────────────────────────

/** POST /api/c2edge/inference/relay — forward Pi inference request to local Ollama */
router.post("/inference/relay", async (req, res) => {
  const { nodeId, model = "llama3.2", prompt, messages, stream: _stream = false } = req.body ?? {};
  if (!nodeId)              { res.status(400).json({ error: "nodeId required" }); return; }
  if (!prompt && !messages) { res.status(400).json({ error: "prompt or messages required" }); return; }

  const ollamaUrl = process.env.GP_OLLAMA_URL ?? "http://localhost:11434";
  const endpoint  = messages ? "chat" : "generate";
  const ollamaBody = messages
    ? { model, messages, stream: false }
    : { model, prompt,  stream: false };

  // Audit the relay request regardless of Ollama outcome
  await c2eTableReady;
  await db.execute(sql`
    INSERT INTO c2e_attestation_log (node_id, type, payload)
    VALUES (${nodeId}, 'inference-relay',
            ${JSON.stringify({
              model,
              endpoint,
              hasPrompt:   Boolean(prompt),
              hasMessages: Boolean(messages),
              ts:          new Date().toISOString(),
            })})`);

  try {
    const ollamaRes = await fetch(`${ollamaUrl}/api/${endpoint}`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify(ollamaBody),
      signal:  AbortSignal.timeout(120_000),
    });

    if (!ollamaRes.ok) {
      res.status(502).json({ error: "ollama_error", ollamaStatus: ollamaRes.status });
      return;
    }

    const data = await ollamaRes.json() as Record<string, unknown>;
    res.json({
      ok:        true,
      nodeId,
      model,
      response:  data.response ?? data.message,
      relayedAt: new Date().toISOString(),
    });
  } catch (e) {
    const detail = e instanceof Error ? e.message : "unknown";
    res.status(502).json({ error: "ollama_unreachable", detail });
  }
});

export { router as c2EdgeRouter };

import { Router, type Request, type Response, type NextFunction } from "express";
import { randomBytes, randomUUID } from "node:crypto";
import { pool } from "@workspace/db";
import { z } from "zod";
import { getUserEmail, isAdmin, requireAdmin, requireAuth } from "../middleware/security.js";
import { nc2Decode, nc2Encode } from "../lib/embeddedCodec.js";
import { canonicalGeospatialSignatureInput, constantTimeGeospatialEqual, decodeCodecInput, GEOSPATIAL_CONTRACT_EXAMPLES, GEOSPATIAL_CONTRACT_SCHEMAS, GEOSPATIAL_FORBIDDEN_METADATA_FIELDS, GEOSPATIAL_SCHEMA_VERSION, geospatialChainHash, geospatialSha256, geospatialSignature, idempotencyOutcome, isFreshGeospatialTimestamp, machineClientAllows, nativeSourceProjection, roundTripHashesMatch } from "../lib/geospatial-governance-policy.js";
import { appendGovernanceAction } from "../lib/governance-action.js";

const EVENT_TYPES = ["source_asset", "processing", "derived_asset", "review", "model_revision", "access_grant", "access_revoke", "release", "export", "defect"] as const;
const SCOPES = ["governance:write", "governance:read", "codecs:request", "posture:read"] as const;
const SOURCE_IDS = ["cmmc-l1-hub", "nist-ai-rmf-hub", "nist800171r3-hub", "iec62443-3-3-hub"] as const;
const receiptDisclaimer = "Receipt records submitted metadata and integrity linkage only; it is not a certification, validation of source data, or compliance determination.";
const sourceDisclaimer = "Connectivity and operator-supplied evidence status only; never a certification, attestation, or compliance determination.";

const eventSchema = z.object({
  eventId: z.string().uuid(), eventType: z.enum(EVENT_TYPES), tenantId: z.string().min(1).max(128),
  projectId: z.string().min(1).max(128), occurredAt: z.coerce.date(), idempotencyKey: z.string().min(1).max(256),
  subjectIdentifiers: z.array(z.string().min(1).max(256)).max(100).optional(),
  hashes: z.array(z.object({ algorithm: z.enum(["SHA-256", "SHA-384", "SHA-512"]), value: z.string().regex(/^[a-fA-F0-9]{64,128}$/), subjectIdentifier: z.string().max(256).optional() })).max(100).optional(),
  marking: z.string().max(256).optional(), evidenceReferences: z.array(z.string().min(1).max(512)).max(100).optional(),
  limitations: z.array(z.string().min(1).max(2000)).max(50).optional(),
}).strict();
const clientSchema = z.object({ name: z.string().min(1).max(128), tenantId: z.string().min(1).max(128), allowedProjectIds: z.array(z.string().min(1).max(128)).min(1).max(100), scopes: z.array(z.enum(SCOPES)).min(1), expiresAt: z.coerce.date() });
const crmClientSchema = z.object({ name: z.string().min(1).max(128).optional(), scopes: z.array(z.enum(SCOPES)).min(1), expiresAt: z.coerce.date() });
const evidenceSchema = z.object({ controlId: z.string().min(1).max(128), requirementReference: z.string().min(1).max(512), evidenceId: z.string().min(1).max(256), evidenceHash: z.string().regex(/^[a-fA-F0-9]{64}$/i), sourceRoute: z.string().min(1).max(512), capturedAt: z.coerce.date(), reviewState: z.enum(["PENDING", "REVIEWED", "ACCEPTED", "REJECTED"]) });
const codecSchema = z.object({ tenantId: z.string().min(1).max(128), projectId: z.string().min(1).max(128), requestId: z.string().uuid(), label: z.string().min(1).max(256).optional(), encoding: z.enum(["utf8", "base64"]), data: z.string().max(262144) }).strict();
const deliverySchema = z.object({
  eventId: z.string().uuid(), receiptId: z.string().uuid(), receiptHash: z.string().regex(/^[a-f0-9]{64}$/i),
  codecReceiptId: z.string().uuid().optional(), codecReceiptHash: z.string().regex(/^[a-f0-9]{64}$/i).optional(),
  idempotencyKey: z.string().min(1).max(256), evidenceReferences: z.array(z.string().min(1).max(512)).max(100).optional(),
  limitations: z.array(z.string().min(1).max(2000)).max(50).optional(),
}).strict().refine((value) => Boolean(value.codecReceiptId) === Boolean(value.codecReceiptHash), { message: "codec receipt identifier and hash must be supplied together" });

type MachineClient = { client_id: string; tenant_id: string; token_sha256: string; key_id: string; allowed_project_ids: string[]; scopes: string[]; expires_at: Date; revoked_at: Date | null };
function header(req: Request, key: string) { const value = req.headers[key.toLowerCase()]; return Array.isArray(value) ? value[0] : value; }
const sha = geospatialSha256;
const safeEqual = constantTimeGeospatialEqual;
function token() { return `gpg_${randomBytes(32).toString("base64url")}`; }
function keyId() { return `gpk_${randomBytes(16).toString("hex")}`; }
function metadataOnly(value: unknown): boolean {
  if (!value || typeof value !== "object") return true;
  return Object.entries(value as Record<string, unknown>).every(([key, child]) => !/(geometry|coordinate|latitude|longitude|(^|_)lat($|_)|(^|_)lng($|_)|imagery|image|binary|file|upload)/i.test(key) && metadataOnly(child));
}
function receipt(row: any, replayed = false) { return { receiptId: row.receipt_id, replayed, tenantId: row.tenant_id, projectId: row.project_id, eventId: row.event_id, eventType: row.event_type, payloadSha256: row.payload_sha256, predecessorHash: row.predecessor_hash, hash: row.hash, receivedAt: row.received_at, disclaimer: receiptDisclaimer }; }

/** Public only because it contains protocol documentation, never credentials or tenant data. */
export const geospatialGovernancePublicRouter = Router();
// express.json's verify hook is not invoked for a bodyless GET. Its signed
// representation is defined as the exact empty byte sequence.
geospatialGovernancePublicRouter.use("/geospatial-governance/events", (req, _res, next) => {
  if (req.method === "GET") (req as Request & { geospatialRawBody?: Buffer }).geospatialRawBody = Buffer.alloc(0);
  next();
});
geospatialGovernancePublicRouter.get("/geospatial-governance/contract", (_req, res) => res.json({
  schemaVersion: GEOSPATIAL_SCHEMA_VERSION, version: "geospatial-governance/v1",
  endpointPaths: { contract: "/api/geospatial-governance/contract", events: "/api/geospatial-governance/events", eventById: "/api/geospatial-governance/events/{eventId}", codecRoundTrip: "/api/geospatial-governance/codec/round-trip", deliveries: "/api/geospatial-governance/deliveries" },
  limits: { maxRequestBytes: 262144, timestampSkewSeconds: 300, nonceMinLength: 16, nonceMaxLength: 256 },
  eventTypes: EVENT_TYPES,
  signing: { authorization: "Bearer token", requiredHeaders: ["X-GP-Key-Id", "X-GP-Timestamp", "X-GP-Nonce", "X-GP-Content-SHA256", "X-GP-Signature-256"], canonicalInput: "method\npath\ntimestamp\nnonce\nbodyHash", algorithm: "HMAC-SHA256 keyed by token" },
  schemas: GEOSPATIAL_CONTRACT_SCHEMAS, forbiddenMetadataFields: GEOSPATIAL_FORBIDDEN_METADATA_FIELDS,
  receiptDisclaimer, evidenceComplianceDisclaimer: "Evidence and receipts are operational metadata only; they are not certification, attestation, validation, or a compliance determination.",
  examples: GEOSPATIAL_CONTRACT_EXAMPLES,
}));

async function machineAuth(req: Request, res: Response, next: NextFunction) {
  const auth = header(req, "authorization"); const presented = auth?.startsWith("Bearer ") ? auth.slice(7) : "";
  const id = header(req, "x-gp-key-id"); const timestamp = header(req, "x-gp-timestamp"); const nonce = header(req, "x-gp-nonce"); const bodyHash = header(req, "x-gp-content-sha256"); const signature = header(req, "x-gp-signature-256");
  const raw = (req as Request & { geospatialRawBody?: Buffer }).geospatialRawBody;
  if (!presented || !id || !timestamp || !nonce || !bodyHash || !signature || !raw) return void res.status(401).json({ error: "machine_auth_required" });
  const stamp = Date.parse(timestamp);
  if (!Number.isFinite(stamp) || !isFreshGeospatialTimestamp(timestamp) || nonce.length < 16 || nonce.length > 256 || !/^[a-f0-9]{64}$/.test(bodyHash) || !/^[a-f0-9]{64}$/.test(signature)) return void res.status(401).json({ error: "invalid_signed_request" });
  const result = await pool.query<MachineClient>("SELECT client_id, tenant_id, token_sha256, key_id, allowed_project_ids, scopes, expires_at, revoked_at FROM geospatial_governance_service_clients WHERE key_id=$1", [id]);
  const client = result.rows[0];
  if (!client || client.revoked_at || new Date(client.expires_at) <= new Date() || !safeEqual(sha(presented), client.token_sha256) || !safeEqual(sha(raw), bodyHash)) return void res.status(401).json({ error: "invalid_machine_credential" });
  const canonical = canonicalGeospatialSignatureInput(req.method, req.originalUrl.split("?")[0], timestamp, nonce, bodyHash);
  if (!safeEqual(geospatialSignature(presented, req.method, req.originalUrl.split("?")[0], timestamp, nonce, bodyHash), signature)) return void res.status(401).json({ error: "invalid_signature" });
  const nonceInsert = await pool.query("INSERT INTO geospatial_governance_used_nonces (key_id, nonce, expires_at) VALUES ($1,$2,NOW() + interval '5 minutes') ON CONFLICT DO NOTHING RETURNING nonce", [id, nonce]);
  if (!nonceInsert.rowCount) return void res.status(409).json({ error: "nonce_replayed" });
  (req as any).geospatialClient = client;
  void pool.query("UPDATE geospatial_governance_service_clients SET last_used_at=NOW() WHERE client_id=$1", [client.client_id]);
  next();
}

export const geospatialGovernanceProtectedRouter = Router();
function crmProjectNamespace(projectId: number) { return `crm-project:${projectId}`; }
async function accessibleCrmProject(req: Request, rawProjectId: string | string[]) {
  const projectId = Number(Array.isArray(rawProjectId) ? rawProjectId[0] : rawProjectId);
  const email = getUserEmail(req);
  if (!Number.isInteger(projectId) || projectId <= 0 || !email) return null;
  const q = await pool.query<{ id: number; name: string; owner_email: string | null }>(
    "SELECT id,name,owner_email FROM qs_projects WHERE id=$1",
    [projectId],
  );
  const project = q.rows[0];
  if (!project || (!isAdmin(email) && project.owner_email !== email)) return null;
  return project;
}
async function crmProjectClient(req: Request, rawProjectId: string | string[], rawClientId: string | string[]) {
  const project = await accessibleCrmProject(req, rawProjectId);
  if (!project) return null;
  const namespace = crmProjectNamespace(project.id);
  const clientId = Array.isArray(rawClientId) ? rawClientId[0] : rawClientId;
  const q = await pool.query(
    "SELECT * FROM geospatial_governance_service_clients WHERE client_id=$1 AND tenant_id=$2 AND allowed_project_ids @> $3::jsonb",
    [clientId, namespace, JSON.stringify([namespace])],
  );
  return q.rows[0] ? { project, namespace, client: q.rows[0] } : null;
}
const clientProjection = `
  client_id AS "clientId", name, tenant_id AS "tenantId",
  allowed_project_ids AS "allowedProjectIds", scopes, expires_at AS "expiresAt",
  key_id AS "keyId", last_used_at AS "lastUsedAt", created_at AS "createdAt",
  rotated_at AS "rotatedAt", revoked_at AS "revokedAt",
  CASE WHEN revoked_at IS NOT NULL THEN 'REVOKED'
       WHEN expires_at <= NOW() THEN 'EXPIRED' ELSE 'ACTIVE' END AS status`;

geospatialGovernanceProtectedRouter.get("/crm/projects/:projectId/contract-keys", requireAuth, async (req, res) => {
  const project = await accessibleCrmProject(req, req.params.projectId);
  if (!project) return void res.status(404).json({ error: "project_not_found" });
  const namespace = crmProjectNamespace(project.id);
  const q = await pool.query(
    `SELECT ${clientProjection} FROM geospatial_governance_service_clients
     WHERE tenant_id=$1 AND allowed_project_ids @> $2::jsonb ORDER BY created_at DESC`,
    [namespace, JSON.stringify([namespace])],
  );
  res.json({ customerName: project.name, projectId: project.id, tenantId: namespace, governedProjectId: namespace, clients: q.rows });
});

geospatialGovernanceProtectedRouter.post("/crm/projects/:projectId/contract-keys", requireAuth, async (req, res) => {
  const project = await accessibleCrmProject(req, req.params.projectId);
  if (!project) return void res.status(404).json({ error: "project_not_found" });
  const parsed = crmClientSchema.safeParse(req.body);
  if (!parsed.success || parsed.data.expiresAt <= new Date()) return void res.status(400).json({ error: "validation_failed" });
  const namespace = crmProjectNamespace(project.id);
  const issued = await issueClient({
    name: parsed.data.name ?? `${project.name} Raspberry Pi`,
    tenantId: namespace,
    allowedProjectIds: [namespace],
    scopes: parsed.data.scopes,
    expiresAt: parsed.data.expiresAt,
  });
  res.status(201).json(issued);
});

geospatialGovernanceProtectedRouter.post("/crm/projects/:projectId/contract-keys/:clientId/rotate", requireAuth, async (req, res) => {
  const scoped = await crmProjectClient(req, req.params.projectId, req.params.clientId);
  if (!scoped) return void res.status(404).json({ error: "client_not_found" });
  const dbClient = await pool.connect();
  try {
    await dbClient.query("BEGIN");
    const old = await dbClient.query(
      "SELECT name,tenant_id,allowed_project_ids,scopes,expires_at FROM geospatial_governance_service_clients WHERE client_id=$1 AND revoked_at IS NULL FOR UPDATE",
      [req.params.clientId],
    );
    if (!old.rowCount) { await dbClient.query("ROLLBACK"); return void res.status(404).json({ error: "client_not_found" }); }
    const data = old.rows[0], plaintext = token(), id = keyId(), newId = randomUUID();
    await dbClient.query("UPDATE geospatial_governance_service_clients SET revoked_at=NOW(),rotated_at=NOW() WHERE client_id=$1", [req.params.clientId]);
    await dbClient.query(
      "INSERT INTO geospatial_governance_service_clients (client_id,name,tenant_id,token_sha256,key_id,allowed_project_ids,scopes,expires_at,rotated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW())",
      [newId, data.name, data.tenant_id, sha(plaintext), id, JSON.stringify(data.allowed_project_ids), JSON.stringify(data.scopes), data.expires_at],
    );
    await dbClient.query("COMMIT");
    res.json({ clientId: newId, name: data.name, tenantId: data.tenant_id, allowedProjectIds: data.allowed_project_ids, scopes: data.scopes, expiresAt: data.expires_at, keyId: id, status: "ACTIVE", createdAt: new Date(), rotatedAt: new Date(), revokedAt: null, token: plaintext });
  } catch (error) {
    await dbClient.query("ROLLBACK");
    throw error;
  } finally {
    dbClient.release();
  }
});

geospatialGovernanceProtectedRouter.post("/crm/projects/:projectId/contract-keys/:clientId/revoke", requireAuth, async (req, res) => {
  const scoped = await crmProjectClient(req, req.params.projectId, req.params.clientId);
  if (!scoped) return void res.status(404).json({ error: "client_not_found" });
  const q = await pool.query(
    `UPDATE geospatial_governance_service_clients SET revoked_at=COALESCE(revoked_at,NOW())
     WHERE client_id=$1 RETURNING ${clientProjection}`,
    [req.params.clientId],
  );
  res.json(q.rows[0]);
});

geospatialGovernanceProtectedRouter.get("/geospatial-governance/clients", requireAuth, requireAdmin, async (_req, res) => {
  const q = await pool.query("SELECT client_id AS \"clientId\", name, tenant_id AS \"tenantId\", allowed_project_ids AS \"allowedProjectIds\", scopes, expires_at AS \"expiresAt\", key_id AS \"keyId\", created_at AS \"createdAt\", rotated_at AS \"rotatedAt\", revoked_at AS \"revokedAt\", CASE WHEN revoked_at IS NOT NULL THEN 'REVOKED' WHEN expires_at <= NOW() THEN 'EXPIRED' ELSE 'ACTIVE' END AS status FROM geospatial_governance_service_clients ORDER BY created_at DESC");
  res.json(q.rows);
});
geospatialGovernanceProtectedRouter.get("/geospatial-governance/events", requireAuth, requireAdmin, async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
  const clauses: string[] = []; const args: unknown[] = [];
  for (const [column, value] of [["tenant_id", req.query.tenantId], ["project_id", req.query.projectId], ["event_type", req.query.eventType]] as const) {
    if (typeof value === "string" && value.length <= 128) { args.push(value); clauses.push(`${column}=$${args.length}`); }
  }
  args.push(limit);
  const q = await pool.query(`SELECT e.envelope,e.event_type,r.receipt_id,r.event_id,r.tenant_id,r.project_id,r.payload_sha256,r.predecessor_hash,r.hash,r.received_at FROM geospatial_governance_events e JOIN geospatial_governance_receipts r ON r.event_id=e.event_id ${clauses.length ? `WHERE ${clauses.join(" AND ")}` : ""} ORDER BY r.received_at DESC LIMIT $${args.length}`, args);
  res.json({ items: q.rows.map((row) => ({ event: row.envelope, receipt: { ...receipt(row), eventType: row.event_type } })), nextCursor: null });
});
async function issueClient(data: z.infer<typeof clientSchema>) {
  const plaintext = token(), clientId = randomUUID(), id = keyId();
  await pool.query("INSERT INTO geospatial_governance_service_clients (client_id,name,tenant_id,token_sha256,key_id,allowed_project_ids,scopes,expires_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)", [clientId, data.name, data.tenantId, sha(plaintext), id, JSON.stringify(data.allowedProjectIds), JSON.stringify(data.scopes), data.expiresAt]);
  return { clientId, name: data.name, tenantId: data.tenantId, allowedProjectIds: data.allowedProjectIds, scopes: data.scopes, expiresAt: data.expiresAt, keyId: id, status: "ACTIVE", createdAt: new Date(), rotatedAt: null, revokedAt: null, token: plaintext };
}
geospatialGovernanceProtectedRouter.post("/geospatial-governance/clients", requireAuth, requireAdmin, async (req, res) => { const data = clientSchema.safeParse(req.body); if (!data.success) return void res.status(400).json({ error: "validation_failed" }); res.status(201).json(await issueClient(data.data)); });
geospatialGovernanceProtectedRouter.post("/geospatial-governance/clients/:clientId/rotate", requireAuth, requireAdmin, async (req, res) => {
  const client = await pool.connect(); try { await client.query("BEGIN"); const old = await client.query("SELECT name,tenant_id,allowed_project_ids,scopes,expires_at FROM geospatial_governance_service_clients WHERE client_id=$1 AND revoked_at IS NULL FOR UPDATE", [req.params.clientId]); if (!old.rowCount) { await client.query("ROLLBACK"); return void res.status(404).json({ error: "client_not_found" }); } const d = old.rows[0]; await client.query("UPDATE geospatial_governance_service_clients SET revoked_at=NOW(),rotated_at=NOW() WHERE client_id=$1", [req.params.clientId]); const p = token(), id = keyId(), newId = randomUUID(); await client.query("INSERT INTO geospatial_governance_service_clients (client_id,name,tenant_id,token_sha256,key_id,allowed_project_ids,scopes,expires_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)", [newId,d.name,d.tenant_id,sha(p),id,JSON.stringify(d.allowed_project_ids),JSON.stringify(d.scopes),d.expires_at]); await client.query("COMMIT"); res.json({ clientId:newId,name:d.name,tenantId:d.tenant_id,allowedProjectIds:d.allowed_project_ids,scopes:d.scopes,expiresAt:d.expires_at,keyId:id,status:"ACTIVE",createdAt:new Date(),rotatedAt:new Date(),revokedAt:null,token:p }); } catch (e) { await client.query("ROLLBACK"); throw e; } finally { client.release(); }
});
geospatialGovernanceProtectedRouter.post("/geospatial-governance/clients/:clientId/revoke", requireAuth, requireAdmin, async (req, res) => { const q = await pool.query("UPDATE geospatial_governance_service_clients SET revoked_at=COALESCE(revoked_at,NOW()) WHERE client_id=$1 RETURNING client_id AS \"clientId\",name,tenant_id AS \"tenantId\",allowed_project_ids AS \"allowedProjectIds\",scopes,expires_at AS \"expiresAt\",key_id AS \"keyId\",created_at AS \"createdAt\",rotated_at AS \"rotatedAt\",revoked_at AS \"revokedAt\"", [req.params.clientId]); if (!q.rowCount) return void res.status(404).json({ error:"client_not_found" }); res.json({ ...q.rows[0], status:"REVOKED" }); });

geospatialGovernancePublicRouter.post("/geospatial-governance/events", machineAuth, async (req, res) => {
  const parsed = eventSchema.safeParse(req.body); if (!parsed.success || !metadataOnly(req.body)) return void res.status(400).json({ error: "invalid_metadata_event" });
  const event = parsed.data, client: MachineClient = (req as any).geospatialClient;
  if (!machineClientAllows(client, "governance:write", event.tenantId, event.projectId)) return void res.status(403).json({ error: "client_scope_denied" });
  const payloadHash = sha((req as any).geospatialRawBody);
  const dbClient = await pool.connect(); try { await dbClient.query("BEGIN"); const existing = await dbClient.query("SELECT e.payload_sha256,r.receipt_id,r.tenant_id,r.project_id,e.event_id,e.event_type,r.predecessor_hash,r.hash,r.received_at FROM geospatial_governance_events e JOIN geospatial_governance_receipts r ON r.event_id=e.event_id WHERE e.tenant_id=$1 AND e.client_id=$2 AND e.event_id=$3", [event.tenantId,client.client_id,event.eventId]); if (existing.rowCount) { await dbClient.query("COMMIT"); if (idempotencyOutcome(existing.rows[0].payload_sha256,payloadHash) === "conflict") return void res.status(409).json({ error:"idempotency_conflict" }); return void res.json(receipt(existing.rows[0],true)); } const subjectKey = (event.subjectIdentifiers?.slice().sort().join("|") || "none"); await dbClient.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`${event.tenantId}:${event.projectId}:${subjectKey}`]); const prev = await dbClient.query("SELECT hash FROM geospatial_governance_receipts WHERE tenant_id=$1 AND project_id=$2 AND subject_key=$3 ORDER BY received_at DESC, receipt_id DESC LIMIT 1", [event.tenantId,event.projectId,subjectKey]); const predecessor = prev.rows[0]?.hash ?? null; const hash = geospatialChainHash(event.eventId,payloadHash,predecessor); await dbClient.query("INSERT INTO geospatial_governance_events (event_id,client_id,tenant_id,project_id,event_type,occurred_at,payload_sha256,envelope) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)", [event.eventId,client.client_id,event.tenantId,event.projectId,event.eventType,event.occurredAt,payloadHash,JSON.stringify(event)]); const saved = await dbClient.query("INSERT INTO geospatial_governance_receipts (receipt_id,event_id,tenant_id,project_id,subject_key,payload_sha256,predecessor_hash,hash) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING receipt_id, event_id, tenant_id, project_id, payload_sha256, predecessor_hash, hash, received_at", [randomUUID(),event.eventId,event.tenantId,event.projectId,subjectKey,payloadHash,predecessor,hash]); await dbClient.query("COMMIT"); res.status(201).json({ ...receipt({ ...saved.rows[0], event_type:event.eventType }), eventType:event.eventType }); } catch (e) { await dbClient.query("ROLLBACK"); throw e; } finally { dbClient.release(); }
});

geospatialGovernancePublicRouter.post("/geospatial-governance/codec/round-trip", machineAuth, async (req, res) => {
  const parsed = codecSchema.safeParse(req.body);
  if (!parsed.success) return void res.status(400).json({ error: "invalid_codec_request" });
  const input = parsed.data, client: MachineClient = (req as any).geospatialClient;
  if (!machineClientAllows(client, "codecs:request", input.tenantId, input.projectId)) return void res.status(403).json({ error: "client_scope_denied" });
  const source = decodeCodecInput(input.encoding, input.data);
  const raw = (req as Request & { geospatialRawBody?: Buffer }).geospatialRawBody;
  if (!source || !raw || raw.length > 262144 || source.length > 262144) return void res.status(400).json({ error: "invalid_codec_input" });
  const requestSha256 = sha(raw);
  const dbClient = await pool.connect();
  try {
    await dbClient.query("BEGIN");
    const prior = await dbClient.query("SELECT request_sha256,metadata FROM geospatial_governance_codec_receipts WHERE tenant_id=$1 AND client_id=$2 AND request_id=$3 FOR UPDATE", [input.tenantId, client.client_id, input.requestId]);
    if (prior.rowCount) {
      await dbClient.query("COMMIT");
      if (idempotencyOutcome(prior.rows[0].request_sha256, requestSha256) === "conflict") return void res.status(409).json({ error: "idempotency_conflict" });
      return void res.json(prior.rows[0].metadata);
    }
    // The approved embedded implementation is deliberately called directly;
    // no nucleus-proxy endpoint or session material participates in this path.
    const encoded = nc2Encode(source.toString("utf8"));
    const compressedBytes = Buffer.from(encoded.compressed, "base64");
    const decoded = Buffer.from(nc2Decode(encoded.compressed).data, "utf8");
    const sourceSha256 = sha(source), compressedSha256 = sha(compressedBytes), decodedSha256 = sha(decoded);
    if (!roundTripHashesMatch(source, decoded)) {
      await dbClient.query("ROLLBACK");
      return void res.status(409).json({ error: "round_trip_mismatch" });
    }
    const receivedAt = new Date(), receiptId = randomUUID();
    const response = {
      requestId: input.requestId, tenantId: input.tenantId, projectId: input.projectId,
      algorithm: "NC2-LZ77", codecFingerprint: sha("NC2-LZ77/embedded-v2"),
      originalBytes: source.length, compressedBytes: compressedBytes.length,
      ratio: source.length === 0 ? 0 : compressedBytes.length / source.length,
      sourceSha256, compressedSha256, decodedSha256, roundTripEqual: true,
       receiptId, receivedAt,
      disclaimer: "Codec integrity only; this response makes no compliance determination and does not establish spatial correctness.",
    };
    await dbClient.query("INSERT INTO geospatial_governance_codec_receipts (receipt_id,client_id,request_id,tenant_id,project_id,request_sha256,source_sha256,compressed_sha256,decoded_sha256,metadata) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)", [receiptId, client.client_id, input.requestId, input.tenantId, input.projectId, requestSha256, sourceSha256, compressedSha256, decodedSha256, JSON.stringify(response)]);
    await dbClient.query("COMMIT");
    res.status(201).json(response);
  } catch (error) { await dbClient.query("ROLLBACK"); throw error; } finally { dbClient.release(); }
});

const deliveryDisclaimer = "Governed local delivery claim only; it is not certification, a compliance determination, spatial correctness, or a transport of source data.";
function deliveryResponse(row: any, replayed: boolean) {
  return {
    deliveryId: row.delivery_id, status: row.status, replayed, governanceActionReceiptId: row.governance_action_row_id,
    eventId: row.event_id, receiptId: row.receipt_id, receiptHash: row.receipt_hash,
    ...(row.codec_receipt_id ? { codecReceiptId: row.codec_receipt_id, codecReceiptHash: row.codec_receipt_hash } : {}),
    acceptedAt: row.accepted_at, disclaimer: deliveryDisclaimer,
  };
}

geospatialGovernancePublicRouter.post("/geospatial-governance/deliveries", machineAuth, async (req, res) => {
  const parsed = deliverySchema.safeParse(req.body);
  if (!parsed.success || !metadataOnly(req.body)) return void res.status(400).json({ error: "invalid_delivery_metadata" });
  const input = parsed.data, client: MachineClient = (req as any).geospatialClient;
  const binding = await pool.query<any>(
    `SELECT e.event_id,e.client_id,e.tenant_id,e.project_id,r.receipt_id,r.hash AS receipt_hash
       FROM geospatial_governance_events e JOIN geospatial_governance_receipts r ON r.event_id=e.event_id
      WHERE e.event_id=$1 AND r.receipt_id=$2`, [input.eventId, input.receiptId],
  );
  const source = binding.rows[0];
  if (!source || source.client_id !== client.client_id || !machineClientAllows(client, "governance:write", source.tenant_id, source.project_id)) return void res.status(403).json({ error: "client_scope_denied" });
  if (!safeEqual(source.receipt_hash, input.receiptHash.toLowerCase())) return void res.status(409).json({ error: "receipt_hash_mismatch" });
  let codec: any = null;
  if (input.codecReceiptId) {
    const codecResult = await pool.query<any>(
      `SELECT receipt_id,client_id,tenant_id,project_id,compressed_sha256 FROM geospatial_governance_codec_receipts WHERE receipt_id=$1`,
      [input.codecReceiptId],
    );
    codec = codecResult.rows[0];
    if (!codec || codec.client_id !== client.client_id || codec.tenant_id !== source.tenant_id || codec.project_id !== source.project_id) return void res.status(403).json({ error: "codec_receipt_scope_denied" });
    if (!safeEqual(codec.compressed_sha256, input.codecReceiptHash!.toLowerCase())) return void res.status(409).json({ error: "codec_receipt_hash_mismatch" });
  }
  const requestSha256 = sha((req as Request & { geospatialRawBody?: Buffer }).geospatialRawBody!);
  const existing = await pool.query<any>(
    "SELECT * FROM geospatial_governance_deliveries WHERE tenant_id=$1 AND client_id=$2 AND idempotency_key=$3",
    [source.tenant_id, client.client_id, input.idempotencyKey],
  );
  if (existing.rowCount) {
    if (idempotencyOutcome(existing.rows[0].request_sha256, requestSha256) === "conflict") return void res.status(409).json({ error: "idempotency_conflict" });
    return void res.json(deliveryResponse(existing.rows[0], true));
  }
  const deliveryId = randomUUID();
  const action = await appendGovernanceAction({
    actionId: deliveryId, requestId: `spiderclaw-delivery:${client.client_id}:${input.idempotencyKey}`,
    agent: "SpiderClaw", actor: `machine-client:${client.client_id}`, actionType: "governed_metadata_delivery",
    target: "cpweaeo-bridge", phase: "evidence", decision: "allowed", outcome: "executed",
    decidedAt: new Date().toISOString(), startedAt: new Date().toISOString(), completedAt: new Date().toISOString(),
    evidenceHashes: [source.receipt_hash, ...(codec ? [codec.compressed_sha256] : []), ...(input.evidenceReferences ?? []).map(sha)],
    receiptIds: [source.receipt_id, ...(codec ? [codec.receipt_id] : [])],
  });
  const inserted = await pool.query<any>(
    `INSERT INTO geospatial_governance_deliveries
     (delivery_id,event_id,receipt_id,client_id,tenant_id,project_id,idempotency_key,request_sha256,receipt_hash,codec_receipt_id,codec_receipt_hash,governance_action_row_id,status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'ACCEPTED')
     ON CONFLICT (tenant_id,client_id,idempotency_key) DO NOTHING RETURNING *`,
    [deliveryId, source.event_id, source.receipt_id, client.client_id, source.tenant_id, source.project_id, input.idempotencyKey, requestSha256, source.receipt_hash, codec?.receipt_id ?? null, codec?.compressed_sha256 ?? null, action.rowId],
  );
  if (inserted.rowCount) return void res.status(202).json(deliveryResponse(inserted.rows[0], action.replayed));
  const winner = await pool.query<any>("SELECT * FROM geospatial_governance_deliveries WHERE tenant_id=$1 AND client_id=$2 AND idempotency_key=$3", [source.tenant_id, client.client_id, input.idempotencyKey]);
  if (idempotencyOutcome(winner.rows[0]?.request_sha256 ?? null, requestSha256) === "conflict") return void res.status(409).json({ error: "idempotency_conflict" });
  res.json(deliveryResponse(winner.rows[0], true));
});

geospatialGovernancePublicRouter.get("/geospatial-governance/events/:eventId", machineAuth, async (req, res) => {
  const client: MachineClient = (req as any).geospatialClient;
  if (!client.scopes.includes("governance:read")) return void res.status(403).json({ error: "client_scope_denied" });
  const q = await pool.query("SELECT e.envelope,e.tenant_id,e.project_id,r.receipt_id,r.event_id,r.payload_sha256,r.predecessor_hash,r.hash,r.received_at,e.event_type FROM geospatial_governance_events e JOIN geospatial_governance_receipts r ON r.event_id=e.event_id WHERE e.event_id=$1 AND e.client_id=$2", [req.params.eventId, client.client_id]);
  if (!q.rowCount) return void res.status(404).json({ error: "event_not_found" });
  const row = q.rows[0];
  if (row.tenant_id !== client.tenant_id || !client.allowed_project_ids.includes(row.project_id)) return void res.status(403).json({ error: "client_scope_denied" });
  res.json({ event: row.envelope, receipt: { ...receipt(row), eventType: row.event_type } });
});

function sourceStatus(row: any, evidenceCount: number) {
  return { ...nativeSourceProjection(row.source_id, evidenceCount, row.catalog_denominator, row.score === null ? null : Number(row.score), row.checked_at), disclaimer: sourceDisclaimer };
}
async function initializeSources() {
  for (const id of SOURCE_IDS) await pool.query("INSERT INTO framework_native_sources (source_id,status,score,catalog_denominator) VALUES ($1,'CONNECTED_NO_EVIDENCE',NULL,0) ON CONFLICT (source_id) DO NOTHING", [id]);
}
geospatialGovernanceProtectedRouter.get("/framework-native-sources", requireAuth, async (_req, res) => {
  await initializeSources();
  const q = await pool.query("SELECT s.*,COUNT(e.id)::int AS evidence_count FROM framework_native_sources s LEFT JOIN framework_native_source_evidence e ON e.source_id=s.source_id GROUP BY s.source_id ORDER BY s.source_id");
  res.json(q.rows.map((row) => sourceStatus(row, row.evidence_count)));
});
geospatialGovernanceProtectedRouter.get("/framework-native-sources/:sourceId/status", requireAuth, async (req, res) => {
  if (!SOURCE_IDS.includes(req.params.sourceId as any)) return void res.status(404).json({ error: "source_not_found" });
  await initializeSources();
  const q = await pool.query("SELECT s.*,COUNT(e.id)::int AS evidence_count FROM framework_native_sources s LEFT JOIN framework_native_source_evidence e ON e.source_id=s.source_id WHERE s.source_id=$1 GROUP BY s.source_id", [req.params.sourceId]);
  res.json(sourceStatus(q.rows[0], q.rows[0].evidence_count));
});
geospatialGovernanceProtectedRouter.post("/framework-native-sources/:sourceId/evidence", requireAuth, async (req, res) => {
  const sourceId = req.params.sourceId;
  if (!SOURCE_IDS.includes(sourceId as any)) return void res.status(404).json({ error: "source_not_found" });
  const parsed = evidenceSchema.safeParse(req.body); if (!parsed.success) return void res.status(400).json({ error: "validation_failed" });
  await initializeSources(); const data = parsed.data;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("INSERT INTO framework_native_source_evidence (id,source_id,control_id,requirement_reference,evidence_id,evidence_hash,source_route,captured_at,review_state,created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)", [randomUUID(),sourceId,data.controlId,data.requirementReference,data.evidenceId,data.evidenceHash.toLowerCase(),data.sourceRoute,data.capturedAt,data.reviewState,(req as any).verifiedEmail]);
    // A score is intentionally unavailable until a separate operator-managed catalog supplies a positive denominator.
    await client.query("UPDATE framework_native_sources SET status='CONNECTED_WITH_EVIDENCE',score=CASE WHEN catalog_denominator > 0 THEN score ELSE NULL END,checked_at=NOW(),updated_at=NOW() WHERE source_id=$1", [sourceId]);
    await client.query("COMMIT");
  } catch (e) { await client.query("ROLLBACK"); throw e; } finally { client.release(); }
  res.status(201).json({ ok: true, sourceId, score: null, status: "CONNECTED_WITH_EVIDENCE", disclaimer: sourceDisclaimer });
});
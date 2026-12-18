/** Nucleus Field node-authenticity and receipt-integrity evidence API. */
import * as crypto from "node:crypto";
import { Router, type NextFunction, type Request, type Response } from "express";
import { pool } from "@workspace/db";
import {
  localOperatorTokenRequestAllowed,
  requireAdmin,
  requireAuth,
  requireSuperAdmin,
  verifyPlatformToken,
} from "../middleware/security.js";
import { verifyNucleusFieldReceipt } from "../lib/nucleusFieldReceiptVerification.js";
import { requirePiTelemetryOwner } from "./pi-telemetry.js";
import { getEffectivePipelineMode } from "./nucleus-pipeline-control.js";

const router = Router();
const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const PI_KEY_ID = /^[A-Za-z0-9._:-]{4,136}$/;
const LABEL = /^[A-Za-z0-9][A-Za-z0-9 ._:-]{0,127}$/;
const SHA256_HEX = /^[a-f0-9]{64}$/;
const ED25519_SIGNATURE = /^[A-Za-z0-9+/]{86}==$/;
const EVENT_TYPES = ["heartbeat", "receipt"] as const;
type FieldEvent = typeof EVENT_TYPES[number];
type Row = Record<string, unknown>;
type TelemetryReceipt = {
  receiptId: string; type: string; sequence: number; eventTs: string; originalBytes: number;
  compressionRatio: number | null; chainHead: string; hubChainTag: string;
  verification: "verified" | "failed" | "unknown"; chainValid: boolean | null; failedBlocksCount: number | null;
};
type QueryResult = { rowCount: number | null; rows: Row[] };
type DbClient = {
  query: (sql: string, values?: unknown[]) => Promise<QueryResult>;
  release: () => void;
};

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function hasOnlyFields(body: Row, fields: readonly string[]): boolean {
  return !!body && !Array.isArray(body) && Object.keys(body).every((key) => fields.includes(key));
}

function isId(value: unknown): boolean {
  return ID.test(text(value));
}

function isCounter(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isAcceptableTimestamp(value: unknown): boolean {
  const parsed = Date.parse(text(value));
  return Number.isFinite(parsed) && parsed <= Date.now() + 300_000;
}

function isSignature(value: unknown): boolean {
  const encoded = text(value);
  return ED25519_SIGNATURE.test(encoded) && Buffer.from(encoded, "base64").length === 64;
}

function configuredChainKey(): string | null {
  return process.env.NUCLEUS_FIELD_CHAIN_KEY ?? process.env.PLATFORM_ENCRYPTION_KEY ?? null;
}

/** Wire canonicalization shared with @guardian-posse/nucleus-sdk. */
export function canonicalFieldEvent(eventType: FieldEvent, body: Row): string {
  const base = {
    eventType,
    nodeId: text(body.nodeId),
    credentialId: text(body.credentialId),
    sequence: body.sequence,
    ts: text(body.ts),
  };
  return JSON.stringify(eventType === "heartbeat"
    ? {
      ...base, nodeLabel: text(body.nodeLabel), mode: text(body.mode),
      uptimeMs: body.uptimeMs, sessionsTotal: body.sessionsTotal, blocksTotal: body.blocksTotal,
      lastChainHead: body.lastChainHead ?? null,
    }
    : {
      ...base, type: text(body.type), sourceReceiptId: text(body.sourceReceiptId),
      sessionId: text(body.sessionId), chainHead: text(body.chainHead),
      blockCount: body.blockCount, originalBytes: body.originalBytes,
      compressionRatio: body.compressionRatio ?? null, chainValid: body.chainValid ?? null,
       failedBlocks: body.failedBlocks ?? null, codebookArtifactDigest: body.codebookArtifactDigest ?? null,
       ...(body.runtimeVersion == null ? {} : { runtimeVersion: text(body.runtimeVersion) }),
    });
}

let bootstrapPromise: Promise<void> | undefined;
function bootstrap(): Promise<void> {
  bootstrapPromise ??= (async () => {
    await pool.query(`CREATE TABLE IF NOT EXISTS nucleus_field_nodes (
      node_id text PRIMARY KEY, node_label text NOT NULL, mode text NOT NULL, platform text,
      current_credential_id text NOT NULL UNIQUE, active boolean NOT NULL DEFAULT true,
      registered_at timestamptz NOT NULL DEFAULT NOW(), revoked_at timestamptz,
      last_heartbeat_at timestamptz, last_receipt_at timestamptz, uptime_ms bigint NOT NULL DEFAULT 0,
      sessions_total bigint NOT NULL DEFAULT 0, blocks_total bigint NOT NULL DEFAULT 0, last_chain_head text,
      last_heartbeat_sequence bigint NOT NULL DEFAULT 0, last_receipt_sequence bigint NOT NULL DEFAULT 0,
      last_heartbeat_signature text, last_heartbeat_event_digest text, owner_id text
    )`);
    await pool.query(`CREATE TABLE IF NOT EXISTS nucleus_field_credentials (
      credential_id text PRIMARY KEY, node_id text NOT NULL REFERENCES nucleus_field_nodes(node_id),
      public_key text NOT NULL, public_key_fingerprint text NOT NULL, enrolled_at timestamptz NOT NULL DEFAULT NOW(),
      revoked_at timestamptz, active boolean NOT NULL DEFAULT true
    )`);
    await pool.query(`CREATE TABLE IF NOT EXISTS nucleus_field_receipts (
      receipt_id uuid PRIMARY KEY, node_id text NOT NULL REFERENCES nucleus_field_nodes(node_id),
      credential_id text NOT NULL REFERENCES nucleus_field_credentials(credential_id), public_key_fingerprint text NOT NULL,
      source_receipt_id text NOT NULL, sequence bigint NOT NULL, type text NOT NULL, session_id text NOT NULL,
      chain_head text NOT NULL, block_count bigint NOT NULL, original_bytes bigint NOT NULL,
       compression_ratio double precision, chain_valid boolean, failed_blocks jsonb, codebook_artifact_digest text, runtime_version text,
      event_ts timestamptz NOT NULL, node_signature text NOT NULL, previous_hub_tag text NOT NULL,
      hub_chain_tag text NOT NULL, created_at timestamptz NOT NULL DEFAULT NOW(),
      UNIQUE(node_id, sequence), UNIQUE(node_id, source_receipt_id)
    )`);
    await pool.query("ALTER TABLE nucleus_field_receipts ADD COLUMN IF NOT EXISTS runtime_version text");
    await pool.query("ALTER TABLE nucleus_field_nodes ADD COLUMN IF NOT EXISTS last_heartbeat_signature text");
    await pool.query("ALTER TABLE nucleus_field_nodes ADD COLUMN IF NOT EXISTS last_heartbeat_event_digest text");
    await pool.query("ALTER TABLE nucleus_field_nodes ADD COLUMN IF NOT EXISTS owner_id text");
    await pool.query("CREATE INDEX IF NOT EXISTS idx_nucleus_field_nodes_owner ON nucleus_field_nodes(owner_id)");
  })().catch((error) => {
    bootstrapPromise = undefined;
    throw error;
  });
  return bootstrapPromise;
}

type ParsedPublicKey = { pem: string; fingerprint: string };
function parseEd25519PublicKey(value: unknown): ParsedPublicKey | null {
  try {
    const pem = text(value);
    const publicKey = crypto.createPublicKey(pem);
    if (publicKey.asymmetricKeyType !== "ed25519") return null;
    const der = publicKey.export({ type: "spki", format: "der" });
    return { pem, fingerprint: crypto.createHash("sha256").update(der).digest("hex") };
  } catch {
    return null;
  }
}

function verifySignature(row: Row, event: FieldEvent, body: Row): boolean {
  try {
    return isSignature(body.signature)
      && crypto.verify(null, Buffer.from(canonicalFieldEvent(event, body)), text(row.public_key),
        Buffer.from(text(body.signature), "base64"));
  } catch {
    return false;
  }
}

function validEnrollment(body: Row): boolean {
  return hasOnlyFields(body, ["nodeId", "nodeLabel", "mode", "platform", "credentialId", "publicKey"])
    && isId(body.nodeId) && isId(body.credentialId) && LABEL.test(text(body.nodeLabel))
    && ["encoder", "decoder"].includes(text(body.mode))
    && (body.platform == null || LABEL.test(text(body.platform)))
    && parseEd25519PublicKey(body.publicKey) !== null;
}

function validSignedBase(body: Row): boolean {
  return isId(body.nodeId) && isId(body.credentialId) && isCounter(body.sequence)
    && body.sequence > 0 && isAcceptableTimestamp(body.ts) && isSignature(body.signature);
}

function validHeartbeat(body: Row): boolean {
  return hasOnlyFields(body, ["nodeId", "credentialId", "sequence", "signature", "ts", "nodeLabel", "mode", "uptimeMs", "sessionsTotal", "blocksTotal", "lastChainHead"])
    && validSignedBase(body) && LABEL.test(text(body.nodeLabel)) && ["encoder", "decoder"].includes(text(body.mode))
    && isCounter(body.uptimeMs) && isCounter(body.sessionsTotal) && isCounter(body.blocksTotal)
    && (body.lastChainHead == null || SHA256_HEX.test(text(body.lastChainHead)));
}

function validReceipt(body: Row): boolean {
  return hasOnlyFields(body, ["nodeId", "credentialId", "sequence", "signature", "ts", "type", "sourceReceiptId", "sessionId", "chainHead", "blockCount", "originalBytes", "compressionRatio", "chainValid", "failedBlocks", "codebookArtifactDigest", "runtimeVersion"])
    && validSignedBase(body) && isId(body.type) && isId(body.sourceReceiptId) && isId(body.sessionId)
    && SHA256_HEX.test(text(body.chainHead)) && isCounter(body.blockCount) && isCounter(body.originalBytes)
    && (body.compressionRatio == null || (typeof body.compressionRatio === "number" && Number.isFinite(body.compressionRatio) && body.compressionRatio >= 0))
    && (body.chainValid == null || typeof body.chainValid === "boolean")
    && (body.codebookArtifactDigest == null || SHA256_HEX.test(text(body.codebookArtifactDigest)))
    && (body.runtimeVersion == null || isId(body.runtimeVersion))
    && (body.failedBlocks == null || (Array.isArray(body.failedBlocks) && body.failedBlocks.every(isId)));
}

function dbUnavailable(res: Response, action: string): Response {
  return res.status(503).json({ ok: false, error: `DB unavailable; ${action} rejected` });
}

async function rollback(client: DbClient): Promise<void> {
  await client.query("ROLLBACK").catch(() => undefined);
}

function duplicateError(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "23505";
}

async function enroll(req: Request, res: Response, ownerId: string | null = null): Promise<Response> {
  const body = req.body as Row;
  if (!validEnrollment(body)) return res.status(400).json({ ok: false, error: "invalid enrollment schema" });
  const key = parseEd25519PublicKey(body.publicKey)!;
  let client: DbClient | undefined;
  try {
    await bootstrap();
    client = await pool.connect() as DbClient;
    await client.query("BEGIN");
    await client.query("INSERT INTO nucleus_field_nodes(node_id,node_label,mode,platform,current_credential_id,owner_id) VALUES($1,$2,$3,$4,$5,$6)",
      [body.nodeId, body.nodeLabel, body.mode, body.platform ?? null, body.credentialId, ownerId]);
    await client.query("INSERT INTO nucleus_field_credentials(credential_id,node_id,public_key,public_key_fingerprint) VALUES($1,$2,$3,$4)",
      [body.credentialId, body.nodeId, key.pem, key.fingerprint]);
    await client.query("COMMIT");
    return res.json({ ok: true, nodeId: body.nodeId, credentialId: body.credentialId, publicKeyFingerprint: key.fingerprint });
  } catch (error) {
    if (client) await rollback(client);
    return res.status(duplicateError(error) ? 409 : 503).json({ ok: false, error: duplicateError(error) ? "node or credential already enrolled" : "DB unavailable; enrollment rejected" });
  } finally {
    client?.release();
  }
}

async function rotate(req: Request, res: Response): Promise<Response> {
  const body = req.body as Row;
  if (!validEnrollment(body)) return res.status(400).json({ ok: false, error: "invalid rotation schema" });
  const key = parseEd25519PublicKey(body.publicKey)!;
  let client: DbClient | undefined;
  try {
    await bootstrap();
    client = await pool.connect() as DbClient;
    await client.query("BEGIN");
    const node = await client.query("SELECT current_credential_id FROM nucleus_field_nodes WHERE node_id=$1 FOR UPDATE", [body.nodeId]);
    if (!node.rowCount) {
      await rollback(client);
      return res.status(404).json({ ok: false, error: "node not found" });
    }
    await client.query("UPDATE nucleus_field_credentials SET active=false,revoked_at=NOW() WHERE credential_id=$1", [node.rows[0].current_credential_id]);
    await client.query("INSERT INTO nucleus_field_credentials(credential_id,node_id,public_key,public_key_fingerprint) VALUES($1,$2,$3,$4)", [body.credentialId, body.nodeId, key.pem, key.fingerprint]);
    await client.query("UPDATE nucleus_field_nodes SET current_credential_id=$2,active=true,revoked_at=NULL WHERE node_id=$1", [body.nodeId, body.credentialId]);
    await client.query("COMMIT");
    return res.json({ ok: true, nodeId: body.nodeId, credentialId: body.credentialId, publicKeyFingerprint: key.fingerprint });
  } catch (error) {
    if (client) await rollback(client);
    return res.status(duplicateError(error) ? 409 : 503).json({ ok: false, error: duplicateError(error) ? "credential already exists" : "DB unavailable; rotation rejected" });
  } finally {
    client?.release();
  }
}

async function revoke(req: Request, res: Response): Promise<Response> {
  const body = req.body as Row;
  if (!hasOnlyFields(body, ["nodeId"]) || !isId(body.nodeId)) return res.status(400).json({ ok: false, error: "invalid revoke schema" });
  try {
    await bootstrap();
    const result = await pool.query("WITH n AS (UPDATE nucleus_field_nodes SET active=false,revoked_at=NOW() WHERE node_id=$1 RETURNING current_credential_id) UPDATE nucleus_field_credentials SET active=false,revoked_at=NOW() WHERE credential_id=(SELECT current_credential_id FROM n)", [body.nodeId]);
    return result.rowCount ? res.json({ ok: true }) : res.status(404).json({ ok: false, error: "node not found" });
  } catch {
    return dbUnavailable(res, "revocation");
  }
}

type VerifiedEvent = { client: DbClient; row: Row; body: Row };
async function authenticateSignedEvent(req: Request, res: Response, event: FieldEvent): Promise<VerifiedEvent | null> {
  const body = req.body as Row;
  if (!(event === "heartbeat" ? validHeartbeat(body) : validReceipt(body))) {
    res.status(400).json({ ok: false, error: "invalid signed event schema" });
    return null;
  }
  let client: DbClient | undefined;
  try {
    await bootstrap();
    client = await pool.connect() as DbClient;
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [body.nodeId]);
    const result = await client.query("SELECT n.*,c.public_key,c.public_key_fingerprint FROM nucleus_field_nodes n JOIN nucleus_field_credentials c ON c.credential_id=n.current_credential_id WHERE n.node_id=$1 AND n.current_credential_id=$2 AND n.active=true AND c.active=true FOR UPDATE", [body.nodeId, body.credentialId]);
    const row = result.rows[0];
    if (!row || !verifySignature(row, event, body)) {
      await rollback(client);
      client.release();
      res.status(401).json({ ok: false, error: "active enrollment and canonical Ed25519 signature required" });
      return null;
    }
    return { client, row, body };
  } catch {
    if (client) { await rollback(client); client.release(); }
    dbUnavailable(res, event);
    return null;
  }
}

async function heartbeat(req: Request, res: Response): Promise<Response | void> {
  const verified = await authenticateSignedEvent(req, res, "heartbeat");
  if (!verified) return;
  const { client, row, body } = verified;
  try {
    const currentSequence = Number(row.last_heartbeat_sequence);
    const eventDigest = crypto.createHash("sha256")
      .update(canonicalFieldEvent("heartbeat", body))
      .digest("hex");
    if (body.sequence === currentSequence
        && body.signature === row.last_heartbeat_signature
        && eventDigest === row.last_heartbeat_event_digest) {
      await rollback(client);
      return res.json({ ok: true, idempotentReplay: true, sequence: body.sequence });
    }
    if (currentSequence + 1 !== body.sequence) {
      await rollback(client);
      return res.status(409).json({ ok: false, error: "heartbeat sequence out of order" });
    }
    await client.query("UPDATE nucleus_field_nodes SET last_heartbeat_sequence=$2,last_heartbeat_at=$3,node_label=$4,uptime_ms=$5,sessions_total=$6,blocks_total=$7,last_chain_head=$8,last_heartbeat_signature=$9,last_heartbeat_event_digest=$10 WHERE node_id=$1",
      [body.nodeId, body.sequence, body.ts, body.nodeLabel, body.uptimeMs, body.sessionsTotal, body.blocksTotal, body.lastChainHead ?? null, body.signature, eventDigest]);
    await client.query("COMMIT");
    const desiredPipelineMode = row.owner_id
      ? await getEffectivePipelineMode(String(row.owner_id), String(body.nodeId))
      : null;
    return res.json({
      ok: true,
      acknowledged: new Date().toISOString(),
      ...(desiredPipelineMode ? { desiredPipelineMode } : {}),
    });
  } catch {
    await rollback(client);
    return dbUnavailable(res, "heartbeat");
  } finally {
    client.release();
  }
}

async function receipt(req: Request, res: Response): Promise<Response | void> {
  const key = configuredChainKey();
  if (!key || key === process.env.SESSION_SECRET) return res.status(503).json({ ok: false, error: "Nucleus chain key unavailable or unsafe" });
  const verified = await authenticateSignedEvent(req, res, "receipt");
  if (!verified) return;
  const { client, row, body } = verified;
  try {
    const currentSequence = Number(row.last_receipt_sequence);
    if (body.sequence === currentSequence) {
      const existing = await client.query(
        "SELECT receipt_id,hub_chain_tag,node_signature FROM nucleus_field_receipts WHERE node_id=$1 AND sequence=$2",
        [body.nodeId, body.sequence],
      );
      const receiptRow = existing.rows[0];
      if (receiptRow && receiptRow.node_signature === body.signature) {
        await rollback(client);
        return res.json({
          ok: true,
          idempotentReplay: true,
          receiptId: receiptRow.receipt_id,
          nodeSignatureVerification: "verified_ed25519",
          hubChainVerification: "stored_hub_chain_tag_reused",
          hubChainTag: receiptRow.hub_chain_tag,
        });
      }
    }
    if (currentSequence + 1 !== body.sequence) {
      await rollback(client);
      return res.status(409).json({ ok: false, error: "receipt sequence out of order" });
    }
    const prior = await client.query("SELECT hub_chain_tag FROM nucleus_field_receipts WHERE node_id=$1 ORDER BY sequence DESC LIMIT 1", [body.nodeId]);
    const previousHubTag = text(prior.rows[0]?.hub_chain_tag) || "0".repeat(64);
    const hubChainTag = crypto.createHmac("sha256", key)
      .update(`nucleus-field-hub-chain-v1\n${previousHubTag}\n${canonicalFieldEvent("receipt", body)}\n${body.signature}`)
      .digest("hex");
    const receiptId = crypto.randomUUID();
    await client.query("INSERT INTO nucleus_field_receipts(receipt_id,node_id,credential_id,public_key_fingerprint,source_receipt_id,sequence,type,session_id,chain_head,block_count,original_bytes,compression_ratio,chain_valid,failed_blocks,codebook_artifact_digest,runtime_version,event_ts,node_signature,previous_hub_tag,hub_chain_tag) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)",
       [receiptId, body.nodeId, body.credentialId, row.public_key_fingerprint, body.sourceReceiptId, body.sequence, body.type, body.sessionId, body.chainHead, body.blockCount, body.originalBytes, body.compressionRatio ?? null, body.chainValid ?? null, JSON.stringify(body.failedBlocks ?? null), body.codebookArtifactDigest ?? null, body.runtimeVersion ?? null, body.ts, body.signature, previousHubTag, hubChainTag]);
    await client.query("UPDATE nucleus_field_nodes SET last_receipt_sequence=$2,last_receipt_at=$3,last_chain_head=$4 WHERE node_id=$1", [body.nodeId, body.sequence, body.ts, body.chainHead]);
    await client.query("COMMIT");
    return res.json({ ok: true, receiptId, nodeSignatureVerification: "verified_ed25519", hubChainVerification: "hub_chain_tag_created", hubChainTag });
  } catch (error) {
    await rollback(client);
    return res.status(duplicateError(error) ? 409 : 503).json({ ok: false, error: duplicateError(error) ? "receipt replay rejected" : "DB unavailable; receipt rejected" });
  } finally {
    client.release();
  }
}

/**
 * Accepts either a standard admin session (Clerk-exchanged, legacy, or macOwner)
 * OR an active, DB-verified local Hub platform admin/superAdmin account so
 * offline Mac Hubs without Clerk can enroll/rotate/revoke local Nucleus nodes.
 */
async function requireNucleusAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers["authorization"] as string | undefined;
  const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (token) {
    const platform = verifyPlatformToken(token);
    if (platform) {
      if (!localOperatorTokenRequestAllowed(req, token)) {
        res.status(403).json({ error: "local_operator_loopback_required" });
        return;
      }
      if (platform.macOwner === true) {
        (req as any).verifiedEmail = platform.email;
        (req as any).verifiedIsAdmin = true;
        next();
        return;
      }
      if (platform.localOperator === true || !["admin", "superAdmin"].includes(platform.role)) {
        res.status(403).json({ error: "Admin access required." });
        return;
      }
      try {
        const result = await pool.query(
          "SELECT email, role, is_active FROM platform_users WHERE id = $1 LIMIT 1",
          [platform.userId],
        );
        const row = result.rows[0] as { email?: string; role?: string; is_active?: boolean } | undefined;
        const emailMatch = typeof row?.email === "string"
          && row.email.trim().toLowerCase() === platform.email.trim().toLowerCase();
        if (!row?.is_active || !emailMatch || !["admin", "superAdmin"].includes(String(row.role))) {
          res.status(403).json({ error: "platform_account_changed", message: "Local admin account disabled or changed. Sign in again." });
          return;
        }
        (req as any).verifiedEmail = row.email!.trim().toLowerCase();
        (req as any).verifiedIsAdmin = true;
        next();
        return;
      } catch {
        res.status(503).json({ error: "Could not verify local admin account right now." });
        return;
      }
    }
  }
  requireAuth(req, res, () => requireAdmin(req, res, next));
}

router.post("/nucleus/field/enroll", requireNucleusAdmin, (req, res) => enroll(req, res));
// Explicit operator enrollment of an existing Mac key. No client-supplied owner,
// key generation, rotation, Pi authority, or hardware-attestation claim.
router.post("/nucleus/field/enroll-mine", requireNucleusAdmin, requirePiTelemetryOwner, async (req, res) => {
  const raw = req.body as Row;
  if (!hasOnlyFields(raw, ["version", "nodeId", "nodeLabel", "mode", "credentialId", "publicKeyPem", "fingerprint"])
    || raw.version !== 1 || !SHA256_HEX.test(text(raw.fingerprint))
    || !text(raw.publicKeyPem).startsWith("-----BEGIN PUBLIC KEY-----")
    || text(raw.publicKeyPem).includes("PRIVATE KEY") || text(raw.publicKeyPem).length > 4096) {
    return res.status(400).json({ ok: false, error: "public SDK enrollment request required" });
  }
  const key = parseEd25519PublicKey(raw.publicKeyPem);
  if (!key || key.fingerprint !== raw.fingerprint) {
    return res.status(400).json({ ok: false, error: "public key fingerprint mismatch" });
  }
  const ownerId = text((req as Request & { piTelemetryOwnerId: string }).piTelemetryOwnerId);
  if (!ownerId) return res.status(403).json({ ok: false, error: "verified owner required" });
  req.body = { nodeId: raw.nodeId, nodeLabel: raw.nodeLabel, mode: raw.mode,
    credentialId: raw.credentialId, publicKey: key.pem, platform: "operator-enrolled-mac" };
  return enroll(req, res, ownerId);
});
router.post("/nucleus/field/rotate", requireNucleusAdmin, rotate);
router.post("/nucleus/field/revoke", requireNucleusAdmin, revoke);
router.post("/nucleus/field/heartbeat", heartbeat);
router.post("/nucleus/field/receipt", receipt);
// Installed legacy publishers must reach the SAME signed-event handlers.
// Never redirect POST bodies or add aliases for enrollment/private reads.
router.post("/neurpac/field/heartbeat", heartbeat);
router.post("/neurpac/field/receipt", receipt);

router.get("/nucleus/field/telemetry-mine", requirePiTelemetryOwner, async (req, res) => {
  return sendTelemetrySummary(res, (req as Request & { piTelemetryOwnerId: string }).piTelemetryOwnerId);
});

router.use("/nucleus/field", requireAuth, requireAdmin);
router.get("/nucleus/field/nodes", requireSuperAdmin, async (_req, res) => {
  try {
    await bootstrap();
    const result = await pool.query("SELECT node_id AS \"nodeId\",node_label AS \"nodeLabel\",mode,current_credential_id AS \"credentialId\",active,registered_at AS \"registeredAt\",last_heartbeat_sequence AS \"lastHeartbeatSequence\",last_receipt_sequence AS \"lastReceiptSequence\" FROM nucleus_field_nodes");
    return res.json({ ok: true, count: result.rowCount, nodes: result.rows });
  } catch {
    return dbUnavailable(res, "read");
  }
});
router.get("/nucleus/field/nodes/:nodeId", requireSuperAdmin, async (req, res) => {
  try {
    await bootstrap();
    const result = await pool.query("SELECT * FROM nucleus_field_nodes WHERE node_id=$1", [req.params.nodeId]);
    return result.rowCount ? res.json({ ok: true, node: result.rows[0] }) : res.status(404).json({ ok: false, error: "node not found" });
  } catch { return dbUnavailable(res, "read"); }
});
router.get("/nucleus/field/chain", requireSuperAdmin, async (req, res) => {
  try {
    await bootstrap();
    const result = await pool.query("SELECT * FROM nucleus_field_receipts WHERE ($1::text IS NULL OR node_id=$1) ORDER BY created_at DESC LIMIT 200", [req.query.nodeId ?? null]);
    return res.json({ ok: true, returned: result.rowCount, chain: result.rows });
  } catch { return dbUnavailable(res, "read"); }
});
router.get("/nucleus/field/topology", requireSuperAdmin, async (_req, res) => {
  try {
    await bootstrap();
    const result = await pool.query("SELECT node_id AS \"nodeId\",node_label AS \"nodeLabel\",mode,active FROM nucleus_field_nodes");
    return res.json({ ok: true, nodes: result.rows });
  } catch { return dbUnavailable(res, "read"); }
});
// Global telemetry has no owner binding: restrict it to super-admin operators.
router.get("/nucleus/field/owner-candidates", requireSuperAdmin, async (_req, res) => {
  try {
    res.setHeader("Cache-Control", "private, no-store");
    await bootstrap();
    const result = await pool.query(
      `SELECT k.key_id AS "piKeyId",k.owner_id AS "ownerId",
        latest.received_at AS "latestVerifiedAt"
       FROM pi_telemetry_node_keys k
       JOIN LATERAL (
         SELECT p.received_at
         FROM pi_telemetry_packets p
         WHERE p.key_id=k.key_id AND p.node_id=k.node_id AND p.owner_id=k.owner_id
           AND p.accepted=TRUE AND p.crypto_status='verified'
         ORDER BY p.received_at DESC LIMIT 1
       ) latest ON true
       WHERE k.status='active' AND k.algorithm='Ed25519' AND k.owner_id IS NOT NULL
       ORDER BY latest.received_at DESC,k.key_id
       LIMIT 100`,
    );
    return res.json({ ok: true, returned: result.rows.length, candidates: result.rows });
  } catch {
    return dbUnavailable(res, "candidate read");
  }
});

router.put("/nucleus/field/nodes/:nodeId/owner", requireSuperAdmin, async (req, res) => {
  const body = req.body as Row;
  if (!hasOnlyFields(body, ["piKeyId"]) || !PI_KEY_ID.test(text(body.piKeyId))) {
    return res.status(400).json({ ok: false, error: "invalid owner binding schema" });
  }
  let client: DbClient | undefined;
  try {
    await bootstrap();
    client = await pool.connect() as DbClient;
    await client.query("BEGIN");
    // Match the ingestion lock so a receipt cannot slip in between the
    // historical-receipt check and the explicit ownership claim.
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [req.params.nodeId]);
    const keyResult = await client.query(
      `SELECT k.key_id AS "piKeyId",k.owner_id AS "ownerId"
       FROM pi_telemetry_node_keys k
       WHERE k.key_id=$1 AND k.status='active' AND k.algorithm='Ed25519'
         AND k.owner_id IS NOT NULL
         AND EXISTS (
           SELECT 1 FROM pi_telemetry_packets p
           WHERE p.key_id=k.key_id AND p.node_id=k.node_id AND p.owner_id=k.owner_id
             AND p.accepted=TRUE AND p.crypto_status='verified'
         )
       FOR SHARE OF k`,
      [body.piKeyId],
    );
    const candidate = keyResult.rows[0];
    if (!candidate) {
      await rollback(client);
      return res.status(404).json({ ok: false, error: "verified active Pi key with owner not found" });
    }
    const nodeResult = await client.query(
      "SELECT node_id,owner_id FROM nucleus_field_nodes WHERE node_id=$1 FOR UPDATE",
      [req.params.nodeId],
    );
    const node = nodeResult.rows[0];
    if (!node) {
      await rollback(client);
      return res.status(404).json({ ok: false, error: "field node not found" });
    }
    const ownerId = text(candidate.ownerId);
    if (node.owner_id != null) {
      if (node.owner_id === ownerId) {
        await client.query("COMMIT");
        return res.json({ ok: true, nodeId: text(node.node_id), piKeyId: text(candidate.piKeyId), ownerId, idempotent: true });
      }
      await rollback(client);
      return res.status(409).json({ ok: false, error: "field node is already assigned to another owner" });
    }
    const claimed = await client.query(
      `UPDATE nucleus_field_nodes n SET owner_id=$2
       WHERE n.node_id=$1 AND n.owner_id IS NULL
         AND n.last_heartbeat_at IS NULL AND n.last_receipt_at IS NULL
         AND n.last_heartbeat_sequence=0 AND n.last_receipt_sequence=0
         AND n.uptime_ms=0 AND n.sessions_total=0 AND n.blocks_total=0
         AND n.last_chain_head IS NULL AND n.last_heartbeat_signature IS NULL
         AND n.last_heartbeat_event_digest IS NULL
         AND NOT EXISTS (SELECT 1 FROM nucleus_field_receipts r WHERE r.node_id=n.node_id)
       RETURNING node_id`,
      [req.params.nodeId, ownerId],
    );
    if (!claimed.rowCount) {
      await rollback(client);
      return res.status(409).json({ ok: false, error: "unassigned node has historical telemetry or was concurrently claimed" });
    }
    await client.query("COMMIT");
    return res.json({ ok: true, nodeId: text(claimed.rows[0]?.node_id), piKeyId: text(candidate.piKeyId), ownerId, idempotent: false });
  } catch {
    if (client) await rollback(client);
    return dbUnavailable(res, "owner binding");
  } finally {
    client?.release();
  }
});

router.get("/nucleus/field/telemetry-summary", requireSuperAdmin, async (_req, res) => {
  return sendTelemetrySummary(res, null, "global_operator_only");
});

async function sendTelemetrySummary(
  res: Response,
  ownerId: string | null,
  scope = "owner",
): Promise<Response> {
  try {
    res.setHeader("Cache-Control", "private, no-store");
    await bootstrap();
    const capturedAt = new Date();
    const countResult = await pool.query(
      `SELECT COUNT(*) AS "totalNodes" FROM nucleus_field_nodes
       WHERE ($1::text IS NULL OR owner_id=$1)`,
      [ownerId],
    );
    const totalNodes = numericValue(countResult.rows[0]?.totalNodes);
    const result = await pool.query(
      `SELECT n.node_id AS "nodeId",n.node_label AS "nodeLabel",n.mode,n.active,
        n.last_heartbeat_at AS "lastHeartbeatAt",n.last_receipt_at AS "lastReceiptAt",
        n.uptime_ms AS "uptimeMs",n.sessions_total AS "sessionsTotal",
        n.blocks_total AS "blocksTotal",n.last_heartbeat_sequence AS "lastHeartbeatSequence",
        r.receipt_id AS "receiptId",r.type,r.sequence,r.event_ts AS "eventTs",
        r.original_bytes AS "originalBytes",r.compression_ratio AS "compressionRatio",
        r.chain_head AS "chainHead",r.hub_chain_tag AS "hubChainTag",
        r.chain_valid AS "chainValid",r.failed_blocks AS "failedBlocks"
       FROM nucleus_field_nodes n
       LEFT JOIN LATERAL (
         SELECT receipt_id,type,sequence,event_ts,original_bytes,compression_ratio,
           chain_head,hub_chain_tag,chain_valid,failed_blocks
         FROM nucleus_field_receipts WHERE node_id=n.node_id
         ORDER BY sequence DESC LIMIT 1
       ) r ON true
       WHERE ($1::text IS NULL OR n.owner_id=$1)
       ORDER BY n.node_id LIMIT 100`,
      [ownerId],
    );
    const nodes = await Promise.all(result.rows.map(async (row) => {
      const lastHeartbeatAt = telemetryTimestamp(row.lastHeartbeatAt);
      const heartbeatTime = lastHeartbeatAt === null ? NaN : Date.parse(lastHeartbeatAt);
      const heartbeatAgeMs = capturedAt.getTime() - heartbeatTime;
      const receiptId = text(row.receiptId);
      let latestReceipt: TelemetryReceipt | null = null;
      if (receiptId) {
        const verification = await verifyNucleusFieldReceipt(receiptId);
        latestReceipt = {
          receiptId,
          type: text(row.type),
          sequence: numericValue(row.sequence),
          eventTs: telemetryTimestamp(row.eventTs) ?? "",
          originalBytes: numericValue(row.originalBytes),
          // This is the receipt's own input/output factor, not an aggregate.
          compressionRatio: typeof row.compressionRatio === "number" && Number.isFinite(row.compressionRatio)
            ? row.compressionRatio : null,
          chainHead: text(row.chainHead),
          hubChainTag: text(row.hubChainTag),
          verification: verification.status,
          chainValid: typeof row.chainValid === "boolean" ? row.chainValid : null,
          failedBlocksCount: countFailedBlocks(row.failedBlocks),
        };
      }
      return {
        nodeId: text(row.nodeId),
        nodeLabel: text(row.nodeLabel),
        mode: text(row.mode),
        active: row.active === true,
        lastHeartbeatAt,
        lastReceiptAt: telemetryTimestamp(row.lastReceiptAt),
        heartbeatCounters: lastHeartbeatAt === null ? null : {
          uptimeMs: row.uptimeMs == null ? null : numericValue(row.uptimeMs),
          sessionsTotal: row.sessionsTotal == null ? null : numericValue(row.sessionsTotal),
          blocksTotal: row.blocksTotal == null ? null : numericValue(row.blocksTotal),
          sequence: row.lastHeartbeatSequence == null ? null : numericValue(row.lastHeartbeatSequence),
        },
        heartbeatStatus: row.active === true && heartbeatAgeMs >= 0 && heartbeatAgeMs <= 150_000
          ? "recent" as const : lastHeartbeatAt === null ? "never" as const : "stale" as const,
        latestReceipt,
      };
    }));
    return res.json({
      ok: true,
      scope,
      capturedAt: capturedAt.toISOString(),
      freshnessSeconds: 150,
      returned: nodes.length,
      totalNodes,
      truncated: totalNodes > nodes.length,
      nodes,
    });
  } catch {
    return dbUnavailable(res, "read");
  }
}

export default router;

function telemetryTimestamp(value: unknown): string | null {
  const date = value instanceof Date ? value : typeof value === "string" ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

function numericValue(value: unknown): number {
  const number = typeof value === "number" ? value : Number(value);
  if (!Number.isSafeInteger(number) || number < 0) throw new Error("invalid stored telemetry number");
  return number;
}

function countFailedBlocks(value: unknown): number | null {
  let blocks = value;
  if (typeof blocks === "string") {
    try { blocks = JSON.parse(blocks); } catch { return null; }
  }
  return blocks == null ? null : Array.isArray(blocks) ? blocks.length : null;
}
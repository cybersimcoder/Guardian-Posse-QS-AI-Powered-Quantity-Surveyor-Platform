import crypto from "node:crypto";
import { Router, type NextFunction, type Request, type Response } from "express";
import { getCloudSession as getAuth } from "../lib/cloudSession.js";
import { pool } from "@workspace/db";
import { requirePiGlobalOperatorAdmin } from "../middleware/piOperatorAdmin.js";
import {
  verifyPlatformToken,
  verifyToken,
} from "../middleware/security.js";
import {
  getPi2Capture,
  listPi2Captures,
  savePi2Capture,
  type Pi2Capture,
} from "../services/pi2CaptureStore.js";
import {
  queuePi2EvidenceZapierNotice,
  type Pi2ZapierNoticeResult,
} from "../services/pi2ZapierNotice.js";
import { ensurePentestCampaignTables, getCampaign } from "../services/pentestCampaignGovernance.js";
import { bindPi2ActiveCampaign, listPi2ActiveCampaignBindings } from "../services/pi2ActiveCampaignBinding.js";
import {
  listAndVerifyPiLifecycle,
  PI_LIFECYCLE_VERIFICATION_LIMIT,
} from "../services/pentestPiLifecycle.js";

export const pi2EvidenceRouter = Router();

const DOMAIN = "GP-PI2-EVIDENCE-v1\0";
const MAX_ISSUED_AGE_MS = 24 * 60 * 60 * 1000;
const MAX_FUTURE_SKEW_MS = 5 * 60 * 1000;
const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
const PCAP_FILENAME = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,179}\.(?:pcap|pcapng)$/i;
const HEX_256 = /^[a-f0-9]{64}$/;
const OPAQUE_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{1,127}$/;

type EvidenceKind = "pcap" | "finding";
export interface Pi2EvidenceReceipt {
  version: 1;
  algorithm: "Ed25519";
  nodeId: string;
  keyId: string;
  campaignId: string;
  type: EvidenceKind;
  filename: string | null;
  sha256: string;
  sizeBytes: number;
  issuedAt: string;
  nonce: string;
  metadata: Record<string, unknown> | null;
  signature: string;
}

interface VerifiedReceipt {
  ownerId: string;
  publicNodeId: string;
  publicKeyId: string;
  campaignId: string;
  receipt: Pi2EvidenceReceipt;
  receiptHash: string;
  canonical: string;
}

interface EvidenceRow {
  evidence_id: string;
  owner_id: string;
  node_id: string;
  campaign_id: string;
  evidence_type: EvidenceKind;
  filename: string | null;
  sha256: string;
  size_bytes: number | string;
  receipt_hash: string;
  nonce: string;
  capture_id: string | null;
  metadata: Record<string, unknown> | string | null;
  issued_at: Date | string;
  created_at: Date | string;
}

function canonicalize(value: unknown): string {
  if (value === null) return "null";
  if (typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("non_finite_number");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(",")}]`;
  if (typeof value !== "object" || Object.getPrototypeOf(value) !== Object.prototype) {
    throw new Error("unsupported_evidence_value");
  }
  return `{${Object.keys(value as Record<string, unknown>).sort().map(key =>
    `${JSON.stringify(key)}:${canonicalize((value as Record<string, unknown>)[key])}`,
  ).join(",")}}`;
}

export function pi2EvidenceSigningPayload(receipt: Omit<Pi2EvidenceReceipt, "signature">): string {
  return canonicalize({
    algorithm: receipt.algorithm,
    campaignId: receipt.campaignId,
    filename: receipt.filename,
    issuedAt: receipt.issuedAt,
    keyId: receipt.keyId,
    metadata: receipt.metadata,
    nodeId: receipt.nodeId,
    nonce: receipt.nonce,
    sha256: receipt.sha256,
    sizeBytes: receipt.sizeBytes,
    type: receipt.type,
    version: receipt.version,
  });
}

export function verifyPi2EvidenceSignature(
  receipt: Pi2EvidenceReceipt,
  publicKeyPem: string,
): { ok: true; receiptHash: string; canonical: string } | { ok: false } {
  try {
    const { signature, ...fields } = receipt;
    const canonical = pi2EvidenceSigningPayload(fields);
    const signatureBytes = Buffer.from(signature, "base64");
    if (!signatureBytes.length || !crypto.verify(
      null,
      Buffer.from(DOMAIN + canonical, "utf8"),
      crypto.createPublicKey(publicKeyPem),
      signatureBytes,
    )) return { ok: false };
    const receiptHash = crypto.createHash("sha256").update(DOMAIN).update(canonical).digest("hex");
    return { ok: true, receiptHash, canonical };
  } catch {
    return { ok: false };
  }
}

export function validPi2FindingMetadata(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const meta = value as Record<string, unknown>;
  const allowed = new Set(["kind", "severity", "summary", "details", "observedAt", "evidenceSha256"]);
  if (Object.keys(meta).some(key => !allowed.has(key))) return false;
  return meta.kind === "operator-observation" &&
    ["info", "low", "medium", "high", "critical"].includes(String(meta.severity)) &&
    typeof meta.summary === "string" && meta.summary.trim().length > 0 && meta.summary.length <= 180 &&
    typeof meta.details === "string" && meta.details.trim().length > 0 && meta.details.length <= 4000 &&
    typeof meta.observedAt === "string" && Number.isFinite(Date.parse(meta.observedAt)) &&
    (meta.evidenceSha256 === null ||
      (typeof meta.evidenceSha256 === "string" && HEX_256.test(meta.evidenceSha256)));
}

/** Per-owner Catch Hook setting: PI2_EVIDENCE_ZAPIER_HOOK_<first 32 SHA-256 hex of owner ID, uppercase>. */
export function pi2EvidenceZapierEnvKey(ownerId: string): string {
  const ownerDigest = crypto.createHash("sha256").update(ownerId).digest("hex").slice(0, 32).toUpperCase();
  return `PI2_EVIDENCE_ZAPIER_HOOK_${ownerDigest}`;
}

function readReceipt(raw: unknown): Pi2EvidenceReceipt | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const body = raw as Record<string, unknown>;
  const expected = [
    "version", "algorithm", "nodeId", "keyId", "campaignId", "type",
    "filename", "sha256", "sizeBytes", "issuedAt", "nonce", "metadata", "signature",
  ];
  if (Object.keys(body).length !== expected.length || expected.some(key => !(key in body))) return null;
  if (body.version !== 1 || body.algorithm !== "Ed25519" ||
      typeof body.nodeId !== "string" || !/^[A-Za-z0-9._:-]{2,128}$/.test(body.nodeId) ||
      typeof body.keyId !== "string" || !/^[A-Za-z0-9._:-]{4,136}$/.test(body.keyId) ||
      typeof body.campaignId !== "string" || !OPAQUE_ID.test(body.campaignId) ||
      (body.type !== "pcap" && body.type !== "finding") ||
      (body.filename !== null && (typeof body.filename !== "string" ||
        !PCAP_FILENAME.test(body.filename) || body.filename.includes(".."))) ||
      typeof body.sha256 !== "string" || !HEX_256.test(body.sha256) ||
      typeof body.sizeBytes !== "number" || !Number.isSafeInteger(body.sizeBytes) ||
      body.sizeBytes < 0 || body.sizeBytes > MAX_UPLOAD_BYTES ||
      typeof body.issuedAt !== "string" || !Number.isFinite(Date.parse(body.issuedAt)) ||
      typeof body.nonce !== "string" || !/^[A-Fa-f0-9-]{16,80}$/.test(body.nonce) ||
      typeof body.signature !== "string" || body.signature.length > 2048 ||
      (body.metadata !== null && (typeof body.metadata !== "object" || Array.isArray(body.metadata)))) {
    return null;
  }
  const receipt = body as unknown as Pi2EvidenceReceipt;
  if (receipt.type === "pcap" &&
      (receipt.filename === null || receipt.sizeBytes <= 0 || receipt.metadata !== null)) return null;
  if (receipt.type === "finding" &&
      (receipt.filename !== null ||
       !validPi2FindingMetadata(receipt.metadata))) return null;
  if (receipt.type === "finding" &&
      receipt.sizeBytes !== Buffer.byteLength(canonicalize(receipt.metadata))) return null;
  return receipt;
}

function resolveOwner(req: Request): string | null {
  const token = req.header("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() ?? null;
  const platform = token ? verifyPlatformToken(token) : null;
  const deploymentId = process.env.PI_TELEMETRY_SCOPE_MODE === "single-tenant"
    ? process.env.PI_TELEMETRY_DEPLOYMENT_ID?.trim()
    : undefined;
  if (platform) {
    return deploymentId && /^[A-Za-z0-9._:-]{2,128}$/.test(deploymentId)
      ? `deployment:${deploymentId}`
      : `platform:${platform.userId}`;
  }
  try {
    const clerkId = getAuth(req).userId;
    if (clerkId) return `clerk:${clerkId}`;
  } catch { /* Clerk middleware may be absent on a local, single-tenant Hub. */ }
  if (token && verifyToken(token) && deploymentId && /^[A-Za-z0-9._:-]{2,128}$/.test(deploymentId)) {
    return `deployment:${deploymentId}`;
  }
  return null;
}

function resolveAdminActor(req: Request): string {
  const token = req.header("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() ?? null;
  const platform = token ? verifyPlatformToken(token) : null;
  if (platform) return `platform:${platform.userId}`;
  try {
    const clerkId = getAuth(req).userId;
    if (clerkId) return `clerk:${clerkId}`;
  } catch { /* offline Hub admin can use a legacy token */ }
  const legacy = token ? verifyToken(token) : null;
  if (legacy?.isAdmin) {
    const digest = crypto.createHash("sha256").update(legacy.email.toLowerCase()).digest("hex").slice(0, 32);
    return `legacy-admin:${digest}`;
  }
  return "superadmin:verified";
}

function requireEvidenceOwner(req: Request, res: Response, next: NextFunction): void {
  const ownerId = resolveOwner(req);
  if (!ownerId) {
    res.status(401).json({ error: "pi2_evidence_owner_session_required" });
    return;
  }
  (req as Request & { pi2EvidenceOwnerId?: string }).pi2EvidenceOwnerId = ownerId;
  next();
}

let evidenceTableReady: Promise<void> | undefined;
async function ensureEvidenceTables(): Promise<void> {
  if (!evidenceTableReady) {
    evidenceTableReady = pool.query(`
      CREATE TABLE IF NOT EXISTS pi2_campaign_owner_bindings (
        campaign_id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        bound_by TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS pi2_signed_evidence_receipts (
        evidence_id UUID PRIMARY KEY,
        owner_id TEXT NOT NULL,
        node_id TEXT NOT NULL,
        campaign_id TEXT NOT NULL,
        evidence_type TEXT NOT NULL CHECK (evidence_type IN ('pcap','finding')),
        filename TEXT,
        sha256 CHAR(64) NOT NULL,
        size_bytes BIGINT NOT NULL CHECK (size_bytes >= 0),
        receipt_hash CHAR(64) NOT NULL,
        nonce TEXT NOT NULL,
        capture_id UUID,
        metadata JSONB,
        issued_at TIMESTAMPTZ NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT pi2_evidence_owner_node_nonce UNIQUE (owner_id,node_id,nonce),
        CONSTRAINT pi2_evidence_owner_receipt UNIQUE (receipt_hash)
      );
      CREATE INDEX IF NOT EXISTS idx_pi2_evidence_owner_created
        ON pi2_signed_evidence_receipts (owner_id, created_at DESC);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_pi2_evidence_owner_node_nonce
        ON pi2_signed_evidence_receipts (owner_id,node_id,nonce);
      CREATE UNIQUE INDEX IF NOT EXISTS idx_pi2_evidence_receipt_hash
        ON pi2_signed_evidence_receipts (receipt_hash);
    `).then(() => undefined).catch(error => {
      evidenceTableReady = undefined;
      throw error;
    });
  }
  await evidenceTableReady;
}

async function verifyReceipt(req: Request, receipt: Pi2EvidenceReceipt): Promise<VerifiedReceipt> {
  await ensureEvidenceTables();
  await ensurePentestCampaignTables();
  const result = await pool.query<{
    key_id: string; node_id: string; public_node_id: string | null; public_key_id: string | null;
    owner_id: string | null; public_key_pem: string; algorithm: string; status: string;
  }>(
    `SELECT key_id,node_id,public_node_id,public_key_id,owner_id,public_key_pem,algorithm,status
     FROM pi_telemetry_node_keys
     WHERE status='active' AND algorithm='Ed25519' AND owner_id IS NOT NULL
       AND ((public_node_id=$1 AND public_key_id=$2)
         OR (public_node_id IS NULL AND public_key_id IS NULL AND node_id=$1 AND key_id=$2))`,
    [receipt.nodeId, receipt.keyId],
  );
  const matches = result.rows.filter(key =>
    (key.public_node_id ?? key.node_id) === receipt.nodeId &&
    (key.public_key_id ?? key.key_id) === receipt.keyId &&
    verifyPi2EvidenceSignature(receipt, key.public_key_pem).ok,
  );
  if (result.rows.length !== 1 || matches.length !== 1 || !matches[0]?.owner_id) {
    throw Object.assign(new Error("pi2_registered_owner_key_required"), { status: 403 });
  }
  const key = matches[0];
  const verification = verifyPi2EvidenceSignature(receipt, key.public_key_pem);
  if (!verification.ok) throw Object.assign(new Error("invalid_pi2_evidence_signature"), { status: 422 });
  const issuedMs = Date.parse(receipt.issuedAt);
  const nowMs = Date.now();
  if (issuedMs < nowMs - MAX_ISSUED_AGE_MS || issuedMs > nowMs + MAX_FUTURE_SKEW_MS) {
    throw Object.assign(new Error("pi2_evidence_timestamp_out_of_policy"), { status: 422 });
  }
  const binding = await pool.query<{ owner_id: string }>(
    "SELECT owner_id FROM pi2_campaign_owner_bindings WHERE campaign_id=$1",
    [receipt.campaignId],
  );
  const campaign = await getCampaign(receipt.campaignId);
  if (!campaign || !campaign.authorization_confirmed || !campaign.operator_approved ||
      campaign.status !== "approved" || campaign.mode !== "passive") {
    throw Object.assign(new Error("approved_owner_bound_passive_campaign_required"), { status: 403 });
  }
  if (binding.rows[0]?.owner_id !== key.owner_id) {
    throw Object.assign(new Error("campaign_owner_binding_mismatch"), { status: 403 });
  }
  if ((campaign.window_start && Date.parse(campaign.window_start) > nowMs) ||
      (campaign.window_end && Date.parse(campaign.window_end) < nowMs)) {
    throw Object.assign(new Error("passive_campaign_window_not_current"), { status: 403 });
  }
  return {
    ownerId: key.owner_id,
    publicNodeId: receipt.nodeId,
    publicKeyId: receipt.keyId,
    campaignId: receipt.campaignId,
    receipt,
    receiptHash: verification.receiptHash,
    canonical: verification.canonical,
  };
}

function recordFromRow(row: EvidenceRow, capture?: Pi2Capture) {
  if (row.evidence_type === "pcap" && !capture) {
    throw new Error("accepted_pcaps_require_verified_storage_metadata");
  }
  let metadata: Record<string, unknown> | null = null;
  try {
    metadata = typeof row.metadata === "string"
      ? JSON.parse(row.metadata) as Record<string, unknown>
      : row.metadata;
  } catch { /* omit corrupt metadata from the read response */ }
  return {
    id: row.capture_id ?? row.evidence_id,
    type: row.evidence_type,
    nodeId: row.node_id,
    campaignId: row.campaign_id,
    filename: row.filename,
    sha256: row.sha256.trim(),
    sizeBytes: Number(row.size_bytes),
    receiptHash: row.receipt_hash.trim(),
    metadata,
    issuedAt: new Date(row.issued_at).toISOString(),
    acceptedAt: new Date(row.created_at).toISOString(),
    origin: "pi2-key-signed-handoff",
    authorization: "passive-campaign",
    physicalCaptureOriginVerified: false,
    analysis: "not_performed",
    ...(row.evidence_type === "pcap" ? { storageMode: capture!.storageMode } : {}),
  };
}

async function readStoredCapture(ownerId: string, row: EvidenceRow): Promise<Pi2Capture | undefined> {
  if (row.evidence_type !== "pcap" || !row.capture_id) return undefined;
  const stored = await getPi2Capture(ownerId, row.capture_id);
  if (!stored ||
      stored.capture.sha256 !== row.sha256.trim() ||
      stored.capture.sizeBytes !== Number(row.size_bytes)) {
    throw new Error("accepted_pi2_capture_storage_unavailable");
  }
  return stored.capture;
}

async function ensureStoredCapture(
  verified: VerifiedReceipt,
  row: EvidenceRow,
  bytes: Buffer | null,
): Promise<Pi2Capture> {
  const existing = await readStoredCapture(verified.ownerId, row);
  if (existing) return existing;
  if (!bytes) throw new Error("pcap_body_required");
  const stored = await savePi2Capture({
    ownerId: verified.ownerId,
    nodeId: verified.publicNodeId,
    campaignId: verified.campaignId,
    filename: verified.receipt.filename!,
    bytes,
    sha256: verified.receipt.sha256,
    receiptHash: verified.receiptHash,
  });
  const attached = await pool.query<EvidenceRow>(
    `UPDATE pi2_signed_evidence_receipts
     SET capture_id=$2
     WHERE evidence_id=$1 AND owner_id=$3 AND receipt_hash=$4
       AND evidence_type='pcap' AND capture_id IS NULL
     RETURNING evidence_id,owner_id,node_id,campaign_id,evidence_type,filename,sha256,size_bytes,
       receipt_hash,nonce,capture_id,metadata,issued_at,created_at`,
    [row.evidence_id, stored.id, verified.ownerId, verified.receiptHash],
  );
  let attachedRow = attached.rows[0];
  if (!attachedRow) {
    const concurrent = await pool.query<EvidenceRow>(
      `SELECT evidence_id,owner_id,node_id,campaign_id,evidence_type,filename,sha256,size_bytes,
         receipt_hash,nonce,capture_id,metadata,issued_at,created_at
       FROM pi2_signed_evidence_receipts WHERE evidence_id=$1 AND owner_id=$2`,
      [row.evidence_id, verified.ownerId],
    );
    attachedRow = concurrent.rows[0];
  }
  if (!attachedRow || attachedRow.receipt_hash.trim() !== verified.receiptHash ||
      attachedRow.capture_id !== stored.id) {
    throw Object.assign(new Error("pi2_capture_storage_link_conflict"), { status: 409 });
  }
  const verifiedStored = await readStoredCapture(verified.ownerId, attachedRow);
  if (!verifiedStored) throw new Error("accepted_pi2_capture_storage_unavailable");
  return verifiedStored;
}

async function acceptEvidence(
  verified: VerifiedReceipt,
  bytes: Buffer | null,
): Promise<{ row: EvidenceRow; duplicate: boolean; capture?: Pi2Capture }> {
  const prior = await pool.query<EvidenceRow>(
    `SELECT evidence_id,owner_id,node_id,campaign_id,evidence_type,filename,sha256,size_bytes,
       receipt_hash,nonce,capture_id,metadata,issued_at,created_at
     FROM pi2_signed_evidence_receipts
     WHERE owner_id=$1 AND node_id=$2 AND nonce=$3`,
    [verified.ownerId, verified.publicNodeId, verified.receipt.nonce],
  );
  if (prior.rows[0]) {
    const old = prior.rows[0];
    if (old.receipt_hash.trim() !== verified.receiptHash ||
        old.sha256.trim() !== verified.receipt.sha256 ||
        Number(old.size_bytes) !== verified.receipt.sizeBytes ||
        old.evidence_type !== verified.receipt.type ||
        old.campaign_id !== verified.campaignId) {
      throw Object.assign(new Error("pi2_evidence_nonce_replay_conflict"), { status: 409 });
    }
    const capture = verified.receipt.type === "pcap"
      ? await ensureStoredCapture(verified, old, bytes)
      : undefined;
    return { row: old, duplicate: true, ...(capture ? { capture } : {}) };
  }
  const priorReceipt = await pool.query<{ owner_id: string }>(
    "SELECT owner_id FROM pi2_signed_evidence_receipts WHERE receipt_hash=$1 LIMIT 1",
    [verified.receiptHash],
  );
  if (priorReceipt.rows[0]) {
    throw Object.assign(new Error("pi2_evidence_receipt_already_accepted"), { status: 409 });
  }
  const evidenceId = crypto.randomUUID();
  let inserted;
  try {
    inserted = await pool.query<EvidenceRow>(
      `INSERT INTO pi2_signed_evidence_receipts
       (evidence_id,owner_id,node_id,campaign_id,evidence_type,filename,sha256,size_bytes,
        receipt_hash,nonce,capture_id,metadata,issued_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13)
     ON CONFLICT (owner_id,node_id,nonce) DO NOTHING
     RETURNING evidence_id,owner_id,node_id,campaign_id,evidence_type,filename,sha256,size_bytes,
       receipt_hash,nonce,capture_id,metadata,issued_at,created_at`,
    [
      evidenceId, verified.ownerId, verified.publicNodeId, verified.campaignId,
      verified.receipt.type, verified.receipt.filename, verified.receipt.sha256,
      verified.receipt.sizeBytes, verified.receiptHash, verified.receipt.nonce,
       null, verified.receipt.metadata === null ? null : JSON.stringify(verified.receipt.metadata),
      verified.receipt.issuedAt,
      ],
    );
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      throw Object.assign(new Error("pi2_evidence_receipt_or_nonce_already_used"), { status: 409 });
    }
    throw error;
  }
  let row = inserted.rows[0];
  let duplicate = false;
  if (!row) {
    const raced = await pool.query<EvidenceRow>(
      `SELECT evidence_id,owner_id,node_id,campaign_id,evidence_type,filename,sha256,size_bytes,
         receipt_hash,nonce,capture_id,metadata,issued_at,created_at
       FROM pi2_signed_evidence_receipts
       WHERE owner_id=$1 AND node_id=$2 AND nonce=$3`,
      [verified.ownerId, verified.publicNodeId, verified.receipt.nonce],
    );
    row = raced.rows[0];
    if (!row || row.receipt_hash.trim() !== verified.receiptHash ||
        row.sha256.trim() !== verified.receipt.sha256 ||
        Number(row.size_bytes) !== verified.receipt.sizeBytes ||
        row.evidence_type !== verified.receipt.type ||
        row.campaign_id !== verified.campaignId) {
      throw Object.assign(new Error("pi2_evidence_nonce_replay_conflict"), { status: 409 });
    }
    duplicate = true;
  }
  const capture = verified.receipt.type === "pcap"
    ? await ensureStoredCapture(verified, row, bytes)
    : undefined;
  return { row, duplicate, ...(capture ? { capture } : {}) };
}

function reportError(req: Request, res: Response, error: unknown): void {
  const status = (error as { status?: number }).status;
  if (status && status >= 400 && status < 500) {
    res.status(status).json({ error: (error as Error).message });
    return;
  }
  (req as Request & { log?: { error: (data: object, message: string) => void } })
    .log?.error({ err: error }, "Pi2 evidence request failed");
  res.status(500).json({ error: "pi2_evidence_operation_failed" });
}

async function persistAndNotify(verified: VerifiedReceipt, bytes: Buffer | null, res: Response): Promise<void> {
  const accepted = await acceptEvidence(verified, bytes);
  let notice: Pi2ZapierNoticeResult = { status: "skipped", reason: "destination_not_configured" };
  if (!accepted.duplicate) {
    // This app deliberately does not share one Zapier hook across customers.
    // Add a per-owner, user-controlled destination before enabling delivery.
    try {
      notice = await queuePi2EvidenceZapierNotice({
        // A tenant destination is configured only in server-side environment
        // settings keyed by a one-way owner hash; it is never accepted from or
        // returned to an HTTP client.
        userOwnedWebhookUrl: process.env[pi2EvidenceZapierEnvKey(verified.ownerId)] ?? null,
        ownerOpaqueId: crypto.createHash("sha256").update(verified.ownerId).digest("hex").slice(0, 32),
        campaignOpaqueId: crypto.createHash("sha256").update(verified.campaignId).digest("hex").slice(0, 32),
        artifactId: accepted.row.capture_id ?? accepted.row.evidence_id,
        sha256: verified.receipt.sha256,
        receiptHash: verified.receiptHash,
        timestamp: new Date(accepted.row.created_at).toISOString(),
      });
    } catch {
      // The artifact is already durable; optional notification failure cannot
      // turn an accepted evidence receipt into a false negative.
      notice = { status: "failed", reason: "network_error" };
    }
  }
  res.status(accepted.duplicate ? 200 : 201).json({
    ok: true,
    duplicate: accepted.duplicate,
    evidence: recordFromRow(accepted.row, accepted.capture),
    zapierNotice: notice,
  });
}

pi2EvidenceRouter.post("/telemetry/pi2/evidence/upload", async (req, res) => {
  const bytes = Buffer.isBuffer(req.body) ? req.body as Buffer : Buffer.alloc(0);
  if (!bytes.length || bytes.length > MAX_UPLOAD_BYTES) {
    res.status(bytes.length ? 413 : 400).json({ error: "nonempty_pcap_under_100_mib_required" });
    return;
  }
  const declaredReceipt = req.header("x-gp-pi2-evidence");
  let parsed: unknown;
  try {
    if (!declaredReceipt || declaredReceipt.length > 12_000) throw new Error("missing_or_oversized_receipt");
    parsed = JSON.parse(Buffer.from(declaredReceipt, "base64url").toString("utf8"));
  } catch {
    res.status(400).json({ error: "valid_x_gp_pi2_evidence_header_required" });
    return;
  }
  const receipt = readReceipt(parsed);
  if (!receipt || receipt.type !== "pcap") {
    res.status(400).json({ error: "invalid_pcap_evidence_receipt" });
    return;
  }
  const actualHash = crypto.createHash("sha256").update(bytes).digest("hex");
  if (receipt.sha256 !== actualHash || receipt.sizeBytes !== bytes.length) {
    res.status(422).json({ error: "signed_pcap_size_or_sha256_mismatch" });
    return;
  }
  try {
    const verified = await verifyReceipt(req, receipt);
    await persistAndNotify(verified, bytes, res);
  } catch (error) { reportError(req, res, error); }
});

pi2EvidenceRouter.post("/telemetry/pi2/evidence/finding", async (req, res) => {
  const receipt = readReceipt(req.body);
  if (!receipt || receipt.type !== "finding") {
    res.status(400).json({ error: "invalid_signed_finding_receipt" });
    return;
  }
  const canonicalFinding = canonicalize(receipt.metadata);
  const findingBytes = Buffer.from(canonicalFinding, "utf8");
  const digest = crypto.createHash("sha256").update(findingBytes).digest("hex");
  if (receipt.sha256 !== digest) {
    res.status(422).json({ error: "signed_finding_digest_mismatch" });
    return;
  }
  try {
    const verified = await verifyReceipt(req, receipt);
    await persistAndNotify(verified, null, res);
  } catch (error) { reportError(req, res, error); }
});

/**
 * Owner-scoped passive evidence context. Existing bindings do not identify an
 * active campaign's exact executor/key, so this route never grants test authority.
 */
pi2EvidenceRouter.get("/telemetry/pi2/campaign-posture/mine", requireEvidenceOwner, async (req, res) => {
  const ownerId = (req as Request & { pi2EvidenceOwnerId: string }).pi2EvidenceOwnerId;
  res.setHeader("Cache-Control", "private, no-store");
  try {
    await ensureEvidenceTables();
    await ensurePentestCampaignTables();
    const { rows } = await pool.query<{
      campaign_id: string;
      mode: string | null;
      status: string | null;
      authorization_confirmed: boolean | null;
      operator_approved: boolean | null;
      allowed_hostnames: string[] | null;
      window_start: Date | string | null;
      window_end: Date | string | null;
      authorization_hash: string | null;
    }>(
      `SELECT b.campaign_id,c.mode,c.status,c.authorization_confirmed,c.operator_approved,
              c.allowed_hostnames,c.window_start,c.window_end,c.authorization_hash
       FROM pi2_campaign_owner_bindings b
       LEFT JOIN pentest_campaign_authorizations c ON c.campaign_id=b.campaign_id
       WHERE b.owner_id=$1 ORDER BY b.created_at DESC LIMIT 50`,
      [ownerId],
    );
    const [activeBindings] = await Promise.all([listPi2ActiveCampaignBindings(ownerId)]);
    const capturedAt = new Date();
    res.json({
      ok: true,
      capturedAt: capturedAt.toISOString(),
      activeExecution: {
        state: activeBindings.some(binding => binding.state === "bound") ? "key_bound" : "not_established",
        actionAllowed: false,
        reason: "An operator-selected key and campaign may be bound, but existing shared-key command endpoints do not verify that key. This view does not authorize execution.",
      },
      activeBindings,
      passiveCampaigns: rows.map(row => {
        const start = row.window_start ? new Date(row.window_start).getTime() : null;
        const end = row.window_end ? new Date(row.window_end).getTime() : null;
        const state = row.mode !== "passive" ? "binding_invalid"
          : row.status !== "approved" ? "stopped"
          : !row.authorization_confirmed || !row.operator_approved ? "approval_incomplete"
          : (start !== null && (!Number.isFinite(start) || start > capturedAt.getTime()))
            || (end !== null && (!Number.isFinite(end) || end < capturedAt.getTime())) ? "outside_window"
          : "approved_for_passive_evidence";
        return {
          campaignId: row.campaign_id,
          state,
          targetHostnames: Array.isArray(row.allowed_hostnames) ? row.allowed_hostnames : [],
          windowStart: row.window_start ? new Date(row.window_start).toISOString() : null,
          windowEnd: row.window_end ? new Date(row.window_end).toISOString() : null,
          authorizationHash: row.authorization_hash,
        };
      }),
    });
  } catch (error) { reportError(req, res, error); }
});

/**
 * Admin-only, metadata-only read projection for Pi2 command lifecycle events.
 * The global Pentest API bearer is never accepted or returned by this route.
 */
pi2EvidenceRouter.get("/telemetry/pi2/command-lifecycle", requirePiGlobalOperatorAdmin, async (req, res) => {
  const campaignId = typeof req.query.campaignId === "string" ? req.query.campaignId.trim() : "";
  const rawLimit = req.query.limit === undefined ? "50" : String(req.query.limit);
  const limit = Number(rawLimit);
  if (!OPAQUE_ID.test(campaignId) || !/^\d{1,3}$/.test(rawLimit) ||
      !Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
    res.status(400).json({ error: "valid_campaign_id_and_limit_1_to_100_required" });
    return;
  }
  res.setHeader("Cache-Control", "private, no-store");
  try {
    const ledger = await listAndVerifyPiLifecycle(campaignId, PI_LIFECYCLE_VERIFICATION_LIMIT);
    const campaignEvents = ledger.events;
    const selected = campaignEvents.slice(-limit).reverse();
    const latestEventAt = campaignEvents.at(-1)?.createdAt ?? null;
    res.json({
      ok: true,
      campaignId,
      capturedAt: new Date().toISOString(),
      ledger: {
        valid: ledger.valid,
        verificationScope: ledger.verificationScope,
        verifiedThrough: ledger.verifiedThrough,
        latestEventAt,
        returnedCount: selected.length,
        hasMore: ledger.hasMore || campaignEvents.length > selected.length,
      },
      events: selected.map(event => ({
        campaignId: event.campaignId,
        eventType: event.eventType,
        cmdId: event.cmdId,
        nodeId: event.nodeId,
        createdAt: event.createdAt,
        verificationStrength: event.reasonCode === "enrolled_device_signature_verified"
          ? "enrolled-device-signature-verified"
          : event.reasonCode === "bearer_reported_unverified"
            ? "bearer-reported-unverified"
            : "hub-lifecycle-integrity-checked",
        status: typeof event.status === "string" && /^[a-z_]{1,32}$/.test(event.status)
          ? event.status
          : "other",
        reasonCode: typeof event.reasonCode === "string" && /^[a-z0-9_:-]{1,80}$/.test(event.reasonCode)
          ? event.reasonCode
          : null,
      })),
    });
  } catch (error) { reportError(req, res, error); }
});

pi2EvidenceRouter.post("/telemetry/pi2/active-campaign-bindings", requirePiGlobalOperatorAdmin, async (req, res) => {
  const body = req.body as Record<string, unknown> | undefined;
  const campaignId = typeof body?.campaignId === "string" ? body.campaignId.trim() : "";
  const ownerId = typeof body?.ownerId === "string" ? body.ownerId.trim() : "";
  const nodeId = typeof body?.nodeId === "string" ? body.nodeId.trim() : "";
  const keyId = typeof body?.keyId === "string" ? body.keyId.trim() : "";
  if (!OPAQUE_ID.test(campaignId) || !OPAQUE_ID.test(nodeId) || !OPAQUE_ID.test(keyId) ||
      !ownerId || ownerId.length > 256 || /[\u0000-\u001f]/.test(ownerId)) {
    res.status(400).json({ error: "valid_campaign_owner_node_and_key_required" });
    return;
  }
  try {
    const result = await bindPi2ActiveCampaign({ campaignId, ownerId, nodeId, keyId, boundBy: resolveAdminActor(req) });
    if (!result.ok) { res.status(409).json({ error: result.reason }); return; }
    res.setHeader("Cache-Control", "no-store");
    res.status(201).json({ ...result, actionAllowed: false });
  } catch (error) { reportError(req, res, error); }
});

pi2EvidenceRouter.get("/telemetry/pi2/campaign-bindings/owners", requirePiGlobalOperatorAdmin, async (req, res) => {
  try {
    const result = await pool.query<{ owner_id: string; node_count: number | string }>(
      `SELECT owner_id,COUNT(DISTINCT COALESCE(public_node_id,node_id)) AS node_count
       FROM pi_telemetry_node_keys
       WHERE owner_id IS NOT NULL AND status='active' AND algorithm='Ed25519'
       GROUP BY owner_id ORDER BY owner_id`,
    );
    res.setHeader("Cache-Control", "no-store");
    res.json({
      ok: true,
      owners: result.rows.map(row => ({ ownerId: row.owner_id, activeNodes: Number(row.node_count) })),
    });
  } catch (error) { reportError(req, res, error); }
});

pi2EvidenceRouter.get("/telemetry/pi2/campaign-bindings", requirePiGlobalOperatorAdmin, async (req, res) => {
  try {
    await ensureEvidenceTables();
    const result = await pool.query<{ campaign_id: string; owner_id: string; bound_by: string; created_at: Date | string }>(
      "SELECT campaign_id,owner_id,bound_by,created_at FROM pi2_campaign_owner_bindings ORDER BY created_at DESC",
    );
    res.setHeader("Cache-Control", "no-store");
    res.json({
      ok: true,
      bindings: result.rows.map(row => ({
        campaignId: row.campaign_id,
        ownerId: row.owner_id,
        boundBy: row.bound_by,
        createdAt: new Date(row.created_at).toISOString(),
        immutable: true,
      })),
    });
  } catch (error) { reportError(req, res, error); }
});

pi2EvidenceRouter.post("/telemetry/pi2/campaign-bindings", requirePiGlobalOperatorAdmin, async (req, res) => {
  const body = req.body as Record<string, unknown>;
  const campaignId = typeof body?.campaignId === "string" ? body.campaignId.trim() : "";
  const ownerId = typeof body?.ownerId === "string" ? body.ownerId.trim() : "";
  if (!OPAQUE_ID.test(campaignId) || !ownerId || ownerId.length > 256 || /[\u0000-\u001f]/.test(ownerId)) {
    res.status(400).json({ error: "valid_campaign_and_registered_owner_required" });
    return;
  }
  try {
    await ensureEvidenceTables();
    await ensurePentestCampaignTables();
    const ownerKeys = await pool.query(
      "SELECT 1 FROM pi_telemetry_node_keys WHERE owner_id=$1 AND status='active' AND algorithm='Ed25519' LIMIT 1",
      [ownerId],
    );
    const campaign = await getCampaign(campaignId);
    if (!ownerKeys.rowCount || !campaign || !campaign.authorization_confirmed ||
        !campaign.operator_approved || campaign.status !== "approved" || campaign.mode !== "passive") {
      res.status(409).json({ error: "approved_passive_campaign_and_active_owner_key_required" });
      return;
    }
    const boundBy = resolveAdminActor(req);
    const insert = await pool.query(
      `INSERT INTO pi2_campaign_owner_bindings (campaign_id,owner_id,bound_by)
       VALUES ($1,$2,$3) ON CONFLICT (campaign_id) DO NOTHING RETURNING campaign_id,owner_id`,
      [campaignId, ownerId, boundBy],
    );
    const binding = insert.rows[0] ?? (await pool.query<{ owner_id: string }>(
      "SELECT owner_id FROM pi2_campaign_owner_bindings WHERE campaign_id=$1",
      [campaignId],
    )).rows[0];
    if (!binding || binding.owner_id !== ownerId) {
      res.status(409).json({ error: "campaign_already_bound_to_another_owner" });
      return;
    }
    res.status(201).json({ ok: true, campaignId, ownerId, mode: "passive", immutable: true });
  } catch (error) { reportError(req, res, error); }
});

async function listEvidence(ownerId: string): Promise<ReturnType<typeof recordFromRow>[]> {
  await ensureEvidenceTables();
  const [rows, captures] = await Promise.all([
    pool.query<EvidenceRow>(
    `SELECT evidence_id,owner_id,node_id,campaign_id,evidence_type,filename,sha256,size_bytes,
       receipt_hash,nonce,capture_id,metadata,issued_at,created_at
     FROM pi2_signed_evidence_receipts WHERE owner_id=$1
       AND (evidence_type='finding' OR capture_id IS NOT NULL)
     ORDER BY created_at DESC`,
      [ownerId],
    ),
    listPi2Captures(ownerId),
  ]);
  const capturesById = new Map<string, Pi2Capture>(
    captures.map(capture => [capture.id, capture] as const),
  );
  return rows.rows.map(row => {
    const capture = row.evidence_type === "pcap" && row.capture_id
      ? capturesById.get(row.capture_id)
      : undefined;
    return recordFromRow(row, capture);
  });
}

pi2EvidenceRouter.get("/telemetry/pi2/evidence/mine", requireEvidenceOwner, async (req, res) => {
  try {
    const ownerId = (req as Request & { pi2EvidenceOwnerId: string }).pi2EvidenceOwnerId;
    res.setHeader("Cache-Control", "no-store");
    res.json({ ok: true, evidence: await listEvidence(ownerId) });
  } catch (error) { reportError(req, res, error); }
});

pi2EvidenceRouter.get("/telemetry/pi2/evidence/global", requirePiGlobalOperatorAdmin, async (req, res) => {
  try {
    await ensureEvidenceTables();
    const result = await pool.query<{ owner_id: string }>(
      "SELECT DISTINCT owner_id FROM pi2_signed_evidence_receipts ORDER BY owner_id",
    );
    const evidence = (await Promise.all(result.rows.map(row => listEvidence(row.owner_id)))).flat();
    res.setHeader("Cache-Control", "no-store");
    res.json({ ok: true, evidence });
  } catch (error) { reportError(req, res, error); }
});

pi2EvidenceRouter.get("/telemetry/pi2/evidence/:id/download", requireEvidenceOwner, async (req, res) => {
  const rawId = req.params.id;
  const evidenceId = Array.isArray(rawId) ? rawId[0] ?? "" : rawId ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(evidenceId)) {
    res.status(400).json({ error: "invalid_evidence_id" });
    return;
  }
  const ownerId = (req as Request & { pi2EvidenceOwnerId: string }).pi2EvidenceOwnerId;
  try {
    await ensureEvidenceTables();
    const row = await pool.query<{ capture_id: string | null }>(
      "SELECT capture_id FROM pi2_signed_evidence_receipts WHERE owner_id=$1 AND capture_id=$2 LIMIT 1",
      [ownerId, evidenceId],
    );
    if (!row.rows[0]?.capture_id) {
      res.status(404).json({ error: "evidence_not_found" });
      return;
    }
    const stored = await getPi2Capture(ownerId, evidenceId);
    if (!stored) {
      res.status(404).json({ error: "evidence_not_found" });
      return;
    }
    res.set({
      "Cache-Control": "private, no-store",
      "Content-Type": "application/vnd.tcpdump.pcap",
      "Content-Disposition": `attachment; filename="${stored.capture.filename}"`,
      "Content-Length": String(stored.bytes.length),
      "X-Content-SHA256": stored.capture.sha256,
    });
    res.send(stored.bytes);
  } catch (error) { reportError(req, res, error); }
});

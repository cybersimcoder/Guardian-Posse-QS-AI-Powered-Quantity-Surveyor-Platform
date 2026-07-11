/**
 * PCM-CIII/CIV/CV · FAM-AD: Legal Engine Compliance Chain Receipts — server-side recorders.
 *
 * LECR: advisory lock 0x4c454352n ("LECR")
 * RCFR: advisory lock 0x52434652n ("RCFR")
 * AQIR: advisory lock 0x41514952n ("AQIR")
 *
 * All three share LEGAL_PCM_HMAC_KEY — dormant-until-keyed.
 */
import { createHmac, createHash } from "node:crypto";
import { db, pool } from "@workspace/db";
import { lecrReceiptsTable, rcfrReceiptsTable, aqirReceiptsTable } from "@workspace/db/schema";
import type { LecrReceipt, RcfrReceipt, AqirReceipt } from "@workspace/db/schema";
import { desc } from "drizzle-orm";

const GENESIS_TAG   = "0".repeat(64);
const LECR_LOCK     = 0x4c454352n;
const RCFR_LOCK     = 0x52434652n;
const AQIR_LOCK     = 0x41514952n;
const LEGAL_KEY     = process.env.LEGAL_PCM_HMAC_KEY ?? "";

function sha256hex(msg: string): string {
  return createHash("sha256").update(msg, "utf8").digest("hex");
}
function hmacSha256(key: string, msg: string): string {
  return createHmac("sha256", key).update(msg, "utf8").digest("hex");
}

// ── LECR ──────────────────────────────────────────────────────────────────────

export interface LecrRunInput {
  modelId: string;
  promptHash: string;
  tempThreshold: string;
  calibrationParamHash: string;
  engineVersion: string;
  deployedAt: string;
}

export interface LecrReceiptResult {
  lecrSerial: number;
  lecrRoot: string;
  lecrTag: string | null;
  prevLecrTag: string;
  keyed: boolean;
  issuedAt: string;
}

export async function recordLecrRun(input: LecrRunInput): Promise<LecrReceiptResult> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1)", [String(LECR_LOCK)]);
    const prev = await client.query<{ lecr_serial: number; lecr_tag: string | null }>(
      `SELECT lecr_serial, lecr_tag FROM lecr_receipts ORDER BY id DESC LIMIT 1`,
    );
    const prevLecrTag = prev.rows[0]?.lecr_tag ?? GENESIS_TAG;
    const nextSerial  = (prev.rows[0]?.lecr_serial ?? 0) + 1;
    const issuedAt    = new Date().toISOString();
    const lecrRoot    = sha256hex([
      input.modelId, input.promptHash, input.tempThreshold,
      input.calibrationParamHash, input.engineVersion, input.deployedAt,
    ].join("|"));
    const keyed   = LEGAL_KEY.length > 0;
    const lecrTag = keyed ? hmacSha256(LEGAL_KEY, [lecrRoot, issuedAt, prevLecrTag].join("|")) : null;
    await db.insert(lecrReceiptsTable).values({
      lecrSerial: nextSerial, ...input, lecrRoot, lecrTag, prevLecrTag, keyed, issuedAt,
    });
    await client.query("COMMIT");
    return { lecrSerial: nextSerial, lecrRoot, lecrTag, prevLecrTag, keyed, issuedAt };
  } catch (err) { await client.query("ROLLBACK"); throw err; }
  finally { client.release(); }
}

export async function getLecrChain(limit = 20): Promise<LecrReceipt[]> {
  return db.select().from(lecrReceiptsTable).orderBy(desc(lecrReceiptsTable.id)).limit(limit);
}

// ── RCFR ──────────────────────────────────────────────────────────────────────

export interface RcfrRunInput {
  corpusId: string;
  corpusVersion: string;
  rulesHash: string;
  effectiveDate: string;
  jurisdiction: string;
}

export interface RcfrReceiptResult {
  rcfrSerial: number;
  rcfrRoot: string;
  rcfrTag: string | null;
  prevRcfrTag: string;
  keyed: boolean;
  issuedAt: string;
}

export async function recordRcfrRun(input: RcfrRunInput): Promise<RcfrReceiptResult> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1)", [String(RCFR_LOCK)]);
    const prev = await client.query<{ rcfr_serial: number; rcfr_tag: string | null }>(
      `SELECT rcfr_serial, rcfr_tag FROM rcfr_receipts ORDER BY id DESC LIMIT 1`,
    );
    const prevRcfrTag = prev.rows[0]?.rcfr_tag ?? GENESIS_TAG;
    const nextSerial  = (prev.rows[0]?.rcfr_serial ?? 0) + 1;
    const issuedAt    = new Date().toISOString();
    const rcfrRoot    = sha256hex([
      input.corpusId, input.corpusVersion, input.rulesHash,
      input.effectiveDate, input.jurisdiction,
    ].join("|"));
    const keyed   = LEGAL_KEY.length > 0;
    const rcfrTag = keyed ? hmacSha256(LEGAL_KEY, [rcfrRoot, issuedAt, prevRcfrTag].join("|")) : null;
    await db.insert(rcfrReceiptsTable).values({
      rcfrSerial: nextSerial, ...input, rcfrRoot, rcfrTag, prevRcfrTag, keyed, issuedAt,
    });
    await client.query("COMMIT");
    return { rcfrSerial: nextSerial, rcfrRoot, rcfrTag, prevRcfrTag, keyed, issuedAt };
  } catch (err) { await client.query("ROLLBACK"); throw err; }
  finally { client.release(); }
}

export async function getRcfrChain(limit = 20): Promise<RcfrReceipt[]> {
  return db.select().from(rcfrReceiptsTable).orderBy(desc(rcfrReceiptsTable.id)).limit(limit);
}

// ── AQIR ──────────────────────────────────────────────────────────────────────

export interface AqirRunInput {
  runId: string;
  agentCount: number;
  kappaThreshold: string;
  outlierCutoff: string;
  quorumAlgorithm: string;
  quorumResult: string;
}

export interface AqirReceiptResult {
  aqirSerial: number;
  aqirRoot: string;
  aqirTag: string | null;
  prevAqirTag: string;
  keyed: boolean;
  issuedAt: string;
}

export async function recordAqirRun(input: AqirRunInput): Promise<AqirReceiptResult> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1)", [String(AQIR_LOCK)]);
    const prev = await client.query<{ aqir_serial: number; aqir_tag: string | null }>(
      `SELECT aqir_serial, aqir_tag FROM aqir_receipts ORDER BY id DESC LIMIT 1`,
    );
    const prevAqirTag = prev.rows[0]?.aqir_tag ?? GENESIS_TAG;
    const nextSerial  = (prev.rows[0]?.aqir_serial ?? 0) + 1;
    const issuedAt    = new Date().toISOString();
    const aqirRoot    = sha256hex([
      input.runId, String(input.agentCount), input.kappaThreshold,
      input.outlierCutoff, input.quorumAlgorithm, input.quorumResult,
    ].join("|"));
    const keyed   = LEGAL_KEY.length > 0;
    const aqirTag = keyed ? hmacSha256(LEGAL_KEY, [aqirRoot, issuedAt, prevAqirTag].join("|")) : null;
    await db.insert(aqirReceiptsTable).values({
      aqirSerial: nextSerial, ...input, aqirRoot, aqirTag, prevAqirTag, keyed, issuedAt,
    });
    await client.query("COMMIT");
    return { aqirSerial: nextSerial, aqirRoot, aqirTag, prevAqirTag, keyed, issuedAt };
  } catch (err) { await client.query("ROLLBACK"); throw err; }
  finally { client.release(); }
}

export async function getAqirChain(limit = 20): Promise<AqirReceipt[]> {
  return db.select().from(aqirReceiptsTable).orderBy(desc(aqirReceiptsTable.id)).limit(limit);
}

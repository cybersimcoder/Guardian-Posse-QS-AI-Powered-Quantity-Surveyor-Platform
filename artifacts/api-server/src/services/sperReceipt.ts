/**
 * PCM-XCIX/PCM-C · FAM-AB: Site Photo/Video Evidence Receipts — server-side chain recorders.
 *
 * SPER: advisory lock 0x53504552n ("SPER")
 * SSVR: advisory lock 0x53535652n ("SSVR")
 */
import { createHmac, createHash } from "node:crypto";
import { db, pool } from "@workspace/db";
import { sperReceiptsTable, ssvrReceiptsTable } from "@workspace/db/schema";
import type { SperReceipt, SsvrReceipt } from "@workspace/db/schema";
import { desc } from "drizzle-orm";

const GENESIS_SPER_TAG = "0".repeat(64);
const GENESIS_SSVR_TAG = "0".repeat(64);
const SPER_LOCK = 0x53504552n; // "SPER"
const SSVR_LOCK = 0x53535652n; // "SSVR"
const SPER_KEY  = process.env.SPER_HMAC_KEY ?? "";

function sha256hex(msg: string): string {
  return createHash("sha256").update(msg, "utf8").digest("hex");
}
function hmacSha256(key: string, msg: string): string {
  return createHmac("sha256", key).update(msg, "utf8").digest("hex");
}

// ── SPER types ────────────────────────────────────────────────────────────────

export interface SperRunInput {
  deviceId: string;
  imagePhash: string;
  imageSha256: string;
  surveyPlanRef: string;
  captureTimestamp: string;
  geoTag: string;
}

export interface SperReceiptResult {
  sperSerial: number;
  sperRoot: string;
  sperTag: string | null;
  prevSperTag: string;
  keyed: boolean;
  issuedAt: string;
}

// ── SPER recorder ─────────────────────────────────────────────────────────────

export async function recordSperRun(input: SperRunInput): Promise<SperReceiptResult> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1)", [String(SPER_LOCK)]);

    const prev = await client.query<{ sper_serial: number; sper_tag: string | null }>(
      `SELECT sper_serial, sper_tag FROM sper_receipts ORDER BY id DESC LIMIT 1`,
    );
    const prevSperTag  = prev.rows[0]?.sper_tag ?? GENESIS_SPER_TAG;
    const nextSerial   = (prev.rows[0]?.sper_serial ?? 0) + 1;
    const issuedAt     = new Date().toISOString();

    const sperRoot = sha256hex(
      [input.deviceId, input.imagePhash, input.imageSha256,
       input.surveyPlanRef, input.captureTimestamp, input.geoTag].join("|"),
    );
    const keyed   = SPER_KEY.length > 0;
    const sperTag = keyed
      ? hmacSha256(SPER_KEY, [sperRoot, issuedAt, prevSperTag].join("|"))
      : null;

    await db.insert(sperReceiptsTable).values({
      sperSerial: nextSerial, ...input, sperRoot, sperTag, prevSperTag, keyed, issuedAt,
    });
    await client.query("COMMIT");
    return { sperSerial: nextSerial, sperRoot, sperTag, prevSperTag, keyed, issuedAt };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function getSperChain(limit = 20): Promise<SperReceipt[]> {
  return db.select().from(sperReceiptsTable).orderBy(desc(sperReceiptsTable.id)).limit(limit);
}

// ── SSVR types ────────────────────────────────────────────────────────────────

export interface SsvrRunInput {
  deviceId: string;
  sessionStart: string;
  sessionEnd: string;
  framesMerkleRoot: string; // caller pre-computes via computeFramesMerkleRoot()
  frameCount: number;
  surveyZoneId: string;
}

export interface SsvrReceiptResult {
  ssvrSerial: number;
  ssvrRoot: string;
  ssvrTag: string | null;
  prevSsvrTag: string;
  keyed: boolean;
  issuedAt: string;
}

// ── SSVR recorder ─────────────────────────────────────────────────────────────

export async function recordSsvrRun(input: SsvrRunInput): Promise<SsvrReceiptResult> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1)", [String(SSVR_LOCK)]);

    const prev = await client.query<{ ssvr_serial: number; ssvr_tag: string | null }>(
      `SELECT ssvr_serial, ssvr_tag FROM ssvr_receipts ORDER BY id DESC LIMIT 1`,
    );
    const prevSsvrTag = prev.rows[0]?.ssvr_tag ?? GENESIS_SSVR_TAG;
    const nextSerial  = (prev.rows[0]?.ssvr_serial ?? 0) + 1;
    const issuedAt    = new Date().toISOString();

    const ssvrRoot = sha256hex(
      [input.deviceId, input.sessionStart, input.sessionEnd,
       input.framesMerkleRoot, input.surveyZoneId].join("|"),
    );
    const keyed   = SPER_KEY.length > 0; // shared SPER/SSVR key
    const ssvrTag = keyed
      ? hmacSha256(SPER_KEY, [ssvrRoot, issuedAt, prevSsvrTag].join("|"))
      : null;

    await db.insert(ssvrReceiptsTable).values({
      ssvrSerial: nextSerial, ...input, ssvrRoot, ssvrTag, prevSsvrTag, keyed, issuedAt,
    });
    await client.query("COMMIT");
    return { ssvrSerial: nextSerial, ssvrRoot, ssvrTag, prevSsvrTag, keyed, issuedAt };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function getSsvrChain(limit = 20): Promise<SsvrReceipt[]> {
  return db.select().from(ssvrReceiptsTable).orderBy(desc(ssvrReceiptsTable.id)).limit(limit);
}

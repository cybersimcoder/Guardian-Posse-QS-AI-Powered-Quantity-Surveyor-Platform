/**
 * PCM-CI/CII · FAM-AC: Talent Scout Recruiting Chain Receipts — server-side chain recorders.
 *
 * RCCR: advisory lock 0x52434352n ("RCCR")
 * SIR:  advisory lock 0x53495200n ("SIR\0")
 */
import { createHmac, createHash } from "node:crypto";
import { db, pool } from "@workspace/db";
import { rccrReceiptsTable, sirReceiptsTable } from "@workspace/db/schema";
import type { RccrReceipt, SirReceipt } from "@workspace/db/schema";
import { desc } from "drizzle-orm";

const GENESIS_RCCR_TAG = "0".repeat(64);
const GENESIS_SIR_TAG  = "0".repeat(64);
const RCCR_LOCK = 0x52434352n; // "RCCR"
const SIR_LOCK  = 0x53495200n; // "SIR\0"
const RCCR_KEY  = process.env.RCCR_HMAC_KEY ?? "";

function sha256hex(msg: string): string {
  return createHash("sha256").update(msg, "utf8").digest("hex");
}
function hmacSha256(key: string, msg: string): string {
  return createHmac("sha256", key).update(msg, "utf8").digest("hex");
}

// ── RCCR types ────────────────────────────────────────────────────────────────

export interface RccrRunInput {
  candidateId: string;
  sequenceId: string;
  scoutId: string;
  eventType: string;
  eventHash: string;
  eventTimestamp: string;
}

export interface RccrReceiptResult {
  rccrSerial: number;
  rccrRoot: string;
  rccrTag: string | null;
  prevRccrTag: string;
  keyed: boolean;
  issuedAt: string;
}

// ── RCCR recorder ─────────────────────────────────────────────────────────────

export async function recordRccrRun(input: RccrRunInput): Promise<RccrReceiptResult> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1)", [String(RCCR_LOCK)]);

    const prev = await client.query<{ rccr_serial: number; rccr_tag: string | null }>(
      `SELECT rccr_serial, rccr_tag FROM rccr_receipts ORDER BY id DESC LIMIT 1`,
    );
    const prevRccrTag = prev.rows[0]?.rccr_tag ?? GENESIS_RCCR_TAG;
    const nextSerial  = (prev.rows[0]?.rccr_serial ?? 0) + 1;
    const issuedAt    = new Date().toISOString();

    const rccrRoot = sha256hex(
      [input.candidateId, input.sequenceId, input.scoutId,
       input.eventType, input.eventHash, input.eventTimestamp].join("|"),
    );
    const keyed    = RCCR_KEY.length > 0;
    const rccrTag  = keyed
      ? hmacSha256(RCCR_KEY, [rccrRoot, issuedAt, prevRccrTag].join("|"))
      : null;

    await db.insert(rccrReceiptsTable).values({
      rccrSerial: nextSerial, ...input, rccrRoot, rccrTag, prevRccrTag, keyed, issuedAt,
    });
    await client.query("COMMIT");
    return { rccrSerial: nextSerial, rccrRoot, rccrTag, prevRccrTag, keyed, issuedAt };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function getRccrChain(limit = 20): Promise<RccrReceipt[]> {
  return db.select().from(rccrReceiptsTable).orderBy(desc(rccrReceiptsTable.id)).limit(limit);
}

// ── SIR types ─────────────────────────────────────────────────────────────────

export interface SirRunInput {
  sequenceId: string;
  scoutId: string;
  configHash: string;
  launchTimestamp: string;
  targetVertical: string;
}

export interface SirReceiptResult {
  sirSerial: number;
  sirRoot: string;
  sirTag: string | null;
  prevSirTag: string;
  keyed: boolean;
  issuedAt: string;
}

// ── SIR recorder ──────────────────────────────────────────────────────────────

export async function recordSirRun(input: SirRunInput): Promise<SirReceiptResult> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1)", [String(SIR_LOCK)]);

    const prev = await client.query<{ sir_serial: number; sir_tag: string | null }>(
      `SELECT sir_serial, sir_tag FROM sir_receipts ORDER BY id DESC LIMIT 1`,
    );
    const prevSirTag = prev.rows[0]?.sir_tag ?? GENESIS_SIR_TAG;
    const nextSerial = (prev.rows[0]?.sir_serial ?? 0) + 1;
    const issuedAt   = new Date().toISOString();

    const sirRoot = sha256hex(
      [input.sequenceId, input.scoutId, input.configHash,
       input.launchTimestamp, input.targetVertical].join("|"),
    );
    const keyed  = RCCR_KEY.length > 0; // shared key for FAM-AC
    const sirTag = keyed
      ? hmacSha256(RCCR_KEY, [sirRoot, issuedAt, prevSirTag].join("|"))
      : null;

    await db.insert(sirReceiptsTable).values({
      sirSerial: nextSerial, ...input, sirRoot, sirTag, prevSirTag, keyed, issuedAt,
    });
    await client.query("COMMIT");
    return { sirSerial: nextSerial, sirRoot, sirTag, prevSirTag, keyed, issuedAt };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function getSirChain(limit = 20): Promise<SirReceipt[]> {
  return db.select().from(sirReceiptsTable).orderBy(desc(sirReceiptsTable.id)).limit(limit);
}

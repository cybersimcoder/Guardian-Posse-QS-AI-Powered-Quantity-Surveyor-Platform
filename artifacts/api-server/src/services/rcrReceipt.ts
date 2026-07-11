/**
 * PCM-XCVIII · FAM-AA: QS Regulatory Calculation Receipt — server-side chain recorder.
 *
 * rcrRoot = sha256(calcId ∥ calcVersion ∥ inputHash ∥ outputHash ∥ regulationCitation ∥ userId)
 * rcrTag  = HMAC(key, rcrRoot ∥ issuedAt ∥ prevRcrTag)
 *
 * Persists each receipt under a pg advisory lock so the prevRcrTag → rcrTag chain
 * is strictly ordered with no concurrent-write gaps.
 * Advisory lock key: 0x52435200n  ("RCR\0")
 */
import { createHmac, createHash } from "node:crypto";
import { db } from "@workspace/db";
import { rcrReceiptsTable, type RcrReceipt } from "@workspace/db/schema";
import { desc } from "drizzle-orm";
import { pool } from "@workspace/db";

const GENESIS_RCR_TAG = "0".repeat(64);
const RCR_LOCK_KEY = 0x52435200n; // "RCR\0"
const RCR_KEY = process.env.RCR_HMAC_KEY ?? "";

// ── Helpers ──────────────────────────────────────────────────────────────────

function sha256hex(msg: string): string {
  return createHash("sha256").update(msg, "utf8").digest("hex");
}

function hmacSha256(key: string, msg: string): string {
  return createHmac("sha256", key).update(msg, "utf8").digest("hex");
}

// ── Types ────────────────────────────────────────────────────────────────────

export interface RcrRunInput {
  calcId: string;
  calcVersion: string;
  inputHash: string;
  outputHash: string;
  regulationCitation: string;
  userId: string;
}

export interface RcrReceiptResult {
  rcrSerial: number;
  rcrRoot: string;
  rcrTag: string | null;
  prevRcrTag: string;
  keyed: boolean;
  issuedAt: string;
}

// ── Chain recorder ───────────────────────────────────────────────────────────

export async function recordRcrRun(input: RcrRunInput): Promise<RcrReceiptResult> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1)", [String(RCR_LOCK_KEY)]);

    const prevRow = await client.query<{ rcr_serial: number; rcr_tag: string | null }>(
      `SELECT rcr_serial, rcr_tag FROM rcr_receipts ORDER BY id DESC LIMIT 1`,
    );
    const prevRcrTag = prevRow.rows[0]?.rcr_tag ?? GENESIS_RCR_TAG;
    const nextSerial = (prevRow.rows[0]?.rcr_serial ?? 0) + 1;
    const issuedAt   = new Date().toISOString();

    const rcrRoot = sha256hex(
      [input.calcId, input.calcVersion, input.inputHash,
       input.outputHash, input.regulationCitation, input.userId].join("|"),
    );

    const keyed  = RCR_KEY.length > 0;
    const rcrTag = keyed
      ? hmacSha256(RCR_KEY, [rcrRoot, issuedAt, prevRcrTag].join("|"))
      : null;

    await db.insert(rcrReceiptsTable).values({
      rcrSerial: nextSerial,
      calcId: input.calcId,
      calcVersion: input.calcVersion,
      inputHash: input.inputHash,
      outputHash: input.outputHash,
      regulationCitation: input.regulationCitation,
      userId: input.userId,
      rcrRoot,
      rcrTag,
      prevRcrTag,
      keyed,
      issuedAt,
    });
    await client.query("COMMIT");

    return { rcrSerial: nextSerial, rcrRoot, rcrTag, prevRcrTag, keyed, issuedAt };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

// ── Chain query ──────────────────────────────────────────────────────────────

export async function getRcrChain(limit = 20): Promise<RcrReceipt[]> {
  return db.select().from(rcrReceiptsTable).orderBy(desc(rcrReceiptsTable.id)).limit(limit);
}

export async function getRcrChainHead(): Promise<RcrReceipt | null> {
  const rows = await db.select().from(rcrReceiptsTable).orderBy(desc(rcrReceiptsTable.id)).limit(1);
  return rows[0] ?? null;
}

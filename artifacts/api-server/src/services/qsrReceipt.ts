/**
 * PCM-CVI: Quantum-Safe Receipt (QSR)
 *
 * Adds a FIPS 204 ML-DSA-65 (Dilithium) signature tier over any CRTA chain tag.
 * Each call to signQsr() signs a CRTA tag with the configured ML-DSA-65 key pair,
 * storing the signature + public-key hash in the qsr_receipts table so the signature
 * can be independently verified long after the signing key rotates.
 *
 * Signing construction:
 *   sigPayload = "qsr:v1:" + crtaTag + "|" + purpose + "|" + issuedAt
 *   mlDsaSig   = ML-DSA-65.sign(sigPayload bytes, secretKey)
 *   qsrTag     = sha256(crtaTag + "|" + mlDsaSig[0..31]) — short chaining tag
 *
 * Dormant-until-keyed: QSR_SECRET_KEY + QSR_PUBLIC_KEY (both hex-encoded).
 * Generate a fresh pair: GET /api/qsr/keygen
 *
 * Advisory lock: 0x51535220n ('Q','S','R',' ')
 * Patent: GP-#126 (preparing)
 */

import crypto from "node:crypto";
import { sigGenerateKeyPair, sigSign, sigVerify } from "../lib/pqcCrypto.js";
import { db } from "@workspace/db";
import { qsrReceiptsTable } from "@workspace/db/schema";
import { desc, sql, eq } from "drizzle-orm";

const QSR_LOCK_KEY = 0x51535220n;
const GENESIS_QSR_TAG = "GENESIS_QSR_TAG_PCM_CVI_2026";

function toHex(b: Uint8Array): string {
  return Buffer.from(b).toString("hex");
}
function fromHex(h: string): Uint8Array {
  return Uint8Array.from(Buffer.from(h, "hex"));
}
function sha256hex(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex");
}

function getKeys(): { secretKey: Uint8Array; publicKey: Uint8Array } | null {
  const sk = process.env.QSR_SECRET_KEY;
  const pk = process.env.QSR_PUBLIC_KEY;
  if (!sk || !pk) return null;
  return { secretKey: fromHex(sk), publicKey: fromHex(pk) };
}

export interface QsrInput {
  crtaTag: string;       // hex CRTA tag to sign
  purpose: string;       // e.g. "tgr-trade", "inference", "compliance-bundle"
  sourceId?: string;     // optional identifier of the signing entity
}

export interface QsrReceipt {
  id: number;
  qsrSerial: number;
  crtaTag: string;
  purpose: string;
  sourceId: string;
  mlDsaSig: string | null;
  mlDsaPublicKeyHash: string | null;
  qsrTag: string | null;
  prevQsrTag: string;
  keyed: boolean;
  issuedAt: string;
  createdAt: Date;
}

export async function signQsr(input: QsrInput): Promise<QsrReceipt | null> {
  const client = await db.$client.connect();
  try {
    await client.query("SELECT pg_advisory_xact_lock($1)", [String(QSR_LOCK_KEY)]);

    // Get previous QSR tag for chain continuity
    const prevRows = await db
      .select({ qsrTag: qsrReceiptsTable.qsrTag })
      .from(qsrReceiptsTable)
      .orderBy(desc(qsrReceiptsTable.qsrSerial))
      .limit(1);
    const prevQsrTag = prevRows[0]?.qsrTag ?? GENESIS_QSR_TAG;

    // Compute serial
    const countResult = await client.query("SELECT COUNT(*) FROM qsr_receipts");
    const qsrSerial = parseInt(countResult.rows[0].count as string, 10) + 1;

    const issuedAt = new Date().toISOString();
    const sourceId = input.sourceId ?? "system";

    // ML-DSA-65 signing (dormant-until-keyed)
    let mlDsaSig: string | null = null;
    let mlDsaPublicKeyHash: string | null = null;
    let qsrTag: string | null = null;
    let keyed = false;

    const keys = getKeys();
    if (keys) {
      const sigPayload = `qsr:v1:${input.crtaTag}|${input.purpose}|${sourceId}|${issuedAt}`;
      const sigBytes = sigSign(Buffer.from(sigPayload, "utf8"), keys.secretKey);
      mlDsaSig = toHex(sigBytes);
      mlDsaPublicKeyHash = sha256hex(toHex(keys.publicKey));
      // Short chaining tag: sha256 over CRTA tag + first 32 bytes of sig + prevQsrTag
      qsrTag = sha256hex(`${input.crtaTag}|${mlDsaSig.slice(0, 64)}|${prevQsrTag}`);
      keyed = true;
    }

    const [row] = await db
      .insert(qsrReceiptsTable)
      .values({
        qsrSerial,
        crtaTag: input.crtaTag,
        purpose: input.purpose,
        sourceId,
        mlDsaSig,
        mlDsaPublicKeyHash,
        qsrTag,
        prevQsrTag,
        keyed,
        issuedAt,
      })
      .returning();

    return row as QsrReceipt;
  } finally {
    client.release();
  }
}

export async function verifyQsrSig(
  receiptId: number,
  publicKeyHex: string
): Promise<{ valid: boolean; reason: string }> {
  const rows = await db
    .select()
    .from(qsrReceiptsTable)
    .where(eq(qsrReceiptsTable.id, receiptId))
    .limit(1);

  const r = rows[0];
  if (!r) return { valid: false, reason: "Receipt not found" };
  if (!r.mlDsaSig) return { valid: false, reason: "Receipt has no ML-DSA signature (dormant-until-keyed)" };

  try {
    const publicKey = fromHex(publicKeyHex);
    const sigPayload = `qsr:v1:${r.crtaTag}|${r.purpose}|${r.sourceId}|${r.issuedAt}`;
    const sig = fromHex(r.mlDsaSig);
    const ok = sigVerify(Buffer.from(sigPayload, "utf8"), sig, publicKey);
    return { valid: ok, reason: ok ? "Signature valid" : "Signature invalid" };
  } catch (e) {
    return { valid: false, reason: `Verification error: ${String(e)}` };
  }
}

export async function getQsrChain(limit = 50): Promise<QsrReceipt[]> {
  return db
    .select()
    .from(qsrReceiptsTable)
    .orderBy(desc(qsrReceiptsTable.qsrSerial))
    .limit(limit) as Promise<QsrReceipt[]>;
}

export async function getQsrStats() {
  const [totalRow] = await db.select({ c: sql<number>`count(*)` }).from(qsrReceiptsTable);
  const [keyedRow] = await db.select({ c: sql<number>`count(*)` }).from(qsrReceiptsTable).where(eq(qsrReceiptsTable.keyed, true));
  return {
    total: Number(totalRow?.c ?? 0),
    keyed: Number(keyedRow?.c ?? 0),
    hasKey: !!process.env.QSR_SECRET_KEY,
  };
}

export function generateQsrKeypair(): { secretKeyHex: string; publicKeyHex: string } {
  const { secretKey, publicKey } = sigGenerateKeyPair();
  return { secretKeyHex: toHex(secretKey), publicKeyHex: toHex(publicKey) };
}

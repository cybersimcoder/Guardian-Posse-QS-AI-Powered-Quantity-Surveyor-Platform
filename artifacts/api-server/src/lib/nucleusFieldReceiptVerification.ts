/** Verification of a durable Nucleus Field receipt before it can be promoted. */
import * as crypto from "node:crypto";
import { pool } from "@workspace/db";
import { canonicalFieldEvent } from "@guardian-posse/nucleus-sdk";

type Row = Record<string, unknown>;

export type VerifiedNucleusFieldReceipt = {
  receiptId: string; nodeId: string; sourceReceiptId: string; sessionId: string;
  type: string; chainHead: string; blockCount: number; originalBytes: number;
  compressionRatio: number | null; chainValid: boolean | null; failedBlocks: string[] | null;
  codebookArtifactDigest: string | null; runtimeVersion: string | null; eventTs: string;
  credentialId: string; publicKeyFingerprint: string; hubChainTag: string;
};

function value(row: Row, key: string): string { return typeof row[key] === "string" ? row[key] : ""; }
function timestampValue(row: Row, key: string): string {
  const candidate = row[key];
  if (candidate instanceof Date && Number.isFinite(candidate.getTime())) return candidate.toISOString();
  return typeof candidate === "string" && Number.isFinite(Date.parse(candidate)) ? candidate : "";
}
function chainKey(): string | null {
  const key = process.env.NUCLEUS_FIELD_CHAIN_KEY ?? process.env.PLATFORM_ENCRYPTION_KEY ?? null;
  return !key || key === process.env.SESSION_SECRET ? null : key;
}
function failedBlocks(value: unknown): string[] | null {
  if (value == null) return null;
  if (Array.isArray(value) && value.every(item => typeof item === "string")) return value;
  if (typeof value !== "string") return null;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) && parsed.every(item => typeof item === "string") ? parsed : null;
  } catch { return null; }
}

/** Fails closed: any missing durable provenance or integrity check returns null. */
export async function loadVerifiedNucleusFieldReceipt(receiptId: string): Promise<VerifiedNucleusFieldReceipt | null> {
  const key = chainKey();
  if (!key) return null;
  try {
    const found = await pool.query(
      `SELECT r.*, c.public_key AS historical_public_key,
        c.public_key_fingerprint AS credential_public_key_fingerprint
       FROM nucleus_field_receipts r
       JOIN nucleus_field_credentials c ON c.credential_id=r.credential_id AND c.node_id=r.node_id
       WHERE r.receipt_id=$1`,
      [receiptId],
    );
    const row = found.rows[0] as Row | undefined;
    if (!row) return null;
    const publicKey = value(row, "historical_public_key");
    const storedFingerprint = value(row, "public_key_fingerprint");
    const credentialFingerprint = value(row, "credential_public_key_fingerprint");
    let derivedFingerprint: string;
    try {
      const publicKeyObject = crypto.createPublicKey(publicKey);
      if (publicKeyObject.asymmetricKeyType !== "ed25519") return null;
      derivedFingerprint = crypto.createHash("sha256")
        .update(publicKeyObject.export({ type: "spki", format: "der" })).digest("hex");
    } catch { return null; }
    if (!storedFingerprint || storedFingerprint !== credentialFingerprint || storedFingerprint !== derivedFingerprint) return null;

    const sequence = Number(row.sequence);
    const blocks = failedBlocks(row.failed_blocks);
    if (!Number.isSafeInteger(sequence) || sequence < 1 || (row.failed_blocks != null && blocks === null)) return null;
    const payload = {
      nodeId: value(row, "node_id"), credentialId: value(row, "credential_id"), sequence,
      ts: timestampValue(row, "event_ts"), type: value(row, "type"), sourceReceiptId: value(row, "source_receipt_id"),
      sessionId: value(row, "session_id"), chainHead: value(row, "chain_head"),
      blockCount: Number(row.block_count), originalBytes: Number(row.original_bytes),
      compressionRatio: row.compression_ratio ?? null, chainValid: row.chain_valid ?? null,
      failedBlocks: blocks, codebookArtifactDigest: row.codebook_artifact_digest ?? null,
      runtimeVersion: row.runtime_version ?? null,
    };
    if (!Number.isSafeInteger(payload.blockCount) || !Number.isSafeInteger(payload.originalBytes)) return null;
    const signature = value(row, "node_signature");
    if (!crypto.verify(null, Buffer.from(canonicalFieldEvent("receipt", payload)), publicKey, Buffer.from(signature, "base64"))) return null;

    const zero = "0".repeat(64);
    const previous = value(row, "previous_hub_tag");
    if (sequence === 1 ? previous !== zero : !previous) return null;
    if (sequence > 1) {
      const predecessor = await pool.query(
        "SELECT hub_chain_tag FROM nucleus_field_receipts WHERE node_id=$1 AND sequence=$2",
        [payload.nodeId, sequence - 1],
      );
      if (!predecessor.rows[0] || value(predecessor.rows[0] as Row, "hub_chain_tag") !== previous) return null;
    }
    const expectedTag = crypto.createHmac("sha256", key)
      .update(`nucleus-field-hub-chain-v1\n${previous}\n${canonicalFieldEvent("receipt", payload)}\n${signature}`)
      .digest("hex");
    if (expectedTag !== value(row, "hub_chain_tag")) return null;
    return {
      receiptId: value(row, "receipt_id"), nodeId: payload.nodeId, sourceReceiptId: payload.sourceReceiptId,
      sessionId: payload.sessionId, type: payload.type, chainHead: payload.chainHead,
      blockCount: payload.blockCount, originalBytes: payload.originalBytes,
      compressionRatio: typeof payload.compressionRatio === "number" ? payload.compressionRatio : null,
      chainValid: typeof payload.chainValid === "boolean" ? payload.chainValid : null,
      failedBlocks: blocks, codebookArtifactDigest: typeof payload.codebookArtifactDigest === "string" ? payload.codebookArtifactDigest : null,
      runtimeVersion: typeof payload.runtimeVersion === "string" ? payload.runtimeVersion : null,
      eventTs: payload.ts, credentialId: payload.credentialId, publicKeyFingerprint: storedFingerprint,
      hubChainTag: expectedTag,
    };
  } catch { return null; }
}
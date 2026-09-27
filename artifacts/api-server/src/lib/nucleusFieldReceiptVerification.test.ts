import * as crypto from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { canonicalFieldEvent } from "@guardian-posse/nucleus-sdk";

vi.mock("@workspace/db", () => ({
  pool: { query: vi.fn() },
}));

const { pool } = await import("@workspace/db");
const { loadVerifiedNucleusFieldReceipt, verifyNucleusFieldReceipt } = await import("./nucleusFieldReceiptVerification.js");

const query = vi.mocked(pool.query);
const ZERO_TAG = "0".repeat(64);

function fixture(sequence = 1) {
  const pair = crypto.generateKeyPairSync("ed25519", {
    publicKeyEncoding: { format: "pem", type: "spki" },
    privateKeyEncoding: { format: "pem", type: "pkcs8" },
  });
  const publicKeyObject = crypto.createPublicKey(pair.publicKey);
  const fingerprint = crypto.createHash("sha256")
    .update(publicKeyObject.export({ type: "spki", format: "der" }))
    .digest("hex");
  const payload = {
    nodeId: "nucleus-node-01",
    credentialId: "credential-01",
    sequence,
    ts: "2026-09-04T12:00:00.000Z",
    type: "ENCODER-CRTA",
    sourceReceiptId: `source-${sequence}`,
    sessionId: "session-01",
    chainHead: "a".repeat(64),
    blockCount: 8,
    originalBytes: 4096,
    compressionRatio: 0.45,
    chainValid: true,
    failedBlocks: [],
    codebookArtifactDigest: "b".repeat(64),
    runtimeVersion: "2.3.0",
  };
  const signature = crypto.sign(
    null,
    Buffer.from(canonicalFieldEvent("receipt", payload)),
    pair.privateKey,
  ).toString("base64");
  const previousHubTag = sequence === 1 ? ZERO_TAG : "c".repeat(64);
  const hubChainTag = crypto.createHmac("sha256", "test-nucleus-chain-key")
    .update(`nucleus-field-hub-chain-v1\n${previousHubTag}\n${canonicalFieldEvent("receipt", payload)}\n${signature}`)
    .digest("hex");
  return {
    payload,
    row: {
      receipt_id: "123e4567-e89b-42d3-a456-426614174000",
      node_id: payload.nodeId,
      credential_id: payload.credentialId,
      public_key_fingerprint: fingerprint,
      credential_public_key_fingerprint: fingerprint,
      historical_public_key: pair.publicKey,
      sequence,
      event_ts: new Date(payload.ts),
      type: payload.type,
      source_receipt_id: payload.sourceReceiptId,
      session_id: payload.sessionId,
      chain_head: payload.chainHead,
      block_count: String(payload.blockCount),
      original_bytes: String(payload.originalBytes),
      compression_ratio: payload.compressionRatio,
      chain_valid: payload.chainValid,
      failed_blocks: payload.failedBlocks,
      codebook_artifact_digest: payload.codebookArtifactDigest,
      runtime_version: payload.runtimeVersion,
      node_signature: signature,
      previous_hub_tag: previousHubTag,
      hub_chain_tag: hubChainTag,
    },
  };
}

beforeEach(() => {
  process.env.NUCLEUS_FIELD_CHAIN_KEY = "test-nucleus-chain-key";
  process.env.SESSION_SECRET = "different-session-key";
  query.mockReset();
});

describe("stored Nucleus Field receipt verification", () => {
  it("verifies historical Ed25519 provenance, fingerprint, and the Hub chain tag", async () => {
    const { row } = fixture();
    query.mockResolvedValueOnce({ rowCount: 1, rows: [row] } as never);

    const verified = await loadVerifiedNucleusFieldReceipt(row.receipt_id);

    expect(verified).toMatchObject({
      receiptId: row.receipt_id,
      nodeId: row.node_id,
      credentialId: row.credential_id,
      publicKeyFingerprint: row.public_key_fingerprint,
      hubChainTag: row.hub_chain_tag,
      runtimeVersion: "2.3.0",
    });
  });

  it.each([
    ["node signature", { node_signature: Buffer.alloc(64).toString("base64") }],
    ["public-key fingerprint", { public_key_fingerprint: "d".repeat(64) }],
    ["Hub chain tag", { hub_chain_tag: "e".repeat(64) }],
  ])("fails closed for a mismatched %s", async (_label, mutation) => {
    const { row } = fixture();
    query.mockResolvedValueOnce({ rowCount: 1, rows: [{ ...row, ...mutation }] } as never);
    expect(await loadVerifiedNucleusFieldReceipt(row.receipt_id)).toBeNull();
  });

  it("distinguishes integrity failure from unavailable verification", async () => {
    const { row } = fixture();
    query.mockResolvedValueOnce({ rowCount: 1, rows: [{ ...row, hub_chain_tag: "e".repeat(64) }] } as never);
    expect(await verifyNucleusFieldReceipt(row.receipt_id)).toEqual({ status: "failed" });

    delete process.env.NUCLEUS_FIELD_CHAIN_KEY;
    delete process.env.PLATFORM_ENCRYPTION_KEY;
    expect(await verifyNucleusFieldReceipt(row.receipt_id)).toEqual({ status: "unknown" });

    process.env.NUCLEUS_FIELD_CHAIN_KEY = "test-nucleus-chain-key";
    query.mockRejectedValueOnce(new Error("database unavailable"));
    expect(await verifyNucleusFieldReceipt(row.receipt_id)).toEqual({ status: "unknown" });
  });

  it("requires the exact predecessor for non-genesis receipts", async () => {
    const { row } = fixture(2);
    query
      .mockResolvedValueOnce({ rowCount: 1, rows: [row] } as never)
      .mockResolvedValueOnce({ rowCount: 0, rows: [] } as never);
    expect(await loadVerifiedNucleusFieldReceipt(row.receipt_id)).toBeNull();

    query
      .mockResolvedValueOnce({ rowCount: 1, rows: [row] } as never)
      .mockResolvedValueOnce({ rowCount: 1, rows: [{ hub_chain_tag: row.previous_hub_tag }] } as never);
    expect(await loadVerifiedNucleusFieldReceipt(row.receipt_id)).not.toBeNull();
  });

  it("fails closed when the Hub chain key is unavailable or shares the session key", async () => {
    const { row } = fixture();
    delete process.env.NUCLEUS_FIELD_CHAIN_KEY;
    delete process.env.PLATFORM_ENCRYPTION_KEY;
    expect(await loadVerifiedNucleusFieldReceipt(row.receipt_id)).toBeNull();

    process.env.NUCLEUS_FIELD_CHAIN_KEY = process.env.SESSION_SECRET;
    expect(await loadVerifiedNucleusFieldReceipt(row.receipt_id)).toBeNull();
    expect(query).not.toHaveBeenCalled();
  });
});
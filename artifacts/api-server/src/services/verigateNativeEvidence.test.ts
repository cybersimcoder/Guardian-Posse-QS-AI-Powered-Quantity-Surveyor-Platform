import { createHash, createHmac, generateKeyPairSync, createPublicKey, sign } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { canonicalFieldEvent } from "@guardian-posse/nucleus-sdk";
import { receiptSigningPayload, receiptHash } from "./pi-telemetry-evidence.js";
import { readVerigateNativeEvidence, verifyNativePiRow, PI_NATIVE_QUERY, NUCLEUS_NATIVE_QUERY } from "./verigateNativeEvidence.js";

const now = Date.parse("2026-11-12T12:00:00.000Z"), owner = "platform:owner-a";
type Row = Record<string, unknown>;
const pair = () => generateKeyPairSync("ed25519", {
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});
function pi(sequence = 1, previous = "GENESIS") {
  const keys = pair();
  const body = {
    formatVersion: 1, nodeId: "public-pi-1", keyId: "public-key-1", algorithm: "Ed25519",
    epochSeq: sequence, issuedAt: new Date(now - 1000).toISOString(),
    payload: { role: "sovereign", privateDiagnostic: "must not leave server" }, prevReceiptHash: previous,
  };
  const canonical = receiptSigningPayload(body);
  return {
    id: sequence, node_id: "scoped-pi:internal", key_id: "scoped-key:internal",
    owner_id: owner, credential_owner_id: owner, credential_node_id: "scoped-pi:internal",
    public_node_id: body.nodeId, public_key_id: body.keyId, public_key_pem: keys.publicKey,
    key_algorithm: "Ed25519", key_status: "active", revoked_at: null,
    receipt_version: 1, epoch_seq: sequence, issued_at: body.issuedAt,
    received_at: new Date(now), payload: body.payload, prev_receipt_hash: previous,
    signature: sign(null, Buffer.from(canonical), keys.privateKey).toString("base64"),
    receipt_hash: receiptHash(canonical),
  };
}
function nucleus(sequence = 1) {
  const keys = pair();
  const fingerprint = createHash("sha256").update(createPublicKey(keys.publicKey)
    .export({ format: "der", type: "spki" })).digest("hex");
  const payload = {
    nodeId: "hub-encoder", credentialId: "hub-credential", sequence,
    ts: new Date(now - 1000).toISOString(), type: "ENCODER-CRTA", sourceReceiptId: "source-1",
    sessionId: "session-1", chainHead: "a".repeat(64), blockCount: 1, originalBytes: 200,
    compressionRatio: null, chainValid: true, failedBlocks: [],
    codebookArtifactDigest: null, runtimeVersion: "test-fixture",
  };
  const canonical = canonicalFieldEvent("receipt", payload);
  const signature = sign(null, Buffer.from(canonical), keys.privateKey).toString("base64");
  const previous = sequence === 1 ? "0".repeat(64) : "c".repeat(64);
  return {
    receipt_id: "123e4567-e89b-42d3-a456-426614174000", node_id: payload.nodeId,
    credential_id: payload.credentialId, sequence, event_ts: payload.ts, created_at: new Date(now),
    node_active: true, credential_active: true, current_credential_id: payload.credentialId,
    historical_public_key: keys.publicKey, public_key_fingerprint: fingerprint,
    credential_public_key_fingerprint: fingerprint, type: payload.type,
    source_receipt_id: payload.sourceReceiptId, session_id: payload.sessionId, chain_head: payload.chainHead,
    block_count: 1, original_bytes: 200, compression_ratio: null, chain_valid: true, failed_blocks: [],
    codebook_artifact_digest: null, runtime_version: payload.runtimeVersion,
    node_signature: signature, previous_hub_tag: previous,
    hub_chain_tag: createHmac("sha256", "native-evidence-test-chain-key")
      .update(`nucleus-field-hub-chain-v1\n${previous}\n${canonical}\n${signature}`).digest("hex"),
  };
}
afterEach(() => vi.unstubAllEnvs());
const rows = (items: Row[] = []) => ({ rows: items });

describe("native Pi retained receipt re-verification", () => {
  it("uses distinct stored and public identities and checks signatures plus the stored digest", () => {
    const row = pi();
    expect(verifyNativePiRow(row, owner)).toBe("verified");
    expect(verifyNativePiRow({ ...row, receipt_hash: "0".repeat(64) }, owner)).toBe("failed");
    expect(verifyNativePiRow({ ...row, payload: { role: "changed" } }, owner)).toBe("failed");
    expect(verifyNativePiRow({ ...row, public_node_id: row.node_id }, owner)).toBe("failed");
    expect(verifyNativePiRow({ ...row, signature: `${row.signature}garbage` }, owner)).toBe("failed");
    expect(verifyNativePiRow({ ...row, receipt_version: 99 }, owner)).toBe("failed");
  });
  it("rejects cross-owner/internal-node joins and does not infer trust from a flag", () => {
    const row = pi();
    expect(verifyNativePiRow(row, "platform:other")).toBe("failed");
    expect(verifyNativePiRow({ ...row, credential_owner_id: "platform:other" }, owner)).toBe("failed");
    expect(verifyNativePiRow({ ...row, credential_node_id: "different" }, owner)).toBe("failed");
    expect(verifyNativePiRow({ ...row, public_key_pem: null, verified: true }, owner)).toBe("unknown");
  });
  it("re-verifies an immediate predecessor and distinguishes gaps and mismatches", async () => {
    const first = pi(), second = pi(2, first.receipt_hash);
    for (const [predecessor, expected] of [
      [first, "predecessor_matches"], [null, "gap"],
      [{ ...first, payload: {} }, "mismatch"],
    ] as const) {
      const query = vi.fn(async (sql: string, values: unknown[]) => {
        if (sql === PI_NATIVE_QUERY) return rows([second]);
        if (sql === NUCLEUS_NATIVE_QUERY) return rows();
        expect(values).toEqual([owner, second.node_id, 1]);
        expect(sql).toContain("p.owner_id=$1");
        return rows(predecessor ? [predecessor] : []);
      });
      const result = await readVerigateNativeEvidence(owner, query, now);
      expect(result.sources[0].receipts[0].chainBinding).toBe(expected);
    }
  });
  it("retains historical verification while marking revoked credentials inactive", async () => {
    const row = { ...pi(), key_status: "revoked", revoked_at: new Date(now) };
    const result = await readVerigateNativeEvidence(owner, async sql =>
      rows(sql === PI_NATIVE_QUERY ? [row] : []), now);
    expect(result.sources[0].receipts[0]).toMatchObject({
      signature: "verified", credentialState: "inactive", chainBinding: "genesis",
    });
  });
  it("preserves native genesis at a non-reset initial counter", async () => {
    const row = pi(7);
    const result = await readVerigateNativeEvidence(owner, async sql =>
      rows(sql === PI_NATIVE_QUERY ? [row] : []), now);
    expect(result.sources[0].receipts[0]).toMatchObject({ sequence: 7, signature: "verified", chainBinding: "genesis" });
  });
  it("requires both issue and retention freshness; future and recovered old receipts are not recent", async () => {
    const row = pi();
    for (const received of [now - 150_001, now + 1]) {
      const result = await readVerigateNativeEvidence(owner, async sql =>
        rows(sql === PI_NATIVE_QUERY ? [{ ...row, received_at: new Date(received) }] : []), now);
      expect(result.sources[0].receipts[0].recent).toBe(false);
    }
    const result = await readVerigateNativeEvidence(owner, async sql =>
      rows(sql === PI_NATIVE_QUERY ? [row] : []), now + 150_001);
    expect(result.sources[0].receipts[0].recent).toBe(false);
  });
});

describe("Nucleus Field scope and source isolation", () => {
  it("reuses real node signature, historical fingerprint and Hub HMAC verification", async () => {
    vi.stubEnv("NUCLEUS_FIELD_CHAIN_KEY", "native-evidence-test-chain-key");
    const row = nucleus();
    const query = vi.fn(async (sql: string, values: unknown[]) => {
      if (sql === PI_NATIVE_QUERY) return rows();
      if (sql === NUCLEUS_NATIVE_QUERY) { expect(values).toEqual([owner]); return rows([row]); }
      expect(sql).toContain("AND n.owner_id=$2");
      expect(values).toEqual([row.receipt_id, owner]);
      return rows([row]);
    });
    const result = await readVerigateNativeEvidence(owner, query, now);
    expect(result.sources[1].receipts[0]).toMatchObject({
      signature: "verified", chainBinding: "genesis", recent: true, credentialState: "active",
    });
    const serialized = JSON.stringify(result);
    for (const forbidden of [row.historical_public_key, row.node_signature, "must not leave server", "payload", "privateKey"]) {
      // The boundary may describe payloads, but raw event fields must not appear.
      if (forbidden === "payload") expect(serialized).not.toContain('"payload":');
      else expect(serialized).not.toContain(forbidden);
    }
    expect(result.productionAccepted).toBe(false);
  });
  it("does not promote a tampered signature or Hub chain tag", async () => {
    vi.stubEnv("NUCLEUS_FIELD_CHAIN_KEY", "native-evidence-test-chain-key");
    const row = { ...nucleus(), hub_chain_tag: "0".repeat(64) };
    const result = await readVerigateNativeEvidence(owner, async sql =>
      sql === PI_NATIVE_QUERY ? rows() : rows([row]), now);
    expect(result.sources[1].receipts[0].signature).toBe("failed");
  });
  it("keeps the immediate Nucleus predecessor lookup owner-scoped", async () => {
    vi.stubEnv("NUCLEUS_FIELD_CHAIN_KEY", "native-evidence-test-chain-key");
    const row = nucleus(2);
    const query = vi.fn(async (sql: string, values: unknown[]) => {
      if (sql === PI_NATIVE_QUERY) return rows();
      if (sql === NUCLEUS_NATIVE_QUERY || sql.includes("SELECT r.*")) return rows([row]);
      expect(sql).toContain("AND n.owner_id=$3");
      expect(values).toEqual([row.node_id, 1, owner]);
      return rows([{ hub_chain_tag: "c".repeat(64) }]);
    });
    const result = await readVerigateNativeEvidence(owner, query, now);
    expect(result.sources[1].receipts[0]).toMatchObject({ signature: "verified", chainBinding: "predecessor_matches" });
  });
  it("reports unknown when the independent Hub chain key is not available", async () => {
    vi.stubEnv("NUCLEUS_FIELD_CHAIN_KEY", "");
    const row = nucleus();
    const result = await readVerigateNativeEvidence(owner, async sql =>
      rows(sql === NUCLEUS_NATIVE_QUERY ? [row] : []), now);
    expect(result.sources[1].receipts[0]).toMatchObject({ signature: "unknown", chainBinding: "unknown" });
  });
  it("does not claim verification when the scoped lookup cannot find the receipt", async () => {
    vi.stubEnv("NUCLEUS_FIELD_CHAIN_KEY", "native-evidence-test-chain-key");
    const row = nucleus();
    const result = await readVerigateNativeEvidence(owner, async sql =>
      rows(sql === NUCLEUS_NATIVE_QUERY ? [row] : []), now);
    expect(result.sources[1].receipts[0].signature).toBe("unknown");
  });
  it("a failed Pi source does not suppress valid Nucleus evidence", async () => {
    vi.stubEnv("NUCLEUS_FIELD_CHAIN_KEY", "native-evidence-test-chain-key");
    const row = nucleus();
    const result = await readVerigateNativeEvidence(owner, async sql => {
      if (sql === PI_NATIVE_QUERY) throw new Error("missing pi table");
      return rows([row]);
    }, now);
    expect(result.sources[0]).toEqual({ source: "pi_telemetry", state: "unavailable", receipts: [] });
    expect(result.sources[1].receipts[0].signature).toBe("verified");
  });
  it("empty and unavailable are distinct, no legacy writes or unscoped fallback occur", async () => {
    const query = vi.fn(async (_sql: string, values: unknown[]) => {
      expect(values).toEqual([owner]); return rows();
    });
    const result = await readVerigateNativeEvidence(owner, query, now);
    expect(result.sources.every(s => s.state === "available" && s.receipts.length === 0)).toBe(true);
    expect(query).toHaveBeenCalledTimes(2);
    expect(PI_NATIVE_QUERY).toContain("LIMIT 5");
    expect(NUCLEUS_NATIVE_QUERY).toContain("WHERE n.owner_id=$1");
    expect(PI_NATIVE_QUERY).not.toContain("verigate_receipts");
    await expect(readVerigateNativeEvidence("", query, now)).rejects.toThrow("owner_required");
  });
});

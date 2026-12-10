/**
 * Run through scripts/test-with-ephemeral-db.sh. Never writes the real workspace
 * DB: preflight verifies the private cluster marker before creating a schema.
 */
import { generateKeyPairSync, randomUUID, sign } from "node:crypto";
import type { PoolClient } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pool } from "@workspace/db";
import { assertGovernorTestDatabase } from "../../scripts/guardian-governor-test-isolation.js";
import { PI_TELEMETRY_SCHEMA_SQL } from "../lib/piTelemetrySchema.js";
import { receiptSigningPayload, receiptHash } from "./pi-telemetry-evidence.js";
import { readVerigateNativeEvidence } from "./verigateNativeEvidence.js";

describe.runIf(process.env.EPHEMERAL_DATABASE_TESTS === "1")("native VeriGate real PostgreSQL readback", () => {
  let client: PoolClient;
  let created = false;
  const schema = `vg_native_test_${randomUUID().replaceAll("-", "")}`;
  const now = Date.now();
  beforeAll(async () => {
    await assertGovernorTestDatabase(pool);
    client = await pool.connect();
    await client.query(`CREATE SCHEMA ${schema}`);
    created = true;
    await client.query(`SET search_path TO ${schema}`);
    await client.query(PI_TELEMETRY_SCHEMA_SQL);
    // No Nucleus fixtures here: exercise the real join over an empty source.
    await client.query(`
      CREATE TABLE nucleus_field_nodes (node_id text PRIMARY KEY, owner_id text, active boolean,
        current_credential_id text);
      CREATE TABLE nucleus_field_credentials (credential_id text PRIMARY KEY, node_id text, active boolean);
      CREATE TABLE nucleus_field_receipts (receipt_id uuid PRIMARY KEY, node_id text, credential_id text,
        sequence bigint, event_ts timestamptz, created_at timestamptz);
    `);
    for (const owner of ["platform:owner-a", "platform:owner-b"]) {
      const pair = generateKeyPairSync("ed25519", {
        publicKeyEncoding: { type: "spki", format: "pem" },
        privateKeyEncoding: { type: "pkcs8", format: "pem" },
      });
      const internalNode = `internal:${owner}`, internalKey = `key:${owner}`;
      const body = {
        nodeId: "public-node", keyId: "public-key", formatVersion: 1, algorithm: "Ed25519",
        epochSeq: 7, issuedAt: new Date(now - 1000).toISOString(), prevReceiptHash: "GENESIS",
        payload: { role: "sovereign", privateDiagnostic: `private:${owner}` },
      };
      const canonical = receiptSigningPayload(body);
      await client.query(`INSERT INTO pi_telemetry_node_keys
        (key_id,node_id,public_node_id,public_key_id,owner_id,public_key_pem)
        VALUES($1,$2,$3,$4,$5,$6)`,
        [internalKey, internalNode, body.nodeId, body.keyId, owner, pair.publicKey]);
      await client.query(`INSERT INTO pi_telemetry_packets
        (node_id,key_id,owner_id,epoch_seq,payload,receipt_version,issued_at,prev_receipt_hash,
         signature,receipt_hash,crypto_status,accepted,received_at)
        VALUES($1,$2,$3,7,$4,1,$5,'GENESIS',$6,$7,'verified',true,$8)`,
        [internalNode, internalKey, owner, body.payload, body.issuedAt,
          sign(null, Buffer.from(canonical), pair.privateKey).toString("base64"),
          receiptHash(canonical), new Date(now)]);
    }
  });
  afterAll(async () => {
    if (created) await client.query(`DROP SCHEMA ${schema} CASCADE`);
    client?.release();
  });
  const query = (sql: string, values: unknown[]) => client.query(sql, values);
  it("round-trips actual timestamp, JSONB and public/internal identity representations", async () => {
    const result = await readVerigateNativeEvidence("platform:owner-a", query, now);
    expect(result.sources[0].state).toBe("available");
    expect(result.sources[0].receipts).toHaveLength(1);
    expect(result.sources[0].receipts[0]).toMatchObject({
      nodeId: "public-node", credentialId: "public-key", sequence: 7,
      signature: "verified", chainBinding: "genesis", credentialState: "active", recent: true,
    });
    expect(result.sources[1]).toEqual({ source: "nucleus_field", state: "available", receipts: [] });
    expect(JSON.stringify(result)).not.toContain("private:platform");
  });
  it("returns no records for another owner and no anonymous global fallback", async () => {
    const result = await readVerigateNativeEvidence("platform:owner-c", query, now);
    expect(result.sources.every(s => s.state === "available" && s.receipts.length === 0)).toBe(true);
    const second = await readVerigateNativeEvidence("platform:owner-b", query, now);
    expect(second.sources[0].receipts).toHaveLength(1);
    expect(second.sources[0].receipts[0].signature).toBe("verified");
  });
  it("rejects altered retained content without changing enrollment or rewriting a receipt", async () => {
    await client.query(`UPDATE pi_telemetry_packets SET payload='{"role":"tampered"}'::jsonb
      WHERE owner_id='platform:owner-a'`);
    const result = await readVerigateNativeEvidence("platform:owner-a", query, now);
    expect(result.sources[0].receipts[0].signature).toBe("failed");
    expect(result.sources[0].receipts[0].chainBinding).toBe("unknown");
    expect(result.productionAccepted).toBe(false);
  });
});

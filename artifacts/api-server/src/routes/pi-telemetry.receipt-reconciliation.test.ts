import crypto from "node:crypto";
import express from "express";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Server } from "node:http";
import { pool } from "@workspace/db";
import router, { ensurePiTelemetryTables } from "./pi-telemetry.js";
import { signingPayload } from "../../../../scripts/pi-telemetry/pi-fleet-agent.mjs";

const NODE_ID = "pi-reconcile-contract-test";
const KEY_ID = `${NODE_ID}-ed25519`;
const OTHER_KEY_ID = `${NODE_ID}-other-ed25519`;

describe("signed Pi receipt retry reconciliation", () => {
  const app = express().use(express.json()).use("/api", router);
  const keyPair = crypto.generateKeyPairSync("ed25519");
  const otherKeyPair = crypto.generateKeyPairSync("ed25519");
  let server: Server;
  let baseUrl: string;

  function makeReceipt(overrides: Partial<{
    formatVersion: number;
    nodeId: string;
    keyId: string;
    algorithm: string;
    epochSeq: number;
    issuedAt: string;
    payload: Record<string, unknown>;
    prevReceiptHash: string;
  }> = {}) {
    const receipt = {
      formatVersion: 1,
      nodeId: NODE_ID,
      keyId: KEY_ID,
      algorithm: "Ed25519",
      epochSeq: 1,
      issuedAt: new Date().toISOString(),
      payload: { health: "ok", role: "sovereign" },
      prevReceiptHash: "GENESIS",
      ...overrides,
    };
    return {
      ...receipt,
      signature: crypto.sign(
        null,
        Buffer.from(signingPayload(receipt)),
        receipt.keyId === OTHER_KEY_ID ? otherKeyPair.privateKey : keyPair.privateKey,
      ).toString("base64"),
    };
  }

  async function ingest(receipt: ReturnType<typeof makeReceipt>) {
    const response = await fetch(`${baseUrl}/api/telemetry/ingest`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(receipt),
    });
    return { status: response.status, body: await response.json() as Record<string, any> };
  }

  async function startServer() {
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", resolve);
    });
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("test server did not bind a TCP port");
    baseUrl = `http://127.0.0.1:${address.port}`;
  }

  beforeAll(async () => {
    await ensurePiTelemetryTables();
    await pool.query("DELETE FROM pi_telemetry_packets WHERE node_id = $1", [NODE_ID]);
    await pool.query("DELETE FROM pi_telemetry_nodes WHERE node_id = $1", [NODE_ID]);
    await pool.query("DELETE FROM pi_telemetry_node_keys WHERE node_id = $1", [NODE_ID]);
    await pool.query(
      `INSERT INTO pi_telemetry_node_keys (key_id, node_id, public_key_pem, algorithm, status)
       VALUES ($1, $2, $3, 'Ed25519', 'active'), ($4, $2, $5, 'Ed25519', 'active')`,
      [
        KEY_ID,
        NODE_ID,
        keyPair.publicKey.export({ type: "spki", format: "pem" }).toString(),
        OTHER_KEY_ID,
        otherKeyPair.publicKey.export({ type: "spki", format: "pem" }).toString(),
      ],
    );
    await startServer();
  });

  afterAll(async () => {
    await pool.query("DELETE FROM pi_telemetry_packets WHERE node_id = $1", [NODE_ID]);
    await pool.query("DELETE FROM pi_telemetry_nodes WHERE node_id = $1", [NODE_ID]);
    await pool.query("DELETE FROM pi_telemetry_node_keys WHERE node_id = $1", [NODE_ID]);
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  });

  it("recovers delayed contiguous receipts across a server restart without making them appear online", async () => {
    const receipt = makeReceipt({
      issuedAt: new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString(),
    });
    const accepted = await ingest(receipt);
    expect(accepted.status).toBe(200);
    expect(accepted.body.receipt).toMatchObject({
      accepted: true,
      nodeId: NODE_ID,
      epochSeq: 1,
      verification: { status: "verified", method: "Ed25519", keyId: KEY_ID },
    });
    const staleNode = await pool.query(
      "SELECT status FROM pi_telemetry_nodes WHERE node_id = $1",
      [NODE_ID],
    );
    expect(staleNode.rows[0].status).toBe("stale");

    // Simulates Hub commit followed by a lost response/local state commit.
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    await startServer();
    const retry = await ingest(receipt);
    expect(retry.status).toBe(200);
    expect(retry.body.receipt.id).toBe(accepted.body.receipt.id);
    expect(retry.body.receipt.verification).toEqual(accepted.body.receipt.verification);
    expect(retry.body.receipt.receivedAt).toBe(accepted.body.receipt.receivedAt);
    const count = await pool.query(
      "SELECT count(*)::int AS count FROM pi_telemetry_packets WHERE node_id = $1 AND crypto_status = 'verified'",
      [NODE_ID],
    );
    expect(count.rows[0].count).toBe(1);

    expect((await ingest(makeReceipt({ payload: { health: "changed" } }))).status).toBe(409);
    expect((await ingest(makeReceipt({ keyId: OTHER_KEY_ID }))).status).toBe(409);
    expect((await ingest(makeReceipt({ epochSeq: 2 }))).status).toBe(409);

    const next = makeReceipt({
      epochSeq: 2,
      prevReceiptHash: accepted.body.receipt.verification.receiptHash,
    });
    expect((await ingest(next)).status).toBe(200);
    const freshNode = await pool.query(
      "SELECT status FROM pi_telemetry_nodes WHERE node_id = $1",
      [NODE_ID],
    );
    expect(freshNode.rows[0].status).toBe("online");
    expect((await ingest(receipt)).status).toBe(409);

    const invalidSignature = { ...receipt, signature: `${receipt.signature.slice(0, -4)}AAAA` };
    expect((await ingest(invalidSignature)).status).toBe(403);
    expect((await ingest(makeReceipt({
      issuedAt: new Date(Date.now() + 6 * 60 * 1000).toISOString(),
    }))).status).toBe(422);

    await pool.query("UPDATE pi_telemetry_node_keys SET status = 'revoked', revoked_at = NOW() WHERE key_id = $1", [KEY_ID]);
    expect((await ingest(receipt)).status).toBe(403);
  });
});
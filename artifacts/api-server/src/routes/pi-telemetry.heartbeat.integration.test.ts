import express from "express";
import type { Server } from "node:http";
import { pool } from "@workspace/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import router, { ensurePiTelemetryTables } from "./pi-telemetry.js";

const PI1_NODE_ID = "GP-Pi1-telemetry-contract-test";
const PI2_NODE_ID = "GP-Pi2-telemetry-contract-test";
const PI1_KEY = "pi1-telemetry-contract-key";
const PI2_KEY = "pi2-telemetry-contract-key";

describe("Sovereign Pi telemetry heartbeat receive contract", () => {
  const app = express().use(express.json()).use("/api", router);
  const originalKojieKey = process.env.KOJIE_API_KEY;
  const originalPentestKey = process.env.PENTEST_API_KEY;
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    process.env.KOJIE_API_KEY = PI1_KEY;
    process.env.PENTEST_API_KEY = PI2_KEY;
    await ensurePiTelemetryTables();
    await pool.query(
      "DELETE FROM pi_telemetry_packets WHERE node_id = ANY($1::text[])",
      [[PI1_NODE_ID, PI2_NODE_ID]],
    );
    await pool.query(
      "DELETE FROM pi_telemetry_nodes WHERE node_id = ANY($1::text[])",
      [[PI1_NODE_ID, PI2_NODE_ID]],
    );
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", resolve);
    });
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("test server did not bind a TCP port");
    }
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await pool.query(
      "DELETE FROM pi_telemetry_packets WHERE node_id = ANY($1::text[])",
      [[PI1_NODE_ID, PI2_NODE_ID]],
    );
    await pool.query(
      "DELETE FROM pi_telemetry_nodes WHERE node_id = ANY($1::text[])",
      [[PI1_NODE_ID, PI2_NODE_ID]],
    );
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    if (originalKojieKey === undefined) delete process.env.KOJIE_API_KEY;
    else process.env.KOJIE_API_KEY = originalKojieKey;
    if (originalPentestKey === undefined) delete process.env.PENTEST_API_KEY;
    else process.env.PENTEST_API_KEY = originalPentestKey;
  });

  it.each([
    {
      name: "Pi 1",
      nodeId: PI1_NODE_ID,
      ipAddress: "10.0.0.3",
      receiptType: "GHUB-CR",
      bearer: PI1_KEY,
    },
    {
      name: "Pi 2",
      nodeId: PI2_NODE_ID,
      ipAddress: "10.0.0.4",
      receiptType: "PTEX-CR",
      bearer: PI2_KEY,
    },
  ])(
    "accepts and persists an authenticated $name heartbeat",
    async ({ nodeId, ipAddress, receiptType, bearer }) => {
      const response = await fetch(`${baseUrl}/api/pi-telemetry/heartbeat`, {
        method: "POST",
        headers: {
          authorization: `Bearer ${bearer}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          nodeId,
          receiptType,
          epochSeq: 1,
          ipAddress,
          payload: { status: "ready", telemetryContract: true },
        }),
      });
      const body = await response.json() as {
        ok?: boolean;
        receipt?: { nodeId?: string; receiptType?: string; crtaHash?: string };
      };

      expect(response.status).toBe(200);
      expect(body).toMatchObject({
        ok: true,
        receipt: { nodeId, receiptType },
      });
      expect(body.receipt?.crtaHash).toMatch(/^[a-f0-9]{64}$/);

      const nodeResult = await pool.query(
        `SELECT node_id, status, ip_address
           FROM pi_telemetry_nodes
          WHERE node_id = $1`,
        [nodeId],
      );
      expect(nodeResult.rows[0]).toMatchObject({
        node_id: nodeId,
        status: "online",
        ip_address: ipAddress,
      });

      const packetResult = await pool.query(
        `SELECT accepted, verified, crypto_status, crypto_error, payload
           FROM pi_telemetry_packets
          WHERE node_id = $1
          ORDER BY received_at DESC
          LIMIT 1`,
        [nodeId],
      );
      expect(packetResult.rows[0]).toMatchObject({
        accepted: true,
        verified: false,
        crypto_status: "legacy",
        crypto_error: "shared_bearer_authenticated_not_node_signature_verified",
      });
      const storedPayload = typeof packetResult.rows[0].payload === "string"
        ? JSON.parse(packetResult.rows[0].payload)
        : packetResult.rows[0].payload;
      expect(storedPayload).toMatchObject({
        status: "ready",
        telemetryContract: true,
        receiptType,
      });
    },
  );

  it("rejects a telemetry write without a machine credential", async () => {
    const response = await fetch(`${baseUrl}/api/pi-telemetry/heartbeat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        nodeId: PI1_NODE_ID,
        receiptType: "GHUB-CR",
        payload: { status: "forged" },
      }),
    });

    expect(response.status).toBe(401);
  });
});
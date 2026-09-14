import express from "express";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Server } from "node:http";
import { pool } from "@workspace/db";
import router, { ensurePiTelemetryTables } from "./pi-telemetry.js";

const NODE_ID = "GP-Edge-contract-test";
const TEST_KEY = "edge-heartbeat-contract-key";

describe("Mac Mini Edge Server heartbeat", () => {
  const app = express().use(express.json()).use("/api", router);
  const originalKey = process.env.KOJIE_API_KEY;
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    process.env.KOJIE_API_KEY = TEST_KEY;
    await ensurePiTelemetryTables();
    await pool.query("DELETE FROM pi_telemetry_nodes WHERE node_id = $1", [NODE_ID]);
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", resolve);
    });
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("test server did not bind a TCP port");
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await pool.query("DELETE FROM pi_telemetry_nodes WHERE node_id = $1", [NODE_ID]);
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    if (originalKey === undefined) delete process.env.KOJIE_API_KEY;
    else process.env.KOJIE_API_KEY = originalKey;
  });

  it("rejects an unauthenticated beacon", async () => {
    const response = await fetch(`${baseUrl}/api/telemetry/edge-heartbeat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ nodeId: NODE_ID, role: "edge", edgePort: "8090" }),
    });

    expect(response.status).toBe(401);
  });

  it("registers the installer beacon as an online Edge AI Server", async () => {
    const response = await fetch(`${baseUrl}/api/telemetry/edge-heartbeat`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": TEST_KEY,
      },
      body: JSON.stringify({ nodeId: NODE_ID, role: "edge", edgePort: "8090", ts: new Date().toISOString() }),
    });
    const body = await response.json() as { node: Record<string, unknown> };

    expect(response.status).toBe(200);
    expect(body.node).toMatchObject({
      nodeId: NODE_ID,
      role: "edge",
      status: "online",
      edgePort: 8090,
    });

    const result = await pool.query(
      "SELECT role, label, status, last_seen FROM pi_telemetry_nodes WHERE node_id = $1",
      [NODE_ID],
    );
    expect(result.rows[0]).toMatchObject({
      role: "edge",
      status: "online",
    });
    expect(result.rows[0].label).toContain("Edge AI Server");
    expect(result.rows[0].last_seen).toBeTruthy();
  });
});
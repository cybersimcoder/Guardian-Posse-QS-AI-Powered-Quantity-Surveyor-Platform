import express from "express";
import crypto from "crypto";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db, fpeProjects, pool } from "@workspace/db";
import { generateToken } from "../middleware/security.js";
import { ensurePiTelemetryTables } from "./pi-telemetry.js";
import { fpeHarvestDemoRouter } from "./fpe-harvest-demo.js";

describe("FPE-HARVEST-Pi governed demo controls", () => {
  let server: Server;
  let baseUrl = "";
  let projectId = 0;
  const nonce = crypto.randomUUID().slice(0, 8);
  const nodeId = `harvest-demo-${nonce}`;
  const keyId = `harvest-demo-key-${nonce}`;
  const legacyNodeId = `harvest-legacy-${nonce}`;
  const adminToken = generateToken("operator@example.test", true);

  async function request(path: string, init: RequestInit = {}) {
    return fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
        ...init.headers,
      },
    });
  }

  beforeAll(async () => {
    await ensurePiTelemetryTables();
    const [project] = await db.insert(fpeProjects).values({
      name: `FPE-HARVEST test ${nonce}`,
      status: "active",
    }).returning();
    projectId = project.id;
    await pool.query(
      `INSERT INTO pi_telemetry_nodes (node_id, role, label, status, last_verified_at)
       VALUES ($1, 'field', 'FPE-HARVEST test node', 'online', NOW())`,
      [nodeId],
    );
    await pool.query(
      `INSERT INTO pi_telemetry_node_keys (key_id, node_id, public_key_pem, algorithm, status)
       VALUES ($1, $2, 'test-only-key', 'Ed25519', 'active')`,
      [keyId, nodeId],
    );
    await pool.query(
      `INSERT INTO pi_telemetry_nodes (node_id, role, label, status)
       VALUES ($1, 'field', 'legacy FPE-HARVEST test node', 'online')`,
      [legacyNodeId],
    );

    const app = express();
    app.use(express.json());
    app.use(fpeHarvestDemoRouter);
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => resolve());
    });
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("test server did not bind");
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await db.delete(fpeProjects).where(eq(fpeProjects.id, projectId));
    await pool.query("DELETE FROM pi_telemetry_node_keys WHERE key_id = $1", [keyId]);
    await pool.query("DELETE FROM pi_telemetry_nodes WHERE node_id = ANY($1::text[])", [[nodeId, legacyNodeId]]);
  });

  it("requires a verified administrator for action requests", async () => {
    const response = await fetch(`${baseUrl}/fpe/harvest-demo/projects/${projectId}/actions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nodeId, action: "start_collection", reason: "test" }),
    });
    expect(response.status).toBe(401);
  });

  it("rejects legacy unsigned telemetry from the launch-ready path", async () => {
    const response = await request(`/fpe/harvest-demo/projects/${projectId}/actions`, {
      method: "POST",
      body: JSON.stringify({ nodeId: legacyNodeId, action: "start_collection", reason: "legacy rejection test" }),
    });
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: "node_not_launch_ready" });
  });

  it("records approval, snapshot evidence, denial, and prevents replay", async () => {
    const startResponse = await request(`/fpe/harvest-demo/projects/${projectId}/actions`, {
      method: "POST",
      body: JSON.stringify({ nodeId, action: "start_collection", reason: "operator-controlled demonstration start" }),
    });
    expect(startResponse.status).toBe(201);
    const start = await startResponse.json() as { action: { id: number; status: string; requestReceipt: string } };
    expect(start.action.status).toBe("pending");
    expect(start.action.requestReceipt).toContain("FPE-HARVEST-REQUEST:");

    const approval = await request(`/fpe/harvest-demo/actions/${start.action.id}/decision`, {
      method: "POST",
      body: JSON.stringify({ decision: "approved", reason: "human approval for simulated demo state" }),
    });
    expect(approval.status).toBe(200);
    expect(await approval.json()).toMatchObject({ action: { status: "approved", decision: "approved" } });

    const replay = await request(`/fpe/harvest-demo/actions/${start.action.id}/decision`, {
      method: "POST",
      body: JSON.stringify({ decision: "approved", reason: "replay must fail" }),
    });
    expect(replay.status).toBe(409);

    const snapshotRequest = await request(`/fpe/harvest-demo/projects/${projectId}/actions`, {
      method: "POST",
      body: JSON.stringify({ nodeId, action: "request_sanitized_snapshot", reason: "need minimized advisory context" }),
    });
    const snapshotAction = await snapshotRequest.json() as { action: { id: number } };
    const snapshotApproval = await request(`/fpe/harvest-demo/actions/${snapshotAction.action.id}/decision`, {
      method: "POST",
      body: JSON.stringify({ decision: "approved", reason: "human approved sanitized evidence only" }),
    });
    expect(snapshotApproval.status).toBe(200);
    expect(await snapshotApproval.json()).toMatchObject({ snapshot: { receipt: expect.stringContaining("FPE-HARVEST-SNAPSHOT:") } });

    const pauseRequest = await request(`/fpe/harvest-demo/projects/${projectId}/actions`, {
      method: "POST",
      body: JSON.stringify({ nodeId, action: "pause_collection", reason: "demonstrate denial record" }),
    });
    const pauseAction = await pauseRequest.json() as { action: { id: number } };
    const denial = await request(`/fpe/harvest-demo/actions/${pauseAction.action.id}/decision`, {
      method: "POST",
      body: JSON.stringify({ decision: "denied", reason: "operator declined demo pause" }),
    });
    expect(denial.status).toBe(200);
    expect(await denial.json()).toMatchObject({ action: { status: "denied", decision: "denied" } });
  });

  it("blocks a node once its active Ed25519 key is revoked", async () => {
    await pool.query("UPDATE pi_telemetry_node_keys SET status = 'revoked', revoked_at = NOW() WHERE key_id = $1", [keyId]);
    const response = await request(`/fpe/harvest-demo/projects/${projectId}/actions`, {
      method: "POST",
      body: JSON.stringify({ nodeId, action: "run_governance_analysis", reason: "revocation test" }),
    });
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: "node_not_launch_ready" });
  });
});
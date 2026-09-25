import crypto from "node:crypto";
import express from "express";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pool } from "@workspace/db";
import { generateToken } from "../middleware/security.js";
import router, { ensurePiTelemetryTables } from "./pi-telemetry.js";

const NODE_ID = "pi2-enrollment-retry-contract-test";
const KEY_ID = `${NODE_ID}-ed25519`;
const ADMIN_TOKEN = generateToken("pi2-enrollment-test@example.test", true);
const previousScopeMode = process.env.PI_TELEMETRY_SCOPE_MODE;
const previousDeploymentId = process.env.PI_TELEMETRY_DEPLOYMENT_ID;

describe("PI2 enrollment retry recovery and ticket status", () => {
  const app = express().use(express.json()).use("/api", router);
  const keyPair = crypto.generateKeyPairSync("ed25519");
  const otherKeyPair = crypto.generateKeyPairSync("ed25519");
  const publicKeyPem = keyPair.publicKey.export({ type: "spki", format: "pem" }).toString();
  const otherPublicKeyPem = otherKeyPair.publicKey.export({ type: "spki", format: "pem" }).toString();
  let server: Server;
  let baseUrl: string;

  async function request(
    path: string,
    options: { method?: string; body?: object; authorization?: string } = {},
  ) {
    const response = await fetch(`${baseUrl}/api${path}`, {
      method: options.method ?? "GET",
      headers: {
        ...(options.body ? { "content-type": "application/json" } : {}),
        ...(options.authorization ? { authorization: options.authorization } : {}),
      },
      ...(options.body ? { body: JSON.stringify(options.body) } : {}),
    });
    return { status: response.status, body: await response.json() as Record<string, any> };
  }

  async function issueTicket() {
    const result = await request("/telemetry/pi2/bootstrap-tokens", {
      method: "POST",
      body: { nodeId: NODE_ID },
      authorization: `Bearer ${ADMIN_TOKEN}`,
    });
    expect(result.status).toBe(201);
    return result.body as {
      ticketId: string;
      nodeId: string;
      enrollmentToken: string;
      issuedAt: string;
      expiresAt: string;
    };
  }

  async function enroll(
    ticket: string,
    body: { nodeId?: string; keyId?: string; publicKeyPem?: string } = {},
  ) {
    return request("/telemetry/pi2/enroll", {
      method: "POST",
      authorization: `Bearer ${ticket}`,
      body: {
        nodeId: NODE_ID,
        keyId: KEY_ID,
        publicKeyPem,
        ...body,
      },
    });
  }

  async function status(ticketId: string) {
    return request(`/telemetry/pi2/bootstrap-tokens/${ticketId}/status`, {
      authorization: `Bearer ${ADMIN_TOKEN}`,
    });
  }

  beforeAll(async () => {
    process.env.PI_TELEMETRY_SCOPE_MODE = "single-tenant";
    process.env.PI_TELEMETRY_DEPLOYMENT_ID = "pi2-enrollment-integration";
    await ensurePiTelemetryTables();
    await pool.query("DELETE FROM pi_telemetry_bootstrap_tokens WHERE node_id = $1", [NODE_ID]);
    await pool.query(
      "DELETE FROM pi_telemetry_node_keys WHERE node_id = $1 OR public_node_id = $1",
      [NODE_ID],
    );
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", resolve);
    });
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("test server did not bind a TCP port");
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await pool.query("DELETE FROM pi_telemetry_bootstrap_tokens WHERE node_id = $1", [NODE_ID]);
    await pool.query(
      "DELETE FROM pi_telemetry_node_keys WHERE node_id = $1 OR public_node_id = $1",
      [NODE_ID],
    );
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
    if (previousScopeMode === undefined) delete process.env.PI_TELEMETRY_SCOPE_MODE;
    else process.env.PI_TELEMETRY_SCOPE_MODE = previousScopeMode;
    if (previousDeploymentId === undefined) delete process.env.PI_TELEMETRY_DEPLOYMENT_ID;
    else process.env.PI_TELEMETRY_DEPLOYMENT_ID = previousDeploymentId;
  });

  it("recovers only the exact active key and reports ticket-bound status without the secret", async () => {
    expect((await status("unknown-pi2-ticket")).status).toBe(404);
    expect((await request(`/telemetry/pi2/bootstrap-tokens/unknown-pi2-ticket/status`)).status).toBe(401);

    const firstTicket = await issueTicket();
    expect(firstTicket.ticketId).toBeTruthy();
    expect(Number.isFinite(Date.parse(firstTicket.issuedAt))).toBe(true);
    const unconsumed = await status(firstTicket.ticketId);
    expect(unconsumed.status).toBe(200);
    expect(unconsumed.body).toMatchObject({
      ticketId: firstTicket.ticketId,
      nodeId: NODE_ID,
      consumedAt: null,
      enrolledKeyId: null,
    });
    expect(unconsumed.body).not.toHaveProperty("token");
    expect(unconsumed.body).not.toHaveProperty("tokenHash");
    expect(JSON.stringify(unconsumed.body)).not.toContain(firstTicket.enrollmentToken);

    const initial = await enroll(firstTicket.enrollmentToken);
    expect(initial.status).toBe(201);
    expect(initial.body.key).toMatchObject({ keyId: KEY_ID, nodeId: NODE_ID, status: "active" });

    const retry = await enroll(firstTicket.enrollmentToken);
    expect(retry.status).toBe(200);
    expect(retry.body.key).toMatchObject({ keyId: KEY_ID, nodeId: NODE_ID, status: "active" });
    expect((await enroll(firstTicket.enrollmentToken, { keyId: `${NODE_ID}-other` })).status).toBe(409);
    expect((await enroll(firstTicket.enrollmentToken, { publicKeyPem: otherPublicKeyPem })).status).toBe(409);
    expect((await enroll(firstTicket.enrollmentToken, { publicKeyPem: `${publicKeyPem}\n` })).status).toBe(409);
    expect((await enroll(firstTicket.enrollmentToken, { nodeId: `${NODE_ID}-other` })).status).toBe(403);

    const consumedStatus = await status(firstTicket.ticketId);
    expect(consumedStatus.status).toBe(200);
    expect(consumedStatus.body).toMatchObject({
      nodeId: NODE_ID,
      enrolledKeyId: KEY_ID,
    });
    expect(consumedStatus.body.consumedAt).toBeTruthy();

    const replacementTicket = await issueTicket();
    const replacementRetry = await enroll(replacementTicket.enrollmentToken);
    expect(replacementRetry.status).toBe(200);
    expect((await status(replacementTicket.ticketId)).body.enrolledKeyId).toBe(KEY_ID);

    const mismatchedReplacement = await issueTicket();
    expect((await enroll(mismatchedReplacement.enrollmentToken, {
      publicKeyPem: otherPublicKeyPem,
    })).status).toBe(409);
    expect((await status(mismatchedReplacement.ticketId)).body).toMatchObject({
      consumedAt: null,
      enrolledKeyId: null,
    });

    const expiredTicket = await issueTicket();
    await pool.query(
      "UPDATE pi_telemetry_bootstrap_tokens SET expires_at = NOW() - INTERVAL '1 minute' WHERE token_id = $1",
      [expiredTicket.ticketId],
    );
    expect((await enroll(expiredTicket.enrollmentToken)).status).toBe(403);
    expect((await status(expiredTicket.ticketId)).body).toMatchObject({
      consumedAt: null,
      enrolledKeyId: null,
    });
  });
});
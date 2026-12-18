import { describe, it, expect, beforeAll, afterAll } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { pool } from "@workspace/db";
import { createPi1GovernanceTrailRouter } from "./pi1-governance-trail.js";
import { createNucleusPipelineControlRouter } from "./nucleus-pipeline-control.js";
import { signHubAck, verifyHubAck, getHubAckKeyMaterial } from "../lib/hubAckSigner.js";
import { generatePlatformToken } from "../middleware/security.js";

const TEST_USER_ID = `test-pi1-trail-${Date.now()}`;
const TEST_OWNER = `platform:${TEST_USER_ID}`;
const TEST_EMAIL = "pi1-trail-test@guardianposse.local";
const AUTH_HEADER = `Bearer ${generatePlatformToken(TEST_USER_ID, TEST_EMAIL, "Pi 1 Operator", "admin")}`;

let server: http.Server;
let baseUrl: string;

describe("Pi 1 governance trail & Hub-signed acknowledgements", () => {
  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use("/api", createNucleusPipelineControlRouter());
    app.use("/api", createPi1GovernanceTrailRouter());
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await pool.query("DELETE FROM pi1_operator_assignments WHERE owner_id = $1", [TEST_OWNER]).catch(() => {});
    await pool.query("DELETE FROM nucleus_pipeline_control_history WHERE owner_id = $1", [TEST_OWNER]).catch(() => {});
    await pool.query("DELETE FROM nucleus_pipeline_controls WHERE owner_id = $1", [TEST_OWNER]).catch(() => {});
  });

  it("exposes Ed25519 Hub acknowledgement public key and signs/verifies ack envelopes fail-closed", async () => {
    const res = await fetch(`${baseUrl}/api/telemetry/hub-ack-key`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.schema).toBe("gp.hub.ack-key.v1");
    expect(body.algorithm).toBe("Ed25519");
    expect(typeof body.publicKeyPem).toBe("string");
    expect(body.fingerprint).toMatch(/^[a-f0-9]{64}$/);

    const ack = signHubAck({
      nodeId: "pi1-sovereign",
      epochSeq: 42,
      receiptHash: "a".repeat(64),
      accepted: true,
      verifiedAt: "2026-12-16T20:00:00.000Z",
      desiredPipelineMode: {
        mode: "passthrough",
        source: "fleet_master",
        receiptHash: "b".repeat(64),
        updatedAt: "2026-12-16T20:00:00.000Z",
      },
      nucleusRestoredSha256: null,
    });
    expect(verifyHubAck(ack, getHubAckKeyMaterial().publicKeyPem)).toBe(true);

    // Tampered mode must fail verification
    const tampered = {
      ...ack,
      payload: {
        ...ack.payload,
        desiredPipelineMode: { ...ack.payload.desiredPipelineMode!, mode: "off" },
      },
    };
    expect(verifyHubAck(tampered, getHubAckKeyMaterial().publicKeyPem)).toBe(false);
  });

  it("records explicit operator-bound Pi 1 assignment and joins policy + human review in the governance trail", async () => {
    // 1. Assign Pi 1 explicitly
    const assignRes = await fetch(`${baseUrl}/api/telemetry/pi1-governance-trail/assignment`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: AUTH_HEADER },
      body: JSON.stringify({
        nodeId: "pi1-sovereign-lab",
        keyId: "pi1-key-01",
        operatorLabel: "Lab Sovereign Pi 1",
        notes: "Direct Ethernet to Mac Hub",
      }),
    });
    expect(assignRes.status).toBe(200);
    const assignBody = await assignRes.json();
    expect(assignBody.ok).toBe(true);
    expect(assignBody.assignment.confirmed).toBe(true);
    expect(assignBody.assignment.assignmentDigest).toMatch(/^[a-f0-9]{64}$/);

    // 2. Record an operator Master Switch decision (creates policy + human review history)
    const switchRes = await fetch(`${baseUrl}/api/nucleus/pipeline-control`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Authorization: AUTH_HEADER },
      body: JSON.stringify({
        targetId: "pi1-sovereign-lab",
        mode: "passthrough",
        reason: "Operator audit verification of raw Pi 1 telemetry",
      }),
    });
    expect(switchRes.status).toBe(200);

    // 3. Query the end-to-end governance trail
    const trailRes = await fetch(`${baseUrl}/api/telemetry/pi1-governance-trail/mine`, {
      headers: { Authorization: AUTH_HEADER },
    });
    expect(trailRes.status).toBe(200);
    const trail = await trailRes.json();

    expect(trail.assignment?.confirmed).toBe(true);
    expect(trail.assignment?.nodeId).toBe("pi1-sovereign-lab");
    expect(trail.policyEvaluation?.mode).toBe("passthrough");
    expect(trail.policyEvaluation?.source).toBe("node_override");
    expect(trail.governanceDecision?.status).toBe("recorded");
    expect(trail.humanReview?.status).toBe("attested");
    expect(trail.humanReview?.reviewer).toBe(TEST_OWNER);
    expect(trail.humanReview?.reason).toContain("Operator audit verification");
  });
});

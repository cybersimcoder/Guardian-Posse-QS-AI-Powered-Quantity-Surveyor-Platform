import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { Pool } from "pg";
import quadradisicGovernorRouter from "./quadradisic-governor.js";
import { QUADRADISIC_POLICY_VERSION } from "../lib/quadradisic-governor.js";

const enabled = process.env.EPHEMERAL_DATABASE_TESTS === "1" && Boolean(process.env.DATABASE_URL);
const suite = enabled ? describe : describe.skip;

suite("quadradisic governor — disposable Postgres integration", () => {
  let server: http.Server;
  let baseUrl = "";
  let pool: Pool;

  beforeAll(async () => {
    process.env.AUDIT_SIGNING_KEY = "quadradisic-integration-signing-key-not-for-production";
    process.env.AUDIT_SIGNING_KEY_ID = "quadradisic-integration-v1";
    pool = new Pool({ connectionString: process.env.DATABASE_URL });

    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      (req as express.Request & { verifiedEmail: string }).verifiedEmail = "integration-operator@example.test";
      next();
    });
    app.use("/api/quadradisic", quadradisicGovernorRouter);
    server = http.createServer(app);
    await new Promise<void>((resolve, reject) => {
      server.listen(0, "127.0.0.1", resolve);
      server.on("error", reject);
    });
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await pool.end();
  });

  const request = {
    requestId: "qgx-ephemeral-route-001",
    actionType: "compliance-analysis",
    modelScope: "ephemeral-integration-model",
    target: "ephemeral-evidence-target",
    inputDigest: "d".repeat(64),
    selectedTier: "cuda",
    resourceBudget: "hpc-node",
    policyVersion: QUADRADISIC_POLICY_VERSION,
  };

  async function post(body: typeof request) {
    return fetch(`${baseUrl}/api/quadradisic/govern`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  it("persists a keyed four-vote decision, replays it idempotently, and exports it", async () => {
    const first = await post(request);
    const firstBody = await first.json();
    expect(first.status).toBe(200);
    expect(firstBody).toMatchObject({
      authorized: true,
      replayed: false,
      decision: { quorum: 4, requiredQuorum: 4 },
      receipt: {
        integrity: {
          keyed: true,
          alg: "HMAC-SHA384",
        },
      },
      chainVerification: { valid: true, truncated: false },
      offlineVerification: { valid: true, fresh: true },
    });

    const persisted = await pool.query(
      `SELECT metadata
         FROM qs_audit_logs
        WHERE metadata->'governance'->>'actionId' = $1
        ORDER BY id ASC`,
      [firstBody.actionId],
    );
    expect(persisted.rows).toHaveLength(2);
    expect(persisted.rows[1].metadata.governance.context.quadradisic.votes).toHaveLength(4);
    expect(JSON.stringify(persisted.rows)).not.toContain("prompt");

    const replay = await post(request);
    expect(await replay.json()).toMatchObject({
      authorized: true,
      replayed: true,
      actionId: firstBody.actionId,
    });

    const countAfterReplay = await pool.query(
      `SELECT COUNT(*)::int AS count
         FROM qs_audit_logs
        WHERE metadata->'governance'->>'actionId' = $1`,
      [firstBody.actionId],
    );
    expect(countAfterReplay.rows[0].count).toBe(2);

    const mismatch = await post({
      ...request,
      target: "different-evidence-target",
    });
    expect(mismatch.status).toBe(409);

    const exported = await fetch(
      `${baseUrl}/api/quadradisic/receipt/${firstBody.receipt.rowId}/export`,
    );
    expect(exported.status).toBe(200);
    expect(exported.headers.get("content-disposition")).toContain("attachment");
    expect(await exported.json()).toMatchObject({
      exportFormat: "guardian-quadradisic-receipt-v1",
      offlineVerification: { valid: true },
      chainVerification: { valid: true },
    });
  });
});
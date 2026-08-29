import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { Pool } from "pg";
import quadradisicGovernorRouter from "./quadradisic-governor.js";
import aiGovernerGovernanceRouter from "./ai-governer-governance.js";
import { appendGovernanceAction, verifyGovernanceChain } from "../lib/governance-action.js";
import { buildQuadradisicDecision } from "../lib/quadradisic-governor.js";
import { QUADRADISIC_POLICY_VERSION } from "../lib/quadradisic-governor.js";

const enabled = process.env.EPHEMERAL_DATABASE_TESTS === "1" && Boolean(process.env.DATABASE_URL);
const suite = enabled ? describe : describe.skip;

suite("quadradisic governor — disposable Postgres integration", () => {
  let server: http.Server;
  let baseUrl = "";
  let pool: Pool;
  let activeActor = "integration-operator@example.test";

  beforeAll(async () => {
    process.env.AUDIT_SIGNING_KEY = "quadradisic-integration-signing-key-not-for-production";
    process.env.AUDIT_SIGNING_KEY_ID = "quadradisic-integration-v1";
    pool = new Pool({ connectionString: process.env.DATABASE_URL });

    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      (req as express.Request & { verifiedEmail: string }).verifiedEmail = activeActor;
      next();
    });
    app.use("/api/quadradisic", quadradisicGovernorRouter);
    app.use("/api", aiGovernerGovernanceRouter);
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

  async function readJson(response: Response, label: string) {
    const text = await response.text();
    try {
      return JSON.parse(text);
    } catch {
      throw new Error(`${label} returned ${response.status} ${response.headers.get("content-type")}: ${text.slice(0, 80)}`);
    }
  }

  it("persists a keyed four-vote decision, replays it idempotently, and exports it", async () => {
    const first = await post(request);
    const firstBody = await readJson(first, "first declaration");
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
    expect(await readJson(replay, "replay declaration")).toMatchObject({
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
    expect(await readJson(exported, "receipt export")).toMatchObject({
      exportFormat: "guardian-quadradisic-receipt-v1",
      offlineVerification: { valid: true },
      chainVerification: { valid: true },
    });

    activeActor = "different-operator@example.test";
    expect((await post(request)).status).toBe(403);
    expect((await fetch(`${baseUrl}/api/quadradisic/receipt/${firstBody.receipt.rowId}/export`)).status).toBe(403);
    activeActor = "integration-operator@example.test";

    const interrupted = {
      ...request,
      requestId: "qgx-ephemeral-partial-001",
      target: "interrupted-declaration-target",
    };
    const interruptedDecision = buildQuadradisicDecision(
      interrupted,
      activeActor,
      true,
      new Date(),
    );
    await appendGovernanceAction({
      actionId: `qgx-${(await import("node:crypto")).createHash("sha256").update(interrupted.requestId).digest("hex").slice(0, 32)}`,
      requestId: interrupted.requestId,
      agent: "quadradisic-governor",
      actor: activeActor,
      actionType: "quadradisic.execution.declaration",
      target: interrupted.target,
      phase: "request",
      decision: "pending",
      outcome: "requested",
      approvalRequired: true,
      approvalSatisfied: false,
      payloadHashes: {
        input: interrupted.inputDigest,
        logicalRequest: interruptedDecision.logicalRequestDigest,
        tierAttestation: interruptedDecision.tierAttestationDigest,
        decision: interruptedDecision.decisionDigest,
        receipt: interruptedDecision.receiptDigest,
      },
      evidenceHashes: [interrupted.inputDigest],
      receiptIds: [`QGX-REQUEST:${interrupted.requestId}`],
      context: { quadradisic: { schema: interruptedDecision.schema, kind: "request", request: interrupted } },
    });
    const recovered = await post(interrupted);
    expect(await readJson(recovered, "recovered declaration")).toMatchObject({ authorized: true, replayed: false });
    const recoveredCount = await pool.query(
      `SELECT COUNT(*)::int AS count FROM qs_audit_logs
        WHERE metadata->'governance'->>'requestId' IN ($1, $2)`,
      [interrupted.requestId, `${interrupted.requestId}:authorization`],
    );
    expect(recoveredCount.rows[0].count).toBe(2);

    const concurrentBodies = Array.from({ length: 6 }, (_, index) => ({
      ...request,
      requestId: `qgx-ephemeral-concurrent-${index}`,
      target: `concurrent-target-${index}`,
    }));
    const concurrentResponses = await Promise.all(concurrentBodies.map(post));
    expect(concurrentResponses.every((response) => response.status === 200)).toBe(true);
    expect((await verifyGovernanceChain()).valid).toBe(true);

    const feedResponse = await fetch(`${baseUrl}/api/ai-governer/governance-feed`);
    const feedBody = await readJson(feedResponse, "governance feed");
    expect(feedBody.quadradisicDecisions.length).toBeGreaterThan(0);
    const feedText = JSON.stringify(feedBody.quadradisicDecisions);
    expect(feedText).not.toContain("ephemeral-evidence-target");
    expect(feedText).not.toContain("qgx-ephemeral-route-001");
  });
});
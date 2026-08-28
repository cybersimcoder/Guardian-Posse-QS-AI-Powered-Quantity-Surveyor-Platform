import { afterAll, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import {
  digest,
  mezaCandidateBindingDigest,
} from "../services/gpMeza2124Shared.js";

vi.mock("../middleware/security.js", () => ({
  requireApiKey: (
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) => {
    if (req.headers["x-api-key"] !== "test-key") {
      return res.status(401).json({ error: "Unauthorized" });
    }
    next();
  },
}));

let server: http.Server;
let baseUrl: string;
const ready = import("./gp-meza-21-24.js").then((mod) => {
  const app = express();
  app.use(express.json());
  app.use(mod.gpMeza2124Router);
  server = http.createServer(app);
  return new Promise<void>((resolve, reject) => {
    server.listen(0, "127.0.0.1", () => {
      baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      resolve();
    });
    server.on("error", reject);
  });
});

afterAll(async () => {
  await ready.catch(() => {});
  await new Promise<void>((resolve, reject) =>
    server?.close((error) => (error ? reject(error) : resolve())),
  );
});

async function request(
  method: string,
  path: string,
  body?: unknown,
  authenticated = false,
) {
  await ready;
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(authenticated ? { "x-api-key": "test-key" } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return {
    status: response.status,
    body: await response.json() as Record<string, any>,
  };
}

describe("GP-MEZA-21/24 live routes", () => {
  it("serves the deterministic proof without mutation credentials", async () => {
    const response = await request("GET", "/gp-rtos/meza-21-24/proof");
    expect(response.status).toBe(200);
    expect(response.body.schema).toBe("gp-meza-21-24-proof/v1");
    expect(response.body.invariants.everyDecisionClassCovered).toBe(true);
    expect(response.body.targetExecution).toBe(false);
  });

  it("protects all mutation routes with the API key gate", async () => {
    for (const path of [
      "/gp-rtos/meza-21/path",
      "/gp-rtos/meza-22/select",
      "/gp-rtos/meza-23/reconcile",
      "/gp-rtos/meza-24/issue",
      "/gp-rtos/meza-24/transfer",
      "/gp-rtos/meza-24/revoke",
      "/gp-rtos/meza-24/close",
    ]) {
      expect((await request("POST", path, {})).status).toBe(401);
    }
  });

  it("passes typed path provenance into egress without transferring authority", async () => {
    const now = Date.now();
    const path = await request(
      "POST",
      "/gp-rtos/meza-21/path",
      {
        pathId: "route-path",
        scope: "scope-a",
        declaredPath: ["a", "b"],
        observedPath: ["a", "b"],
        nodes: [
          { nodeId: "a", interfaceId: "if-a", scope: "scope-a" },
          { nodeId: "b", interfaceId: "if-b", scope: "scope-a" },
        ],
        policyEdges: [{
          edgeId: "ab",
          fromNodeId: "a",
          toNodeId: "b",
          policyId: "policy-ab",
          allowed: true,
        }],
        observationWindow: { startMs: now - 1_000, endMs: now + 1_000 },
        observedAtMs: now,
        observationComplete: true,
        predecessorDigest: digest("route-predecessor"),
        candidateBindingDigest: mezaCandidateBindingDigest("GP-MEZA-21"),
      },
      true,
    );
    expect(path.status).toBe(200);
    expect(path.body.result.decision).toBe("ACCEPTED");

    const handoff = path.body.result.handoff;
    const egress = await request(
      "POST",
      "/gp-rtos/meza-22/select",
      {
        requestId: "egress-no-authority",
        destination: "dest-a",
        dataClass: "CUI",
        trustContext: "HIGH",
        maxCost: 10,
        allowedDestinations: ["dest-a"],
        candidates: [{
          routeId: "route-a",
          destination: "dest-a",
          dataClass: "CUI",
          trustContext: "HIGH",
          cost: 1,
          authorized: false,
          available: true,
        }],
        predecessorDigest: handoff.receiptHash,
        pathHandoff: handoff,
        requestedAtMs: now,
        validUntilMs: now + 1_000,
        candidateBindingDigest: mezaCandidateBindingDigest("GP-MEZA-22"),
      },
      true,
    );
    expect(egress.status).toBe(200);
    expect(egress.body.result.decision).toBe("DENIED");
    expect(egress.body.result.receipt.reason).toBe("NO_ELIGIBLE_ROUTE");
  });

  it("runs a receipt-gated live trust handoff lifecycle", async () => {
    const now = Date.now();
    const grantId = `live-grant-${now}`;
    const predecessorDigest = digest(grantId);
    const issue = await request(
      "POST",
      "/gp-rtos/meza-24/issue",
      {
        grantId,
        scope: ["READ"],
        budget: 5,
        expiresAtMs: now + 10_000,
        predecessorDigest,
        revoked: false,
        parentReceiptHash: null,
        parentGrantId: null,
        consumed: false,
        candidateBindingDigest: mezaCandidateBindingDigest("GP-MEZA-24"),
      },
      true,
    );
    expect(issue.status).toBe(201);

    const transfer = await request(
      "POST",
      "/gp-rtos/meza-24/transfer",
      {
        transferId: `transfer-${now}`,
        grantId,
        relayId: "relay-live",
        requestedScope: ["READ"],
        requestedSpend: 5,
        nowMs: now,
        predecessorDigest,
        parentReceiptHash: null,
        relayReady: true,
        candidateBindingDigest: mezaCandidateBindingDigest("GP-MEZA-24"),
      },
      true,
    );
    expect(transfer.status).toBe(200);
    expect(transfer.body.result.decision).toBe("ACCEPTED");

    const missingReceipt = await request(
      "POST",
      "/gp-rtos/meza-24/close",
      { grantId, finalReceiptHash: null },
      true,
    );
    expect(missingReceipt.body.decision).toBe("UNRESOLVED");
    const closed = await request(
      "POST",
      "/gp-rtos/meza-24/close",
      { grantId, finalReceiptHash: transfer.body.result.receipt.receiptHash },
      true,
    );
    expect(closed.body.decision).toBe("ACCEPTED");
  });
});
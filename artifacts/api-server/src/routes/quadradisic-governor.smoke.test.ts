import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";

vi.mock("../middleware/security.js", () => ({
  getUserEmail: (req: express.Request) => (req as express.Request & { verifiedEmail?: string }).verifiedEmail ?? null,
}));

vi.mock("../lib/auditKeyRing.js", () => ({
  auditKeyRingStatus: vi.fn(() => ({
    currentKeyId: "test-key",
    currentKeyConfigured: true,
    retiredKeyIds: [],
  })),
}));

vi.mock("../lib/governance-action.js", () => ({
  appendGovernanceAction: vi.fn(),
  findGovernanceActionByRequestId: vi.fn(),
  findGovernanceActionEvent: vi.fn(),
  getGovernanceActionByRowId: vi.fn(),
  verifyGovernanceChain: vi.fn(),
}));

import quadradisicGovernorRouter from "./quadradisic-governor.js";
import {
  appendGovernanceAction,
  findGovernanceActionByRequestId,
  findGovernanceActionEvent,
  getGovernanceActionByRowId,
  verifyGovernanceChain,
} from "../lib/governance-action.js";
import { auditKeyRingStatus } from "../lib/auditKeyRing.js";
import { QUADRADISIC_POLICY_VERSION } from "../lib/quadradisic-governor.js";

const requestBody = {
  requestId: "qgx-route-request-001",
  actionType: "compliance-analysis",
  modelScope: "nuclear-dd-review-model",
  target: "site-alpha-evidence",
  inputDigest: "b".repeat(64),
  selectedTier: "pi-arm",
  resourceBudget: "edge-server",
  policyVersion: QUADRADISIC_POLICY_VERSION,
};

let server: http.Server;
let baseUrl: string;
let appended: any[] = [];

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    if (req.headers["x-test-auth"] !== "yes") return res.status(401).json({ error: "Unauthorized" });
    (req as express.Request & { verifiedEmail?: string }).verifiedEmail = "operator@example.test";
    return next();
  });
  app.use("/api/quadradisic", quadradisicGovernorRouter);
  const instance = http.createServer(app);
  instance.listen(0, "127.0.0.1", () => {
    server = instance;
    baseUrl = `http://127.0.0.1:${(instance.address() as AddressInfo).port}`;
    resolve();
  });
  instance.on("error", reject);
});

beforeEach(() => {
  appended = [];
  vi.clearAllMocks();
  vi.mocked(auditKeyRingStatus).mockReturnValue({
    currentKeyId: "test-key",
    currentKeyConfigured: true,
    retiredKeyIds: [],
  });
  vi.mocked(findGovernanceActionByRequestId).mockResolvedValue(null);
  vi.mocked(verifyGovernanceChain).mockResolvedValue({
    valid: true,
    truncated: false,
    status: "intact",
    count: 0,
  } as never);
  vi.mocked(appendGovernanceAction).mockImplementation(async (input: any) => {
    appended.push(input);
    return { rowId: 40 + appended.length, envelope: input, replayed: false } as never;
  });
  vi.mocked(findGovernanceActionEvent).mockImplementation(async () => {
    const envelope = appended.find((item) => item.phase === "authorization");
    return envelope ? { rowId: 42, recordedAt: "2026-08-29T12:00:00.000Z", envelope } as never : null;
  });
  vi.mocked(getGovernanceActionByRowId).mockImplementation(async () => {
    const envelope = appended.find((item) => item.phase === "authorization");
    return envelope ? {
      rowId: 42,
      recordedAt: "2026-08-29T12:00:00.000Z",
      envelope,
      integrity: { keyed: true, valid: null, alg: "HMAC-SHA384", mac: "c".repeat(96), prevMac: "0".repeat(96) },
    } as never : null;
  });
});

afterAll(async () => {
  await serverReady.catch(() => {});
  await new Promise<void>((resolve, reject) => server?.close((error) => error ? reject(error) : resolve()));
});

async function post(body = requestBody, authenticated = true) {
  await serverReady;
  return fetch(`${baseUrl}/api/quadradisic/govern`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(authenticated ? { "x-test-auth": "yes" } : {}),
    },
    body: JSON.stringify(body),
  });
}

describe("quadradisic governor route", () => {
  it("requires authenticated access to the readiness probe", async () => {
    await serverReady;
    const response = await fetch(`${baseUrl}/api/quadradisic/readiness`);
    expect(response.status).toBe(401);
    expect(verifyGovernanceChain).not.toHaveBeenCalled();
  });

  it("reports ready only after key, chain, and database verification", async () => {
    await serverReady;
    const response = await fetch(`${baseUrl}/api/quadradisic/readiness`, {
      headers: { "x-test-auth": "yes" },
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      ok: true,
      ready: true,
      status: "ready",
      auditKey: { currentKeyConfigured: true },
      database: { reachable: true, checkedBy: "governance-chain-verification" },
      chainVerification: { valid: true, truncated: false, status: "intact" },
      authorizationDecision: false,
      disclaimer: expect.stringContaining("not independent certification"),
    });
    expect(appendGovernanceAction).not.toHaveBeenCalled();
  });

  it("fails closed when the chain is incomplete or the current audit key is unavailable", async () => {
    await serverReady;
    vi.mocked(verifyGovernanceChain).mockResolvedValueOnce({
      valid: false,
      truncated: true,
      status: "incomplete",
      count: 1,
    } as never);
    const incomplete = await fetch(`${baseUrl}/api/quadradisic/readiness`, {
      headers: { "x-test-auth": "yes" },
    });
    expect(incomplete.status).toBe(503);
    expect(await incomplete.json()).toMatchObject({
      ok: false,
      ready: false,
      status: "not_ready",
      chainVerification: { valid: false, truncated: true },
      authorizationDecision: false,
    });

    vi.mocked(auditKeyRingStatus).mockReturnValueOnce({
      currentKeyId: "test-key",
      currentKeyConfigured: false,
      retiredKeyIds: [],
    });
    const missingKey = await fetch(`${baseUrl}/api/quadradisic/readiness`, {
      headers: { "x-test-auth": "yes" },
    });
    expect(missingKey.status).toBe(503);
    expect(await missingKey.json()).toMatchObject({
      ok: false,
      ready: false,
      auditKey: { currentKeyConfigured: false },
      authorizationDecision: false,
    });
    expect(appendGovernanceAction).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated and malformed requests", async () => {
    expect((await post(requestBody, false)).status).toBe(401);
    const malformed = await post({ ...requestBody, inputDigest: "raw prompt" });
    expect(malformed.status).toBe(400);
  });

  it("writes request and authorization receipts only after four policy votes", async () => {
    const response = await post();
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toMatchObject({
      ok: true,
      authorized: true,
      replayed: false,
      decision: { quorum: 4, requiredQuorum: 4, authorized: true },
      receipt: { rowId: 42, integrity: { keyed: true, alg: "HMAC-SHA384" } },
      offlineVerification: { valid: true },
    });
    expect(appended.map((item) => item.phase)).toEqual(["request", "authorization"]);
    expect(appended[1].context.quadradisic.votes).toHaveLength(4);
    expect(JSON.stringify(appended)).not.toContain("raw prompt");
  });

  it("returns a denied declaration for an incompatible silicon budget", async () => {
    const response = await post({
      ...requestBody,
      requestId: "qgx-route-request-002",
      selectedTier: "gaudi",
      resourceBudget: "ultra-edge",
    });
    const body = await response.json();
    expect(body).toMatchObject({
      ok: true,
      authorized: false,
      decision: { decision: "denied", quorum: 3 },
    });
    expect(appended[1]).toMatchObject({ outcome: "denied", approvalSatisfied: false });
  });

  it("rejects a replayed request id bound to different hashes", async () => {
    vi.mocked(findGovernanceActionByRequestId).mockResolvedValueOnce({
      rowId: 9,
      envelope: {
        actionId: "qgx-prior",
        actor: "operator@example.test",
        payloadHashes: { logicalRequest: "different", tierAttestation: "different" },
      },
    } as never);
    const response = await post();
    expect(response.status).toBe(409);
    expect(appendGovernanceAction).not.toHaveBeenCalled();
  });

  it("fails closed when chain verification is unavailable", async () => {
    vi.mocked(verifyGovernanceChain).mockRejectedValueOnce(new Error("database unavailable"));
    const response = await post({
      ...requestBody,
      requestId: "qgx-route-request-003",
    });
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ ok: false, status: "unknown" });
    expect(appendGovernanceAction).not.toHaveBeenCalled();
  });
});
import { createServer, type Server } from "node:http";
import express from "express";
import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getMacHubReceiptSigningKey, signMacHubReceipt } from "../lib/macHubReceiptSigning.js";

vi.mock("../middleware/security.js", () => ({
  requireAuth: (_req: any, _res: any, next: any) => next(),
  requireAdmin: (_req: any, _res: any, next: any) => next(),
}));

const SYNTHETIC_KEY = "mac-hub-focused-test-key-with-entropy-2026";
let server: Server;
let baseUrl: string;

describe("Mac Hub receipt signing key boundary", () => {
  beforeAll(async () => {
    delete process.env.SESSION_SECRET;

    const [{ macHubReadinessRouter }, { macHubMocRouter }] = await Promise.all([
      import("./mac-hub-readiness.js"),
      import("./mac-hub-mission-ops.js"),
    ]);
    const app = express();
    app.use(express.json());
    app.use("/readiness", macHubReadinessRouter);
    app.use("/moc", macHubMocRouter);
    server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Test server did not bind");
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    if (server?.listening) await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    delete process.env.SESSION_SECRET;
  });

  it("rejects missing, blank, development-placeholder, and weak keys", () => {
    expect(getMacHubReceiptSigningKey(undefined)).toBeNull();
    expect(getMacHubReceiptSigningKey("   ")).toBeNull();
    expect(getMacHubReceiptSigningKey("dev-secret")).toBeNull();
    expect(getMacHubReceiptSigningKey("development-secret")).toBeNull();
    expect(getMacHubReceiptSigningKey("a".repeat(40))).toBeNull();
    expect(getMacHubReceiptSigningKey("short-test-key")).toBeNull();
  });

  it("signs only with an explicit synthetic key and no environment fallback", () => {
    const payload = { op: "TEST-CR", count: 1 };
    expect(getMacHubReceiptSigningKey(SYNTHETIC_KEY)).toBe(SYNTHETIC_KEY);
    process.env.SESSION_SECRET = SYNTHETIC_KEY;
    try {
      expect(signMacHubReceiptWithKeyForExpectedValue(payload, SYNTHETIC_KEY)).toBe(signMacHubReceipt(payload));
    } finally {
      delete process.env.SESSION_SECRET;
    }
    expect(getMacHubReceiptSigningKey(undefined)).toBeNull();
  });

  it("returns sanitized 503 before a mission-start mutation when key configuration is unavailable", async () => {
    const before = await fetch(`${baseUrl}/moc/status`).then((response) => response.json());
    const attempted = await fetch(`${baseUrl}/moc/mission/start`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        missionId: "must-not-be-created",
        operatorId: "synthetic-operator",
        objective: "synthetic test",
        initialSteps: [{ stepId: "step-1", name: "test" }],
      }),
    });
    const body = await attempted.json();
    const after = await fetch(`${baseUrl}/moc/status`).then((response) => response.json());

    expect(attempted.status).toBe(503);
    expect(body).toEqual({ error: "Receipt signing unavailable" });
    expect(body).not.toHaveProperty("crtaTag");
    expect(JSON.stringify(body)).not.toContain("dev-secret");
    expect(after.totalMissions).toBe(before.totalMissions);
    expect(after.missions.some((mission: { missionId: string }) => mission.missionId === "must-not-be-created")).toBe(false);
  });

  it("rejects placeholder and weak configured keys at the route boundary", async () => {
    for (const invalidKey of ["dev-secret", "z".repeat(40)]) {
      process.env.SESSION_SECRET = invalidKey;
      const response = await fetch(`${baseUrl}/readiness/boot-attest`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          machineId: "synthetic-machine",
          model: "synthetic-model",
          secureBootPolicy: "Full",
          bootChainHash: "synthetic-hash",
        }),
      });
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ error: "Receipt signing unavailable" });
    }
    delete process.env.SESSION_SECRET;
  });
});

function signMacHubReceiptWithKeyForExpectedValue(payload: object, key: string): string {
  return crypto.createHmac("sha256", key).update(JSON.stringify(payload)).digest("hex").slice(0, 32);
}
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
const { query, explain } = vi.hoisted(() => ({ query: vi.fn(), explain: vi.fn() }));
vi.mock("@workspace/db", () => ({ pool: { query }, db: {} }));
vi.mock("../middleware/security.js", () => ({
  requireAuth: (req: any, res: any, next: any) => req.headers.authorization ? next() : res.status(401).end(),
  requireAdmin: (req: any, res: any, next: any) => req.headers.authorization === "Bearer admin-fixture" ? next() : res.status(403).end(),
}));
vi.mock("../services/operationalLogExplanation.js", () => ({
  explainOperationalLog: explain, EXPLANATION_UNAVAILABLE: "Local AI unavailable; no cloud fallback.",
}));
import router, { publicLogAggRouter } from "./log-agg";
const log = { id: 42, ts: "2026-11-11T12:00:00Z", node_id: "hub-1", source: "hub-api",
  severity: "error", event_type: "service_exit", message: "Service exited" };
const result = { eventId: 42, sourceTimestamp: log.ts, nodeId: log.node_id, source: log.source,
  severity: log.severity, sourceSha256: "a".repeat(64), generatedAt: log.ts, model: "fixture",
  localOnly: true, advisoryOnly: true, inputTruncated: false, whatHappened: "The service reported an exit.",
  possibleCauses: [], suggestedChecks: [], limitation: "Advisory only." };
let server: Server, base: string;
beforeAll(async () => {
  const app = express();
  app.use(express.json(), (req: any, _res, next) => { req.log = { warn: vi.fn() }; next(); });
  app.use("/api/log-agg", router);
  server = await new Promise<Server>(resolve => { const running = app.listen(0, "127.0.0.1", () => resolve(running)); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/log-agg/explain`;
});
afterAll(async () => { await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve())); });
beforeEach(() => { query.mockReset(); explain.mockReset(); query.mockResolvedValue({ rows: [log] }); explain.mockResolvedValue(result); });
const send = (body: unknown, token = "admin-fixture", suffix = "") => fetch(base + suffix, {
  method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  body: JSON.stringify(body),
});
describe("admin-only retained-log explanation endpoint", () => {
  it("denies missing and non-admin identities before reading logs or invoking AI", async () => {
    expect((await send({ eventId: 42 }, "")).status).toBe(401);
    expect((await send({ eventId: 42 }, "non-admin")).status).toBe(403);
    expect(query).not.toHaveBeenCalled(); expect(explain).not.toHaveBeenCalled();
    expect((publicLogAggRouter as any).stack.some((layer: any) => layer.route?.path === "/explain")).toBe(false);
  });
  it("rejects invalid identifiers and browser-supplied log bodies before any read", async () => {
    expect((await send({ eventId: -1 })).status).toBe(400);
    expect((await send({ eventId: 42, message: "spoofed-log" })).status).toBe(400);
    expect(query).not.toHaveBeenCalled(); expect(explain).not.toHaveBeenCalled();
  });
  it("reads exactly one stored event without DDL or mutation and disables response caching", async () => {
    const response = await send({ eventId: 42 });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual(result);
    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0][0]).toMatch(/^SELECT .* WHERE id = \$1 LIMIT 1$/);
    expect(query.mock.calls[0][1]).toEqual([42]);
    expect(explain).toHaveBeenCalledWith(log);
  });
  it("does not invent a missing entry or call a model without source data", async () => {
    query.mockResolvedValue({ rows: [] });
    expect((await send({ eventId: 42 })).status).toBe(404);
    expect(explain).not.toHaveBeenCalled();
  });
  it("returns unavailable without returning provider errors or touching original logs", async () => {
    explain.mockRejectedValue(new Error("private provider diagnostic"));
    const response = await send({ eventId: 42 });
    expect(response.status).toBe(503);
    const body = await response.text();
    expect(body).toContain("no cloud fallback");
    expect(body).not.toContain("private provider diagnostic");
    expect(query).toHaveBeenCalledTimes(1);
  });
});

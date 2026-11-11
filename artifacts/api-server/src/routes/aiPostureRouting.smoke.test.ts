import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { query } = vi.hoisted(() => ({ query: vi.fn().mockResolvedValue({ rows: [] }) }));
vi.mock("@workspace/db", () => ({ db: { execute: query }, pool: { query } }));
vi.mock("../middleware/security.js", () => ({
  requireAuth: (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.headers.authorization !== "Bearer fixture-user") { res.status(401).json({ error: "Authentication required" }); return; }
    next();
  },
}));
import iopRouter from "./iop.js";
import { sovereignAirRoutingRouter } from "./sovereign-air-routing.js";

let server: http.Server;
let base: string;
beforeAll(async () => {
  const app = express(), root = express.Router(), protectedRouter = express.Router();
  app.use(express.json());
  root.use(iopRouter);
  protectedRouter.use("/air", sovereignAirRoutingRouter);
  root.use(protectedRouter);
  root.get("/unrelated", (_req, res) => res.json({ ok: true }));
  app.use(["/api", "/api-server/api"], root);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>(resolve => server.close(() => resolve())));
beforeEach(() => {
  query.mockImplementation(async (sql: unknown) => ({
    rows: String(sql).includes("COUNT(") ? [{ total: "0", open_count: "0" }] : [],
  }));
});
const body = { requestId: "fixture-request", domain: "nuclear-safety", slaTarget: "REALTIME", modelTier: "PRODUCTION" };
const request = (path: string, auth = false, payload?: unknown) => fetch(base + path, {
  method: payload === undefined ? "GET" : "POST",
  headers: { "Content-Type": "application/json", ...(auth ? { Authorization: "Bearer fixture-user" } : {}) },
  ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
});

describe.each(["/api", "/api-server/api"])("AI/posture under %s", prefix => {
  it("exposes the public spec at the canonical path without querying storage", async () => {
    query.mockClear();
    const res = await request(prefix + "/iop/spec");
    expect(res.status).toBe(200); expect((await res.json()).family).toBe("FAM-IOP");
    expect(query).not.toHaveBeenCalled();
  });
  it.each(["inside/snapshots", "outside/broadcasts", "divergence", "evidence-relay", "visibility-gates", "audit", "convergence-report"])("protects canonical and legacy %s", async path => {
    query.mockClear();
    expect((await request(prefix + "/iop/" + path)).status).toBe(401);
    expect((await request(prefix + "/api/iop/" + path)).status).toBe(401);
    expect(query).not.toHaveBeenCalled();
    expect((await request(prefix + "/iop/" + path, true)).status).toBe(200);
  });
  it.each(["inside/ingest", "outside/broadcast", "evidence-relay/create", "visibility-gates", "regulatory/submit", "trust/negotiate", "divergence/reconcile/fixture"])("rejects unauthorized %s before any storage effect", async path => {
    query.mockClear();
    expect((await request(prefix + "/iop/" + path, false, {})).status).toBe(401);
    expect((await request(prefix + "/api/iop/" + path, false, {})).status).toBe(401);
    expect(query).not.toHaveBeenCalled();
  });
  it("requires identity and rejects malformed AI requests", async () => {
    expect((await request(prefix + "/air/route", false, body)).status).toBe(401);
    expect((await request(prefix + "/air/route", true, {})).status).toBe(400);
  });
  it("never fabricates a model, inference or receipt when the engine is unavailable", async () => {
    query.mockClear();
    const res = await request(prefix + "/air/route", true, body), result = await res.json();
    expect(res.status).toBe(503); expect(result.ok).toBe(false);
    expect(result.code).toBe("AIR_ROUTING_ENGINE_UNAVAILABLE");
    expect(result).not.toHaveProperty("receipt"); expect(result).not.toHaveProperty("model");
    expect(query).not.toHaveBeenCalled();
  });
  it("does not let the scoped posture guard block another product", async () => {
    expect((await request(prefix + "/unrelated")).status).toBe(200);
  });
  it("does not classify missing posture data as perfect convergence", async () => {
    const res = await request(prefix + "/iop/convergence-report", true), result = await res.json();
    expect(res.status).toBe(200); expect(result.convergence_score).toBeNull();
    expect(result.convergence_posture).toBe("INSUFFICIENT_DATA");
  });
  it("preserves the existing average-delta calculation for real input rows", async () => {
    query.mockImplementation(async (sql: unknown) => {
      const text = String(sql);
      if (text.includes("COUNT(")) return { rows: [{ total: "0", open_count: "0" }] };
      if (text.includes("FROM iop_inside_snapshots")) return { rows: [{ framework_scores: { NIST: 80, CMMC: 60 } }] };
      if (text.includes("FROM iop_outside_broadcasts")) return { rows: [{ framework_scores: { NIST: 70, CMMC: 50 } }] };
      return { rows: [] };
    });
    const res = await request(prefix + "/iop/convergence-report", true), result = await res.json();
    expect(res.status).toBe(200); expect(result.convergence_score).toBe(90);
  });
});

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";

const fixture = vi.hoisted(() => ({ rows: [] as any[], limit: vi.fn() }));
vi.mock("@workspace/db", () => ({
  auditLogsTable: { createdAt: "created_at" },
  db: { select: () => ({ from: () => ({ orderBy: () => ({ limit: fixture.limit }) }) }) },
}));
vi.mock("../middleware/security.js", () => ({
  requireAuth: (req: any, res: any, next: any) =>
    req.headers.authorization ? next() : res.status(401).json({ error: "unauthorized" }),
  requireAdmin: (req: any, res: any, next: any) =>
    req.headers.authorization === "Bearer test-admin" ? next() : res.status(403).json({ error: "forbidden" }),
}));
import router from "./siem.js";

const localFetch = globalThis.fetch;
const outbound = vi.fn();
let server: http.Server;
let base: string;
beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.get("/health", (_req, res) => { res.json({ status: "ok" }); });
  app.use("/api/siem", router);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => { await new Promise<void>(resolve => server.close(() => resolve())); });
beforeEach(() => {
  fixture.rows = [];
  fixture.limit.mockReset().mockImplementation(async () => fixture.rows);
  outbound.mockReset().mockResolvedValue(new Response(null, { status: 202 }));
  vi.stubGlobal("fetch", outbound);
  vi.stubEnv("GP_SIEM_ALLOWED_ORIGINS", "https://collector.example.test");
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

function request(path: string, role = "test-admin", body?: unknown) {
  return localFetch(base + path, {
    method: body ? "POST" : "GET",
    headers: { ...(role ? { Authorization: `Bearer ${role}` } : {}),
      "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
}

describe("SIEM failure containment and authorization", () => {
  it.each(["/events", "/preview"])("restricts global audit data at %s to admins", async path => {
    expect((await request("/api/siem" + path, "")).status).toBe(401);
    expect((await request("/api/siem" + path, "ordinary-user")).status).toBe(403);
    expect(fixture.limit).not.toHaveBeenCalled();
  });
  it("fails closed only on unapproved exports and leaves health available", async () => {
    const response = await request("/api/siem/push", "test-admin", {
      endpoint: "https://unapproved.example.test/token",
    });
    expect(response.status).toBe(403);
    expect(fixture.limit).not.toHaveBeenCalled();
    expect(outbound).not.toHaveBeenCalled();
    expect((await request("/health", "")).status).toBe(200);
  });
  it("reports missing approval as unavailable without changing unrelated service health", async () => {
    vi.stubEnv("GP_SIEM_ALLOWED_ORIGINS", "");
    const response = await request("/api/siem/push", "test-admin", {
      endpoint: "https://collector.example.test/token",
    });
    expect(response.status).toBe(503);
    expect(outbound).not.toHaveBeenCalled();
    expect((await request("/health", "")).status).toBe(200);
  });
  it("bounds event query input before reaching the database", async () => {
    for (const value of ["NaN", "-1", "0", "201", "1.5"]) {
      expect((await request("/api/siem/events?limit=" + value)).status).toBe(400);
    }
    expect(fixture.limit).not.toHaveBeenCalled();
  });
  it("handles preview database failure locally and truthfully", async () => {
    fixture.limit.mockRejectedValueOnce(new Error("private database detail"));
    const response = await request("/api/siem/preview");
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "preview_unavailable" });
    expect((await request("/health", "")).status).toBe(200);
  });
  it("marks fallback preview as synthetic, not live evidence", async () => {
    const response = await request("/api/siem/preview");
    expect((await response.json()).synthetic).toBe(true);
  });
  it("isolates source outages and does not send any data", async () => {
    fixture.limit.mockRejectedValueOnce(new Error("private database detail"));
    const response = await request("/api/siem/push", "test-admin", {
      endpoint: "https://collector.example.test/token",
    });
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "siem_source_unavailable", automatic_retry: false });
    expect(outbound).not.toHaveBeenCalled();
    expect((await request("/health", "")).status).toBe(200);
  });
  it("isolates upstream failure and keeps tokens out of its error response", async () => {
    fixture.rows = [{ id: 1, statusCode: 401, createdAt: new Date(), eventType: "request" }];
    outbound.mockRejectedValueOnce(new Error("secret-token"));
    const response = await request("/api/siem/push", "test-admin", {
      endpoint: "https://collector.example.test/secret-token", auth_header: "X-API-Key: secret-token",
    });
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain("secret-token");
    expect(outbound).toHaveBeenCalledTimes(1);
    expect((await request("/health", "")).status).toBe(200);
  });
});

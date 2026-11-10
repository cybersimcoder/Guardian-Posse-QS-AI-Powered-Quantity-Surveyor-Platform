import express from "express";
import type { Server } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  access: vi.fn(), list: vi.fn(), reserve: vi.fn(), write: vi.fn(), complete: vi.fn(), read: vi.fn(), calculation: vi.fn(),
}));
vi.mock("./projects.js", () => ({ checkProjectAccess: mocks.access }));
vi.mock("../middleware/security.js", () => ({
  getUserEmail: (req: express.Request) => req.headers["x-test-actor"] === "owner" ? "owner@example.test" : null,
  requireAuth: (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.headers["x-test-actor"] !== "owner") { res.status(401).json({ error: "Unauthorized" }); return; } next();
  },
}));
vi.mock("../services/airMonitoringUploads.js", () => ({
  AirUploadError: class extends Error {}, AIR_UPLOAD_LIMIT: 12_000_000,
  listAirUploadRecords: mocks.list, reserveAirUpload: mocks.reserve, writeLocalAirUpload: mocks.write,
  completeAirUploadRecord: mocks.complete, readRetainedAirUpload: mocks.read, readAirCalculation: mocks.calculation,
}));
import router from "./air-monitoring.js";
let server: Server, base: string;
const id = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
beforeEach(async () => {
  vi.clearAllMocks();
  mocks.access.mockImplementation(async (projectId: number) => projectId === 4 ? { id: 4 } : null);
  mocks.list.mockResolvedValue({ uploads: [], hasMore: false, storageMode: "hub-local" });
  mocks.write.mockResolvedValue(undefined);
  const app = express(); app.use(express.json()); app.use("/api", router);
  app.get("/api/unrelated", (_req, res) => res.json({ ok: true }));
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
afterEach(async () => { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); });
const route = (project = 4) => `/api/projects/${project}/air-monitoring/uploads`;
const auth = { "x-test-actor": "owner" };
describe("project-scoped air-monitoring routes", () => {
  it("requires authentication before listing or reserving private sources", async () => {
    expect((await fetch(base + route())).status).toBe(401);
    expect((await fetch(base + route(), { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).status).toBe(401);
    expect(mocks.list).not.toHaveBeenCalled(); expect(mocks.reserve).not.toHaveBeenCalled();
  });
  it("checks project access for every upload, calculation and source operation", async () => {
    for (const [suffix, method] of [["", "GET"], ["", "POST"], [`/${id}/bytes`, "PUT"], [`/${id}/bytes`, "GET"], [`/${id}/complete`, "POST"], [`/${id}/calculation`, "GET"]]) {
      const result = await fetch(base + route(9) + suffix, { method, headers: auth });
      expect(result.status).toBe(404);
    }
    expect(mocks.write).not.toHaveBeenCalled(); expect(mocks.read).not.toHaveBeenCalled();
    expect(mocks.complete).not.toHaveBeenCalled(); expect(mocks.calculation).not.toHaveBeenCalled();
  });
  it("does not let domain guards intercept unrelated routes", async () => {
    expect((await fetch(base + "/api/unrelated")).status).toBe(200);
  });
  it("serves no-store metadata and validates pagination", async () => {
    const response = await fetch(base + route() + "?offset=50", { headers: auth });
    expect(response.status).toBe(200); expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(mocks.list).toHaveBeenCalledWith(4, 50);
    expect((await fetch(base + route() + "?offset=-2", { headers: auth })).status).toBe(400);
  });
  it("preserves local raw bytes without text decoding", async () => {
    const bytes = Buffer.from([0x50, 0x4b, 0, 0xff, 0x80, 0x81]);
    const result = await fetch(base + route() + `/${id}/bytes`, { method: "PUT",
      headers: { ...auth, "Content-Type": "application/octet-stream" }, body: bytes });
    expect(result.status).toBe(204); expect(mocks.write).toHaveBeenCalledWith(4, id, bytes);
  });
  it("rejects invalid IDs and never serves source before verified retention", async () => {
    expect((await fetch(base + route() + "/invalid/bytes", { headers: auth })).status).toBe(400);
    expect(mocks.read).not.toHaveBeenCalled();
  });
});

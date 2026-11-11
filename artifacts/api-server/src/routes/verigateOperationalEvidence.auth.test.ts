import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express, { type Request, type Response, type NextFunction } from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";

const mocks = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@workspace/db", () => ({ db: {}, pool: { query: mocks.query } }));
vi.mock("../lib/guardianPosseRelay.js", () => ({
  relayState: {}, isRelayTransportConnected: () => false, submitEvidence: vi.fn(),
}));
vi.mock("../middleware/security.js", () => {
  const permit = (_req: Request, _res: Response, next: NextFunction) => next();
  const admin = (req: Request, res: Response, next: NextFunction) =>
    req.headers.authorization?.endsWith("admin") ? next() : res.status(403).json({ error: "admin_required" });
  return {
    verifyToken: (token: string) => token.startsWith("legacy-") ? {} : null,
    verifyPlatformToken: (token: string) => token.startsWith("platform-") ? {} : null,
    requireAuth: permit, requirePlatformAuth: permit,
    requireAdmin: admin, requirePlatformAdmin: admin,
  };
});
import router from "./verigate.js";

let server: http.Server, base: string;
beforeAll(async () => {
  const app = express();
  app.use(router);
  server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => { server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); });
beforeEach(() => { mocks.query.mockReset().mockResolvedValue({ rows: [] }); });
const read = (token?: string) => fetch(`${base}/verigate/operational-evidence`, {
  headers: token ? { Authorization: `Bearer ${token}` } : {},
});
describe("VeriGate operational evidence access", () => {
  it("denies anonymous and invalid sessions without reading history", async () => {
    for (const token of [undefined, "invalid"]) {
      const response = await read(token);
      expect(response.status).toBe(401);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    }
    expect(mocks.query).not.toHaveBeenCalled();
  });
  it("denies both non-admin session formats", async () => {
    expect((await read("legacy-user")).status).toBe(403);
    expect((await read("platform-user")).status).toBe(403);
    expect(mocks.query).not.toHaveBeenCalled();
  });
  it("allows both verified admin formats, bounds the query, and never reports readiness", async () => {
    for (const token of ["legacy-admin", "platform-admin"]) {
      const response = await read(token);
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      const body = await response.json();
      expect(body.retentionState).toBe("empty");
      expect(body.productionReady).toBe(false);
      expect(Date.parse(body.expiresAt) - Date.parse(body.capturedAt)).toBe(60000);
    }
    expect(mocks.query.mock.calls[0][0]).toMatchObject({ query_timeout: 4000 });
    expect(mocks.query.mock.calls[0][0].text).toContain("LIMIT 25");
  });
  it("does not synthesize positives on database failure", async () => {
    mocks.query.mockRejectedValueOnce(new Error("unavailable"));
    const response = await read("legacy-admin");
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "verigate_receipt_source_unavailable" });
  });
});

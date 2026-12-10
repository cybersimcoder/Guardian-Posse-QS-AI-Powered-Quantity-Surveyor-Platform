import { beforeAll, afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
const query = vi.hoisted(() => vi.fn());
vi.mock("@workspace/db", () => ({ pool: { query } }));
vi.mock("../middleware/security.js", () => ({
  requireAuth: (req: any, res: any, next: any) => {
    if (!req.headers.authorization) return res.status(401).json({ error: "auth_required" });
    req.verifiedEmail = req.headers.authorization.slice(7); next();
  },
  getUserEmail: (req: any) => req.verifiedEmail,
}));
import router from "./cmmc-inventory.js";
let server: Server;
let base: string;
beforeAll(async () => {
  const app = express(); app.use(express.json()); app.use(router);
  server = app.listen(0);
  await new Promise<void>(r => server.once("listening", r));
  base = `http://127.0.0.1:${(server.address() as any).port}`;
});
afterAll(() => new Promise<void>(r => server.close(() => r())));
beforeEach(() => query.mockReset().mockResolvedValue({ rows: [] }));
describe("confidential inventory ownership", () => {
  it("rejects anonymous reads without querying records", async () => {
    expect((await fetch(`${base}/scans`)).status).toBe(401);
    expect(query).not.toHaveBeenCalled();
  });
  it.each(["/scans", "/scans/pi1/detail", "/scans/pi1/history", "/export/pi1", "/analyze/1"])(
    "binds %s to the authenticated owner, including admins", async path => {
      const response = await fetch(`${base}${path}`, {
        method: path.startsWith("/analyze") ? "POST" : "GET",
        headers: { Authorization: "Bearer admin@example.test" },
      });
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(query).toHaveBeenCalledTimes(1);
      const [sql, params] = query.mock.calls[0];
      expect(sql).toMatch(/WHERE .*owner_email = \$/s);
      expect(params).toContain("admin@example.test");
      if (path.endsWith("/detail") || path.startsWith("/export") || path.startsWith("/analyze"))
        expect(response.status).toBe(404);
    },
  );
  it("ignores supplied ownership and retains the verified submitter", async () => {
    const response = await fetch(`${base}/report`, {
      method: "POST", headers: { Authorization: "Bearer owner@example.test", "Content-Type": "application/json" },
      body: JSON.stringify({ piId: "pi1", owner_email: "other@example.test" }),
    });
    expect(response.status).toBe(200);
    expect(query.mock.calls[0][0]).toContain("owner_email");
    expect(query.mock.calls[0][1].at(-1)).toBe("owner@example.test");
  });
});

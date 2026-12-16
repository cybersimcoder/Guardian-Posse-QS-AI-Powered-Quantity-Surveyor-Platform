import express from "express";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
const s = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("../services/agentReadableActivity.js", () => ({ readAgentActivity: s.read }));
vi.mock("../middleware/security.js", () => ({
  requireAuth: (req: express.Request, res: express.Response, next: express.NextFunction) =>
    req.headers.authorization === "Bearer synthetic" ? next() : res.status(401).json({ error: "Sign in" }),
  getApiAuditActor: () => ({ kind: "authenticated-account", subject: "contact@example.test", source: "verified-account", humanIdentityEstablished: false }),
  verifyToken: () => ({ verifiedClerkUserId: "user_synthetic" }),
}));
vi.mock("../lib/spiderclawIdentity.js", () => ({ spiderclawInferenceActor: () => "clerk:user_synthetic" }));
import router from "./agent-readable-activity";
const app = express();
app.use((req, _res, next) => { req.log = { warn: vi.fn() } as never; next(); });
app.use(router);
let server: ReturnType<typeof app.listen>, base: string;
beforeAll(async () => {
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>(resolve => server.close(() => resolve())));
beforeEach(() => { s.read.mockReset().mockResolvedValue({
  checkedAt: "2026-12-04T12:00:00Z", scope: "verified session", from: "2026-12-03T12:00:00Z",
  entries: [], sources: [], hasMore: false, limitations: [],
}); });
it("requires authentication before reading any activity", async () => {
  expect((await fetch(`${base}/agent-activity`)).status).toBe(401);
  expect(s.read).not.toHaveBeenCalled();
});
it("coerces legitimate query strings and never substitutes the contact email for Clerk ownership", async () => {
  const response = await fetch(`${base}/agent-activity?hours=168&limit=25`, { headers: { Authorization: "Bearer synthetic" } });
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(s.read).toHaveBeenCalledWith(expect.objectContaining({
    actor: "clerk:user_synthetic", hours: 168, limit: 25,
    apiActor: expect.objectContaining({ subject: "user_synthetic" }),
  }));
});
it.each(["hours=25", "limit=201", "hours[]=24", "actor=another-account"])("rejects unsupported or caller-owned scope: %s", async query => {
  expect((await fetch(`${base}/agent-activity?${query}`, { headers: { Authorization: "Bearer synthetic" } })).status).toBe(400);
  expect(s.read).not.toHaveBeenCalled();
});
it("returns an explicit unavailable response instead of an empty history on unexpected read failure", async () => {
  s.read.mockRejectedValue(new Error("private details"));
  const response = await fetch(`${base}/agent-activity`, { headers: { Authorization: "Bearer synthetic" } });
  expect(response.status).toBe(503);
  expect(await response.text()).not.toContain("private details");
});

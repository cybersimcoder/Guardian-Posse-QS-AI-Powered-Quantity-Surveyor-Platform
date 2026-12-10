import express from "express";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Server } from "node:http";
const mocks = vi.hoisted(() => ({
  directory: vi.fn(async () => ({ projects: [], ownedProjects: [] })),
  bind: vi.fn(async () => ({ bound: true })),
  comms: vi.fn(async () => ({ classification: "NON_CUI", role: "member", email: "fixture@example.test", days: 30,
    domains: [], recipients: [], messages: [], connected: false, audit: [], limits: [] })),
}));
vi.mock("../services/customerCommsStore.js", () => ({
  commsDirectory: mocks.directory, bindCommsProject: mocks.bind, customerComms: mocks.comms,
  startCustomerCommsRetention: vi.fn(),
}));
import { registerCustomerCommunications } from "./customer-communications.js";
let server: Server, base: string;
beforeAll(async () => {
  const app = express(); app.use(express.json());
  const router = express.Router();
  registerCustomerCommunications(router, { authenticatedMember: async (req, res, slug) => {
    if (req.headers["x-fixture-actor"] !== "verified" || slug !== "fixture") { res.status(403).json({ error: "denied" }); return null; }
    return { identity: { email: "fixture@example.test", clerkUserId: "fixture-id", provider: "clerk" },
      member: { id: 1, email: "fixture@example.test", role: "member", status: "active", last_seen: null } };
  } });
  app.use(router);
  await new Promise<void>(resolve => { server = app.listen(0, "127.0.0.1", resolve); });
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
afterAll(() => new Promise<void>(resolve => server.close(() => resolve())));
async function post(body: object, tenant = "fixture", verified = true) {
  return fetch(`${base}/white-label-customers/${tenant}/communications/7`, { method: "POST",
    headers: { "content-type": "application/json", ...(verified ? { "x-fixture-actor": "verified" } : {}) }, body: JSON.stringify(body) });
}
describe("customer communications HTTP boundary", () => {
  it("denies anonymous and cross-tenant calls before the store", async () => {
    expect((await post({ action: "disconnect" }, "fixture", false)).status).toBe(403);
    expect((await post({ action: "disconnect" }, "other")).status).toBe(403);
    expect(mocks.comms).not.toHaveBeenCalled();
  });
  it("rejects CUI and client supplied identity/tenant overrides", async () => {
    expect((await post({ action: "draft", classification: "CUI" })).status).toBe(400);
    expect((await post({ action: "disconnect", actor: "other" })).status).toBe(400);
    expect(mocks.comms).not.toHaveBeenCalled();
  });
  it("derives actor and project server-side and prevents browser caching", async () => {
    const response = await post({ action: "disconnect" });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(mocks.comms).toHaveBeenCalledWith("fixture", 7, { id: "fixture-id", email: "fixture@example.test", role: "member" }, { action: "disconnect" });
  });
});

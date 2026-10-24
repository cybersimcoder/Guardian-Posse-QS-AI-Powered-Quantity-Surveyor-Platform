import express from "express";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AddressInfo } from "node:net";
const state = vi.hoisted(() => ({ prepare: vi.fn() }));
vi.mock("../services/secureCommsEnrollment", () => ({ secureCommsEnrollments: state.prepare }));
vi.mock("@workspace/admin-emails", () => ({ isAdminEmail: (email: string) => email === "platform@example.test" }));
import { registerSecureCommsEnrollmentRoutes } from "./secure-comms-enrollment";
let base: string; let server: ReturnType<ReturnType<typeof express>["listen"]>;
beforeAll(async () => {
  const app = express(); app.use(express.json());
  registerSecureCommsEnrollmentRoutes(app as unknown as express.Router, {
    ready: Promise.resolve(),
    identityFor: async req => req.headers["x-verified"] === "yes"
      ? { email: String(req.headers["x-actor"]), clerkUserId: String(req.headers["x-actor"]), provider: "clerk" } : null,
    authenticatedMember: async (req, res, slug) => {
      if (req.headers["x-verified"] !== "yes") { res.status(401).json({ error: "verified_identity_required" }); return null; }
      if (slug !== "alpha" || req.headers["x-actor"] !== "owner@alpha.test") { res.status(403).json({ error: "workspace_membership_required" }); return null; }
      return { identity: { email: "owner@alpha.test", clerkUserId: "owner", provider: "clerk" },
        member: { id: 1, email: "owner@alpha.test", role: "superuser", status: "active", last_seen: null } };
    },
    requireSuperuser: (_res, member) => member.role === "superuser",
  });
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
beforeEach(() => {
  state.prepare.mockReset().mockImplementation(async scope => ({
    scope: scope.kind, workspaceSlug: scope.kind === "workspace" ? scope.slug : null,
    enrollments: [], activation: "requires_verified_enclave_enrollment", preparedCount: 0,
  }));
});
async function call(path: string, actor?: string, method = "GET", body?: object, verified = true) {
  return fetch(`${base}${path}`, { method, headers: { "content-type": "application/json",
    ...(actor ? { "x-actor": actor, "x-verified": verified ? "yes" : "no" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}) });
}
describe("server-authorized enrollment routes", () => {
  it("rejects unsigned and unverified email claims", async () => {
    expect((await call("/secure-comms/platform/enrollments")).status).toBe(401);
    expect((await call("/secure-comms/platform/enrollments", "platform@example.test", "GET", undefined, false)).status).toBe(401);
    expect(state.prepare).not.toHaveBeenCalled();
  });
  it("prepares only the server platform directory", async () => {
    const response = await call("/secure-comms/platform/enrollments", "platform@example.test", "POST");
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ scope: "platform", activation: "requires_verified_enclave_enrollment" });
    expect(state.prepare).toHaveBeenCalledWith({ kind: "platform" }, expect.any(Object), true);
  });
  it("does not inherit cross-workspace authority from platform-admin status", async () => {
    expect((await call("/white-label-customers/alpha/secure-comms/enrollments", "platform@example.test", "POST")).status).toBe(403);
    expect((await call("/white-label-customers/beta/secure-comms/enrollments", "owner@alpha.test")).status).toBe(403);
    expect(state.prepare).not.toHaveBeenCalled();
  });
  it("uses only the authenticated workspace and rejects supplied users or privileges", async () => {
    expect((await call("/white-label-customers/alpha/secure-comms/enrollments", "owner@alpha.test", "POST", { email: "outsider@example.test" })).status).toBe(400);
    const response = await call("/white-label-customers/alpha/secure-comms/enrollments", "owner@alpha.test", "POST");
    expect(response.status).toBe(200);
    expect(state.prepare).toHaveBeenCalledWith({ kind: "workspace", slug: "alpha" }, expect.any(Object), true);
  });
  it("fails closed when the durable enrollment store is unavailable", async () => {
    state.prepare.mockRejectedValueOnce(Error("db unavailable"));
    expect((await call("/secure-comms/platform/enrollments", "platform@example.test")).status).toBe(503);
  });
});

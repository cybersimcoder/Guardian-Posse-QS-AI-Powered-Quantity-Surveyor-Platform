import express from "express";
import { createServer, type Server } from "node:http";
import { once } from "node:events";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@workspace/db", () => ({ pool: { query: mocks.query } }));
import { registerPrivateMeetings } from "./private-meetings.js";

const members = [
  { memberId: 1, clerkUserId: "synthetic-a", email: "a@example.test", role: "superuser" },
  { memberId: 2, clerkUserId: "synthetic-b", email: "b@example.test", role: "viewer" },
  { memberId: 3, clerkUserId: "synthetic-c", email: "c@example.test", role: "superuser" },
];
describe("private meeting HTTP contract with server-verified synthetic identities", () => {
  let server: Server, base: string;
  beforeEach(async () => {
    mocks.query.mockImplementation(async (_sql, [slug]) => ({ rows: slug === "alpha" ? members.slice(0, 2) : members.slice(2) }));
    const app = express(); app.use(express.json());
    // A test identity resolver replaces the real Clerk verifier only in this
    // fixture; browser-supplied IDs/emails are never used by production routes.
    registerPrivateMeetings(app, { identityFor: async req =>
      members.find(m => `Bearer test-${m.clerkUserId}` === req.headers.authorization) ?? null });
    server = createServer(app); server.listen(0, "127.0.0.1"); await once(server, "listening");
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  });
  afterEach(async () => { await new Promise<void>(r => server.close(() => r())); });
  async function post(body: object, actor?: number, workspace = "alpha") {
    const response = await fetch(`${base}/white-label-customers/${workspace}/private-meetings`, {
      method: "POST", headers: { "Content-Type": "application/json",
        ...(actor !== undefined ? { Authorization: `Bearer test-${members[actor].clerkUserId}` } : {}) },
      body: JSON.stringify(body),
    });
    expect(response.headers.get("cache-control")).toBe("no-store");
    return { status: response.status, body: await response.json() };
  }
  it("denies unsigned, foreign and forged browser identities without adopting local/cloud ownership", async () => {
    expect((await post({ action: "members" })).status).toBe(401);
    expect((await post({ action: "members" }, 2)).status).toBe(403);
    expect((await post({ action: "members", clerkUserId: "synthetic-a", email: "a@example.test" }, 2)).status).toBe(400);
    expect((await post({ action: "create", peerMemberId: 3, nonCuiConfirmed: true }, 0)).status).toBe(403);
    expect((await post({ action: "create", peerMemberId: 2, nonCuiConfirmed: false }, 0)).status).toBe(400);
    const sql = String(mocks.query.mock.calls[0][0]);
    expect(sql).toContain("m.partner_slug=$1");
    expect(sql).toContain("m.status='active'");
    expect(sql).toContain("m.clerk_user_id IS NOT NULL");
    expect(sql).toContain("p.status IN ('active','onboarding')");
  });
  it("lets only the two approved members obtain room-bound admission and only the owner revoke it", async () => {
    const directory = await post({ action: "members" }, 0);
    expect(directory.body).toEqual({ members: [{ memberId: 2, email: "b@example.test" }] });
    const created = await post({ action: "create", peerMemberId: 2, nonCuiConfirmed: true }, 0);
    expect(created.status).toBe(200); expect(created.body.cuiAllowed).toBe(false);
    const roomId = created.body.roomId;
    expect((await post({ action: "admit", roomId }, 0)).body.ticket).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect((await post({ action: "admit", roomId }, 1)).status).toBe(200);
    expect((await post({ action: "admit", roomId }, 2)).status).toBe(403);
    expect((await post({ action: "admit", roomId }, 0, "beta")).status).toBe(403);
    expect((await post({ action: "revoke", roomId }, 1)).status).toBe(403);
    expect((await post({ action: "revoke", roomId }, 0)).body).toEqual({ revoked: true });
    expect((await post({ action: "admit", roomId }, 1)).status).toBe(403);
  });
  it("fails closed when authoritative membership cannot be queried", async () => {
    mocks.query.mockRejectedValue(new Error("Synthetic outage"));
    expect((await post({ action: "members" }, 0)).status).toBe(503);
  });
});

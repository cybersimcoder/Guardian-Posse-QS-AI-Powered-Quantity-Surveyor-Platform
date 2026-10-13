import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { pool } from "@workspace/db";
import { ADMIN_EMAILS } from "@workspace/admin-emails";
import { generatePlatformToken } from "../middleware/security.js";
import customerRouter, { whiteLabelCustomersReady } from "./white-label-customers.js";

const clerkMocks = vi.hoisted(() => ({ getAuth: vi.fn(), getUser: vi.fn() }));
vi.mock("@clerk/express", () => ({
  clerkMiddleware: () => (_req: unknown, _res: unknown, next: () => void) => next(),
  getAuth: clerkMocks.getAuth,
  clerkClient: { users: { getUser: clerkMocks.getUser } },
}));

const describeWithDb = process.env.DATABASE_URL && process.env.SESSION_SECRET ? describe : describe.skip;

function startServer(): Promise<{ url: string; close: () => Promise<void> }> {
  const app = express();
  app.use(express.json({ limit: "16kb" }));
  app.use("/api", customerRouter);
  const server = http.createServer(app);
  return new Promise<{ url: string; close: () => Promise<void> }>(resolve => server.listen(0, () => {
    const port = (server.address() as AddressInfo).port;
    resolve({ url: `http://127.0.0.1:${port}`, close: () => new Promise<void>(done => server.close(() => done())) });
  }));
}

function startFullAppServer(): Promise<{ url: string; close: () => Promise<void> }> {
  return import("../app.js").then(({ default: app }) => {
    const server = http.createServer(app);
    return new Promise<{ url: string; close: () => Promise<void> }>(resolve => server.listen(0, () => {
      const port = (server.address() as AddressInfo).port;
      resolve({ url: `http://127.0.0.1:${port}`, close: () => new Promise<void>(done => server.close(() => done())) });
    }));
  });
}

describeWithDb("white-label customer access API integration", () => {
  const slug = `wl-access-test-${process.pid}-${Date.now()}`;
  const legacySlug = `wl-legacy-test-${process.pid}-${Date.now()}`;
  const provisionSlug = `wl-clerk-provision-${process.pid}-${Date.now()}`;
  const ownEmail = `wl-owner-${process.pid}@example.test`;
  const otherEmail = `wl-other-${process.pid}@example.test`;
  const pendingEmail = `wl-pending-${process.pid}@example.test`;
  let ownToken = "";
  let otherToken = "";
  let pendingToken = "";
  let unverifiedToken = "";
  let server: Awaited<ReturnType<typeof startServer>>;
  let fullAppServer: Awaited<ReturnType<typeof startFullAppServer>>;
  let ownerMemberId = 0;
  let adminToken = "";
  let accounts: Map<string, { id: string; email: string; verified: boolean }>;

  beforeAll(async () => {
    await whiteLabelCustomersReady;
    ownToken = `clerk-owner-${process.pid}`;
    otherToken = `clerk-other-${process.pid}`;
    pendingToken = `clerk-pending-${process.pid}`;
    unverifiedToken = `clerk-unverified-${process.pid}`;
    adminToken = `clerk-admin-${process.pid}`;
    accounts = new Map([
      [ownToken, { id: `clerk-owner-id-${process.pid}`, email: ownEmail, verified: true }],
      [otherToken, { id: `clerk-other-id-${process.pid}`, email: otherEmail, verified: true }],
      [pendingToken, { id: `clerk-pending-id-${process.pid}`, email: pendingEmail, verified: true }],
      [unverifiedToken, { id: `clerk-unverified-id-${process.pid}`, email: pendingEmail, verified: false }],
      [adminToken, { id: `clerk-admin-id-${process.pid}`, email: ADMIN_EMAILS[0]!, verified: true }],
    ]);
    await pool.query(
      `INSERT INTO white_label_partners (slug,name,status) VALUES ($1,'White label test','active')`,
      [slug],
    );
    await pool.query(
      `INSERT INTO white_label_partners (slug,name,status) VALUES ($1,'Legacy registry fixture','active')`,
      [legacySlug],
    );
    const member = await pool.query(
      `INSERT INTO white_label_workspace_members (partner_slug,email,role,status)
       VALUES ($1,$2,'superuser','active') RETURNING id`,
      [slug, ownEmail],
    );
    ownerMemberId = member.rows[0].id;
    await pool.query(
      `INSERT INTO white_label_workspace_members (partner_slug,email,role,status)
       VALUES ($1,$2,'superuser','pending')`,
      [slug, pendingEmail],
    );
    server = await startServer();
    fullAppServer = await startFullAppServer();
  // The full application initializes hundreds of schemas; shared CI load may
  // exceed the default 10s hook budget. Initialization must still finish.
  }, 60_000);

  beforeEach(() => {
    clerkMocks.getAuth.mockImplementation((req: { headers: { authorization?: string } }) => {
      const authorization = req.headers.authorization ?? "";
      const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
      const account = accounts.get(token);
      return account ? { userId: account.id, sessionClaims: { userId: account.id } } : { userId: null, sessionClaims: null };
    });
    clerkMocks.getUser.mockImplementation(async (id: string) => {
      const account = [...accounts.values()].find(item => item.id === id);
      if (!account) throw new Error("Clerk test user not found");
      const emailId = `${id}-email`;
      return {
        id,
        primaryEmailAddressId: emailId,
        emailAddresses: [{
          id: emailId,
          emailAddress: account.email,
          verification: { status: account.verified ? "verified" : "unverified" },
        }],
      };
    });
  });

  afterAll(async () => {
    if (server) await server.close();
    if (fullAppServer) await fullAppServer.close();
    await pool.query("DELETE FROM white_label_customer_audit WHERE partner_slug=$1", [slug]);
    await pool.query("DELETE FROM white_label_customer_api_keys WHERE partner_slug=$1", [slug]);
    await pool.query("DELETE FROM white_label_workspace_members WHERE partner_slug=$1", [slug]);
    await pool.query("DELETE FROM white_label_partners WHERE slug=$1", [slug]);
    await pool.query("DELETE FROM white_label_partners WHERE slug=$1", [legacySlug]);
    await pool.query("DELETE FROM white_label_customer_audit WHERE partner_slug=$1", [provisionSlug]);
    await pool.query("DELETE FROM white_label_customer_api_keys WHERE partner_slug=$1", [provisionSlug]);
    await pool.query("DELETE FROM white_label_workspace_members WHERE partner_slug=$1", [provisionSlug]);
    await pool.query("DELETE FROM white_label_partners WHERE slug=$1", [provisionSlug]);
  });

  it("rejects unauthenticated access and denies a signed-in user from another tenant", async () => {
    const anonymous = await fetch(`${server.url}/api/white-label-customers/${slug}/users`);
    expect(anonymous.status).toBe(401);
    expect((await fetch(`${server.url}/api/white-label-customers/me`)).status).toBe(401);

    const crossTenant = await fetch(`${server.url}/api/white-label-customers/${slug}/users`, {
      headers: { Authorization: `Bearer ${otherToken}` },
    });
    expect(crossTenant.status).toBe(403);
    const crossTenantAudit = await fetch(`${server.url}/api/white-label-customers/${slug}/audit`, {
      headers: { Authorization: `Bearer ${otherToken}` },
    });
    expect(crossTenantAudit.status).toBe(403);

    const otherMemberships = await fetch(`${server.url}/api/white-label-customers/me`, {
      headers: { Authorization: `Bearer ${otherToken}` },
    });
    expect(await otherMemberships.json()).toEqual({ memberships: [], canProvision: false });
  });

  it("rejects platform JWT and unverified Clerk identity without activating a pending invite", async () => {
    const platformToken = generatePlatformToken(`chosen-id-${process.pid}`, pendingEmail, "Chosen Mailbox", "admin");
    for (const token of [platformToken, unverifiedToken]) {
      const response = await fetch(`${server.url}/api/white-label-customers/${slug}/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(response.status).toBe(401);
    }
    const pending = await pool.query(
      `SELECT status,clerk_user_id FROM white_label_workspace_members
       WHERE partner_slug=$1 AND LOWER(email)=$2`,
      [slug, pendingEmail],
    );
    expect(pending.rows[0]).toEqual({ status: "pending", clerk_user_id: null });
  });

  it("activates an invitation only when Clerk reports the matching verified email", async () => {
    const response = await fetch(`${server.url}/api/white-label-customers/${slug}/me`, {
      headers: { Authorization: `Bearer ${pendingToken}` },
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ role: "superuser", status: "active" });
    const linked = await pool.query(
      `SELECT status,clerk_user_id FROM white_label_workspace_members
       WHERE partner_slug=$1 AND LOWER(email)=$2`,
      [slug, pendingEmail],
    );
    expect(linked.rows[0]).toEqual({
      status: "active",
      clerk_user_id: `clerk-pending-id-${process.pid}`,
    });
  });

  it("rejects no-auth and platform-JWT admin provisioning, but permits verified Clerk allowlisted admin", async () => {
    const payload = { slug: provisionSlug, name: "Clerk provisioned", superUserEmail: pendingEmail };
    const anonymous = await fetch(`${server.url}/api/white-label-customers`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    expect(anonymous.status).toBe(401);

    const platformAdmin = generatePlatformToken(`chosen-admin-${process.pid}`, ADMIN_EMAILS[0]!, "Chosen Admin Mailbox", "admin");
    const unverifiedAdmin = await fetch(`${server.url}/api/white-label-customers`, {
      method: "POST",
      headers: { Authorization: `Bearer ${platformAdmin}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    expect(unverifiedAdmin.status).toBe(401);
    expect((await pool.query("SELECT slug FROM white_label_partners WHERE slug=$1", [provisionSlug])).rows).toHaveLength(0);

    const provisioned = await fetch(`${server.url}/api/white-label-customers`, {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    expect(provisioned.status).toBe(201);
    expect(await provisioned.json()).toMatchObject({
      initialSuperuser: { email: pendingEmail, role: "superuser", status: "pending" },
    });
    const initial = await pool.query(
      `SELECT COUNT(*)::int AS count FROM white_label_workspace_members
       WHERE partner_slug=$1 AND role='superuser' AND status='pending'`,
      [provisionSlug],
    );
    expect(initial.rows[0].count).toBe(1);
    const directory = await fetch(`${server.url}/api/white-label-customers/me`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(await directory.json()).toEqual({ memberships: [], canProvision: true });
  });

  it("rejects a legacy registry slug collision without mutating the existing record", async () => {
    const response = await fetch(`${server.url}/api/white-label-customers`, {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ slug: legacySlug, name: "Replacement", superUserEmail: ownEmail }),
    });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "customer_slug_already_registered" });
    const existing = await pool.query("SELECT name,status FROM white_label_partners WHERE slug=$1", [legacySlug]);
    expect(existing.rows[0]).toEqual({ name: "Legacy registry fixture", status: "active" });
  });

  it("returns only the verified caller's memberships from the authenticated router", async () => {
    const response = await fetch(`${server.url}/api/white-label-customers/me`, {
      headers: { Authorization: `Bearer ${ownToken}` },
    });
    expect(response.status).toBe(200);
    const result = await response.json() as { memberships: Array<Record<string, unknown>> };
    expect(result).toEqual({
      memberships: [{ slug, name: "White label test", role: "superuser", status: "active" }],
      canProvision: false,
    });
    expect(Object.keys(result.memberships[0]).sort()).toEqual(["name", "role", "slug", "status"]);
  });

  it("creates, lists, uses, and revokes a tenant-scoped read-only API key", async () => {
    const created = await fetch(`${server.url}/api/white-label-customers/${slug}/api-keys`, {
      method: "POST",
      headers: { Authorization: `Bearer ${ownToken}`, "Content-Type": "application/json" },
      body: "{}",
    });
    expect(created.status).toBe(201);
    const payload = await created.json() as { apiKey: string; key: { id: number }; scope: string[] };
    expect(payload.apiKey).toMatch(/^wl_/);
    expect(payload.scope).toEqual(["GET /white-label/connect/status"]);

    const stored = await pool.query(
      "SELECT key_hash FROM white_label_customer_api_keys WHERE id=$1 AND partner_slug=$2",
      [payload.key.id, slug],
    );
    expect(stored.rows[0].key_hash).not.toBe(payload.apiKey);

    const listing = await fetch(`${server.url}/api/white-label-customers/${slug}/api-keys`, {
      headers: { Authorization: `Bearer ${ownToken}` },
    });
    expect(listing.status).toBe(200);
    const listed = await listing.json() as { keys: Array<Record<string, unknown>> };
    expect(JSON.stringify(listed)).not.toContain(payload.apiKey);

    // The fake Clerk identity above is intentionally accepted only by the
    // route-level test server; it is not a Clerk-signed JWT. Exercise this
    // machine credential through the real app ingress and its two Clerk passes.
    const connected = await fetch(`${fullAppServer.url}/api/white-label/connect/status`, {
      headers: { "X-White-Label-Key": payload.apiKey },
    });
    expect(connected.status).toBe(200);
    const usage = await pool.query("SELECT last_used_at FROM white_label_customer_api_keys WHERE id=$1", [payload.key.id]);
    expect(usage.rows[0].last_used_at).toBeTruthy();

    const revoked = await fetch(`${server.url}/api/white-label-customers/${slug}/api-keys/${payload.key.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${ownToken}` },
    });
    expect(revoked.status).toBe(200);
    const denied = await fetch(`${fullAppServer.url}/api/white-label/connect/status`, {
      headers: { "X-White-Label-Key": payload.apiKey },
    });
    expect(denied.status).toBe(401);
    expect(await denied.json()).toEqual({ error: "invalid_or_revoked_api_key" });
  });

  it("exposes scoped user and API-key audit events without credential material", async () => {
    const createResponse = await fetch(`${server.url}/api/white-label-customers/${slug}/api-keys`, {
      method: "POST",
      headers: { Authorization: `Bearer ${ownToken}`, "Content-Type": "application/json" },
      body: "{}",
    });
    const created = await createResponse.json() as { apiKey: string; key: { id: number } };
    const statusResponse = await fetch(`${fullAppServer.url}/api/white-label/connect/status`, {
      headers: { "X-White-Label-Key": created.apiKey },
    });
    expect(statusResponse.status).toBe(200);
    const audit = await fetch(`${server.url}/api/white-label-customers/${slug}/audit?limit=100`, {
      headers: { Authorization: `Bearer ${ownToken}` },
    });
    expect(audit.status).toBe(200);
    const events = await audit.json() as { events: Array<Record<string, unknown>> };
    expect(events.events.some(event => event.action === "api_key_created")).toBe(true);
    expect(events.events.some(event => event.action === "connect_status_read")).toBe(true);
    expect(JSON.stringify(events)).not.toContain(created.apiKey);
    const oversizedPage = await fetch(`${server.url}/api/white-label-customers/${slug}/audit?limit=101`, {
      headers: { Authorization: `Bearer ${ownToken}` },
    });
    expect(oversizedPage.status).toBe(400);
  });

  it("serializes concurrent superuser disables so one active superuser remains", async () => {
    // Earlier tests may have activated the pending invite; isolate this race
    // to exactly the two superusers being disabled below.
    await pool.query(
      `UPDATE white_label_workspace_members SET status='pending', clerk_user_id=NULL
       WHERE partner_slug=$1 AND email=$2`,
      [slug, pendingEmail],
    );
    const extra = await pool.query(
      `INSERT INTO white_label_workspace_members (partner_slug,email,role,status)
       VALUES ($1,$2,'superuser','active') RETURNING id`,
      [slug, `wl-extra-${process.pid}@example.test`],
    );
    const responses = await Promise.all([
      fetch(`${server.url}/api/white-label-customers/${slug}/users/${ownerMemberId}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${ownToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ status: "disabled" }),
      }),
      fetch(`${server.url}/api/white-label-customers/${slug}/users/${extra.rows[0].id}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${ownToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ status: "disabled" }),
      }),
    ]);
    expect(responses.filter(response => response.status === 200)).toHaveLength(1);
    const active = await pool.query(
      `SELECT COUNT(*)::int AS count FROM white_label_workspace_members
       WHERE partner_slug=$1 AND role='superuser' AND status='active'`,
      [slug],
    );
    expect(active.rows[0].count).toBeGreaterThanOrEqual(1);
    await pool.query(
      `UPDATE white_label_workspace_members SET status='active' WHERE partner_slug=$1 AND role='superuser'`,
      [slug],
    );
  });

  it("does not use an id from the caller as their membership identity", async () => {
    const response = await fetch(`${server.url}/api/white-label-customers/${slug}/users`, {
      headers: { Authorization: `Bearer ${otherToken}`, "X-User-Id": String(ownerMemberId) },
    });
    expect(response.status).toBe(403);
  });
});
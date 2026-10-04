import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { Pool } from "pg";
import { readFileSync } from "node:fs";
import { createLocalGovernorRouter } from "./local-governor.js";
import { canonicalLocal, registrationReceipt } from "../lib/local-governor.js";

const enabled = process.env.LOCAL_GOVERNOR_EPHEMERAL === "1";
const owner = "00000000-0000-4000-8000-000000000001";
const other = "00000000-0000-4000-8000-000000000002";
const viewer = "00000000-0000-4000-8000-000000000003";
const requestId = "10000000-0000-4000-8000-000000000001";
describe.skipIf(!enabled)("local Governor real PostgreSQL isolation", () => {
  const db = new Pool();
  let server: http.Server, base: string, projectId: number;
  beforeAll(async () => {
    // This suite is only launched by the disposable Unix-socket runner.
    if (!process.env.PGHOST?.startsWith("/tmp/gp_local_governor_") || process.env.PGDATABASE !== "local_governor_test")
      throw Error("Refusing non-disposable database");
    await db.query(`CREATE TABLE platform_users(id UUID PRIMARY KEY, role TEXT NOT NULL, active BOOLEAN NOT NULL);
      INSERT INTO platform_users VALUES('${owner}','operator',true),('${other}','superAdmin',true),('${viewer}','viewer',true)`);
    await db.query(readFileSync(new URL("../../../../scripts/offline/sql/local-governor.sql", import.meta.url), "utf8"));
    const app = express(); app.use(express.json());
    app.use(createLocalGovernorRouter(db, (req: any, res, next) => {
      const id = req.headers["x-fixture-sub"];
      if (!id) { res.status(401).json({ error: "required" }); return; }
      req.platformUserId = id; req.platformRole = "superAdmin"; // stale/spoofed role must have no authority
      next();
    }));
    server = http.createServer(app); await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/platform/hub-governor`;
  });
  afterAll(async () => { await new Promise<void>(resolve => server?.close(() => resolve())); await db.end(); });
  const request = (path: string, user: string | null = owner, body?: object, cookie?: string) => fetch(base + path, {
    method: body ? "POST" : "GET", headers: {
      ...(user ? { "x-fixture-sub": user } : {}), ...(body ? { "Content-Type": "application/json" } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    }, ...(body ? { body: JSON.stringify(body) } : {}),
  });
  it("requires an unambiguous stable authenticated local account", async () => {
    expect((await request("/projects", null)).status).toBe(401);
    expect((await request("/projects", "email@example.invalid")).status).toBe(401);
    expect((await request("/projects", owner, undefined, "clerk=fixture")).status).toBe(401);
  });
  it("registers ownership and one canonical, time-bound receipt atomically", async () => {
    const response = await request("/projects", owner, { name: "Local owned project", requestId });
    expect(response.status).toBe(201); const data = await response.json(); projectId = data.project.id;
    expect(data.ownerUserId).toBe(owner); expect(data.replayed).toBe(false);
    const evidence = await (await request(`/evidence?projectId=${projectId}`)).json();
    expect(evidence.exportFormat).toBe("guardian-local-governor-v1");
    expect(evidence.receipts).toHaveLength(1);
    const expected = registrationReceipt(projectId, owner, "Local owned project", data.project.createdAt);
    expect(evidence.receipts[0].receiptHash).toBe(expected.receipt.receiptHash);
    const row = (await db.query("SELECT preimage FROM guardian_local_governor_receipts WHERE project_id=$1", [projectId])).rows[0];
    expect(row.preimage).toBe(expected.preimage);
    expect(evidence.proposals).toEqual([]); expect(evidence.approvals).toEqual([]);
  });
  it("uses owner-bound idempotency, including concurrent exact retries", async () => {
    const responses = await Promise.all([1, 2].map(() => request("/projects", owner, { name: "Local owned project", requestId })));
    expect(responses.every(r => r.status === 200)).toBe(true);
    expect((await db.query("SELECT count(*)::int AS n FROM guardian_local_governor_receipts WHERE project_id=$1", [projectId])).rows[0].n).toBe(1);
    expect((await request("/projects", owner, { name: "Changed", requestId })).status).toBe(409);
    const fresh = "10000000-0000-4000-8000-000000000007";
    const initial = await Promise.all([1, 2].map(() => request("/projects", owner, { name: "Concurrent first create", requestId: fresh })));
    expect(initial.map(r => r.status).sort()).toEqual([200, 201]);
    expect((await db.query("SELECT count(*)::int AS n FROM guardian_local_projects WHERE request_id=$1", [fresh])).rows[0].n).toBe(1);
  });
  it("rejects cross-owner access even for another local superAdmin", async () => {
    expect((await request(`/evidence?projectId=${projectId}`, other)).status).toBe(404);
    expect((await (await request("/projects", other)).json()).projects).toEqual([]);
    expect((await request(`/evidence?projectId=${projectId + 900000}`, other)).status).toBe(404);
  });
  it("rejects caller-supplied ownership and current viewer creation despite cached admin role", async () => {
    expect((await request("/projects", owner, { name: "Forgery", requestId, ownerUserId: other })).status).toBe(400);
    expect((await request("/projects", viewer, { name: "Viewer", requestId })).status).toBe(403);
    expect((await request("/projects?ownerUserId=" + owner, other)).status).toBe(400);
  });
  it("enforces current account deactivation on reads", async () => {
    await db.query("UPDATE platform_users SET active=false WHERE id=$1", [owner]);
    expect((await request(`/evidence?projectId=${projectId}`)).status).toBe(401);
    await db.query("UPDATE platform_users SET active=true WHERE id=$1", [owner]);
  });
  it("rolls project registration back when receipt insertion fails", async () => {
    await db.query(`CREATE FUNCTION reject_receipt() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture'; END $$;
      CREATE TRIGGER fixture_reject BEFORE INSERT ON guardian_local_governor_receipts FOR EACH ROW EXECUTE FUNCTION reject_receipt()`);
    const fresh = "10000000-0000-4000-8000-000000000009";
    expect((await request("/projects", owner, { name: "Must rollback", requestId: fresh })).status).toBe(503);
    expect((await db.query("SELECT count(*)::int AS n FROM guardian_local_projects WHERE request_id=$1", [fresh])).rows[0].n).toBe(0);
    await db.query("DROP TRIGGER fixture_reject ON guardian_local_governor_receipts");
  });
  it("rejects receipt metadata/time tampering rather than returning trusted-looking evidence", async () => {
    await db.query("UPDATE guardian_local_governor_receipts SET receipt=jsonb_set(receipt,'{createdAt}','\"2030-01-01T00:00:00.000Z\"') WHERE project_id=$1", [projectId]);
    expect((await request(`/evidence?projectId=${projectId}`)).status).toBe(503);
    expect(canonicalLocal({ b: 2, a: 1 })).toBe('{"a":1,"b":2}');
  });
});
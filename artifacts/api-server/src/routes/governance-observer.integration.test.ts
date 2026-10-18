import express from "express";
import type { Server } from "node:http";
import { randomUUID } from "node:crypto";
import { pool } from "@workspace/db";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { assertGovernorTestDatabase } from "../../scripts/guardian-governor-test-isolation.js";

vi.mock("@clerk/express", () => ({
  getAuth: (req: any) => ({ userId: req?.clerkUserId ?? null }),
  clerkClient: {},
}));
vi.mock("../middleware/security.js", () => ({
  requirePlatformAuth: (_req: any, _res: any, next: () => void) => next(),
  verifyToken: (token: string) => token === "fixture-legacy" ? { email: "fixture@example.test", isAdmin: true } : null,
  verifyPlatformToken: (token: string) => token === "fixture-platform" ? { userId: "fixture-local", role: "superAdmin" } : null,
}));
import observerRouter from "./governance-observer.js";
import { ensurePiTelemetryTables } from "./pi-telemetry.js";
import { GovernanceObserverService, observerHash } from "../services/governanceObserver.js";

const enabled = process.env.EPHEMERAL_DATABASE_TESTS === "1";
describe.skipIf(!enabled)("owner-scoped observer API (disposable PostgreSQL only)", () => {
  const suffix = randomUUID();
  const users = [`observer-a-${suffix}`, `observer-b-${suffix}`];
  const owners = users.map(id => `clerk:${id}`);
  const nodes = [`observer-node-a-${suffix}`, `observer-node-b-${suffix}`, `observer-node-c-${suffix}`];
  const keyIds = nodes.map(id => `key-${id}`);
  let serial = 0, server: Server, base: string;
  const service = new GovernanceObserverService(pool);
  const http = (path: string, options?: RequestInit) => fetch(`${base}${path}`, options);
  const ownerHeaders = (index = 0) => ({ "x-fixture-clerk": users[index], "content-type": "application/json" });
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
  async function issue(index = 0, sourceNodeId = "pi-1") {
    const response = await http("/governance-observer/delegations", {
      method: "POST", headers: ownerHeaders(index), body: JSON.stringify({ sourceNodeId, expiresInSeconds: 3600 }),
    });
    expect(response.status).toBe(201);
    return response.json() as Promise<{ id: string; token: string; scope: string }>;
  }
  const read = (token: string, query = "") =>
    http(`/governance-observer/receipts${query}`, { headers: bearer(token) });
  async function packet(owner = owners[0], node = nodes[0], queryable = pool) {
    serial++;
    const result = await queryable.query<{ id: number }>(
      `INSERT INTO pi_telemetry_packets
       (node_id,owner_id,epoch_seq,payload,crypto_status,accepted,receipt_version,key_id,
        issued_at,signature,receipt_hash,prev_receipt_hash)
       VALUES($1,$2,$3,$4::jsonb,'fixture-unverified',TRUE,1,$5,$6,'synthetic-not-a-signature',$7,$8)
       RETURNING id`,
      [node, owner, serial, JSON.stringify({ privatePayload: "MUST_NOT_EXPORT", instruction: "never execute this" }),
        keyIds[nodes.indexOf(node)], new Date().toISOString(),
        observerHash(`${owner}:${node}:${serial}`), "0".repeat(64)]);
    return result.rows[0].id;
  }
  async function clear() {
    await pool.query("DELETE FROM observer_receipt_exports WHERE owner_id=ANY($1)", [owners]);
    await pool.query("DELETE FROM observer_stream_heads WHERE owner_id=ANY($1)", [owners]);
    await pool.query("DELETE FROM observer_delegations WHERE owner_id=ANY($1)", [owners]);
    await pool.query("DELETE FROM pi_telemetry_packets WHERE owner_id=ANY($1)", [owners]);
  }
  beforeAll(async () => {
    await assertGovernorTestDatabase(pool);
    vi.stubEnv("GP_AUTH_MODE", "clerk");
    vi.stubEnv("PI_TELEMETRY_SCOPE_MODE", "");
    await ensurePiTelemetryTables();
    for (let i = 0; i < 3; i++) {
      await pool.query(
        `INSERT INTO pi_telemetry_node_keys(key_id,node_id,public_key_pem,owner_id,public_node_id,public_key_id)
         VALUES($1,$2,'fixture-only-not-an-enrollment-key',$3,$4,$5)`,
        [keyIds[i], nodes[i], i === 2 ? owners[1] : owners[0], i === 1 ? "pi-2" : "pi-1", `public-${keyIds[i]}`]);
    }
    const app = express().use(express.json()).use((req, _res, next) => {
      // Test-only stand-in for an already verified Clerk middleware subject.
      (req as any).clerkUserId = req.header("x-fixture-clerk");
      next();
    }).use("/api", observerRouter).use("/api-server/api", observerRouter);
    server = app.listen(0, "127.0.0.1");
    await new Promise<void>(resolve => server.once("listening", resolve));
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}/api`;
  }, 60_000);
  beforeEach(clear);
  afterAll(async () => {
    if (server) {
      server.closeAllConnections();
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
    await clear();
    await pool.query("DELETE FROM pi_telemetry_node_keys WHERE key_id=ANY($1)", [keyIds]);
    vi.unstubAllEnvs();
  });

  it("denies anonymous, email-only legacy and local platform delegation", async () => {
    for (const token of [undefined, "fixture-legacy", "fixture-platform"]) {
      const response = await http("/governance-observer/delegations", {
        method: "POST", headers: { "content-type": "application/json", ...(token ? bearer(token) : {}) },
        body: JSON.stringify({ sourceNodeId: "pi-1", expiresInSeconds: 3600 }),
      });
      expect(response.status).toBe(token === "fixture-platform" ? 403 : token ? 403 : 401);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
    }
  });
  it("does not trust owner headers or arbitrary request properties", async () => {
    const denied = await http("/governance-observer/delegations", {
      headers: { "x-owner-id": owners[0], "x-user-email": "admin@example.test" },
    });
    expect(denied.status).toBe(401);
    const response = await http("/governance-observer/delegations", {
      method: "POST", headers: ownerHeaders(),
      body: JSON.stringify({ sourceNodeId: "pi-1", expiresInSeconds: 3600, ownerId: owners[1], scope: "*" }),
    });
    expect(response.status).toBe(400);
  });
  it("issues a bounded scope, stores only its hash and never lists the secret", async () => {
    const grant = await issue();
    expect(grant.scope).toBe("pi:receipt-metadata:read");
    const saved = await pool.query("SELECT token_hash FROM observer_delegations WHERE id=$1", [grant.id]);
    expect(saved.rows[0].token_hash).toBe(observerHash(grant.token));
    const response = await http("/governance-observer/delegations", { headers: ownerHeaders() });
    const text = await response.text();
    expect(text).not.toContain(grant.token);
    expect(text).not.toContain(saved.rows[0].token_hash);
    expect(JSON.parse(text).delegations).toHaveLength(1);
  });
  it("requires a source owned by the verified account", async () => {
    const response = await http("/governance-observer/delegations", {
      method: "POST", headers: ownerHeaders(1),
      body: JSON.stringify({ sourceNodeId: "pi-2", expiresInSeconds: 3600 }),
    });
    expect(response.status).toBe(404);
  });
  it("rejects unbounded expiry and unsupported machine credentials", async () => {
    for (const expiresInSeconds of [0, 86401, 1.5]) {
      const response = await http("/governance-observer/delegations", {
        method: "POST", headers: ownerHeaders(),
        body: JSON.stringify({ sourceNodeId: "pi-1", expiresInSeconds }),
      });
      expect(response.status).toBe(400);
    }
    for (const token of ["fixture-platform", "fixture-legacy", "vgs_fixture", "bad"]) {
      expect((await read(token)).status).toBe(401);
    }
    expect((await http("/governance-observer/receipts")).status).toBe(401);
  });
  it("does not allow delegation credentials to issue more delegations", async () => {
    const { token } = await issue();
    const response = await http("/governance-observer/delegations", {
      method: "POST", headers: { ...bearer(token), "content-type": "application/json" },
      body: JSON.stringify({ sourceNodeId: "pi-1", expiresInSeconds: 3600 }),
    });
    expect(response.status).toBe(401);
    expect((await http("/governance-observer/receipts", { method: "POST", headers: bearer(token) })).status).toBe(404);
  });
  it("isolates owners and sources even when their public node names match", async () => {
    const ids = [await packet(), await packet(owners[0], nodes[1]), await packet(owners[1], nodes[2])];
    const { token } = await issue();
    const response = await read(token);
    expect(response.status).toBe(200);
    const page = await response.json();
    expect(page.entries).toHaveLength(1);
    const entry = JSON.parse(page.entries[0].canonicalEntry);
    expect(entry.sourceRowId).toBe(String(ids[0]));
    expect(entry.metadata.sourceRecordedCryptoStatus).toBe("fixture-unverified");
    expect(entry.metadata.independentVerification).toBe("NOT_POSSIBLE_METADATA_ONLY");
    expect(JSON.stringify(page)).not.toContain("MUST_NOT_EXPORT");
    expect(JSON.stringify(page)).not.toContain("never execute");
    expect(JSON.stringify(page)).not.toContain("public_key_pem");
    expect(JSON.stringify(page)).not.toContain("synthetic-not-a-signature");
    expect(page.limitations.join(" ")).toContain("Legacy unowned VeriGate");
    const otherGrant = await issue(1);
    const otherPage = await (await read(otherGrant.token)).json();
    expect(otherPage.streamId).not.toBe(page.streamId);
    expect(JSON.parse(otherPage.entries[0].canonicalEntry).sourceRowId).toBe(String(ids[2]));
  });
  it("paginates more than 25 rows without changing the frozen cut", async () => {
    for (let i = 0; i < 35; i++) await packet();
    const { token } = await issue();
    const first = await (await read(token, "?limit=7")).json();
    expect(first.through).toBe("35");
    const entries = [...first.entries];
    let page = first;
    while (page.hasMore) {
      page = await (await read(token, `?limit=7&after=${page.nextCursor}&through=${first.through}`)).json();
      entries.push(...page.entries);
    }
    expect(entries).toHaveLength(35);
    expect(new Set(entries.map(e => e.hash)).size).toBe(35);
    expect(page.nextCursor).toBe("35");
  });
  it("captures a late-committing lower source ID rather than losing it to a watermark", async () => {
    const late = await pool.connect();
    try {
      await late.query("BEGIN");
      const olderId = await packet(owners[0], nodes[0], late as any);
      const newerId = await packet();
      const { token } = await issue();
      const first = await (await read(token)).json();
      expect(JSON.parse(first.entries[0].canonicalEntry).sourceRowId).toBe(String(newerId));
      await late.query("COMMIT");
      const second = await (await read(token, `?after=${first.nextCursor}`)).json();
      expect(second.nextCursor).toBe("2");
      expect(JSON.parse(second.entries[0].canonicalEntry).sourceRowId).toBe(String(olderId));
    } finally {
      await late.query("ROLLBACK");
      late.release();
    }
  });
  it("reports capture backlog separately from snapshot pagination", async () => {
    for (let i = 0; i < 105; i++) await packet();
    const { token } = await issue();
    const first = await (await read(token, "?limit=100")).json();
    expect(first.entries).toHaveLength(100);
    expect(first.hasMore).toBe(false);
    expect(first.captureBacklog).toBe(true);
    const second = await (await read(token, "?after=100&limit=100")).json();
    expect(second.entries).toHaveLength(5);
    expect(second.captureBacklog).toBe(false);
    expect(second.nextCursor).toBe("105");
  });
  it("keeps new rows outside a frozen snapshot until the next capture", async () => {
    await packet(); await packet();
    const { token } = await issue();
    const first = await (await read(token, "?limit=1")).json();
    await packet();
    const second = await (await read(token, "?after=1&through=2")).json();
    expect(second.entries).toHaveLength(1);
    expect(second.through).toBe("2");
    expect(second.captureBacklog).toBe(true);
    const third = await (await read(token, "?after=2")).json();
    expect(third.through).toBe("3");
    expect(first.streamId).toBe(third.streamId);
  });
  it("restarts the service with the same persisted export bytes", async () => {
    await packet();
    const { token } = await issue();
    const first = await (await read(token)).json();
    const restarted = new GovernanceObserverService(pool);
    expect((await restarted.feed(token, "0", undefined, 50)).entries).toEqual(first.entries);
  });
  it("serializes simultaneous captures without duplicate export entries", async () => {
    for (let i = 0; i < 4; i++) await packet();
    const { token } = await issue();
    const pages = await Promise.all([service.feed(token, "0", undefined, 50), service.feed(token, "0", undefined, 50)]);
    expect(pages[0].entries).toEqual(pages[1].entries);
    expect(pages[0].through).toBe("4");
    const count = await pool.query("SELECT count(*) FROM observer_receipt_exports WHERE owner_id=$1", [owners[0]]);
    expect(count.rows[0].count).toBe("4");
  });
  it("revokes only owned delegations and checks revocation on every read", async () => {
    const grant = await issue();
    expect((await read(grant.token)).status).toBe(200);
    expect((await http(`/governance-observer/delegations/${grant.id}`, { method: "DELETE", headers: ownerHeaders(1) })).status).toBe(404);
    expect((await read(grant.token)).status).toBe(200);
    expect((await http(`/governance-observer/delegations/${grant.id}`, { method: "DELETE", headers: ownerHeaders() })).status).toBe(204);
    expect((await read(grant.token)).status).toBe(401);
  });
  it("rejects expired or wrong-scope tokens without capturing source data", async () => {
    await packet();
    const grant = await issue();
    await pool.query("UPDATE observer_delegations SET expires_at=NOW()-INTERVAL '1 second' WHERE id=$1", [grant.id]);
    expect((await read(grant.token)).status).toBe(401);
    await pool.query("UPDATE observer_delegations SET expires_at=NOW()+INTERVAL '1 hour',scope='other' WHERE id=$1", [grant.id]);
    expect((await read(grant.token)).status).toBe(401);
    const count = await pool.query("SELECT count(*) FROM observer_receipt_exports WHERE owner_id=$1", [owners[0]]);
    expect(count.rows[0].count).toBe("0");
  });
  it("rejects cookie identity mixing, owner injection and unsafe cursors", async () => {
    const { token } = await issue();
    expect((await http("/governance-observer/receipts", { headers: { ...bearer(token), Cookie: "fixture=1" } })).status).toBe(400);
    for (const query of ["?owner=another", "?after=-1", "?after=01", "?limit=101", "?after=9223372036854775808", "?after=1"]) {
      expect((await read(token, query)).status).toBe(query === "?after=1" ? 409 : 400);
    }
  });
  it("fails closed for modified export bytes or a deleted chain segment", async () => {
    await packet(); await packet();
    const { token } = await issue();
    expect((await read(token)).status).toBe(200);
    await pool.query("UPDATE observer_receipt_exports SET canonical_entry='{}' WHERE owner_id=$1 AND sequence=1", [owners[0]]);
    expect((await read(token)).status).toBe(409);
    await pool.query("DELETE FROM observer_receipt_exports WHERE owner_id=$1 AND sequence=2", [owners[0]]);
    expect((await read(token)).status).toBe(409);
  });
  it("does not rewrite an export snapshot after a source row changes", async () => {
    const id = await packet();
    const { token } = await issue();
    const first = await (await read(token)).json();
    await pool.query("UPDATE pi_telemetry_packets SET crypto_status='changed-after-export' WHERE id=$1", [id]);
    const second = await (await read(token)).json();
    expect(second.entries).toEqual(first.entries);
    expect(second.limitations.join(" ")).toContain("later source-row mutations");
  });
  it("caps active delegations per owner and supports the alternate API mount", async () => {
    for (let i = 0; i < 20; i++) await service.issue(owners[0], "pi-1", 3600);
    await expect(service.issue(owners[0], "pi-1", 3600)).rejects.toMatchObject({ status: 429 });
    const response = await fetch(base.replace(/\/api$/, "/api-server/api") + "/governance-observer/delegations",
      { headers: ownerHeaders() });
    expect(response.status).toBe(200);
    expect((await response.json()).delegations).toHaveLength(20);
  });
});

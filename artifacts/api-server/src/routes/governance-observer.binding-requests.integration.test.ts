import { createHash, generateKeyPairSync, randomUUID } from "node:crypto";
import express from "express";
import type { Server } from "node:http";
import { pool } from "@workspace/db";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { assertGovernorTestDatabase } from "../../scripts/guardian-governor-test-isolation.js";
import {
  CreateObserverBindingRequestResponse, ListObserverBindingRequestsResponse,
} from "@workspace/api-zod";
import { GovernanceBindingRequests } from "../services/governanceBindingRequests.js";
import { observerCanonical, observerHash, type ObserverPool } from "../services/governanceObserver.js";

vi.mock("@clerk/express", () => ({
  getAuth: (req: any) => ({ userId: req?.clerkUserId ?? null }), clerkClient: {},
}));
vi.mock("../middleware/security.js", () => ({
  requirePlatformAuth: (_req: any, _res: any, next: () => void) => next(),
  verifyToken: (t: string) => t === "fixture-legacy" ? { email: "fixture@example.test", isAdmin: true } : null,
  verifyPlatformToken: (t: string) => t === "fixture-platform" ? { userId: "fixture-local" } : null,
}));
import observerRouter from "./governance-observer.js";
import { ensurePiTelemetryTables } from "./pi-telemetry.js";

describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")("durable binding human review (disposable PostgreSQL)", () => {
  const suffix = randomUUID();
  let server: Server | undefined, base: string, isolated = false;
  const owner = `fixture-owner-${suffix}`, reviewer = `fixture-reviewer-${suffix}`, stranger = `fixture-stranger-${suffix}`;
  const subject = (id: string) => `clerk:${id}`;
  const node = `fixture-pi1-${suffix}`, keyId = `fixture-legacy-${suffix}`;
  const pair = generateKeyPairSync("ed25519");
  const pem = pair.publicKey.export({ type: "spki", format: "pem" }).toString();
  const pin = createHash("sha256").update(pair.publicKey.export({ type: "spki", format: "der" })).digest("hex");
  const input = () => ({
    sourceNodeId: node, expectedSpkiSha256: pin, reviewerSubject: subject(reviewer),
    localHostRef: "fixture-local-verifier", custodyPolicySha256: "b".repeat(64),
    expiresInSeconds: 3600, ownerAttestation: true,
  });
  function request(path = "", actor: string | null = owner, method = "GET", body?: unknown, extraHeaders = {}) {
    return fetch(`${base}/governance-observer/binding-requests${path}`, {
      method, headers: { ...(actor ? { "x-fixture-owner": actor } : {}),
        ...(body !== undefined ? { "content-type": "application/json" } : {}), ...extraHeaders },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  }
  async function create(actor = owner, body = input(), attest = true) {
    const response = await request("", actor, "POST", body);
    expect(response.status).toBe(201);
    const row = CreateObserverBindingRequestResponse.parse(await response.json());
    if (!attest) return row;
    const attestation = await request(`/${row.id}/attest`, actor, "POST", { expectedDigest: row.scopeDigest, ownerAttestation: true });
    expect(attestation.status).toBe(200);
    return CreateObserverBindingRequestResponse.parse(await attestation.json());
  }
  const decision = (digest: string, d = "APPROVE") => ({
    expectedDigest: digest, decision: d, independenceAttestation: true,
  });
  async function snapshot() {
    return (await pool.query("SELECT row_to_json(k)::text AS bytes FROM pi_telemetry_node_keys k WHERE key_id=$1", [keyId])).rows;
  }
  async function expire(id: string) {
    // Preserve the exact hash preimage while making a disposable fixture old.
    const row = (await pool.query("SELECT canonical_scope FROM observer_binding_requests WHERE id=$1", [id])).rows[0];
    const scope = JSON.parse(row.canonical_scope);
    scope.createdAt = new Date(Date.now() - 7200_000).toISOString();
    scope.expiresAt = new Date(Date.now() - 3600_000).toISOString();
    const canonical = observerCanonical(scope);
    await pool.query(
      "UPDATE observer_binding_requests SET created_at=$2,expires_at=$3,canonical_scope=$4,scope_digest=$5 WHERE id=$1",
      [id, scope.createdAt, scope.expiresAt, canonical, observerHash(canonical)]);
    return observerHash(canonical);
  }
  beforeAll(async () => {
    await assertGovernorTestDatabase(pool);
    isolated = true;
    vi.stubEnv("GP_AUTH_MODE", "clerk");
    vi.stubEnv("PI_TELEMETRY_SCOPE_MODE", "");
    await ensurePiTelemetryTables();
    await pool.query(
      `INSERT INTO pi_telemetry_node_keys(key_id,node_id,public_key_pem,status,owner_id,algorithm)
       VALUES($1,$2,$3,'active',NULL,'Ed25519')`, [keyId, node, pem]);
    const app = express().use(express.json()).use((req, _res, next) => {
      (req as any).clerkUserId = req.headers["x-fixture-owner"]; next();
    }).use(observerRouter);
    await new Promise<void>(resolve => { server = app.listen(0, "127.0.0.1", resolve); });
    const addr = server!.address();
    if (!addr || typeof addr === "string") throw Error("fixture server unavailable");
    base = `http://127.0.0.1:${addr.port}`;
  });
  afterAll(async () => {
    if (server) await new Promise<void>((resolve, reject) => server!.close(e => e ? reject(e) : resolve()));
    if (isolated) await pool.query("DELETE FROM pi_telemetry_node_keys WHERE key_id=$1", [keyId]);
    vi.unstubAllEnvs();
  });
  it("reports an empty authenticated list with server-derived subject", async () => {
    const response = await request("", stranger);
    expect(response.status).toBe(200);
    expect(ListObserverBindingRequestsResponse.parse(await response.json()))
      .toEqual({ viewerSubject: subject(stranger), requests: [], hasMore: false });
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });
  it("records real two-session attestations against immutable exact scope without binding an ownerless source", async () => {
    const before = await snapshot(), row = await create();
    expect(row).toMatchObject({
      ownerSubject: subject(owner), reviewerSubject: subject(reviewer),
      status: "PENDING_REVIEW", admission: "BLOCKED", underlyingReceiptVerification: "NOT_PERFORMED",
    });
    const scope = JSON.parse(row.canonicalScope);
    expect(scope).toMatchObject({ purpose: "human-review-only", ownerAttestation: true, sourceNodeId: node });
    expect(observerHash(row.canonicalScope)).toBe(row.scopeDigest);
    expect(scope.reviewerAttestationText).toContain("independent human reviewer");
    const response = await request(`/${row.id}/review`, reviewer, "POST", decision(row.scopeDigest));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: "APPROVED_PENDING_QUALIFICATION", admission: "BLOCKED" });
    const reloaded = await new GovernanceBindingRequests(pool).list(subject(owner));
    expect(reloaded.requests.find(r => r.id === row.id)?.reviewedAt).not.toBeNull();
    const events = await pool.query("SELECT actor_id,action,scope_digest FROM observer_binding_review_events WHERE request_id=$1 ORDER BY created_at,id", [row.id]);
    expect(events.rows).toEqual([
      { actor_id: subject(owner), action: "REQUESTED", scope_digest: row.scopeDigest },
      { actor_id: subject(owner), action: "OWNER_ATTESTED", scope_digest: row.scopeDigest },
      { actor_id: subject(reviewer), action: "APPROVE", scope_digest: row.scopeDigest },
    ]);
    expect(await snapshot()).toEqual(before);
  });
  it("requires explicit owner approval of the displayed server-created digest before independent review", async () => {
    const row = await create(owner, input(), false);
    expect(row.status).toBe("PENDING_OWNER_ATTESTATION");
    expect(row.ownerAttestedAt).toBeNull();
    expect((await request(`/${row.id}/review`, reviewer, "POST", decision(row.scopeDigest))).status).toBe(409);
    expect((await request(`/${row.id}/attest`, reviewer, "POST", { expectedDigest: row.scopeDigest, ownerAttestation: true })).status).toBe(404);
    expect((await request(`/${row.id}/attest`, owner, "POST", { expectedDigest: "a".repeat(64), ownerAttestation: true })).status).toBe(409);
    expect((await request(`/${row.id}/attest`, owner, "POST", { expectedDigest: row.scopeDigest, ownerAttestation: false })).status).toBe(400);
    const body = { expectedDigest: row.scopeDigest, ownerAttestation: true };
    const result = await request(`/${row.id}/attest`, owner, "POST", body);
    expect(await result.json()).toMatchObject({ status: "PENDING_REVIEW", scopeDigest: row.scopeDigest, canonicalScope: row.canonicalScope });
    expect((await request(`/${row.id}/attest`, owner, "POST", body)).status).toBe(200);
    expect(Number((await pool.query("SELECT count(*) FROM observer_binding_review_events WHERE request_id=$1", [row.id])).rows[0].count)).toBe(2);
  });
  it("scopes lists to owner/designated reviewer, not all cloud users", async () => {
    const row = await create();
    const a = await (await request("", reviewer)).json();
    const b = await (await request("", stranger)).json();
    expect(a.requests.some((r: any) => r.id === row.id)).toBe(true);
    expect(b.requests).toEqual([]);
  });
  it("refuses cross-site browser writes without widening the guard to other routes", async () => {
    const headers = { "Sec-Fetch-Site": "cross-site" };
    expect((await request("", owner, "POST", input(), headers)).status).toBe(403);
    const row = await create();
    expect((await request(`/${row.id}/review`, reviewer, "POST", decision(row.scopeDigest), headers)).status).toBe(403);
    expect((await request(`/${row.id}/attest`, owner, "POST", { expectedDigest: row.scopeDigest, ownerAttestation: true }, headers)).status).toBe(403);
    expect((await request(`/${row.id}/withdraw`, owner, "POST", { expectedDigest: row.scopeDigest }, headers)).status).toBe(403);
    const preflight = await fetch(`${base}/governance-observer/binding-preflight`, {
      method: "POST", headers: { ...headers, "x-fixture-owner": owner, "content-type": "application/json" },
      body: JSON.stringify({ sourceNodeId: node, expectedSpkiSha256: pin }),
    });
    expect(preflight.status).toBe(200);
  });
  it.each(["", "fixture-platform", "fixture-legacy", "gpo_fixture", "bad"])("rejects non-cloud session %s for reads and writes", async token => {
    for (const method of ["GET", "POST"]) {
      const response = await request("", null, method, method === "POST" ? input() : undefined,
        token ? { Authorization: `Bearer ${token}` } : {});
      expect([401, 403]).toContain(response.status);
    }
  });
  it.each([
    { ownerSubject: "clerk:spoof" }, { ownerAttestation: false }, { ownerAttestation: undefined },
    { reviewerSubject: subject(owner) }, { reviewerSubject: "fixture@example.test" },
    { expectedSpkiSha256: "A".repeat(64) }, { custodyPolicySha256: "not-a-hash" },
    { sourceNodeId: "https://fixture.test" }, { localHostRef: "/private/raw/receipts" },
    { expiresInSeconds: 899 }, { expiresInSeconds: 86401 }, { expiresInSeconds: 900.5 },
    { enableCapture: true }, { rawReceipt: { fixture: true } },
  ])("rejects malformed, self-approved or authority-expanding create %#", async patch => {
    const response = await request("", owner, "POST", { ...input(), ...patch });
    expect(response.status).toBe(400);
  });
  it("does not grant review or withdrawal through guessed IDs or wrong roles", async () => {
    const row = await create();
    for (const actor of [owner, stranger]) {
      expect((await request(`/${row.id}/review`, actor, "POST", decision(row.scopeDigest))).status).toBe(404);
    }
    expect((await request(`/${randomUUID()}/review`, reviewer, "POST", decision(row.scopeDigest))).status).toBe(404);
    expect((await request(`/${row.id}/withdraw`, reviewer, "POST", { expectedDigest: row.scopeDigest })).status).toBe(404);
  });
  it.each([
    { expectedDigest: "a".repeat(64) }, { independenceAttestation: false },
    { reviewerSubject: "clerk:spoof" }, { decision: "ACTIVATE" }, { signature: "fixture" },
  ])("rejects altered or malformed review %#", async patch => {
    const row = await create(`fixture-scope-${randomUUID()}`);
    const response = await request(`/${row.id}/review`, reviewer, "POST", { ...decision(row.scopeDigest), ...patch });
    expect(response.status).toBe(patch.expectedDigest ? 409 : 400);
  });
  it("serializes conflicting review decisions and permits only exact harmless retries", async () => {
    const row = await create();
    const responses = await Promise.all(["APPROVE", "REJECT"].map(d =>
      request(`/${row.id}/review`, reviewer, "POST", decision(row.scopeDigest, d))));
    expect(responses.map(r => r.status).sort()).toEqual([200, 409]);
    const success = await responses.find(r => r.status === 200)!.json();
    const d = success.status === "REJECTED" ? "REJECT" : "APPROVE";
    expect((await request(`/${row.id}/review`, reviewer, "POST", decision(row.scopeDigest, d))).status).toBe(200);
    expect(Number((await pool.query("SELECT count(*) FROM observer_binding_review_events WHERE request_id=$1", [row.id])).rows[0].count)).toBe(3);
  });
  it("withdraws an approval without erasing the review or refreshing validity", async () => {
    const row = await create();
    await request(`/${row.id}/review`, reviewer, "POST", decision(row.scopeDigest));
    const response = await request(`/${row.id}/withdraw`, owner, "POST", { expectedDigest: row.scopeDigest });
    const withdrawn = await response.json();
    expect(withdrawn).toMatchObject({ status: "WITHDRAWN", expiresAt: row.expiresAt, admission: "BLOCKED" });
    expect(withdrawn.reviewedAt).not.toBeNull();
    expect((await request(`/${row.id}/withdraw`, owner, "POST", { expectedDigest: row.scopeDigest })).status).toBe(200);
    expect((await request(`/${row.id}/review`, reviewer, "POST", decision(row.scopeDigest))).status).toBe(409);
    expect(Number((await pool.query("SELECT count(*) FROM observer_binding_review_events WHERE request_id=$1", [row.id])).rows[0].count)).toBe(4);
  });
  it("withdrawal wins against a concurrent approval without leaving actionable authority", async () => {
    const row = await create();
    const r = await Promise.all([
      request(`/${row.id}/review`, reviewer, "POST", decision(row.scopeDigest)),
      request(`/${row.id}/withdraw`, owner, "POST", { expectedDigest: row.scopeDigest }),
    ]);
    expect([200, 409]).toContain(r[0].status); expect(r[1].status).toBe(200);
    const list = await (await request()).json();
    expect(list.requests.find((x: any) => x.id === row.id)).toMatchObject({ status: "WITHDRAWN", admission: "BLOCKED" });
  });
  it("rejects expired requests and keeps expired approvals visibly non-current", async () => {
    const row = await create(), digest = await expire(row.id);
    expect((await request(`/${row.id}/review`, reviewer, "POST", decision(digest))).status).toBe(409);
    const list = await (await request()).json();
    expect(list.requests.find((x: any) => x.id === row.id)?.status).toBe("EXPIRED");
  });
  it("rejects malformed path and withdrawal fields", async () => {
    const row = await create();
    expect((await request("/bad/review", reviewer, "POST", decision(row.scopeDigest))).status).toBe(400);
    expect((await request(`/${row.id}/withdraw`, owner, "POST", { expectedDigest: "a".repeat(64) })).status).toBe(409);
    expect((await request(`/${row.id}/withdraw`, owner, "POST", { expectedDigest: row.scopeDigest, deleteHistory: true })).status).toBe(400);
  });
  it("detects inconsistent canonical scope instead of returning approval", async () => {
    const actor = `fixture-tamper-${randomUUID()}`, row = await create(actor);
    await pool.query("UPDATE observer_binding_requests SET canonical_scope=$2 WHERE id=$1", [row.id, "{}"]);
    expect((await request("", actor)).status).toBe(503);
  });
  it("enforces concurrent per-owner quotas without accepting unbounded drafts", async () => {
    const actor = `fixture-quota-${randomUUID()}`;
    // Exercise the database quota directly rather than exhausting the independent
    // production HTTP limiter for every subsequent route assertion in this file.
    const service = new GovernanceBindingRequests(pool);
    const responses = await Promise.allSettled(Array.from({ length: 23 },
      () => service.create(subject(actor), input())));
    expect(responses.filter(r => r.status === "fulfilled")).toHaveLength(20);
    const rejected = responses.filter(r => r.status === "rejected");
    expect(rejected).toHaveLength(3);
    for (const r of rejected) {
      if (r.status === "rejected") expect(r.reason).toMatchObject({ status: 429, code: "observer_binding_review_quota" });
    }
  });
  it("rolls back both the request and approval when event retention fails", async () => {
    const service = new GovernanceBindingRequests(pool);
    await service.ensure();
    const wrapped: ObserverPool = {
      query: pool.query.bind(pool),
      connect: async () => {
        const c = await pool.connect();
        return {
          query: async <T>(sql: string, values?: unknown[]) => {
            if (sql.includes("INSERT INTO observer_binding_review_events")) throw Error("fixture-retention-failure");
            return c.query(sql, values) as Promise<{ rows: T[]; rowCount: number | null }>;
          }, release: () => c.release(),
        };
      },
    };
    const broken = new GovernanceBindingRequests(wrapped);
    const actor = subject(`fixture-rollback-${randomUUID()}`);
    await expect(broken.create(actor, input())).rejects.toThrow("fixture-retention-failure");
    expect((await service.list(actor)).requests).toEqual([]);
    const row = await create();
    await expect(broken.review(subject(reviewer), row.id, decision(row.scopeDigest) as any)).rejects.toThrow("fixture-retention-failure");
    expect((await service.list(subject(owner))).requests.find(x => x.id === row.id)?.status).toBe("PENDING_REVIEW");
  });
  it("reports storage failure explicitly without exposing internal errors", async () => {
    const connect = vi.spyOn(pool, "query").mockRejectedValueOnce(new Error("fixture-private-db-error"));
    try {
      const response = await request();
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ error: "observer_evidence_store_unavailable" });
    } finally { connect.mockRestore(); }
  });
});

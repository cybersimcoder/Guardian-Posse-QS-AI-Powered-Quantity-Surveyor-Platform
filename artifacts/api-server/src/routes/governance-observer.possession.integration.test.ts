import { createHash, generateKeyPairSync, randomUUID, sign } from "node:crypto";
import express from "express";
import type { Server } from "node:http";
import { pool } from "@workspace/db";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { assertGovernorTestDatabase } from "../../scripts/guardian-governor-test-isolation.js";
import { GetObserverPossessionResponse, type ObserverBindingRequest, type ObserverPossessionChallenge } from "@workspace/api-zod";
import { GovernanceBindingRequests, LOCAL_POSSESSION_TERMS, bindingRequestDdl } from "../services/governanceBindingRequests.js";
import { GovernanceObserverPossession } from "../services/governanceObserverPossession.js";
import { observerCanonical, observerHash, type ObserverPool } from "../services/governanceObserver.js";
import { possessionPreimage, possessionChallengeHash } from "../../../../scripts/governance-observer/possession-protocol.mjs";

vi.mock("@clerk/express", () => ({
  getAuth: (req: any) => ({ userId: req?.clerkUserId ?? null }), clerkClient: {},
}));
vi.mock("../middleware/security.js", () => ({
  requirePlatformAuth: (_req: any, _res: any, next: () => void) => next(),
  verifyToken: () => null, verifyPlatformToken: () => null,
}));
import router from "./governance-observer.js";
import { ensurePiTelemetryTables } from "./pi-telemetry.js";

describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")("consented key possession (disposable PostgreSQL; synthetic devices)", () => {
  let server: Server | undefined, base: string, isolated = false;
  const pair = generateKeyPairSync("ed25519"), suffix = randomUUID();
  const der = pair.publicKey.export({ type: "spki", format: "der" });
  const pin = createHash("sha256").update(der).digest("hex");
  const reviewer = `clerk:fixture-witness-reviewer-${suffix}`;
  const node = `fixture-witness-pi1-${suffix}`, keyId = `fixture-witness-legacy-${suffix}`;
  const parents = new GovernanceBindingRequests(pool), service = new GovernanceObserverPossession(pool);
  const stranger = "clerk:fixture-witness-stranger";
  async function make(consent = true, approvals = true) {
    const actor = `clerk:fixture-witness-owner-${randomUUID()}`;
    let p = await parents.create(actor, {
      sourceNodeId: node, expectedSpkiSha256: pin, reviewerSubject: reviewer, localHostRef: "fixture-macbook",
      custodyPolicySha256: "b".repeat(64), ownerAttestation: true, expiresInSeconds: 3600,
      ...(consent ? { localPossessionConsent: true as const } : {}),
    });
    if (approvals) {
      p = await parents.attest(actor, p.id, p.scopeDigest);
      p = await parents.review(reviewer, p.id, { expectedDigest: p.scopeDigest, decision: "APPROVE", independenceAttestation: true });
    }
    return p;
  }
  function request(p: ObserverBindingRequest, tail = "", method = "GET", body?: unknown, actor: string | null = p.ownerSubject, headers = {}) {
    return fetch(`${base}/governance-observer/binding-requests/${p.id}/possession${tail}`, {
      method, headers: { ...(actor ? { "x-fixture-owner": actor.slice(6) } : {}),
        ...(body === undefined ? {} : { "content-type": "application/json" }), ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  }
  async function issued(p: ObserverBindingRequest) {
    const s = await service.issue(p.ownerSubject, p.id, p.scopeDigest);
    return s.attempts.at(-1)!.challenge;
  }
  function proof(c: ObserverPossessionChallenge, signed = c) {
    return { challengeId: c.id, expectedChallengeSha256: possessionChallengeHash(c),
      publicKeySpkiDerBase64: der.toString("base64"),
      signatureBase64url: sign(null, possessionPreimage(signed), pair.privateKey).toString("base64url") };
  }
  async function ageParent(p: ObserverBindingRequest) {
    const now = Date.now();
    const scope = JSON.parse(p.canonicalScope);
    scope.createdAt = new Date(now - 1800_000).toISOString();
    scope.expiresAt = new Date(now + 1800_000).toISOString();
    const canonical = observerCanonical(scope), digest = observerHash(canonical);
    await pool.query(`UPDATE observer_binding_requests SET created_at=$2,expires_at=$3,canonical_scope=$4,scope_digest=$5,
      owner_attested_at=$6,reviewed_at=$6 WHERE id=$1`,
    [p.id, scope.createdAt, scope.expiresAt, canonical, digest, new Date(Date.now() - 1500_000)]);
    await pool.query("UPDATE observer_binding_review_events SET scope_digest=$2 WHERE request_id=$1", [p.id, digest]);
    return (await parents.list(p.ownerSubject)).requests.find(x => x.id === p.id)!;
  }
  async function expireChallenge(c: ObserverPossessionChallenge) {
    const now = Date.now();
    const old = { ...c, issuedAt: new Date(now - 1200_000).toISOString(), expiresAt: new Date(now - 300_000).toISOString() };
    await pool.query(`UPDATE observer_possession_challenges SET canonical_challenge=$2,challenge_sha256=$3,created_at=$4,expires_at=$5 WHERE id=$1`,
    [c.id, observerCanonical(old), possessionChallengeHash(old), old.issuedAt, old.expiresAt]);
    return old;
  }
  beforeAll(async () => {
    await assertGovernorTestDatabase(pool); isolated = true;
    vi.stubEnv("GP_AUTH_MODE", "clerk"); vi.stubEnv("PI_TELEMETRY_SCOPE_MODE", "");
    await ensurePiTelemetryTables();
    await pool.query(`INSERT INTO pi_telemetry_node_keys(key_id,node_id,public_key_pem,status,owner_id,algorithm)
      VALUES($1,$2,$3,'active',NULL,'Ed25519')`, [keyId, node, pair.publicKey.export({ type: "spki", format: "pem" })]);
    const app = express().use(express.json()).use((req, _res, next) => {
      (req as any).clerkUserId = req.headers["x-fixture-owner"]; next();
    }).use(router);
    await new Promise<void>(resolve => { server = app.listen(0, "127.0.0.1", resolve); });
    const a = server!.address(); if (!a || typeof a === "string") throw Error("fixture unavailable");
    base = `http://127.0.0.1:${a.port}`;
  });
  afterAll(async () => {
    if (server) await new Promise<void>((resolve, reject) => server!.close(e => e ? reject(e) : resolve()));
    if (isolated) await pool.query("DELETE FROM pi_telemetry_node_keys WHERE key_id=$1", [keyId]);
    vi.unstubAllEnvs();
  });
  it("requires a NEW explicitly consented exact scope; old approvals never gain signing purpose", async () => {
    const old = await make(false), p = await make();
    expect(JSON.parse(p.canonicalScope)).toMatchObject({
      purpose: "local-key-possession-only", localPossessionConsent: true, localKeyUseTerms: LOCAL_POSSESSION_TERMS,
    });
    await expect(service.issue(old.ownerSubject, old.id, old.scopeDigest)).rejects.toMatchObject({ status: 409 });
    expect((await service.get(old.ownerSubject, old.id)).state).toBe("BLOCKED_BY_REVIEW");
    expect((await service.get(p.ownerSubject, p.id)).state).toBe("NO_CHALLENGE");
    expect((await request(p)).headers.get("cache-control")).toBe("private, no-store");
  });
  it("never issues a nonce before owner AND designated reviewer approve", async () => {
    const p = await make(true, false);
    await expect(service.issue(p.ownerSubject, p.id, p.scopeDigest)).rejects.toMatchObject({ status: 409 });
    await parents.attest(p.ownerSubject, p.id, p.scopeDigest);
    await expect(service.issue(p.ownerSubject, p.id, p.scopeDigest)).rejects.toMatchObject({ status: 409 });
    await parents.review(reviewer, p.id, { expectedDigest: p.scopeDigest, decision: "REJECT", independenceAttestation: true });
    await expect(service.issue(p.ownerSubject, p.id, p.scopeDigest)).rejects.toMatchObject({ status: 409 });
    expect((await service.get(p.ownerSubject, p.id)).attempts).toEqual([]);
  });
  it("requires verified cloud sessions for every new operation", async () => {
    const p = await make();
    for (const [tail, method, body] of [
      ["", "GET", undefined], ["/challenge", "POST", { expectedDigest: p.scopeDigest, localKeyUseAttestation: true }],
      ["/proof", "POST", {}],
    ] as const) {
      const r = await request(p, tail, method, body, null);
      expect([401, 403]).toContain(r.status);
    }
  });
  it("allows only scoped reads; reviewers and outsiders cannot issue or submit", async () => {
    const p = await make(), c = await issued(p), b = proof(c);
    expect((await request(p, "", "GET", undefined, reviewer)).status).toBe(200);
    expect((await request(p, "", "GET", undefined, stranger)).status).toBe(404);
    for (const actor of [reviewer, stranger]) {
      expect((await request(p, "/challenge", "POST", { expectedDigest: p.scopeDigest, localKeyUseAttestation: true }, actor)).status).toBe(404);
      expect((await request(p, "/proof", "POST", b, actor)).status).toBe(404);
    }
  });
  it("refuses cross-site writes, malformed paths and authority/private-data expansion", async () => {
    const p = await make(), c = await issued(p);
    const good = { expectedDigest: p.scopeDigest, localKeyUseAttestation: true };
    for (const [tail, body] of [["/challenge", good], ["/proof", proof(c)]] as const) {
      expect((await request(p, tail, "POST", body, p.ownerSubject, { "Sec-Fetch-Site": "cross-site" })).status).toBe(403);
    }
    for (const patch of [{ localKeyUseAttestation: false }, { localKeyUseAttestation: undefined }, { activate: true }, { ownerSubject: stranger }]) {
      expect((await request(p, "/challenge", "POST", { ...good, ...patch })).status).toBe(400);
    }
    expect((await request(p, "/proof", "POST", { ...proof(c), privateKeyPem: "NEVER_UPLOAD" })).status).toBe(400);
    expect((await fetch(`${base}/governance-observer/binding-requests/bad/possession`, { headers: { "x-fixture-owner": p.ownerSubject.slice(6) } })).status).toBe(400);
  });
  it("serializes concurrent challenge issuance; retry cannot refresh nonce or validity", async () => {
    const p = await make();
    const states = await Promise.all(Array.from({ length: 12 }, () => service.issue(p.ownerSubject, p.id, p.scopeDigest)));
    expect(new Set(states.map(s => s.attempts[0].challenge.id)).size).toBe(1);
    expect(new Set(states.map(s => s.attempts[0].challenge.expiresAt)).size).toBe(1);
    const c = states[0].attempts[0].challenge;
    expect(Date.parse(c.expiresAt) - Date.parse(c.issuedAt)).toBeLessThanOrEqual(900_000);
    expect(states[0]).toMatchObject({ state: "AWAITING_PROOF", admission: "BLOCKED", physicalHostWitness: "NOT_PERFORMED" });
    await expect(service.issue(p.ownerSubject, p.id, "c".repeat(64))).rejects.toMatchObject({ status: 409 });
  });
  it("verifies an actual Ed25519 signature and persists exact retry-safe public evidence only", async () => {
    const before = (await pool.query("SELECT row_to_json(k)::text bytes FROM pi_telemetry_node_keys k WHERE key_id=$1", [keyId])).rows;
    const p = await make();
    const issuedResponse = await request(p, "/challenge", "POST", { expectedDigest: p.scopeDigest, localKeyUseAttestation: true });
    expect(issuedResponse.status).toBe(200);
    const c = GetObserverPossessionResponse.parse(await issuedResponse.json()).attempts[0].challenge;
    const b = proof(c), response = await request(p, "/proof", "POST", b);
    expect(response.status).toBe(200);
    const state = GetObserverPossessionResponse.parse(await response.json());
    expect(state).toMatchObject({ state: "KEY_POSSESSION_VERIFIED", admission: "BLOCKED",
      physicalHostWitness: "NOT_PERFORMED", underlyingReceiptVerification: "NOT_PERFORMED", clockBasis: "DATABASE_WALL_CLOCK_NOT_QUALIFIED" });
    expect(state.attempts[0].keyPossessionVerifiedAt).toBeTruthy();
    expect(await (await request(p, "/proof", "POST", b)).json()).toEqual(state);
    expect(await new GovernanceObserverPossession(pool).get(reviewer, p.id)).toEqual(state);
    expect((await service.issue(p.ownerSubject, p.id, p.scopeDigest)).attempts).toHaveLength(1);
    expect((await pool.query("SELECT row_to_json(k)::text bytes FROM pi_telemetry_node_keys k WHERE key_id=$1", [keyId])).rows).toEqual(before);
    expect((await parents.list(p.ownerSubject)).requests[0].admission).toBe("BLOCKED");
  });
  it.each(["nonce", "sourceNodeId", "bindingScopeDigest", "localHostRef", "custodyPolicySha256"] as const)("rejects signature over substituted %s", async field => {
    const p = await make(), c = await issued(p);
    const bad = { ...c, [field]: field === "nonce" ? "A".repeat(43) : field.endsWith("Digest") || field.endsWith("Sha256") ? "c".repeat(64) : "other-target" };
    expect((await request(p, "/proof", "POST", proof(c, bad))).status).toBe(400);
    expect((await service.get(p.ownerSubject, p.id)).state).toBe("AWAITING_PROOF");
  });
  it("rejects challenge substitution, wrong signing key, altered replay and unbound proof fields", async () => {
    const p = await make(), c = await issued(p), b = proof(c);
    expect((await request(p, "/proof", "POST", { ...b, challengeId: randomUUID() })).status).toBe(404);
    expect((await request(p, "/proof", "POST", { ...b, expectedChallengeSha256: "c".repeat(64) })).status).toBe(400);
    const other = generateKeyPairSync("ed25519");
    const bad = { ...b, publicKeySpkiDerBase64: other.publicKey.export({ type: "spki", format: "der" }).toString("base64"),
      signatureBase64url: sign(null, possessionPreimage(c), other.privateKey).toString("base64url") };
    expect((await request(p, "/proof", "POST", bad)).status).toBe(400);
    await service.submit(p.ownerSubject, p.id, b);
    expect((await request(p, "/proof", "POST", bad)).status).toBe(409);
    const foreign = await make(), foreignC = await issued(foreign);
    expect((await request(p, "/proof", "POST", proof(foreignC))).status).toBe(404);
  });
  it("retains expired attempts, allows at most three fresh manual nonces and never extends scope", async () => {
    const p = await ageParent(await make()), ids = [];
    for (let i = 0; i < 3; i++) {
      const c = await issued(p); ids.push(c.id);
      const old = await expireChallenge(c);
      await expect(service.submit(p.ownerSubject, p.id, proof(old))).rejects.toMatchObject({ status: 409 });
    }
    expect(new Set(ids).size).toBe(3);
    const s = await service.get(p.ownerSubject, p.id);
    expect(s.state).toBe("EXPIRED"); expect(s.attempts).toHaveLength(3);
    await expect(service.issue(p.ownerSubject, p.id, p.scopeDigest)).rejects.toMatchObject({ status: 429 });
    expect((await parents.list(p.ownerSubject)).requests[0].expiresAt).toBe(p.expiresAt);
  });
  it("withdrawal serializes against proof submission and makes retained results non-actionable", async () => {
    const p = await make(), c = await issued(p);
    const [submission, withdrawal] = await Promise.allSettled([
      service.submit(p.ownerSubject, p.id, proof(c)), parents.withdraw(p.ownerSubject, p.id, p.scopeDigest),
    ]);
    expect(withdrawal.status).toBe("fulfilled");
    if (submission.status === "rejected") expect(submission.reason).toMatchObject({ status: 409 });
    const s = await service.get(reviewer, p.id);
    expect(s).toMatchObject({ state: "BLOCKED_BY_REVIEW", admission: "BLOCKED" });
    expect(s.attempts).toHaveLength(1);
    await expect(service.submit(p.ownerSubject, p.id, proof(c))).rejects.toMatchObject({ status: 409 });
    await expect(service.issue(p.ownerSubject, p.id, p.scopeDigest)).rejects.toMatchObject({ status: 409 });
  });
  it("rejects corrupted retained challenge or signature metadata instead of reporting verification", async () => {
    const p = await make(), c = await issued(p);
    await service.submit(p.ownerSubject, p.id, proof(c));
    await pool.query("UPDATE observer_possession_challenges SET signature_base64url=$2 WHERE id=$1", [c.id, "A".repeat(86)]);
    expect((await request(p)).status).toBe(503);
  });
  it("rolls back proof on storage failure and exposes no internal error through HTTP", async () => {
    const p = await make(), c = await issued(p);
    const connect = vi.spyOn(pool, "connect").mockRejectedValueOnce(Error("fixture-private-connection-detail"));
    try {
      const r = await request(p); expect(r.status).toBe(503);
      expect(await r.json()).toEqual({ error: "observer_evidence_store_unavailable" });
    } finally { connect.mockRestore(); }
    const wrapped: ObserverPool = { query: pool.query.bind(pool), connect: async () => {
      const client = await pool.connect();
      return { query: async <T>(sql: string, values?: unknown[]) => {
        if (sql.startsWith("UPDATE observer_possession_challenges")) throw Error("fixture-proof-store-failure");
        return client.query(sql, values) as Promise<{ rows: T[]; rowCount: number | null }>;
      }, release: () => client.release() };
    }};
    await expect(new GovernanceObserverPossession(wrapped).submit(p.ownerSubject, p.id, proof(c))).rejects.toThrow("fixture-proof-store-failure");
    expect((await service.get(p.ownerSubject, p.id)).state).toBe("AWAITING_PROOF");
  });
  it("fails closed on missing witness schema without runtime self-migration", async () => {
    const client = await pool.connect(), schema = `fixture_witness_${randomUUID().replaceAll("-", "")}`;
    try {
      await client.query(`CREATE SCHEMA "${schema}"`);
      await client.query(`SET search_path TO "${schema}"`);
      const scoped: ObserverPool = { query: client.query.bind(client), connect: async () => ({
        query: client.query.bind(client), release: () => {},
      }) };
      const parentService = new GovernanceBindingRequests(scoped);
      const actor = `clerk:fixture-empty-${randomUUID()}`;
      await expect(parentService.list(actor)).rejects.toMatchObject({
        status: 503, code: "observer_binding_schema_unavailable",
      });
      expect((await client.query("SELECT to_regclass('observer_binding_requests') AS table_name")).rows[0].table_name).toBeNull();
      // Explicit fixture setup in the isolation-checked disposable schema, never
      // an application startup/production migration.
      for (const ddl of bindingRequestDdl) await client.query(ddl);
      let p = await parentService.create(actor, { sourceNodeId: node, expectedSpkiSha256: pin, reviewerSubject: reviewer,
        localHostRef: "fixture-mac", custodyPolicySha256: "b".repeat(64), ownerAttestation: true,
        localPossessionConsent: true, expiresInSeconds: 3600 });
      p = await parentService.attest(actor, p.id, p.scopeDigest);
      p = await parentService.review(reviewer, p.id, { expectedDigest: p.scopeDigest, decision: "APPROVE", independenceAttestation: true });
      const witness = new GovernanceObserverPossession(scoped);
      await expect(witness.issue(actor, p.id, p.scopeDigest)).rejects.toMatchObject({
        status: 503, code: "observer_possession_schema_unavailable",
      });
      expect((await client.query("SELECT to_regclass('observer_possession_challenges') AS table_name")).rows[0].table_name).toBeNull();
    } finally {
      await client.query("RESET search_path");
      await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      client.release();
    }
  });
});

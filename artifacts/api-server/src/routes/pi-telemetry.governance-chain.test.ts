import express from "express";
import http from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { query, getUser, verifyPlatformToken, verifyToken } = vi.hoisted(() => ({
  query: vi.fn(),
  getUser: vi.fn(),
  verifyPlatformToken: vi.fn((_token: string): any => null),
  verifyToken: vi.fn((_token: string): any => null),
}));
vi.mock("@workspace/db", () => ({ pool: {
  query,
  connect: async () => ({
    query: async (sql: string, ...args: unknown[]) =>
      /^(BEGIN|COMMIT|ROLLBACK|SET LOCAL|SELECT pg_advisory_xact_lock)/.test(sql)
        ? { rows: [] } : query(sql, ...args),
    release: () => {},
  }),
} }));
vi.mock("@clerk/express", () => ({
  getAuth: vi.fn((req: any) => ({ userId: req?.clerkSessionSubject ?? req?.clerkUserId ?? null })),
  clerkClient: { users: { getUser } },
}));
vi.mock("../middleware/security.js", () => ({
  requirePlatformAuth: vi.fn((_req: any, _res: any, next: () => void) => next()),
  verifyPlatformToken,
  verifyToken,
}));

import piTelemetryRouter from "./pi-telemetry.js";

describe("GET /api/telemetry/governance-chain/mine", () => {
  const app = express();
  app.use((req, _res, next) => {
    const owner = req.header("x-test-owner");
    if (owner) (req as any).clerkUserId = owner;
    const sessionSubject = req.header("x-test-session-subject");
    if (sessionSubject) (req as any).clerkSessionSubject = sessionSubject;
    const email = req.header("x-test-verified-email");
    if (email) (req as any).verifiedEmail = email;
    (req as any).log = { error: vi.fn() };
    next();
  });
  app.use("/api", piTelemetryRouter);
  const server = http.createServer(app);
  let baseUrl = "";

  beforeAll(async () => {
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("test server did not bind");
    baseUrl = `http://127.0.0.1:${address.port}`;
  });
  afterAll(async () => new Promise<void>((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  }));
  beforeEach(() => {
    query.mockReset();
    getUser.mockReset();
    getUser.mockResolvedValue({
      primaryEmailAddressId: "email-1",
      emailAddresses: [{
        id: "email-1",
        emailAddress: "alice@example.test",
        verification: { status: "verified" },
      }],
    });
    verifyPlatformToken.mockReset().mockReturnValue(null);
    verifyToken.mockReset().mockReturnValue(null);
  });

  function setup(
    data: {
      pi?: Record<string, unknown>[];
      incidents?: Record<string, unknown>[];
      nucleus?: Record<string, unknown>[];
      campaigns?: Record<string, unknown>[];
      evidence?: Record<string, unknown>[];
      governor?: Record<string, unknown>[];
      cyberFindings?: Record<string, unknown>[];
    } = {},
    expectedOwner = "clerk:alice",
  ) {
    query.mockImplementation(async (sql: string, values?: unknown[]) => {
      if (sql.includes("to_regclass('pi_telemetry_nodes')")) return { rows: [{ nodes: true }] };
      if (sql.includes("CREATE TABLE IF NOT EXISTS pi_telemetry_nodes")) return { rows: [] };
      if (sql.includes("FROM pi_telemetry_packets")) {
        expect(values).toEqual([expectedOwner]);
        expect(sql).toContain("p.owner_id=$1");
        expect(sql).toContain("k.key_id=p.key_id AND k.node_id=p.node_id AND k.owner_id=p.owner_id");
        expect(sql).toContain("k.public_node_id, k.public_key_id");
        expect(sql).toContain("p.accepted=TRUE");
        expect(sql).toContain("p.crypto_status='verified'");
        return { rows: data.pi ?? [] };
      }
      if (sql.includes("FROM pi_telemetry_incidents i")) {
        expect(values).toEqual([expectedOwner]);
        expect(sql).toContain("WHERE i.owner_id=$1");
        return { rows: data.incidents ?? [] };
      }
      if (sql.includes("FROM nucleus_field_receipts r")) {
        expect(values).toEqual([expectedOwner]);
        expect(sql).toContain("JOIN nucleus_field_nodes n ON n.node_id=r.node_id");
        expect(sql).toContain("WHERE n.owner_id=$1");
        return { rows: data.nucleus ?? [] };
      }
      if (sql.includes("FROM pi2_campaign_owner_bindings b")) {
        expect(values).toEqual([expectedOwner]);
        expect(sql).toContain("JOIN pentest_campaign_authorizations");
        expect(sql).toContain("c.status='approved'");
        expect(sql).toContain("c.window_start <= NOW()");
        expect(sql).toContain("c.window_end >= NOW()");
        return { rows: data.campaigns ?? [] };
      }
      if (sql.includes("FROM pi2_signed_evidence_receipts e")) {
        expect(values).toEqual([expectedOwner]);
        expect(sql).toContain("JOIN pi2_campaign_owner_bindings");
        return { rows: data.evidence ?? [] };
      }
      if (sql.includes("FROM guardian_governor_receipts r")) {
        expect(values).toEqual(["alice@example.test"]);
        expect(sql).toContain("JOIN qs_projects");
        expect(sql).toContain("lower(p.owner_email)=lower($1)");
        return { rows: data.governor ?? [] };
      }
      if (sql.includes("FROM cyber_findings f")) {
        expect(values).toEqual(["alice@example.test"]);
        expect(sql).toContain("JOIN qs_projects");
        expect(sql).toContain("lower(p.owner_email)=lower($1)");
        return { rows: data.cyberFindings ?? [] };
      }
      throw new Error(`unexpected governance query: ${sql}`);
    });
  }

  async function get(owner = "alice", email = "alice@example.test", authorization?: string): Promise<Response> {
    return fetch(`${baseUrl}/api/telemetry/governance-chain/mine`, {
      headers: {
        "x-test-owner": owner,
        "x-test-verified-email": email,
        ...(authorization ? { authorization } : {}),
      },
    });
  }

  it("requires a stable authenticated owner and does not query without one", async () => {
    const response = await fetch(`${baseUrl}/api/telemetry/governance-chain/mine`);
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(query).not.toHaveBeenCalled();
  });

  it("isolates all source reads to the signed-in tenant and only includes accepted verified Pi receipts", async () => {
    const recent = new Date().toISOString();
    setup({
      pi: [{
        record_id: "pi-1",
        scoped_node_id: "internal-node-1",
        public_node_id: "public-node-a",
        public_key_id: "public-key-a",
        key_id: "key-a",
        receipt_hash: "hash-pi",
        recorded_at: recent,
        reported_at: recent,
        payload: { role: "sovereign", requirementRefs: ["REQ-7"] },
      }],
      campaigns: [{
        record_id: "campaign-a",
        campaign_id: "campaign-a",
        recorded_at: recent,
        stage: "approved",
        authorization_status: "approved",
        window_start: new Date(Date.now() - 60_000).toISOString(),
        window_end: new Date(Date.now() + 60_000).toISOString(),
        trust: "currently_approved_authorization",
      }],
      evidence: [{
        record_id: "evidence-a",
        campaign_id: "campaign-a",
        node_id: "node-a",
        receipt_hash: "hash-e",
        recorded_at: recent,
        stage: "finding",
        payload: { summary: "signed source metadata" },
        trust: "verified_signed_owner_bound_evidence",
      }],
      governor: [{
        record_id: "gov-a",
        project_id: "12",
        proposal_id: "proposal-a",
        receipt_hash: "hash-g",
        recorded_at: recent,
        stage: "approved",
        detail: { regulationRefs: ["REG-2"] },
        outcome: "approved",
        action: "deploy",
        agent: "agent-a",
        tool: "tool-a",
        policy_digest: "policy-hash",
        policy_version: 3,
        payload_hash: "payload-hash",
        predecessor_hash: "prior-hash",
      }],
    });

    const response = await get();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const body = await response.json();
    expect(Object.keys(body).sort()).toEqual(["capturedAt", "events", "freshnessSeconds", "gaps"]);
    expect(body.freshnessSeconds).toBe(150);
    expect(body.events).toHaveLength(4);
    expect(body.events.map((event: any) => event.sourceClass)).toEqual([
      "pi_crypto_receipt",
      "pi2_campaign_authorization",
      "pi2_signed_evidence",
      "governor_receipt",
    ]);
    expect(body.events[0]).toMatchObject({
      recordId: "pi-1",
      nodeId: "public-node-a",
      publicNodeId: "public-node-a",
      publicKeyId: "public-key-a",
      scopedNodeId: "internal-node-1",
      keyId: "key-a",
      receiptHash: "hash-pi",
      roleReported: "sovereign",
      requirementRefs: ["REQ-7"],
      referenceStatus: "source_reported_unvalidated",
      mappingStatus: "unmapped",
    });
    expect(body.events[3]).toMatchObject({
      outcome: "approved",
      action: "deploy",
      agentId: "agent-a",
      toolId: "tool-a",
      policyDigest: "policy-hash",
      policyVersion: 3,
      payloadHash: "payload-hash",
      predecessorHash: "prior-hash",
    });
    expect(body.events[1]).toMatchObject({
      recordId: "campaign-a",
      campaignId: "campaign-a",
      trust: "currently_approved_authorization",
      authorizationStatus: "approved",
      windowStart: expect.any(String),
      windowEnd: expect.any(String),
      mappingStatus: "unmapped",
    });
    expect(body.events[2]).toMatchObject({
      sourceClass: "pi2_signed_evidence",
      trust: "verified_signed_owner_bound_evidence",
      campaignId: "campaign-a",
    });
    expect(body.events[3]).toMatchObject({
      projectId: "12",
      proposalId: "proposal-a",
      regulationRefs: ["REG-2"],
      referenceStatus: "source_reported_unvalidated",
      mappingStatus: "unmapped",
    });
    expect(body.events.every((event: any) => !("requirementRefs" in event) || Array.isArray(event.requirementRefs))).toBe(true);
    expect(body.gaps).toEqual(expect.arrayContaining([
      expect.objectContaining({
        sourceClass: "edge_ai_monitoring",
        transportStatus: "not_integrated_in_this_view",
        provenanceStatus: "no_evidence_available_in_this_view",
      }),
      expect.objectContaining({
        sourceClass: "gpcybersecurity_external_monitoring",
        transportStatus: "not_integrated_in_this_view",
        provenanceStatus: "no_evidence_available_in_this_view",
      }),
    ]));
    expect(query).toHaveBeenCalledTimes(8);
  });

  it("captures owner-scoped Pi 1 staleness incidents, signed Nucleus field receipts, and cyber findings", async () => {
    const recent = new Date().toISOString();
    setup({
      incidents: [{
        record_id: "inc-42",
        scoped_node_id: "scoped-pi:1",
        public_node_id: "pi1-sovereign",
        public_key_id: "key-pi1",
        key_id: "key-pi1",
        recorded_at: recent,
        reported_at: recent,
        stage: "open",
        action: "signed_receipt_stale",
        outcome: "open",
        trust: "server_recorded_staleness_incident",
      }],
      nucleus: [{
        record_id: "rcpt-uuid-1",
        node_id: "pi1-encoder",
        receipt_hash: "c".repeat(64),
        payload_hash: "d".repeat(64),
        predecessor_hash: "e".repeat(64),
        recorded_at: recent,
        reported_at: recent,
        stage: "compression_batch",
        outcome: "chain_valid",
        trust: "ed25519_signed_nucleus_receipt",
      }],
      cyberFindings: [{
        record_id: "cf-7",
        project_id: "99",
        recorded_at: recent,
        stage: "high",
        action: "network",
        outcome: "open",
        trust: "project_owner_cyber_finding",
      }],
    });
    const response = await get();
    expect(response.status).toBe(200);
    const body = await response.json();
    const sources = body.events.map((e: any) => e.sourceClass).sort();
    expect(sources).toEqual(["cyber_finding", "pi1_nucleus_receipt", "pi1_telemetry_incident"]);
  });

  it("uses only the verified primary Clerk email for project-owned Governor receipts", async () => {
    getUser.mockResolvedValue({
      primaryEmailAddressId: "email-1",
      emailAddresses: [{
        id: "email-1",
        emailAddress: "Alice@Example.test",
        verification: { status: "verified" },
      }],
    });
    setup();
    const response = await fetch(`${baseUrl}/api/telemetry/governance-chain/mine`, {
      headers: { "x-test-owner": "alice" },
    });
    expect(response.status).toBe(200);
    expect(getUser).toHaveBeenCalledWith("alice");
    const governorSql = query.mock.calls.find(([sql]) => String(sql).includes("FROM guardian_governor_receipts r"));
    expect(governorSql?.[1]).toEqual(["alice@example.test"]);
  });

  it("omits Governor receipts for a mixed Clerk and platform-token request", async () => {
    verifyPlatformToken.mockImplementation((token: string): any =>
      token === "platform-token"
        ? { userId: "platform-alice", email: "alice@example.test", name: "Alice", role: "operator" }
        : null,
    );
    setup({ pi: [{
      record_id: "platform-pi",
      scoped_node_id: "internal-node",
      public_node_id: "public-node",
      recorded_at: new Date().toISOString(),
      payload: {},
    }] }, "platform:platform-alice");
    const response = await get("alice", "alice@example.test", "Bearer platform-token");
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.events.map((event: any) => event.recordId)).toEqual(["platform-pi"]);
    expect(body.gaps).toContainEqual(expect.objectContaining({
      sourceClass: "governor_receipt",
      transportStatus: "source_unavailable",
    }));
    expect(query.mock.calls.some(([sql]) => String(sql).includes("FROM guardian_governor_receipts"))).toBe(false);
  });

  it("omits Governor receipts for a mixed Clerk and legacy-token request", async () => {
    verifyToken.mockImplementation((token: string): any =>
      token === "legacy-token" ? { email: "alice@example.test", isAdmin: false } : null,
    );
    setup({ pi: [{
      record_id: "clerk-pi",
      scoped_node_id: "internal-node",
      public_node_id: "public-node",
      recorded_at: new Date().toISOString(),
      payload: {},
    }] });
    const response = await get("alice", "alice@example.test", "Bearer legacy-token");
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.events.map((event: any) => event.recordId)).toEqual(["clerk-pi"]);
    expect(body.gaps).toContainEqual(expect.objectContaining({
      sourceClass: "governor_receipt",
      transportStatus: "source_unavailable",
    }));
    expect(query.mock.calls.some(([sql]) => String(sql).includes("FROM guardian_governor_receipts"))).toBe(false);
  });

  it("does not trust a mismatched server-attached verifiedEmail over the Clerk user record", async () => {
    setup({ pi: [{
      record_id: "clerk-pi",
      scoped_node_id: "internal-node",
      public_node_id: "public-node",
      recorded_at: new Date().toISOString(),
      payload: {},
    }] });
    const response = await fetch(`${baseUrl}/api/telemetry/governance-chain/mine`, {
      headers: {
        "x-test-owner": "alice",
        "x-test-verified-email": "attacker@example.test",
      },
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.events.map((event: any) => event.recordId)).toEqual(["clerk-pi"]);
    expect(query.mock.calls.some(([sql]) => String(sql).includes("FROM guardian_governor_receipts"))).toBe(false);
  });

  it("does not equate an internal Pi node id with a Pi2 public node id", async () => {
    setup({ pi: [{
      record_id: "pi-internal",
      scoped_node_id: "private-node-1",
      recorded_at: new Date().toISOString(),
      payload: {},
    }] });
    const response = await get();
    const body = await response.json();
    const piEvent = body.events.find((event: any) => event.recordId === "pi-internal");
    expect(piEvent).toHaveProperty("scopedNodeId", "private-node-1");
    expect(piEvent).not.toHaveProperty("nodeId");
  });

  it("projects only owner-and-key-matched server public identities, never payload identity claims", async () => {
    const recent = new Date().toISOString();
    setup({ pi: [{
      record_id: "matched-receipt",
      scoped_node_id: "internal-node-a",
      public_node_id: "public-node-from-key",
      public_key_id: "public-key-from-key",
      key_id: "internal-key-id",
      receipt_hash: "receipt-a",
      recorded_at: recent,
      payload: {
        nodeId: "payload-node",
        publicNodeId: "payload-public-node",
        publicKeyId: "payload-public-key",
        keyId: "payload-key",
      },
    }, {
      record_id: "unmatched-receipt",
      scoped_node_id: "internal-node-b",
      public_node_id: null,
      public_key_id: null,
      key_id: "internal-key-from-other-owner-or-node",
      recorded_at: recent,
      payload: { publicNodeId: "attacker-node", publicKeyId: "attacker-key" },
    }] });

    const response = await get();
    expect(response.status).toBe(200);
    const body = await response.json();
    const matched = body.events.find((event: any) => event.recordId === "matched-receipt");
    expect(matched).toMatchObject({
      nodeId: "public-node-from-key",
      publicNodeId: "public-node-from-key",
      publicKeyId: "public-key-from-key",
      keyId: "internal-key-id",
    });
    const unmatched = body.events.find((event: any) => event.recordId === "unmatched-receipt");
    expect(unmatched).not.toHaveProperty("publicNodeId");
    expect(unmatched).not.toHaveProperty("publicKeyId");
    expect(unmatched).not.toHaveProperty("nodeId");
    expect(query.mock.calls.find(([sql]) => String(sql).includes("FROM pi_telemetry_packets"))?.[0])
      .toContain("k.key_id=p.key_id AND k.node_id=p.node_id AND k.owner_id=p.owner_id");
  });

  it("omits only Governor events when Clerk cannot provide a verified email", async () => {
    getUser.mockResolvedValue({
      primaryEmailAddressId: "email-1",
      emailAddresses: [{
        id: "email-1",
        emailAddress: "alice@example.test",
        verification: { status: "unverified" },
      }],
    });
    setup({ pi: [{
      record_id: "core-pi",
      node_id: "node-a",
      receipt_hash: "pi-hash",
      recorded_at: new Date().toISOString(),
      payload: {},
    }] });
    const response = await fetch(`${baseUrl}/api/telemetry/governance-chain/mine`, {
      headers: { "x-test-owner": "alice" },
    });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.events).toHaveLength(1);
    expect(body.events[0].recordId).toBe("core-pi");
    expect(body.gaps).toContainEqual(expect.objectContaining({
      sourceClass: "governor_receipt",
      transportStatus: "source_unavailable",
      provenanceStatus: "no_evidence_available_in_this_view",
    }));
    expect(query.mock.calls.some(([sql]) => String(sql).includes("FROM guardian_governor_receipts"))).toBe(false);
  });

  it("returns a newest-first bounded list and exposes old server-recorded events as stale by timestamp", async () => {
    const pi = Array.from({ length: 105 }, (_, index) => ({
      record_id: `pi-${index}`,
      recorded_at: new Date(Date.UTC(2020, 0, 1, 0, 0, index)).toISOString(),
      payload: {},
    }));
    setup({ pi });
    const response = await get();
    const body = await response.json();
    expect(body.events).toHaveLength(100);
    expect(body.events[0].recordId).toBe("pi-104");
    expect(body.events.at(-1).recordId).toBe("pi-5");
    expect(Date.parse(body.capturedAt) - Date.parse(body.events[0].recordedAt)).toBeGreaterThan(body.freshnessSeconds * 1000);
  });

  it("keeps core Pi receipts when an optional evidence table is unavailable", async () => {
    query.mockImplementation(async (sql: string) => {
      if (sql.includes("CREATE TABLE IF NOT EXISTS pi_telemetry_nodes")) return { rows: [] };
      if (sql.includes("FROM pi2_signed_evidence_receipts")) throw new Error("relation missing");
      if (sql.includes("FROM pi_telemetry_packets")) return { rows: [{
        record_id: "core-pi",
        node_id: "node-a",
        receipt_hash: "pi-hash",
        recorded_at: new Date().toISOString(),
        payload: {},
      }] };
      return { rows: [] };
    });
    const response = await get();
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.events.map((event: any) => event.recordId)).toContain("core-pi");
    expect(body.gaps).toContainEqual(expect.objectContaining({
      sourceClass: "pi2_signed_evidence",
      transportStatus: "source_unavailable",
      provenanceStatus: "no_evidence_available_in_this_view",
    }));
  });

  it("does not call a stopped or expired campaign currently authorized", async () => {
    setup({ campaigns: [{
      record_id: "campaign-stopped",
      campaign_id: "campaign-stopped",
      recorded_at: new Date(Date.now() - 120_000).toISOString(),
      stage: "stopped",
      authorization_status: "stopped",
      window_start: new Date(Date.now() - 240_000).toISOString(),
      window_end: new Date(Date.now() - 120_000).toISOString(),
      trust: "historical_or_inactive_authorization",
    }] });
    const response = await get();
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.events).toContainEqual(expect.objectContaining({
      campaignId: "campaign-stopped",
      authorizationStatus: "stopped",
      trust: "historical_or_inactive_authorization",
    }));
    expect(body.events.find((event: any) => event.campaignId === "campaign-stopped")?.trust)
      .not.toBe("currently_approved_authorization");
  });

  it("fails closed when the core signed Pi source is unavailable", async () => {
    query.mockImplementation(async (sql: string) => {
      if (sql.includes("CREATE TABLE IF NOT EXISTS pi_telemetry_nodes")) return { rows: [] };
      if (sql.includes("FROM pi_telemetry_packets")) throw new Error("Pi source unavailable");
      return { rows: [] };
    });
    const response = await get();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "governance_chain_unavailable" });
    expect(query.mock.calls.some(([sql]) => String(sql).includes("FROM pi2_campaign_owner_bindings"))).toBe(false);
  });

  it("returns an explicit source-timestamp error instead of silently discarding or throwing", async () => {
    setup({ pi: [{ record_id: "bad-time", recorded_at: "not-a-timestamp", payload: {} }] });
    const response = await get();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "governance_chain_invalid_source_timestamp:recordedAt" });
  });
});
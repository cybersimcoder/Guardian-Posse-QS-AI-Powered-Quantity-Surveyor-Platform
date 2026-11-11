import express from "express";
import http from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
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
  getAuth: vi.fn((req: any) => ({ userId: req?.clerkUserId ?? null })),
  clerkClient: { users: { getUser: vi.fn() } },
}));
vi.mock("../middleware/security.js", () => ({
  requirePlatformAuth: vi.fn((_req: any, _res: any, next: () => void) => next()),
  verifyPlatformToken: vi.fn(() => null),
  verifyToken: vi.fn(() => null),
}));

import piTelemetryRouter from "./pi-telemetry.js";

describe("GET /api/telemetry/pcm-cyber-actions/mine", () => {
  const app = express();
  app.use((req, _res, next) => {
    const owner = req.header("x-test-owner");
    if (owner) (req as any).clerkUserId = owner;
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
  beforeEach(() => query.mockReset());

  async function get(owner?: string): Promise<Response> {
    return fetch(`${baseUrl}/api/telemetry/pcm-cyber-actions/mine`, {
      headers: owner ? { "x-test-owner": owner } : {},
    });
  }

  it("returns only owner-bound denied and stop records, with carefully scoped trust claims", async () => {
    const occurredAt = new Date().toISOString();
    query.mockImplementation(async (sql: string, values: unknown[]) => {
      if (typeof sql !== "string") return { rows: [] };
      expect(values).toEqual(["clerk:alice"]);
      expect(sql).toContain("FROM pentest_pi_lifecycle l");
      expect(sql).toContain("JOIN pi2_campaign_owner_bindings b ON b.campaign_id=l.campaign_id");
      expect(sql).toContain("WHERE b.owner_id=$1");
      expect(sql).toContain("l.event_type IN ('denied', 'stop')");
      expect(sql).toContain("ORDER BY l.created_at DESC, l.sequence DESC");
      expect(sql).toContain("LIMIT 100");
      expect(sql).not.toContain("payload");
      return { rows: [{
        recordId: "900",
        eventType: "denied",
        campaignId: "campaign-a",
        cmdId: "cmd-a",
        reportedNodeId: "node-a",
        reasonCode: "policy_denied",
        eventHash: "event-hash",
        policyHash: "policy-hash",
        requestHash: "request-hash",
        occurredAt,
      }, {
        recordId: "899",
        eventType: "stop",
        campaignId: "campaign-a",
        cmdId: "cmd-b",
        reportedNodeId: "node-a",
        reasonCode: "operator_stop",
        eventHash: "stop-hash",
        policyHash: null,
        requestHash: "stop-request",
        occurredAt,
      }] };
    });

    const response = await get("alice");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    const body = await response.json();
    expect(Date.parse(body.capturedAt)).not.toBeNaN();
    expect(body.freshnessSeconds).toBe(150);
    expect(body.buckets.blocked).toHaveLength(2);
    expect(body.buckets.blocked[0]).toMatchObject({
      sourceClass: "pi2_command_lifecycle",
      recordId: "900",
      eventType: "denied",
      campaignId: "campaign-a",
      reportedNodeId: "node-a",
      occurredAt,
      trust: "server_recorded_hash_chain",
      trustNote: "This is not a device signature or proof that a command stopped.",
      mappingStatus: "unlinked",
    });
    expect(body.buckets.blocked[1]).toMatchObject({
      sourceClass: "pi2_command_lifecycle",
      eventType: "stop",
    });
    expect(body.buckets.blocked[0]).not.toHaveProperty("payload");
    expect(body.buckets.quarantined).toEqual([]);
    expect(body.buckets.sandboxed).toEqual([]);
    expect(body.gaps).toEqual(expect.arrayContaining([
      expect.objectContaining({
        bucket: "quarantined",
        sourceClass: "pi_quarantine",
        status: "identity_link_unavailable",
      }),
      expect.objectContaining({
        bucket: "sandboxed",
        sourceClass: "training_sandbox",
        status: "execution_proof_unavailable",
      }),
    ]));
    expect(body.gaps).toHaveLength(2);
    expect(query).toHaveBeenCalledTimes(1);
  });

  it("returns a source-unavailable gap rather than claiming an empty blocked bucket when the table is missing", async () => {
    query.mockImplementation(async (sql: string) => {
      if (typeof sql !== "string") return { rows: [] };
      throw new Error("relation pentest_pi_lifecycle does not exist");
    });
    const response = await get("alice");
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.buckets.blocked).toEqual([]);
    expect(body.gaps).toContainEqual(expect.objectContaining({
      bucket: "blocked",
      sourceClass: "pentest_pi_lifecycle",
      status: "source_unavailable",
    }));
  });

  it("marks invalid source timestamps unavailable instead of returning a misleading empty bucket", async () => {
    query.mockResolvedValue({ rows: [{
      recordId: "1",
      eventType: "denied",
      campaignId: "campaign-a",
      requestHash: "request-hash",
      occurredAt: "not-a-timestamp",
    }] });
    const response = await get("alice");
    const body = await response.json();
    expect(body.buckets.blocked).toEqual([]);
    expect(body.gaps).toContainEqual(expect.objectContaining({
      bucket: "blocked",
      status: "source_unavailable",
      detail: expect.stringContaining("invalid timestamp"),
    }));
  });

  it("requires authentication and does not query without an owner", async () => {
    const response = await get();
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(query).not.toHaveBeenCalled();
  });
});
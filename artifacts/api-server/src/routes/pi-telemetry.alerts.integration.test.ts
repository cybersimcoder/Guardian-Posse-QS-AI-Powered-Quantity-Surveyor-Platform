import express from "express";
import http from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { connect } = vi.hoisted(() => ({
  connect: vi.fn(),
}));
vi.mock("@workspace/db", () => ({ pool: { connect } }));

import piTelemetryRouter from "./pi-telemetry.js";

describe("GET /api/telemetry/alerts/mine integration", () => {
  const app = express();
  app.use((req, _res, next) => {
    if (req.header("x-test-owner")) (req as any).clerkUserId = req.header("x-test-owner");
    next();
  });
  app.use("/api", piTelemetryRouter);
  const server = http.createServer(app);
  let baseUrl = "";

  beforeAll(async () => {
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("test server did not bind");
    baseUrl = `http://127.0.0.1:${address.port}`;
  });
  afterAll(async () => new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  beforeEach(() => {
    connect.mockReset();
  });

  function clientFor(
    runQuery: (sql: string, values?: unknown[]) => Promise<{ rows: any[] }>,
  ) {
    const clientQuery = vi.fn(async (sql: string, values?: unknown[]) => {
      if (sql.startsWith("BEGIN") || sql === "COMMIT" || sql === "ROLLBACK") return { rows: [] };
      return runQuery(sql, values);
    });
    const release = vi.fn();
    connect.mockResolvedValue({ query: clientQuery, release });
    return { clientQuery, release };
  }

  it("requires an owner and emits a private no-store response", async () => {
    const unauthorized = await fetch(`${baseUrl}/api/telemetry/alerts/mine`);
    expect(unauthorized.status).toBe(401);
    expect(unauthorized.headers.get("cache-control")).toBe("private, no-store");
    expect(connect).not.toHaveBeenCalled();
  });

  it("reads all alert data in one repeatable-read snapshot with owner-scoped queries", async () => {
    const { clientQuery, release } = clientFor(async (sql, values) => {
      expect(values).toEqual(["clerk:alice"]);
      if (sql.includes("FROM pi_telemetry_incidents") && sql.includes("LIMIT 100")) {
        return { rows: [{
          id: "12",
          nodeId: "node-a",
          keyId: "key-a",
          status: "open",
          openedAt: "2025-01-01T00:09:00.000Z",
          lastVerifiedAt: "2025-01-01T00:06:00.000Z",
          recoveredAt: null,
          reason: "signed_receipt_stale",
        }] };
      }
      if (sql.includes("count(*)::int AS total")) {
        return { rows: [{
          captured_at: "2025-01-01T00:10:00.000Z",
          evaluated_at: "2025-01-01T00:09:30.000Z",
          total: 2,
          open_total: 1,
        }] };
      }
      throw new Error(`unexpected query: ${sql}`);
    });

    const response = await fetch(`${baseUrl}/api/telemetry/alerts/mine`, {
      headers: { "x-test-owner": "alice" },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(await response.json()).toEqual({
      ok: true,
      capturedAt: "2025-01-01T00:10:00.000Z",
      evaluatedAt: "2025-01-01T00:09:30.000Z",
      alerts: [{
        id: 12,
        nodeId: "node-a",
        keyId: "key-a",
        status: "open",
        openedAt: "2025-01-01T00:09:00.000Z",
        lastVerifiedAt: "2025-01-01T00:06:00.000Z",
        recoveredAt: null,
        reason: "signed_receipt_stale",
      }],
      source: "hub_verified_signed_receipts",
      freshnessSeconds: 150,
      total: 2,
      openTotal: 1,
      truncated: true,
    });
    expect(connect).toHaveBeenCalledTimes(1);
    expect(clientQuery.mock.calls.map(([sql]) => sql)).toEqual([
      "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY",
      expect.stringContaining("LIMIT 100"),
      expect.stringContaining("count(*)::int AS total"),
      "COMMIT",
    ]);
    const incidentQueries = clientQuery.mock.calls.filter(([sql]) =>
      typeof sql === "string" && sql.includes("FROM pi_telemetry_incidents"));
    expect(incidentQueries).toHaveLength(2);
    for (const [sql, values] of incidentQueries) {
      expect(sql).toContain("owner_id = $1");
      expect(values).toEqual(["clerk:alice"]);
    }
    expect(clientQuery.mock.calls[1]?.[0]).toContain("CASE WHEN status = 'open' THEN 0");
    expect(release).toHaveBeenCalledOnce();
  });

  it("reports authoritative open totals and prioritizes open rows within the latest-100 window", async () => {
    const openRows = Array.from({ length: 100 }, (_, index) => ({
      id: String(index + 1),
      nodeId: `node-${index}`,
      keyId: `key-${index}`,
      status: "open",
      openedAt: "2025-01-01T00:09:00.000Z",
      lastVerifiedAt: null,
      recoveredAt: null,
      reason: "signed_receipt_stale",
    }));
    const { clientQuery } = clientFor(async (sql, values) => {
      expect(values).toEqual(["clerk:bob"]);
      if (sql.includes("LIMIT 100")) {
        expect(sql).toContain("ORDER BY CASE WHEN status = 'open' THEN 0 ELSE 1 END");
        return { rows: openRows };
      }
      if (sql.includes("count(*)::int AS total")) {
        return { rows: [{
          captured_at: "2025-01-01T00:10:00.000Z",
          evaluated_at: null,
          total: 250,
          open_total: 140,
        }] };
      }
      throw new Error(`unexpected query: ${sql}`);
    });
    const response = await fetch(`${baseUrl}/api/telemetry/alerts/mine`, {
      headers: { "x-test-owner": "bob" },
    });
    const body = await response.json();
    expect(body.alerts).toHaveLength(100);
    expect(body.alerts.every((alert: { status: string }) => alert.status === "open")).toBe(true);
    expect(body.openTotal).toBe(140);
    expect(body.total).toBe(250);
    expect(body.truncated).toBe(true);
    expect(clientQuery.mock.calls[1]?.[1]).toEqual(["clerk:bob"]);
    expect(clientQuery.mock.calls[2]?.[1]).toEqual(["clerk:bob"]);
  });

  it("rolls back and releases the connected client when a snapshot query fails", async () => {
    const { clientQuery, release } = clientFor(async () => {
      throw new Error("database unavailable");
    });
    const response = await fetch(`${baseUrl}/api/telemetry/alerts/mine`, {
      headers: { "x-test-owner": "alice" },
    });
    expect(response.status).toBe(500);
    expect(clientQuery.mock.calls.map(([sql]) => sql)).toEqual([
      "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY",
      expect.stringContaining("LIMIT 100"),
      "ROLLBACK",
    ]);
    expect(release).toHaveBeenCalledOnce();
  });
});
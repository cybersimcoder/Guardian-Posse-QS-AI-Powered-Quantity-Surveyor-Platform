import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  planPiTelemetryIncidentTransitions,
  runPiTelemetryIncidentTick,
  type IncidentKeySnapshot,
  type OpenIncidentSnapshot,
} from "./piTelemetryIncidents.js";

const capturedAt = new Date("2025-01-01T00:10:00.000Z");

function key(overrides: Partial<IncidentKeySnapshot> = {}): IncidentKeySnapshot {
  return {
    ownerId: "owner-a",
    keyRef: "db-key-a",
    keyId: "key-a",
    nodeId: "node-a",
    status: "active",
    createdAt: "2025-01-01T00:00:00.000Z",
    receivedAt: null,
    issuedAt: null,
    verifiedAt: null,
    ...overrides,
  };
}

describe("signed Pi telemetry incident lifecycle", () => {
  it("gives newly enrolled keys the full 150-second grace period", () => {
    expect(planPiTelemetryIncidentTransitions(
      capturedAt,
      [key({ createdAt: "2025-01-01T00:07:30.001Z" })],
      [],
    )).toEqual([]);
    expect(planPiTelemetryIncidentTransitions(
      capturedAt,
      [key({ createdAt: "2025-01-01T00:07:30.000Z" })],
      [],
    )).toEqual([expect.objectContaining({ kind: "open", keyId: "key-a" })]);
  });

  it("opens stale incidents when no accepted verified receipt is fresh", () => {
    expect(planPiTelemetryIncidentTransitions(capturedAt, [key()], [])).toEqual([
      expect.objectContaining({ kind: "open", ownerId: "owner-a", nodeId: "node-a" }),
    ]);
    expect(planPiTelemetryIncidentTransitions(capturedAt, [key({
      receivedAt: "2025-01-01T00:07:29.999Z",
      issuedAt: "2025-01-01T00:09:59.000Z",
    })], [])).toHaveLength(1);
    expect(planPiTelemetryIncidentTransitions(capturedAt, [key({
      receivedAt: "2025-01-01T00:09:59.000Z",
      issuedAt: "2025-01-01T00:07:29.999Z",
    })], [])).toHaveLength(1);
  });

  it("recovers only on a fresh received and issued signed receipt", () => {
    const open: OpenIncidentSnapshot[] = [{
      id: 4, ownerId: "owner-a", keyRef: "db-key-a", keyId: "key-a", status: "open",
    }];
    expect(planPiTelemetryIncidentTransitions(capturedAt, [key({
      receivedAt: "2025-01-01T00:09:00.000Z",
      issuedAt: "2025-01-01T00:09:00.000Z",
      verifiedAt: "2025-01-01T00:09:00.001Z",
    })], open)).toEqual([
      expect.objectContaining({ kind: "recover", incidentId: 4 }),
    ]);
  });

  it("starts a new episode after recovery, but repeated stale ticks keep one open episode", () => {
    const stale = [key()];
    const first = planPiTelemetryIncidentTransitions(capturedAt, stale, []);
    expect(first[0]?.kind).toBe("open");
    expect(planPiTelemetryIncidentTransitions(capturedAt, stale, [{
      id: 1, ownerId: "owner-a", keyRef: "db-key-a", keyId: "key-a", status: "open",
    }])).toEqual([]);

    const recovery = planPiTelemetryIncidentTransitions(capturedAt, [key({
      receivedAt: "2025-01-01T00:09:00.000Z",
      issuedAt: "2025-01-01T00:09:00.000Z",
    })], [{
      id: 1, ownerId: "owner-a", keyRef: "db-key-a", keyId: "key-a", status: "open",
    }]);
    expect(recovery[0]?.kind).toBe("recover");
    expect(planPiTelemetryIncidentTransitions(capturedAt, stale, [])).toEqual([
      expect.objectContaining({ kind: "open" }),
    ]);
  });

  it("retires revoked episodes without recovery and never crosses owner scope", () => {
    expect(planPiTelemetryIncidentTransitions(capturedAt, [], [{
      id: 9, ownerId: "owner-a", keyRef: "db-key-a", keyId: "key-a", status: "revoked",
    }])).toEqual([expect.objectContaining({ kind: "retire", incidentId: 9 })]);
    expect(planPiTelemetryIncidentTransitions(capturedAt, [key({
      ownerId: "owner-b",
      receivedAt: "2025-01-01T00:09:00.000Z",
      issuedAt: "2025-01-01T00:09:00.000Z",
    })], [{
      id: 9, ownerId: "owner-a", keyRef: "db-key-a", keyId: "key-a", status: "open",
    }])).toEqual([]);
    expect(planPiTelemetryIncidentTransitions(capturedAt, [key({ ownerId: "owner-b" })], [{
      id: 9, ownerId: "owner-a", keyRef: "db-key-a", keyId: "key-a", status: "open",
    }])).toEqual([expect.objectContaining({ kind: "open", ownerId: "owner-b" })]);
  });
});

describe("incident scheduler database coordination", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("isolates database outages and releases the local single-flight guard", async () => {
    const db = {
      connect: vi.fn()
        .mockRejectedValueOnce(new Error("database unavailable"))
        .mockRejectedValueOnce(new Error("database unavailable")),
    };
    await expect(runPiTelemetryIncidentTick(db as any)).rejects.toThrow("database unavailable");
    await expect(runPiTelemetryIncidentTick(db as any)).rejects.toThrow("database unavailable");
    expect(db.connect).toHaveBeenCalledTimes(2);
  });

  it("serializes duplicate scheduler ticks with a PostgreSQL transaction advisory try-lock", async () => {
    const queries: string[] = [];
    const client = {
      query: vi.fn(async (sql: string) => {
        queries.push(sql);
        if (sql.includes("pg_try_advisory_xact_lock")) return { rows: [{ acquired: false }] };
        return { rows: [] };
      }),
      release: vi.fn(),
    };
    const db = { connect: vi.fn(async () => client) };
    expect(await runPiTelemetryIncidentTick(db as any)).toEqual({ ran: false, reason: "locked" });
    expect(queries).toContain("SELECT pg_try_advisory_xact_lock($1::bigint) AS acquired");
    expect(queries).toContain("ROLLBACK");
    expect(queries.some((query) => query.includes("FROM pi_telemetry_node_keys"))).toBe(false);
    expect(client.release).toHaveBeenCalledOnce();
  });

  it("keeps overlapping same-process scheduler ticks single-flight", async () => {
    let signalBegin!: () => void;
    let releaseBegin!: () => void;
    const began = new Promise<void>((resolve) => { signalBegin = resolve; });
    const pause = new Promise<void>((resolve) => { releaseBegin = resolve; });
    const client = {
      query: vi.fn(async (sql: string) => {
        if (sql === "BEGIN") {
          signalBegin();
          await pause;
        }
        if (sql.includes("pg_try_advisory_xact_lock")) return { rows: [{ acquired: true }] };
        if (sql.includes("clock_timestamp()")) return { rows: [{ captured_at: capturedAt }] };
        return { rows: [] };
      }),
      release: vi.fn(),
    };
    const db = { connect: vi.fn(async () => client) };
    const firstTick = runPiTelemetryIncidentTick(db as any);
    await began;
    expect(await runPiTelemetryIncidentTick({ connect: vi.fn() } as any))
      .toEqual({ ran: false, reason: "inflight" });
    releaseBegin();
    expect(await firstTick).toEqual({ ran: true, transitions: 0 });
    expect(db.connect).toHaveBeenCalledOnce();
  });
});
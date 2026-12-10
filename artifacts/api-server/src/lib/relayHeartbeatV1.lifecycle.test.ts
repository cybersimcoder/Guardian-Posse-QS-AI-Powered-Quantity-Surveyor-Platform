import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
const fixture = vi.hoisted(() => ({
  owner: null as string | null, busy: false,
  lastAccepted: null as string | null,
  rows: [] as Array<{ id: string; status: string; envelope: string; acknowledgement: string | null }>,
  release: vi.fn(),
}));
vi.mock("@workspace/db", () => {
  const query = vi.fn(async (sql: string, args: unknown[] = []) => {
    if (sql.includes("pg_try_advisory_lock")) return { rows: [{ held: !fixture.busy }] };
    if (sql.startsWith("INSERT INTO gp_relay_heartbeat_bindings")) fixture.owner ??= String(args[1]);
    if (sql.startsWith("SELECT owner_hash")) return { rows: [{ owner_hash: fixture.owner }] };
    if (sql.startsWith("SELECT max(sequence)")) return { rows: [{ sequence: fixture.lastAccepted }] };
    if (sql.includes("SET status='uncertain'")) fixture.rows.forEach(row => { if (row.status === "pending") row.status = "uncertain"; });
    if (sql.startsWith("INSERT INTO gp_relay_heartbeat_outbox")) fixture.rows.push({ id: String(args[0]), status: "pending", envelope: String(args[3]), acknowledgement: null });
    if (sql.includes("SET status=$2")) {
      const row = fixture.rows.find(r => r.id === args[0])!;
      row.status = String(args[1]); row.acknowledgement = args[2] as string | null;
    }
    return { rows: [] };
  });
  return { pool: { query, connect: async () => ({ query, release: fixture.release }) } };
});
import { sequencedHeartbeat } from "./relayHeartbeatV1.js";
const input = { origin: "https://gpcybersecurity.com", relayId: "fixture-relay", credential: "fixture-key",
  operatorKey: "fixture-operator", allowed: () => true };
const contract = { relay_id: input.relayId, tenant_id: "fixture-owner", next_sequence: 12,
  checkin: { protocol_version: "relay-heartbeat.v1" }, endpoints: { checkin: "/local-agent/api/relay/checkin" } };
function network(effect: "accept" | "drop" | "wrong-tenant" | "reject" = "accept") {
  return vi.fn(async (_url: string, init: RequestInit) => {
    if (init.method !== "POST") return Response.json(contract);
    if (effect === "drop") throw new Error("lost acknowledgement");
    if (effect === "reject") return Response.json({ error: "heartbeat_replay_rejected" }, { status: 409 });
    const body = JSON.parse(String(init.body));
    return Response.json({ ...body, token: undefined, tenant_id: effect === "wrong-tenant" ? "other-owner" : body.tenant_id,
      success: true, acknowledged: true, received_at: new Date().toISOString() });
  });
}
beforeEach(() => {
  fixture.owner = null; fixture.busy = false; fixture.rows = []; fixture.release.mockClear();
  fixture.lastAccepted = null;
  vi.stubEnv("PLATFORM_ENCRYPTION_KEY", "synthetic-root"); vi.stubGlobal("fetch", network());
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
describe("durable heartbeat execution lifecycle", () => {
  it("retains encrypted request and exact acknowledgement", async () => {
    expect(await sequencedHeartbeat(input)).toBe("accepted");
    expect(fixture.rows[0].status).toBe("accepted");
    expect(fixture.rows[0].envelope).not.toContain("fixture-owner");
    expect(fixture.rows[0].acknowledgement).toBeTruthy(); expect(fixture.release).toHaveBeenCalled();
  });
  it("reconciles interruption without inventing acceptance for the lost ack", async () => {
    vi.stubGlobal("fetch", network("drop"));
    expect(await sequencedHeartbeat(input)).toBe("failed");
    expect(fixture.rows[0].status).toBe("pending");
    vi.stubGlobal("fetch", network());
    expect(await sequencedHeartbeat(input)).toBe("accepted");
    expect(fixture.rows.map(row => row.status)).toEqual(["uncertain", "accepted"]);
    expect(fixture.rows[0].id).not.toBe(fixture.rows[1].id);
  });
  it.each(["wrong-tenant", "reject"] as const)("does not promote %s into acceptance", async effect => {
    vi.stubGlobal("fetch", network(effect));
    expect(await sequencedHeartbeat(input)).toBe("failed");
    expect(fixture.rows[0].status).not.toBe("accepted");
    expect(fixture.rows[0].acknowledgement).toBeNull();
  });
  it("isolates a busy writer and stops before sending on changed authority", async () => {
    fixture.busy = true;
    expect(await sequencedHeartbeat(input)).toBe("busy"); expect(fetch).not.toHaveBeenCalled();
    fixture.busy = false;
    expect(await sequencedHeartbeat({ ...input, allowed: () => false })).toBe("failed");
    expect(fetch).not.toHaveBeenCalled();
  });
  it("rejects ownership changes for the pinned receiver", async () => {
    fixture.owner = "different-owner-hash";
    expect(await sequencedHeartbeat(input)).toBe("failed");
    expect(fetch).toHaveBeenCalledTimes(1); expect(fixture.rows).toHaveLength(0);
  });
  it("does not reset sequence after receiver state loss", async () => {
    fixture.lastAccepted = "15";
    expect(await sequencedHeartbeat(input)).toBe("failed");
    expect(fetch).toHaveBeenCalledTimes(1); expect(fixture.rows).toHaveLength(0);
  });
});

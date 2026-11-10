import { beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ query: vi.fn(), append: vi.fn(), rows: [] as any[] }));
vi.mock("@workspace/db", () => ({ pool: { query: (...a: unknown[]) => state.query(...a) } }));
vi.mock("../lib/audit-chain.js", () => ({ appendChainedAudit: (...a: unknown[]) => state.append(...a) }));
vi.mock("./auditClockObservation.js", () => {
  const observation = { status: "unknown", scope: "api-host", platform: "linux", observedAt: "2026-11-10T00:00:00.000Z",
    source: null, approvedSource: null, sourceApproved: null, provider: "unavailable", offsetMs: null, lastReferenceAt: null,
    synchronizationEnabled: null, clockSynchronized: null, controlId: "AU.L2-3.3.7", signatureVerified: false, limitations: ["Not attested"] };
  return { currentAuditClock: async () => structuredClone(observation), inspectAuditClock: async () => structuredClone(observation) };
});
import { auditClockState, retainAuditClock } from "./auditClockEvidence.js";
beforeEach(() => {
  state.rows = []; state.append.mockReset().mockResolvedValue(12);
  state.query.mockReset().mockImplementation(async (sql: string, args: any[] = []) => {
    if (sql.includes("CREATE TABLE")) return { rows: [] };
    if (sql.includes("INSERT INTO")) {
      state.rows.push({ id: args[0], owner_email: args[1], digest: args[2], observation: JSON.parse(args[3]), audit_event_id: null });
      return { rows: [] };
    }
    if (sql.includes("UPDATE")) { state.rows.find(r => r.id === args[0]).audit_event_id = args[2]; return { rows: [] }; }
    return { rows: state.rows.filter(r => r.owner_email === args[0]).slice(-1) };
  });
});
describe("immutable account-owned clock evidence", () => {
  it("retains unknown synchronization honestly, binds its digest to owner/id and reopens it", async () => {
    const saved = await retainAuditClock("OWNER@example.test");
    expect(saved.observation.status).toBe("unknown"); expect(saved.auditEventRecorded).toBe(true);
    expect(saved.digest).toMatch(/^[a-f0-9]{64}$/);
    expect((await auditClockState("owner@example.test")).latestRetained?.digest).toBe(saved.digest);
    expect((await auditClockState("other@example.test")).latestRetained).toBeNull();
    expect(state.append).toHaveBeenCalledWith(expect.objectContaining({ eventType: "clock_observation_retained", userEmail: "owner@example.test" }));
  });
  it("does not hide current clock gaps when the retained-observation store fails", async () => {
    state.query.mockRejectedValue(new Error("DB unavailable"));
    expect(await auditClockState("owner@example.test")).toMatchObject({ historyAvailable: false, latestRetained: null, current: { status: "unknown" } });
    await expect(retainAuditClock("owner@example.test")).rejects.toThrow();
  });
  it("preserves an observation when audit append fails and detects modified retained metadata", async () => {
    state.append.mockResolvedValue(null);
    expect((await retainAuditClock("owner@example.test")).auditEventRecorded).toBe(false);
    state.rows[0].observation.clockSynchronized = true;
    expect(await auditClockState("owner@example.test")).toMatchObject({ historyAvailable: false, latestRetained: null });
  });
});

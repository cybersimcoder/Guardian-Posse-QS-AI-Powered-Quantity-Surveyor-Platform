import { beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ query: vi.fn(), verify: vi.fn() }));
vi.mock("@workspace/db", () => ({ pool: { query: (...a: unknown[]) => state.query(...a),
  connect: async () => ({ query: (...a: unknown[]) => state.query(...a), release() {} }) } }));
vi.mock("../lib/audit-integrity.js", async importOriginal => {
  const actual = await importOriginal<typeof import("../lib/audit-integrity.js")>();
  return { ...actual, verifyAuditChain: (...args: unknown[]) => state.verify(...args) };
});
import { signAuditRecord } from "../lib/audit-integrity.js";
import { listOwnerAuditActivity, listOwnerAuditReceipts, listOwnerAuditChains, verifyOwnerAuditChain } from "./auditEvidenceLive.js";
const KEY = "disposable-unit-stream-only-key";
const owner = "owner@example.test", stream = "owner-test-stream";
let rows: any[], foreign: number, cap: boolean;
beforeEach(async () => {
  foreign = 0; cap = false; rows = [];
  state.verify.mockReset().mockImplementation(async entries => {
    const actual = await vi.importActual<typeof import("../lib/audit-integrity.js")>("../lib/audit-integrity.js");
    return actual.verifyAuditChain(entries, KEY);
  });
  let prevMac = "0".repeat(64);
  for (const id of [1, 2]) {
    const metadata = { chain: { stream, schemaVersion: 1 }, immutableFact: id };
    const record = { eventType: "fixture", userEmail: owner, ipAddress: null, method: "POST", path: "/fixture", statusCode: 200, metadata };
    const integrity = await signAuditRecord(record, KEY, { prevMac });
    prevMac = integrity.mac!;
    rows.push({ id, event_type: record.eventType, user_email: owner, ip_address: null, method: record.method, path: record.path, status_code: 200,
      metadata: { ...metadata, integrity } });
  }
  state.query.mockReset().mockImplementation(async (sql: string) => {
    if (/^(BEGIN|SET LOCAL|COMMIT|ROLLBACK)/.test(sql)) return { rows: [] };
    if (sql.includes("foreign_count")) return { rows: [{ owned: cap ? 5001 : rows.length, foreign_count: foreign, metadata_bytes: 1000 }] };
    if (sql.startsWith("SELECT id,event_type,user_email")) return { rows };
    return { rows: [] };
  });
});
describe("owned audit log, receipts and cryptographic chain access", () => {
  it("verifies unchanged original envelopes using the existing real cryptographic verifier", async () => {
    expect(await verifyOwnerAuditChain(owner, stream)).toMatchObject({ verdict: "verified", valid: true, count: 2, truncated: false });
    expect(state.query.mock.calls[0]?.[0]).toBe("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  });
  it("rejects changed event content and deleted/missing genesis links", async () => {
    rows[1].event_type = "tampered";
    expect(await verifyOwnerAuditChain(owner, stream)).toMatchObject({ verdict: "failed", valid: false });
    rows = rows.slice(1);
    expect(await verifyOwnerAuditChain(owner, stream)).toMatchObject({ verdict: "failed", valid: false });
  });
  it("reports unsigned rows as not-verifiable rather than intact", async () => {
    rows[0].metadata.integrity.keyed = false;
    expect(await verifyOwnerAuditChain(owner, stream)).toMatchObject({ verdict: "not-verifiable", valid: false });
  });
  it("denies mixed-actor or unknown streams before reading another account's raw envelopes", async () => {
    foreign = 1;
    await expect(verifyOwnerAuditChain(owner, stream)).rejects.toMatchObject({ status: 404 });
    expect(state.verify).not.toHaveBeenCalled();
    expect(state.query.mock.calls.some(([sql]) => sql.startsWith("SELECT id,event_type,user_email"))).toBe(false);
    foreign = 0; rows = [];
    await expect(verifyOwnerAuditChain(owner, stream)).rejects.toMatchObject({ status: 404 });
  });
  it("does not promote a capped verification or key-unavailable result", async () => {
    cap = true;
    expect(await verifyOwnerAuditChain(owner, stream)).toMatchObject({ verdict: "indeterminate", valid: false, truncated: true });
    expect(state.verify).not.toHaveBeenCalled();
    cap = false; state.verify.mockResolvedValue({ valid: false, count: 2, reason: "verification key unavailable" });
    expect(await verifyOwnerAuditChain(owner, stream)).toMatchObject({ verdict: "not-verifiable", valid: false });
  });
  it("normalizes owner scope and passes the pagination cursor only as SQL parameters", async () => {
    await listOwnerAuditActivity(" OWNER@example.test ", 101);
    expect(state.query.mock.calls.at(-1)).toEqual([expect.stringContaining("lower(user_email)=$1"), [owner, 101]]);
    await listOwnerAuditReceipts(owner, 99);
    expect(state.query.mock.calls.at(-1)).toEqual([expect.stringContaining("lower(actor)=$1"), [owner, 99]]);
    await listOwnerAuditChains(owner);
    expect(state.query.mock.calls.at(-1)).toEqual([expect.stringContaining("NOT EXISTS"), [owner]]);
    await expect(listOwnerAuditActivity(owner, -1)).rejects.toMatchObject({ status: 400 });
  });
  it("returns cursor-bounded log and receipt pages with metadata excluded and keyed labels not promoted", async () => {
    const stored = Array.from({ length: 101 }, (_, index) => ({ id: 1000-index, event_type: "fixture", created_at: new Date(),
      method: "GET", path: "/project", status_code: 200, chain_stream: null, integrity_state: "no-envelope",
      aur_serial: index, resource_id: "resource", issued_at: "2026-11-10T00:00:00.000Z", keyed: false, aur_tag: null,
      prev_aur_tag: "0".repeat(64), action_summary_hash: "1".repeat(64), outcome: "success", metadata: { neverExpose: true } }));
    state.query.mockResolvedValue({ rows: stored });
    const activity = await listOwnerAuditActivity(owner), receipts = await listOwnerAuditReceipts(owner);
    expect(activity.events).toHaveLength(100); expect(activity.nextBeforeId).toBe(901);
    expect(receipts.receipts).toHaveLength(100); expect(receipts.nextBeforeId).toBe(901);
    expect(receipts.receipts[0]?.keyed).toBe(false);
    expect(activity.events[0]).not.toHaveProperty("metadata");
    expect(receipts.limitation).toContain("not a verified complete AUR chain");
  });
  it("reports a missing legacy AUR source as unavailable instead of a successful empty or verified chain", async () => {
    state.query.mockRejectedValue({ code: "42P01" });
    await expect(listOwnerAuditReceipts(owner)).rejects.toMatchObject({ status: 503, message: expect.stringContaining("not installed") });
  });
});

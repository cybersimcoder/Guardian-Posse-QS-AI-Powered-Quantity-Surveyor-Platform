import { afterEach, describe, expect, it, vi } from "vitest";
afterEach(() => { vi.restoreAllMocks(); });
describe("audit collection failure visibility", () => {
  it("does not equate no observations with healthy logging", async () => {
    vi.resetModules();
    const health = await import("./auditCollectionHealth");
    expect(health.readAuditCollectionHealth()).toMatchObject({ state: "not-observed", committed: 0, failed: 0 });
    expect(health.readAuditCollectionHealth().limitation).toContain("Zero counters do not prove complete capture");
    expect(health.readAuditCollectionHealth().limitation).not.toContain("Approved minimum retention");
  });
  it("preserves failure visibility after subsequent successful commits", async () => {
    vi.resetModules();
    const warning = vi.spyOn(process, "emitWarning").mockImplementation(() => undefined);
    const health = await import("./auditCollectionHealth");
    health.beginAuditCollection(); health.auditCollectionFailed("fixture-correlation");
    health.beginAuditCollection(); health.auditCollectionCommitted(true, true);
    expect(health.readAuditCollectionHealth()).toMatchObject({
      attempted: 2, committed: 1, failed: 1, pending: 0, state: "attention-required",
    });
    expect(health.readAuditCollectionHealth().lastFailureAt).not.toBeNull();
    expect(warning).toHaveBeenCalledWith(expect.stringContaining('"commitConfirmed":false'), { code: "GP_AUDIT_COLLECTION_FAILED" });
  });
  it("separates unkeyed event chains and unkeyed AUR receipts", async () => {
    vi.resetModules();
    vi.spyOn(process, "emitWarning").mockImplementation(() => undefined);
    const health = await import("./auditCollectionHealth");
    health.beginAuditCollection(); health.auditCollectionCommitted(true, false);
    expect(health.readAuditCollectionHealth()).toMatchObject({ unsigned: 0, unsignedReceipts: 1, state: "unsigned-records-observed" });
    health.beginAuditCollection(); health.auditCollectionCommitted(false, null);
    expect(health.readAuditCollectionHealth()).toMatchObject({ unsigned: 1, unsignedReceipts: 1 });
  });
  it("counts only acknowledged transactions and distinguishes no-op deliveries", async () => {
    vi.resetModules();
    const health = await import("./auditCollectionHealth");
    let release!: (value: { keyed: boolean; receiptKeyed: boolean }) => void;
    const delivery = health.observeAuditDelivery("synthetic", () => new Promise(resolve => { release = resolve; }));
    expect(health.readAuditCollectionHealth()).toMatchObject({ attempted: 1, pending: 1, committed: 0 });
    release({ keyed: true, receiptKeyed: true }); await delivery;
    await health.observeAuditDelivery("synthetic-noop", async () => null);
    expect(health.readAuditCollectionHealth()).toMatchObject({ attempted: 2, committed: 1, skipped: 1, pending: 0 });
  });
  it("retains transaction failures without counting rolled-back writes as commits", async () => {
    vi.resetModules();
    vi.spyOn(process, "emitWarning").mockImplementation(() => undefined);
    const health = await import("./auditCollectionHealth");
    await expect(health.observeAuditDelivery("synthetic-failure", async () => {
      throw Error("private transaction detail");
    })).rejects.toThrow();
    expect(health.readAuditCollectionHealth()).toMatchObject({ attempted: 1, committed: 0, failed: 1, pending: 0, state: "attention-required" });
    expect(JSON.stringify(health.readAuditCollectionHealth())).not.toContain("private transaction detail");
  });
  it("adds safe diagnostics to the existing warning while rethrowing the original error", async () => {
    vi.resetModules();
    const warning = vi.spyOn(process, "emitWarning").mockImplementation(() => undefined);
    const health = await import("./auditCollectionHealth");
    const original = Object.assign(Error("private database URL and SQL"), { code: "ETIMEDOUT" });
    await expect(health.observeAuditDelivery("synthetic", async () => { throw original; })).rejects.toBe(original);
    const [message, options] = warning.mock.calls.find(([, options]) =>
      typeof options === "object" && options.code === "GP_AUDIT_COLLECTION_FAILED")!;
    expect(options).toEqual({ code: "GP_AUDIT_COLLECTION_FAILED" });
    expect(JSON.parse(String(message))).toMatchObject({
      phase: "delivery", failureClass: "connection-timeout", commitConfirmed: false,
      diagnosticScope: "current-process-at-failure-not-incident-root-cause",
    });
    expect(String(message)).not.toContain("private");
    expect(health.readAuditCollectionHealth()).toMatchObject({ failed: 1, committed: 0, state: "attention-required" });
  });
  it("retains recovery uncertainty and prior failure observations after a successful pass", async () => {
    vi.resetModules();
    const health = await import("./auditCollectionHealth");
    health.observeGovernorRecovery({ selected: 0, recovered: 0, skipped: 0, failed: 0, scanFailed: true });
    health.observeGovernorRecovery({ selected: 1, recovered: 1, skipped: 0, failed: 0, scanFailed: false });
    const result = health.readAuditCollectionHealth();
    expect(result).toMatchObject({ state: "attention-required", recovery: {
      failedPasses: 1, unknownRetained: 1, lastPass: { recovered: 1, scanFailed: false },
    } });
    result.recovery.lastPass!.recovered = 999;
    expect(health.readAuditCollectionHealth().recovery.lastPass?.recovered).toBe(1);
    vi.resetModules();
    const restarted = await import("./auditCollectionHealth");
    expect(restarted.readAuditCollectionHealth()).toMatchObject({ state: "not-observed", recovery: { observedAt: null } });
  });
});

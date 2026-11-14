import { afterEach, describe, expect, it, vi } from "vitest";
afterEach(() => { vi.restoreAllMocks(); });
describe("audit collection failure visibility", () => {
  it("does not equate no observations with healthy logging", async () => {
    vi.resetModules();
    const health = await import("./auditCollectionHealth");
    expect(health.readAuditCollectionHealth()).toMatchObject({ state: "not-observed", committed: 0, failed: 0 });
    expect(health.readAuditCollectionHealth().limitation).toContain("Collection instrumentation is not connected in this candidate");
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
    expect(warning).toHaveBeenCalledWith(expect.stringContaining('"receiptCommitted":false'), { code: "GP_AUDIT_COLLECTION_FAILED" });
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
});

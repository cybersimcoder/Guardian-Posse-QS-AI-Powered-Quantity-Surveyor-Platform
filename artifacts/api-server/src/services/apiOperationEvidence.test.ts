import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  transaction: vi.fn(), append: vi.fn(), receipt: vi.fn(), ensure: vi.fn(),
  begin: vi.fn(), committed: vi.fn(), failed: vi.fn(),
}));
vi.mock("@workspace/db", () => ({ db: { transaction: mocks.transaction } }));
vi.mock("./auditEvidenceSchema.js", () => ({ ensureAuditEvidenceSchema: mocks.ensure }));
vi.mock("../lib/audit-chain.js", () => ({ appendChainedAuditInTransaction: mocks.append }));
vi.mock("./auditTrailReceipt.js", () => ({ recordAuditEventInTransaction: mocks.receipt }));
vi.mock("./auditCollectionHealth.js", () => ({
  beginAuditCollection: mocks.begin, auditCollectionCommitted: mocks.committed, auditCollectionFailed: mocks.failed,
  observeAuditDelivery: async (requestId: string, write: () => Promise<{ keyed: boolean; receiptKeyed: boolean | null }>) => {
    mocks.begin();
    try {
      const result = await write();
      mocks.committed(result.keyed, result.receiptKeyed);
      return result;
    } catch (error) { mocks.failed(requestId); throw error; }
  },
}));
import { recordCompletedApiOperation } from "./apiOperationEvidence";
import { canonicalEvidenceJson, evidenceSha256 } from "./evidencePackageIntegrity";
const tx = { transactionFixture: true };
const input = {
  userEmail: "operator@example.test", ipAddress: "127.0.0.1", userAgent: "ignored-sensitive-agent",
  method: "POST", path: "/api/projects/42?token=never-store#secret", statusCode: 403, latencyMs: 21,
  requestId: "00000000-0000-4000-8000-000000000001",
  startedAt: "2026-11-12T00:00:00.000Z", completedAt: "2026-11-12T00:00:00.021Z",
};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.ensure.mockResolvedValue(undefined);
  mocks.transaction.mockImplementation(async action => action(tx));
  mocks.append.mockResolvedValue({ id: 42, integrity: { keyed: true } });
  mocks.receipt.mockResolvedValue({ id: 7, keyed: false });
});
describe("CMMC-oriented API completion collection", () => {
  it("binds actor, when, what, where, outcome and correlation into both the chained event and the exact receipt preimage", async () => {
    const result = await recordCompletedApiOperation(input);
    expect(mocks.transaction).toHaveBeenCalledTimes(1);
    const [eventTx, event] = mocks.append.mock.calls[0];
    const [receiptTx, receipt] = mocks.receipt.mock.calls[0];
    expect(eventTx).toBe(tx); expect(receiptTx).toBe(tx);
    expect(event).toMatchObject({ eventType: "api_request", path: "/api/projects/42", statusCode: 403, latencyMs: 21, userAgent: null });
    expect(event.metadata.audit).toMatchObject({
      schema: "gp.api-audit.v3", requestId: input.requestId, startedAt: input.startedAt, completedAt: input.completedAt,
      eventClass: "access-denied", outcome: "failure", sourceAddressBasis: "direct-socket-peer",
      clockBasis: "host-system-clock-not-attested", actor: { kind: "authenticated-account", humanIdentityEstablished: false },
      retention: { minimumPeriod: "P1Y", automaticDisposal: false },
    });
    expect(receipt).toMatchObject({ actor: input.userEmail, resourceId: "api-audit:42", outcome: "failure",
      actionSummaryHash: evidenceSha256(canonicalEvidenceJson(event.metadata.receiptPreimage)) });
    expect(JSON.stringify(event)).not.toContain("never-store");
    expect(JSON.stringify(event)).not.toContain("ignored-sensitive-agent");
    expect(mocks.committed).toHaveBeenCalledWith(true, false);
    expect(result).toMatchObject({ auditEventId: 42, keyed: true, receiptKeyed: false });
  });
  it("keeps installation operators distinct from people", async () => {
    await recordCompletedApiOperation({ ...input, actor: {
      kind: "installation-operator", subject: "fixture-installation", source: "platform-session", humanIdentityEstablished: false,
    } });
    expect(mocks.append.mock.calls[0][1].metadata.audit.actor).toMatchObject({
      kind: "installation-operator", humanIdentityEstablished: false,
    });
  });
  it.each([null, "unverified:claim@example.test"])("does not adopt an anonymous or claimed identity into an account receipt: %s", async userEmail => {
    await recordCompletedApiOperation({ ...input, userEmail, statusCode: 401 });
    expect(mocks.append.mock.calls[0][1].stream).toBe("api-unattributed");
    expect(mocks.receipt).not.toHaveBeenCalled();
    expect(mocks.committed).toHaveBeenCalledWith(true, null);
  });
  it("isolates account streams while keeping email out of stream names", async () => {
    await recordCompletedApiOperation(input);
    await recordCompletedApiOperation({ ...input, userEmail: "other@example.test" });
    const streams = mocks.append.mock.calls.map(call => call[1].stream);
    expect(streams[0]).not.toBe(streams[1]);
    expect(streams[0]).toMatch(/^api-account:[a-f0-9]{64}$/);
  });
  it("records unsigned events honestly rather than manufacturing a signing key", async () => {
    mocks.append.mockResolvedValue({ id: 42, integrity: { keyed: false } });
    await recordCompletedApiOperation(input);
    expect(mocks.committed).toHaveBeenCalledWith(false, false);
    expect(mocks.append.mock.calls[0][1].signingKey).toBeUndefined();
  });
  it.each(["schema", "event", "receipt", "receipt-missing", "commit"])("reports %s failure outside the failing database transaction", async point => {
    if (point === "schema") mocks.ensure.mockRejectedValueOnce(new Error("schema unavailable"));
    if (point === "event") mocks.append.mockRejectedValueOnce(new Error("event unavailable"));
    if (point === "receipt") mocks.receipt.mockRejectedValueOnce(new Error("receipt unavailable"));
    if (point === "receipt-missing") mocks.receipt.mockResolvedValueOnce(null);
    if (point === "commit") mocks.transaction.mockRejectedValueOnce(new Error("commit unavailable"));
    await expect(recordCompletedApiOperation(input)).rejects.toThrow();
    expect(mocks.failed).toHaveBeenCalledWith(input.requestId);
    expect(mocks.committed).not.toHaveBeenCalled();
  });
  it("bounds hostile resource paths without collecting queries or request bodies", async () => {
    await recordCompletedApiOperation({ ...input, path: "/api/" + "x".repeat(5000) });
    const event = mocks.append.mock.calls[0][1];
    expect(event.path).toHaveLength(2048);
    expect(event.metadata.audit.pathTruncated).toBe(true);
    expect(event.metadata).toMatchObject({ bodyCollected: false, headersCollected: false });
  });
});

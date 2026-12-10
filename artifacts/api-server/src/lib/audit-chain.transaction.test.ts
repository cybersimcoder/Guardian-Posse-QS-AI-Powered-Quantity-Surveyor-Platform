import { describe, expect, it, vi } from "vitest";
const signing = vi.hoisted(() => vi.fn());
vi.mock("./audit-integrity.js", async original => ({
  ...await original<typeof import("./audit-integrity.js")>(), signAuditRecord: signing,
}));
import { appendChainedAuditInTransaction } from "./audit-chain";
describe("transaction-sharing audit appender", () => {
  it("locks before reading the head and inserts the actual predecessor-bound envelope", async () => {
    const order: string[] = [];
    const limit = vi.fn(async () => { order.push("head"); return [{ metadata: { integrity: { mac: "previous-tag" } } }]; });
    const returning = vi.fn(async () => { order.push("insert"); return [{ id: 42 }]; });
    const values = vi.fn(() => ({ returning }));
    const tx: any = {
      execute: vi.fn(async () => { order.push("lock"); }),
      select: () => ({ from: () => ({ where: () => ({ orderBy: () => ({ limit }) }) }) }),
      insert: () => ({ values }),
    };
    signing.mockImplementation(async (_record, _key, options) => {
      order.push("sign");
      return { keyed: true, alg: "HMAC-SHA384", mac: "fixture-tag", prevMac: options.prevMac };
    });
    const result = await appendChainedAuditInTransaction(tx, {
      stream: "fixture-owner", eventType: "api_request", latencyMs: 12, metadata: { correlationId: "fixture" },
    });
    expect(order).toEqual(["lock", "head", "sign", "insert"]);
    expect(signing).toHaveBeenCalledWith(expect.objectContaining({
      metadata: { correlationId: "fixture", chain: { stream: "fixture-owner", schemaVersion: 1 } },
    }), undefined, { prevMac: "previous-tag" });
    expect(values).toHaveBeenCalledWith(expect.objectContaining({ latencyMs: 12,
      metadata: expect.objectContaining({ integrity: expect.objectContaining({ keyed: true, prevMac: "previous-tag" }) }) }));
    expect(result).toMatchObject({ id: 42, integrity: { keyed: true } });
  });
  it("does not report a retained event when insertion produced no row", async () => {
    const tx: any = {
      execute: vi.fn(async () => undefined),
      select: () => ({ from: () => ({ where: () => ({ orderBy: () => ({ limit: async () => [] }) }) }) }),
      insert: () => ({ values: () => ({ returning: async () => [] }) }),
    };
    signing.mockResolvedValue({ keyed: false, alg: "none", mac: null });
    await expect(appendChainedAuditInTransaction(tx, { stream: "fixture", eventType: "fixture" })).rejects.toThrow("not stored");
  });
});

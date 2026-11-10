import { describe, expect, it, vi } from "vitest";
import { PublicTelemetryStore, loadPublicTelemetryWindow } from "./landingTelemetryStore.js";

describe("publication-only persistence", () => {
  it("fails closed before persistence has been initialized", async () => {
    await expect(loadPublicTelemetryWindow()).rejects.toThrow("not initialized");
  });
  it("startup checks the existing table without performing any schema migration", async () => {
    const query = vi.fn(async () => ({ rows: [], rowCount: 0 }));
    const store = new PublicTelemetryStore({ query }, "sandbox");
    await store.initialize();
    const sql = query.mock.calls.map(call => JSON.stringify(call)).join("\n");
    expect(sql).toContain("SELECT 1 FROM public_landing_observations LIMIT 0");
    expect(sql).not.toMatch(/CREATE|ALTER|DROP|INSERT|UPDATE|DELETE/);
  });
  it("reads only a bounded environment-scoped public window, never a tenant ledger", async () => {
    const query = vi.fn(async (_query: unknown) => ({ rows: [], rowCount: 0 }));
    const store = new PublicTelemetryStore({ query }, "sandbox");
    expect(await store.read()).toEqual([]);
    expect(query).toHaveBeenCalledTimes(1);
    const sql = JSON.stringify(query.mock.calls[0][0]);
    expect(sql).toContain("public_landing_observations");
    expect(sql).toContain("LIMIT 128");
    expect(sql).toContain("15 minutes");
    expect(sql).toContain("environment=$1");
    expect(sql).toContain("sandbox");
    expect(sql).not.toMatch(/tenant|governor_ledger|rtos_timing_receipts/);
  });
  it("does not cache a failed read as a successful empty window", async () => {
    const query = vi.fn()
      .mockRejectedValueOnce(new Error("unavailable"))
      .mockResolvedValueOnce({ rows: [], rowCount: 0 });
    const store = new PublicTelemetryStore({ query }, "platform");
    await expect(store.read()).rejects.toThrow("unavailable");
    expect(await store.read()).toEqual([]);
    expect(query).toHaveBeenCalledTimes(2);
  });
});

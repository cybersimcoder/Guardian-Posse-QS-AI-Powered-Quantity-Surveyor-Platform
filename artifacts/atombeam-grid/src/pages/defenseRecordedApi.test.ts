// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { readRecordedChecks } from "./defenseRecordedApi";

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
describe("recorded-check transport", () => {
  it("does not request administrator data without a session", async () => {
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    await expect(readRecordedChecks(async () => null)).rejects.toThrow(/administrator session/);
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("rejects an HTML response rather than interpreting fallback content as evidence", async () => {
    const json = vi.fn();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true, headers: { get: () => "text/html" }, json,
    }));
    await expect(readRecordedChecks(async () => "synthetic-session-fixture")).rejects.toThrow(/return JSON/);
    expect(json).not.toHaveBeenCalled();
  });
  it("consumes partial 207 results, sends one explicit POST and retains failed seal status", async () => {
    const report = {
      runId: "AEPT-transport-fixture", ts: "2026-10-12T00:00:00.000Z", totalGates: 8,
      passed: 8, failed: 0, warned: 0, overallVerdict: "PASS", honesty: "Synthetic only.",
      gates: Array.from({ length: 8 }, (_, i) => ({
        gateId: `GATE-0${i + 1}`, name: "Fixture gate", evidence: "Fixture only", verdict: "PASS",
      })),
    };
    const fetcher = vi.fn().mockResolvedValue({
      ok: true, status: 207, headers: { get: () => "application/json; charset=utf-8" },
      json: async () => ({ accepted: true, runId: report.runId, report,
        reportSha256: "a".repeat(64), sealStatus: "failed" }),
    });
    vi.stubGlobal("fetch", fetcher);
    const result = await readRecordedChecks(async () => "synthetic-session-fixture", true);
    expect(result?.sealStatus).toBe("failed");
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0][0]).toMatch(/ai-escape-pentest\/run$/);
    expect(fetcher.mock.calls[0][1]).toMatchObject({ method: "POST", credentials: "omit", redirect: "error" });
  });
});

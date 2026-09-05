import { describe, expect, it, vi, beforeEach } from "vitest";

const { query, appendLedgerEvent } = vi.hoisted(() => ({
  query: vi.fn().mockResolvedValue({ rows: [] }),
  appendLedgerEvent: vi.fn().mockResolvedValue({ idempotent: false }),
}));
vi.mock("@workspace/db", () => ({ pool: { query } }));
vi.mock("./agentActivityLedger.js", () => ({
  canonicalJson: (value: unknown) => JSON.stringify(value),
  appendLedgerEvent,
}));

const recorder = await import("./internalAgentActivityRecorder.js");
const base = {
  projectId: 7, actor: "owner@example.com", route: "sc-command/propose" as const,
  toolRef: "tool:sc-command-propose" as const, operationId: "00000000-0000-4000-8000-000000000001",
  runId: "00000000-0000-4000-8000-000000000002", correlationId: "00000000-0000-4000-8000-000000000003",
  startedAt: "2025-01-01T00:00:00.000Z",
  events: [{ occurredAt: "2025-01-01T00:00:01.000Z", actionType: "PROMPT_SUBMITTED" as const, status: "SUCCESS" as const, prompt: "secret prompt", output: "secret output" }],
};

describe("internal agent activity recorder", () => {
  beforeEach(() => { query.mockReset().mockResolvedValue({ rows: [] }); appendLedgerEvent.mockReset().mockResolvedValue({ idempotent: false }); });
  it("writes commitments only and has byte-identical idempotent replay preimages", async () => {
    const first = await recorder.recordInternalAgentActivity(base);
    const event = appendLedgerEvent.mock.calls[0][0].event;
    expect(event.promptSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(event.promptBytes).toBe(Buffer.byteLength("secret prompt"));
    expect(event.occurredAt).toBe("2025-01-01T00:00:01.000Z");
    expect(JSON.stringify(event)).not.toContain("secret prompt");
    expect(JSON.stringify(event)).not.toContain("secret output");
    const firstPreimage = appendLedgerEvent.mock.calls[0][0].canonicalPreimage;
    appendLedgerEvent.mockResolvedValueOnce({ idempotent: true });
    const second = await recorder.recordInternalAgentActivity(base);
    expect(first.runId).toBe(second.runId);
    expect(first.correlationId).toBe(second.correlationId);
    expect(appendLedgerEvent.mock.calls[0][0].event.eventId)
      .toBe(appendLedgerEvent.mock.calls[1][0].event.eventId);
    expect(appendLedgerEvent.mock.calls[1][0].canonicalPreimage).toBe(firstPreimage);
  });
  it("keeps explicit durable IDs and turns write errors into a coverage fault", async () => {
    await recorder.recordInternalActivityInvocation(base);
    query.mockClear();
    appendLedgerEvent.mockRejectedValueOnce(Object.assign(new Error("unavailable"), { code: "ledger_write_failed" }));
    const result = await recorder.recordInternalAgentActivity({ ...base, runId: "00000000-0000-4000-8000-000000000123" });
    expect(result.runId).toBe("00000000-0000-4000-8000-000000000123");
    expect(result.fault).toBe("LEDGER_WRITE_FAILED");
    expect(query).toHaveBeenCalled();
    expect(String(query.mock.calls[query.mock.calls.length - 1]?.[0])).toContain("THEN ai_ledger_coverage.last_error_code");
  });
  it("records distinct attempts under one client correlation without suppressing either append", async () => {
    await recorder.recordInternalAgentActivity(base);
    await recorder.recordInternalAgentActivity({
      ...base, operationId: "00000000-0000-4000-8000-000000000010", runId: "00000000-0000-4000-8000-000000000011",
    });
    expect(appendLedgerEvent).toHaveBeenCalledTimes(2);
    const [first, second] = appendLedgerEvent.mock.calls.map(call => call[0].event);
    expect(first.correlationId).toBe(second.correlationId);
    expect(first.runId).not.toBe(second.runId);
    expect(first.eventId).not.toBe(second.eventId);
  });
});
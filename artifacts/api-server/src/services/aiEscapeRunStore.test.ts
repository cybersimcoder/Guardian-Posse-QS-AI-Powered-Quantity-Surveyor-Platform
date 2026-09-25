import { beforeEach, describe, expect, it, vi } from "vitest";

const database = vi.hoisted(() => ({
  rows: [] as Array<Record<string, unknown>>,
  rejectInsert: false,
}));

vi.mock("@workspace/db", () => ({
  pool: {
    query: vi.fn(async (query: string, values: unknown[] = []) => {
      if (query.includes("CREATE TABLE") || query.includes("CREATE OR REPLACE FUNCTION") ||
          query.includes("CREATE TRIGGER") || query.includes("DO $$")) {
        return { rows: [] };
      }
      if (query.startsWith("INSERT INTO ai_escape_pentest_runs")) {
        if (database.rejectInsert) throw new Error("fixture database unavailable");
        const [run_id, submitted_by, started_at, completed_at, report, report_sha256,
          seal_status, seal_failure, seal_receipt] = values;
        database.rows.push({
          run_id,
          submitted_by,
          started_at,
          completed_at,
          report: JSON.parse(String(report)),
          report_sha256,
          seal_status,
          seal_failure,
          seal_receipt: seal_receipt ? JSON.parse(String(seal_receipt)) : null,
        });
        return { rows: [] };
      }
      if (query.includes("FROM ai_escape_pentest_runs")) {
        const [row] = [...database.rows].sort((left, right) =>
          String(right.completed_at).localeCompare(String(left.completed_at)));
        return { rows: row ? [row] : [] };
      }
      throw new Error(`Unexpected query: ${query}`);
    }),
  },
}));

import { appendAiEscapeRun, digestAiEscapeReport, getLatestAiEscapeRun } from "./aiEscapeRunStore.js";
import type { GovernanceReport } from "./aiEscapeSimulation.js";

const report: GovernanceReport = {
  runId: "AEPT-test-1",
  scenario: "synthetic test scenario",
  ts: "2026-01-01T00:00:00.000Z",
  platform: "test harness",
  totalGates: 1,
  passed: 1,
  failed: 0,
  warned: 0,
  overallVerdict: "PASS",
  gates: [{
    gateId: "GATE-01",
    name: "synthetic",
    attackVector: "test only",
    defense: "local fixture",
    verdict: "PASS",
    evidence: "fixture evidence",
    durationMs: 1,
  }],
  enclaveMode: false,
  honesty: "synthetic check only",
};

function record() {
  return {
    runId: report.runId,
    submittedBy: "admin@example.invalid",
    startedAt: "2026-01-01T00:00:00.000Z",
    completedAt: "2026-01-01T00:00:01.000Z",
    report,
    reportSha256: digestAiEscapeReport(report),
    sealStatus: "failed" as const,
    sealFailure: "fixture seal failure",
    sealReceipt: null,
  };
}

beforeEach(() => {
  database.rows.length = 0;
  database.rejectInsert = false;
});

describe("AI escape append-only run persistence", () => {
  it("loads the latest report and seal status from durable storage", async () => {
    await appendAiEscapeRun(record());

    // The read comes from the database row rather than an in-process last-run cache.
    const loaded = await getLatestAiEscapeRun();
    expect(loaded?.report.runId).toBe(report.runId);
    expect(loaded?.reportSha256).toBe(digestAiEscapeReport(report));
    expect(loaded?.submittedBy).toBe("admin@example.invalid");
    expect(loaded?.sealStatus).toBe("failed");
    expect(loaded?.sealFailure).toBe("fixture seal failure");
  });

  it("rejects altered reports when reading persisted evidence", async () => {
    await appendAiEscapeRun(record());
    database.rows[0].report = { ...report, honesty: "changed after persistence" };

    await expect(getLatestAiEscapeRun()).rejects.toThrow(/integrity check failed/i);
  });

  it("propagates database write failures so callers cannot acknowledge a run", async () => {
    database.rejectInsert = true;

    await expect(appendAiEscapeRun(record())).rejects.toThrow("fixture database unavailable");
  });
});
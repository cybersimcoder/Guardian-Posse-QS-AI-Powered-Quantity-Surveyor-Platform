// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { RecordedPanel } from "./DefenseRecordedChecks";
import { parseRecordedChecks } from "./defenseRecordedApi";

const calls = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("./defenseRecordedApi", async original => ({
  ...await original<typeof import("./defenseRecordedApi")>(), readRecordedChecks: calls.read,
}));
vi.mock("@clerk/react", () => ({ useAuth: () => ({ userId: "fixture", getToken: vi.fn() }) }));
const report = {
  runId: "AEPT-fixture", ts: "2026-10-12T00:00:00.000Z", totalGates: 8, passed: 7, failed: 0, warned: 1,
  overallVerdict: "WARN", honesty: "Synthetic only.",
  gates: Array.from({ length: 8 }, (_, i) => ({ gateId: `GATE-0${i + 1}`, name: `Local check ${i + 1}`,
    verdict: i === 5 ? "WARN" : "PASS", evidence: "Fixture evidence only." })),
};
const run = { accepted: true, runId: report.runId, report, reportSha256: "a".repeat(64), sealStatus: "failed" };
afterEach(() => { cleanup(); vi.clearAllMocks(); });
describe("Defense case recorded checks", () => {
  it("requires explicit approval and never auto-runs or blends historical scores", async () => {
    calls.read.mockResolvedValue(parseRecordedChecks(run));
    render(<RecordedPanel getToken={vi.fn()} />);
    expect(calls.read).not.toHaveBeenCalled();
    const button = screen.getByRole("button", { name: "Run isolated checks" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(screen.getByText(/historical determinism/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(button);
    await waitFor(() => expect(screen.getByTestId("recorded-check-results")).toBeTruthy());
    expect(calls.read).toHaveBeenCalledTimes(1);
    expect(calls.read.mock.calls[0][1]).toBe(true);
    expect(screen.getByText(/7\/8 passed/)).toBeTruthy();
    expect(screen.getByText(/seal record: failed/i)).toBeTruthy();
    expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(false);
  });
  it("reads retained data on demand and reports empty status without a fake PASS", async () => {
    calls.read.mockResolvedValue(null);
    render(<RecordedPanel getToken={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Read latest retained run" }));
    await waitFor(() => expect(screen.getByText("No retained run is available.")).toBeTruthy());
    expect(calls.read.mock.calls[0][1]).toBe(false);
    expect(screen.queryByTestId("recorded-check-results")).toBeNull();
  });
  it("clears results on failure and never retries an unacknowledged POST", async () => {
    calls.read.mockRejectedValue(Error("denied"));
    render(<RecordedPanel getToken={vi.fn()} />);
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Run isolated checks" }));
    await waitFor(() => expect(screen.getByText(/outcome is unverified/i)).toBeTruthy());
    expect(calls.read).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("recorded-check-results")).toBeNull();
  });
  it("rejects mismatched IDs, counterfeit counts and unaccepted reports", () => {
    expect(parseRecordedChecks(run)?.report.warned).toBe(1);
    expect(() => parseRecordedChecks({ ...run, runId: "different" })).toThrow();
    expect(() => parseRecordedChecks({ ...run, report: { ...report, passed: 8 } })).toThrow();
    expect(() => parseRecordedChecks({ ...run, accepted: false })).toThrow();
    expect(parseRecordedChecks({ ran: false, persisted: false })).toBeNull();
  });
});

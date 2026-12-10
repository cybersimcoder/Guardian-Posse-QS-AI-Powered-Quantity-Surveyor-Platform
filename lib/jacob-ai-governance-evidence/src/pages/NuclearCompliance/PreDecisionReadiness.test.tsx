import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { PreDecisionReadiness } from "./PreDecisionReadiness";

afterEach(cleanup);
const frameworks = [{ id: 10, frameworkName: "NRC fixture", version: "test" }, { id: 11, frameworkName: "CMMC Level 2 fixture", version: "test" }];
const report = { selectedFrameworkIds: [10], evidenceReadiness: "BLOCKED", reasons: ["MISSING_APPLICABILITY"],
  counts: { catalogRequirements: 110, evidenceAccepted: 1, notApplicable: 0, blocked: 109 },
  snapshotSha256: "a".repeat(64), checkedAt: "2026-10-22T12:00:00Z" };
describe("pre-decision review UI", () => {
  it("supports selecting NRC and CMMC together and shows exact counts, not a compliance score", () => {
    const select = vi.fn();
    render(<PreDecisionReadiness frameworks={frameworks} selected={[10]} onSelect={select} report={report} />);
    fireEvent.click(screen.getByLabelText(/CMMC Level 2 fixture/));
    expect(select).toHaveBeenCalledWith([10, 11]);
    expect(screen.getByText(/110 catalog requirements; 1 evidence accepted/)).toBeTruthy();
    expect(screen.getByText(/missing applicability/)).toBeTruthy();
    expect(screen.getByText(/This report does not authorize a decision/)).toBeTruthy();
  });
  it("never displays an old selection as the current report", () => {
    render(<PreDecisionReadiness frameworks={frameworks} selected={[10, 11]} onSelect={vi.fn()} report={report} />);
    expect(screen.getByText(/Current preflight unavailable/)).toBeTruthy();
    expect(screen.queryByText(/110 catalog requirements/)).toBeNull();
    expect(screen.queryByText(/Download unsigned/)).toBeNull();
  });
  it("retains independent review and Zo limitations even when evidence prerequisites are ready", () => {
    render(<PreDecisionReadiness frameworks={frameworks} selected={[10]} onSelect={vi.fn()}
      report={{ ...report, evidenceReadiness: "READY_FOR_INDEPENDENT_DECISION_REVIEW", reasons: [] }} />);
    expect(screen.getByText(/independent decision review still required/)).toBeTruthy();
    expect(screen.getByText(/Zo Computer source admission is not established/)).toBeTruthy();
  });
  it("shows read failures without displaying a stale ready state", () => {
    render(<PreDecisionReadiness frameworks={frameworks} selected={[10]} onSelect={vi.fn()} report={report} error="Source unavailable" />);
    expect(screen.getByRole("alert").textContent).toBe("Source unavailable");
    expect(screen.queryByText("Evidence prerequisites blocked")).toBeNull();
  });
});

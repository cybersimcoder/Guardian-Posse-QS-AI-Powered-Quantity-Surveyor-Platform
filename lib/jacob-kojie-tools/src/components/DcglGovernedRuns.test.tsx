// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import DcglGovernedRuns, { validDcglInput } from "./DcglGovernedRuns";

const calls = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  refetch: vi.fn(),
}));

vi.mock("@workspace/api-client-react", () => ({
  getListMyDcglRegulatoryCalculationRunsQueryKey: () => ["/api/regulatory-calculation-runs/dcgl"],
  getGetMyDcglRegulatoryCalculationRunQueryKey: (id: string) => [`/api/regulatory-calculation-runs/dcgl/${id}`],
  useListMyDcglRegulatoryCalculationRuns: () => ({ isLoading: false, isError: false, isSuccess: true, data: { runs: [] }, refetch: calls.refetch }),
  useGetMyDcglRegulatoryCalculationRun: () => ({ isLoading: false, isError: false }),
  useCreateDcglRegulatoryCalculationRun: () => ({ isPending: false, isError: false, mutateAsync: calls.mutateAsync }),
}));

beforeEach(() => { calls.mutateAsync.mockReset(); calls.refetch.mockReset(); });
afterEach(() => { cleanup(); localStorage.removeItem("gp_token"); vi.restoreAllMocks(); });

describe("governed DCGL screening guard", () => {
  const calculation = { isotopeId: "C-14", method: "direct-scan", measured: "2840", dcglW: 5000, area: "100" };
  const context = {
    siteLabel: "Facility A",
    surveyUnitLabel: "Unit 3",
    regulationEditionOrAsOf: "2024-01-01",
    applicabilityRationale: "Applicable to this site",
    selectedCalculatorRationale: "Single point screening",
    siteBasisDocumentRef: "FSS-17",
    siteBasisApprovalAssertion: "Approved by site owner",
  };

  async function fillContext() {
    for (const [key, value] of Object.entries(context)) {
      fireEvent.change(screen.getByTestId(`input-dcgl-${key}`), { target: { value } });
    }
    await waitFor(() => expect(screen.getByTestId("button-submit-dcgl-run").hasAttribute("disabled")).toBe(false));
  }

  it("sends exact finite input only, without calculator area clamping or blank zero coercion", () => {
    expect(validDcglInput(calculation)).toEqual({
      isotopeId: "C-14", method: "direct-scan", measuredDpm: 2840, dcglW: 5000, areaCm2: 100,
    });
    expect(validDcglInput({ ...calculation, area: "" })).toBeNull();
    expect(validDcglInput({ ...calculation, area: "0" })).toBeNull();
    expect(validDcglInput({ ...calculation, measured: "-1" })).toBeNull();
    expect(validDcglInput({ ...calculation, measured: "Infinity" })).toBeNull();
    expect(validDcglInput({ ...calculation, dcglW: NaN })).toBeNull();
    expect(validDcglInput({ ...calculation, isotopeId: "H-3" })).toBeNull();
  });

  it("does not permit logged-out submission and labels the approval assertion unverified", () => {
    render(<DcglGovernedRuns calculation={calculation} />);
    expect(screen.getByTestId("button-submit-dcgl-run").hasAttribute("disabled")).toBe(true);
    expect(screen.getByTestId("status-dcgl-auth").textContent).toContain("Sign in");
    expect(screen.getByTestId("section-dcgl-governed-runs").textContent).toContain("UNVERIFIED");
  });

  it("reuses the exact request key after an unknown outcome, then rotates for changed context", async () => {
    localStorage.setItem("gp_token", "owner-one");
    calls.mutateAsync.mockRejectedValue(new Error("Connection timed out"));
    render(<DcglGovernedRuns calculation={calculation} />);
    await fillContext();
    fireEvent.click(screen.getByTestId("button-submit-dcgl-run"));
    await waitFor(() => expect(calls.mutateAsync).toHaveBeenCalledTimes(1));
    const first = calls.mutateAsync.mock.calls[0][0].data;
    await act(async () => { await Promise.resolve(); });
    fireEvent.click(screen.getByTestId("button-submit-dcgl-run"));
    await waitFor(() => expect(calls.mutateAsync).toHaveBeenCalledTimes(2));
    expect(calls.mutateAsync.mock.calls[1][0].data).toEqual(first);
    fireEvent.change(screen.getByTestId("input-dcgl-siteLabel"), { target: { value: "Facility B" } });
    fireEvent.click(screen.getByTestId("button-submit-dcgl-run"));
    await waitFor(() => expect(calls.mutateAsync).toHaveBeenCalledTimes(3));
    expect(calls.mutateAsync.mock.calls[2][0].data.idempotencyKey).not.toBe(first.idempotencyKey);
  });

  it("clears the private client on auth change and ignores a late old-owner mutation", async () => {
    localStorage.setItem("gp_token", "owner-one");
    const clear = vi.spyOn(QueryClient.prototype, "clear");
    let resolveOld!: (value: unknown) => void;
    calls.mutateAsync.mockImplementation(() => new Promise(resolve => { resolveOld = resolve; }));
    render(<DcglGovernedRuns calculation={calculation} />);
    await fillContext();
    fireEvent.click(screen.getByTestId("button-submit-dcgl-run"));
    await waitFor(() => expect(calls.mutateAsync).toHaveBeenCalledTimes(1));
    localStorage.setItem("gp_token", "owner-two");
    fireEvent(window, new Event("focus"));
    await waitFor(() => expect(clear).toHaveBeenCalledTimes(1));
    expect((screen.getByTestId("input-dcgl-siteLabel") as HTMLInputElement).value).toBe("");
    await act(async () => { resolveOld({ idempotent: false, run: { runId: "old-owner" } }); });
    expect(screen.queryByTestId("status-dcgl-saved")).toBeNull();
    expect(calls.refetch).not.toHaveBeenCalled();
  });
});
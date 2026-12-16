import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import SpiderclawInferenceWorkflow from "../SpiderclawInferenceWorkflow";
afterEach(cleanup);
const summary = {
  rows: [{ id: 14, event_id: "fixture", source_kind: "model", outcome: "succeeded" }], total: 1,
  provider: { isLocal: true, model: "synthetic-model" }, logging: "automatic-on-execution",
  rawContentRetained: false, receiverAdmission: "NOT_VERIFIED",
  stats: { total_records: "1", total_inferences: "1", deterministic_outputs: "0",
    unique_models: "1", avg_duration_ms: "18", total_tokens: "8" },
};

describe("SpiderClaw operational workflow", () => {
  it("does not call local APIs or show a live model button from the cloud", () => {
    const request = vi.fn();
    render(<SpiderclawInferenceWorkflow runningOnHub={false} request={request} onOpenTab={vi.fn()} />);
    expect(request).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /Run model check/i })).toBeNull();
  });
  it("runs only on a click, then verifies the retained record without claiming receiver admission", async () => {
    const request = vi.fn(async (path: string, options?: RequestInit) => {
      if (options?.method === "POST") return { ok: true, model: "synthetic-model", provider: "local",
        evidence: { status: "RECORDED", id: 14, governance: "LINKED", receiverAdmission: "NOT_VERIFIED" } };
      if (path.includes("verifyId")) return { id: 14, bindingValid: true, governance: "UNVERIFIED",
        receiverAdmission: "NOT_VERIFIED", explanation: "Checksum matches; signature not established." };
      return summary;
    });
    render(<SpiderclawInferenceWorkflow runningOnHub request={request as never} onOpenTab={vi.fn()} />);
    await screen.findByTestId("stats-audit");
    expect(request.mock.calls.some(([, options]) => options?.method === "POST")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: /Run model check/i }));
    await screen.findByTestId("result-check");
    await waitFor(() => expect(request.mock.calls.some(([path]) => path.includes("verifyId=14"))).toBe(true));
    expect(screen.getByText(/RECORD RECORDED/)).toBeTruthy();
    expect(screen.getAllByText(/NOT_VERIFIED/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/^AUTHENTICATED$/)).toBeNull();
  });
  it("does not turn read failure into zero records or automatic model execution", async () => {
    const request = vi.fn().mockRejectedValue(Error("synthetic storage unavailable"));
    render(<SpiderclawInferenceWorkflow runningOnHub request={request} onOpenTab={vi.fn()} />);
    await screen.findByText(/synthetic storage unavailable/);
    expect(screen.queryByTestId("stats-audit")).toBeNull();
    expect(request.mock.calls.some(([, options]) => options?.method === "POST")).toBe(false);
  });
});

import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { webcrypto } from "node:crypto";
import { Blob as NodeBlob } from "node:buffer";
import { buildRadiologicalDemo, radiologicalTrust } from "../../../../api-server/src/services/radiologicalDemo";
import RadiologicalSurveyDemo from "../radiological-survey-demo";

const api = vi.hoisted(() => ({ refetch: vi.fn(), run: vi.fn() }));
vi.mock("@workspace/api-client-react", () => ({
  useGetRadiologicalDemoTrust: () => ({ refetch: api.refetch }),
  useRunRadiologicalDemo: () => ({ mutateAsync: api.run }),
}));
let saved: NodeBlob[];
beforeEach(() => {
  sessionStorage.clear();
  vi.stubGlobal("crypto", webcrypto); vi.stubGlobal("Blob", NodeBlob);
  Element.prototype.scrollIntoView = vi.fn();
  saved = [];
  URL.createObjectURL = vi.fn(blob => { saved.push(blob as NodeBlob); return "blob:test"; });
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  api.refetch.mockReset(); api.run.mockReset();
  api.refetch.mockResolvedValue({ data: radiologicalTrust });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
async function readyRun() {
  return buildRadiologicalDemo(async () => ({
    provider: "test provider", model: "test stub", responseId: "test-review",
    createdAt: "2026-11-08T00:00:00.000Z", summary: "Test-only reference review.",
    findings: [2, 3].map(i => ({ sourceRecordIds: [`survey-row-${i}`],
      observation: "Reference observation", reviewAction: "Review source context" })),
  }));
}
describe("complete public survey workflow interaction", () => {
  it("runs, verifies, exports a self-contained report and clears retained results", async () => {
    api.run.mockResolvedValue(await readyRun());
    render(<RadiologicalSurveyDemo />);
    expect(screen.getByText("No run yet")).toBeTruthy();
    fireEvent.click(screen.getByTestId("button-run-demo"));
    await waitFor(() => expect(screen.getByRole("button", { name: "Review report (HTML)" })).toBeTruthy(), { timeout: 10000 });
    expect(api.refetch.mock.invocationCallOrder[0]).toBeLessThan(api.run.mock.invocationCallOrder[0]);
    expect(screen.getAllByText(/PENDING.*NOT APPROVED/).length).toBeGreaterThan(0);
    expect(sessionStorage.length).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: "Review report (HTML)" }));
    await waitFor(() => expect(saved.length).toBe(1));
    const html = await saved[0].text();
    expect(html).toContain("PENDING HUMAN REVIEW");
    expect(html).toContain("data:application/json;base64,");
    expect(html).toContain("data:text/javascript;base64,");
    expect(html).toContain("Original reference observations");
    fireEvent.click(screen.getByTestId("button-clear-run"));
    expect(sessionStorage.length).toBe(0);
    expect(screen.getByText("No run yet")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Review report (HTML)" })).toBeNull();
  });
  it("never exposes success or downloads after an API failure", async () => {
    api.run.mockRejectedValue(new Error("Provider unavailable"));
    render(<RadiologicalSurveyDemo />);
    fireEvent.click(screen.getByTestId("button-run-demo"));
    await waitFor(() => expect(screen.getAllByText(/Provider unavailable/).length).toBeGreaterThan(0));
    expect(screen.queryByRole("button", { name: "Review report (HTML)" })).toBeNull();
    expect(sessionStorage.length).toBe(0);
  });
  it("refuses substituted trust and discards corrupt retained evidence", async () => {
    api.run.mockResolvedValue(await readyRun());
    api.refetch.mockResolvedValue({ data: { ...radiologicalTrust, keyFingerprint: "0".repeat(64) } });
    render(<RadiologicalSurveyDemo />);
    fireEvent.click(screen.getByTestId("button-run-demo"));
    await waitFor(() => expect(screen.getAllByText(/Separate verification key matches/).length).toBeGreaterThan(0));
    expect(screen.queryByRole("button", { name: "Review report (HTML)" })).toBeNull();
    cleanup();
    sessionStorage.setItem("gp-radiological-demo-session", JSON.stringify({ run: { payloadJson: "bad" }, trust: radiologicalTrust }));
    render(<RadiologicalSurveyDemo />);
    await waitFor(() => expect(sessionStorage.length).toBe(0));
    expect(screen.queryByRole("button", { name: "Review report (HTML)" })).toBeNull();
  });
});

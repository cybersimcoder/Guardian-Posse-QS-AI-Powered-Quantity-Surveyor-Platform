// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import OfficeGovernanceDemo from "../office-governance-demo";

const mocks = vi.hoisted(() => ({ run: vi.fn(), verify: vi.fn() }));
vi.mock("@workspace/api-client-react", () => ({
  useRunOfficeGovernanceDemo: () => ({ mutateAsync: mocks.run, isPending: false }),
}));
vi.mock("@/lib/office-demo-verifier", () => ({ verifyOfficeDemoRun: (...args: unknown[]) => mocks.verify(...args) }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "/api-server" }));
const storageKey = "gp.office-governance-demo.last-run.v1";
const packet = {
  schema: "gp.office-demo.run.v1", runId: "component-test-only", createdAt: "2026-11-08T00:00:00Z",
  mode: "sandbox-qualification", publicKeySpkiBase64: "component-test-key", keyFingerprint: "a".repeat(64),
  signingTrust: "Per-run demo key", executionScope: "Synthetic only",
  receipts: ["allowed", "denied", "expired"].map((decision, index) => ({
    caseId: decision, decision, resourceId: index === 1 ? "payroll-sample" : "team-memo",
    reason: decision, bytesRead: index ? 0 : 107, gateOpenCalls: index ? 0 : 1,
    payloadJson: JSON.stringify({ decision }), signatureBase64: "component-test-signature",
    receiptHash: "b".repeat(64), predecessorHash: "0".repeat(64),
  })),
};
const verification = { ok: true, unsupported: false, verifiedAt: packet.createdAt, runChecks: [],
  receipts: packet.receipts.map((r, index) => ({ index, caseId: r.caseId, ok: true, checks: [], payload: JSON.parse(r.payloadJson) })) };

describe("office demonstration presentation and state", () => {
  it("uses operational wording while preserving inspectable execution scope", () => {
    render(<OfficeGovernanceDemo />);
    expect(screen.getByText("Governance Telemetry")).toBeTruthy();
    expect(screen.getByTestId("button-run-demo").textContent).toBe("Run access checks");
    expect(screen.queryByText("Synthetic demonstration")).toBeNull();
    expect(screen.getByTestId("details-execution-scope").textContent).toContain("isolated synthetic server files");
    expect(document.title).toBe("Governance Telemetry | Guardian Posse");
  });
  beforeEach(() => {
    cleanup(); sessionStorage.clear(); vi.clearAllMocks();
    mocks.run.mockResolvedValue(packet); mocks.verify.mockResolvedValue(verification);
  });
  it("runs with no inputs, shows all three outcomes and raw signed receipts, and supports independent verification", async () => {
    render(<OfficeGovernanceDemo />);
    fireEvent.click(screen.getByTestId("button-run-demo"));
    await waitFor(() => expect(screen.getByTestId("status-verification").textContent).toContain("All 3 receipts verified"));
    expect(mocks.run).toHaveBeenCalledWith();
    for (const decision of ["allowed", "denied", "expired"])
      expect(screen.getByTestId(`card-receipt-${decision}`)).toBeTruthy();
    fireEvent.click(screen.getByTestId("button-raw-1"));
    expect(screen.getByTestId("text-raw-1").textContent).toContain("component-test-signature");
    fireEvent.click(screen.getByTestId("button-verify"));
    await waitFor(() => expect(mocks.verify).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId("text-offline-command").textContent).toContain(packet.keyFingerprint);
    expect(screen.getByTestId("link-offline-verifier").getAttribute("href")).toMatch(/office-demo-verifier\.mjs$/);
    expect(JSON.parse(sessionStorage.getItem(storageKey)!)).toEqual(packet);
    expect(screen.getAllByText(/historian export/i).length).toBeGreaterThan(0);
  });
  it("re-verifies retained results and labels them as previous, not fresh", async () => {
    sessionStorage.setItem(storageKey, JSON.stringify(packet));
    render(<OfficeGovernanceDemo />);
    await waitFor(() => expect(screen.getByTestId("status-retained").textContent).toMatch(/not a fresh run/i));
    expect(mocks.verify).toHaveBeenCalledWith(packet);
    expect(mocks.run).not.toHaveBeenCalled();
  });
  it("clears a previous success when the next run fails, then lets the operator retry", async () => {
    render(<OfficeGovernanceDemo />);
    fireEvent.click(screen.getByTestId("button-run-demo"));
    await screen.findByTestId("card-receipt-allowed");
    mocks.run.mockRejectedValueOnce({ status: 429 });
    fireEvent.click(screen.getByTestId("button-run-demo"));
    await screen.findByTestId("status-error");
    expect(screen.queryByTestId("card-receipt-allowed")).toBeNull();
    expect(sessionStorage.getItem(storageKey)).toBeNull();
    fireEvent.click(screen.getByTestId("button-retry"));
    await screen.findByTestId("card-receipt-allowed");
  });
  it("rejects corrupted retained state without rendering a broken receipt list", async () => {
    sessionStorage.setItem(storageKey, JSON.stringify({ receipts: "corrupt" }));
    mocks.verify.mockResolvedValueOnce({ ok: false });
    render(<OfficeGovernanceDemo />);
    await screen.findByTestId("status-error");
    expect(screen.queryByTestId("card-receipt-allowed")).toBeNull();
    expect(sessionStorage.getItem(storageKey)).toBeNull();
  });
  it("downloads the complete evidence and individual receipts", async () => {
    const requests: { action: string; body: FormData; attached: boolean; target: string }[] = [];
    const submit = vi.spyOn(HTMLFormElement.prototype, "submit").mockImplementation(function(this: HTMLFormElement) {
      requests.push({ action: this.action, body: new FormData(this), attached: document.body.contains(this), target: this.target });
    });
    try {
      render(<OfficeGovernanceDemo />);
      fireEvent.click(screen.getByTestId("button-run-demo"));
      await screen.findByTestId("card-receipt-allowed");
      fireEvent.click(screen.getByTestId("button-download-bundle"));
      fireEvent.click(screen.getByTestId("button-download-0"));
      expect(requests).toHaveLength(2);
      expect(requests.every(r => r.attached && r.target === "_blank")).toBe(true);
      expect(requests[0].action).toContain("/api-server/api/public/office-governance-demo/download");
      expect(JSON.parse(String(requests[0].body.get("bundleJson")))).toEqual(packet);
      expect(requests[1].body.get("receiptIndex")).toBe("0");
      expect(screen.getByRole("textbox", { name: "Complete evidence JSON", hidden: true })).toBeTruthy();
    } finally {
      submit.mockRestore();
      document.querySelectorAll('form[action$="/office-governance-demo/download"]').forEach(form => form.remove());
    }
  });
});

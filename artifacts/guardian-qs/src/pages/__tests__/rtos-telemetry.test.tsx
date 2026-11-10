// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import RtosTelemetry from "../rtos-telemetry";

const mocks = vi.hoisted(() => ({ run: vi.fn(), verify: vi.fn(), pending: false, feed: {} as Record<string, unknown> }));
vi.mock("@workspace/api-client-react", () => ({
  useRunRtosTelemetry: () => ({ mutateAsync: mocks.run, isPending: mocks.pending }),
}));
vi.mock("@/lib/rtos-telemetry-verifier", () => ({ verifyRtosTelemetry: (...a: unknown[]) => mocks.verify(...a) }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "/api-server" }));
vi.mock("@/hooks/use-landing-telemetry", () => ({
  useLandingTelemetry: () => mocks.feed,
  deriveLinkState: ({ hasData, isError }: { hasData: boolean; isError: boolean }) => (isError ? "offline" : hasData ? "current" : "connecting"),
}));

const KEY = "gp.rtos-telemetry.last-run.v1";
const ev = (n: number, c: string) => Array.from({ length: n }, (_, i) => ({ sequence: i + 1, recordedAt: `2026-11-08T00:00:0${i % 10}Z`, monotonicOffsetNs: String(i * 1000), eventType: `${c}.step${i + 1}`, outcome: "ok", message: `${c}-msg-${i + 1}`, details: {} }));
const payload = (caseId: string, decision: string, n: number, extra: Record<string, unknown> = {}) => ({
  schema: "gp.rtos-telemetry.receipt.v1", runId: "run-1", sequence: 1, caseId, decision, source: "api-host", mode: "hosted-posix", targetConnected: false,
  request: { requestId: "r", taskId: "bounded-digest", action: "execute", source: "api-host", policyDigest: "d" },
  measurement: { startedAt: "a", endedAt: "b", elapsedNs: caseId === "allowed" ? "4123456" : "12000", durationMs: 4.12, budgetMs: 1000, clock: "process.hrtime.bigint", jobExecuted: caseId === "allowed", boundary: "gate+worker+cleanup" },
  workerStarts: caseId === "allowed" ? 1 : 0, iterations: caseId === "allowed" ? 4096 : 0, outputSha256: caseId === "allowed" ? "f".repeat(64) : null, failure: null,
  executionLog: ev(n, caseId), ...extra,
});
const mk = (payloads: Record<string, unknown>[], schema = "gp.rtos-telemetry.run.v1") => ({
  schema, runId: "run-1", createdAt: "2026-11-08T00:00:00Z", source: "api-host", signingTrust: "ephemeral", executionScope: "hosted",
  publicKeySpkiBase64: "k", keyFingerprint: "sha256:" + "a".repeat(64),
  receipts: payloads.map(p => ({ payloadJson: JSON.stringify(p), signatureBase64: "sig-xyz", receiptHash: "b".repeat(64), predecessorHash: "0".repeat(64) })),
});
const packet = mk([payload("allowed", "completed", 7), payload("denied", "denied", 3), payload("expired", "expired", 4)]);
const okV = (r: typeof packet) => ({ ok: true, verifiedAt: "now", receipts: r.receipts.map(x => ({ ok: true, payload: JSON.parse(x.payloadJson) })) });

describe("RTOS telemetry", () => {
  beforeEach(() => {
    cleanup(); sessionStorage.clear(); vi.clearAllMocks(); mocks.pending = false;
    mocks.feed = { data: { generatedAt: "x", events: [], sources: [] }, isError: false, dataUpdatedAt: 1, refetch: vi.fn() };
    mocks.run.mockResolvedValue(packet); mocks.verify.mockImplementation(async (r: typeof packet) => okV(r));
  });

  it("does not execute on mount and runs + verifies fresh with 14 derived events", async () => {
    render(<RtosTelemetry />);
    expect(mocks.run).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("button-run"));
    await waitFor(() => expect(screen.getByTestId("status-chain").textContent).toBe("Governance chain active for this run"));
    expect(mocks.run).toHaveBeenCalledWith();
    expect(screen.getByTestId("text-log-count").textContent).toContain("14 signed events (7 + 3 + 4)");
    expect(screen.getByTestId("text-worker-1").textContent).toBe("0");
    expect(screen.getByTestId("text-output-2").textContent).toContain("none");
    expect(JSON.parse(sessionStorage.getItem(KEY)!).runId).toBe("run-1");
    fireEvent.click(screen.getByTestId("button-raw-0"));
    expect(screen.getByTestId("text-raw-0").textContent).toContain("sig-xyz");
    expect(screen.getByTestId("text-offline-command").textContent).toBe(`node rtos-telemetry-verifier.mjs rtos-evidence-run-1.json ${"a".repeat(64)}`);
    expect(document.body.textContent).not.toMatch(/\bdemo\b/i);
  });

  it("shows pending without green and failed verification without green", async () => {
    let resolve!: (v: unknown) => void;
    mocks.verify.mockImplementation(() => new Promise(r => { resolve = r; }));
    render(<RtosTelemetry />);
    fireEvent.click(screen.getByTestId("button-run"));
    await waitFor(() => expect(screen.getByTestId("status-chain").textContent).toBe("Chain verification pending"));
    resolve({ ok: false, error: "signature mismatch", verifiedAt: "now", receipts: [] });
    await waitFor(() => expect(screen.getByTestId("status-chain").textContent).toBe("Chain verification failed"));
    expect(screen.getByTestId("text-verify-error").textContent).toBe("signature mismatch");
    expect(screen.getByTestId("status-log-auth").textContent).toBe("Unverified");
  });

  it("handles rate limiting and clears prior results", async () => {
    render(<RtosTelemetry />);
    fireEvent.click(screen.getByTestId("button-run"));
    await waitFor(() => screen.getByTestId("status-chain"));
    mocks.run.mockRejectedValueOnce(Object.assign(new Error("x"), { status: 429 }));
    fireEvent.click(screen.getByTestId("button-run"));
    await waitFor(() => expect(screen.getByTestId("status-error").textContent).toContain("Rate limited"));
    expect(screen.queryByTestId("status-chain")).toBeNull();
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it("shows the pending skeleton while executing", () => {
    mocks.pending = true;
    render(<RtosTelemetry />);
    expect(screen.getByTestId("status-loading")).toBeTruthy();
    expect(screen.getByTestId("button-run").textContent).toContain("Executing");
  });

  it("restores a retained packet as retained, without executing", async () => {
    sessionStorage.setItem(KEY, JSON.stringify(packet));
    render(<RtosTelemetry />);
    await waitFor(() => expect(screen.getByTestId("status-chain").textContent).toBe("Retained chain verified"));
    expect(screen.getByTestId("status-retained")).toBeTruthy();
    expect(mocks.run).not.toHaveBeenCalled();
  });

  it("rejects wrong schema and nuclear packets", async () => {
    mocks.run.mockResolvedValueOnce({ ...packet, schema: "gp.office-demo.run.v1" });
    render(<RtosTelemetry />);
    fireEvent.click(screen.getByTestId("button-run"));
    await waitFor(() => expect(screen.getByTestId("status-error").textContent).toContain("Packet rejected"));
    expect(mocks.verify).not.toHaveBeenCalled();
    cleanup();
    sessionStorage.setItem(KEY, JSON.stringify(mk([payload("allowed", "completed", 1, { policy: { mode: "generated-nuclear-records" } })])));
    render(<RtosTelemetry />);
    await waitFor(() => expect(screen.getByTestId("status-error").textContent).toContain("nuclear"));
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it("marks missing or malformed fields unavailable or invalid", async () => {
    const p = payload("allowed", "completed", 2) as Record<string, unknown>;
    delete p.workerStarts; p.measurement = { ...(p.measurement as object), elapsedNs: 12.5 };
    mocks.run.mockResolvedValueOnce(mk([p]));
    render(<RtosTelemetry />);
    fireEvent.click(screen.getByTestId("button-run"));
    await waitFor(() => screen.getByTestId("text-worker-0"));
    expect(screen.getByTestId("text-worker-0").textContent).toBe("unavailable");
    expect(screen.getByTestId("text-elapsed-0").textContent).toBe("invalid");
  });

  it("downloads via a real form POST with the complete bundle", async () => {
    const submit = vi.spyOn(HTMLFormElement.prototype, "submit").mockImplementation(function (this: HTMLFormElement) {
      expect(this.action).toContain("/api-server/api/public/rtos-telemetry/download");
      expect(this.method).toBe("post");
      expect(JSON.parse((this.elements.namedItem("bundleJson") as HTMLInputElement).value)).toEqual(packet);
    });
    render(<RtosTelemetry />);
    fireEvent.click(screen.getByTestId("button-run"));
    await waitFor(() => screen.getByTestId("button-download"));
    fireEvent.click(screen.getByTestId("button-download"));
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it("target reports: empty, context-only and error states", () => {
    mocks.feed = { data: { generatedAt: "x", sources: [], events: [{ id: "c1", kind: "rtos", occurredAt: "t", label: "Pi task", policy: "p", decision: "recorded", receipt: "r", assurance: "Context only task receipt" }, { id: "g1", kind: "governance", occurredAt: "t", label: "g", policy: "p", decision: "d", receipt: "r", assurance: "a" }] }, isError: false, dataUpdatedAt: 1, refetch: vi.fn() };
    render(<RtosTelemetry />);
    expect(screen.getByTestId("status-target-empty").textContent).toContain("Awaiting target telemetry");
    expect(screen.getByTestId("row-target-c1").textContent).toContain("Context only");
    expect(screen.queryByTestId("row-target-g1")).toBeNull();
    cleanup();
    const refetch = vi.fn();
    mocks.feed = { data: undefined, isError: true, dataUpdatedAt: 0, refetch };
    render(<RtosTelemetry />);
    fireEvent.click(screen.getByTestId("button-target-retry"));
    expect(refetch).toHaveBeenCalled();
    expect(screen.queryByTestId("status-target-empty")).toBeNull();
  });

  it("classifies real backend RTOS events fail-closed", () => {
    const rt = (id: string, label: string, decision: string, receipt: string, assurance: string) => ({ id, kind: "rtos", occurredAt: "t", label, policy: "p", decision, receipt, assurance });
    mocks.feed = { data: { generatedAt: "x", sources: [], events: [
      rt("ctx", "RTOS task-context receipt recorded", "CONTEXT_RECORDED", "Keyed task-context receipt stored", "Recorded task context only; bounded execution, target timing and hardware enforcement are not verified"),
      rt("unk", "Something RTOS happened", "WITHIN_DECLARED_BUDGET \u00b7 1.000 ms", "Some receipt", "unknown"),
    ] }, isError: false, dataUpdatedAt: 1, refetch: vi.fn() };
    render(<RtosTelemetry />);
    expect(screen.getByTestId("status-target-empty").textContent).toContain("Awaiting target telemetry");
    expect(screen.getByTestId("row-target-ctx").textContent).toContain("Context only");
    expect(screen.getByTestId("row-target-unk").textContent).toContain("Unclassified RTOS metadata");
    expect(screen.getByTestId("text-unclassified-unk").textContent).toContain("No timing admission inferred");
    cleanup();
    mocks.feed = { data: { generatedAt: "x", sources: [], events: [
      rt("sig", "Signed target-native timing observed", "DEADLINE_MISSED \u00b7 12.345 ms", "Pinned-source Ed25519 measurement retained", "Signature and source admission verified."),
    ] }, isError: false, dataUpdatedAt: 1, refetch: vi.fn() };
    render(<RtosTelemetry />);
    expect(screen.queryByTestId("status-target-empty")).toBeNull();
    expect(screen.getByTestId("list-target-reports").textContent).toContain("Signed timing report");
    expect(screen.getByTestId("row-target-sig").getAttribute("data-class")).toBe("signed");
  });
});

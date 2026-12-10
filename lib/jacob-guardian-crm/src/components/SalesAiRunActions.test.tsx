import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { CrmSalesAiRun } from "@workspace/api-client-react";

const h = vi.hoisted(() => ({ handoff: vi.fn() }));
vi.mock("@workspace/api-client-react", () => ({ getCrmSalesAiHandoff: h.handoff }));
import { SalesAiHandoff, SalesAiRecovery } from "./SalesAiRunActions";

const NativeURL = URL;
const createUrl = vi.fn((_blob: Blob) => "blob:reviewed-handoff");
const revokeUrl = vi.fn();
const now = Date.now();
const run = (changes: Partial<CrmSalesAiRun> = {}): CrmSalesAiRun => ({
  id: 7, contactId: 1, dealId: null, status: "completed", sourceJson: '{"contact":{"id":1}}',
  requestJson: '{"messages":["approved exact input"]}', inputHash: "a".repeat(64),
  outputJson: '{"draftEmail":"Retained reviewed draft"}', outputHash: "b".repeat(64),
  model: "fixture-model", provider: "fixture-provider", createdAt: new Date(now - 240000).toISOString(),
  approvedAt: new Date(now - 180000).toISOString(), approvedBy: "operator@example.test",
  completedAt: new Date(now - 120000).toISOString(), reviewedAt: new Date(now - 60000).toISOString(),
  reviewedBy: "reviewer@example.test", checksumValid: true, error: null, ...changes,
});
const packet = (saved = run()) => ({
  payloadJson: JSON.stringify({ schema: "crm-sales-ai-handoff/v1", run: saved }),
  sha256: "c".repeat(64),
});
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("URL", class extends NativeURL {
    static createObjectURL = createUrl;
    static revokeObjectURL = revokeUrl;
  });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("reviewed Sales AI handoff", () => {
  it("downloads a single JSON packet containing both exact request and reviewed output", async () => {
    const saved = packet();
    h.handoff.mockResolvedValue(saved);
    render(<SalesAiHandoff run={run()} disabled={false} />);
    fireEvent.click(screen.getByTestId("button-ai-handoff"));
    fireEvent.click(screen.getByTestId("button-ai-handoff"));
    await flush();
    expect(h.handoff).toHaveBeenCalledTimes(1);
    expect(h.handoff).toHaveBeenCalledWith(7);
    expect(createUrl).toHaveBeenCalledTimes(1);
    const blob = createUrl.mock.calls[0][0] as unknown as Blob;
    const text = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsText(blob);
    });
    expect(JSON.parse(text)).toEqual(saved);
    expect(JSON.parse(JSON.parse(text).payloadJson).run.requestJson).toBe(run().requestJson);
    expect(JSON.parse(JSON.parse(text).payloadJson).run.outputJson).toBe(run().outputJson);
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("status-ai-handoff")).toHaveTextContent("No email was sent");
  });

  it.each([
    { reviewedAt: null }, { reviewedBy: null }, { checksumValid: false }, { status: "interrupted" as const },
  ])("blocks export without a verified completed human review: %j", async changes => {
    render(<SalesAiHandoff run={run(changes)} disabled={false} />);
    expect(screen.getByTestId("button-ai-handoff")).toBeDisabled();
    fireEvent.click(screen.getByTestId("button-ai-handoff"));
    await flush();
    expect(h.handoff).not.toHaveBeenCalled();
  });

  it("rejects a different returned draft instead of downloading a mismatched handoff", async () => {
    h.handoff.mockResolvedValue(packet(run({ outputJson: '{"changed":true}' })));
    render(<SalesAiHandoff run={run()} disabled={false} />);
    fireEvent.click(screen.getByTestId("button-ai-handoff"));
    await flush();
    expect(createUrl).not.toHaveBeenCalled();
    expect(screen.getByTestId("status-ai-handoff")).toHaveTextContent("no AI generation was requested");
  });

  it("does not download a response after the account/run component is unmounted", async () => {
    let finish!: (value: ReturnType<typeof packet>) => void;
    h.handoff.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const view = render(<SalesAiHandoff run={run()} disabled={false} />);
    fireEvent.click(screen.getByTestId("button-ai-handoff"));
    view.unmount();
    finish(packet());
    await flush();
    expect(createUrl).not.toHaveBeenCalled();
  });

  it("reports download errors without repeating an AI request", async () => {
    h.handoff.mockRejectedValueOnce(new Error("HTTP 401"));
    render(<SalesAiHandoff run={run()} disabled={false} />);
    fireEvent.click(screen.getByTestId("button-ai-handoff"));
    await flush();
    expect(createUrl).not.toHaveBeenCalled();
    expect(screen.getByTestId("status-ai-handoff")).toHaveTextContent("Handoff was not prepared");
  });
});

describe("interrupted Sales AI acknowledgement", () => {
  it("blocks corrupt or missing approval records even if their timestamp appears stale", () => {
    const close = vi.fn();
    const view = render(<SalesAiRecovery run={run({ status: "running", checksumValid: false })} now={now} busy={false} onResolve={close} />);
    expect(screen.getByTestId("button-ai-resolve")).toBeDisabled();
    view.rerender(<SalesAiRecovery run={run({ status: "running", approvedAt: null })} now={now} busy={false} onResolve={close} />);
    expect(screen.getByTestId("checkbox-ai-acknowledge-interruption")).toBeDisabled();
    expect(close).not.toHaveBeenCalled();
  });
});

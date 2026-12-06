import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({
  request: vi.fn(), signIn: vi.fn(),
  auth: { authSource: "platform", userId: "synthetic-owner", apiSessionIdentity: "synthetic-identity",
    apiSessionEpoch: 1, isSignedIn: true, apiSessionStatus: "ready", requestSignIn: vi.fn() },
}));
vi.mock("@/lib/authContext", () => ({ useAuth: () => state.auth }));
vi.mock("@/lib/spiderclaw-request", () => ({ spiderclawRequest: state.request }));
import { GovernedCloudAssistant } from "../GovernedCloudAssistant";
import { projectInferenceTrace } from "@/lib/inference-trace";

const trace = {
  schema: "gp.inference.execution.v1" as const, provider: "replit-openai" as const,
  runId: "00000000-0000-4000-8000-000000000001", attempt: 1, workflow: "cmmc",
  requestedModel: "gpt-5-mini", resolvedModel: "gpt-5-mini-2025-08-07",
  providerResponseId: "chatcmpl-synthetic", providerRequestId: "req-synthetic",
  startedAt: "2026-12-06T12:00:00.000Z", completedAt: "2026-12-06T12:00:00.100Z",
  durationMs: 100, providerInvoked: true, finishReason: "stop",
  inputBytes: 120, outputBytes: 30, inputHash: "a".repeat(64), outputHash: "b".repeat(64),
  inputTokens: 10, outputTokens: 20, totalTokens: 30, reasoningTokens: 5, cachedTokens: 0,
  parametersJson: '{"request":{"max_completion_tokens":8192,"store":false},"transport":{"maxRetries":0}}',
  contextHash: "c".repeat(64), approvedNonCui: true, errorCategory: null, httpStatus: 200,
};
const result = { answer: "Synthetic approved answer.", model: "gpt-5-mini-2025-08-07", trace,
  evidence: { id: 9, status: "RECORDED", governance: "LINKED" } };
const client = () => new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
function setup(props: React.ComponentProps<typeof GovernedCloudAssistant> = { workflow: "cmmc" }) {
  const qc = client();
  const wrap = (p: typeof props) => <QueryClientProvider client={qc}><GovernedCloudAssistant {...p} /></QueryClientProvider>;
  const view = render(wrap(props));
  return { ...view, rerenderAssistant: (p = props) => view.rerender(wrap(p)) };
}
beforeEach(() => {
  Object.assign(state.auth, { userId: "synthetic-owner", apiSessionIdentity: "synthetic-identity",
    apiSessionEpoch: 1, isSignedIn: true, apiSessionStatus: "ready" });
  state.request.mockReset().mockImplementation(async (_path, init) =>
    init?.method === "POST" ? result : { rows: [] });
});
afterEach(cleanup);
describe("governed cloud assistance", () => {
  it("requires a question and explicit approval, then displays model identity and execution details", async () => {
    setup();
    const send = screen.getByRole("button", { name: "Ask Jacob" });
    expect(send).toBeDisabled();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Explain synthetic evidence review." } });
    expect(send).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(send);
    await screen.findByText("Synthetic approved answer.");
    const call = state.request.mock.calls.find(([, init]) => init?.method === "POST");
    expect(call?.[0]).toBe("/cloud/consultation");
    expect(JSON.parse(call?.[1].body)).toEqual({
      workflow: "cmmc", question: "Explain synthetic evidence review.", approvedNonCui: true,
    });
    expect(screen.getByText(/Answered by gpt-5-mini-2025-08-07/)).toBeInTheDocument();
    expect(screen.getByText("req-synthetic")).toBeInTheDocument();
    expect(screen.getByText(/Inference execution details/)).toBeInTheDocument();
  });
  it("revokes approval on question edits and preserves a draft through same-account renewal", async () => {
    const view = setup();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Keep this draft" } });
    fireEvent.click(screen.getByRole("checkbox"));
    state.auth.apiSessionStatus = "loading"; view.rerenderAssistant();
    expect(screen.getByRole("textbox")).toHaveValue("Keep this draft");
    expect(screen.getByRole("checkbox")).toBeChecked();
    expect(screen.getByRole("button", { name: "Ask Jacob" })).toBeDisabled();
    state.auth.apiSessionStatus = "ready"; view.rerenderAssistant();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Changed draft" } });
    expect(screen.getByRole("checkbox")).not.toBeChecked();
  });
  it("verifies the retained receipt using the authenticated readback", async () => {
    state.request.mockImplementation(async (path, init) => path.includes("verifyId=")
      ? { bindingValid: true, governance: "AUTHENTICATED" }
      : init?.method === "POST" ? result : { rows: [] });
    setup();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Synthetic question" } });
    fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button", { name: "Ask Jacob" }));
    fireEvent.click(await screen.findByRole("button", { name: "Verify this receipt" }));
    expect(await screen.findByText("Receipt binding and matching keyed governance verified.")).toBeInTheDocument();
    expect(state.request).toHaveBeenCalledWith("/agent/inference-audit?verifyId=9",
      expect.objectContaining({ cache: "no-store" }));
  });
  it("requires fresh approval when calculator context changes", () => {
    const view = setup({ workflow: "calculator-engineering", calculator: "synthetic", context: '{"a":1}' });
    expect(screen.getByRole("textbox", { name: "Approved calculator context" })).toHaveValue('{"a":1}');
    fireEvent.click(screen.getByRole("checkbox"));
    view.rerenderAssistant({ workflow: "calculator-engineering", calculator: "synthetic", context: '{"a":2}' });
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Review with cloud AI" })).toBeDisabled();
  });
  it("sends only the operator-reviewed context and renews approval after redaction", async () => {
    setup({ workflow: "calculator-engineering", calculator: "synthetic", context: '{"site":"remove","value":1}' });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.change(screen.getByRole("textbox", { name: "Approved calculator context" }),
      { target: { value: '{"value":1}' } });
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button", { name: "Review with cloud AI" }));
    await screen.findByText("Synthetic approved answer.");
    const call = state.request.mock.calls.find(([, init]) => init?.method === "POST");
    expect(JSON.parse(call?.[1].body).context).toBe('{"value":1}');
    expect(call?.[1].body).not.toContain("remove");
  });
  it("aborts and discards the former account's pending answer", async () => {
    let finish!: (value: unknown) => void;
    state.request.mockImplementation((_path, init) => init?.method === "POST"
      ? new Promise(resolve => { finish = resolve; }) : Promise.resolve({ rows: [] }));
    const view = setup();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Synthetic question" } });
    fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button", { name: "Ask Jacob" }));
    await waitFor(() => expect(finish).toBeTypeOf("function"));
    const signal = state.request.mock.calls.find(([, init]) => init?.method === "POST")?.[1].signal;
    state.auth.userId = "another-synthetic-owner"; view.rerenderAssistant();
    expect(signal.aborted).toBe(true);
    await act(async () => { finish(result); });
    expect(screen.queryByText("Synthetic approved answer.")).not.toBeInTheDocument();
    expect(screen.getByRole("textbox")).toHaveValue("");
  });
  it("shows safe failures without a fabricated model answer", async () => {
    state.request.mockImplementation(async (_path, init) => {
      if (init?.method === "POST") throw Error("Synthetic model unavailable");
      return { rows: [] };
    });
    setup();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Synthetic question" } });
    fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button", { name: "Ask Jacob" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Synthetic model unavailable");
    expect(screen.queryByText("Synthetic approved answer.")).not.toBeInTheDocument();
  });
  it("offers login instead of invoking a model for a signed-out visitor", () => {
    state.auth.isSignedIn = false;
    setup();
    expect(screen.getByRole("button", { name: "Sign in to ask Jacob" })).toBeInTheDocument();
    expect(state.request).not.toHaveBeenCalled();
  });
  it("projects declared execution metadata and drops undeclared raw-content fields", () => {
    const projected = projectInferenceTrace({ ...trace, rawPrompt: "NEVER_DISPLAY", messages: ["private"] });
    expect(projected).toMatchObject({ providerRequestId: "req-synthetic", totalTokens: 30 });
    expect(projected).not.toHaveProperty("rawPrompt");
    expect(projected).not.toHaveProperty("messages");
    expect(projectInferenceTrace({ ...trace, totalTokens: -1 })).toBeUndefined();
  });
});

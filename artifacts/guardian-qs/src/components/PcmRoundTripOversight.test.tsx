import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PcmRoundTripOversight } from "./PcmRoundTripOversight";
vi.mock("@/lib/api", () => ({ getApiBase: () => "", apiHeaders: () => ({ "Content-Type": "application/json" }) }));
const digest = "a".repeat(64), id = "00000000-0000-4000-8000-000000000001";
function view(state = "REQUESTED") {
  return { job: { id, actor: "operator@example.invalid", target: "sandbox-in-process-nc2",
    operation: "nucleus.nc2.host-roundtrip", parameters: { profile: "nc2-lz77-v2-binary" },
    identity: { sourceDigest: digest, codecDigest: digest, toolchainDigest: digest },
    inputDigest: digest, inputBytes: 42, policyVersion: "gp.pcm.host-roundtrip.policy.v1",
    expiresAt: Date.now() + 200_000, limits: { inputBytes: 4096, dispatches: 1 } },
    digest, state, localIntegrity: true, productionReady: false,
    timeline: [{ sequence: 1, state, evidenceReference: digest }],
    blockers: ["NATIVE_RTOS_ADMISSION_NOT_CONNECTED", "GENERATED_CODEBOOK_CRTA_NOT_EVALUATED"] };
}
const response = (value: unknown, ok = true) => ({ ok, json: async () => value });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe("PCM host oversight (mocked API, not live approval acceptance)", () => {
  it("keeps request, exact human approval, execution and publication separate", async () => {
    let state = "REQUESTED";
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, options: any) => {
      calls.push(`${options?.method ?? "GET"} ${url}`);
      if (url.endsWith("/approve")) return response({ ok: true, approvalReference: "operator-approval:fixture" });
      if (url.endsWith("/authorize")) state = "APPROVED";
      if (url.endsWith("/run")) state = "VERIFIED";
      if (url.endsWith("/publish-evidence")) return response({ canonicalReceiptId: 42, reference: "fixture-evidence" });
      return response(view(state));
    }));
    render(<PcmRoundTripOversight review={null} chainIntact onChanged={() => {}} />);
    expect(calls).toHaveLength(0);
    fireEvent.click(screen.getByText("Create public-fixture request"));
    await screen.findByText("State: REQUESTED · Local integrity intact");
    expect((screen.getByText("Approve exact host job") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByText("Approve exact host job"));
    await screen.findByText(/Canonical approval bound/);
    expect(calls.some(call => call.endsWith("/run"))).toBe(false);
    fireEvent.click(screen.getByText("Run approved host check"));
    await screen.findByText("State: VERIFIED · Local integrity intact");
    expect((screen.getByText("Run approved host check") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByText("Record verified digest"));
    await screen.findByText(/Canonical evidence receipt #42/);
    expect(calls.filter(call => call.endsWith("/run"))).toHaveLength(1);
    expect(calls.some(call => /restart|isabelle|device|install/.test(call))).toBe(false);
  });
  it("fails closed on selected-canonical-job digest substitution", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response({ ...view(), digest: "b".repeat(64) })));
    render(<PcmRoundTripOversight review={{ id, digest }} chainIntact onChanged={() => {}} />);
    expect((await screen.findByRole("alert")).textContent).toContain("Job identity does not match");
    expect(screen.queryByText("Run approved host check")).toBeNull();
  });
  it("does not enable approval when the canonical chain is unknown", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => response(view())));
    render(<PcmRoundTripOversight review={{ id, digest }} chainIntact={false} onChanged={() => {}} />);
    await screen.findByText("State: REQUESTED · Local integrity intact");
    fireEvent.click(screen.getByRole("checkbox"));
    expect((screen.getByText("Approve exact host job") as HTMLButtonElement).disabled).toBe(true);
  });
  it("marks a lost execution response UNKNOWN and never automatically retries", async () => {
    const fetch = vi.fn(async (url: string) => {
      if (url.endsWith("/run")) throw Error("lost response");
      return response(view("APPROVED"));
    });
    vi.stubGlobal("fetch", fetch);
    render(<PcmRoundTripOversight review={{ id, digest }} chainIntact onChanged={() => {}} />);
    await screen.findByText("State: APPROVED · Local integrity intact");
    fireEvent.click(screen.getByText("Run approved host check"));
    await screen.findByRole("alert");
    expect((screen.getByText("Run approved host check") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/Outcome uncertain/)).toBeTruthy();
    expect(fetch.mock.calls.filter(([url]) => url.endsWith("/run"))).toHaveLength(1);
  });
  it("ignores a delayed response for a previously selected job", async () => {
    let finish: (value: unknown) => void = () => {};
    vi.stubGlobal("fetch", vi.fn(() => new Promise(resolve => { finish = resolve; })));
    const ui = render(<PcmRoundTripOversight review={{ id, digest }} chainIntact onChanged={() => {}} />);
    ui.rerender(<PcmRoundTripOversight review={null} chainIntact onChanged={() => {}} />);
    await act(async () => finish(response(view())));
    expect(screen.queryByText("State: REQUESTED · Local integrity intact")).toBeNull();
  });
  it("wraps long qualification blockers rather than clipping mobile content", async () => {
    const blocker = "INDEPENDENT_RECEIPT_AUTHENTICATION_UNAVAILABLE";
    vi.stubGlobal("fetch", vi.fn(async () => response({ ...view(), blockers: [blocker] })));
    render(<PcmRoundTripOversight review={{ id, digest }} chainIntact onChanged={() => {}} />);
    const label = await screen.findByText(blocker);
    expect(label.closest("ul")?.classList.contains("break-words")).toBe(true);
  });
});

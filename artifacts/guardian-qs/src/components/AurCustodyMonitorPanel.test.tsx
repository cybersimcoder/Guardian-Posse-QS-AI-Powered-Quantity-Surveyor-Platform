import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AurCustodyMonitorPanel } from "./AurCustodyMonitorPanel";
vi.mock("@/lib/authContext", () => ({ useAuth: () => ({ userId: "fixture", userEmail: "fixture@example.invalid", authSource: "platform", apiSessionStatus: "ready" }) }));
vi.mock("@/lib/api", () => ({ apiHeaders: () => ({ Authorization: "Bearer fixture" }), getApiBase: () => "" }));
const state = { enabled: false, baselineConfigured: false, freshness: "not-observed", lastRun: null,
  alerts: [], alertsTruncated: false, limitation: "Not proof of external delivery or independent custody." };
function mount() { return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AurCustodyMonitorPanel /></QueryClientProvider>); }
function fetcher(nextState: unknown = state) {
  return vi.fn().mockImplementation((url: string, options: RequestInit) => {
    const data = url.endsWith("/custody") && options.method === "GET" ? { snapshots: [], truncated: false } :
      url.endsWith("/custody") ? { baseline: { schema: "gp.aur.monitor-baseline.v1" } } :
      url.endsWith("/monitor/run") ? { ...state, state: "unavailable" } : nextState;
    return Promise.resolve({ ok: true, json: async () => data, text: async () => JSON.stringify(data) });
  });
}
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe("receipt custody and monitor controls", () => {
  it("shows disabled scheduling and missing trust rather than an automatic pass", async () => {
    vi.stubGlobal("fetch", fetcher()); mount();
    expect(await screen.findByText("disabled")).toBeTruthy();
    expect(screen.getByText("missing or invalid")).toBeTruthy();
    expect(screen.getByText(/No retained alerts observed/)).toBeTruthy();
  });
  it("retains only after an explicit action and does not automatically adopt a baseline", async () => {
    const request = fetcher(); vi.stubGlobal("fetch", request); mount(); await screen.findByText("disabled");
    expect(request.mock.calls.some(call => call[1].method === "POST")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Retain private snapshot" }));
    expect(await screen.findByText(/Snapshot retained and read back/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Download protected-baseline manifest" })).toBeTruthy();
    expect(request.mock.calls.filter(call => call[1].method === "POST").length).toBe(1);
  });
  it("records a note without treating acknowledgement as fault resolution", async () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const request = fetcher({ ...state, alerts: [{ id, code: "receipt-tail-removed", severity: "critical",
      firstSeen: "2026-11-12", lastSeen: "2026-11-12", occurrences: 3, active: true, acknowledgedAt: null,
      acknowledgedBy: null, acknowledgementNote: null }] });
    vi.stubGlobal("fetch", request); mount();
    await screen.findByText("receipt-tail-removed");
    const button = screen.getByRole("button", { name: "Record acknowledgement" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Acknowledgement note"), { target: { value: "Investigating retained evidence." } });
    fireEvent.click(button);
    await waitFor(() => expect(request.mock.calls.some(call => String(call[0]).endsWith(`/alerts/${id}/acknowledge`) &&
      JSON.parse(call[1].body as string).note === "Investigating retained evidence.")).toBe(true));
  });
});

import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import SovereignHubPage from "../SovereignHubPage";

vi.mock("@/lib/authContext", () => ({ useAuth: () => ({ authSource: "platform" }) }));
vi.mock("@/lib/hub-auth-mode", () => ({ hubAuth: { local: true } }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "/api-server", getStoredToken: () => localStorage.getItem("platform_token") }));
vi.mock("@/components/sovereign-hub/GovernedEvidenceSection", () => ({ GovernedEvidenceSection: () => null }));

const initial = {
  generatedAt: new Date().toISOString(), agents: [], agentChecks: [],
  agentEvidenceRuntime: { nativeMacHub: true, storageAvailable: true, scope: "local-read-only-diagnostic", detail: "" },
};
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}><SovereignHubPage /></QueryClientProvider>);
}

describe("Sovereign Hub evidence controls", () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("platform_token", "test-only-native-token");
  });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
  it("shows authentication failure instead of a false zero-evidence result", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 401 })));
    mount();
    await waitFor(() => expect(screen.getAllByRole("alert").some(alert => alert.textContent?.includes("Authentication failed"))).toBe(true));
    expect(screen.getByText("Unavailable")).toBeTruthy();
    expect(screen.queryByText("0 / 12 evidenced")).toBeNull();
  });
  it("requires explicit collection and displays blocked reasons without crediting them", async () => {
    let current: any = initial;
    const fetcher = vi.fn(async (_url: string, options: RequestInit) => {
      if (options.method === "POST") {
        current = {
          ...initial,
          agents: [{ agentId: "GPGV-08", eventId: 1, eventType: "hivemind_bounded_check", receipt: "test-only-receipt" }],
          agentChecks: [
            { agentId: "GPGV-08", status: "passed", detail: "Bounded watchdog liveness check", scope: "local-read-only-diagnostic" },
            { agentId: "GPGV-07", status: "blocked", detail: "No memory-integrity monitor receipt adapter is configured.", scope: "local-read-only-diagnostic" },
          ],
        };
      }
      return new Response(JSON.stringify(current));
    });
    vi.stubGlobal("fetch", fetcher);
    mount();
    await screen.findByText("0 / 12 evidenced");
    await waitFor(() => expect((screen.getByRole("button", { name: "Collect Hub Evidence" }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole("button", { name: "Collect Hub Evidence" }));
    expect(fetcher.mock.calls.some(([, options]) => options.method === "POST")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Confirm read-only collection" }));
    await screen.findByText("1 / 12 evidenced");
    expect(screen.getByText("BLOCKED")).toBeTruthy();
    expect(screen.getByText("No memory-integrity monitor receipt adapter is configured.")).toBeTruthy();
    expect(fetcher.mock.calls.find(([, options]) => options.method === "POST")?.[1])
      .toMatchObject({ body: '{"confirmed":true}', credentials: "omit" });
  });
  it("cannot run native collection against the hosted API", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      ...initial, agentEvidenceRuntime: { ...initial.agentEvidenceRuntime, nativeMacHub: false },
    }))));
    mount();
    await screen.findByText(/this API is not the Apple Silicon Mac Hub/);
    expect((screen.getByRole("button", { name: "Collect Hub Evidence" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

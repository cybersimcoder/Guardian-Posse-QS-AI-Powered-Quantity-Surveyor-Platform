import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { EvidenceCollectionCard } from "./EvidenceCollectionCard";

vi.mock("@/lib/api", () => ({
  getApiBase: () => "/proxy", apiHeaders: () => ({ Authorization: "Bearer fixture-only" }),
}));
vi.mock("@/lib/projectGovernanceApi", () => ({ sessionScope: () => "fixture-actor" }));
beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const json = (data: unknown, status = 200) => ({ ok: status < 400, status, json: async () => data }) as Response;
function setup(failCollection = false, failInventory = false, noProject = false) {
  const fetcher = vi.fn(async (input: string, options?: RequestInit) => {
    if (input.endsWith("/api/projects")) return json({ projects: noProject ? [] : [{ id: 7, name: "Pilot" }] });
    if (input.includes("/collect-host")) return failCollection
      ? json({ error: "collector_persistence_failed" }, 502)
      : json({ runId: "host-fixture", artifacts: [{ id: "one" }, { id: "two" }] }, 201);
    if (input.includes("/evidence/artifacts")) return failInventory && input.includes("projectId=7")
      ? json({}, 503) : json({ artifacts: [], summary: { total: 0, accepted: 0, suggested: 0, stale: 0 } });
    return json({ projectId: 7, configured: false, projectBound: true });
  });
  vi.stubGlobal("fetch", fetcher);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><EvidenceCollectionCard /></QueryClientProvider>);
  return fetcher;
}
async function selectProject() {
  const option = await screen.findByRole("option", { name: "Pilot" });
  fireEvent.change(option.parentElement!, { target: { value: "7" } });
}
describe("Evidence collection and documentation actions", () => {
  it("distinguishes a genuinely empty project selector from missing evidence", async () => {
    setup(false, false, true);
    await screen.findByText(/No accessible projects were returned/);
    expect((screen.getByRole("button", { name: "Collect API-host evidence" }) as HTMLButtonElement).disabled).toBe(true);
  });
  it("requires project selection and collects only on explicit action with authenticated scope", async () => {
    const fetcher = setup();
    expect((screen.getByRole("button", { name: "Collect API-host evidence" }) as HTMLButtonElement).disabled).toBe(true);
    await selectProject();
    expect(fetcher.mock.calls.some(([url]) => url.includes("/collect-host"))).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Collect API-host evidence" }));
    await screen.findByText(/2 API-host observations retained for project 7/);
    expect(fetcher).toHaveBeenCalledWith("/proxy/api/cmmc-hub/evidence/collect-host", expect.objectContaining({
      method: "POST", credentials: "include", body: JSON.stringify({ projectId: 7 }),
      headers: { Authorization: "Bearer fixture-only", "Content-Type": "application/json" },
    }));
  });
  it("does not report retained evidence when collection persistence fails", async () => {
    setup(true); await selectProject();
    fireEvent.click(screen.getByRole("button", { name: "Collect API-host evidence" }));
    await screen.findByText("collector_persistence_failed");
    expect(screen.queryByText(/2 API-host observations retained/)).toBeNull();
  });
  it("does not generate documentation from unavailable inventory", async () => {
    setup(false, true); await selectProject();
    fireEvent.click(screen.getByRole("button", { name: "Generate evidence inventory draft" }));
    await screen.findByText(/Evidence source unavailable \(503\); no document was generated/);
  });
});

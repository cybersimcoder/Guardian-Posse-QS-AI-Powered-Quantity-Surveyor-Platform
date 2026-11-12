import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

let scope = "user-a";
vi.mock("@/lib/api", () => ({ getApiBase: () => "", apiHeaders: () => ({ Authorization: "Bearer fixture" }) }));
vi.mock("@/lib/projectGovernanceApi", () => ({ sessionScope: () => scope }));

import { PilotSetupPanel } from "./PilotSetupPanel";
import { CybersecuritySourcesPanel } from "./CybersecuritySourcesPanel";

function wrap(ui: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

beforeEach(() => { scope = "user-a"; });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("PilotSetupPanel", () => {
  const base = { projects: [{ id: 7, name: "Hangar 4" }], pilots: [], projectId: 7, onProjectChange: vi.fn(), onSelectExisting: vi.fn() };

  it("requires explicit name and boundary, posts once and selects the created pilot", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(201, { pilot: { id: 3, projectId: 7, systemName: "CUI enclave", systemBoundary: "VLAN 20", active: true }, certification: false }));
    vi.stubGlobal("fetch", fetchMock);
    const onCreated = vi.fn();
    wrap(<PilotSetupPanel {...base} onCreated={onCreated} onRecheck={vi.fn()} />);
    const btn = screen.getByTestId("button-create-pilot");
    expect(btn.hasAttribute("disabled")).toBe(true);
    fireEvent.change(screen.getByTestId("input-system-name"), { target: { value: "CUI enclave" } });
    expect(btn.hasAttribute("disabled")).toBe(true);
    fireEvent.change(screen.getByTestId("input-system-boundary"), { target: { value: "VLAN 20" } });
    fireEvent.click(btn);
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(expect.objectContaining({ id: 3, projectId: 7 })));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/compliance-foundation/pilots");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ projectId: 7, systemName: "CUI enclave", systemBoundary: "VLAN 20" });
  });

  it("keeps input on failure, rechecks, and blocks a duplicate once the pilot appears", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(500, { error: "boom" })));
    const onRecheck = vi.fn(); const onCreated = vi.fn();
    const { rerender } = wrap(<PilotSetupPanel {...base} onCreated={onCreated} onRecheck={onRecheck} />);
    fireEvent.change(screen.getByTestId("input-system-name"), { target: { value: "CUI enclave" } });
    fireEvent.change(screen.getByTestId("input-system-boundary"), { target: { value: "VLAN 20" } });
    fireEvent.click(screen.getByTestId("button-create-pilot"));
    await screen.findByTestId("pilot-create-error");
    expect(onRecheck).toHaveBeenCalledTimes(1);
    expect(onCreated).not.toHaveBeenCalled();
    expect((screen.getByTestId("input-system-name") as HTMLInputElement).value).toBe("CUI enclave");
    rerender(<QueryClientProvider client={new QueryClient()}><PilotSetupPanel {...base} pilots={[{ id: 9, projectId: 7, systemName: "CUI enclave" }]} onCreated={onCreated} onRecheck={onRecheck} /></QueryClientProvider>);
    expect(screen.getByTestId("pilot-duplicate")).toBeTruthy();
    expect(screen.getByTestId("button-create-pilot").hasAttribute("disabled")).toBe(true);
  });

  it("selects the existing pilot on 409 conflict without retrying", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(409, { error: "conflict", pilot: { id: 9, projectId: 7, systemName: "CUI enclave", systemBoundary: "old", active: true } }));
    vi.stubGlobal("fetch", fetchMock);
    const onSelectExisting = vi.fn();
    wrap(<PilotSetupPanel {...base} onSelectExisting={onSelectExisting} onCreated={vi.fn()} onRecheck={vi.fn()} />);
    fireEvent.change(screen.getByTestId("input-system-name"), { target: { value: "CUI enclave" } });
    fireEvent.change(screen.getByTestId("input-system-boundary"), { target: { value: "new" } });
    fireEvent.click(screen.getByTestId("button-create-pilot"));
    await waitFor(() => expect(onSelectExisting).toHaveBeenCalledWith(7, 9));
    expect(screen.getByTestId("pilot-existing-scope").textContent).toMatch(/existing system scope/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("links to the QS project creation path when no projects exist", () => {
    wrap(<PilotSetupPanel {...base} projects={[]} projectId={null} onCreated={vi.fn()} onRecheck={vi.fn()} />);
    expect(screen.getByTestId("link-create-project").getAttribute("href")).toBe("/projects");
  });
});

const inventory = (over: Record<string, unknown> = {}) => ({
  projects: [{ id: 7, title: "Hangar 4" }],
  pilots: [{ id: 3, projectId: 7, systemName: "CUI enclave", systemBoundary: "VLAN 20", active: true }],
  selection: { projectId: null, pilotId: null }, artifacts: null, poams: null, collectedControls: null,
  baselineControls: 110, sourceErrors: [], truncated: false, limitations: [], ...over,
});

describe("CybersecuritySourcesPanel", () => {
  it("follows the dashboard project without a second selector and discards prior-project records", async () => {
    const fetchMock = vi.fn(async (url: string) => json(200, inventory({
      selection: { projectId: url.includes("projectId=8") ? 8 : 7, pilotId: null },
      artifacts: [{ id: url.includes("projectId=8") ? "other" : "first", projectId: url.includes("projectId=8") ? 8 : 7,
        filename: url.includes("projectId=8") ? "second-project.log" : "first-project.log",
        sourceType: "collector", sha256: "a".repeat(64), createdAt: "2026-01-03T00:00:00Z",
        links: [{ controlId: "AC.L1-3.1.1", state: "suggested" }] }],
      poams: [], collectedControls: 1,
    })));
    vi.stubGlobal("fetch", fetchMock);
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const view = (projectId: number) => <QueryClientProvider client={qc}><CybersecuritySourcesPanel selection={{ projectId, pilotId: null }} /></QueryClientProvider>;
    const { rerender } = render(view(7));
    await screen.findByText("first-project.log");
    expect(screen.queryByTestId("select-source-project")).toBeNull();
    expect(screen.getByTestId("text-collection-coverage").textContent).toContain("1 / 110");
    expect(screen.getByTestId("text-collection-coverage").textContent).toContain("1 retained artifacts");
    rerender(view(8));
    expect(screen.queryByText("first-project.log")).toBeNull();
    await screen.findByText("second-project.log");
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining("projectId=8"), expect.anything());
  });

  it("requires an explicit project, then shows scoped artifacts, POAMs and collection coverage", async () => {
    const fetchMock = vi.fn(async (url: string) => url.includes("projectId=7")
      ? json(200, inventory({ selection: { projectId: 7, pilotId: null }, collectedControls: 2,
          artifacts: [{ id: "a1", projectId: 7, filename: "ssp.pdf", sourceType: "upload", sha256: "abcdef0123456789", createdAt: "2026-01-02T00:00:00Z", links: [{ controlId: "3.1.1", state: "linked" }] }],
          poams: [{ id: 5, projectId: 7, pilotId: 3, controlId: "3.5.3", status: "open", issue: "MFA gap", owner: "ops", dueDate: null }] }))
      : json(200, inventory()));
    vi.stubGlobal("fetch", fetchMock);
    wrap(<CybersecuritySourcesPanel />);
    await screen.findByTestId("select-source-project"); await waitFor(() => expect(screen.getAllByRole("option").length).toBeGreaterThan(2));
    fireEvent.change(screen.getByTestId("select-source-project"), { target: { value: "7" } });
    await screen.findByTestId("row-artifact-a1");
    expect(screen.getByTestId("row-poam-5").textContent).toMatch(/MFA gap/);
    expect(screen.getByTestId("text-collection-coverage").textContent).toMatch(/2 \/ 110/);
    expect(screen.getByTestId("text-collection-coverage").textContent).toMatch(/not assessment/);
  });

  it("distinguishes partial/unavailable inventory from empty", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.includes("projectId=7")
      ? json(200, inventory({ selection: { projectId: 7, pilotId: null }, artifacts: [], poams: null, sourceErrors: ["poam store unavailable"], truncated: true }))
      : json(200, inventory())));
    wrap(<CybersecuritySourcesPanel />);
    await screen.findByTestId("select-source-project"); await waitFor(() => expect(screen.getAllByRole("option").length).toBeGreaterThan(2));
    fireEvent.change(screen.getByTestId("select-source-project"), { target: { value: "7" } });
    await screen.findByTestId("sources-partial");
    expect(screen.getByTestId("artifacts-empty")).toBeTruthy();
    expect(screen.getByTestId("poams-unavailable")).toBeTruthy();
    expect(screen.getByTestId("sources-partial").textContent).toMatch(/truncated/);
  });

  it("shows unauthorized as an error, not as an empty inventory", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(403, { error: "forbidden" })));
    wrap(<CybersecuritySourcesPanel />);
    expect((await screen.findByTestId("sources-error")).textContent).toMatch(/not authorized/);
    expect(screen.queryByTestId("sources-no-projects")).toBeNull();
  });

  it("shows 404-specific scope copy", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json(404, { error: "not found" })));
    wrap(<CybersecuritySourcesPanel />);
    expect((await screen.findByTestId("sources-error")).textContent).toMatch(/unavailable or no longer exists/);
  });

  it("refresh re-reads the inventory and new artifacts become visible", async () => {
    let artifacts: unknown[] = [];
    const fetchMock = vi.fn(async (url: string) => url.includes("projectId=7")
      ? json(200, inventory({ selection: { projectId: 7, pilotId: null }, artifacts, poams: [] }))
      : json(200, inventory()));
    vi.stubGlobal("fetch", fetchMock);
    const { rerender } = wrap(<CybersecuritySourcesPanel refreshSignal={0} />);
    await screen.findByTestId("select-source-project"); await waitFor(() => expect(screen.getAllByRole("option").length).toBeGreaterThan(2));
    fireEvent.change(screen.getByTestId("select-source-project"), { target: { value: "7" } });
    await screen.findByTestId("artifacts-empty");
    artifacts = [{ id: "n1", projectId: 7, filename: "new.log", sourceType: "capture", sha256: "ff", createdAt: "2026-01-03T00:00:00Z", links: [] }];
    fireEvent.click(screen.getByTestId("button-refresh-sources"));
    await screen.findByTestId("row-artifact-n1");
    void rerender;
  });

  it("clears selection when the signed-in identity changes and hides when signed out", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.includes("projectId=7")
      ? json(200, inventory({ selection: { projectId: 7, pilotId: null }, artifacts: [], poams: [] }))
      : json(200, inventory())));
    wrap(<CybersecuritySourcesPanel />);
    await screen.findByTestId("select-source-project"); await waitFor(() => expect(screen.getAllByRole("option").length).toBeGreaterThan(2));
    fireEvent.change(screen.getByTestId("select-source-project"), { target: { value: "7" } });
    await screen.findByTestId("artifacts-empty");
    scope = "user-b";
    act(() => { window.dispatchEvent(new CustomEvent("gp-auth-changed")); });
    await screen.findByTestId("select-source-project"); await waitFor(() => expect(screen.getAllByRole("option").length).toBeGreaterThan(2));
    expect((screen.getByTestId("select-source-project") as HTMLSelectElement).value).toBe("");
    scope = "anonymous";
    act(() => { window.dispatchEvent(new CustomEvent("gp-auth-changed")); });
    expect(screen.getByTestId("sources-signed-out")).toBeTruthy();
  });
});

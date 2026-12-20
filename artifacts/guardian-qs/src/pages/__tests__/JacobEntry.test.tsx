// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";

const authState: any = {};
const modal = vi.hoisted(() => ({ props: null as any }));
vi.mock("@/lib/authContext", () => ({ useAuth: () => authState }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "", apiHeaders: () => ({ "Content-Type": "application/json" }) }));
vi.mock("@/components/SiteMeta", () => ({ default: () => null }));
vi.mock("@/components/JacobDesktopFlow", () => ({ JacobDesktopFlow: () => null }));
vi.mock("@/components/JillSpiderclawChannel", () => ({ default: () => <div data-testid="jill-network-channel">Jill networking</div> }));
vi.mock("@/components/GpCloudAgentPanel", () => ({
  GpCloudAgentPanel: () => <div data-testid="gp-cloud-panel">GP cloud agent</div>,
  default: () => <div data-testid="gp-cloud-panel">GP cloud agent</div>,
}));
vi.mock("@/components/NewProjectModal", () => ({ NewProjectModal: (props: any) => {
  modal.props = props;
  return props.open ? <div data-testid="new-project-dialog">New project</div> : null;
} }));
vi.mock("@workspace/api-client-react", () => ({
  getGetJacobReleaseQueryKey: () => ["/api/jacob-release"],
  useGetJacobRelease: () => ({
    isLoading: false, isError: false,
    data: { schema: "s", releaseId: "jacob-2025.1", protocolVersion: 1, qualification: "candidate", entryPath: "/jacob", compatibilityStatus: "unknown", components: [] },
  }),
}));

import JacobEntry, { JillEntry } from "../JacobEntry";

function json(body: unknown, status = 200) {
  return Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
}
function setAuth(userId: string, epoch = 1) {
  Object.assign(authState, { isLoaded: true, isSignedIn: true, apiSessionStatus: "ready", userId, authSource: "clerk", apiSessionEpoch: epoch, userEmail: `${userId}@x.test`, requestSignIn: vi.fn() });
}
function mount(path = "/jacob") {
  const loc = memoryLocation({ path, record: true });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const ui = () => <QueryClientProvider client={qc}><Router hook={loc.hook} searchHook={loc.searchHook}><JacobEntry /></Router></QueryClientProvider>;
  const r = render(ui());
  return { loc, qc, rerender: () => r.rerender(ui()), unmount: r.unmount };
}

beforeEach(() => { for (const k of Object.keys(authState)) delete authState[k]; });
afterEach(() => { cleanup(); window.localStorage.removeItem("gp.agent-appearance"); vi.unstubAllGlobals(); });

describe("Jacob entry", () => {
  it("shows specialized networking guidance only in Jill's appearance without changing project routes", async () => {
    setAuth("u1"); vi.stubGlobal("fetch", vi.fn(() => json([])));
    window.localStorage.setItem("gp.agent-appearance", "jill");
    mount();
    expect(screen.getByTestId("jill-network-channel")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("networking and security");
    expect(screen.getByTestId("link-cmmc-boundary").getAttribute("href")).toBe("/cmmc-desktop-boundary");
  });
  it("shows GP cloud companion and panel in GP's appearance without changing project routes", () => {
    setAuth("u1"); vi.stubGlobal("fetch", vi.fn(() => json([])));
    window.localStorage.setItem("gp.agent-appearance", "gp");
    mount();
    expect(screen.getByAltText(/GP, the Guardian Posse cloud companion/)).toBeTruthy();
    expect(screen.getByTestId("gp-cloud-panel")).toBeTruthy();
    expect(screen.queryByTestId("jill-network-channel")).toBeNull();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("cloud compression, GP_RTOS & Overwatch");
    expect(screen.getByTestId("link-cmmc-boundary").getAttribute("href")).toBe("/cmmc-desktop-boundary");
  });
  it("keeps Jacob's original workspace without Jill-only networking controls", () => {
    setAuth("u1"); vi.stubGlobal("fetch", vi.fn(() => json([])));
    mount();
    expect(screen.queryByTestId("jill-network-channel")).toBeNull();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Jacob. Your engineering workspace.");
    expect(screen.getByRole("link", { name: /Connect desktop/ }).getAttribute("href")).toBe("/desktop-connect");
  });
  it("hides cached project data and actions when a later access lookup fails", async () => {
    setAuth("u1");
    let denied = false;
    vi.stubGlobal("fetch", vi.fn((url: string) => url === "/api/projects"
      ? denied ? json({ error: "auth_required" }, 401) : json([{ id: 7, name: "Private project" }])
      : json({ status: [], claims: [] })));
    const { qc } = mount("/jacob?project=7");
    expect(await screen.findByTestId("text-selected-project")).toBeTruthy();
    denied = true;
    await act(async () => { await qc.invalidateQueries({ queryKey: ["jacob", "projects"] }); });
    expect(await screen.findByTestId("status-projects-error")).toBeTruthy();
    expect(screen.queryByText("Private project")).toBeNull();
    expect(screen.queryByTestId("link-action-ask")).toBeNull();
    expect(screen.queryByTestId("panel-stats")).toBeNull();
    expect(screen.queryByTestId("panel-fabric-status")).toBeNull();
  });

  it("reports a malformed project response instead of inventing an empty account", async () => {
    setAuth("u1");
    vi.stubGlobal("fetch", vi.fn(() => json({ projects: [{ id: 7 }] })));
    mount();
    expect((await screen.findByTestId("status-projects-error")).textContent).toMatch(/unexpected server response/);
    expect(screen.queryByTestId("status-projects-empty")).toBeNull();
  });

  it("closes the create dialog on account changes and ignores late creation callbacks", async () => {
    setAuth("u1");
    vi.stubGlobal("fetch", vi.fn(() => json([])));
    const { rerender, loc } = mount();
    fireEvent.click(await screen.findByTestId("button-jacob-new-project"));
    expect(screen.getByTestId("new-project-dialog")).toBeTruthy();
    const old = modal.props;
    expect(old.navigateOnCreated).toBe(false);
    expect(old.loadLegacyKnowledgeBank).toBe(false);
    setAuth("u2", 2);
    rerender();
    expect(screen.queryByTestId("new-project-dialog")).toBeNull();
    await act(async () => { old.onCreated({ id: 99, name: "Former account" }); });
    expect(loc.history?.at(-1)).toBe("/jacob");
    fireEvent.click(screen.getByTestId("button-jacob-new-project"));
    await act(async () => { old.onClose(); });
    expect(screen.getByTestId("new-project-dialog")).toBeTruthy();
  });

  it("ignores a completed creation after the Jacob page has unmounted", async () => {
    setAuth("u1");
    vi.stubGlobal("fetch", vi.fn(() => json([])));
    const { unmount, loc } = mount();
    const completed = modal.props.onCreated;
    unmount();
    await act(async () => { completed({ id: 99, name: "Late project" }); });
    expect(loc.history?.at(-1)).toBe("/jacob");
  });
  it("selects an authorized project and hands off to real project routes", async () => {
    setAuth("u1");
    vi.stubGlobal("fetch", vi.fn((url: string) => {
      if (url === "/api/projects") return json([{ id: 7, name: "Reactor Hall" }]);
      if (url.endsWith("/stats")) return json({ totalPhotos: 3, analyzedPhotos: 2, totalMeasurements: 41, pendingQuestions: 1, answeredQuestions: 4, boqItems: 9, avgConsensusConfidence: null, flaggedMeasurements: 2 });
      if (url.endsWith("/timeline")) return json({ claims: [{ id: 1, claimNumber: 3, periodEnd: "2025-02-01", status: "approved" }], ncr: [], surveys: [] });
      return json({ status: [] });
    }));
    const { loc } = mount();
    fireEvent.click(await screen.findByTestId("button-select-project-7"));
    await waitFor(() => expect(loc.history?.at(-1)).toBe("/jacob?project=7"));
    expect(await screen.findByTestId("text-selected-project")).toHaveProperty("textContent", "Reactor Hall");
    expect(screen.getByTestId("link-action-ask").getAttribute("href")).toBe("/projects/7/ask");
    expect(screen.getByTestId("link-action-measurements").getAttribute("href")).toBe("/projects/7/measurements");
    expect(screen.getByTestId("link-connection-fabric").getAttribute("href")).toBe("/connection-fabric?project=7");
    expect(await screen.findByText("Progress claim 3")).toBeTruthy();
    expect(screen.getByTestId("text-release-qualification").textContent).toBe("Candidate, not qualified");
    expect(screen.getByTestId("text-desktop-observation").textContent).toMatch(/Unknown/);
  });

  it("rejects a URL project that is not in the authorized list and never queries it", async () => {
    setAuth("u1");
    const f = vi.fn((url: string) => url === "/api/projects" ? json([{ id: 7, name: "Reactor Hall" }]) : json({}));
    vi.stubGlobal("fetch", f);
    mount("/jacob?project=99");
    expect(await screen.findByTestId("status-project-rejected")).toBeTruthy();
    expect(f.mock.calls.some(([u]) => String(u).includes("/projects/99"))).toBe(false);
  });

  it("shows connection status errors without claiming a connection", async () => {
    setAuth("u1");
    vi.stubGlobal("fetch", vi.fn((url: string) => {
      if (url === "/api/projects") return json([{ id: 7, name: "Reactor Hall" }]);
      if (url.includes("guardian-fabric")) return json({ error: "x" }, 503);
      return json({});
    }));
    mount("/jacob?project=7");
    const err = await screen.findByTestId("status-fabric-error");
    expect(err.textContent).toMatch(/could not be read/);
    expect(screen.queryByTestId("text-fabric-count")).toBeNull();
  });

  it("handles an unauthorized project query with a sign-in prompt", async () => {
    setAuth("u1");
    vi.stubGlobal("fetch", vi.fn(() => json({ error: "auth_required" }, 401)));
    mount();
    const err = await screen.findByTestId("status-projects-error");
    expect(err.textContent).toMatch(/not authorized/);
    fireEvent.click(within(err).getByTestId("button-projects-signin"));
    expect(authState.requestSignIn).toHaveBeenCalled();
  });

  it("does not leak the previous account's projects after an account switch", async () => {
    setAuth("u1");
    vi.stubGlobal("fetch", vi.fn(() => json([{ id: 7, name: "Reactor Hall" }])));
    const { rerender } = mount("/jacob?project=7");
    expect(await screen.findByTestId("text-selected-project")).toBeTruthy();
    vi.stubGlobal("fetch", vi.fn(() => json([{ id: 12, name: "Turbine Deck" }])));
    setAuth("u2", 2);
    rerender();
    expect(await screen.findByTestId("button-select-project-12")).toBeTruthy();
    expect(screen.queryByText("Reactor Hall")).toBeNull();
    expect(await screen.findByTestId("status-project-rejected")).toBeTruthy();
  });

  it("activates Jill's appearance when entering /jill and preserves /jill project selection", async () => {
    setAuth("u1");
    vi.stubGlobal("fetch", vi.fn((url: string) => url === "/api/projects" ? json([{ id: 7, name: "Reactor Hall" }]) : json({ status: [], claims: [] })));
    const loc = memoryLocation({ path: "/jill", record: true });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={qc}><Router hook={loc.hook} searchHook={loc.searchHook}><JillEntry /></Router></QueryClientProvider>);
    expect(screen.getByTestId("page-jacob").getAttribute("data-agent")).toBe("jill");
    expect(screen.getByTestId("jill-network-channel")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("networking and security");
    fireEvent.click(await screen.findByTestId("button-select-project-7"));
    await waitFor(() => expect(loc.history?.at(-1)).toBe("/jill?project=7"));
  });

  it("shows onboarding without any network request when signed out", () => {
    Object.assign(authState, { isLoaded: true, isSignedIn: false, apiSessionStatus: "loading" });
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    mount();
    expect(screen.getByTestId("panel-onboarding")).toBeTruthy();
    expect(screen.queryByTestId("link-admin-home-cta")).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });

  it("shows the prominent Admin Panel logins banner only for signed-in admins", () => {
    vi.stubGlobal("fetch", vi.fn(() => json([])));
    setAuth("u1");
    const { rerender } = mount();
    expect(screen.queryByTestId("link-admin-home-cta")).toBeNull();

    Object.assign(authState, { userEmail: "kojie@kojie.works" });
    rerender();
    const cta = screen.getByTestId("link-admin-home-cta");
    expect(cta.getAttribute("href")).toBe("/admin?tab=sessions");
    expect(cta.textContent).toContain("Admin Panel");
    expect(cta.textContent).toContain("View logins");
  });
});

// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";

const authState: any = {};
vi.mock("@/lib/authContext", () => ({ useAuth: () => authState }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "", apiHeaders: () => ({ "Content-Type": "application/json" }) }));
vi.mock("@/components/SiteMeta", () => ({ default: () => null }));
vi.mock("@/components/NewProjectModal", () => ({ NewProjectModal: () => null }));
vi.mock("@workspace/api-client-react", () => ({
  getGetJacobReleaseQueryKey: () => ["/api/jacob-release"],
  useGetJacobRelease: () => ({
    isLoading: false, isError: false,
    data: { schema: "s", releaseId: "jacob-2025.1", protocolVersion: 1, qualification: "candidate", entryPath: "/jacob", compatibilityStatus: "unknown", components: [] },
  }),
}));

import JacobEntry from "../JacobEntry";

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
  return { loc, rerender: () => r.rerender(ui()) };
}

beforeEach(() => { for (const k of Object.keys(authState)) delete authState[k]; });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("Jacob entry", () => {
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

  it("shows onboarding without any network request when signed out", () => {
    Object.assign(authState, { isLoaded: true, isSignedIn: false, apiSessionStatus: "loading" });
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    mount();
    expect(screen.getByTestId("panel-onboarding")).toBeTruthy();
    expect(f).not.toHaveBeenCalled();
  });
});

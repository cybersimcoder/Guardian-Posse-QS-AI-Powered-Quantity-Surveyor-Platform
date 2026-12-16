import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { applyBoundaryCommand, boundaryCommand, boundaryView, emptyBoundary } from "../../../../../artifacts/api-server/src/services/jacobCmmcBoundary";
import JacobCmmcBoundary from "../JacobCmmcBoundary";

const auth: any = {};
vi.mock("@/lib/authContext", () => ({ useAuth: () => auth }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "", apiHeaders: () => ({}) }));
vi.mock("@/components/SiteMeta", () => ({ default: () => null }));
let saved = emptyBoundary(), failed = false, deniedProjects = false;
let posts: Record<string, unknown>[] = [];
const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
beforeEach(() => {
  Object.assign(auth, { isLoaded: true, isSignedIn: true, apiSessionStatus: "ready", userId: "fixture-one", authSource: "clerk", apiSessionEpoch: 1 });
  saved = emptyBoundary(); failed = false; deniedProjects = false; posts = [];
  vi.stubGlobal("fetch", vi.fn((input: string | Request, init?: RequestInit) => {
    const path = typeof input === "string" ? input : input.url;
    if (path.includes("/api/projects")) return deniedProjects ? json({ error: "denied" }, 403) : json(auth.userId === "fixture-one" ? [{ id: 71, name: "Synthetic CMMC fixture" }] : []);
    if (path.includes("/api/jacob-release")) return json({ releaseId: "fixture", qualification: "candidate", components: [] });
    if (path.includes("/api/jacob-cmmc/projects/71")) {
      if (init?.method === "POST") {
        const body = JSON.parse(String(init.body)); posts.push(body);
        if (failed) return Promise.reject(new Error("synthetic interrupted response"));
        const changed = applyBoundaryCommand(saved, boundaryCommand.parse(body), new Date().toISOString());
        saved = changed.state;
        return json({ ...boundaryView(saved, 71), projection: changed.projection });
      }
      return json(boundaryView(saved, 71));
    }
    throw new Error(`Unexpected fixture URL: ${path}`);
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
function mount() {
  const loc = memoryLocation({ path: "/cmmc-desktop-boundary?project=71" });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const app = () => <QueryClientProvider client={client}><Router hook={loc.hook} searchHook={loc.searchHook}><JacobCmmcBoundary /></Router></QueryClientProvider>;
  const rendered = render(app());
  return { ...rendered, client, loc, rerenderApp: () => rendered.rerender(app()) };
}
async function approve() {
  await screen.findByTestId("check-cmmc-approve");
  fireEvent.click(screen.getByTestId("check-cmmc-approve"));
  fireEvent.click(screen.getByTestId("button-cmmc-configure"));
  await waitFor(() => expect(saved.revision).toBe(1));
  await waitFor(() => expect((screen.getByTestId("button-cmmc-asset-save") as HTMLButtonElement).disabled).toBe(false));
}
describe("CMMC desktop boundary component with generated API transport and synthetic reducer", () => {
  it("requires approval, saves a proposal, collects once, reviews and reloads retained history", async () => {
    const { client } = mount();
    await screen.findByTestId("text-cmmc-revision");
    expect(posts).toHaveLength(0);
    expect(screen.getByTestId("panel-cui-denied").textContent).toContain("CUI denied");
    expect((screen.getByTestId("button-cmmc-configure") as HTMLButtonElement).disabled).toBe(true);
    await approve();
    fireEvent.click(screen.getByTestId("button-cmmc-asset-save"));
    await waitFor(() => expect(saved.assets).toHaveLength(1));
    fireEvent.change(screen.getByTestId("select-cmmc-source"), { target: { value: "synthetic-boundary" } });
    await waitFor(() => expect((screen.getByTestId("button-cmmc-collect") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByTestId("button-cmmc-collect"));
    await waitFor(() => expect(saved.collections).toHaveLength(1));
    const review = await screen.findByRole("button", { name: "Mark reviewed" });
    await waitFor(() => expect((review as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(review);
    await waitFor(() => expect(saved.collections[0].review?.decision).toBe("reviewed"));
    await act(async () => { await client.invalidateQueries({ queryKey: ["/api/jacob-cmmc/projects/71"] }); });
    expect(saved.collections).toHaveLength(1);
    expect(await screen.findByText(/Human review: reviewed/)).toBeTruthy();
    expect(screen.getByText(/Workspace history \(4\)/)).toBeTruthy();
    expect(posts.every(p => p.classification === "synthetic" && p.destination === "project-store")).toBe(true);
    expect(saved.history[0].command.operation).toBe("review");
  });
  it("hides retained workspace and commands when project authorization fails", async () => {
    const { client } = mount();
    await approve();
    deniedProjects = true;
    await act(async () => { await client.invalidateQueries({ queryKey: ["jacob", "projects"] }); });
    expect(await screen.findByTestId("status-cmmc-projects-error")).toBeTruthy();
    expect(screen.queryByTestId("button-cmmc-collect")).toBeNull();
    expect(screen.queryByTestId("text-cmmc-revision")).toBeNull();
  });
  it("locks uncertain writes until an explicit successful reload, without automatic retries", async () => {
    mount(); await approve();
    failed = true;
    fireEvent.click(screen.getByTestId("button-cmmc-asset-save"));
    expect(await screen.findByText(/commit not confirmed/)).toBeTruthy();
    expect((screen.getByTestId("button-cmmc-asset-save") as HTMLButtonElement).disabled).toBe(true);
    expect(posts).toHaveLength(2);
    failed = false;
    fireEvent.click(screen.getByTestId("button-cmmc-reload"));
    await waitFor(() => expect((screen.getByTestId("button-cmmc-asset-save") as HTMLButtonElement).disabled).toBe(false));
    expect(saved.assets).toHaveLength(0);
    expect(posts).toHaveLength(2);
  });
  it("discards an old account's delayed write response after identity changes", async () => {
    const { rerenderApp } = mount(); await approve();
    const original = vi.mocked(fetch).getMockImplementation()!;
    let finish!: (value: Response) => void;
    vi.mocked(fetch).mockImplementation((input, init) => {
      if (init?.method === "POST") return new Promise<Response>(resolve => { finish = resolve; });
      return original(input, init);
    });
    fireEvent.click(screen.getByTestId("button-cmmc-asset-save"));
    await waitFor(() => expect(finish).toBeTypeOf("function"));
    auth.userId = "fixture-two"; auth.apiSessionEpoch = 2;
    rerenderApp();
    await waitFor(() => expect(screen.queryByTestId("text-cmmc-revision")).toBeNull());
    await act(async () => { finish(await json(boundaryView(saved, 71))); });
    expect(screen.queryByTestId("text-cmmc-revision")).toBeNull();
    expect(screen.queryByTestId("button-cmmc-asset-save")).toBeNull();
    expect(screen.queryByText(/Add asset: saved/)).toBeNull();
    expect(screen.queryByText("Synthetic CMMC fixture")).toBeNull();
  });
});

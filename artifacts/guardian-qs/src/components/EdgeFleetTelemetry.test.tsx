import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EdgeFleetTelemetry, fleetHeartbeatState } from "./EdgeFleetTelemetry";

const { auth, read } = vi.hoisted(() => ({
  auth: { isLoaded: true, isSignedIn: true, apiSessionStatus: "ready", userId: "owner-a",
    authSource: "clerk", getApiToken: vi.fn(async () => null) },
  read: vi.fn(),
}));
vi.mock("@/lib/authContext", () => ({ useAuth: () => auth }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "" }));
vi.mock("@/lib/hub-operator-read", () => ({ readHubOperatorJSON: (...args: unknown[]) => read(...args) }));
const clients: QueryClient[] = [];
const fixture = () => ({ nodes: [
  { node_id: "hub-server", label: "Operations Hub", role: "hub", status: "online", last_seen: new Date().toISOString() },
  { node_id: "observed-pi", label: "Sovereign Pi 1", role: "edge", status: "online", last_seen: new Date(Date.now() - 1000).toISOString() },
  { node_id: "old-pi", label: "Pentest Pi 2", role: "edge", status: "online", last_seen: new Date(Date.now() - 200_000).toISOString() },
] });
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  clients.push(client);
  return { client, ...render(<EdgeFleetTelemetry />, { wrapper: ({ children }) =>
    <QueryClientProvider client={client}>{children}</QueryClientProvider> }) };
}
beforeEach(() => {
  Object.assign(auth, { isLoaded: true, isSignedIn: true, apiSessionStatus: "ready", userId: "owner-a", authSource: "clerk" });
  read.mockReset().mockResolvedValue(fixture());
});
afterEach(() => { cleanup(); clients.splice(0).forEach(client => client.clear()); });

describe("fleet observation freshness", () => {
  it("does not promote absent, invalid, stale or future timestamps to live", () => {
    const now = Date.now();
    expect(fleetHeartbeatState(null, now)).toBe("No valid heartbeat");
    expect(fleetHeartbeatState("invalid", now)).toBe("No valid heartbeat");
    expect(fleetHeartbeatState(new Date(now + 10_000).toISOString(), now)).toContain("not live");
    expect(fleetHeartbeatState(new Date(now - 150_001).toISOString(), now)).toBe("Stale heartbeat");
    expect(fleetHeartbeatState(new Date(now - 10).toISOString(), now)).toBe("Recent heartbeat");
  });
  it("reads the real telemetry endpoint and distinguishes recent from stale nodes", async () => {
    mount();
    await screen.findByText("Sovereign Pi 1");
    expect(screen.getByText("Recent heartbeat")).toBeTruthy();
    expect(screen.getByText("Stale heartbeat")).toBeTruthy();
    expect(read.mock.calls[0][1]).toBe("/telemetry/nodes");
    expect(screen.getByTestId("fleet-observation-summary").textContent).toContain("Recent API read");
    expect(screen.getByTestId("fleet-observation-summary").textContent).toContain("2 reported nodes");
    expect(screen.queryByText("Operations Hub")).toBeNull();
    expect(screen.getByText(/not independently verified Mac identity/i)).toBeTruthy();
  });
  it("distinguishes a successful empty read from an error", async () => {
    read.mockResolvedValue({ nodes: [fixture().nodes[0]] });
    mount();
    await screen.findByText(/fleet read succeeded, but no nodes/);
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("does not render malformed responses as an empty fleet", async () => {
    read.mockResolvedValue({ nodes: [{ label: "missing node id" }] });
    mount();
    expect((await screen.findByRole("alert")).textContent).toContain("Fleet read failed");
    expect(screen.queryByText(/fleet read succeeded/)).toBeNull();
  });
  it.each([401, 403])("hides retained nodes on denied refresh %s", async status => {
    const { client } = mount();
    await screen.findByText("Sovereign Pi 1");
    read.mockRejectedValue(new Error(`HTTP ${status}`));
    await act(async () => { await client.invalidateQueries({ queryKey: ["edge-control-fleet"] }); });
    await screen.findByRole("alert");
    expect(screen.queryByText("Sovereign Pi 1")).toBeNull();
  });
  it("hides old-account rows immediately on sign-out", async () => {
    const view = mount();
    await screen.findByText("Sovereign Pi 1");
    auth.isSignedIn = false;
    view.rerender(<EdgeFleetTelemetry />);
    expect(screen.queryByText("Sovereign Pi 1")).toBeNull();
    expect(screen.getByText("Sign in to read fleet telemetry.")).toBeTruthy();
  });
  it("does not carry rows into a new account with no reports", async () => {
    const view = mount();
    await screen.findByText("Sovereign Pi 1");
    read.mockResolvedValue({ nodes: [] });
    auth.userId = "owner-b";
    view.rerender(<EdgeFleetTelemetry />);
    expect(screen.queryByText("Sovereign Pi 1")).toBeNull();
    await screen.findByText(/fleet read succeeded, but no nodes/);
  });
  it("withholds freshness for a stale snapshot even if its node timestamp is recent", async () => {
    const { client } = mount();
    await screen.findByText("Sovereign Pi 1");
    act(() => client.setQueryData(["edge-control-fleet", "", "clerk", "owner-a", true],
      fixture(), { updatedAt: Date.now() - 60_000 }));
    await waitFor(() => expect(screen.getByTestId("fleet-observation-summary").textContent).toContain("withheld"));
    expect(screen.queryByText("Recent heartbeat")).toBeNull();
  });
});

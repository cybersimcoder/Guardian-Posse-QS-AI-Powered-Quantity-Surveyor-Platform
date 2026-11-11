import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HubEdgePresence } from "../HubEdgePresence";

vi.mock("@/lib/api", () => ({ API_BASE: "/api/", LOCAL_HUB_MODE: true }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const renderPanel = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <HubEdgePresence getToken={async () => "local-admin-token"} enabled />
  </QueryClientProvider>,
);

describe("Hub and Edge operational presence", () => {
  it("shows local API response separately from a fresh Edge beacon and ignores the synthetic hub row", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({
      nodes: [
        { node_id: "hub-server", role: "hub", label: "Operations Hub", last_seen: new Date().toISOString() },
        { node_id: "edge-mac", role: "edge", label: "Edge AI Server", last_seen: new Date().toISOString() },
        { node_id: "pi1", role: "sovereign", label: "Sovereign Pi", last_seen: new Date().toISOString() },
      ],
    }), { status: 200 }));
    renderPanel();
    expect(await screen.findByText("Recent authenticated Edge beacon")).toBeInTheDocument();
    expect(screen.getByText("This Mac Hub API")).toBeInTheDocument();
    expect(screen.getByText("Responding to this local session")).toBeInTheDocument();
    expect(screen.queryByText("Operations Hub")).not.toBeInTheDocument();
    expect(screen.queryByText("Sovereign Pi")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Open KojieHub’s Mac Hub and Mac Mini Edge install flows/ }))
      .toHaveAttribute("href", "/guardian-qs/kojie");
    expect(fetchMock).toHaveBeenCalledWith("/api/telemetry/nodes", expect.objectContaining({
      cache: "no-store", headers: { Authorization: "Bearer local-admin-token" },
    }));
  });

  it("does not show an old beacon as connected", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({
      nodes: [{ node_id: "edge-old", role: "edge", label: "Older Edge", last_seen: "2020-01-01T00:00:00.000Z", status: "online" }],
    }), { status: 200 }));
    renderPanel();
    expect(await screen.findByText("No recent Edge beacon")).toBeInTheDocument();
    expect(screen.queryByText("Recent authenticated Edge beacon")).not.toBeInTheDocument();
  });

  it("reports errors as unknown rather than claiming the Hub is responding", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 503 }));
    renderPanel();
    expect(await screen.findByRole("alert")).toHaveTextContent("Status unavailable");
    expect(screen.queryByText("Responding to this local session")).not.toBeInTheDocument();
  });
});
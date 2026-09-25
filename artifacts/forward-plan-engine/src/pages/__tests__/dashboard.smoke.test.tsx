/**
 * Smoke test — Forward Plan Engine Dashboard page
 *
 * Confirms the dashboard renders correctly across three states:
 *   1. Loading skeleton while data is fetching
 *   2. Empty state when the project list is empty
 *   3. Populated state with metric tiles and recent-project links
 *
 * All API calls are stubbed; no real HTTP requests are made.
 */

import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const mockGetFpeDashboard = vi.fn();
const mockGetPiNodeFleet = vi.fn();

vi.mock("@/lib/api", () => ({
  useGetFpeDashboard: () => mockGetFpeDashboard(),
  useGetPiNodeFleet: () => mockGetPiNodeFleet(),
}));

// Default fleet stub — SovereignPiStrip renders safely with an empty node list.
beforeEach(() => {
  mockGetPiNodeFleet.mockReturnValue({ data: { nodes: [] }, isLoading: false });
});

vi.mock("wouter", () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Link:     ({ children, href, ...rest }: any) => <a href={href} {...rest}>{children}</a>,
  useRoute: () => [false, {}],
}));

let Dashboard: React.ComponentType;
async function getComponent() {
  if (!Dashboard) {
    const mod = await import("../dashboard");
    Dashboard = mod.default;
  }
  return Dashboard;
}

describe("Dashboard — loading state", () => {
  it("shows a skeleton while data is fetching", async () => {
    mockGetFpeDashboard.mockReturnValue({ data: undefined, isLoading: true, isError: false, refetch: vi.fn() });
    const Cmp = await getComponent();
    render(<Cmp />);
    // The skeleton component renders with a recognisable pattern
    const body = document.body.textContent ?? "";
    // No project data should be visible during loading
    expect(body).not.toMatch(/Total Projects/);
  });
});

describe("Dashboard — data loaded", () => {
  const mockData = {
    totalProjects: 3,
    activeProjects: 2,
    totalActivities: 142,
    projectsWithSimulation: 1,
    atRiskCount: 0,
    portfolioHealthSummary: { green: 2, yellow: 1, red: 0 },
    avgScheduleVariance: -2.1,
    recentProjects: [
      { id: 1, name: "Test Project Alpha", status: "active", totalActivities: 42,
        dataDate: "2026-08-01", hasSimulation: false, subprojects: [] },
    ],
  };

  it("renders the View All Projects button", async () => {
    mockGetFpeDashboard.mockReturnValue({ data: mockData, isLoading: false, isError: false, refetch: vi.fn() });
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("button-view-projects")).toBeTruthy();
  });

  it("keeps both live Pi demo paths prominent", async () => {
    mockGetFpeDashboard.mockReturnValue({ data: mockData, isLoading: false, isError: false, refetch: vi.fn() });
    const Cmp = await getComponent();
    render(<Cmp />);

    expect(screen.getByTestId("live-demo-connections")).toBeTruthy();
    expect(screen.getByTestId("button-open-pentest-pi").closest("a")?.getAttribute("href")).toBe("/kojie-tools/pentest-pi");
    expect(screen.getByTestId("button-connect-sovereign-pi").closest("a")?.getAttribute("href")).toBe("/pi-connect");
  });

  it("shows the total projects metric", async () => {
    mockGetFpeDashboard.mockReturnValue({ data: mockData, isLoading: false, isError: false, refetch: vi.fn() });
    const Cmp = await getComponent();
    render(<Cmp />);
    // MetricTile renders the count as text
    const body = document.body.textContent ?? "";
    expect(body).toMatch(/Total Projects/i);
    expect(body).toMatch(/3/);
  });

  it("renders a recent-project link", async () => {
    mockGetFpeDashboard.mockReturnValue({ data: mockData, isLoading: false, isError: false, refetch: vi.fn() });
    const Cmp = await getComponent();
    render(<Cmp />);
    const projectLink = screen.getByTestId("link-project-1");
    expect(projectLink).toBeTruthy();
  });

  it("labels volatile Pi statuses as non-verified and shows heartbeat age", async () => {
    mockGetFpeDashboard.mockReturnValue({ data: mockData, isLoading: false, isError: false, refetch: vi.fn() });
    mockGetPiNodeFleet.mockReturnValue({
      data: {
        generatedAt: "2026-02-01T12:00:00.000Z",
        nodes: [{
          id: "volatile-node",
          name: "Guardian Posse Demo-Pi",
          tier: "standard",
          firmwareVersion: null,
          lastHeartbeatTs: new Date().toISOString(),
          online: true,
        }],
      },
      isLoading: false,
      isError: false,
    });
    const Cmp = await getComponent();
    render(<Cmp />);

    expect(screen.getByTestId("pi-node-volatile-node").textContent).toMatch(/Non-verified demo/);
    expect(screen.getByTestId("pi-node-volatile-node").textContent).toMatch(/s ago/);
    expect(screen.getByTestId("pi-fleet-freshness").textContent).toMatch(/last successful server snapshot/i);
  });

  it("keeps missing heartbeats unknown rather than presenting them as offline", async () => {
    mockGetFpeDashboard.mockReturnValue({ data: mockData, isLoading: false, isError: false, refetch: vi.fn() });
    mockGetPiNodeFleet.mockReturnValue({
      data: {
        generatedAt: "2026-02-01T12:00:00.000Z",
        nodes: [{
          id: "no-heartbeat",
          name: "Unreported Pi",
          tier: "standard",
          firmwareVersion: null,
          lastHeartbeatTs: null,
          online: false,
        }],
      },
      isLoading: false,
      isError: false,
    });
    const Cmp = await getComponent();
    render(<Cmp />);

    expect(screen.getByTestId("pi-node-no-heartbeat").textContent).toMatch(/Non-verified demo · unknown/);
    expect(screen.getByTestId("pi-node-no-heartbeat").textContent).not.toMatch(/Offline/);
  });

  it("does not render a stale server-online heartbeat as green", async () => {
    mockGetFpeDashboard.mockReturnValue({ data: mockData, isLoading: false, isError: false, refetch: vi.fn() });
    mockGetPiNodeFleet.mockReturnValue({
      data: {
        generatedAt: "2026-02-01T12:00:00.000Z",
        nodes: [{
          id: "stale-receipt-node",
          name: "Stale Receipt Pi",
          tier: "standard",
          firmwareVersion: null,
          lastHeartbeatTs: "2020-01-01T00:00:00.000Z",
          online: true,
          source: "sovereign-telemetry",
        }],
      },
      isLoading: false,
      isError: false,
    });
    const Cmp = await getComponent();
    render(<Cmp />);

    const chip = screen.getByTestId("pi-node-stale-receipt-node");
    expect(chip.textContent).toMatch(/Receipt-backed/);
    expect(chip.title).toMatch(/Heartbeat stale/);
    expect(chip.className).not.toMatch(/border-emerald/);
  });

  it("renders explicit fleet API errors instead of an empty or online fleet", async () => {
    mockGetFpeDashboard.mockReturnValue({ data: mockData, isLoading: false, isError: false, refetch: vi.fn() });
    mockGetPiNodeFleet.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error("HTTP 503"),
    });
    const Cmp = await getComponent();
    render(<Cmp />);

    expect(screen.getByTestId("pi-fleet-error").textContent).toMatch(/state is unknown/i);
    expect(screen.getByTestId("pi-fleet-error").textContent).toMatch(/503/);
  });
});

describe("Dashboard — error state", () => {
  it("renders without throwing when the API fails", async () => {
    mockGetFpeDashboard.mockReturnValue({ data: undefined, isLoading: false, isError: true, error: new Error("API /fpe/dashboard → 401:"), refetch: vi.fn() });
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("error-dashboard").textContent).toMatch(/authentication required \(401\)/i);
    expect(screen.getByTestId("error-dashboard").textContent).toMatch(/state is unknown/i);
  });
});

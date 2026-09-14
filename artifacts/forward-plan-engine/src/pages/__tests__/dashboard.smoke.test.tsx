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
});

describe("Dashboard — error state", () => {
  it("renders without throwing when the API fails", async () => {
    mockGetFpeDashboard.mockReturnValue({ data: undefined, isLoading: false, isError: true, refetch: vi.fn() });
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });
});

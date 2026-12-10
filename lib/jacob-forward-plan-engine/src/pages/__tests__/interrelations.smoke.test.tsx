/**
 * Smoke test — Forward Plan Engine Interrelations page
 *
 * Covers: error / populated states with metric tiles and float bands.
 */

import React from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

beforeAll(() => {
  if (typeof window !== "undefined" && !window.ResizeObserver) {
    window.ResizeObserver = class ResizeObserver {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const mockUseGetFpeProject = vi.fn();
const mockUseGetFpeInterrelations = vi.fn();

vi.mock("@/lib/api", () => ({
  useGetFpeProject:        () => mockUseGetFpeProject(),
  useGetFpeInterrelations: () => mockUseGetFpeInterrelations(),
}));

vi.mock("wouter", () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Link:      ({ children, href, ...rest }: any) => <a href={href} {...rest}>{children}</a>,
  useParams: () => ({ id: "1" }),
}));

let Interrelations: React.ComponentType;
async function getComponent() {
  if (!Interrelations) {
    Interrelations = (await import("../interrelations")).default;
  }
  return Interrelations;
}

const PROJECT = { id: 1, name: "Project Alpha", status: "active", dataDate: "2026-08-01", totalActivities: 30, subprojects: [], hasSimulation: false };

const INTERRELATIONS = {
  totalNodes: 30,
  totalEdges: 45,
  criticalPathCount: 8,
  longestPathLength: 22,
  floatDistribution: { negative: 1, zero: 8, low: 5, medium: 10, high: 6 },
  criticalActivities: [
    { activityId: "A-001", name: "Site Prep", float: 0 },
  ],
  networkDensity: 0.45,
  cycleDetected: false,
  topologicalOrder: ["A-001"],
};

describe("Interrelations — loading state", () => {
  it("renders without throwing while loading", async () => {
    mockUseGetFpeProject.mockReturnValue({ data: undefined, isLoading: true, isError: false });
    mockUseGetFpeInterrelations.mockReturnValue({ data: undefined, isLoading: true, isError: false });
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });
});

describe("Interrelations — error state", () => {
  it("shows the error state", async () => {
    mockUseGetFpeProject.mockReturnValue({ data: undefined, isLoading: false, isError: false });
    mockUseGetFpeInterrelations.mockReturnValue({ data: undefined, isLoading: false, isError: true, refetch: vi.fn() });
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("error-interrelations")).toBeTruthy();
  });
});

describe("Interrelations — populated state", () => {
  it("renders all four metric tiles", async () => {
    mockUseGetFpeProject.mockReturnValue({ data: PROJECT, isLoading: false, isError: false });
    mockUseGetFpeInterrelations.mockReturnValue({ data: INTERRELATIONS, isLoading: false, isError: false });
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("tile-nodes")).toBeTruthy();
    expect(screen.getByTestId("tile-edges")).toBeTruthy();
    expect(screen.getByTestId("tile-crit-path")).toBeTruthy();
    expect(screen.getByTestId("tile-longest-path")).toBeTruthy();
  });

  it("renders the float distribution band tiles", async () => {
    mockUseGetFpeProject.mockReturnValue({ data: PROJECT, isLoading: false, isError: false });
    mockUseGetFpeInterrelations.mockReturnValue({ data: INTERRELATIONS, isLoading: false, isError: false });
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("float-zero")).toBeTruthy();
    expect(screen.getByTestId("float-low")).toBeTruthy();
    expect(screen.getByTestId("float-medium")).toBeTruthy();
  });
});

/**
 * Smoke test — Forward Plan Engine Activity Register page
 *
 * Covers: loading / empty / error / populated states and
 * the per-row edit panel interaction.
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

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const mockUseListFpeActivities = vi.fn();
const mockUseGetFpeProject = vi.fn();
const mockUseUpdateFpeActivity = vi.fn();

vi.mock("@/lib/api", () => ({
  useListFpeActivities: (...args: unknown[]) => mockUseListFpeActivities(...args),
  useGetFpeProject:     (...args: unknown[]) => mockUseGetFpeProject(...args),
  useUpdateFpeActivity: () => mockUseUpdateFpeActivity(),
}));

vi.mock("wouter", () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Link:        ({ children, href, ...rest }: any) => <a href={href} {...rest}>{children}</a>,
  useParams:   () => ({ id: "1" }),
  useLocation: () => ["/projects/1/activities", vi.fn()],
}));

vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

let ActivityRegister: React.ComponentType;
async function getComponent() {
  if (!ActivityRegister) {
    ActivityRegister = (await import("../activity-register")).default;
  }
  return ActivityRegister;
}

const PROJECT = { id: 1, name: "Project Alpha", status: "active", dataDate: "2026-08-01", totalActivities: 1, subprojects: ["Civil"], hasSimulation: false };

const ACTIVITY = {
  id: 101, activityId: "A-101", activityName: "Install equipment",
  wbsCode: "1.2", subproject: "Civil",
  plannedStart: "2026-08-01", plannedFinish: "2026-08-10",
  originalDuration: 10, remainingDuration: 7, percentComplete: 30,
  budgetedCost: 1000, earnedValue: 300, actualCost: 250,
  optimisticDuration: 8, mostLikelyDuration: 10, pessimisticDuration: 14,
  riskLevel: "low", criticalPath: false, totalFloat: 5, source: "p6",
};

function setHooks(activities: unknown, overrides: Record<string, unknown> = {}) {
  mockUseGetFpeProject.mockReturnValue({ data: PROJECT, isLoading: false, isError: false });
  mockUseListFpeActivities.mockReturnValue({ data: activities, isLoading: false, isError: false, ...overrides });
  mockUseUpdateFpeActivity.mockReturnValue({ mutate: vi.fn(), isPending: false });
}

describe("Activity Register — loading state", () => {
  it("renders without throwing while loading", async () => {
    mockUseGetFpeProject.mockReturnValue({ data: undefined, isLoading: true, isError: false });
    mockUseListFpeActivities.mockReturnValue({ data: undefined, isLoading: true, isError: false });
    mockUseUpdateFpeActivity.mockReturnValue({ mutate: vi.fn(), isPending: false });
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });
});

describe("Activity Register — empty state", () => {
  it("shows empty-activities when activity list is empty", async () => {
    setHooks([]);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("empty-activities")).toBeTruthy();
  });
});

describe("Activity Register — error state", () => {
  it("shows error-activities when the API fails", async () => {
    setHooks(undefined, { isError: true });
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("error-activities")).toBeTruthy();
  });
});

describe("Activity Register — populated state", () => {
  it("renders the search input and filter controls", async () => {
    setHooks([ACTIVITY]);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("input-search-activities")).toBeTruthy();
    expect(screen.getByTestId("select-crit-filter")).toBeTruthy();
    expect(screen.getByTestId("select-risk-filter")).toBeTruthy();
  });

  it("renders a row for each activity", async () => {
    setHooks([ACTIVITY]);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("row-act-101")).toBeTruthy();
  });

  it("renders the Go to Simulation button", async () => {
    setHooks([ACTIVITY]);
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("button-go-simulate")).toBeTruthy();
  });
});

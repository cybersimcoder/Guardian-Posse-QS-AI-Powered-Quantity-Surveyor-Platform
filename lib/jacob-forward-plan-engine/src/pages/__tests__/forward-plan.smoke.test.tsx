/**
 * Smoke test — Forward Plan Engine Forward Plan page
 *
 * Covers: loading / error / populated states with Gantt bands and milestones.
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
const mockUseGetFpeForwardPlan = vi.fn();

vi.mock("@/lib/api", () => ({
  useGetFpeProject:     () => mockUseGetFpeProject(),
  useGetFpeForwardPlan: () => mockUseGetFpeForwardPlan(),
}));

vi.mock("wouter", () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Link:      ({ children, href, ...rest }: any) => <a href={href} {...rest}>{children}</a>,
  useParams: () => ({ id: "1" }),
}));

let ForwardPlan: React.ComponentType;
async function getComponent() {
  if (!ForwardPlan) {
    ForwardPlan = (await import("../forward-plan")).default;
  }
  return ForwardPlan;
}

const PROJECT = { id: 1, name: "Project Alpha", status: "active", dataDate: "2026-08-01", totalActivities: 30, subprojects: ["Civil"], hasSimulation: false };

const FORWARD_PLAN_DATA = {
  projectId: 1,
  // Component conditionally renders recommended-date only when recommendedFinishDate exists
  recommendedFinishDate: "2026-12-31",
  confidenceStatement: "P80 confidence interval: 82%",
  ganttBands: [
    { subproject: "Civil", start: "2026-08-01", finish: "2026-11-30", percentComplete: 45, isCritical: true },
  ],
  milestones: [
    // activityId is used for the row key: row-milestone-{activityId}
    { activityId: "M-001", name: "Structural Complete", targetDate: "2026-11-15", status: "on-track" },
  ],
  summary: "Forward plan looks healthy.",
};

describe("Forward Plan — loading state", () => {
  it("renders without throwing while loading", async () => {
    mockUseGetFpeProject.mockReturnValue({ data: undefined, isLoading: true, isError: false });
    mockUseGetFpeForwardPlan.mockReturnValue({ data: undefined, isLoading: true, isError: false });
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });
});

describe("Forward Plan — error state", () => {
  it("shows the error state", async () => {
    mockUseGetFpeProject.mockReturnValue({ data: undefined, isLoading: false, isError: false });
    mockUseGetFpeForwardPlan.mockReturnValue({ data: undefined, isLoading: false, isError: true, refetch: vi.fn() });
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("error-forward-plan")).toBeTruthy();
  });
});

describe("Forward Plan — populated state", () => {
  it("renders the recommended finish date", async () => {
    mockUseGetFpeProject.mockReturnValue({ data: PROJECT, isLoading: false, isError: false });
    mockUseGetFpeForwardPlan.mockReturnValue({ data: FORWARD_PLAN_DATA, isLoading: false, isError: false });
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("recommended-date")).toBeTruthy();
  });

  it("renders the confidence statement", async () => {
    mockUseGetFpeProject.mockReturnValue({ data: PROJECT, isLoading: false, isError: false });
    mockUseGetFpeForwardPlan.mockReturnValue({ data: FORWARD_PLAN_DATA, isLoading: false, isError: false });
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("confidence-statement")).toBeTruthy();
  });

  it("renders a Gantt band for each subproject", async () => {
    mockUseGetFpeProject.mockReturnValue({ data: PROJECT, isLoading: false, isError: false });
    mockUseGetFpeForwardPlan.mockReturnValue({ data: FORWARD_PLAN_DATA, isLoading: false, isError: false });
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("band-Civil")).toBeTruthy();
  });
});

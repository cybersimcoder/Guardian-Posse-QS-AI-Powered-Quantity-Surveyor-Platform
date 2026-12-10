/**
 * Smoke test — Forward Plan Engine Project Overview page
 *
 * Covers: loading / error / populated states with metric tiles,
 * module navigation cards, and subproject badges.
 */

import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const mockUseGetFpeProject = vi.fn();
const mockUseGetFpeBusinessOps = vi.fn();

vi.mock("@/lib/api", () => ({
  useGetFpeProject:     () => mockUseGetFpeProject(),
  useGetFpeBusinessOps: () => mockUseGetFpeBusinessOps(),
}));

vi.mock("wouter", () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Link:      ({ children, href, ...rest }: any) => <a href={href} {...rest}>{children}</a>,
  useParams: () => ({ id: "1" }),
}));

let ProjectOverview: React.ComponentType;
async function getComponent() {
  if (!ProjectOverview) {
    ProjectOverview = (await import("../project-overview")).default;
  }
  return ProjectOverview;
}

const PROJECT = {
  id: 1, name: "Project Alpha", description: "Alpha site schedule",
  dataDate: "2026-08-01", status: "active", totalActivities: 38,
  subprojects: ["Civil", "Mechanical"], hasSimulation: true,
};

const BIZ_OPS = {
  bops: { receipt: "BOPS-001", actionsRequired: [] },
  boph: { receipt: "BOPH-001", actionsRequired: [] },
};

function setHooks(project: unknown = PROJECT, bizOps: unknown = BIZ_OPS) {
  mockUseGetFpeProject.mockReturnValue({ data: project, isLoading: false, isError: false, refetch: vi.fn() });
  mockUseGetFpeBusinessOps.mockReturnValue({ data: bizOps, isLoading: false, isError: false });
}

describe("Project Overview — loading state", () => {
  it("renders without throwing while loading", async () => {
    mockUseGetFpeProject.mockReturnValue({ data: undefined, isLoading: true, isError: false, refetch: vi.fn() });
    mockUseGetFpeBusinessOps.mockReturnValue({ data: undefined, isLoading: true, isError: false });
    const Cmp = await getComponent();
    expect(() => render(<Cmp />)).not.toThrow();
  });
});

describe("Project Overview — error state", () => {
  it("shows the error state when project fetch fails", async () => {
    mockUseGetFpeProject.mockReturnValue({ data: undefined, isLoading: false, isError: true, refetch: vi.fn() });
    mockUseGetFpeBusinessOps.mockReturnValue({ data: undefined, isLoading: false, isError: false });
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("error-project-overview")).toBeTruthy();
  });
});

describe("Project Overview — populated state", () => {
  it("renders the four metric tiles", async () => {
    setHooks();
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("tile-activity-count")).toBeTruthy();
    expect(screen.getByTestId("tile-subproject-count")).toBeTruthy();
    expect(screen.getByTestId("tile-data-date")).toBeTruthy();
    expect(screen.getByTestId("tile-simulation-status")).toBeTruthy();
  });

  it("renders module navigation cards", async () => {
    setHooks();
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("card-module-activities")).toBeTruthy();
    expect(screen.getByTestId("card-module-variance")).toBeTruthy();
    expect(screen.getByTestId("card-module-simulation")).toBeTruthy();
  });

  it("renders subproject badges for each subproject", async () => {
    setHooks();
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("badge-subproject-Civil")).toBeTruthy();
    expect(screen.getByTestId("badge-subproject-Mechanical")).toBeTruthy();
  });
});

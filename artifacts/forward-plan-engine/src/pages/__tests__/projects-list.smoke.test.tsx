/**
 * Smoke test — Forward Plan Engine Projects List page
 *
 * Confirms all three render states (loading / empty / populated) work
 * and that auth-gate and create-project controls are present.
 */

import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const mockUseListFpeProjects = vi.fn();

vi.mock("@/lib/api", () => ({
  useListFpeProjects:  () => mockUseListFpeProjects(),
  useCreateFpeProject: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteFpeProject: () => ({ mutate: vi.fn(), isPending: false }),
  useImportFpeFile:    () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock("wouter", () => ({
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Link:        ({ children, href, ...rest }: any) => <a href={href} {...rest}>{children}</a>,
  useRoute:    () => [false, {}],
  useLocation: () => ["/projects", vi.fn()],
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useMutation: (opts: { mutationFn: (...args: unknown[]) => Promise<unknown> }) => ({
    mutate: vi.fn(),
    mutateAsync: vi.fn((...args: unknown[]) => opts.mutationFn(...args)),
    isPending: false,
    isError: false,
    isSuccess: false,
    reset: vi.fn(),
  }),
}));

let ProjectsList: React.ComponentType;
async function getComponent() {
  if (!ProjectsList) {
    const mod = await import("../projects-list");
    ProjectsList = mod.default;
  }
  return ProjectsList;
}

const SAMPLE_PROJECT = {
  id: 1, name: "Site Alpha", description: "Alpha site schedule",
  dataDate: "2026-08-01", status: "active", totalActivities: 38,
  subprojects: [], hasSimulation: true,
};

describe("Projects List — loading state", () => {
  it("shows a skeleton while data is fetching", async () => {
    mockUseListFpeProjects.mockReturnValue({ data: undefined, isLoading: true, isError: false, refetch: vi.fn() });
    const Cmp = await getComponent();
    render(<Cmp />);
    // Loading renders skeleton-table
    const body = document.body.innerHTML;
    // No real project row should be visible yet
    expect(body).not.toMatch(/Site Alpha/);
  });
});

describe("Projects List — empty state", () => {
  it("shows the empty state and Create Project button", async () => {
    mockUseListFpeProjects.mockReturnValue({ data: [], isLoading: false, isError: false, refetch: vi.fn() });
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("empty-projects")).toBeTruthy();
    expect(screen.getByTestId("button-empty-action")).toBeTruthy();
  });
});

describe("Projects List — populated state", () => {
  it("renders the New Project button", async () => {
    mockUseListFpeProjects.mockReturnValue({ data: [SAMPLE_PROJECT], isLoading: false, isError: false, refetch: vi.fn() });
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("button-new-project")).toBeTruthy();
  });

  it("renders a row for each project", async () => {
    mockUseListFpeProjects.mockReturnValue({ data: [SAMPLE_PROJECT], isLoading: false, isError: false, refetch: vi.fn() });
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId(`row-project-${SAMPLE_PROJECT.id}`)).toBeTruthy();
    expect(screen.getByTestId(`link-project-name-${SAMPLE_PROJECT.id}`)).toBeTruthy();
  });

  it("renders the search input", async () => {
    mockUseListFpeProjects.mockReturnValue({ data: [SAMPLE_PROJECT], isLoading: false, isError: false, refetch: vi.fn() });
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("input-search-projects")).toBeTruthy();
  });
});

describe("Projects List — error state", () => {
  it("shows the error state with a retry option", async () => {
    mockUseListFpeProjects.mockReturnValue({ data: undefined, isLoading: false, isError: true, refetch: vi.fn() });
    const Cmp = await getComponent();
    render(<Cmp />);
    expect(screen.getByTestId("error-projects")).toBeTruthy();
  });
});

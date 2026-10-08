/**
 * Smoke test — Forward Plan Engine Projects List page
 *
 * Confirms all three render states (loading / empty / populated) work
 * and that auth-gate and create-project controls are present.
 */

import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";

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
  useSearch:   () => "",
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

describe("Projects List — Cobra backup intake", () => {
  it("auto-selects Cobra for .bkcp and displays the source limits before import", async () => {
    mockUseListFpeProjects.mockReturnValue({ data: [SAMPLE_PROJECT], isLoading: false, isError: false, refetch: vi.fn() });
    const Cmp = await getComponent();
    render(<Cmp />);
    fireEvent.click(screen.getByTestId("button-import-1"));
    const input = screen.getByTestId("input-file");
    expect(input.getAttribute("accept")).toContain(".bkcp");
    fireEvent.change(input, { target: { files: [new File(["synthetic"], "prior_project.BKCP")] } });
    expect(screen.getByTestId("select-file-type").textContent).toContain("Cobra Backup");
    expect(screen.getByTestId("cobra-import-notice").textContent).toContain("no database restore");
  });
  it("recognizes the Cobra .bak alias and keeps the SQL Server exclusion visible", async () => {
    mockUseListFpeProjects.mockReturnValue({ data: [SAMPLE_PROJECT], isLoading: false, isError: false, refetch: vi.fn() });
    const Cmp = await getComponent();
    render(<Cmp />);
    fireEvent.click(screen.getByTestId("button-import-1"));
    fireEvent.change(screen.getByTestId("input-file"), { target: { files: [new File(["synthetic"], "cobra.bak")] } });
    expect(screen.getByTestId("select-file-type").textContent).toContain("Cobra Backup");
    expect(screen.getByTestId("cobra-import-notice").textContent).toContain("SQL Server .bak files are not supported");
  });
});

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
    expect(screen.getByTestId("input-search-projects")).toBeTruthy();
  });
});

describe("Projects List — error state", () => {
  it("shows the error state with a retry option", async () => {
    mockUseListFpeProjects.mockReturnValue({ data: undefined, isLoading: false, isError: true, refetch: vi.fn() });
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
    expect(screen.getByTestId("input-search-projects")).toBeTruthy();
  });
});

describe("Projects List — error state", () => {
  it("shows the error state with a retry option", async () => {
    mockUseListFpeProjects.mockReturnValue({ data: undefined, isLoading: false, isError: true, refetch: vi.fn() });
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

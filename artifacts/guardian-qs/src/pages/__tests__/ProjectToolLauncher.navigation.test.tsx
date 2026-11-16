import React from "react";
import { render, screen, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ProjectToolLauncher from "../ProjectToolLauncher";
import { PROJECT_NUCLEAR_TOOLS } from "@/lib/project-nuclear-tools";

const { navigate, query } = vi.hoisted(() => ({ navigate: vi.fn(), query: vi.fn() }));
vi.mock("wouter", () => ({ useLocation: () => ["/nuclear-project-tools/marsame", navigate] }));
vi.mock("@tanstack/react-query", () => ({ useQuery: () => query() }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "", apiHeaders: () => ({}) }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("Nuclear project selection", () => {
  it.each(PROJECT_NUCLEAR_TOOLS)("opens the existing project route for $name when there is one project", tool => {
    query.mockReturnValue({ data: [{ id: 42, name: "Existing project" }], isLoading: false });
    render(<ProjectToolLauncher tool={tool.suffix.slice(1)} />);
    expect(navigate).toHaveBeenCalledWith(`/projects/42${tool.suffix}`, { replace: true });
  });

  it("requires a project choice rather than guessing when multiple projects exist", () => {
    query.mockReturnValue({ data: [{ id: 42, name: "Alpha project" }, { id: 87, name: "Beta project" }], isLoading: false });
    render(<ProjectToolLauncher tool="marsame" />);
    expect(navigate).not.toHaveBeenCalled();
    expect(screen.getByText("Beta project").closest("a")?.getAttribute("href")).toBe("/projects/87/marsame");
  });

  it("offers project creation without creating a project automatically", () => {
    query.mockReturnValue({ data: [], isLoading: false });
    render(<ProjectToolLauncher tool="survey-units" />);
    expect(screen.getByRole("link", { name: "Create a Project" }).getAttribute("href")).toBe("/dashboard");
    expect(navigate).not.toHaveBeenCalled();
  });

  it("rejects unknown tools before fetching any projects", () => {
    render(<ProjectToolLauncher tool="unknown" />);
    expect(screen.getByRole("alert").textContent).toContain("Unknown nuclear workflow");
    expect(query).not.toHaveBeenCalled();
  });

  it("shows a load failure rather than opening a different project", () => {
    query.mockReturnValue({ error: new Error("unavailable"), isLoading: false });
    render(<ProjectToolLauncher tool="fssr" />);
    expect(screen.getByText(/Could not load projects/)).toBeTruthy();
    expect(navigate).not.toHaveBeenCalled();
  });
});

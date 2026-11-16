import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  PROJECT_WORKFLOW_ROUTE_TEMPLATES,
  PROJECT_WORKFLOW_GROUPS,
  ProjectShell,
} from "../layout/ProjectShell";
import {
  isWorkspaceWorkflow,
  WORKFLOW_PATHS,
  WorkflowShell,
} from "../layout/WorkflowShell";
import { PROJECT_NUCLEAR_TOOLS, projectNuclearToolPath } from "@/lib/project-nuclear-tools";

let location = "/projects/project-1/risk";

vi.mock("wouter", () => ({
  useLocation: () => [location, vi.fn()],
  Link: ({ href, children, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) =>
    <a href={href} {...rest}>{children}</a>,
}));

vi.mock("@/lib/api", () => ({
  getApiBase: () => "",
  apiHeaders: () => ({}),
}));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderProjectShell() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ProjectShell projectId="project-1">
        <section aria-label="Authenticated project content">Project content</section>
      </ProjectShell>
    </QueryClientProvider>,
  );
}

describe("workflow navigation route contracts", () => {
  it("moves radiological links out of Projects without removing their registered routes", () => {
    const projectPaths = PROJECT_WORKFLOW_GROUPS.flatMap(group => group.items.map(item => item.suffix));
    for (const tool of PROJECT_NUCLEAR_TOOLS) {
      expect(projectPaths).not.toContain(tool.suffix);
      expect(PROJECT_WORKFLOW_ROUTE_TEMPLATES).toContain(`/projects/:id${tool.suffix}`);
      expect(projectNuclearToolPath(tool.suffix, "/projects/project-1/risk")).toBe(`/projects/project-1${tool.suffix}`);
      expect(projectNuclearToolPath(tool.suffix, "/dashboard")).toBe(`/nuclear-project-tools${tool.suffix}`);
    }
  });

  it("removes Knowledge Graph and duplicated nuclear documents from portfolio navigation", () => {
    expect(WORKFLOW_PATHS.has("/knowledge-graph")).toBe(false);
    expect(WORKFLOW_PATHS.has("/psdar-builder")).toBe(false);
    expect(WORKFLOW_PATHS.has("/ltp-builder")).toBe(false);
  });

  it("keeps every registered project route reachable through Projects or Nuclear", async () => {
    const appSource = await import("../../App.tsx?raw").then(module => module.default);
    const registeredRoutes = [...appSource.matchAll(/path="(\/projects\/:id[^"]*)"/g)]
      .map(match => match[1])
      .sort();

    expect([...PROJECT_WORKFLOW_ROUTE_TEMPLATES].sort()).toEqual(registeredRoutes);
  });

  it("recognizes every top-level workflow navigation route", () => {
    for (const path of WORKFLOW_PATHS) {
      expect(isWorkspaceWorkflow(path)).toBe(true);
      expect(isWorkspaceWorkflow(`${path}/`)).toBe(true);
    }
  });
});

describe.each([
  ["phone", 375],
  ["tablet", 768],
] as const)("authenticated workflow shell at %s width", (_label, width) => {
  it("keeps project workflows accessible without adding a nested main landmark", () => {
    Object.defineProperty(window, "innerWidth", { value: width, configurable: true });
    location = "/projects/project-1/risk";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ name: "Test Project" }),
    }));

    const { container } = renderProjectShell();

    expect(screen.getByText("Browse project workflows")).toBeTruthy();
    expect(screen.getAllByRole("navigation", { name: "Project workflows" })).toHaveLength(2);
    expect(screen.getAllByRole("link", { name: /Risk Register/i }).some(link =>
      link.getAttribute("aria-current") === "page"
    )).toBe(true);
    expect(screen.getByLabelText("Authenticated project content")).toBeTruthy();
    for (const tool of PROJECT_NUCLEAR_TOOLS) {
      expect(screen.queryByRole("link", { name: tool.name, exact: true })).toBeNull();
    }
    expect(container.querySelector("main")).toBeNull();

    fireEvent.click(screen.getByText("Browse project workflows"));
    expect(screen.getAllByRole("link", { name: /Evidence|Compliance Trail/i }).length).toBeGreaterThan(0);
  });

  it("keeps portfolio and compliance workflows horizontally scrollable", () => {
    Object.defineProperty(window, "innerWidth", { value: width, configurable: true });
    location = "/evidence-collection-center";

    const { container } = render(
      <WorkflowShell>
        <section aria-label="Authenticated compliance content">Compliance content</section>
      </WorkflowShell>,
    );

    const nav = screen.getByRole("navigation", { name: "Portfolio and compliance workflows" });
    expect(nav.className).toContain("overflow-x-auto");
    expect(screen.getByRole("link", { name: /Evidence Center/i }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByText("Evidence requires human review")).toBeTruthy();
    expect(screen.getByLabelText("Authenticated compliance content")).toBeTruthy();
    expect(container.querySelector("main")).toBeNull();
  });
});
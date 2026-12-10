import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
vi.mock("@/lib/api", () => ({
  useGetFpeProject: () => ({ data: { name: "Unit 4 Outage" } }),
  getGetFpeProjectQueryKey: (id: number) => ["project", id],
}));
import { FpeShell, HIDDEN_ROUTES, PROJECT_NAV, SUPPORT_NAV, WORKSPACE_NAV } from "./shell";

afterEach(cleanup);
const renderAt = (path: string) => {
  const { hook } = memoryLocation({ path });
  return render(<Router hook={hook}><FpeShell><p>content</p></FpeShell></Router>);
};

describe("FPE workflow navigation", () => {
  it("lists the planning workspace in order", () => {
    expect(WORKSPACE_NAV.map(i => i.href)).toEqual(["/", "/projects", "/baseline-studio", "/intelligence"]);
  });
  it("keeps marketing, revenue and demo routes out of default navigation", () => {
    renderAt("/projects/7");
    for (const href of ["/revenue", "/clients", "/agentic", "/projects/7/harvest-demo"]) {
      expect(document.querySelector(`a[href="${href}"]`)).toBeNull();
    }
    for (const label of [/Revenue Intel/, /Clients/, /Agentic Intel/, /Governed Pi Demo/]) {
      expect(screen.queryByRole("link", { name: label })).toBeNull();
    }
    expect(HIDDEN_ROUTES).toContain("/projects/:id/harvest-demo");
  });
  it("shows project workflow including simulation, forward plan, actions, export and AI Governer", () => {
    renderAt("/projects/7");
    for (const key of ["activities", "variance", "interrelations", "simulation", "forward-plan", "actions", "export", "ai-governer"]) {
      const item = PROJECT_NAV.find(i => i.key === key)!;
      expect(screen.getByTestId(`link-nav-${key}`).getAttribute("href")).toBe(`/projects/7${item.suffix}`);
    }
    expect(screen.getByTestId("link-nav-ai-governer").textContent).toMatch(/AI Governer/);
  });
  it("groups Pi connectivity under supporting access", () => {
    renderAt("/");
    expect(SUPPORT_NAV.map(i => i.href)).toEqual(["/pi-connect", "/pi-fleet"]);
    const sidebar = screen.getAllByText("Supporting access");
    expect(sidebar.length).toBeGreaterThanOrEqual(1);
    const mobile = screen.getByRole("navigation", { name: "Mobile Forward Plan Engine" });
    expect(within(mobile).getByRole("link", { name: "Pi Connect" }).getAttribute("href")).toBe("/pi-connect");
    expect(within(mobile).queryByRole("link", { name: /Revenue|Clients|SovereignPi/ })).toBeNull();
    expect(within(mobile).getByRole("link", { name: "Pi Fleet" }).getAttribute("href")).toBe("/pi-fleet");
    expect(document.querySelector('a[href="/upgrades"]')).toBeNull();
  });
});

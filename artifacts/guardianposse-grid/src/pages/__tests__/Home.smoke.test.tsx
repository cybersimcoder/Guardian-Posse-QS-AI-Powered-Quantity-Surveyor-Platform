import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup, screen, within } from "@testing-library/react";

vi.mock("@/components/PageMeta", () => ({ PageMeta: () => null }));

vi.mock("@tanstack/react-query", () => ({
  useQuery:       () => ({ data: undefined, isLoading: true, isError: false }),
  useMutation:    () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  QueryClient:    class {},
  QueryClientProvider: ({ children }: { children: React.ReactNode }) => <>({children})</>,
}));
vi.mock("wouter", () => ({
  Link: ({ children, href, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => React.createElement("a", { href, ...props }, children),
  useLocation: () => ["/", vi.fn()],
  useParams:   () => ({}),
  useRoute:    () => [false, {}],
}));

beforeAll(() => {
  if (!window.IntersectionObserver)
    (window as any).IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  if (!window.ResizeObserver)
    (window as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
});
afterEach(cleanup);

describe("guardianposse-grid Home — smoke", () => {
  it("renders without throwing", async () => {
    const { default: C } = await import("../Home");
    expect(() => render(React.createElement(C))).not.toThrow();
  });

  it("uses the real contact destination instead of a showcase modal", async () => {
    const { default: C } = await import("../Home");
    render(React.createElement(C));
    expect(screen.getByRole("link", { name: "Contact Guardian Posse" }).getAttribute("href")).toBe("/contact");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("retains Pi operations and exposes real installation and verification paths", async () => {
    const { default: C } = await import("../Home");
    render(React.createElement(C));
    const operations = screen.getByRole("navigation", { name: "Pi operations" });
    expect(within(operations).getAllByRole("link").length).toBeGreaterThan(0);
    expect(screen.getByTestId("link-home-installer-pi").getAttribute("href")).toBe("/installer-pi");
    expect(screen.getByTestId("link-home-pi-fleet").getAttribute("href")).toBe("/pi-fleet");
    expect(screen.getByTestId("link-home-receipts").getAttribute("href")).toBe("/receipts");
    expect(screen.queryByText("See Governance Demos")).toBeNull();
  });

  it("leads with Jacob and groups SpiderClaw, Compliance and Evidence actions", async () => {
    const { default: C } = await import("../Home");
    render(React.createElement(C));
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("Hi, I’m Jacob.");
    const nav = screen.getByRole("navigation", { name: "Command center" });
    for (const name of ["SpiderClaw", "Compliance", "Evidence"]) {
      expect(within(nav).getByRole("heading", { name })).toBeTruthy();
    }
    expect(screen.getByTestId("link-cc-spiderclaw-platforms").getAttribute("href")).toBe("/spiderclaw-compliance");
    expect(screen.getByTestId("link-cc-spiderclaw-pentest").getAttribute("href")).toBe("/zeroclaw");
    expect(screen.getByTestId("link-cc-compliance-console").getAttribute("href")).toBe("/compliance");
    expect(screen.getByTestId("link-cc-ot-managed-compliance").getAttribute("href")).toBe("/ot-managed-compliance");
    expect(screen.getByTestId("link-cc-jacob-evidence").getAttribute("href")).toBe("/ai-governance-evidence/jacob");
    expect(screen.getByTestId("link-cc-cmmc-l2").getAttribute("href")).toBe("/ai-governance-evidence/cmmc-l2");
    expect(screen.getByTestId("link-cc-audit-evidence").getAttribute("href")).toContain("/audit-evidence");
  });

  it("labels sample-data pages and asks signed-out users to sign in instead of showing activity", async () => {
    localStorage.removeItem("platform_token");
    const { default: C } = await import("../Home");
    render(React.createElement(C));
    expect(within(screen.getByTestId("link-cc-spiderclaw-autoreport")).getByText("Sample data")).toBeTruthy();
    expect(within(screen.getByTestId("link-cc-compliance-agent")).getByText("Sample data")).toBeTruthy();
    expect(await screen.findByTestId("text-activity-signed-out")).toBeTruthy();
    expect(screen.queryByTestId("list-activity")).toBeNull();
  });
});

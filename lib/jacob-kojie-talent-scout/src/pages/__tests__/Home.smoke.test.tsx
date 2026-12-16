import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup, screen, within } from "@testing-library/react";

vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams:   () => ({}),
  useRoute:    () => [false, {}],
}));

beforeAll(() => {
  if (!window.IntersectionObserver)
    (window as any).IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
});
afterEach(cleanup);

describe("kojie-talent-scout Home — smoke", () => {
  it("renders without throwing", async () => {
    const { default: C } = await import("../Home");
    expect(() => render(<C />)).not.toThrow();
  });
  it("uses the Jacob Talent Scout wordmark and retains DOE and nuclear recruiting", async () => {
    const { default: C } = await import("../Home");
    render(<C />);
    const header = within(screen.getByRole("banner"));
    expect(header.getByText("Jacob")).toBeTruthy();
    expect(header.getByText("TALENT SCOUT")).toBeTruthy();
    expect(header.queryByText(/verified ai systems|kojie talent scout/i)).toBeNull();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/DOE projects and the nuclear industry/);
    expect(screen.getByText(/Talent Scout helps recruiters source and compare/).textContent).toContain("Department of Energy");
  });
  it("does not advertise the retired partner", async () => {
    const { default: C } = await import("../Home");
    const { container } = render(<C />);
    expect(container.textContent).not.toMatch(/virtuocfo|trucking accounting experts|welcome aboard/i);
    expect(container.querySelector('a[href*="virtuocfo"]')).toBeNull();
  });
});

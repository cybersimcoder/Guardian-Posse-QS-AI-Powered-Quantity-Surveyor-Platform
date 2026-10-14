import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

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
  it("does not advertise the retired partner", async () => {
    const { default: C } = await import("../Home");
    const { container } = render(<C />);
    expect(container.textContent).not.toMatch(/virtuocfo|trucking accounting experts|welcome aboard/i);
    expect(container.querySelector('a[href*="virtuocfo"]')).toBeNull();
  });
});

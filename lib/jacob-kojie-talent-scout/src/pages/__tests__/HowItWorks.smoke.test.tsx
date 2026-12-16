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
});
afterEach(cleanup);

describe("kojie-talent-scout HowItWorks — smoke", () => {
  it("renders without throwing", async () => {
    const { default: C } = await import("../HowItWorks");
    expect(() => render(<C />)).not.toThrow();
  });
});

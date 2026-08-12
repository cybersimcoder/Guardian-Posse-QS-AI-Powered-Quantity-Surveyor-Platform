/**
 * Smoke test — Guardian QS ZeroClawCompliance page (static)
 */
import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

beforeAll(() => {
  if (typeof window !== "undefined" && !window.IntersectionObserver) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (window as any).IntersectionObserver = class {
      observe() {} unobserve() {} disconnect() {}
    };
  }
});
afterEach(cleanup);
vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams: () => ({}),
  useRoute: () => [false, {}],
}));

let Cmp: React.ComponentType;
async function load() {
  if (!Cmp) { const m = await import("../ZeroClawCompliance"); Cmp = m.default; }
  return Cmp;
}

describe("ZeroClawCompliance — static smoke", () => {
  it("renders without throwing", async () => {
    const C = await load();
    expect(() => render(<C />)).not.toThrow();
  });
  it("renders non-empty content", async () => {
    const C = await load();
    render(<C />);
    expect(document.body.textContent?.length ?? 0).toBeGreaterThan(20);
  });
  it("does not render a runtime-error overlay", async () => {
    const C = await load();
    render(<C />);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
});

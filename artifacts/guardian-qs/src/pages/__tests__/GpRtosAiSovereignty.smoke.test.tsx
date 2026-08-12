/**
 * Smoke test — Guardian QS GP-RTOS AI Sovereignty page (static)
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
}));

let Cmp: React.ComponentType;
async function load() {
  if (!Cmp) { const m = await import("../GpRtosAiSovereignty"); Cmp = m.default; }
  return Cmp;
}

describe("GpRtosAiSovereignty — static smoke", () => {
  it("renders without throwing", async () => {
    const C = await load();
    expect(() => render(React.createElement(C))).not.toThrow();
  });
  it("shows GP-RTOS or AI sovereignty content", async () => {
    const C2 = await load();
    render(React.createElement(C2));
    expect(document.body.textContent).toMatch(/RTOS|Sovereignty|GP|AI/i);
  });
});

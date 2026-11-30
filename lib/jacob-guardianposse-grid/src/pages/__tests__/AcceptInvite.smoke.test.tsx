import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => React.createElement("a", { href }, children),
  useLocation: () => ["/accept-invite?token=abc", vi.fn()],
  useParams:   () => ({}),
  useRoute:    () => [false, {}],
}));

vi.mock("@/lib/api", () => ({ API_BASE: "" }));

beforeAll(() => {
  if (!window.IntersectionObserver)
    (window as any).IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  if (!window.ResizeObserver)
    (window as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
});
afterEach(cleanup);

describe("guardianposse-grid AcceptInvite — smoke", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../AcceptInvite");
    expect(typeof mod.default).toBe("function");
  });
});

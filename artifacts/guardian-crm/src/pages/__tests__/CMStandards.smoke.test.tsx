import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup } from "@testing-library/react";

vi.mock("@workspace/api-client-react", () => new Proxy({}, {
  get: (_, key) => {
    if (key === "__esModule") return true;
    if (typeof key === "string" && key.startsWith("use")) return () => ({ data: undefined, isLoading: true, isError: false, mutate: vi.fn(), isPending: false });
    return vi.fn();
  },
}));
vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => React.createElement("a", { href }, children),
  useLocation: () => ["/", vi.fn()],
  useParams:   () => ({ id: "1" }),
  useRoute:    () => [false, {}],
}));

beforeAll(() => {
  if (!window.IntersectionObserver)
    (window as any).IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
});
afterEach(cleanup);

describe("guardian-crm CMStandards — smoke", () => {
  it("renders without throwing", async () => {
    const { default: C } = await import("../CMStandards");
    expect(() => render(React.createElement(C))).not.toThrow();
  });
});

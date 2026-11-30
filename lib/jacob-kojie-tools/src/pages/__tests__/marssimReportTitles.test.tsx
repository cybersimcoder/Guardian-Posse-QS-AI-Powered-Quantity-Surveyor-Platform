import React from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: undefined, isLoading: true, isError: false }),
  useMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  QueryClient: class {},
  QueryClientProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    React.createElement("a", { href }, children),
  useLocation: () => ["/", vi.fn()],
  useParams: () => ({}),
  useRoute: () => [false, {}],
}));

beforeAll(() => {
  if (!window.IntersectionObserver)
    (window as any).IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  if (!window.ResizeObserver)
    (window as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
});

afterEach(cleanup);

describe("MARSSIM organization-defined report titles", () => {
  it.each([
    ["SampleSizeCalculator", () => import("../SampleSizeCalculator")],
    ["ScanPlanner", () => import("../ScanPlanner")],
    ["DcglCalculator", () => import("../DcglCalculator")],
  ])("exposes organization and approval-title fields in %s", async (name, load) => {
    const { default: Component } = await load();
    render(React.createElement(Component));

    if (name === "SampleSizeCalculator") {
      fireEvent.click(screen.getByRole("button", { name: /Calculate N/i }));
    }
    fireEvent.click(screen.getByText(/Report Header Info/i));

    expect(screen.getByPlaceholderText("Organization Name")).toBeTruthy();
    expect(screen.getByPlaceholderText("Approval Report Title")).toBeTruthy();
  });
});
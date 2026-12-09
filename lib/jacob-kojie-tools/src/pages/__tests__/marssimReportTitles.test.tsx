import React from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("@clerk/react", () => ({
  useAuth: () => ({ isSignedIn: false, isLoaded: true, getToken: async () => null }),
  useUser: () => ({ user: null, isLoaded: true }),
}));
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

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("MARSSIM organization-defined report titles", () => {
  it.each([
    ["SampleSizeCalculator", () => import("../SampleSizeCalculator"), "Approval Report Title"],
    ["ScanPlanner", () => import("../ScanPlanner"), "Approval Report Title"],
    ["DcglCalculator", () => import("../DcglCalculator"), "Report Title"],
  ])("prints organization and page-specific report titles in %s", async (name, load, titlePlaceholder) => {
    const { default: Component } = await load();
    render(React.createElement(Component));

    if (name === "SampleSizeCalculator") {
      fireEvent.click(screen.getByRole("button", { name: /Calculate N/i }));
    }
    fireEvent.click(screen.getByText(/Report Header Info/i));

    const organization = "Synthetic survey & Co";
    const reportTitle = "Synthetic review <draft> & planning";
    fireEvent.change(screen.getByPlaceholderText("Organization Name"), { target: { value: organization } });
    fireEvent.change(screen.getByPlaceholderText(titlePlaceholder), { target: { value: reportTitle } });

    const write = vi.fn();
    vi.spyOn(window, "open").mockReturnValue({
      document: { write, close: vi.fn() },
    } as unknown as Window);
    fireEvent.click(screen.getByRole("button", { name: /Generate Professional Report/i }));

    expect(write).toHaveBeenCalledOnce();
    const report = new DOMParser().parseFromString(write.mock.calls[0][0], "text/html");
    expect(report.title).toBe(reportTitle);
    expect(report.querySelector("h1")?.textContent).toBe(reportTitle);
    expect(report.body.textContent).toContain(organization);
  });
});
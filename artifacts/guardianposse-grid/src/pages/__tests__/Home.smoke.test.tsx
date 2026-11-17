import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup, fireEvent, screen, within } from "@testing-library/react";

vi.mock("@tanstack/react-query", () => ({
  useQuery:       () => ({ data: undefined, isLoading: true, isError: false }),
  useMutation:    () => ({ mutate: vi.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  QueryClient:    class {},
  QueryClientProvider: ({ children }: { children: React.ReactNode }) => <>({children})</>,
}));
vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => React.createElement("a", { href }, children),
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

  it("retains Pi operations and the deployment modal's capability and deployment paths", async () => {
    const { default: C } = await import("../Home");
    render(React.createElement(C));
    const operations = screen.getByRole("navigation", { name: "Pi operations" });
    expect(within(operations).getAllByRole("link").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: /^Nucleus PCM/ }));
    expect(screen.getByRole("button", { name: "Capability" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Pi Deployment" }));
    expect(await screen.findByText("Raspberry Pi Deployment", {}, { timeout: 5000 })).toBeTruthy();
  });
});

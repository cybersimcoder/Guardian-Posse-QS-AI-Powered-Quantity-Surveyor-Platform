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

  it("opens the contact form with the current direct email and failure guidance", async () => {
    const { default: C } = await import("../Home");
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({ ok: false } as Response);
    render(React.createElement(C));
    fireEvent.click(screen.getByRole("button", { name: "Start a Conversation" }));
    expect(screen.getByRole("link", { name: "kojie@guardianposse.com" }).getAttribute("href"))
      .toBe("mailto:kojie@guardianposse.com");
    fireEvent.change(screen.getByPlaceholderText("James Collins"), { target: { value: "Test" } });
    fireEvent.change(screen.getByPlaceholderText("you@company.com"), { target: { value: "test@example.org" } });
    fireEvent.click(screen.getByRole("button", { name: "Send Message" }));
    expect(await screen.findByText("Submission failed — please try emailing kojie@guardianposse.com directly.")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalled();
    fetchMock.mockRestore();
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

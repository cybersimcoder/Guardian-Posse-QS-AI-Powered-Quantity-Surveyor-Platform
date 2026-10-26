import React from "react";
import { describe, it, expect, afterEach, beforeAll, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";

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
vi.mock("@clerk/react", () => ({
  useAuth: () => ({
    getToken: vi.fn(async () => null),
    isLoaded: true,
    isSignedIn: false,
  }),
  useClerk: () => ({
    openSignIn: vi.fn(),
  }),
}));

beforeAll(() => {
  if (!window.IntersectionObserver)
    (window as any).IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  if (!window.ResizeObserver)
    (window as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
});
afterEach(cleanup);

describe("guardianposse-grid GpRtosCore — smoke", () => {
  it("renders without throwing", async () => {
    const { default: C } = await import("../GpRtosCore");
    expect(() => render(React.createElement(C))).not.toThrow();
  });

  it("publishes the bounded Linux product, pricing, downloads, and acceptance evidence", async () => {
    const { default: C } = await import("../GpRtosCore");
    const { container } = render(React.createElement(C));

    expect(screen.getByRole("heading", { name: /GP_RTOS POSIX Proof Runtime/i })).toBeTruthy();
    expect(screen.getByText("$24,900")).toBeTruthy();
    expect(screen.getByText("$99,000")).toBeTruthy();
    expect(container.textContent).toContain("five passing receipt payloads");
    expect(container.textContent).toContain("independently pinned Ed25519 publisher key");
    expect(screen.getByText(/not a native Pi image, bare-metal\/MCU runtime/i)).toBeTruthy();

    const kit = screen.getByTestId("link-download-kit") as HTMLAnchorElement;
    expect(kit.getAttribute("href")).toBe(
      "/guardianposse-grid/downloads/gp-rtos/gp-rtos-posix-proof-install-kit-1.0.0.kit",
    );
    expect(kit.getAttribute("download")).toBe("gp-rtos-posix-proof-install-kit-1.0.0.tar.gz");
    expect(screen.getByTestId("link-download-trust-key").textContent).toContain(
      "independently confirm",
    );
  });
});
